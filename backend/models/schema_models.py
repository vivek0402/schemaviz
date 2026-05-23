from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field
import uuid


class ColumnType(str, Enum):
    TEXT = "TEXT"
    INT = "INT"
    FLOAT = "FLOAT"
    BOOL = "BOOL"
    DATE = "DATE"
    TIMESTAMP = "TIMESTAMP"
    JSON = "JSON"
    UUID = "UUID"
    OTHER = "OTHER"


class Column(BaseModel):
    name: str
    data_type: ColumnType
    is_primary_key: bool = False
    is_foreign_key: bool = False
    references_table: Optional[str] = None
    references_column: Optional[str] = None
    nullable: bool = True
    default_value: Optional[str] = None
    description: Optional[str] = None


class Table(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    schema_name: str = "public"
    columns: List[Column] = []
    row_count: Optional[int] = None
    description: Optional[str] = None
    table_type: Literal["fact", "dimension", "bridge", "staging", "unknown"] = "unknown"


class RelationshipType(str, Enum):
    ONE_TO_ONE = "ONE_TO_ONE"
    ONE_TO_MANY = "ONE_TO_MANY"
    MANY_TO_MANY = "MANY_TO_MANY"


class Relationship(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    source_table: str
    source_column: str
    target_table: str
    target_column: str
    relationship_type: RelationshipType
    inferred: bool = False
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)


class SchemaGraph(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    tables: List[Table] = []
    relationships: List[Relationship] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)
    metadata: Dict[str, Any] = {}
