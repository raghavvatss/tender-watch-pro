# models/notification.py

import uuid
from datetime import datetime

from sqlalchemy import (
    ARRAY,
    BigInteger,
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


class AlertSubscription(Base):
    __tablename__ = "alert_subscriptions"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)

    user_id = Column(
        UUID(as_uuid=False),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Alert matching rules
    keywords = Column(ARRAY(String), default=list)
    categories = Column(ARRAY(String), default=list)
    states = Column(ARRAY(String), default=list)

    # instant / daily / weekly
    frequency = Column(String(20), default="instant")

    active = Column(Boolean, default=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    user = relationship("User", back_populates="subscriptions")


class Notification(Base):
    __tablename__ = "notifications"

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
        nullable=True,
        index=True,
    )

    # email / in_app / system / alert
    type = Column(String(30), default="in_app")

    title = Column(String(500), nullable=True)
    message = Column(Text, nullable=True)

    is_read = Column(Boolean, default=False)

    # sent / failed / pending
    status = Column(String(20), default="sent")

    sent_at = Column(DateTime, default=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="notifications")
    tender = relationship("Tender", back_populates="notifications")


class LocalTender(Base):
    __tablename__ = "local_tenders"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)

    posted_by = Column(
        UUID(as_uuid=False),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title = Column(String(1000), nullable=False)
    description = Column(Text, nullable=True)

    category = Column(String(100), nullable=True)

    budget = Column(BigInteger, nullable=True)
    deadline = Column(DateTime, nullable=True)

    location = Column(String(255), nullable=True)
    contact_email = Column(String(255), nullable=True)

    pdf_url = Column(Text, nullable=True)

    # pending / approved / rejected
    status = Column(String(30), default="pending")

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )