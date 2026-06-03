# services/scraper_service.py

from datetime import datetime
from typing import Any
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.tender import Tender
from services.ai_service import analyze_tender


CPPP_HOME_URL = "https://eprocure.gov.in/eprocure/app"


class CpppScraperService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def scrape_latest_tenders(self, limit: int = 25) -> dict[str, Any]:
        html = await self.fetch_html(CPPP_HOME_URL)
        parsed_tenders = self.parse_latest_tenders(html, limit=limit)

        created = 0
        updated = 0
        skipped = 0
        errors: list[str] = []

        for item in parsed_tenders:
            try:
                saved_status = await self.upsert_tender(item)

                # Commit per tender so one bad row does not poison the full session.
                await self.db.commit()

                if saved_status == "created":
                    created += 1
                elif saved_status == "updated":
                    updated += 1
                else:
                    skipped += 1

            except Exception as exc:
                await self.db.rollback()

                errors.append(
                    f"{clip_text(item.get('title', 'Unknown tender'), 120)}: "
                    f"{type(exc).__name__}: {str(exc)}"
                )

        return {
            "source": "CPPP",
            "source_url": CPPP_HOME_URL,
            "found": len(parsed_tenders),
            "created": created,
            "updated": updated,
            "skipped": skipped,
            "errors": errors,
        }

    async def fetch_html(self, url: str) -> str:
        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/120.0 Safari/537.36"
            ),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-IN,en;q=0.9",
            "Connection": "keep-alive",
        }

        timeout = httpx.Timeout(40.0, connect=25.0)

        async with httpx.AsyncClient(
            headers=headers,
            timeout=timeout,
            follow_redirects=True,
            verify=False,  # local-dev workaround for Windows SSL/cert issues
        ) as client:
            response = await client.get(url)

            if response.status_code != 200:
                preview = response.text[:500] if response.text else ""
                raise RuntimeError(
                    f"Failed to fetch CPPP page. "
                    f"Status={response.status_code}. Preview={preview}"
                )

            if not response.text or len(response.text.strip()) < 100:
                raise RuntimeError("CPPP returned empty or invalid HTML response.")

            return response.text

    def parse_latest_tenders(self, html: str, limit: int = 25) -> list[dict[str, Any]]:
        soup = BeautifulSoup(html, "lxml")
        tenders: list[dict[str, Any]] = []

        candidate_tables = []

        for table in soup.find_all("table"):
            table_text = clean_text(table.get_text(" "))
            lowered = table_text.lower()

            # Avoid corrigendum table. It caused your long source_tender_id DB crash.
            if "latest corrigendum" in lowered or "corrigendum title" in lowered:
                continue

            # Try to detect actual latest tender tables.
            if (
                ("tender title" in lowered or "title" in lowered)
                and ("reference" in lowered or "ref" in lowered)
                and ("closing date" in lowered or "bid opening" in lowered)
            ):
                candidate_tables.append(table)

        for table in candidate_tables:
            rows = table.find_all("tr")

            for row in rows:
                cells = [
                    clean_text(cell.get_text(" "))
                    for cell in row.find_all(["td", "th"])
                ]

                if not cells:
                    continue

                row_text = clean_text(" ".join(cells))
                row_lower = row_text.lower()

                # Skip headers and bad table-summary rows.
                if "tender title" in row_lower and "reference" in row_lower:
                    continue

                if "corrigendum title" in row_lower or "latest corrigendum" in row_lower:
                    continue

                if len(row_text) > 1200:
                    continue

                parsed = self.parse_table_row(row, cells)

                if parsed:
                    tenders.append(parsed)

                if len(tenders) >= limit:
                    return tenders

        # Fallback if table structure changes.
        if not tenders:
            tenders = self.parse_text_fallback(soup, limit=limit)

        return tenders[:limit]

    def parse_table_row(self, row, cells: list[str]) -> dict[str, Any] | None:
        row_text = clean_text(" ".join(cells))
        row_lower = row_text.lower()

        if len(cells) < 3:
            return None

        if "corrigendum title" in row_lower or "latest corrigendum" in row_lower:
            return None

        if any(
            bad_word in row_lower
            for bad_word in ["captcha", "login", "screen reader", "sitemap"]
        ):
            return None

        # Common CPPP latest table:
        # S.No | Tender Title | Reference No | Closing Date | Bid Opening Date
        if cells[0].replace(".", "").isdigit() and len(cells) >= 4:
            title = cells[1]
            reference_no = cells[2]
            closing_date = cells[3]
        else:
            title = cells[0]
            reference_no = cells[1] if len(cells) > 1 else None
            closing_date = cells[2] if len(cells) > 2 else None

        title = clip_text(title, 500)
        reference_no = clip_text(reference_no, 240)
        closing_date = clip_text(closing_date, 100)

        if not title or len(title) < 8:
            return None

        # Avoid saving full table blobs as tender titles.
        if len(title) > 450 and "closing date" in title.lower():
            return None

        link = None
        anchor = row.find("a", href=True)

        if anchor:
            link = urljoin(CPPP_HOME_URL, anchor["href"])

        deadline_dt = parse_cppp_datetime(closing_date)

        analysis = analyze_tender(
            title=title,
            department=None,
            description=title,
            deadline_dt=deadline_dt,
            budget_max=None,
        )

        return {
            "source": "cppp",
            "source_tender_id": reference_no,
            "title": title,
            "department": None,
            "organization": None,
            "location": "India",
            "state": None,
            "city": None,
            "category": clip_text(analysis["ai_category"], 100),
            "tender_type": "Government Tender",
            "deadline": closing_date,
            "deadline_dt": deadline_dt,
            "publish_date": None,
            "budget_min": None,
            "budget_max": None,
            "emd_amount": None,
            "link": link or CPPP_HOME_URL,
            "pdf_url": None,
            "description": title,
            "eligibility": None,
            "contact_info": "Refer tender document on source portal",
            "ai_summary": analysis["ai_summary"],
            "ai_category": clip_text(analysis["ai_category"], 100),
            "ai_keywords": analysis["ai_keywords"],
            "ai_risk_level": clip_text(analysis["ai_risk_level"], 20),
            "ai_who_should_apply": analysis["ai_who_should_apply"],
            "ai_match_score": analysis["ai_match_score"],
            "is_active": True,
            "alert_sent": False,
            "scraped_at": datetime.utcnow(),
        }

    def parse_text_fallback(self, soup: BeautifulSoup, limit: int) -> list[dict[str, Any]]:
        text = clean_text(soup.get_text("\n"))
        lines = [line.strip() for line in text.split("\n") if line.strip()]

        tenders: list[dict[str, Any]] = []

        for index, line in enumerate(lines):
            lowered = line.lower()

            if index < 5:
                continue

            if len(line) < 25:
                continue

            if len(line) > 800:
                continue

            if any(
                skip in lowered
                for skip in [
                    "captcha",
                    "login",
                    "screen reader",
                    "sitemap",
                    "corrigendum",
                    "latest corrigendum",
                    "tender title reference no",
                ]
            ):
                continue

            title = clip_text(line, 500)

            if not title:
                continue

            analysis = analyze_tender(title=title)

            tenders.append(
                {
                    "source": "cppp",
                    "source_tender_id": clip_text(f"fallback-{abs(hash(title))}", 240),
                    "title": title,
                    "department": None,
                    "organization": None,
                    "location": "India",
                    "state": None,
                    "city": None,
                    "category": clip_text(analysis["ai_category"], 100),
                    "tender_type": "Government Tender",
                    "deadline": None,
                    "deadline_dt": None,
                    "publish_date": None,
                    "budget_min": None,
                    "budget_max": None,
                    "emd_amount": None,
                    "link": CPPP_HOME_URL,
                    "pdf_url": None,
                    "description": title,
                    "eligibility": None,
                    "contact_info": "Refer tender document on source portal",
                    "ai_summary": analysis["ai_summary"],
                    "ai_category": clip_text(analysis["ai_category"], 100),
                    "ai_keywords": analysis["ai_keywords"],
                    "ai_risk_level": clip_text(analysis["ai_risk_level"], 20),
                    "ai_who_should_apply": analysis["ai_who_should_apply"],
                    "ai_match_score": analysis["ai_match_score"],
                    "is_active": True,
                    "alert_sent": False,
                    "scraped_at": datetime.utcnow(),
                }
            )

            if len(tenders) >= limit:
                break

        return tenders

    async def upsert_tender(self, item: dict[str, Any]) -> str:
        # Defensive clipping for DB varchar limits.
        item["source"] = clip_text(item.get("source"), 50) or "cppp"
        item["source_tender_id"] = clip_text(item.get("source_tender_id"), 240)
        item["title"] = clip_text(item.get("title"), 500) or "Untitled Tender"
        item["department"] = clip_text(item.get("department"), 500)
        item["organization"] = clip_text(item.get("organization"), 500)
        item["location"] = clip_text(item.get("location"), 255)
        item["state"] = clip_text(item.get("state"), 100)
        item["city"] = clip_text(item.get("city"), 100)
        item["category"] = clip_text(item.get("category"), 100)
        item["tender_type"] = clip_text(item.get("tender_type"), 100)
        item["deadline"] = clip_text(item.get("deadline"), 100)
        item["ai_category"] = clip_text(item.get("ai_category"), 100)
        item["ai_risk_level"] = clip_text(item.get("ai_risk_level"), 20)

        source_tender_id = item.get("source_tender_id")
        link = item.get("link")
        title = item.get("title")

        conditions = []

        if source_tender_id:
            conditions.append(
                (Tender.source == item["source"])
                & (Tender.source_tender_id == source_tender_id)
            )

        if link:
            conditions.append(
                (Tender.source == item["source"])
                & (Tender.link == link)
            )

        if title:
            conditions.append(
                (Tender.source == item["source"])
                & (Tender.title == title)
            )

        if not conditions:
            return "skipped"

        with self.db.no_autoflush:
            result = await self.db.execute(select(Tender).where(or_(*conditions)))
            existing = result.scalar_one_or_none()

        if existing:
            for key, value in item.items():
                if hasattr(existing, key):
                    setattr(existing, key, value)

            existing.updated_at = datetime.utcnow()
            return "updated"

        tender = Tender(**item)
        self.db.add(tender)
        return "created"


def clean_text(value: str | None) -> str:
    if not value:
        return ""

    return " ".join(value.replace("\xa0", " ").split()).strip()


def clip_text(value: str | None, max_length: int) -> str | None:
    if value is None:
        return None

    value = clean_text(value)

    if len(value) <= max_length:
        return value

    return value[:max_length].rstrip()


def parse_cppp_datetime(value: str | None) -> datetime | None:
    if not value:
        return None

    value = clean_text(value)

    formats = [
        "%d-%b-%Y %I:%M %p",
        "%d-%m-%Y %I:%M %p",
        "%d/%m/%Y %I:%M %p",
        "%d-%b-%Y",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%d-%b-%Y %H:%M",
        "%d-%m-%Y %H:%M",
        "%d/%m/%Y %H:%M",
    ]

    for fmt in formats:
        try:
            return datetime.strptime(value, fmt)
        except ValueError:
            continue

    return None