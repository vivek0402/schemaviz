# Finished

## Finished

### Phase 4: AI Assistant (Groq Integration)
- [x] backend/ai/groq_client.py: `AsyncGroq` client; primary (llama3-70b) → fallback (llama3-8b) on RateLimitError → plain message; no-op when GROQ_API_KEY is unset
- [x] backend/ai/prompts.py: `build_schema_context(schema)` — compact table/relationship summary, capped at 20 tables + 8 rels for token budget
- [x] backend/api/routes/ai.py: `HistoryMessage` model; `AIQueryRequest` with `graph` (SchemaGraph dict) + `history`; `query_ai` builds system prompt with schema context + calls groq_client.chat; returns `AIQueryResponse`
- [x] frontend/lib/api.ts: `chatWithAI` sends `graph` + `history`; `explainTable` and `generateJoinSQL` forward optional history param
- [x] frontend/components/panels/AIPanel.tsx: `sendChat`, `handleQuickAction`, `handleExplainTable` all capture `messages` as history before calling the API
- [x] tests/test_api.py: updated `test_ai_query_not_implemented` → `test_ai_query_returns_200_no_key`
- [x] tests/test_integration.py: updated `test_ai_query_returns_501` → `test_ai_query_returns_200_without_api_key`
- All 123 tests passing
Notable: Pydantic field `schema` renamed to `graph` to avoid shadowing `BaseModel.schema`; history captured before `addMessage("user", ...)` to exclude the current turn from prior context

### Deployment Config — Remove Docker, add Render + Vercel
- [x] Deleted: backend/Dockerfile, frontend/Dockerfile, docker-compose.yml
- [x] Created: backend/render.yaml (Render web service, 5 env vars)
- [x] Created: frontend/vercel.json (framework=nextjs, NEXT_PUBLIC_API_URL)
- [x] Created: frontend/.env.production (NEXT_PUBLIC_API_URL, NEXT_PUBLIC_APP_NAME)
- [x] Created: scripts/start-backend.sh, scripts/start-frontend.sh, scripts/start-all.sh
- [x] Updated: frontend/next.config.ts — removed `output: "standalone"`, removed BACKEND_URL rewrite
- [x] Updated: README.md — replaced "Development Setup" + Docker section with Quick Start + Deployment table
- [x] Updated: docs/architecture.md — added Deployment Architecture section
- [x] Updated: docs/index.md — replaced docker compose quick start with shell scripts
- [x] Grep audit: no Docker references remain in source files (ts/tsx/py/json/yaml/sh)
Notable: Vercel handles Next.js natively so `output: standalone` is unnecessary; Render reads render.yaml from repo root of the backend directory

### Phase 9: Tests + Docker + README + Deployment Config
- [x] backend/tests/test_integration.py: 27 new integration tests — TestFullPipeline (4), TestStarSchema (8), TestBridgeTable (5), TestOrphanDetection (5), AI route tests (5) — all 123 backend tests passing
- [x] backend/requirements.txt: added pytest-cov==5.0.0
- [x] components/ui/Tooltip.tsx: fixed ReactNode import (`import { type ReactNode }` instead of `React.ReactNode` namespace)
- [x] frontend/next.config.ts: `output: "standalone"` + BACKEND_URL-based `/api/*` rewrite for Docker networking
- [x] frontend/Dockerfile: multi-stage (deps → builder → runner); standalone output; ARG BACKEND_URL passed at build time
- [x] docker-compose.yml: `args: BACKEND_URL=http://backend:8000`; `NEXT_PUBLIC_API_URL=http://localhost:8000`; removed dev volume mount; GROQ_API_KEY with empty default
- [x] docs/ai-assistant.md: GroqClient docs, **session state warning** (in-memory only, lost on reload), AIPanel/SQLModal/TableDetailPanel AI integration, Phase 4 implementation notes
- [x] docs/index.md: documentation index table for all 8 docs, quick start, project layout, key design rules
- [x] docs/architecture.md: fixed outdated route table, added Folder Structure, updated Not Yet Implemented section
- [x] README.md: final audit — all phases, BACKEND_URL env var, Known Limitations section, deferred items
Notable: BACKEND_URL (server-only, Docker internal) vs NEXT_PUBLIC_API_URL (baked at build, browser-visible) separation prevents Docker networking issue where browser can't resolve `backend` hostname; standalone Next.js output cuts image size significantly

### Phase 8: Table Detail Panel + Lineage + Tooltips + Dark Mode
- [x] lib/lineage.ts: bidirectional BFS returning {tableIds, edgeIds, levels}; O(V+E) using Map adjacency list
- [x] store/uiStore.ts: lineageActive, lineageTableIds, lineageEdgeIds, lineageLevels; setLineage, clearLineage actions
- [x] components/ui/Tooltip.tsx: full rewrite — 300ms useRef timer, React.ReactNode content, createPortal to document.body, auto-flips below when rect.top < 60px
- [x] components/canvas/TableDetailPanel.tsx: absolute right-0, translate-x transition, header (name/schema/type badge/counts), Explain with AI (with 501 fallback), Trace/Clear Lineage, columns list with FK links, outgoing/incoming relationship tabs
- [x] components/canvas/TableNode.tsx: Tooltip on PK badge ("Primary Key"), Tooltip on FK badge ("FK → table.col"), Tooltip on column name (shows data_type + nullable)
- [x] components/canvas/RelationshipEdge.tsx: reads darkMode from uiStore; light (#6366f1/#f59e0b/#ef4444) vs dark (#818cf8/#fbbf24/#f87171) color sets
- [x] components/canvas/DiagramCanvas.tsx: lineageTableSet/lineageEdgeSet via useMemo; non-lineage nodes/edges get style:{opacity:0.15}; clearLineage called in onPaneClick
- [x] components/ui/ThemeToggle.tsx: Sun/Moon cross-fade via opacity+rotate transition-all duration-300
- [x] app/page.tsx: <TableDetailPanel /> mounted inside <main> beside <DiagramCanvas />
- [x] app/globals.css: --color-pk/--color-fk/--color-fact/--color-dimension/--color-bridge in :root and .dark
- [x] docs/detail-view.md
Notable: TableDetailPanel is absolute within <main> (not a sidebar) so it slides over the canvas; lineage dims rather than hides (contrast with FilterState which uses hidden:true); Tooltip createPortal escapes ReactFlow overflow:hidden stacking context

### Phase 0: Task Tracking Setup
- [x] Create /tasks/ directory and seed files

### Phase 1: Architecture + Project Scaffold
- [x] Full monorepo scaffold (backend + frontend + docker-compose)
- [x] README.md, docs/architecture.md

### Phase 2: Backend Parsers (DDL, CSV, DB Connector)
- [x] DDLParser, CSVParser, DBConnector — 48 tests passing
- [x] docs/parsers.md

### Phase 3: Relationship Inference Engine
- [x] RelationshipEngine: 6-step pipeline, LayoutEngine: force-directed
- [x] 94/94 tests passing
- [x] docs/inference.md

### Phase 7: AI Panel + Search + Filter + SQL Join Generator
- [x] store/uiStore.ts: added FilterState (10 fields), focusNodeId, sqlModalRelationship; patchFilters, resetFilters, setFocusNode, openSQLModal, closeSQLModal actions
- [x] hooks/useSearch.ts: rewritten — takes searchQuery: string, debounce 150ms, fuzzy subsequence match, returns SearchResult[] with type/tableName/tableId/columnName/matchReason, tableCount, columnCount, debounced
- [x] components/panels/AIPanel.tsx: full chat UI — typing indicator (3 staggered bounce dots), inline MarkdownText renderer (bold/code/fenced blocks), quick actions (explain-schema/find-orphans/generate-joins/star-schema-tips), contextual "Explain [table]?" button from selectedTableId, silent init context message on mount, Ctrl+Enter submit
- [x] components/panels/SearchPanel.tsx: real-time search input, results grouped (Tables/Columns), HighlightText component (bolds matched substring), PK/FK/type badges, click → setSelectedTable + highlightRelationships + setFocusNode, result count summary
- [x] components/panels/FilterPanel.tsx: 6 table-type checkboxes, schema-name multiselect (shown only with >1 schema), showInferredOnly toggle, hideLoConfidence toggle, minConfidence slider (0–100%, step 5%, disabled when hideLoConfidence=false), Reset button
- [x] components/canvas/SQLModal.tsx: triggered by openSQLModal(rel) from RelationshipEdge; calls generateJoinSQL on mount, falls back to local INNER JOIN when AI returns 501; regex-based SQL syntax highlighter (keywords=violet, strings=amber, numbers=emerald, dotted-identifiers=sky); copy-to-clipboard, "Extend to full path" → chatWithAI then closes modal
- [x] components/canvas/RelationshipEdge.tsx: added "Generate SQL →" button inside EdgeLabelRenderer tooltip (pointerEvents: all); calls openSQLModal(rel)
- [x] components/canvas/DiagramCanvas.tsx: reads FilterState from uiStore, computes orphanTableIds, applies hidden: true to nodes (type/orphan/schema filters) and edges (inferred-only/minConfidence filters), useEffect watches focusNodeId → fitView then clears
- [x] app/page.tsx: added <SQLModal /> at page root (outside canvas stacking context)
- [x] docs/panels.md
Notable: focusNodeId bridges SearchPanel↔canvas without prop-drilling; sqlModalRelationship in uiStore allows RelationshipEdge (inside SVG) to trigger HTML modal; MarkdownText avoids ESM transpile complexity of react-markdown in Next.js 14

### Phase 6: React Flow Diagram Canvas
- [x] package.json: added html-to-image ^1.11.11
- [x] components/canvas/DiagramCanvas.tsx: ReactFlowProvider wrapper, nodes from useLayout(), edges from schemaGraph.relationships mapped via tableIdByName, onNodeClick → highlightRelationshipsForTable, fitView, export PNG/SVG via html-to-image (lazy import), empty state when no schema
- [x] components/canvas/TableNode.tsx: 280px wide, color-coded header by table_type (fact=indigo, dimension=emerald, bridge=amber, staging=slate, unknown=gray), per-column rows with PK (Key icon) and FK (Link icon) badges, Handle per column (source right, target left, id=col.name), selected ring (indigo), highlighted ring (amber) computed from highlightedRelationships
- [x] components/canvas/RelationshipEdge.tsx: getBezierPath curve, crow's foot SVG for MANY end (3-tine fork + base tick), single tick for ONE end, confidence-based color+dash (explicit=indigo solid, inferred≥0.6=amber dashed, low=red dotted), wider invisible hit path for hover, tooltip via EdgeLabelRenderer showing type/columns/confidence
- [x] components/canvas/MiniMap.tsx: 160×100px, dark-mode aware bg/border/mask, node colors by table_type
- [x] docs/canvas.md
Notable: nodeTypes/edgeTypes defined outside component to prevent React Flow re-render cascades; crow's foot tines fan from tip toward the edge body (not inside nodes); html-to-image is lazy-imported to reduce initial bundle

### Phase 5: Frontend Scaffold (Next.js 14, Tailwind, Zustand)
- [x] schemaStore: schemaGraph, selectedTableId, highlightedRelationships, highlightRelationshipsForTable
- [x] uiStore: activePanel, isSidebarOpen, zoom, initializeTheme
- [x] aiStore: sessionId (auto-generated UUID), messages, isTyping, addMessage(role, content)
- [x] lib/types.ts: added DBConnectionParams
- [x] lib/api.ts: parseFromDDL, parseFromCSV, connectToDatabase, chatWithAI, explainTable, generateJoinSQL, findOrphans; axios interceptor for user-friendly errors
- [x] components/ui/ThemeProvider.tsx: reads localStorage on mount, syncs dark class to <html>
- [x] app/layout.tsx: wraps children in ThemeProvider
- [x] app/page.tsx: toolbar with panel icons, two-column layout (sidebar + canvas)
- [x] components/panels/InputPanel.tsx: three tabs (DDL, CSV, DB) with full logic
    - DDL: textarea, .sql file upload, submit
    - CSV: drag-and-drop, file preview (first 5 rows), expected headers display
    - DB: host/port/user/pass/db/schema fields, test connection button, submit
- [x] hooks/useSchema.ts: updated for new store shape + new API functions
- [x] hooks/useLayout.ts: reads server positions from metadata.layout, falls back to grid
- [x] docs/frontend.md
