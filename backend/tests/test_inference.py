"""
Tests for RelationshipEngine and LayoutEngine.

Uses a star schema (fact_sales + 3 dims) as the primary fixture,
plus a bridge-table schema and a naming-inference schema.
"""
import math
import pytest

from inference.relationship_engine import RelationshipEngine
from inference.layout_engine import LayoutEngine, calculate_layout
from models.schema_models import Column, ColumnType, Relationship, RelationshipType, SchemaGraph, Table


# ══════════════════════════════════════════════════════════════════════════════
# Shared fixtures
# ══════════════════════════════════════════════════════════════════════════════

def _col(
    name: str,
    dtype: ColumnType = ColumnType.INT,
    pk: bool = False,
    fk: bool = False,
    ref_table: str | None = None,
    ref_col: str | None = None,
    nullable: bool = True,
) -> Column:
    return Column(
        name=name,
        data_type=dtype,
        is_primary_key=pk,
        is_foreign_key=fk,
        references_table=ref_table,
        references_column=ref_col,
        nullable=nullable,
    )


# ── Star schema ───────────────────────────────────────────────────────────────

@pytest.fixture
def star_schema_tables() -> list[Table]:
    fact_sales = Table(
        name="fact_sales",
        schema_name="public",
        columns=[
            _col("sale_id", pk=True, nullable=False),
            _col("customer_key", fk=True, ref_table="dim_customers", ref_col="customer_key"),
            _col("product_key",  fk=True, ref_table="dim_products",  ref_col="product_key"),
            _col("date_key",     fk=True, ref_table="dim_date",       ref_col="date_key"),
            _col("amount", dtype=ColumnType.FLOAT),
        ],
    )
    dim_customers = Table(
        name="dim_customers",
        schema_name="public",
        columns=[
            _col("customer_key", pk=True, nullable=False),
            _col("name", dtype=ColumnType.TEXT),
            _col("email", dtype=ColumnType.TEXT),
        ],
    )
    dim_products = Table(
        name="dim_products",
        schema_name="public",
        columns=[
            _col("product_key", pk=True, nullable=False),
            _col("name", dtype=ColumnType.TEXT),
            _col("category", dtype=ColumnType.TEXT),
        ],
    )
    dim_date = Table(
        name="dim_date",
        schema_name="public",
        columns=[
            _col("date_key", pk=True, nullable=False),
            _col("date", dtype=ColumnType.DATE),
            _col("year", dtype=ColumnType.INT),
            _col("month", dtype=ColumnType.INT),
        ],
    )
    return [fact_sales, dim_customers, dim_products, dim_date]


# ── Bridge schema ─────────────────────────────────────────────────────────────

@pytest.fixture
def bridge_schema_tables() -> list[Table]:
    users = Table(
        name="users",
        schema_name="public",
        columns=[
            _col("user_id", pk=True, nullable=False),
            _col("name", dtype=ColumnType.TEXT),
        ],
    )
    roles = Table(
        name="roles",
        schema_name="public",
        columns=[
            _col("role_id", pk=True, nullable=False),
            _col("name", dtype=ColumnType.TEXT),
        ],
    )
    roles_users = Table(
        name="roles_users",
        schema_name="public",
        columns=[
            _col("user_id", fk=True, ref_table="users", ref_col="user_id"),
            _col("role_id", fk=True, ref_table="roles", ref_col="role_id"),
        ],
    )
    return [users, roles, roles_users]


# ── Naming inference schema ───────────────────────────────────────────────────

@pytest.fixture
def naming_inference_tables() -> list[Table]:
    customers = Table(
        name="customers",
        schema_name="public",
        columns=[
            _col("customer_id", pk=True, nullable=False),
            _col("name", dtype=ColumnType.TEXT),
            _col("email", dtype=ColumnType.TEXT),
        ],
    )
    orphaned_orders = Table(
        name="orphaned_orders",
        schema_name="public",
        columns=[
            _col("order_id", pk=True, nullable=False),
            # customer_id is NOT declared as FK — naming inference should catch it
            _col("customer_id"),
            _col("amount", dtype=ColumnType.FLOAT),
        ],
    )
    return [customers, orphaned_orders]


# ══════════════════════════════════════════════════════════════════════════════
# RelationshipEngine — Step 1: Explicit FKs
# ══════════════════════════════════════════════════════════════════════════════

class TestExplicitFKs:
    def setup_method(self):
        self.engine = RelationshipEngine()

    def test_three_explicit_fks_from_fact_sales(self, star_schema_tables):
        rels = self.engine.infer(star_schema_tables)
        explicit = [r for r in rels if not r.inferred]
        assert len(explicit) == 3

    def test_explicit_fk_targets(self, star_schema_tables):
        rels = self.engine.infer(star_schema_tables)
        targets = {r.target_table for r in rels if not r.inferred}
        assert targets == {"dim_customers", "dim_products", "dim_date"}

    def test_explicit_fk_confidence_is_1(self, star_schema_tables):
        rels = self.engine.infer(star_schema_tables)
        for r in (r for r in rels if not r.inferred):
            assert r.confidence == 1.0

    def test_one_to_many_is_default_for_fk(self, star_schema_tables):
        rels = self.engine.infer(star_schema_tables)
        for r in (r for r in rels if not r.inferred):
            assert r.relationship_type == RelationshipType.ONE_TO_MANY

    def test_one_to_one_when_fk_is_also_pk(self):
        # user_profile.user_id is both PK and FK → ONE_TO_ONE
        users = Table(name="users", columns=[_col("user_id", pk=True)])
        profiles = Table(
            name="user_profiles",
            columns=[_col("user_id", pk=True, fk=True, ref_table="users", ref_col="user_id")],
        )
        rels = self.engine.infer([users, profiles])
        assert any(r.relationship_type == RelationshipType.ONE_TO_ONE for r in rels)

    def test_fk_source_and_target_columns_correct(self, star_schema_tables):
        rels = self.engine.infer(star_schema_tables)
        cust_rel = next(r for r in rels if r.target_table == "dim_customers")
        assert cust_rel.source_table == "fact_sales"
        assert cust_rel.source_column == "customer_key"
        assert cust_rel.target_column == "customer_key"

    def test_empty_tables_returns_empty(self):
        assert self.engine.infer([]) == []

    def test_no_fk_columns_returns_empty(self):
        t = Table(name="standalone", columns=[_col("id", pk=True), _col("name", dtype=ColumnType.TEXT)])
        assert self.engine.infer([t]) == []


# ══════════════════════════════════════════════════════════════════════════════
# RelationshipEngine — Table type detection
# ══════════════════════════════════════════════════════════════════════════════

class TestTableTypeDetection:
    def setup_method(self):
        self.engine = RelationshipEngine()

    def test_fact_sales_marked_as_fact(self, star_schema_tables):
        self.engine.infer(star_schema_tables)
        fact = next(t for t in star_schema_tables if t.name == "fact_sales")
        assert fact.table_type == "fact"

    def test_dim_tables_marked_as_dimension(self, star_schema_tables):
        self.engine.infer(star_schema_tables)
        dim_tables = [t for t in star_schema_tables if t.name.startswith("dim_")]
        assert len(dim_tables) == 3
        for t in dim_tables:
            assert t.table_type == "dimension", f"{t.name} should be 'dimension'"

    def test_unknown_tables_unchanged(self):
        t = Table(name="misc", columns=[_col("id", pk=True)])
        self.engine.infer([t])
        assert t.table_type == "unknown"

    def test_explicit_table_type_not_overwritten(self):
        t = Table(name="fact_something", table_type="staging", columns=[_col("id", pk=True)])
        self.engine.infer([t])
        # "staging" is not "unknown", so it must not be overwritten
        assert t.table_type == "staging"


# ══════════════════════════════════════════════════════════════════════════════
# RelationshipEngine — Step 2: Naming-convention inference
# ══════════════════════════════════════════════════════════════════════════════

class TestNamingInference:
    def test_naming_inference_off_by_default(self):
        engine = RelationshipEngine()
        assert engine.use_naming_inference is False

    def test_naming_inference_disabled_does_not_catch_orphan(self, naming_inference_tables):
        engine = RelationshipEngine(use_naming_inference=False)
        rels = engine.infer(naming_inference_tables)
        inferred = [r for r in rels if r.inferred and r.source_table == "orphaned_orders"]
        # Without naming inference, only Step 3 (shared cols) or Step 4 could catch this
        # customer_id is NOT a PK in customers in this fixture (wait, it is PK)
        # But Step 3 catches shared column names too, so there may be a Step 3 result
        # The important thing is: no Step 2 result with confidence=0.75
        assert not any(r.confidence == 0.75 for r in inferred)

    def test_naming_inference_catches_orphaned_customer_id(self, naming_inference_tables):
        engine = RelationshipEngine(use_naming_inference=True)
        rels = engine.infer(naming_inference_tables)
        matching = [
            r for r in rels
            if r.source_table == "orphaned_orders"
            and r.source_column == "customer_id"
            and r.target_table == "customers"
        ]
        assert len(matching) >= 1

    def test_naming_inference_result_confidence(self, naming_inference_tables):
        engine = RelationshipEngine(use_naming_inference=True)
        rels = engine.infer(naming_inference_tables)
        matching = next(
            r for r in rels
            if r.source_table == "orphaned_orders"
            and r.source_column == "customer_id"
            and r.target_table == "customers"
        )
        # Step 2 produces 0.75; Step 3 also finds this (0.5).
        # Deduplication keeps the highest → 0.75 when naming inference is on.
        assert matching.confidence == 0.75

    def test_naming_inference_sets_inferred_true(self, naming_inference_tables):
        engine = RelationshipEngine(use_naming_inference=True)
        rels = engine.infer(naming_inference_tables)
        matching = next(
            r for r in rels
            if r.source_table == "orphaned_orders" and r.source_column == "customer_id"
        )
        assert matching.inferred is True

    def test_naming_inference_target_column(self, naming_inference_tables):
        engine = RelationshipEngine(use_naming_inference=True)
        rels = engine.infer(naming_inference_tables)
        matching = next(
            r for r in rels
            if r.source_table == "orphaned_orders" and r.source_column == "customer_id"
        )
        # Prefers exact column name match (customer_id exists in customers)
        assert matching.target_column == "customer_id"

    def test_name_variants_plural(self):
        engine = RelationshipEngine()
        variants = engine._name_variants("customer")
        assert "customers" in variants

    def test_name_variants_singular(self):
        engine = RelationshipEngine()
        variants = engine._name_variants("customers")
        assert "customer" in variants

    def test_naming_inference_does_not_duplicate_explicit_fk(self, star_schema_tables):
        engine = RelationshipEngine(use_naming_inference=True)
        rels = engine.infer(star_schema_tables)
        # Dedup: only one relationship per (source_table, source_col, target_table)
        keys = [(r.source_table, r.source_column, r.target_table) for r in rels]
        assert len(keys) == len(set(keys))


# ══════════════════════════════════════════════════════════════════════════════
# RelationshipEngine — Step 3: Shared column names
# ══════════════════════════════════════════════════════════════════════════════

class TestSharedColumnInference:
    def setup_method(self):
        self.engine = RelationshipEngine()

    def test_shared_pk_non_pk_creates_relationship(self):
        parent = Table(name="categories", columns=[
            _col("category_id", pk=True),
            _col("name", dtype=ColumnType.TEXT),
        ])
        child = Table(name="products", columns=[
            _col("product_id", pk=True),
            _col("category_id"),   # same name, not PK, not declared FK
            _col("name", dtype=ColumnType.TEXT),
        ])
        rels = self.engine.infer([parent, child])
        matching = [r for r in rels if r.source_table == "products" and r.source_column == "category_id"]
        assert len(matching) == 1
        assert matching[0].confidence == 0.5
        assert matching[0].inferred is True
        assert matching[0].target_table == "categories"

    def test_two_non_pk_shared_columns_skipped(self):
        t1 = Table(name="t1", columns=[_col("status"), _col("id", pk=True)])
        t2 = Table(name="t2", columns=[_col("status"), _col("id", pk=True)])
        rels = self.engine.infer([t1, t2])
        # "status" appears in both but neither is PK — should not be inferred
        status_rels = [r for r in rels if r.source_column == "status"]
        assert len(status_rels) == 0


# ══════════════════════════════════════════════════════════════════════════════
# RelationshipEngine — Step 4: Bridge table detection
# ══════════════════════════════════════════════════════════════════════════════

class TestBridgeTableDetection:
    def setup_method(self):
        self.engine = RelationshipEngine()

    def test_roles_users_marked_as_bridge(self, bridge_schema_tables):
        self.engine.infer(bridge_schema_tables)
        bridge = next(t for t in bridge_schema_tables if t.name == "roles_users")
        assert bridge.table_type == "bridge"

    def test_many_to_many_relationship_created(self, bridge_schema_tables):
        rels = self.engine.infer(bridge_schema_tables)
        m2m = [r for r in rels if r.relationship_type == RelationshipType.MANY_TO_MANY]
        assert len(m2m) == 1

    def test_m2m_confidence(self, bridge_schema_tables):
        rels = self.engine.infer(bridge_schema_tables)
        m2m = next(r for r in rels if r.relationship_type == RelationshipType.MANY_TO_MANY)
        assert m2m.confidence == 0.85

    def test_m2m_connects_correct_tables(self, bridge_schema_tables):
        rels = self.engine.infer(bridge_schema_tables)
        m2m = next(r for r in rels if r.relationship_type == RelationshipType.MANY_TO_MANY)
        endpoints = {m2m.source_table, m2m.target_table}
        assert endpoints == {"users", "roles"}

    def test_m2m_is_inferred(self, bridge_schema_tables):
        rels = self.engine.infer(bridge_schema_tables)
        m2m = next(r for r in rels if r.relationship_type == RelationshipType.MANY_TO_MANY)
        assert m2m.inferred is True

    def test_table_with_3_columns_2_fks_is_bridge(self):
        t1 = Table(name="projects",  columns=[_col("project_id", pk=True)])
        t2 = Table(name="tags",      columns=[_col("tag_id",     pk=True)])
        bridge = Table(name="project_tags", columns=[
            _col("project_id", fk=True, ref_table="projects", ref_col="project_id"),
            _col("tag_id",     fk=True, ref_table="tags",     ref_col="tag_id"),
            _col("added_at",   dtype=ColumnType.TIMESTAMP),
        ])
        engine = RelationshipEngine()
        engine.infer([t1, t2, bridge])
        assert bridge.table_type == "bridge"

    def test_4_column_table_not_bridge(self):
        t1 = Table(name="a", columns=[_col("a_id", pk=True)])
        t2 = Table(name="b", columns=[_col("b_id", pk=True)])
        not_bridge = Table(name="ab", columns=[
            _col("a_id", fk=True, ref_table="a", ref_col="a_id"),
            _col("b_id", fk=True, ref_table="b", ref_col="b_id"),
            _col("x"),
            _col("y"),
        ])
        engine = RelationshipEngine()
        engine.infer([t1, t2, not_bridge])
        assert not_bridge.table_type != "bridge"


# ══════════════════════════════════════════════════════════════════════════════
# RelationshipEngine — Step 6: Deduplication
# ══════════════════════════════════════════════════════════════════════════════

class TestDeduplication:
    def test_no_duplicate_relationships(self, star_schema_tables):
        engine = RelationshipEngine(use_naming_inference=True)
        rels = engine.infer(star_schema_tables)
        keys = [(r.source_table, r.source_column, r.target_table) for r in rels]
        assert len(keys) == len(set(keys))

    def test_higher_confidence_kept(self):
        # Both Step 2 (0.75) and Step 3 (0.5) would fire for orphaned_orders.customer_id.
        # Dedup must keep the 0.75 version.
        customers = Table(name="customers", columns=[
            _col("customer_id", pk=True),
            _col("name", dtype=ColumnType.TEXT),
        ])
        orders = Table(name="orphaned_orders", columns=[
            _col("order_id", pk=True),
            _col("customer_id"),
        ])
        engine = RelationshipEngine(use_naming_inference=True)
        rels = engine.infer([customers, orders])
        matching = [
            r for r in rels
            if r.source_table == "orphaned_orders" and r.source_column == "customer_id"
        ]
        assert len(matching) == 1
        assert matching[0].confidence == 0.75


# ══════════════════════════════════════════════════════════════════════════════
# LayoutEngine
# ══════════════════════════════════════════════════════════════════════════════

class TestLayoutEngine:
    def test_returns_position_for_every_table(self, star_schema_tables):
        engine = RelationshipEngine()
        rels = engine.infer(star_schema_tables)
        layout = calculate_layout(star_schema_tables, rels)
        assert set(layout.keys()) == {t.name for t in star_schema_tables}

    def test_each_position_has_x_and_y(self, star_schema_tables):
        engine = RelationshipEngine()
        rels = engine.infer(star_schema_tables)
        layout = calculate_layout(star_schema_tables, rels)
        for name, pos in layout.items():
            assert "x" in pos and "y" in pos, f"{name} missing x or y"
            assert isinstance(pos["x"], float) and isinstance(pos["y"], float)

    def test_fact_sales_nearest_to_center(self, star_schema_tables):
        engine = RelationshipEngine()
        rels = engine.infer(star_schema_tables)
        layout = calculate_layout(star_schema_tables, rels)

        def dist(name: str) -> float:
            p = layout[name]
            return math.sqrt(p["x"] ** 2 + p["y"] ** 2)

        fact_dist = dist("fact_sales")
        dim_dists = [dist(t.name) for t in star_schema_tables if t.name.startswith("dim_")]
        assert all(fact_dist < d for d in dim_dists), (
            f"fact_sales distance {fact_dist:.1f} should be less than "
            f"dim distances {[f'{d:.1f}' for d in dim_dists]}"
        )

    def test_empty_tables_returns_empty(self):
        assert calculate_layout([], []) == {}

    def test_single_table_placed_at_origin(self):
        t = Table(name="solo", columns=[_col("id", pk=True)])
        layout = calculate_layout([t], [])
        assert layout["solo"] == {"x": 0.0, "y": 0.0}

    def test_layout_engine_class_calculate(self, star_schema_tables):
        engine = RelationshipEngine()
        rels = engine.infer(star_schema_tables)
        graph = SchemaGraph(name="test", tables=star_schema_tables, relationships=rels)
        layout_engine = LayoutEngine()
        layout = layout_engine.calculate(graph)
        assert len(layout) == len(star_schema_tables)

    def test_tables_have_minimum_separation(self, star_schema_tables):
        engine = RelationshipEngine()
        rels = engine.infer(star_schema_tables)
        layout = calculate_layout(star_schema_tables, rels)
        names = list(layout.keys())
        for i in range(len(names)):
            for j in range(i + 1, len(names)):
                a, b = names[i], names[j]
                dx = layout[a]["x"] - layout[b]["x"]
                dy = layout[a]["y"] - layout[b]["y"]
                dist = math.sqrt(dx * dx + dy * dy)
                assert dist > 50, (
                    f"{a} and {b} are too close: {dist:.1f}px"
                )
