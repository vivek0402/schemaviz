from datetime import datetime
from sqlalchemy import Column, DateTime, String, Text
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


class SchemaRecord(Base):
    """Persisted schema graph record. JSON blob for flexibility during early development."""

    __tablename__ = "schema_records"

    id = Column(String(36), primary_key=True)
    name = Column(String(255), nullable=False)
    payload = Column(Text, nullable=False)  # serialized SchemaGraph JSON
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
