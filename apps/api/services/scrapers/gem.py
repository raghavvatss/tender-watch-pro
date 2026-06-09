# services/scrapers/gem.py

from datetime import datetime
from typing import Any
from urllib.parse import urljoin
import hashlib
import json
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


GEM_ALL_BIDS_URL = "https://bidplus.gem.gov.in/all-bids"
GEM_ALL_BIDS_DATA_URL = "https://bidplus.gem.gov.in/all-bids-data"


DEFAULT_GEM_SEARCH_TERMS = [
    # Manpower / outsourcing
    "manpower outsourcing",
    "manpower supply",
    "staffing services",
    "human resource outsourcing",
    "deployment of manpower",
    "professional manpower",
    "skilled manpower",
    "unskilled manpower",

    # Facility management / cleaning
    "facility management services",
    "housekeeping services",
    "cleaning services",
    "sanitation services",
    "mechanized cleaning",
    "operation and maintenance",
    "horticulture maintenance",
    "security services",

    # Skill / training / livelihood
    "skill development",
    "vocational training",
    "capacity building",
    "training program",
    "livelihood training",
    "placement linked training",
    "teacher training",
    "training partner",

    # IT / software / digital projects
    "software development",
    "web portal development",
    "application development",
    "mobile application development",
    "IT services",
    "system integrator",
    "cloud services",
    "helpdesk services",
    "call centre services",
    "contact center services",

    # Consulting / PMU
    "consultancy services",
    "project management unit",
    "PMU services",
    "professional services",
    "monitoring and evaluation",
    "third party assessment",

    # Healthcare / education support
    "healthcare manpower",
    "hospital manpower",
    "staff nurse",
    "educational lab",
    "smart classroom",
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

                    if not parsed:
                        preview = clean_text(response.text[:800])
                        content_type = response.headers.get("content-type", "unknown")

                        errors.append(
                            f"Search '{term}' returned 0 parsed records. "
                            f"Status={response.status_code}. "
                            f"Content-Type={content_type}. "
                            f"Preview={preview}"
                        )

                    parsed_tenders.extend(parsed)

                except Exception as exc:
                    errors.append(
                        f"Search '{term}' failed: {type(exc).__name__}: {str(exc)}"
                    )

            parsed_tenders = self.dedupe_tenders(parsed_tenders)[:limit]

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
            verify=False,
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
        csrf_from_cookie = client.cookies.get("csrf_gem_cookie")

        if csrf_from_cookie:
            return csrf_from_cookie

        soup = BeautifulSoup(html, "lxml")

        meta = soup.find("meta", attrs={"name": "csrf-token"})
        if meta and meta.get("content"):
            return str(meta["content"])

        input_node = soup.find("input", attrs={"name": "csrf_bd_gem_nk"})
        if input_node and input_node.get("value"):
            return str(input_node["value"])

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

        try:
            data = json.loads(response_text)

            parsed_from_json = self.parse_json_payload(data, search_term=search_term)
            if parsed_from_json:
                return parsed_from_json

            # GeM commonly returns a nested stringified JSON object:
            # {"status":1, "code":200, "message":"Bid result", "response":"{\"docs\":[...]}"}
            if isinstance(data, dict):
                nested_response = data.get("response")

                if isinstance(nested_response, str):
                    try:
                        nested_data = json.loads(nested_response)

                        parsed_nested = self.parse_json_payload(
                            nested_data,
                            search_term=search_term,
                        )

                        if parsed_nested:
                            return parsed_nested

                    except Exception:
                        pass

            html_fragments = self.extract_html_fragments_from_json(data)
            parsed_from_fragments: list[dict[str, Any]] = []

            for fragment in html_fragments:
                parsed_from_fragments.extend(
                    self.parse_html_payload(fragment, search_term=search_term)
                )

            if parsed_from_fragments:
                return parsed_from_fragments

        except Exception:
            pass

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

        if isinstance(data, str):
            try:
                nested = json.loads(data)
                return self.extract_records_from_json(nested)
            except Exception:
                return []

        if not isinstance(data, dict):
            return []

        possible_keys = [
            "docs",
            "data",
            "searchdata",
            "result",
            "results",
            "bids",
            "bidlists",
            "response",
            "aaData",
        ]

        for key in possible_keys:
            value = data.get(key)

            if isinstance(value, list):
                return value

            if isinstance(value, str):
                try:
                    nested = json.loads(value)
                    nested_records = self.extract_records_from_json(nested)

                    if nested_records:
                        return nested_records

                except Exception:
                    continue

            if isinstance(value, dict):
                nested = self.extract_records_from_json(value)

                if nested:
                    return nested

        return []

    def extract_html_fragments_from_json(self, data: Any) -> list[str]:
        fragments: list[str] = []

        if isinstance(data, str):
            if "<" in data and ">" in data:
                fragments.append(data)

            return fragments

        if isinstance(data, list):
            for item in data:
                fragments.extend(self.extract_html_fragments_from_json(item))

            return fragments

        if isinstance(data, dict):
            for value in data.values():
                fragments.extend(self.extract_html_fragments_from_json(value))

        return fragments

    def normalize_json_record(
        self,
        record: dict[str, Any],
        search_term: str,
    ) -> dict[str, Any] | None:
        title_raw = first_present(
            record,
            [
                "title",
                "bid_title",
                "b_title",
                "BidTitle",
                "item_title",
                "item_name",
                "item_category",
                "itemCategory",
                "bid_item",
                "bidItem",
                "bid_item_category",
                "b_category_name",
                "b_item_title",
                "b_item_category",
                "bd_category_name",
                "name",
                "description",
            ],
        )

        bid_no_raw = first_present(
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
                "b_id",
                "_id",
            ],
        )

        buyer_raw = first_present(
            record,
            [
                "buyer_name",
                "b_buyer_name",
                "b_buyer",
                "b_buyer_dept",
                "b_ministry",
                "b_department",
                "b_organisation",
                "b_organization",
                "department",
                "department_name",
                "organisation",
                "organization",
                "organisation_name",
                "organization_name",
                "ministry",
                "buyer",
            ],
        )

        location_raw = first_present(
            record,
            [
                "location",
                "state",
                "city",
                "buyer_state",
                "delivery_location",
                "consignee_location",
                "b_state",
                "b_city",
            ],
        )

        deadline_raw = first_present(
            record,
            [
                "end_date",
                "bid_end_date",
                "b_end_date",
                "BidEndDate",
                "bid_end_date_time",
                "closing_date",
                "due_date",
                "final_end_date_sort",
            ],
        )

        publish_raw = first_present(
            record,
            [
                "start_date",
                "bid_start_date",
                "b_start_date",
                "BidStartDate",
                "created_at",
                "publish_date",
                "final_start_date_sort",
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
                "estimated_cost",
                "b_estimated_value",
                "b_total_value",
            ],
        )

        title = clean_text(stringify_value(title_raw))
        bid_no = clean_text(stringify_value(bid_no_raw))
        buyer = clean_text(stringify_value(buyer_raw))
        location = clean_text(stringify_value(location_raw))
        deadline_text = clean_text(stringify_value(deadline_raw))
        publish_text = clean_text(stringify_value(publish_raw))

        if not title and bid_no:
            title = f"GeM Bid {bid_no}"

        if not title or len(title) < 8:
            return None

        if is_gem_noise_text(title):
            return None

        bid_number_from_title = extract_bid_number(title)

        if not bid_no:
            bid_no = bid_number_from_title or stable_id(title)

        # If b_id/id was selected before b_bid_number, keep a stable GeM-style source id.
        if bid_number_from_title and not bid_no.upper().startswith("GEM/"):
            bid_no = bid_number_from_title

        title = clip_text(title, 500) or "Untitled GeM Bid"
        bid_no = clip_text(bid_no, 240)

        deadline_text = clip_text(deadline_text, 100)
        deadline_dt = parse_gem_datetime(deadline_text)

        publish_dt = parse_gem_datetime(publish_text) if publish_text else None
        budget_max = parse_money(value_raw)

        link = self.build_bid_link(record, bid_no)

        description = clean_text(
            " ".join(
                [
                    title or "",
                    buyer or "",
                    location or "",
                    search_term or "",
                ]
            )
        )

        analysis = analyze_tender(
            title=title,
            department=clip_text(buyer, 500) if buyer else None,
            description=description,
            deadline_dt=deadline_dt,
            budget_max=budget_max,
        )

        return {
            "source": "gem",
            "source_tender_id": bid_no,
            "title": title,
            "department": clip_text(buyer, 500) if buyer else None,
            "organization": clip_text(buyer, 500) if buyer else None,
            "location": clip_text(location, 255) if location else "India",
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

        nodes = soup.find_all(["div", "li", "tr", "article"])

        for node in nodes:
            text = clean_text(node.get_text(" "))

            if len(text) < 30 or len(text) > 1500:
                continue

            if is_gem_noise_text(text):
                continue

            bid_no = extract_bid_number(text)

            # For HTML fallback, require actual GeM bid number.
            # This prevents navbar/search labels getting saved as tenders.
            if not bid_no:
                continue

            anchor = node.find("a", href=True)
            link = urljoin(GEM_ALL_BIDS_URL, anchor["href"]) if anchor else GEM_ALL_BIDS_URL

            title = extract_gem_title(text)

            if not title or is_gem_noise_text(title):
                continue

            buyer = extract_labeled_value(
                text,
                [
                    "Department Name",
                    "Department",
                    "Organisation Name",
                    "Organization Name",
                    "Organisation",
                    "Organization",
                    "Ministry",
                    "Buyer",
                ],
            )

            location = extract_labeled_value(
                text,
                [
                    "Location",
                    "State",
                    "Delivery Location",
                    "Consignee Location",
                ],
            )

            deadline_text = extract_labeled_value(
                text,
                [
                    "Bid End Date",
                    "End Date",
                    "Closing Date",
                    "Due Date",
                    "Last Date",
                ],
            ) or extract_deadline_text(text)

            deadline_dt = parse_gem_datetime(deadline_text)

            description = clean_text(
                " ".join(
                    [
                        title or "",
                        buyer or "",
                        location or "",
                        search_term or "",
                        text[:500],
                    ]
                )
            )

            analysis = analyze_tender(
                title=title,
                department=buyer,
                description=description,
                deadline_dt=deadline_dt,
                budget_max=None,
            )

            parsed.append(
                {
                    "source": "gem",
                    "source_tender_id": clip_text(bid_no, 240),
                    "title": clip_text(title, 500),
                    "department": clip_text(buyer, 500) if buyer else None,
                    "organization": clip_text(buyer, 500) if buyer else None,
                    "location": clip_text(location, 255) if location else "India",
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
                    "description": clip_text(description, 2000),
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
            return urljoin(GEM_ALL_BIDS_URL, stringify_value(direct_url))

        return GEM_ALL_BIDS_URL

    def dedupe_tenders(self, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        seen: set[str] = set()
        deduped: list[dict[str, Any]] = []

        for item in items:
            source = clean_text(str(item.get("source") or "gem")).lower()
            source_id = clean_text(str(item.get("source_tender_id") or "")).lower()
            title = clean_text(str(item.get("title") or "")).lower()

            key = f"{source}|{source_id}|{title}"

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

        # Do not use generic all-bids URL for dedupe.
        # Otherwise every GeM row can overwrite the previous GeM row.
        if link and link != GEM_ALL_BIDS_URL:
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


def stringify_value(value: Any) -> str:
    if value is None:
        return ""

    if isinstance(value, str):
        return value

    if isinstance(value, (int, float)):
        return str(value)

    if isinstance(value, list):
        return " ".join(stringify_value(item) for item in value)

    if isinstance(value, dict):
        return " ".join(stringify_value(item) for item in value.values())

    return str(value)


def stable_id(value: str) -> str:
    value = clean_text(value)
    digest = hashlib.sha1(value.encode("utf-8")).hexdigest()[:16]
    return f"gem-{digest}"


def parse_money(value: Any) -> int | None:
    if value in [None, ""]:
        return None

    text = clean_text(stringify_value(value)).lower()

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


def parse_gem_datetime(value: str | None) -> datetime | None:
    formats = [
        "%Y-%m-%dT%H:%M:%SZ",
        "%Y-%m-%dT%H:%M:%S.%fZ",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d",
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
    ]

    return parse_datetime_with_formats(value, formats)


def extract_bid_number(text: str) -> str | None:
    text = clean_text(text)

    pattern = re.compile(r"GEM/\d{4}/[A-Z]/\d+", flags=re.IGNORECASE)
    match = pattern.search(text)

    if match:
        return match.group(0).upper()

    upper = text.upper()
    marker = "GEM/"
    index = upper.find(marker)

    if index == -1:
        return None

    candidate = text[index: index + 80].split(" ")[0].strip(" ,;|")
    return candidate.upper() if candidate else None


def extract_deadline_text(text: str) -> str | None:
    text = clean_text(text)

    markers = [
        "Bid End Date",
        "End Date",
        "Closing Date",
        "Due Date",
        "Last Date",
    ]

    lowered = text.lower()

    for marker in markers:
        index = lowered.find(marker.lower())

        if index == -1:
            continue

        snippet = text[index: index + 120]
        return snippet.replace(marker, "").strip(" :-|")

    return None


def is_gem_noise_text(text: str | None) -> bool:
    if not text:
        return True

    lowered = clean_text(text).lower()

    noise_phrases = [
        "bid listing advance search",
        "products services content forward auction",
        "ongoing auctions fa buyer",
        "bid ongoing bids bid/ra status",
        "bid/ra status",
        "advance search",
        "search bid",
        "sort by",
        "showing results",
        "login",
        "captcha",
        "terms and conditions",
        "privacy policy",
        "site map",
        "skip to main content",
    ]

    return any(phrase in lowered for phrase in noise_phrases)


def extract_labeled_value(text: str, labels: list[str]) -> str | None:
    text = clean_text(text)

    if not text:
        return None

    boundary_labels = [
        "Bid No",
        "Bid Number",
        "Items",
        "Item",
        "Item Category",
        "Bid Title",
        "Title",
        "Quantity",
        "Department Name",
        "Department",
        "Organisation Name",
        "Organization Name",
        "Organisation",
        "Organization",
        "Ministry",
        "Buyer",
        "Start Date",
        "Bid Start Date",
        "End Date",
        "Bid End Date",
        "Closing Date",
        "Due Date",
        "Location",
        "State",
        "Delivery Location",
        "Consignee Location",
        "EMD",
        "Estimated Value",
        "Bid Value",
    ]

    for label in labels:
        pattern = re.compile(
            rf"{re.escape(label)}\s*[:\-]?\s*(.+)",
            flags=re.IGNORECASE,
        )

        match = pattern.search(text)

        if not match:
            continue

        value = match.group(1).strip(" :-|")

        for boundary in boundary_labels:
            if boundary.lower() == label.lower():
                continue

            boundary_index = value.lower().find(boundary.lower())

            if boundary_index > 0:
                value = value[:boundary_index].strip(" :-|")
                break

        value = clean_text(value)

        if value and len(value) >= 2 and not is_gem_noise_text(value):
            return clip_text(value, 500)

    return None


def extract_gem_title(text: str) -> str | None:
    text = clean_text(text)

    if not text:
        return None

    title = extract_labeled_value(
        text,
        [
            "Bid Title",
            "Item Category",
            "Items",
            "Item",
            "Title",
        ],
    )

    if title and not is_gem_noise_text(title):
        return clip_text(title, 500)

    bid_no = extract_bid_number(text)
    cleaned = text

    if bid_no:
        cleaned = cleaned.replace(bid_no, " ")

    cleaned = re.sub(r"Bid\s*No\.?\s*[:\-]?", " ", cleaned, flags=re.IGNORECASE)
    cleaned = clean_text(cleaned)

    for boundary in [
        "Department Name",
        "Organisation Name",
        "Organization Name",
        "Organisation",
        "Organization",
        "Ministry",
        "Buyer",
        "Quantity",
        "Bid Start Date",
        "Bid End Date",
        "Start Date",
        "End Date",
        "Location",
        "State",
        "EMD",
        "Estimated Value",
    ]:
        index = cleaned.lower().find(boundary.lower())

        if index > 15:
            cleaned = cleaned[:index].strip(" :-|")
            break

    if len(cleaned) < 8:
        return None

    if is_gem_noise_text(cleaned):
        return None

    return clip_text(cleaned, 500)