# services/scrapers/base.py

from datetime import datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession


class BaseScraperService:
    source_key = "base"
    source_name = "Base Scraper"

    def __init__(self, db: AsyncSession):
        self.db = db

    async def scrape_latest_tenders(self, limit: int = 25) -> dict[str, Any]:
        raise NotImplementedError("Scraper must implement scrape_latest_tenders().")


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


def parse_datetime_with_formats(
    value: str | None,
    formats: list[str],
) -> datetime | None:
    if not value:
        return None

    value = clean_text(value)

    for fmt in formats:
        try:
            return datetime.strptime(value, fmt)
        except ValueError:
            continue

    return None