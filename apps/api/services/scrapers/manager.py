# services/scrapers/manager.py

from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from services.scrapers.cppp import CpppScraperService
from services.scrapers.gem import GemScraperService


class ScraperManager:
    def __init__(self, db: AsyncSession):
        self.db = db

    def get_scraper(self, source: str):
        source = source.lower().strip()

        if source == "cppp":
            return CpppScraperService(self.db)

        if source == "gem":
            return GemScraperService(self.db)

        raise ValueError(f"Unknown scraper source: {source}")

    async def run(self, source: str, limit: int = 25) -> dict[str, Any]:
        scraper = self.get_scraper(source)
        return await scraper.scrape_latest_tenders(limit=limit)