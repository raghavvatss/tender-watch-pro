# services/scraper_service.py

"""
Compatibility wrapper.

Old code imported:
    from services.scraper_service import CpppScraperService

New scraper code lives in:
    services/scrapers/

Keep this file so older imports do not break.
"""

from services.scrapers.cppp import CpppScraperService
from services.scrapers.gem import GemScraperService
from services.scrapers.manager import ScraperManager

__all__ = [
    "CpppScraperService",
    "GemScraperService",
    "ScraperManager",
]