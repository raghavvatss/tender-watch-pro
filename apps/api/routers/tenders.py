# routers/tenders.py

from datetime import datetime, timedelta
from math import ceil
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from middleware.auth import get_current_user
from models.tender import Tender, TenderStatus
from models.user import User
from services.ai_service import analyze_tender


router = APIRouter()


class TenderStatusUpdate(BaseModel):
    status: str
    notes: Optional[str] = None


def serialize_tender(
    tender: Tender,
    user_status: TenderStatus | None = None,
) -> dict:
    return {
        "id": tender.id,
        "source": tender.source,
        "source_tender_id": tender.source_tender_id,

        "title": tender.title,
        "department": tender.department,
        "organization": tender.organization,

        "location": tender.location,
        "state": tender.state,
        "city": tender.city,

        "category": tender.category,
        "tender_type": tender.tender_type,

        "deadline": tender.deadline,
        "deadline_dt": tender.deadline_dt.isoformat() if tender.deadline_dt else None,
        "publish_date": tender.publish_date.isoformat() if tender.publish_date else None,

        "budget_min": tender.budget_min,
        "budget_max": tender.budget_max,
        "emd_amount": tender.emd_amount,

        # Important: frontend uses link, not source_url
        "link": tender.link,
        "pdf_url": tender.pdf_url,

        "description": tender.description,
        "eligibility": tender.eligibility,
        "contact_info": tender.contact_info,

        "ai_summary": tender.ai_summary,
        "ai_category": tender.ai_category,
        "ai_keywords": tender.ai_keywords or [],
        "ai_risk_level": tender.ai_risk_level,
        "ai_who_should_apply": tender.ai_who_should_apply,
        "ai_match_score": tender.ai_match_score,

        "alert_sent": tender.alert_sent,
        "is_active": tender.is_active,

        "scraped_at": tender.scraped_at.isoformat() if tender.scraped_at else None,
        "created_at": tender.created_at.isoformat() if tender.created_at else None,
        "updated_at": tender.updated_at.isoformat() if tender.updated_at else None,

        "user_status": user_status.status if user_status else "new",
        "user_notes": user_status.notes if user_status else None,

        # frontend compatibility aliases
        "my_status": user_status.status if user_status else "new",
        "my_notes": user_status.notes if user_status else None,
    }


@router.get("/")
async def list_tenders(
    keyword: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    sort_by: str = Query(default="scraped_at"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conditions = [Tender.is_active == True]

    if keyword:
        search = f"%{keyword}%"
        conditions.append(
            or_(
                Tender.title.ilike(search),
                Tender.department.ilike(search),
                Tender.organization.ilike(search),
                Tender.description.ilike(search),
                Tender.ai_summary.ilike(search),
            )
        )

    if category:
        conditions.append(Tender.category == category)

    if state:
        conditions.append(Tender.state == state)

    total_result = await db.execute(
        select(func.count(Tender.id)).where(*conditions)
    )
    total = total_result.scalar() or 0

    query = select(Tender).where(*conditions)

    if sort_by == "deadline":
        query = query.order_by(Tender.deadline_dt.asc().nulls_last())
    elif sort_by == "budget_max":
        query = query.order_by(Tender.budget_max.desc().nulls_last())
    else:
        query = query.order_by(Tender.scraped_at.desc().nulls_last())

    offset = (page - 1) * limit

    result = await db.execute(query.offset(offset).limit(limit))
    tenders = result.scalars().all()

    tender_ids = [tender.id for tender in tenders]

    status_map: dict[str, TenderStatus] = {}

    if tender_ids:
        status_result = await db.execute(
            select(TenderStatus).where(
                TenderStatus.user_id == current_user.id,
                TenderStatus.tender_id.in_(tender_ids),
            )
        )

        statuses = status_result.scalars().all()
        status_map = {status.tender_id: status for status in statuses}

    return {
        "data": [
            serialize_tender(tender, status_map.get(tender.id))
            for tender in tenders
        ],
        "total": total,
        "page": page,
        "limit": limit,
        "pages": ceil(total / limit) if limit else 1,
    }


@router.get("/{tender_id}")
async def get_tender(
    tender_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Tender).where(Tender.id == tender_id)
    )
    tender = result.scalar_one_or_none()

    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")

    status_result = await db.execute(
        select(TenderStatus).where(
            TenderStatus.user_id == current_user.id,
            TenderStatus.tender_id == tender_id,
        )
    )
    user_status = status_result.scalar_one_or_none()

    return serialize_tender(tender, user_status)


@router.patch("/{tender_id}/status")
async def update_tender_status(
    tender_id: str,
    payload: TenderStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tender_result = await db.execute(
        select(Tender).where(Tender.id == tender_id)
    )
    tender = tender_result.scalar_one_or_none()

    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")

    status_result = await db.execute(
        select(TenderStatus).where(
            TenderStatus.user_id == current_user.id,
            TenderStatus.tender_id == tender_id,
        )
    )
    tender_status = status_result.scalar_one_or_none()

    if tender_status:
        tender_status.status = payload.status
        tender_status.notes = payload.notes
        tender_status.updated_at = datetime.utcnow()
    else:
        tender_status = TenderStatus(
            user_id=current_user.id,
            tender_id=tender_id,
            status=payload.status,
            notes=payload.notes,
        )
        db.add(tender_status)

    await db.commit()
    await db.refresh(tender_status)

    return {
        "message": "Tender status updated",
        "status": tender_status.status,
        "notes": tender_status.notes,
    }


@router.post("/seed-test")
async def seed_test_tenders(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sample_tenders = [
        {
            "title": "Supply & Installation of 33/11 KV Substation — CPWD",
            "department": "Central Public Works Department",
            "organization": "CPWD",
            "location": "Delhi",
            "state": "Delhi",
            "category": "Electrical",
            "deadline": "18 May 2026",
            "deadline_dt": datetime.utcnow() + timedelta(days=7),
            "budget_max": 25000000,
            "emd_amount": 500000,
            "link": "https://example.com/tender/cpwd-substation",
            "description": "Electrical substation installation and related infrastructure work.",
            "source": "seed",
            "source_tender_id": "SEED-CPWD-001",
        },
        {
            "title": "4-Lane Highway Construction Package 7 — NHAI",
            "department": "National Highways Authority of India",
            "organization": "NHAI",
            "location": "Rajasthan",
            "state": "Rajasthan",
            "category": "Civil / Construction",
            "deadline": "2 Jun 2026",
            "deadline_dt": datetime.utcnow() + timedelta(days=20),
            "budget_max": 180000000,
            "emd_amount": 2500000,
            "link": "https://example.com/tender/nhai-highway",
            "description": "Civil construction package for highway development.",
            "source": "seed",
            "source_tender_id": "SEED-NHAI-002",
        },
        {
            "title": "Cloud Data Center Management & IT Infrastructure — NIC",
            "department": "National Informatics Centre",
            "organization": "NIC",
            "location": "Pan India",
            "state": "India",
            "category": "IT / Software",
            "deadline": "25 May 2026",
            "deadline_dt": datetime.utcnow() + timedelta(days=12),
            "budget_max": 45000000,
            "emd_amount": 1000000,
            "link": "https://example.com/tender/nic-cloud",
            "description": "IT infrastructure, cloud operations, and managed services.",
            "source": "seed",
            "source_tender_id": "SEED-NIC-003",
        },
    ]

    created = 0
    skipped_existing = 0

    for item in sample_tenders:
        existing_result = await db.execute(
            select(Tender).where(
                Tender.source == item["source"],
                Tender.source_tender_id == item["source_tender_id"],
            )
        )
        existing = existing_result.scalar_one_or_none()

        if existing:
            skipped_existing += 1
            continue

        analysis = analyze_tender(
            title=item["title"],
            department=item["department"],
            description=item["description"],
            deadline_dt=item["deadline_dt"],
            budget_max=item["budget_max"],
        )

        tender = Tender(
            **item,
            tender_type="Government Tender",
            city=None,
            budget_min=None,
            pdf_url=None,
            eligibility=None,
            contact_info="Refer tender document",
            ai_summary=analysis["ai_summary"],
            ai_category=analysis["ai_category"],
            ai_keywords=analysis["ai_keywords"],
            ai_risk_level=analysis["ai_risk_level"],
            ai_who_should_apply=analysis["ai_who_should_apply"],
            ai_match_score=analysis["ai_match_score"],
            alert_sent=False,
            is_active=True,
            scraped_at=datetime.utcnow(),
        )

        db.add(tender)
        created += 1

    await db.commit()

    return {
        "message": "Seed tender operation completed",
        "created": created,
        "skipped_existing": skipped_existing,
    }