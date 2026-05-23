# Parsers

## Overview

Three concrete parsers transform raw schema sources into `List[Table]`:

| Parser | Input | Source |
|---|---|---|
| `DDLParser` | SQL DDL text | Paste, file upload, or string API |
| `CSVParser` | CSV schema manifest | File upload (bytes) or text string |
| `DBConnector` | PostgreSQL connection | Live database via information_schema |

All three extend `BaseParser`, which enforces the `parse(source: str) -> List[Table]`
contract and provides `sanitize()`. Parsers produce raw structural data only —
relationship inference and layout are handled separately (see `docs/inference.md`).

## Key Design Decisions

### sqlglot over regex for DDL parsing
sqlglot provides a proper AST, handles SQL comments natively, and copes with
dialect variations (quoted identifiers, type aliases, etc.). A regex approach
would fail on nested expressions like `DEFAULT (NOW())` or multi-column constraints.
The tradeoff is an additional dependency (~2 MB) and slightly slower cold start.

### Named CONSTRAINT uses `expressions` list, not `kind`
`CONSTRAINT pk_name PRIMARY KEY (col1, col2)` in sqlglot's AST is a `Constraint` node
with `expressions=[PrimaryKey(…)]`, not `kind=PrimaryKey`. Anonymous table-level
constraints are bare `PrimaryKey` / `ForeignKey` nodes. Both paths are handled by
flattening: anonymous nodes are wrapped in a single-element list for uniform processing.

### ALTER TABLE is processed as a second pass
`parse()` makes two passes over the statement list: first collecting CREATE TABLE
tables into `table_map`, then applying ALTER TABLE FK patches using `model_copy`.
This avoids forward-reference errors when an ALTER references a table defined later
in the same script, and keeps `_extract_table` focused on a single statement.

### CSV format is a schema manifest, not raw data
The CSV parser expects one row per column with explicit metadata, not raw database
export data. This is intentional: it enables schema portability without a live DB.
The format must include `table_name`, `column_name`, `data_type`.

### FK errors are warnings, not hard failures (CSVParser)
When a row declares `is_foreign_key=true` but omits `references_table`, the column
is still included — with `is_foreign_key=False` — and an error is appended to the
`errors` list. This maximises partial output rather than discarding an entire table.

### information_schema over SQLAlchemy reflection (DBConnector)
Direct SQL against `information_schema` is more portable across PostgreSQL versions
than SQLAlchemy's `inspect()` API, and makes the FK query explicit rather than
relying on reflection internals. The exact query matches the spec verbatim.

### Shared type map in `parsers/type_maps.py`
`SQL_TYPE_MAP` is defined once and imported by both `DDLParser` and `DBConnector`.
`CSVParser` keeps its own smaller alias table because its input already uses
`ColumnType` enum values directly (`TEXT`, `INT`, etc.) — a different concern.

## Inputs and Outputs

### DDLParser

```python
parser = DDLParser()
tables: List[Table] = parser.parse(ddl_string)
```

Input: Any SQL string containing one or more `CREATE TABLE` statements, optionally
followed by `ALTER TABLE … ADD CONSTRAINT … FOREIGN KEY` statements.

Output: `List[Table]` in statement order. Tables with no columns are included.
If the input is empty or whitespace-only, returns `[]`.

### CSVParser

```python
parser = CSVParser()

# From bytes (route usage):
tables, errors = parser.parse_bytes(file_bytes)

# From text with error reporting:
tables, errors = parser.parse_with_errors(csv_text)

# Silent (drops errors):
tables = parser.parse(csv_text)
```

Required CSV columns: `table_name`, `column_name`, `data_type`
Optional CSV columns: `is_primary_key`, `is_foreign_key`, `references_table`, `references_column`

Output: `(List[Table], List[str])` where the second element is a list of
validation error strings (may be empty).

### DBConnector

```python
connector = DBConnector()

# From structured params:
params = DBConnectionParams(db_type="postgres", host="...", port=5432, ...)
tables = connector.introspect(params)

# From DSN string:
tables = connector.parse("postgresql://user:pass@host:5432/dbname")
```

Output: `List[Table]` ordered by table name, with columns in ordinal position order.

## Edge Cases

| Case | Handled by |
|---|---|
| Empty DDL string | Returns `[]` |
| DDL with only comments | Returns `[]` |
| `CONSTRAINT pk_name PRIMARY KEY (col1, col2)` | Named Constraint node unwrapping |
| `ALTER TABLE … ADD CONSTRAINT … FOREIGN KEY` | Second-pass ALTER TABLE handler |
| Forward FK references (FK before referenced table) | ALTER TABLE pass resolves them |
| `SERIAL` / `BIGSERIAL` → `INT` | `SQL_TYPE_MAP` |
| `VARCHAR(n)`, `TEXT`, `CHAR(n)` → `TEXT` | `SQL_TYPE_MAP` |
| `DECIMAL(p,s)`, `NUMERIC` → `FLOAT` | `SQL_TYPE_MAP` |
| Unknown SQL types (e.g. `GEOMETRY`) | → `ColumnType.OTHER` |
| PK columns implicitly NOT NULL | Forced in `_extract_table` |
| CSV with UTF-8 BOM | `decode("utf-8-sig")` in `parse_bytes` |
| CSV boolean: `true/false`, `1/0`, `yes/no` | `_parse_bool` handles all variants |
| CSV FK missing `references_table` | Error logged, `is_foreign_key` cleared |
| Non-PostgreSQL DSN passed to DBConnector | `ValueError` raised before any connection |
| Unsupported `db_type` in DBConnectionParams | `ValueError` raised immediately |

## Not Yet Implemented

- MySQL introspection
- SQLite introspection
- Schema persistence (saving parsed SchemaGraph by ID)
- Relationship *cardinality* inference — Phase 3
- Naming-convention FK inference (opt-in) — Phase 3
- DDL dialects: MySQL backtick quoting, T-SQL `[brackets]` — partially handled by sqlglot

## Usage Example

### DDL (curl)
```bash
curl -X POST http://localhost:8000/api/schema/ddl \
  -H "Content-Type: application/json" \
  -d '{
    "ddl": "CREATE TABLE users (id SERIAL PRIMARY KEY, email VARCHAR(255) NOT NULL);"
  }'
```

### CSV (curl)
```bash
curl -X POST http://localhost:8000/api/schema/csv \
  -F "file=@schema.csv"
```

`schema.csv` format:
```
table_name,column_name,data_type,is_primary_key,is_foreign_key,references_table,references_column
users,id,INT,true,false,,
users,email,TEXT,false,false,,
orders,id,INT,true,false,,
orders,user_id,INT,false,true,users,id
```

### PostgreSQL live connection (curl)
```bash
curl -X POST http://localhost:8000/api/schema/connect \
  -H "Content-Type: application/json" \
  -d '{
    "db_type": "postgres",
    "host": "localhost",
    "port": 5432,
    "user": "myuser",
    "password": "mypass",
    "database": "mydb",
    "schema_name": "public"
  }'
```

### Python
```python
from parsers.ddl_parser import DDLParser

parser = DDLParser()
tables = parser.parse("""
    CREATE TABLE public.orders (
        id          SERIAL PRIMARY KEY,
        customer_id INT NOT NULL REFERENCES customers(id),
        total       DECIMAL(10,2)
    );
""")
# tables[0].name == "orders"
# tables[0].columns[1].is_foreign_key == True
# tables[0].columns[1].references_table == "customers"
```
