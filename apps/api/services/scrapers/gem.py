# services/scrapers/gem.py

from datetime import datetime
from typing import Any
from urllib.parse import urljoin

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


GEM_ALL_BIDS_URL = "https://bidplus.gem.gov.in/all-bids"
GEM_ALL_BIDS_DATA_URL = "https://bidplus.gem.gov.in/all-bids-data"

DEFAULT_GEM_SEARCH_TERMS = [
    "manpower",
    "facility management",
    "housekeeping",
    "cleaning",
    "training",
    "skill development",
    "software",
    "portal",
    "application development",
    "consultancy",
]


class GemScraperService(BaseScraperService):
    source_key = "gem"
    source_name = "Government e-Marketplace"

    async def scrape_latest_tenders(self, limit: int = 25) -> dict[str, Any]:
        created = 0
        updated = 0
        skipped = 0
        errors: list[str] = []
        parsed_tenders: list[dict[str, Any]] = []

        async with self.build_client() as client:
            bootstrap_html = await self.bootstrap_session(client)
            csrf_token = self.extract_csrf_token(client, bootstrap_html)

            # Try targeted searches first because GeM is search-driven.
            for term in DEFAULT_GEM_SEARCH_TERMS:
                if len(parsed_tenders) >= limit:
                    break

                try:
                    response = await self.fetch_bid_data(
                        client=client,
                        csrf_token=csrf_token,
                        search_term=term,
                    )

                    parsed = self.parse_response_payload(
                        response_text=response.text,
                        search_term=term,
                    )

                    parsed_tenders.extend(parsed)

                except Exception as exc:
                    errors.append(
                        f"Search '{term}' failed: {type(exc).__name__}: {str(exc)}"
                    )

            # Deduplicate before DB write.
            parsed_tenders = self.dedupe_tenders(parsed_tenders)[:limit]

            # If data endpoint failed fully, try static HTML fallback.
            if not parsed_tenders:
                try:
                    parsed_tenders = self.parse_homepage_fallback(
                        bootstrap_html,
                        limit=limit,
                    )
                except Exception as exc:
                    errors.append(
                        f"Homepage fallback failed: {type(exc).__name__}: {str(exc)}"
                    )

        for item in parsed_tenders:
            try:
                saved_status = await self.upsert_tender(item)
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
                    f"{clip_text(item.get('title', 'Unknown GeM bid'), 120)}: "
                    f"{type(exc).__name__}: {str(exc)}"
                )

        return {
            "source": "GeM",
            "source_url": GEM_ALL_BIDS_URL,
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
            "Origin": "https://bidplus.gem.gov.in",
            "Referer": GEM_ALL_BIDS_URL,
        }

        timeout = httpx.Timeout(45.0, connect=25.0)

        return httpx.AsyncClient(
            headers=headers,
            timeout=timeout,
            follow_redirects=True,
            verify=False,  # local-dev workaround for Windows SSL/cert issues
        )

    async def bootstrap_session(self, client: httpx.AsyncClient) -> str:
        response = await client.get(GEM_ALL_BIDS_URL)

        if response.status_code != 200:
            preview = response.text[:500] if response.text else ""
            raise RuntimeError(
                f"Failed to bootstrap GeM session. "
                f"Status={response.status_code}. Preview={preview}"
            )

        if not response.text or len(response.text.strip()) < 100:
            raise RuntimeError("GeM returned empty or invalid bootstrap HTML.")

        return response.text

    def extract_csrf_token(self, client: httpx.AsyncClient, html: str) -> str | None:
        # GeM commonly exposes CSRF through cookie. This may change.
        csrf_from_cookie = client.cookies.get("csrf_gem_cookie")

        if csrf_from_cookie:
            return csrf_from_cookie

        soup = BeautifulSoup(html, "lxml")

        # Fallback: inspect common meta/input names.
        meta = soup.find("meta", attrs={"name": "csrf-token"})
        if meta and meta.get("content"):
            return meta["content"]

        input_node = soup.find("input", attrs={"name": "csrf_bd_gem_nk"})
        if input_node and input_node.get("value"):
            return input_node["value"]

        return None

    async def fetch_bid_data(
        self,
        client: httpx.AsyncClient,
        csrf_token: str | None,
        search_term: str,
    ) -> httpx.Response:
        form_data = self.build_payload(csrf_token, search_term)

        headers = {
            "Accept": "application/json, text/javascript, */*; q=0.01",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
            "Referer": GEM_ALL_BIDS_URL,
            "Origin": "https://bidplus.gem.gov.in",
        }

        response = await client.post(
            GEM_ALL_BIDS_DATA_URL,
            data=form_data,
            headers=headers,
        )

        if response.status_code not in [200, 201]:
            preview = response.text[:500] if response.text else ""
            raise RuntimeError(
                f"GeM data endpoint failed. "
                f"Status={response.status_code}. Preview={preview}"
            )

        if not response.text or len(response.text.strip()) < 5:
            raise RuntimeError("GeM data endpoint returned empty response.")

        return response

    def build_payload(self, csrf_token: str | None, search_term: str) -> dict[str, Any]:
        # This mirrors common form-style payloads seen on GeM bid listing.
        # If GeM changes payload names, this is the first place to update.
        payload: dict[str, Any] = {
            "param[searchBid]": search_term,
            "param[searchType]": "fullText",
            "filter[bidStatusType]": "ongoing_bids",
            "filter[byType]": "all",
            "filter[highBidValue]": "",
            "filter[byEndDate]": "",
            "filter[sort]": "Bid-Start-Date-Latest",
        }

        if csrf_token:
            payload["csrf_bd_gem_nk"] = csrf_token

        return payload

    def parse_response_payload(
        self,
        response_text: str,
        search_term: str,
    ) -> list[dict[str, Any]]:
        response_text = response_text.strip()

        # Try JSON first.
        try:
            data = httpx.Response(200, text=response_text).json()
            return self.parse_json_payload(data, search_term=search_term)
        except Exception:
            pass

        # Fallback to HTML fragment parsing.
        return self.parse_html_payload(response_text, search_term=search_term)

    def parse_json_payload(
        self,
        data: Any,
        search_term: str,
    ) -> list[dict[str, Any]]:
        records = self.extract_records_from_json(data)
        parsed: list[dict[str, Any]] = []

        for record in records:
            if not isinstance(record, dict):
                continue

            item = self.normalize_json_record(record, search_term=search_term)

            if item:
                parsed.append(item)

        return parsed

    def extract_records_from_json(self, data: Any) -> list[Any]:
        if isinstance(data, list):
            return data

        if not isinstance(data, dict):
            return []

        possible_keys = [
            "data",
            "searchdata",
            "result",
            "results",
            "bids",
            "bidlists",
            "response",
        ]

        for key in possible_keys:
            value = data.get(key)

            if isinstance(value, list):
                return value

            if isinstance(value, dict):
                nested = self.extract_records_from_json(value)
                if nested:
                    return nested

        # Some APIs return {"aaData": [...]}
        aa_data = data.get("aaData")
        if isinstance(aa_data, list):
            return aa_data

        return []

    def normalize_json_record(
        self,
        record: dict[str, Any],
        search_term: str,
    ) -> dict[str, Any] | None:
        title = first_present(
            record,
            [
                "title",
                "bid_title",
                "b_title",
                "BidTitle",
                "item_title",
                "item_name",
                "bid_item",
                "name",
                "description",
            ],
        )

        bid_no = first_present(
            record,
            [
                "bid_no",
                "bid_number",
                "b_bid_number",
                "BidNumber",
                "bidNumber",
                "bid_no_text",
                "ra_no",
                "id",
            ],
        )

        buyer = first_present(
            record,
            [
                "buyer_name",
                "b_buyer_name",
                "department",
                "department_name",
                "organisation",
                "organization",
                "organisation_name",
                "ministry",
                "buyer",
            ],
        )

        location = first_present(
            record,
            [
                "location",
                "state",
                "city",
                "buyer_state",
                "delivery_location",
            ],
        )

        deadline = first_present(
            record,
            [
                "end_date",
                "bid_end_date",
                "b_end_date",
                "BidEndDate",
                "bid_end_date_time",
                "closing_date",
            ],
        )

        publish_date = first_present(
            record,
            [
                "start_date",
                "bid_start_date",
                "b_start_date",
                "BidStartDate",
                "created_at",
            ],
        )

        value_raw = first_present(
            record,
            [
                "estimated_value",
                "bid_value",
                "b_bid_value",
                "value",
                "amount",
                "emd",
            ],
        )

        if not title and bid_no:
            title = f"GeM Bid {bid_no}"

        if not title:
            return None

        title = clip_text(str(title), 500)
        bid_no = clip_text(str(bid_no), 240) if bid_no else stable_id(title)

        deadline_text = clip_text(str(deadline), 100) if deadline else None
        deadline_dt = parse_gem_datetime(deadline_text)

        publish_dt = parse_gem_datetime(str(publish_date)) if publish_date else None
        budget_max = parse_money(value_raw)

        link = self.build_bid_link(record, bid_no)

        description = clean_text(
            " ".join(
                [
                    str(title or ""),
                    str(buyer or ""),
                    str(search_term or ""),
                ]
            )
        )

        analysis = analyze_tender(
            title=title,
            department=clip_text(str(buyer), 500) if buyer else None,
            description=description,
            deadline_dt=deadline_dt,
            budget_max=budget_max,
        )

        return {
            "source": "gem",
            "source_tender_id": bid_no,
            "title": title,
            "department": clip_text(str(buyer), 500) if buyer else None,
            "organization": clip_text(str(buyer), 500) if buyer else None,
            "location": clip_text(str(location), 255) if location else "India",
            "state": None,
            "city": None,
            "category": clip_text(analysis["ai_category"], 100),
            "tender_type": "GeM Bid",
            "deadline": deadline_text,
            "deadline_dt": deadline_dt,
            "publish_date": publish_dt,
            "budget_min": None,
            "budget_max": budget_max,
            "emd_amount": None,
            "link": link,
            "pdf_url": None,
            "description": description,
            "eligibility": None,
            "contact_info": "Refer bid document on GeM portal",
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

    def parse_html_payload(
        self,
        html: str,
        search_term: str,
    ) -> list[dict[str, Any]]:
        soup = BeautifulSoup(html, "lxml")
        parsed: list[dict[str, Any]] = []

        # Common fallback: parse cards/rows/anchors containing GEM bid numbers.
        nodes = soup.find_all(["div", "li", "tr", "article"])

        for node in nodes:
            text = clean_text(node.get_text(" "))

            if len(text) < 20 or len(text) > 1200:
                continue

            lowered = text.lower()

            if "gem/" not in lowered and "bid" not in lowered:
                continue

            anchor = node.find("a", href=True)
            link = urljoin(GEM_ALL_BIDS_URL, anchor["href"]) if anchor else GEM_ALL_BIDS_URL

            title = self.guess_title_from_text(text)

            if not title:
                continue

            bid_no = extract_bid_number(text) or stable_id(title)
            deadline_text = extract_deadline_text(text)
            deadline_dt = parse_gem_datetime(deadline_text)

            analysis = analyze_tender(
                title=title,
                department=None,
                description=text,
                deadline_dt=deadline_dt,
                budget_max=None,
            )

            parsed.append(
                {
                    "source": "gem",
                    "source_tender_id": clip_text(bid_no, 240),
                    "title": clip_text(title, 500),
                    "department": None,
                    "organization": None,
                    "location": "India",
                    "state": None,
                    "city": None,
                    "category": clip_text(analysis["ai_category"], 100),
                    "tender_type": "GeM Bid",
                    "deadline": clip_text(deadline_text, 100),
                    "deadline_dt": deadline_dt,
                    "publish_date": None,
                    "budget_min": None,
                    "budget_max": None,
                    "emd_amount": None,
                    "link": link,
                    "pdf_url": None,
                    "description": clip_text(text, 2000),
                    "eligibility": None,
                    "contact_info": "Refer bid document on GeM portal",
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

        return parsed

    def parse_homepage_fallback(self, html: str, limit: int) -> list[dict[str, Any]]:
        parsed = self.parse_html_payload(html, search_term="homepage")
        return parsed[:limit]

    def guess_title_from_text(self, text: str) -> str | None:
        text = clean_text(text)

        if not text:
            return None

        # Remove excessive labels but keep meaningful title.
        bad_prefixes = [
            "bid no",
            "bid number",
            "items",
            "quantity",
            "department",
        ]

        chunks = [chunk.strip(" :-|") for chunk in text.split("  ") if chunk.strip()]

        for chunk in chunks:
            lowered = chunk.lower()

            if len(chunk) < 8:
                continue

            if any(lowered.startswith(prefix) for prefix in bad_prefixes):
                continue

            return chunk

        return text[:500]

    def build_bid_link(self, record: dict[str, Any], bid_no: str | None) -> str:
        direct_url = first_present(
            record,
            [
                "url",
                "link",
                "bid_url",
                "view_url",
                "detail_url",
            ],
        )

        if direct_url:
            return urljoin(GEM_ALL_BIDS_URL, str(direct_url))

        return GEM_ALL_BIDS_URL

    def dedupe_tenders(self, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        seen: set[str] = set()
        deduped: list[dict[str, Any]] = []

        for item in items:
            key = clean_text(
                f"{item.get('source')}|{item.get('source_tender_id')}|{item.get('title')}"
            ).lower()

            if key in seen:
                continue

            seen.add(key)
            deduped.append(item)

        return deduped

    async def upsert_tender(self, item: dict[str, Any]) -> str:
        item["source"] = clip_text(item.get("source"), 50) or "gem"
        item["source_tender_id"] = clip_text(item.get("source_tender_id"), 240)
        item["title"] = clip_text(item.get("title"), 500) or "Untitled GeM Bid"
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


def first_present(record: dict[str, Any], keys: list[str]) -> Any:
    for key in keys:
        value = record.get(key)

        if value not in [None, "", [], {}]:
            return value

    return None


def stable_id(value: str) -> str:
    value = clean_text(value)
    return f"gem-{abs(hash(value))}"


def parse_money(value: Any) -> int | None:
    if value in [None, ""]:
        return None

    text = str(value)
    cleaned = "".join(ch for ch in text if ch.isdigit())

    if not cleaned:
        return None

    try:
        return int(cleaned)
    except ValueError:
        return None


def parse_gem_datetime(value: str | None) -> datetime | None:
    formats = [
        "%d-%m-%Y %H:%M:%S",
        "%d/%m/%Y %H:%M:%S",
        "%d-%m-%Y %H:%M",
        "%d/%m/%Y %H:%M",
        "%d-%b-%Y %I:%M %p",
        "%d-%m-%Y %I:%M %p",
        "%d/%m/%Y %I:%M %p",
        "%d-%b-%Y",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d",
    ]

    return parse_datetime_with_formats(value, formats)


def extract_bid_number(text: str) -> str | None:
    text = clean_text(text)
    upper = text.upper()

    marker = "GEM/"
    index = upper.find(marker)

    if index == -1:
        return None

    candidate = text[index : index + 80].split(" ")[0].strip(" ,;|")
    return candidate or None


def extract_deadline_text(text: str) -> str | None:
    text = clean_text(text)

    markers = [
        "End Date",
        "Bid End Date",
        "Closing Date",
        "Due Date",
        "Last Date",
    ]

    lowered = text.lower()

    for marker in markers:
        index = lowered.find(marker.lower())

        if index == -1:
            continue

        snippet = text[index : index + 120]
        return snippet.replace(marker, "").strip(" :-|")

    return None