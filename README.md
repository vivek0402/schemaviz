# SchemaViz — Schema Visualization Assistant

Parse database schemas from SQL DDL, CSV files, or live database connections,
and visualize them as interactive diagrams with AI-assisted explanation.

## Features

- **DDL parsing** — paste `CREATE TABLE` SQL and get an instant diagram
- **CSV schema manifest** — upload a schema-description CSV and infer column types
- **Live DB introspection** — connect a live PostgreSQL database to read its schema
- **Relationship inference** — 6-step pipeline: explicit FKs, naming conventions (opt-in), shared columns, bridge tables, cardinality, deduplication
- **Auto-layout** — force-directed layout computed server-side; fact tables at center, dimension tables orbit
- **AI assistant** — chat panel with quick actions, table explain, and JOIN SQL generator; Groq backend _(Phase 4)_
- **Interactive canvas** — React Flow ERD diagram with crow's foot edges, zoom, pan, and minimap
- **Search** — real-time fuzzy search across tables and columns, click-to-focus on canvas
- **Filter** — hide tables by type (fact/dimension/bridge/staging), filter edges by confidence
- **SQL JOIN generator** — click any relationship edge tooltip → auto-generates JOIN SQL with syntax highlighting
- **Table detail panel** — slide-in right panel on node click; columns, FK links, incoming/outgoing relationship tabs, AI explain, lineage trace
- **Lineage tracing** — BFS from selected table; non-connected tables/edges dim to 20% opacity; "Clear Lineage" in panel or click canvas background to deactivate
- **Tooltips** — 300ms-delay portal tooltips on PK/FK badges and column names throughout the diagram
- **Dark mode** — persisted to `localStorage`, ThemeProvider reads on mount; brighter edge colors in dark mode; smooth Sun/Moon icon crossfade
- **Export** — PNG, SVG (canvas toolbar); PDF _(deferred)_

> Items marked _(Phase N)_ or _(deferred)_ are scaffolded but not yet implemented.

## Architecture

```
frontend/    Next.js 14 (App Router) + React Flow + Zustand + Tailwind
backend/     FastAPI + Pydantic v2 + SQLAlchemy + Groq SDK
postgres     PostgreSQL 16 (persistence layer)
```

See [docs/architecture.md](docs/architecture.md) for full detail.

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description |
|---|---|
| `GROQ_API_KEY` | Groq API key for AI assistant |
| `DATABASE_URL` | PostgreSQL connection string |
| `SUPABASE_URL` | Optional: Supabase project URL |
| `SUPABASE_KEY` | Optional: Supabase anon key |
| `CORS_ORIGINS` | Comma-separated allowed origins |

### Frontend (`frontend/.env.local`)

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL for direct calls (default: `http://localhost:8000`) |
| `NEXT_PUBLIC_APP_NAME` | App display name (default: `SchemaViz`) |
| `BACKEND_URL` | Optional override for server-side API rewrite target (default: `NEXT_PUBLIC_API_URL`) |

## Quick Start

**Prerequisites:** Python 3.12+, Node.js 20+

**Backend:**
```bash
bash scripts/start-backend.sh
# Runs at http://localhost:8000
# API docs at http://localhost:8000/docs
```

**Frontend:**
```bash
bash scripts/start-frontend.sh
# Runs at http://localhost:3000
```

**Both together:**
```bash
bash scripts/start-all.sh
```

## Deployment

| Service | Platform | Config file |
|---------|----------|-------------|
| Backend | Render (free tier) | `/backend/render.yaml` |
| Frontend | Vercel (free tier) | `/frontend/vercel.json` |
| Database | Supabase (free tier) | env vars only |

Steps:
1. Push repo to GitHub
2. Connect backend repo to Render — it reads `render.yaml` automatically
3. Connect frontend repo to Vercel — it reads `vercel.json` automatically
4. Set all env vars in Render and Vercel dashboards

## Input Formats

| Format | Status | Notes |
|---|---|---|
| SQL DDL | **Implemented** | CREATE TABLE, inline & table-level PK/FK, ALTER TABLE FK, schema-qualified names, comments |
| CSV schema manifest | **Implemented** | `table_name,column_name,data_type,is_primary_key,is_foreign_key,references_table,references_column` |
| PostgreSQL (live) | **Implemented** | information_schema introspection — columns, PKs, FKs |
| MySQL | Not yet | Phase 2 deferred |
| SQLite | Not yet | Phase 2 deferred |

## API Endpoints

| Method | Path | Description | Status |
|---|---|---|---|
| GET | `/api/health` | Health check | Implemented |
| POST | `/api/schema/ddl` | Parse DDL → infer → layout → SchemaGraph | **Implemented** |
| POST | `/api/schema/csv` | Parse CSV → infer → layout → SchemaGraph | **Implemented** |
| POST | `/api/schema/connect` | Introspect PostgreSQL → infer → layout → SchemaGraph | **Implemented** |
| GET | `/api/schema/{id}` | Fetch saved schema | Stubbed (Phase 2 persistence) |
| POST | `/api/ai/query` | AI chat query | Stubbed (Phase 4) |
| POST | `/api/ai/explain/{id}` | Explain schema | Stubbed (Phase 4) |

## Known Limitations

- MySQL and SQLite DB connectors not yet implemented (Phase 2 deferred)
- Schema persistence (saving/loading by ID) not yet implemented
- AI endpoints (Groq) return HTTP 501 until Phase 4 — chat responses show "not yet implemented"; SQL JOIN modal falls back to a local INNER JOIN template; AI explain in TableDetailPanel shows placeholder text
- Filter preferences are not persisted across page reloads (deferred)
- PDF export not yet implemented (deferred)
- Search highlights only contiguous matches; fuzzy-spread matches are found but not highlighted
- Lineage panel does not show hop-distance badges on dimmed nodes (deferred)
