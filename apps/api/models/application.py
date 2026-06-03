# models/application.py
import uuid
from datetime import datetime

from sqlalchemy import Column, String, Text, BigInteger, Boolean, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from database import Base


def gen_uuid():
    return str(uuid.uuid4())


class Application(Base):
    __tablename__ = "applications"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)

    company_id = Column(
        UUID(as_uuid=False),
        ForeignKey("companies.id"),
        nullable=False,
    )

    tender_id = Column(
        UUID(as_uuid=False),
        ForeignKey("tenders.id"),
        nullable=False,
    )

    created_by = Column(
        UUID(as_uuid=False),
        ForeignKey("users.id"),
        nullable=True,
    )

    status = Column(String(30), default="draft")
    bid_amount = Column(BigInteger, nullable=True)
    notes = Column(Text, nullable=True)

    proposal_url = Column(Text, nullable=True)

    submitted_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    company = relationship("Company", back_populates="applications")
    tender = relationship("Tender", back_populates="applications")
    documents = relationship("Document", back_populates="application")
    emd_records = relationship("EMDRecord", back_populates="application")


class Document(Base):
    __tablename__ = "documents"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)

    company_id = Column(
        UUID(as_uuid=False),
        ForeignKey("companies.id"),
        nullable=False,
    )

    tender_id = Column(
        UUID(as_uuid=False),
        ForeignKey("tenders.id"),
        nullable=True,
    )

    application_id = Column(
        UUID(as_uuid=False),
        ForeignKey("applications.id"),
        nullable=True,
    )

    file_name = Column(String(255), nullable=False)
    doc_type = Column(String(100), nullable=True)

    s3_key = Column(Text, nullable=True)
    file_url = Column(Text, nullable=True)
    file_size = Column(BigInteger, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)

    company = relationship("Company", back_populates="documents")
    tender = relationship("Tender", back_populates="documents")
    application = relationship("Application", back_populates="documents")


class EMDRecord(Base):
    __tablename__ = "emd_records"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)

    company_id = Column(
        UUID(as_uuid=False),
        ForeignKey("companies.id"),
        nullable=False,
    )

    application_id = Column(
        UUID(as_uuid=False),
        ForeignKey("applications.id"),
        nullable=True,
    )

    tender_id = Column(
        UUID(as_uuid=False),
        ForeignKey("tenders.id"),
        nullable=True,
    )

    amount = Column(BigInteger, nullable=False, default=0)

    payment_mode = Column(String(50), nullable=True)
    reference_number = Column(String(255), nullable=True)

    status = Column(String(30), default="pending")
    refund_status = Column(String(30), default="not_requested")

    paid_at = Column(DateTime, nullable=True)
    refunded_at = Column(DateTime, nullable=True)

    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    company = relationship("Company", back_populates="emd_records")
    application = relationship("Application", back_populates="emd_records")