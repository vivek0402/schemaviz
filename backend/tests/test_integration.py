"""
Integration tests — full pipeline from raw input to SchemaGraph.

Tests cover:
  - DDL → parse → infer → layout (no HTTP)
  - Star schema: 1 fact + 3 dimension tables, 3 explicit FK relationships
  - Bridge table: MANY_TO_MANY relationship detected
  - Orphan detection: isolated tables produce no relationships
  - AI route structure: response model contract
  - Full API round-trip via httpx
"""
import pytest
from httpx import AsyncClient, ASGITransport
from main import app

from parsers.ddl_parser import DDLParser
from inference.relationship_engine import RelationshipEngine
from inference.layout_engine import calculate_layout
from models.schema_models import SchemaGraph, RelationshipType


# ── Schema fixtures ────────────────────────────────────────────────────────────

STAR_SCHEMA_DDL = """
CREATE TABLE fact_sales (
    sale_id      SERIAL PRIMARY KEY,
    customer_key INT NOT NULL REFERENCES dim_customers(customer_key),
    product_key  INT NOT NULL REFERENCES dim_products(product_key),
    date_key     INT NOT NULL REFERENCES dim_date(date_key),
    amount       DECIMAL(10,2)
);

CREATE TABLE dim_customers (
    customer_key SERIAL PRIMARY KEY,
    name         VARCHAR(100) NOT NULL,
    email        VARCHAR(255)
);

CREATE TABLE dim_products (
    product_key SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    category    VARCHAR(50)
);

CREATE TABLE dim_date (
    date_key  SERIAL PRIMARY KEY,
    full_date DATE NOT NULL,
    year      INT,
    month     INT
);
"""

BRIDGE_SCHEMA_DDL = """
CREATE TABLE students (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(100)
);

CREATE TABLE courses (
    id    SERIAL PRIMARY KEY,
    title VARCHAR(200)
);

CREATE TABLE enrollments (
    student_id INT NOT NULL REFERENCES students(id),
    course_id  INT NOT NULL REFERENCES courses(id)
);
"""

ORPHAN_SCHEMA_DDL = """
CREATE TABLE users (
    id   SERIAL PRIMARY KEY,
    name TEXT
);

CREATE TABLE audit_log (
    id         SERIAL PRIMARY KEY,
    event_type TEXT,
    logged_at  TIMESTAMP
);
"""


# ══════════════════════════════════════════════════════════════════════════════
# Full pipeline (no HTTP) — parse + infer + layout → SchemaGraph
# ══════════════════════════════════════════════════════════════════════════════

class TestFullPipeline:
    def test_ddl_builds_schema_graph(self):
        parser = DDLParser()
        tables = parser.parse(STAR_SCHEMA_DDL)
        engine = RelationshipEngine()
        rels = engine.infer(tables)
        layout = calculate_layout(tables, rels)
        graph = SchemaGraph(
            name="test",
            tables=tables,
            relationships=rels,
            metadata={"layout": layout},
        )
        assert graph.name == "test"
        assert len(graph.tables) == 4
        assert "layout" in graph.metadata
        assert isinstance(graph.metadata["layout"], dict)

    def test_layout_has_entry_per_table(self):
        parser = DDLParser()
        tables = parser.parse(STAR_SCHEMA_DDL)
        layout = calculate_layout(tables, [])
        assert set(layout.keys()) == {t.name for t in tables}

    def test_all_tables_have_uuids(self):
        parser = DDLParser()
        tables = parser.parse(STAR_SCHEMA_DDL)
        for table in tables:
            assert len(table.id) > 0

    def test_all_relationships_have_uuids(self):
        parser = DDLParser()
        tables = parser.parse(STAR_SCHEMA_DDL)
        rels = RelationshipEngine().infer(tables)
        for rel in rels:
            assert len(rel.id) > 0


# ══════════════════════════════════════════════════════════════════════════════
# Star schema — 1 fact + 3 dimension tables
# ══════════════════════════════════════════════════════════════════════════════

class TestStarSchema:
    def setup_method(self):
        parser = DDLParser()
        tables = parser.parse(STAR_SCHEMA_DDL)
        engine = RelationshipEngine()
        self.tables = tables
        self.rels = engine.infer(tables)

    def test_four_tables_parsed(self):
        assert len(self.tables) == 4

    def test_fact_table_type_detected(self):
        fact = next(t for t in self.tables if t.name == "fact_sales")
        assert fact.table_type == "fact"

    def test_three_dimension_tables_detected(self):
        dims = [t for t in self.tables if t.table_type == "dimension"]
        assert len(dims) == 3

    def test_exactly_three_relationships(self):
        assert len(self.rels) == 3

    def test_all_relationships_source_from_fact(self):
        source_tables = {r.source_table for r in self.rels}
        assert source_tables == {"fact_sales"}

    def test_all_dimension_tables_are_targets(self):
        target_tables = {r.target_table for r in self.rels}
        assert target_tables == {"dim_customers", "dim_products", "dim_date"}

    def test_all_relationships_explicit(self):
        for rel in self.rels:
            assert rel.inferred is False
            assert rel.confidence == 1.0

    def test_relationships_are_one_to_many(self):
        for rel in self.rels:
            assert rel.relationship_type == RelationshipType.ONE_TO_MANY


# ══════════════════════════════════════════════════════════════════════════════
# Bridge table — MANY_TO_MANY detection
# ══════════════════════════════════════════════════════════════════════════════

class TestBridgeTable:
    def setup_method(self):
        parser = DDLParser()
        tables = parser.parse(BRIDGE_SCHEMA_DDL)
        engine = RelationshipEngine()
        self.tables = tables
        self.rels = engine.infer(tables)

    def test_three_tables_parsed(self):
        assert len(self.tables) == 3

    def test_enrollments_classified_as_bridge(self):
        enrollments = next(t for t in self.tables if t.name == "enrollments")
        assert enrollments.table_type == "bridge"

    def test_many_to_many_relationship_created(self):
        m2m = [r for r in self.rels if r.relationship_type == RelationshipType.MANY_TO_MANY]
        assert len(m2m) >= 1

    def test_many_to_many_connects_students_and_courses(self):
        m2m = next(
            r for r in self.rels if r.relationship_type == RelationshipType.MANY_TO_MANY
        )
        assert {m2m.source_table, m2m.target_table} == {"students", "courses"}

    def test_bridge_relationship_confidence(self):
        m2m = next(
            r for r in self.rels if r.relationship_type == RelationshipType.MANY_TO_MANY
        )
        assert m2m.confidence == 0.85
        assert m2m.inferred is True


# ══════════════════════════════════════════════════════════════════════════════
# Orphan detection — tables with no relationships
# ══════════════════════════════════════════════════════════════════════════════

class TestOrphanDetection:
    def setup_method(self):
        parser = DDLParser()
        tables = parser.parse(ORPHAN_SCHEMA_DDL)
        engine = RelationshipEngine()
        self.tables = tables
        self.rels = engine.infer(tables)

    def test_two_tables_parsed(self):
        assert len(self.tables) == 2

    def test_no_relationships_inferred(self):
        assert self.rels == []

    def _orphan_names(self) -> set:
        referenced = set()
        for r in self.rels:
            referenced.add(r.source_table)
            referenced.add(r.target_table)
        return {t.name for t in self.tables if t.name not in referenced}

    def test_audit_log_is_orphan(self):
        assert "audit_log" in self._orphan_names()

    def test_users_is_orphan(self):
        assert "users" in self._orphan_names()

    def test_both_tables_are_orphans(self):
        assert len(self._orphan_names()) == 2


# ══════════════════════════════════════════════════════════════════════════════
# AI route — response model structure + 501 contract
# ══════════════════════════════════════════════════════════════════════════════

def test_ai_response_model_structure():
    """AIQueryResponse model has the fields expected by the frontend."""
    from api.routes.ai import AIQueryResponse
    response = AIQueryResponse(reply="Test reply", session_id="sess-abc")
    assert response.reply == "Test reply"
    assert response.session_id == "sess-abc"
    data = response.model_dump()
    assert set(data.keys()) == {"reply", "session_id"}


@pytest.mark.asyncio
async def test_ai_query_returns_200_without_api_key():
    """Without GROQ_API_KEY the endpoint returns 200 with a 'not configured' message."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        r = await c.post(
            "/api/ai/query",
            json={"schema_id": "x", "message": "Explain", "session_id": "s"},
        )
    assert r.status_code == 200
    body = r.json()
    assert "reply" in body
    assert "session_id" in body
    assert "not configured" in body["reply"].lower() or "GROQ_API_KEY" in body["reply"]


@pytest.mark.asyncio
async def test_ai_explain_returns_501():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        r = await c.post("/api/ai/explain/some-schema-id")
    assert r.status_code == 501


# ══════════════════════════════════════════════════════════════════════════════
# Full API round-trip
# ══════════════════════════════════════════════════════════════════════════════

@pytest.mark.asyncio
async def test_star_schema_via_api():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        r = await c.post("/api/schema/ddl", json={"ddl": STAR_SCHEMA_DDL})
    assert r.status_code == 200
    body = r.json()
    assert len(body["tables"]) == 4
    assert len(body["relationships"]) == 3
    fact = next(t for t in body["tables"] if t["name"] == "fact_sales")
    assert fact["table_type"] == "fact"
    dims = [t for t in body["tables"] if t["table_type"] == "dimension"]
    assert len(dims) == 3


@pytest.mark.asyncio
async def test_bridge_table_via_api():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        r = await c.post("/api/schema/ddl", json={"ddl": BRIDGE_SCHEMA_DDL})
    assert r.status_code == 200
    body = r.json()
    bridge = next(t for t in body["tables"] if t["name"] == "enrollments")
    assert bridge["table_type"] == "bridge"
    m2m = [rel for rel in body["relationships"] if rel["relationship_type"] == "MANY_TO_MANY"]
    assert len(m2m) >= 1


@pytest.mark.asyncio
async def test_orphan_schema_via_api():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        r = await c.post("/api/schema/ddl", json={"ddl": ORPHAN_SCHEMA_DDL})
    assert r.status_code == 200
    body = r.json()
    assert len(body["tables"]) == 2
    assert body["relationships"] == []


@pytest.mark.asyncio
async def test_layout_included_in_api_response():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        r = await c.post("/api/schema/ddl", json={"ddl": STAR_SCHEMA_DDL})
    body = r.json()
    layout = body["metadata"]["layout"]
    assert "fact_sales" in layout
    assert "dim_customers" in layout
    assert "x" in layout["fact_sales"]
    assert "y" in layout["fact_sales"]
