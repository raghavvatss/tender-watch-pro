# routers/analytics.py

from datetime import datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from middleware.auth import get_current_user
from models.tender import Tender, TenderStatus
from models.user import User


router = APIRouter()


@router.get("/dashboard")
async def dashboard_metrics(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.utcnow()
    today_start = datetime(now.year, now.month, now.day)
    week_start = now - timedelta(days=7)

    total_tenders_result = await db.execute(
        select(func.count(Tender.id)).where(Tender.is_active == True)
    )
    total_tenders = total_tenders_result.scalar() or 0

    new_today_result = await db.execute(
        select(func.count(Tender.id)).where(
            Tender.is_active == True,
            Tender.scraped_at >= today_start,
        )
    )
    new_today = new_today_result.scalar() or 0

    new_this_week_result = await db.execute(
        select(func.count(Tender.id)).where(
            Tender.is_active == True,
            Tender.scraped_at >= week_start,
        )
    )
    new_this_week = new_this_week_result.scalar() or 0

    interested = await count_user_status(db, current_user.id, "interested")
    submitted = await count_user_status(db, current_user.id, "submitted")
    won = await count_user_status(db, current_user.id, "won")
    lost = await count_user_status(db, current_user.id, "lost")

    decided_total = won + lost
    win_rate = round((won / decided_total) * 100, 2) if decided_total > 0 else 0

    return {
        "total_tenders": total_tenders,
        "new_today": new_today,
        "new_this_week": new_this_week,
        "interested": interested,
        "submitted": submitted,
        "won": won,
        "lost": lost,
        "win_rate": win_rate,
    }


@router.get("/pipeline")
async def tender_pipeline(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    status_counts_result = await db.execute(
        select(TenderStatus.status, func.count(TenderStatus.id))
        .where(TenderStatus.user_id == current_user.id)
        .group_by(TenderStatus.status)
    )

    status_counts = {
        status: count for status, count in status_counts_result.all()
    }

    return {
        "new": status_counts.get("new", 0),
        "interested": status_counts.get("interested", 0),
        "submitted": status_counts.get("submitted", 0),
        "won": status_counts.get("won", 0),
        "lost": status_counts.get("lost", 0),
    }


@router.get("/ai-insights")
async def ai_insights(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.utcnow()
    week_start = now - timedelta(days=7)

    high_match_result = await db.execute(
        select(func.count(Tender.id)).where(
            Tender.is_active == True,
            Tender.ai_match_score >= 80,
        )
    )
    high_match_count = high_match_result.scalar() or 0

    expiring_soon_result = await db.execute(
        select(func.count(Tender.id)).where(
            Tender.is_active == True,
            Tender.deadline_dt != None,
            Tender.deadline_dt <= now + timedelta(days=7),
            Tender.deadline_dt >= now,
        )
    )
    expiring_soon_count = expiring_soon_result.scalar() or 0

    new_this_week_result = await db.execute(
        select(func.count(Tender.id)).where(
            Tender.is_active == True,
            Tender.scraped_at >= week_start,
        )
    )
    new_this_week = new_this_week_result.scalar() or 0

    interested = await count_user_status(db, current_user.id, "interested")
    submitted = await count_user_status(db, current_user.id, "submitted")

    insights = []

    if high_match_count > 0:
        insights.append(
            {
                "icon": "target",
                "type": "success",
                "message": f"{high_match_count} high-match tenders are available. Review them first for quick opportunity screening.",
            }
        )

    if expiring_soon_count > 0:
        insights.append(
            {
                "icon": "clock",
                "type": "warning",
                "message": f"{expiring_soon_count} tenders are closing within the next 7 days. Prioritize deadline-sensitive reviews.",
            }
        )

    if new_this_week > 0:
        insights.append(
            {
                "icon": "bell",
                "type": "info",
                "message": f"{new_this_week} new tenders were added this week. Keep checking fresh opportunities regularly.",
            }
        )

    if interested > 0 and submitted == 0:
        insights.append(
            {
                "icon": "send",
                "type": "warning",
                "message": "You have interested tenders but no submitted applications yet. Move qualified tenders into review or submission.",
            }
        )

    if not insights:
        insights.append(
            {
                "icon": "lightbulb",
                "type": "info",
                "message": "Start tracking tender statuses to unlock better pipeline and AI insights.",
            }
        )

    return {
        "insights": insights
    }


@router.get("/by-category")
async def tenders_by_category(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Tender.category, func.count(Tender.id))
        .where(Tender.is_active == True)
        .group_by(Tender.category)
        .order_by(func.count(Tender.id).desc())
    )

    return [
        {
            "category": category or "Uncategorized",
            "count": count,
        }
        for category, count in result.all()
    ]


@router.get("/by-department")
async def tenders_by_department(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Tender.department, func.count(Tender.id))
        .where(Tender.is_active == True)
        .group_by(Tender.department)
        .order_by(func.count(Tender.id).desc())
        .limit(10)
    )

    return [
        {
            "department": department or "Unknown",
            "count": count,
        }
        for department, count in result.all()
    ]


@router.get("/win-rate")
async def win_rate(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    won = await count_user_status(db, current_user.id, "won")
    lost = await count_user_status(db, current_user.id, "lost")

    total = won + lost
    rate = round((won / total) * 100, 2) if total > 0 else 0

    return {
        "won": won,
        "lost": lost,
        "total_decided": total,
        "win_rate": rate,
    }


async def count_user_status(
    db: AsyncSession,
    user_id,
    status: str,
) -> int:
    result = await db.execute(
        select(func.count(TenderStatus.id)).where(
            TenderStatus.user_id == user_id,
            TenderStatus.status == status,
        )
    )

    return result.scalar() or 0