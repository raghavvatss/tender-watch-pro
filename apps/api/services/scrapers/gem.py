# services/scrapers/gem.py

from typing import Any

from services.scrapers.base import BaseScraperService


class GemScraperService(BaseScraperService):
    source_key = "gem"
    source_name = "Government e-Marketplace"

    async def scrape_latest_tenders(self, limit: int = 25) -> dict[str, Any]:
        raise NotImplementedError(
            "GeM scraper is not implemented yet. "
            "The architecture is ready; implement GeM session/cookie/CSRF flow next."
        )