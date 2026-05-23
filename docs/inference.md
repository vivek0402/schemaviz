# Inference Engine

## Overview

Two modules transform a flat `List[Table]` into a fully annotated `SchemaGraph`
with typed relationships and diagram positions:

- **`RelationshipEngine`** — infers `List[Relationship]` via a 6-step pipeline
- **`LayoutEngine` / `calculate_layout`** — assigns `{x, y}` positions to every table using a force-directed simulation

Both modules are separate from the parsers (lessons.md rule #1) and positions
are computed server-side rather than in the frontend (lessons.md rule #2).

## Key Design Decisions

### Confidence scores as a merge key
Each step assigns a different confidence level (1.0, 0.85, 0.75, 0.5). When two
steps infer the same relationship, Step 6 (deduplication) keeps the highest-
confidence version. This lets explicit FK data always win over heuristics without
needing special-case logic.

### Naming-convention inference is opt-in
Step 2 only runs when `RelationshipEngine(use_naming_inference=True)` is
constructed. The API exposes this as `use_naming_inference: bool = False` on the
`/ddl` and `/connect` request bodies. Caller opt-in prevents false-positive
relationships in schemas that happen to use `_id` suffixes for non-FK purposes
(lessons.md rule #5).

### Table type detection via name prefix (mutable in-place)
`fact_` prefix → `table_type="fact"`, `dim_` prefix → `table_type="dimension"`,
bridge tables → `table_type="bridge"`. Pydantic v2 models are mutable by default
(no `frozen=True`), so the engine patches `table.table_type` directly rather than
rebuilding the object. This keeps the `infer` return type as `List[Relationship]`
only — callers read mutated table metadata from the same objects they passed in.

### Bridge table detection uses effective FK view
Step 4 builds an "effective FK" map that includes relationships inferred in
steps 1–3, not just declared FKs. This allows a bridge table whose FK columns
were not declared (`REFERENCES`) in the DDL to still be detected — if naming
inference or shared-column inference caught the columns first.

### Force-directed layout in pure Python
No external graph library (networkx, graphviz). The physics loop uses Coulomb
repulsion + Hooke's-law springs over 100 iterations with velocity damping.
Initialisation is topology-aware: fact tables start at the origin, dimension
tables in an outer ring. This gives the spring forces a head-start toward the
correct star topology without requiring many iterations to converge.

### Layout embedded in SchemaGraph.metadata
`calculate_layout(tables, rels)` returns `{ table_name: {x, y} }`, which the
schema route embeds under `SchemaGraph.metadata["layout"]`. This keeps layout
data as first-class response payload without modifying the `SchemaGraph` model.

## Inputs and Outputs

### RelationshipEngine

```python
engine = RelationshipEngine(use_naming_inference=False)
relationships: List[Relationship] = engine.infer(tables)
# Side effect: table.table_type may be mutated on fact/dim/bridge tables
```

| Step | Input trigger | Output | Confidence |
|------|---------------|--------|------------|
| 1 | `col.is_foreign_key=True` | ONE_TO_MANY (ONE_TO_ONE if col is also PK) | 1.0 |
| 2 | column name ends with `_id/_key/_fk/_ref/_code/_num`, opt-in | ONE_TO_MANY | 0.75 |
| 3 | same column name appears as PK in one table, non-PK in another | ONE_TO_MANY | 0.5 |
| 4 | table with 2–3 cols, ≥2 FKs pointing to different tables | MANY_TO_MANY | 0.85 |
| 5 | embedded in 1–4 | relationship_type set per rule | — |
| 6 | all duplicates | keep highest-confidence per (src_table, src_col, tgt_table) | — |

### calculate_layout / LayoutEngine

```python
from inference.layout_engine import calculate_layout

layout: Dict[str, Dict[str, float]] = calculate_layout(tables, relationships)
# { "orders": {"x": 150.3, "y": -42.1}, "customers": {"x": -400.0, "y": 0.0}, … }
```

The `LayoutEngine` class wraps the same function:

```python
engine = LayoutEngine()
layout = engine.calculate(graph)           # SchemaGraph → layout
layout = engine.calculate_for_tables(tables, rels)  # explicit lists
```

## Edge Cases

| Case | Handled by |
|------|------------|
| Empty table list | `infer([])` returns `[]`; `calculate_layout([], [])` returns `{}` |
| Single table, no FKs | Returns empty relationships; layout places table at (0, 0) |
| FK col is also PK | Step 1 sets `ONE_TO_ONE` instead of `ONE_TO_MANY` |
| Two steps infer same relationship | Step 6 keeps highest-confidence version |
| Bridge table with 3 cols (2 FK + 1 non-FK) | Accepted — 3-column bridge is valid |
| Bridge table with 4+ columns | Not treated as bridge (column count guard) |
| Both FKs in a bridge point to the same table | Not treated as bridge (unique target guard) |
| `table_type` already set (not "unknown") | Not overwritten — explicit type wins |
| Naming inference prefix matches own table | Skipped — source and target must differ |
| Parallel FK columns with same name across many tables | Each pair deduplicated independently |
| Fact table with multiple dim FKs | All spring attractions balanced; fact stays near origin |
| Tables with no connections | Repulsion pushes them into the grid area; no spring attraction |

## Not Yet Implemented

- Cardinality inference via row count heuristics (requires `Table.row_count`)
- Reverse relationships (currently only `source → target`, not `target ← source`)
- Cycle detection and warning when circular FKs are present
- Layout stability across re-renders (positions change on each API call)
- Schema persistence (layout not saved between API calls)
- MySQL and SQLite live-DB connectors (Phase 2 deferred)

## Usage Example

### Python

```python
from parsers.ddl_parser import DDLParser
from inference.relationship_engine import RelationshipEngine
from inference.layout_engine import calculate_layout

ddl = """
CREATE TABLE dim_customers (customer_key SERIAL PRIMARY KEY, name TEXT);
CREATE TABLE fact_sales (
    sale_id       SERIAL PRIMARY KEY,
    customer_key  INT REFERENCES dim_customers(customer_key),
    amount        DECIMAL
);
"""

tables = DDLParser().parse(ddl)
engine = RelationshipEngine(use_naming_inference=False)
rels = engine.infer(tables)
layout = calculate_layout(tables, rels)

print(rels[0].relationship_type)   # ONE_TO_MANY
print(rels[0].confidence)          # 1.0
print(rels[0].inferred)            # False

fact = next(t for t in tables if t.name == "fact_sales")
print(fact.table_type)             # "fact"

print(layout["fact_sales"])        # {"x": 0.0, "y": 0.0}  (near origin)
print(layout["dim_customers"])     # {"x": ~300-600, "y": ~0}  (orbit)
```

### curl (full pipeline in one call)

```bash
curl -X POST http://localhost:8000/api/schema/ddl \
  -H "Content-Type: application/json" \
  -d '{
    "ddl": "CREATE TABLE customers (id SERIAL PRIMARY KEY); CREATE TABLE orders (id SERIAL PRIMARY KEY, customer_id INT REFERENCES customers(id));",
    "use_naming_inference": false
  }'
# Response includes .tables, .relationships, and .metadata.layout
```
