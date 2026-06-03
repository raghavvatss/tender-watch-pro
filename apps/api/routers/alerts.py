# routers/alerts.py

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from middleware.auth import get_current_user
from models.notification import AlertSubscription
from models.tender import Tender
from models.user import User


router = APIRouter()


class AlertCreateRequest(BaseModel):
    name: Optional[str] = None
    keywords: list[str] = Field(default_factory=list)
    categories: list[str] = Field(default_factory=list)
    frequency: str = "daily"
    active: bool = True


class AlertUpdateRequest(BaseModel):
    name: Optional[str] = None
    keywords: Optional[list[str]] = None
    categories: Optional[list[str]] = None
    frequency: Optional[str] = None
    active: Optional[bool] = None


def clean_list(values: list[str] | None) -> list[str]:
    if not values:
        return []

    cleaned = []

    for value in values:
        item = value.strip()

        if item:
            cleaned.append(item)

    return cleaned


def serialize_alert(alert: AlertSubscription) -> dict:
    return {
        "id": alert.id,
        "name": getattr(alert, "name", None) or build_alert_name(alert),
        "keywords": alert.keywords or [],
        "categories": alert.categories or [],
        "frequency": alert.frequency,
        "active": alert.active,
        "created_at": alert.created_at.isoformat() if alert.created_at else None,
    }


def build_alert_name(alert: AlertSubscription) -> str:
    keywords = alert.keywords or []
    categories = alert.categories or []

    if categories:
        return f"{categories[0]} Alert"

    if keywords:
        return f"{keywords[0].title()} Alert"

    return "Tender Alert"


@router.get("/")
async def list_alerts(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AlertSubscription)
        .where(AlertSubscription.user_id == current_user.id)
        .order_by(AlertSubscription.created_at.desc())
    )

    alerts = result.scalars().all()

    return {
        "data": [serialize_alert(alert) for alert in alerts],
        "total": len(alerts),
    }


@router.post("/")
async def create_alert(
    payload: AlertCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    keywords = clean_list(payload.keywords)
    categories = clean_list(payload.categories)

    if not keywords and not categories:
        raise HTTPException(
            status_code=400,
            detail="Add at least one keyword or category.",
        )

    if payload.frequency not in ["instant", "daily", "weekly"]:
        raise HTTPException(
            status_code=400,
            detail="frequency must be instant, daily, or weekly.",
        )

    alert = AlertSubscription(
        user_id=current_user.id,
        keywords=keywords,
        categories=categories,
        frequency=payload.frequency,
        active=payload.active,
        created_at=datetime.utcnow(),
    )

    # Only set name if your model has name column.
    # This keeps the router safe even if DB/model does not have name yet.
    if hasattr(alert, "name"):
        alert.name = payload.name or None

    db.add(alert)
    await db.commit()
    await db.refresh(alert)

    return {
        "message": "Alert created",
        "alert": serialize_alert(alert),
    }


@router.patch("/{alert_id}")
async def update_alert(
    alert_id: str,
    payload: AlertUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AlertSubscription).where(
            AlertSubscription.id == alert_id,
            AlertSubscription.user_id == current_user.id,
        )
    )

    alert = result.scalar_one_or_none()

    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    if payload.keywords is not None:
        alert.keywords = clean_list(payload.keywords)

    if payload.categories is not None:
        alert.categories = clean_list(payload.categories)

    if payload.frequency is not None:
        if payload.frequency not in ["instant", "daily", "weekly"]:
            raise HTTPException(
                status_code=400,
                detail="frequency must be instant, daily, or weekly.",
            )

        alert.frequency = payload.frequency

    if payload.active is not None:
        alert.active = payload.active

    if payload.name is not None and hasattr(alert, "name"):
        alert.name = payload.name

    if hasattr(alert, "updated_at"):
        alert.updated_at = datetime.utcnow()

    await db.commit()
    await db.refresh(alert)

    return {
        "message": "Alert updated",
        "alert": serialize_alert(alert),
    }


@router.delete("/{alert_id}")
async def delete_alert(
    alert_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AlertSubscription).where(
            AlertSubscription.id == alert_id,
            AlertSubscription.user_id == current_user.id,
        )
    )

    alert = result.scalar_one_or_none()

    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    await db.delete(alert)
    await db.commit()

    return {
        "message": "Alert deleted",
        "id": alert_id,
    }


@router.get("/{alert_id}/matches")
async def get_alert_matches(
    alert_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AlertSubscription).where(
            AlertSubscription.id == alert_id,
            AlertSubscription.user_id == current_user.id,
        )
    )

    alert = result.scalar_one_or_none()

    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    tender_result = await db.execute(
        select(Tender).where(Tender.is_active == True)
    )

    tenders = tender_result.scalars().all()

    matches = []

    alert_keywords = [keyword.lower() for keyword in alert.keywords or []]
    alert_categories = [category.lower() for category in alert.categories or []]

    for tender in tenders:
        searchable_text = " ".join(
            [
                tender.title or "",
                tender.department or "",
                tender.organization or "",
                tender.category or "",
                tender.ai_category or "",
                tender.ai_summary or "",
                " ".join(tender.ai_keywords or []),
            ]
        ).lower()

        keyword_match = any(keyword in searchable_text for keyword in alert_keywords)

        category_match = any(
            category in [
                (tender.category or "").lower(),
                (tender.ai_category or "").lower(),
            ]
            for category in alert_categories
        )

        if keyword_match or category_match:
            matches.append(
                {
                    "id": tender.id,
                    "title": tender.title,
                    "department": tender.department,
                    "organization": tender.organization,
                    "category": tender.category,
                    "ai_category": tender.ai_category,
                    "ai_match_score": tender.ai_match_score,
                    "deadline": tender.deadline,
                    "link": tender.link,
                }
            )

    return {
        "alert": serialize_alert(alert),
        "matches": matches,
        "count": len(matches),
    }