# SchemaViz Documentation Index

This is the entry point for all developer documentation. Each file covers a distinct layer of the system.

| File | What it covers |
|------|----------------|
| [architecture.md](architecture.md) | System overview, monorepo structure, key design decisions, data flow diagram |
| [parsers.md](parsers.md) | DDL parser, CSV schema manifest parser, PostgreSQL DB connector — inputs, outputs, edge cases |
| [inference.md](inference.md) | 6-step relationship inference pipeline (explicit FK, naming, shared columns, bridge, cardinality, deduplication) |
| [ai-assistant.md](ai-assistant.md) | Groq integration, session state warning (in-memory only), AI panel, SQL modal, Phase 4 implementation notes |
| [frontend.md](frontend.md) | Zustand stores (schemaStore, uiStore, aiStore), typed API client, ThemeProvider, InputPanel |
| [canvas.md](canvas.md) | TableNode, RelationshipEdge (crow's foot), MiniMap, DiagramCanvas, PNG/SVG export |
| [panels.md](panels.md) | AIPanel, SearchPanel, FilterPanel, SQLModal — state connections and design decisions |
| [detail-view.md](detail-view.md) | TableDetailPanel, lineage tracing (BFS), Tooltip system, dark mode finalization |

## Quick start

```bash
# Backend (Python 3.12+)
bash scripts/start-backend.sh
# → http://localhost:8000

# Frontend (Node 20+)
bash scripts/start-frontend.sh
# → http://localhost:3000

# Both together
bash scripts/start-all.sh
```

## Project layout

```
backend/
  api/routes/       FastAPI routers — health, schema, ai
  parsers/          DDLParser, CSVParser, DBConnector
  inference/        RelationshipEngine, LayoutEngine
  ai/               GroqClient stub (Phase 4)
  models/           Pydantic models — SchemaGraph, Table, Column, Relationship
  tests/            Unit + integration tests
frontend/
  app/              Next.js App Router pages + globals.css
  components/
    canvas/         DiagramCanvas, TableNode, RelationshipEdge, MiniMap, SQLModal, TableDetailPanel
    panels/         InputPanel, AIPanel, SearchPanel, FilterPanel
    ui/             ThemeProvider, ThemeToggle, Tooltip, Badge
  hooks/            useSchema, useLayout, useSearch
  lib/              types.ts, api.ts, lineage.ts, utils.ts
  store/            schemaStore, uiStore, aiStore
docs/               This directory
tasks/              todo.md, finished.md, lessons.md, prompts_log.md
```

## Key design rules (from lessons.md)

1. Always separate parser logic from inference logic
2. React Flow node positions must be calculated server-side (via LayoutEngine), never inline
3. Groq API calls must always have a fallback if the model is rate-limited
4. SQL DDL parsing is fragile — always sanitize input before parsing
5. Foreign key inference from naming conventions must be opt-in, not default
