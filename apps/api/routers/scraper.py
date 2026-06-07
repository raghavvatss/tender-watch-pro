# routers/scraper.py

import traceback

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from middleware.auth import get_current_user
from models.user import User
from services.scrapers.manager import ScraperManager


router = APIRouter()


SCRAPER_SOURCES = [
    {
        "key": "cppp",
        "name": "Central Public Procurement Portal",
        "status": "enabled",
        "description": "Scrapes latest tenders from the public CPPP eProcurement portal.",
    },
    {
        "key": "gem",
        "name": "Government e-Marketplace",
        "status": "planned",
        "description": "GeM scraper architecture is ready. Implementation is next.",
    },
    {
        "key": "eprocure",
        "name": "State / eProcure Portals",
        "status": "planned",
        "description": "Generic eProcurement/state portal scraping planned.",
    },
    {
        "key": "manual",
        "name": "Manual Tender Entry",
        "status": "enabled",
        "description": "Scrapes relevant bids from Government e-Marketplace using targeted search terms.",
    },
]


@router.get("/sources")
async def list_scraper_sources(
    current_user: User = Depends(get_current_user),
):
    return {"sources": SCRAPER_SOURCES}


@router.post("/run")
async def run_scraper(
    source: str = Query(default="cppp"),
    limit: int = Query(default=25, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        manager = ScraperManager(db)
        result = await manager.run(source=source, limit=limit)

        return {
            "message": "Scraper completed",
            "requested_by": current_user.email,
            "source_key": source,
            **result,
        }

    except NotImplementedError as exc:
        raise HTTPException(status_code=501, detail=str(exc))

    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    except Exception as exc:
        await db.rollback()

        print("========== SCRAPER ERROR ==========")
        print(traceback.format_exc())
        print("===================================")

        raise HTTPException(
            status_code=500,
            detail=f"Scraper failed: {type(exc).__name__}: {str(exc)}",
        )


@router.post("/cppp/latest")
async def scrape_cppp_latest(
    limit: int = Query(default=25, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        manager = ScraperManager(db)
        result = await manager.run(source="cppp", limit=limit)

        return {
            "message": "CPPP scrape completed",
            "requested_by": current_user.email,
            **result,
        }

    except Exception as exc:
        await db.rollback()

        print("========== CPPP SCRAPER ERROR ==========")
        print(traceback.format_exc())
        print("========================================")

        raise HTTPException(
            status_code=500,
            detail=f"CPPP scraper failed: {type(exc).__name__}: {str(exc)}",
        )