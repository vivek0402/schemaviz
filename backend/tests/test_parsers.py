"""
Tests for DDL, CSV, and DB-connector parsers.

These tests run without a live database — all DB connector tests validate
input handling only. Actual introspection is tested in integration tests
(Phase 9).
"""
import pytest
from parsers.ddl_parser import DDLParser
from parsers.csv_parser import CSVParser
from parsers.db_connector import DBConnector, DBConnectionParams
from models.schema_models import ColumnType


# ── Shared fixtures ────────────────────────────────────────────────────────────

SAMPLE_DDL = """
-- E-commerce schema

CREATE TABLE public.customers (
    id        SERIAL PRIMARY KEY,
    email     VARCHAR(255) NOT NULL,
    name      TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE public.products (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    price       DECIMAL(10,2) NOT NULL,
    description TEXT,
    in_stock    BOOLEAN DEFAULT TRUE
);

CREATE TABLE public.orders (
    id          SERIAL PRIMARY KEY,
    customer_id INT NOT NULL REFERENCES customers(id),
    product_id  INT NOT NULL REFERENCES products(id),
    quantity    INT NOT NULL,
    total       DECIMAL(10,2),
    created_at  TIMESTAMP DEFAULT NOW()
);
"""

SAMPLE_CSV = (
    "table_name,column_name,data_type,is_primary_key,is_foreign_key,"
    "references_table,references_column\n"
    "customers,id,INT,true,false,,\n"
    "customers,email,TEXT,false,false,,\n"
    "customers,name,TEXT,false,false,,\n"
    "customers,created_at,TIMESTAMP,false,false,,\n"
    "products,id,INT,true,false,,\n"
    "products,name,TEXT,false,false,,\n"
    "products,price,FLOAT,false,false,,\n"
    "products,in_stock,BOOL,false,false,,\n"
    "orders,id,INT,true,false,,\n"
    "orders,customer_id,INT,false,true,customers,id\n"
    "orders,product_id,INT,false,true,products,id\n"
    "orders,quantity,INT,false,false,,\n"
    "orders,total,FLOAT,false,false,,\n"
)


# ══════════════════════════════════════════════════════════════════════════════
# DDL Parser
# ══════════════════════════════════════════════════════════════════════════════

class TestDDLParser:
    def setup_method(self):
        self.parser = DDLParser()

    # ── Basic structure ────────────────────────────────────────────────────────

    def test_parses_three_tables(self):
        tables = self.parser.parse(SAMPLE_DDL)
        assert len(tables) == 3

    def test_table_names(self):
        tables = self.parser.parse(SAMPLE_DDL)
        assert {t.name for t in tables} == {"customers", "products", "orders"}

    def test_customers_has_four_columns(self):
        tables = self.parser.parse(SAMPLE_DDL)
        customers = next(t for t in tables if t.name == "customers")
        assert len(customers.columns) == 4

    def test_schema_name_extracted(self):
        tables = self.parser.parse(SAMPLE_DDL)
        for t in tables:
            assert t.schema_name == "public"

    # ── Type mapping ──────────────────────────────────────────────────────────

    def test_serial_maps_to_int(self):
        tables = self.parser.parse(SAMPLE_DDL)
        customers = next(t for t in tables if t.name == "customers")
        id_col = next(c for c in customers.columns if c.name == "id")
        assert id_col.data_type == ColumnType.INT

    def test_varchar_maps_to_text(self):
        tables = self.parser.parse(SAMPLE_DDL)
        customers = next(t for t in tables if t.name == "customers")
        email = next(c for c in customers.columns if c.name == "email")
        assert email.data_type == ColumnType.TEXT

    def test_decimal_maps_to_float(self):
        tables = self.parser.parse(SAMPLE_DDL)
        products = next(t for t in tables if t.name == "products")
        price = next(c for c in products.columns if c.name == "price")
        assert price.data_type == ColumnType.FLOAT

    def test_boolean_maps_to_bool(self):
        tables = self.parser.parse(SAMPLE_DDL)
        products = next(t for t in tables if t.name == "products")
        stock = next(c for c in products.columns if c.name == "in_stock")
        assert stock.data_type == ColumnType.BOOL

    def test_timestamp_maps_correctly(self):
        tables = self.parser.parse(SAMPLE_DDL)
        customers = next(t for t in tables if t.name == "customers")
        ts = next(c for c in customers.columns if c.name == "created_at")
        assert ts.data_type == ColumnType.TIMESTAMP

    # ── Primary keys ──────────────────────────────────────────────────────────

    def test_inline_pk_detected(self):
        tables = self.parser.parse(SAMPLE_DDL)
        customers = next(t for t in tables if t.name == "customers")
        pk_cols = [c for c in customers.columns if c.is_primary_key]
        assert len(pk_cols) == 1
        assert pk_cols[0].name == "id"

    def test_pk_sets_not_nullable(self):
        tables = self.parser.parse(SAMPLE_DDL)
        customers = next(t for t in tables if t.name == "customers")
        id_col = next(c for c in customers.columns if c.name == "id")
        assert id_col.nullable is False

    def test_table_level_composite_pk(self):
        ddl = """
        CREATE TABLE order_items (
            order_id   INT,
            product_id INT,
            qty        INT,
            CONSTRAINT pk_oi PRIMARY KEY (order_id, product_id)
        );
        """
        tables = self.parser.parse(ddl)
        assert len(tables) == 1
        pk_names = {c.name for c in tables[0].columns if c.is_primary_key}
        assert pk_names == {"order_id", "product_id"}

    # ── Foreign keys ──────────────────────────────────────────────────────────

    def test_inline_fk_detected(self):
        tables = self.parser.parse(SAMPLE_DDL)
        orders = next(t for t in tables if t.name == "orders")
        cid = next(c for c in orders.columns if c.name == "customer_id")
        assert cid.is_foreign_key is True
        assert cid.references_table == "customers"
        assert cid.references_column == "id"

    def test_both_fks_in_orders(self):
        tables = self.parser.parse(SAMPLE_DDL)
        orders = next(t for t in tables if t.name == "orders")
        fk_cols = [c for c in orders.columns if c.is_foreign_key]
        assert len(fk_cols) == 2
        assert {c.name for c in fk_cols} == {"customer_id", "product_id"}

    def test_alter_table_fk(self):
        ddl = """
        CREATE TABLE departments (id INT PRIMARY KEY, name TEXT);
        CREATE TABLE employees (id INT PRIMARY KEY, dept_id INT, name TEXT);
        ALTER TABLE employees
            ADD CONSTRAINT fk_dept FOREIGN KEY (dept_id) REFERENCES departments(id);
        """
        tables = self.parser.parse(ddl)
        employees = next(t for t in tables if t.name == "employees")
        dept_col = next(c for c in employees.columns if c.name == "dept_id")
        assert dept_col.is_foreign_key is True
        assert dept_col.references_table == "departments"

    # ── NOT NULL & DEFAULT ────────────────────────────────────────────────────

    def test_not_null_sets_nullable_false(self):
        tables = self.parser.parse(SAMPLE_DDL)
        customers = next(t for t in tables if t.name == "customers")
        email = next(c for c in customers.columns if c.name == "email")
        assert email.nullable is False

    def test_nullable_column_is_nullable(self):
        tables = self.parser.parse(SAMPLE_DDL)
        customers = next(t for t in tables if t.name == "customers")
        name_col = next(c for c in customers.columns if c.name == "name")
        assert name_col.nullable is True

    # ── Edge cases ────────────────────────────────────────────────────────────

    def test_empty_ddl_returns_empty_list(self):
        assert self.parser.parse("") == []

    def test_whitespace_only_returns_empty_list(self):
        assert self.parser.parse("   \n\n  ") == []

    def test_comments_stripped_and_parsed(self):
        ddl = """
        -- single-line comment
        CREATE TABLE /* inline */ users (
            id   INT PRIMARY KEY, -- pk
            name TEXT
        );
        """
        tables = self.parser.parse(ddl)
        assert len(tables) == 1
        assert tables[0].name == "users"

    def test_sanitize_removes_null_bytes(self):
        clean = self.parser.sanitize("CREATE TABLE\x00 test;")
        assert "\x00" not in clean

    def test_sanitize_normalizes_crlf(self):
        clean = self.parser.sanitize("line1\r\nline2")
        assert "\r\n" not in clean
        assert clean == "line1\nline2"

    def test_unknown_type_maps_to_other(self):
        ddl = "CREATE TABLE t (x GEOMETRY);"
        tables = self.parser.parse(ddl)
        assert tables[0].columns[0].data_type == ColumnType.OTHER

    def test_unqualified_table_defaults_public_schema(self):
        ddl = "CREATE TABLE widgets (id INT PRIMARY KEY);"
        tables = self.parser.parse(ddl)
        assert tables[0].schema_name == "public"

    def test_table_level_fk(self):
        ddl = """
        CREATE TABLE authors (id INT PRIMARY KEY, name TEXT);
        CREATE TABLE books (
            id        INT PRIMARY KEY,
            author_id INT,
            title     TEXT,
            FOREIGN KEY (author_id) REFERENCES authors(id)
        );
        """
        tables = self.parser.parse(ddl)
        books = next(t for t in tables if t.name == "books")
        author_col = next(c for c in books.columns if c.name == "author_id")
        assert author_col.is_foreign_key is True
        assert author_col.references_table == "authors"


# ══════════════════════════════════════════════════════════════════════════════
# CSV Parser
# ══════════════════════════════════════════════════════════════════════════════

class TestCSVParser:
    def setup_method(self):
        self.parser = CSVParser()

    # ── Basic structure ────────────────────────────────────────────────────────

    def test_parses_three_tables(self):
        tables, _ = self.parser.parse_with_errors(SAMPLE_CSV)
        assert len(tables) == 3

    def test_table_names(self):
        tables, _ = self.parser.parse_with_errors(SAMPLE_CSV)
        assert {t.name for t in tables} == {"customers", "products", "orders"}

    def test_customers_has_four_columns(self):
        tables, _ = self.parser.parse_with_errors(SAMPLE_CSV)
        customers = next(t for t in tables if t.name == "customers")
        assert len(customers.columns) == 4

    def test_no_errors_on_valid_csv(self):
        _, errors = self.parser.parse_with_errors(SAMPLE_CSV)
        assert errors == []

    # ── FK and PK detection ───────────────────────────────────────────────────

    def test_pk_detected(self):
        tables, _ = self.parser.parse_with_errors(SAMPLE_CSV)
        customers = next(t for t in tables if t.name == "customers")
        pk_cols = [c for c in customers.columns if c.is_primary_key]
        assert len(pk_cols) == 1
        assert pk_cols[0].name == "id"

    def test_fk_detected(self):
        tables, _ = self.parser.parse_with_errors(SAMPLE_CSV)
        orders = next(t for t in tables if t.name == "orders")
        cid = next(c for c in orders.columns if c.name == "customer_id")
        assert cid.is_foreign_key is True
        assert cid.references_table == "customers"
        assert cid.references_column == "id"

    def test_both_fks_in_orders(self):
        tables, _ = self.parser.parse_with_errors(SAMPLE_CSV)
        orders = next(t for t in tables if t.name == "orders")
        fk_cols = [c for c in orders.columns if c.is_foreign_key]
        assert len(fk_cols) == 2

    # ── Boolean variations ────────────────────────────────────────────────────

    def test_bool_variations_1_0(self):
        csv = (
            "table_name,column_name,data_type,is_primary_key,is_foreign_key\n"
            "t,a,INT,1,0\n"
        )
        tables, errors = self.parser.parse_with_errors(csv)
        assert errors == []
        assert tables[0].columns[0].is_primary_key is True
        assert tables[0].columns[0].is_foreign_key is False

    def test_bool_variations_yes_no(self):
        csv = (
            "table_name,column_name,data_type,is_primary_key,is_foreign_key\n"
            "t,a,INT,yes,no\n"
        )
        tables, errors = self.parser.parse_with_errors(csv)
        assert errors == []
        assert tables[0].columns[0].is_primary_key is True

    def test_bool_variations_case_insensitive(self):
        csv = (
            "table_name,column_name,data_type,is_primary_key,is_foreign_key\n"
            "t,a,INT,TRUE,FALSE\n"
        )
        tables, errors = self.parser.parse_with_errors(csv)
        assert errors == []
        assert tables[0].columns[0].is_primary_key is True

    # ── Type mapping ──────────────────────────────────────────────────────────

    def test_direct_type_names_mapped(self):
        csv = (
            "table_name,column_name,data_type,is_primary_key,is_foreign_key\n"
            "t,a,TEXT,false,false\n"
            "t,b,INT,false,false\n"
            "t,c,FLOAT,false,false\n"
            "t,d,BOOL,false,false\n"
            "t,e,TIMESTAMP,false,false\n"
            "t,f,UUID,false,false\n"
            "t,g,JSON,false,false\n"
        )
        tables, _ = self.parser.parse_with_errors(csv)
        cols = {c.name: c.data_type for c in tables[0].columns}
        assert cols["a"] == ColumnType.TEXT
        assert cols["b"] == ColumnType.INT
        assert cols["c"] == ColumnType.FLOAT
        assert cols["d"] == ColumnType.BOOL
        assert cols["e"] == ColumnType.TIMESTAMP
        assert cols["f"] == ColumnType.UUID
        assert cols["g"] == ColumnType.JSON

    def test_alias_types_mapped(self):
        csv = (
            "table_name,column_name,data_type,is_primary_key,is_foreign_key\n"
            "t,a,VARCHAR,false,false\n"
            "t,b,INTEGER,false,false\n"
            "t,c,DECIMAL,false,false\n"
            "t,d,BOOLEAN,false,false\n"
        )
        tables, _ = self.parser.parse_with_errors(csv)
        cols = {c.name: c.data_type for c in tables[0].columns}
        assert cols["a"] == ColumnType.TEXT
        assert cols["b"] == ColumnType.INT
        assert cols["c"] == ColumnType.FLOAT
        assert cols["d"] == ColumnType.BOOL

    # ── Validation & error handling ───────────────────────────────────────────

    def test_empty_csv_returns_error(self):
        tables, errors = self.parser.parse_with_errors("")
        assert tables == []
        assert errors

    def test_missing_required_header_returns_error(self):
        csv = "table_name,column_name\nt,a"
        tables, errors = self.parser.parse_with_errors(csv)
        assert tables == []
        assert any("data_type" in e for e in errors)

    def test_fk_without_references_table_reports_error(self):
        csv = (
            "table_name,column_name,data_type,is_primary_key,is_foreign_key,"
            "references_table,references_column\n"
            "orders,customer_id,INT,false,true,,\n"
        )
        tables, errors = self.parser.parse_with_errors(csv)
        assert any("references_table" in e for e in errors)
        # Column is still parsed but FK is cleared
        assert tables[0].columns[0].is_foreign_key is False

    def test_missing_table_name_row_skipped(self):
        csv = (
            "table_name,column_name,data_type,is_primary_key,is_foreign_key\n"
            ",orphan_col,INT,false,false\n"
            "t,valid_col,TEXT,false,false\n"
        )
        tables, errors = self.parser.parse_with_errors(csv)
        assert any("table_name" in e for e in errors)
        assert len(tables) == 1
        assert tables[0].name == "t"

    def test_parse_bytes_handles_utf8_bom(self):
        bom_csv = b"\xef\xbb\xbf" + SAMPLE_CSV.encode("utf-8")
        tables, errors = self.parser.parse_bytes(bom_csv)
        assert len(tables) == 3
        assert errors == []

    def test_parse_silent_drops_errors(self):
        # parse() should return tables and silently ignore errors
        csv = (
            "table_name,column_name,data_type,is_primary_key,is_foreign_key\n"
            "t,a,INT,false,false\n"
            ",bad_row,TEXT,false,false\n"
        )
        tables = self.parser.parse(csv)
        assert len(tables) == 1


# ══════════════════════════════════════════════════════════════════════════════
# DB Connector
# ══════════════════════════════════════════════════════════════════════════════

class TestDBConnector:
    def setup_method(self):
        self.connector = DBConnector()

    def test_unsupported_db_type_raises(self):
        params = DBConnectionParams("mysql", "localhost", 3306, "user", "pass", "db")
        with pytest.raises(ValueError, match="Unsupported"):
            self.connector.introspect(params)

    def test_sqlite_raises_unsupported(self):
        params = DBConnectionParams("sqlite", "localhost", 0, "", "", "db.sqlite")
        with pytest.raises(ValueError, match="Unsupported"):
            self.connector.introspect(params)

    def test_non_postgres_dsn_raises(self):
        with pytest.raises(ValueError):
            self.connector.parse("mysql://user:pass@localhost/db")

    def test_postgres_dsn_variants_accepted(self):
        # Both postgresql:// and postgres:// prefixes should be accepted.
        # (Will fail on connection, not on validation — that's expected.)
        for dsn in ("postgresql://u:p@localhost/db", "postgres://u:p@localhost/db"):
            with pytest.raises(Exception) as exc_info:
                self.connector.parse(dsn)
            # Must not be a ValueError (that would mean DSN was rejected)
            assert not isinstance(exc_info.value, ValueError), (
                f"DSN '{dsn}' was rejected before attempting connection"
            )

    def test_params_to_dsn(self):
        params = DBConnectionParams(
            db_type="postgres",
            host="db.example.com",
            port=5432,
            user="admin",
            password="secret",
            database="mydb",
        )
        dsn = params.to_dsn()
        assert "db.example.com" in dsn
        assert "admin" in dsn
        assert "mydb" in dsn
        assert dsn.startswith("postgresql://")
