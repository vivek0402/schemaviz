# Architecture

## Overview

Schema Visualization Assistant is a full-stack web application that parses database schemas
from multiple sources (SQL DDL, CSV, live DB connections), infers entity relationships,
and renders them as an interactive diagram. An AI assistant powered by Groq provides
schema explanation and SQL generation on demand.

The system is split into two independently deployable services:
- **Backend** — FastAPI, Python 3.12, responsible for all parsing, inference, and AI calls
- **Frontend** — Next.js 14 (App Router), React Flow, Zustand, responsible for rendering and user interaction

A PostgreSQL database provides persistence for saved schema graphs.

## Key Design Decisions

### Parser ↔ Inference separation
Parsers extract raw structural data from a source (DDL text, CSV bytes, DB catalog).
They produce a `SchemaGraph` with `inferred=False` relationships only.
The `RelationshipEngine` runs as a second, independent pass and populates inferred relationships.
This keeps each module testable in isolation and avoids cross-contamination of parsing errors
with inference logic. (Enforced by lessons.md rule #1.)

### Server-side layout
Node positions for the React Flow diagram are computed by `LayoutEngine` in the backend
and returned in the API response. The frontend hook (`useLayout`) maps these positions
onto React Flow `Node` objects. This prevents position jitter between renders and allows
the layout algorithm to be swapped (dagre → ELK → force-directed) without touching any
React component. (Enforced by lessons.md rule #2.)

### Groq with mandatory fallback
All calls to Groq are wrapped in `GroqClient`, which catches `RateLimitError` and returns
a plain-language fallback message instead of propagating a 429. Callers never see an error
for rate limiting — only a degraded response. (Enforced by lessons.md rule #3.)

### Naming-convention FK inference is opt-in
`RelationshipEngine` accepts `use_naming_inference=False` by default. Columns like `user_id`
are **not** automatically linked to `users.id` unless the caller explicitly opts in.
This prevents false relationships in schemas that happen to use `_id` suffixes for
non-FK purposes. (Enforced by lessons.md rule #5.)

### Pydantic v2 models as the contract
`SchemaGraph`, `Table`, `Column`, `Relationship` in `backend/models/schema_models.py`
are the single source of truth for the data contract between parser → inference → API → frontend.
The TypeScript types in `frontend/lib/types.ts` are manually kept in sync (no codegen yet).

## Inputs and Outputs

### Backend entrypoints

| Route | In | Out |
|-------|----|-----|
| `POST /api/schema/ddl` | JSON `{ ddl: string, use_naming_inference?: bool }` | `SchemaGraph` JSON |
| `POST /api/schema/csv` | Multipart file upload (`.csv`) | `SchemaGraph` JSON |
| `POST /api/schema/connect` | JSON DB connection params | `SchemaGraph` JSON |

### Frontend data flow
```
User input (DDL/CSV/DB)
  → useSchema hook
    → lib/api.ts (axios)
      → FastAPI backend
        → Parser → RelationshipEngine → LayoutEngine
          → SchemaGraph JSON
  → schemaStore (Zustand)
    → useLayout hook
      → React Flow nodes + edges
        → DiagramCanvas
```

## Edge Cases

- Empty DDL string → `DDLParser.parse("")` returns `[]` (empty list, not an error)
- CSV with no required headers → `CSVParser` returns errors; no tables produced
- DB connection timeout → `DBConnector.introspect` raises; API layer wraps in HTTP 503
- Tables with no columns → valid; `Table.columns` defaults to `[]`
- Tables with no relationships → no entries in `SchemaGraph.relationships`; LayoutEngine still positions them

## Not Yet Implemented

- Groq API calls (Phase 4) — `GroqClient.chat` raises `NotImplementedError`; all `/api/ai/*` routes return 501
- Schema persistence — `GET /api/schema/{id}` returns 501; no CRUD on `SchemaRecord`
- Alembic migrations — models exist, no migration scripts
- MySQL / SQLite DB connectors — `DBConnector` raises `ValueError` for these types

## Folder Structure

```
backend/
  api/routes/       health.py, schema.py, ai.py
  parsers/          ddl_parser.py, csv_parser.py, db_connector.py, base.py, type_maps.py
  inference/        relationship_engine.py, layout_engine.py
  ai/               groq_client.py, prompts.py
  models/           schema_models.py, db_models.py
  tests/            test_parsers.py, test_inference.py, test_api.py, test_integration.py
  main.py           FastAPI app assembly + CORS
  config.py         pydantic-settings Settings class

frontend/
  app/              layout.tsx, page.tsx, globals.css
  components/
    canvas/         DiagramCanvas, TableNode, RelationshipEdge, MiniMap, SQLModal, TableDetailPanel
    panels/         InputPanel, AIPanel, SearchPanel, FilterPanel
    ui/             ThemeProvider, ThemeToggle, Tooltip, Badge
  hooks/            useSchema.ts, useLayout.ts, useSearch.ts
  lib/              types.ts, api.ts, lineage.ts, utils.ts, constants.ts
  store/            schemaStore.ts, uiStore.ts, aiStore.ts
```

## Deployment Architecture

- Backend: FastAPI on Render (free tier). `render.yaml` defines the build and
  start commands. Environment variables set via Render dashboard.
- Frontend: Next.js on Vercel (free tier). `vercel.json` defines build config.
  Environment variables set via Vercel dashboard.
- Database: Supabase PostgreSQL. Connection via `DATABASE_URL` env var.
- Local development: shell scripts in `/scripts/` start both servers in parallel.

## Usage Example

```bash
# Start the backend in dev mode
bash scripts/start-backend.sh

# Health check
curl http://localhost:8000/api/health
# → {"status": "ok"}

# Browse interactive API docs
open http://localhost:8000/docs
```
