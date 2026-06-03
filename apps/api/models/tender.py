# models/tender.py

import uuid
from datetime import datetime

from sqlalchemy import (
    ARRAY,
    BigInteger,
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from database import Base


def gen_uuid():
    return str(uuid.uuid4())


class Tender(Base):
    __tablename__ = "tenders"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)

    # Source / dedupe fields
    source = Column(String(50), default="manual", index=True)
    source_tender_id = Column(String(255), nullable=True, index=True)

    # Main tender information
    title = Column(Text, nullable=False)
    department = Column(String(500), nullable=True)
    organization = Column(String(500), nullable=True)

    # Location
    location = Column(String(255), default="India")
    state = Column(String(100), nullable=True)
    city = Column(String(100), nullable=True)

    # Classification
    category = Column(String(100), nullable=True)
    tender_type = Column(String(100), nullable=True)

    # Dates
    deadline = Column(String(100), nullable=True)
    deadline_dt = Column(DateTime, nullable=True)
    publish_date = Column(DateTime, nullable=True)

    # Money fields
    budget_min = Column(BigInteger, nullable=True)
    budget_max = Column(BigInteger, nullable=True)
    emd_amount = Column(BigInteger, nullable=True)

    # Links / documents
    link = Column(Text, nullable=True)
    pdf_url = Column(Text, nullable=True)

    # Detail fields
    description = Column(Text, nullable=True)
    eligibility = Column(Text, nullable=True)
    contact_info = Column(Text, nullable=True)

    # AI fields
    ai_summary = Column(Text, nullable=True)
    ai_category = Column(String(100), nullable=True)
    ai_keywords = Column(ARRAY(String), default=list)
    ai_risk_level = Column(String(20), nullable=True)
    ai_who_should_apply = Column(Text, nullable=True)
    ai_match_score = Column(Integer, nullable=True)

    # Status flags
    alert_sent = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)

    # Timestamps
    scraped_at = Column(DateTime, default=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    statuses = relationship("TenderStatus", back_populates="tender")
    applications = relationship("Application", back_populates="tender")
    notifications = relationship("Notification", back_populates="tender")
    documents = relationship("Document", back_populates="tender")


class TenderStatus(Base):
    __tablename__ = "tender_statuses"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)

    user_id = Column(
        UUID(as_uuid=False),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    tender_id = Column(
        UUID(as_uuid=False),
        ForeignKey("tenders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    status = Column(String(30), default="new")
    notes = Column(Text, nullable=True)

    assigned_to = Column(
        UUID(as_uuid=False),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    user = relationship(
        "User",
        back_populates="tender_statuses",
        foreign_keys=[user_id],
    )

    assigned_user = relationship(
        "User",
        back_populates="assigned_tender_statuses",
        foreign_keys=[assigned_to],
    )

    tender = relationship("Tender", back_populates="statuses")  