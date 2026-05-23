# Prompt Log

### Phase 4 — Groq AI Integration
Status: Complete | Date: 2026-05-23
Deliverables:
- backend/ai/groq_client.py: AsyncGroq, RateLimitError fallback (primary → fallback model → message), no-op without GROQ_API_KEY
- backend/ai/prompts.py: build_schema_context() with 20-table / 8-rel cap
- backend/api/routes/ai.py: wired query_ai with graph + history; HistoryMessage model; graph field (not schema to avoid Pydantic clash)
- frontend/lib/api.ts: chatWithAI sends graph + history; explainTable/generateJoinSQL forward history
- frontend/components/panels/AIPanel.tsx: sendChat, handleQuickAction, handleExplainTable pass conversation history
- tests: updated 2 tests from 501 → 200 assertions; 123/123 passing
Notable: renamed field from "schema" to "graph" to avoid Pydantic BaseModel.schema shadow

### Docker Removal Prompt
Status: Complete | Date: 2026-05-23
Changes: Deleted Dockerfiles and docker-compose.yml, added render.yaml,
vercel.json, scripts/start-*.sh, updated README and architecture.md.
Deliverables:
- Deleted: backend/Dockerfile, frontend/Dockerfile, docker-compose.yml
- Created: backend/render.yaml, frontend/vercel.json, frontend/.env.production
- Created: scripts/start-backend.sh, scripts/start-frontend.sh, scripts/start-all.sh
- Updated: next.config.ts (removed standalone output), README.md (Quick Start + Deployment), docs/architecture.md (Deployment Architecture), docs/index.md (shell scripts)
Notable: Grep audit confirmed zero Docker references in source files after cleanup

### Prompt 9 — Tests + Docker + README + Deployment Config
Status: Complete | Date: 2026-05-23
Deliverables:
- backend/tests/test_integration.py: 27 tests — star schema (8), bridge table (5), orphan detection (5), full pipeline (4), AI routes (5); all 123 backend tests passing
- backend/requirements.txt: pytest-cov==5.0.0
- frontend/components/ui/Tooltip.tsx: ReactNode import fix (`import { type ReactNode }`)
- frontend/next.config.ts: standalone output + BACKEND_URL rewrite (`/api/*` → `${BACKEND_URL}/api/*`)
- frontend/Dockerfile: multi-stage build (deps/builder/runner), standalone output, BACKEND_URL ARG
- docker-compose.yml: BACKEND_URL build arg, NEXT_PUBLIC_API_URL env, GROQ_API_KEY with empty default
- docs/ai-assistant.md: GroqClient, session state warning (in-memory only), Phase 4 notes
- docs/index.md: full documentation index
- docs/architecture.md: route table fix, folder structure section, current state accuracy
- README.md: final audit, BACKEND_URL env var, Known Limitations
Notable: BACKEND_URL/NEXT_PUBLIC_API_URL separation is the key Docker networking insight; standalone output requires explicit static asset copy in Dockerfile

### Prompt 8 — Table Detail Panel + Lineage + Tooltips + Dark Mode
Status: Complete | Date: 2026-05-23
Deliverables:
- lib/lineage.ts: bidirectional BFS, O(V+E), returns {tableIds, edgeIds, levels}
- store/uiStore.ts: lineageActive/lineageTableIds/lineageEdgeIds/lineageLevels + setLineage/clearLineage
- components/ui/Tooltip.tsx: rewritten — 300ms delay, ReactNode, createPortal, auto-flip below at top < 60px
- components/canvas/TableDetailPanel.tsx: slide-in right panel, absolute position, 300ms CSS transition, AI explain (501 fallback), Trace/Clear Lineage, columns with FK links, in/out relationship tabs
- components/canvas/TableNode.tsx: Tooltip on PK/FK badge icons + column name (shows data_type/nullable)
- components/canvas/RelationshipEdge.tsx: darkMode-aware colors (light: indigo-500/amber-500/red-500; dark: indigo-400/amber-400/red-400)
- components/canvas/DiagramCanvas.tsx: lineageActive opacity dimming (0.15), clearLineage in onPaneClick
- components/ui/ThemeToggle.tsx: Sun/Moon crossfade via opacity+rotate transition
- app/page.tsx: <TableDetailPanel /> inside <main> alongside <DiagramCanvas />
- app/globals.css: CSS custom properties for color tokens in :root + .dark
- docs/detail-view.md
Notable: Panel is absolute (not sidebar) so it slides over canvas; lineage dims vs FilterState hides; createPortal escapes ReactFlow SVG stacking context; clearLineage on pane click keeps lineage/selection in sync

### Prompt 0 — Task Tracking Setup
Status: Complete | Date: 2026-05-22

### Prompt 1 — Architecture + Project Scaffold
Status: Complete | Date: 2026-05-22

### Prompt 2 — Backend Parsers
Status: Complete | Date: 2026-05-22
Notable: named CONSTRAINT uses expressions[] not kind field in sqlglot AST

### Prompt 3 — Relationship Inference Engine
Status: Complete | Date: 2026-05-22
Notable: Pydantic v2 models mutable by default; table_type patched in-place

### Prompt 7 — AI Panel + Search + Filter + SQL Join Generator
Status: Complete | Date: 2026-05-23
Deliverables:
- uiStore: FilterState + focusNodeId + sqlModalRelationship
- useSearch: fuzzy subsequence match, 150ms debounce, SearchResult type
- AIPanel: full chat, MarkdownText renderer, quick actions, typing indicator, silent init
- SearchPanel: grouped results, HighlightText, click-to-focus (focusNodeId)
- FilterPanel: type checkboxes, schema multiselect, inferred/confidence toggles+slider
- SQLModal: generateJoinSQL + local fallback, regex SQL highlighter, copy, extend-to-AI
- DiagramCanvas: filter nodes/edges by FilterState, pan-to-node via focusNodeId/fitView
Notable: used inline MarkdownText instead of react-markdown (ESM/Next.js 14 transpile issue); focusNodeId decouples SearchPanel from ReactFlowProvider

### Prompt 6 — React Flow Diagram Canvas
Status: Complete | Date: 2026-05-23
Deliverables:
- DiagramCanvas.tsx: ReactFlowProvider, node/edge transforms, PNG/SVG export (html-to-image lazy import)
- TableNode.tsx: 280px ERD card, type-color header, per-column Handles, selected/highlighted rings
- RelationshipEdge.tsx: crow's foot SVG notation, confidence-based color/dash, hover tooltip
- MiniMap.tsx: dark-mode aware, table-type color coding
Notable: nodeTypes/edgeTypes outside component prevents re-render cascade; crow's foot computed geometrically (no SVG markers) for clean cross-edge rendering

### Prompt 5 — Frontend Scaffold
Status: Complete | Date: 2026-05-22
Deliverables:
- 3 Zustand stores rewritten to new spec (schemaStore, uiStore, aiStore)
- lib/api.ts: 7 typed functions + axios error interceptor
- ThemeProvider: SSR-safe dark mode (initializeTheme on mount)
- page.tsx: toolbar + sidebar panel system + canvas placeholder
- InputPanel: 3 fully working tabs (DDL/CSV/DB)
- hooks updated for new store shape
Notable: aiStore sessionId auto-generated on store creation via crypto.randomUUID();
activePanel model replaces individual open/close booleans
