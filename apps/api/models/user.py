# models/user.py

import uuid
from datetime import datetime

from sqlalchemy import (
    ARRAY,
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from database import Base


def gen_uuid():
    return str(uuid.uuid4())


class Company(Base):
    __tablename__ = "companies"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)

    # Basic company profile
    name = Column(String(255), nullable=False)
    gst_number = Column(String(20), unique=True, nullable=True)
    pan_number = Column(String(12), unique=True, nullable=True)
    address = Column(Text, nullable=True)
    website = Column(String(255), nullable=True)
    phone = Column(String(20), nullable=True)

    # Business matching/profile fields
    industry = Column(ARRAY(String), default=list)
    keywords = Column(ARRAY(String), default=list)

    # Subscription / billing
    plan = Column(String(20), default="free")
    razorpay_subscription_id = Column(String(100), nullable=True)

    # Status and timestamps
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    users = relationship("User", back_populates="company")
    applications = relationship("Application", back_populates="company")
    documents = relationship("Document", back_populates="company")
    emd_records = relationship("EMDRecord", back_populates="company")


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)

    # Auth fields
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)

    # Profile fields
    full_name = Column(String(255), nullable=False)
    phone = Column(String(20), nullable=True)

    # Role and company
    role = Column(String(30), default="user")
    company_id = Column(
        UUID(as_uuid=False),
        ForeignKey("companies.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # Account status
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)

    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )
    last_login = Column(DateTime, nullable=True)

    # Relationships
    company = relationship("Company", back_populates="users")

    tender_statuses = relationship(
        "TenderStatus",
        back_populates="user",
        foreign_keys="TenderStatus.user_id",
    )

    assigned_tender_statuses = relationship(
        "TenderStatus",
        back_populates="assigned_user",
        foreign_keys="TenderStatus.assigned_to",
    )

    subscriptions = relationship("AlertSubscription", back_populates="user")
    notifications = relationship("Notification", back_populates="user")