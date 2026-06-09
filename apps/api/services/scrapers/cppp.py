# services/scrapers/cppp.py

from datetime import datetime
from typing import Any
from urllib.parse import urljoin
import re

import httpx
from bs4 import BeautifulSoup
from sqlalchemy import or_, select

from models.tender import Tender
from services.ai_service import analyze_tender
from services.scrapers.base import (
    BaseScraperService,
    clean_text,
    clip_text,
    parse_datetime_with_formats,
)


CPPP_HOME_URL = "https://eprocure.gov.in/eprocure/app"


class CpppScraperService(BaseScraperService):
    source_key = "cppp"
    source_name = "Central Public Procurement Portal"

    async def scrape_latest_tenders(self, limit: int = 25) -> dict[str, Any]:
        created = 0
        updated = 0
        skipped = 0
        errors: list[str] = []

        async with self.build_client() as client:
            html = await self.fetch_html(client, CPPP_HOME_URL)
            parsed_tenders = self.parse_latest_tenders(html, limit=limit)

            enriched_tenders: list[dict[str, Any]] = []

            for item in parsed_tenders:
                try:
                    enriched_item = await self.enrich_tender_detail(client, item)
                    enriched_tenders.append(enriched_item)
                except Exception as exc:
                    errors.append(
                        f"Detail enrichment failed for "
                        f"{clip_text(item.get('title', 'Unknown tender'), 120)}: "
                        f"{type(exc).__name__}: {str(exc)}"
                    )
                    enriched_tenders.append(self.reanalyze_item(item))

        for item in enriched_tenders:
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
            "errors": errors[:20],
        }

    def build_client(self) -> httpx.AsyncClient:
        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/120.0 Safari/537.36"
            ),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-IN,en;q=0.9",
            "Connection": "keep-alive",
            "Referer": CPPP_HOME_URL,
        }

        timeout = httpx.Timeout(45.0, connect=25.0)

        return httpx.AsyncClient(
            headers=headers,
            timeout=timeout,
            follow_redirects=True,
            verify=False,  # local-dev workaround for Windows SSL/cert issues
        )

    async def fetch_html(self, client: httpx.AsyncClient, url: str) -> str:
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

            # Avoid corrigendum table.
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
            href = clean_text(anchor.get("href"))

            if href and href != "#" and not href.lower().startswith("javascript"):
                link = urljoin(CPPP_HOME_URL, href)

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

    async def enrich_tender_detail(
        self,
        client: httpx.AsyncClient,
        item: dict[str, Any],
    ) -> dict[str, Any]:
        link = item.get("link")

        if not link or link == CPPP_HOME_URL:
            return self.reanalyze_item(item)

        detail_html = await self.fetch_html(client, link)
        detail_fields = self.parse_detail_page(detail_html)

        if not detail_fields:
            return self.reanalyze_item(item)

        merged = dict(item)

        # Prefer richer detail-page values where available.
        for key, value in detail_fields.items():
            if value not in [None, "", [], {}]:
                merged[key] = value

        return self.reanalyze_item(merged)

    def parse_detail_page(self, html: str) -> dict[str, Any]:
        soup = BeautifulSoup(html, "lxml")
        label_map = build_label_value_map(soup)
        print("========== CPPP DETAIL DEBUG ==========")
        print("LABEL MAP KEYS:", list(label_map.keys())[:50])
        print("PAGE TEXT PREVIEW:", clean_text(soup.get_text(" "))[:1000])
        print("=======================================")

        organization_chain = find_detail_value(
            label_map,
            [
                "Organisation Chain",
                "Organization Chain",
                "Organisation",
                "Organization",
            ],
        )

        department, organization = derive_department_and_organization(organization_chain)

        tender_id = find_detail_value(
            label_map,
            [
                "Tender ID",
                "Tender Id",
                "Tender Number",
            ],
        )

        reference_no = find_detail_value(
            label_map,
            [
                "Tender Reference Number",
                "Tender Ref No",
                "Tender Ref Number",
                "Reference Number",
                "Reference No",
            ],
        )

        title = find_detail_value(
            label_map,
            [
                "Tender Title",
                "Title",
                "Work Item Title",
            ],
        )

        work_description = find_detail_value(
            label_map,
            [
                "Work Description",
                "Description",
            ],
        )

        product_category = find_detail_value(
            label_map,
            [
                "Product Category",
                "Tender Category",
                "Category",
            ],
        )

        tender_type = find_detail_value(
            label_map,
            [
                "Tender Type",
                "Contract Type",
                "Form Of Contract",
            ],
        )

        tender_value_raw = find_detail_value(
            label_map,
            [
                "Tender Value in ₹",
                "Tender Value",
                "Estimated Cost",
                "Estimated Value",
                "Value",
            ],
        )

        emd_raw = find_detail_value(
            label_map,
            [
                "EMD Amount",
                "EMD Fee",
                "EMD Fee Details",
                "EMD",
            ],
        )

        location = find_detail_value(
            label_map,
            [
                "Location",
                "Work Location",
                "Bid Opening Place",
                "Pre Bid Meeting Place",
            ],
        )

        pincode = find_detail_value(
            label_map,
            [
                "Pincode",
                "Pin Code",
            ],
        )

        deadline = find_detail_value(
            label_map,
            [
                "Bid Submission End Date",
                "Bid Submission Closing Date",
                "Closing Date",
                "Bid End Date",
            ],
        )

        bid_opening_date = find_detail_value(
            label_map,
            [
                "Bid Opening Date",
            ],
        )

        published_date = find_detail_value(
            label_map,
            [
                "Published Date",
                "Publish Date",
            ],
        )

        tender_inviting_authority = find_detail_value(
            label_map,
            [
                "Tender Inviting Authority",
                "Tender Inviting Authority Name",
                "Name",
            ],
        )

        authority_address = find_detail_value(
            label_map,
            [
                "Address",
                "Tender Inviting Authority Address",
            ],
        )

        pre_qualification = find_detail_value(
            label_map,
            [
                "Pre Qualification Details",
                "Pre Qualification",
                "Eligibility",
                "Eligibility Criteria",
            ],
        )

        pdf_url = extract_pdf_url(soup)

        source_id = tender_id or reference_no

        description_parts = [
            title,
            work_description,
            organization_chain,
            product_category,
        ]

        description = clean_text(" ".join(part for part in description_parts if part))

        contact_info = clean_text(
            " ".join(
                part
                for part in [tender_inviting_authority, authority_address]
                if part
            )
        )

        location_text = clean_text(" ".join(part for part in [location, pincode] if part))

        return {
            "source_tender_id": clip_text(source_id, 240) if source_id else None,
            "title": clip_text(title, 500) if title else None,
            "department": clip_text(department, 500) if department else None,
            "organization": clip_text(organization, 500) if organization else None,
            "location": clip_text(location_text, 255) if location_text else None,
            "category": clip_text(product_category, 100) if product_category else None,
            "tender_type": clip_text(tender_type, 100) if tender_type else None,
            "deadline": clip_text(deadline or bid_opening_date, 100),
            "deadline_dt": parse_cppp_datetime(deadline or bid_opening_date),
            "publish_date": parse_cppp_datetime(published_date),
            "budget_max": parse_money(tender_value_raw),
            "emd_amount": parse_money(emd_raw),
            "pdf_url": pdf_url,
            "description": clip_text(description, 2000) if description else None,
            "eligibility": clip_text(pre_qualification, 2000) if pre_qualification else None,
            "contact_info": clip_text(contact_info, 2000)
            if contact_info
            else "Refer tender document on source portal",
        }

    def reanalyze_item(self, item: dict[str, Any]) -> dict[str, Any]:
        title = item.get("title") or "Untitled Tender"
        department = item.get("department") or item.get("organization")
        description = item.get("description") or title
        deadline_dt = item.get("deadline_dt")
        budget_max = item.get("budget_max")

        analysis = analyze_tender(
            title=title,
            department=department,
            description=description,
            deadline_dt=deadline_dt,
            budget_max=budget_max,
        )

        item["category"] = clip_text(item.get("category") or analysis["ai_category"], 100)
        item["ai_summary"] = analysis["ai_summary"]
        item["ai_category"] = clip_text(analysis["ai_category"], 100)
        item["ai_keywords"] = analysis["ai_keywords"]
        item["ai_risk_level"] = clip_text(analysis["ai_risk_level"], 20)
        item["ai_who_should_apply"] = analysis["ai_who_should_apply"]
        item["ai_match_score"] = analysis["ai_match_score"]
        item["scraped_at"] = datetime.utcnow()

        return item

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


def build_label_value_map(soup: BeautifulSoup) -> dict[str, str]:

    label_map: dict[str, str] = {}

    known_label_aliases = flatten_aliases(CPPP_DETAIL_LABELS)

    for row in soup.find_all("tr"):
        cells = [
            clean_text(cell.get_text(" "))
            for cell in row.find_all(["th", "td"])
            if clean_text(cell.get_text(" "))
        ]

        if len(cells) < 2:
            continue

        for index in range(len(cells) - 1):
            possible_label = cells[index]
            possible_value = cells[index + 1]

            label_norm = normalize_label(possible_label)

            if is_known_label(label_norm, known_label_aliases):
                label_map[label_norm] = possible_value

        # Also support clean pair rows: label | value | label | value
        if len(cells) >= 4:
            for index in range(0, len(cells) - 1, 2):
                possible_label = cells[index]
                possible_value = cells[index + 1]

                label_norm = normalize_label(possible_label)

                if is_known_label(label_norm, known_label_aliases):
                    label_map[label_norm] = possible_value

    return label_map


CPPP_DETAIL_LABELS = {
    "organization_chain": [
        "Organisation Chain",
        "Organization Chain",
        "Organisation",
        "Organization",
    ],
    "tender_id": [
        "Tender ID",
        "Tender Id",
        "Tender Number",
    ],
    "reference_no": [
        "Tender Reference Number",
        "Tender Ref No",
        "Tender Ref Number",
        "Reference Number",
        "Reference No",
    ],
    "title": [
        "Tender Title",
        "Title",
        "Work Item Title",
    ],
    "work_description": [
        "Work Description",
        "Description",
    ],
    "product_category": [
        "Product Category",
        "Tender Category",
        "Category",
    ],
    "tender_type": [
        "Tender Type",
        "Contract Type",
        "Form Of Contract",
    ],
    "tender_value": [
        "Tender Value in ₹",
        "Tender Value",
        "Estimated Cost",
        "Estimated Value",
        "Value",
    ],
    "emd": [
        "EMD Amount",
        "EMD Fee",
        "EMD Fee Details",
        "EMD",
    ],
    "location": [
        "Location",
        "Work Location",
        "Bid Opening Place",
        "Pre Bid Meeting Place",
    ],
    "pincode": [
        "Pincode",
        "Pin Code",
    ],
    "deadline": [
        "Bid Submission End Date",
        "Bid Submission Closing Date",
        "Closing Date",
        "Bid End Date",
    ],
    "bid_opening_date": [
        "Bid Opening Date",
    ],
    "published_date": [
        "Published Date",
        "Publish Date",
    ],
    "authority": [
        "Tender Inviting Authority",
        "Tender Inviting Authority Name",
        "Name",
    ],
    "address": [
        "Address",
        "Tender Inviting Authority Address",
    ],
    "eligibility": [
        "Pre Qualification Details",
        "Pre Qualification",
        "Eligibility",
        "Eligibility Criteria",
    ],
}


def flatten_aliases(alias_dict: dict[str, list[str]]) -> list[str]:
    values: list[str] = []

    for aliases in alias_dict.values():
        values.extend(normalize_label(alias) for alias in aliases)

    return values


def normalize_label(value: str | None) -> str:
    value = clean_text(value)

    value = value.replace(":", " ")
    value = value.replace("-", " ")
    value = value.replace("_", " ")

    value = re.sub(r"\s+", " ", value)

    return value.strip().lower()


def is_known_label(label_norm: str, known_aliases: list[str]) -> bool:
    if not label_norm:
        return False

    for alias in known_aliases:
        if label_norm == alias:
            return True

        if alias in label_norm and len(label_norm) <= len(alias) + 20:
            return True

    return False


def find_detail_value(label_map: dict[str, str], aliases: list[str]) -> str | None:
    normalized_aliases = [normalize_label(alias) for alias in aliases]

    for alias in normalized_aliases:
        for label, value in label_map.items():
            if label == alias or alias in label:
                cleaned_value = clean_text(value)

                if cleaned_value:
                    return cleaned_value

    return None


def derive_department_and_organization(
    organization_chain: str | None,
) -> tuple[str | None, str | None]:
    if not organization_chain:
        return None, None

    chain = clean_text(organization_chain)

    parts = [
        clean_text(part)
        for part in re.split(r"\|\||>|/", chain)
        if clean_text(part)
    ]

    if not parts:
        return clip_text(chain, 500), None

    if len(parts) == 1:
        return clip_text(parts[0], 500), clip_text(parts[0], 500)

    department = " / ".join(parts[:2])
    organization = parts[-1]

    return clip_text(department, 500), clip_text(organization, 500)


def parse_money(value: str | None) -> int | None:
    if not value:
        return None

    text = clean_text(value).lower()

    if "na" == text or "not available" in text:
        return None

    number_match = re.search(r"[\d,.]+", text)

    if not number_match:
        return None

    number_text = number_match.group(0).replace(",", "")

    try:
        number = float(number_text)
    except ValueError:
        return None

    if "crore" in text or "cr" in text:
        number *= 10_000_000
    elif "lakh" in text or "lac" in text:
        number *= 100_000

    return int(number)


def extract_pdf_url(soup: BeautifulSoup) -> str | None:
    for anchor in soup.find_all("a", href=True):
        href = clean_text(anchor.get("href"))
        text = clean_text(anchor.get_text(" ")).lower()

        if not href:
            continue

        lowered_href = href.lower()

        if ".pdf" in lowered_href or "download" in lowered_href or "document" in text:
            return urljoin(CPPP_HOME_URL, href)

    return None


def parse_cppp_datetime(value: str | None) -> datetime | None:
    formats = [
        "%d-%b-%Y %I:%M %p",
        "%d-%m-%Y %I:%M %p",
        "%d/%m/%Y %I:%M %p",
        "%d-%b-%Y %H:%M",
        "%d-%m-%Y %H:%M",
        "%d/%m/%Y %H:%M",
        "%d-%b-%Y %H:%M:%S",
        "%d-%m-%Y %H:%M:%S",
        "%d/%m/%Y %H:%M:%S",
        "%d-%b-%Y",
        "%d-%m-%Y",
        "%d/%m/%Y",
    ]

    return parse_datetime_with_formats(value, formats)