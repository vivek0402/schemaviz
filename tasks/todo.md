# Schema Visualization Assistant — Task List

## Phase 0: Task Tracking Setup
- [x] Create /tasks/ directory and seed files

## Phase 1: Architecture + Project Scaffold
- [x] Define overall system architecture and tech stack decisions
- [x] Initialize monorepo structure (backend + frontend)
- [x] Set up TypeScript configs, ESLint, Prettier
- [x] Configure environment variable management (.env.example)
- [x] Set up package.json scripts (dev, build, test, lint)

## Phase 2: Backend Parsers (DDL, CSV, DB Connector)
- [x] Implement SQL DDL parser (CREATE TABLE, constraints, indexes)
- [x] Implement CSV schema parser (header inference, type detection)
- [x] Implement database connector (PostgreSQL)
- [x] Normalize parsed output into a unified SchemaNode format
- [x] Write unit tests for all parsers

## Phase 3: Relationship Inference Engine
- [x] Implement explicit foreign key extraction from DDL
- [x] Implement opt-in naming-convention FK inference (userId → users.id)
- [x] Implement cardinality detection (1:1, 1:N, M:N)
- [x] Build relationship graph data structure
- [x] Write unit tests for inference engine

## Phase 4: AI Assistant (Groq Integration)
- [x] Set up Groq API client with auth and rate-limit handling
- [x] Implement fallback strategy when Groq is rate-limited (primary → fallback model → message)
- [x] Build prompt templates for schema explanation and suggestions (build_schema_context)
- [x] Wire /api/ai/query with full schema context + conversation history
- [ ] Implement streaming response support — deferred

## Phase 5: Frontend Scaffold (Next.js 14, Tailwind, Zustand)
- [x] Set up Zustand stores (schemaStore, uiStore, aiStore)
- [x] Typed API client (lib/api.ts)
- [x] InputPanel — three tabs: DDL, CSV, DB
- [x] Root layout with ThemeProvider and toolbar
- [x] Update hooks for new store shape

## Phase 6: React Flow Diagram Canvas
- [x] Install and configure React Flow + html-to-image
- [x] Build TableNode component (columns, PK/FK badges, per-column handles, type-color header)
- [x] Build RelationshipEdge component (crow's foot notation, confidence color/dash, tooltip)
- [x] Build MiniMap component (dark mode aware, table-type color coding)
- [x] DiagramCanvas wrapper (ReactFlowProvider, export PNG/SVG, empty state)
- [x] docs/canvas.md

## Phase 7: AI Panel + Search + Filter + SQL Join Generator
- [x] Build AI assistant side panel (chat interface)
- [x] Implement table/column search with highlight
- [x] Implement schema filter (show/hide tables, filter by type)
- [x] Build SQL JOIN query generator modal (SQLModal)
- [x] Update uiStore: FilterState, focusNodeId, sqlModalRelationship
- [x] Update DiagramCanvas: filter nodes/edges, pan-to-node (focusNodeId)
- [x] docs/panels.md

## Phase 8: Table Detail Panel + Lineage + Tooltips + Dark Mode
- [x] lib/lineage.ts: BFS from selectedTableId, returns {tableIds, edgeIds, levels}
- [x] uiStore.ts: lineageActive, lineageTableIds, lineageEdgeIds, lineageLevels, setLineage, clearLineage
- [x] components/ui/Tooltip.tsx: 300ms delay, React.ReactNode content, createPortal, auto-flip
- [x] components/canvas/TableDetailPanel.tsx: slide-in right panel, header, AI explain, Trace Lineage, columns, relationship tabs
- [x] components/canvas/TableNode.tsx: Tooltip on PK/FK badge icons and column names
- [x] components/canvas/RelationshipEdge.tsx: dark-mode-aware edge colors (indigo-400/amber-400/red-400)
- [x] components/canvas/DiagramCanvas.tsx: lineage opacity (0.15 for non-lineage), clearLineage on onPaneClick
- [x] components/ui/ThemeToggle.tsx: smooth icon crossfade animation
- [x] app/page.tsx: mount TableDetailPanel inside <main>
- [x] app/globals.css: --color-pk, --color-fk, --color-fact, --color-dimension, --color-bridge
- [x] docs/detail-view.md

## Phase 9: Tests + Docker + README + Deployment Config
- [x] Write integration tests for backend API routes (test_integration.py — star schema, bridge table, AI routes, orphan detection)
- [x] Fix Tooltip.tsx ReactNode import (TypeScript strict compliance)
- [x] Create/verify Dockerfile for backend service (python:3.12-slim, uvicorn)
- [x] Create Dockerfile for frontend service (node:20-alpine multi-stage, standalone output)
- [x] Finalize docker-compose.yml (BACKEND_URL arg, NEXT_PUBLIC_API_URL env, postgres healthcheck)
- [x] next.config.ts: output standalone + BACKEND_URL rewrite
- [x] README.md final audit pass (all phases, env vars, known limitations)
- [x] Create docs/ai-assistant.md (GroqClient, session warning, Phase 4 notes)
- [x] Create docs/index.md (documentation index, quick start, design rules)
- [x] Update docs/architecture.md (accurate route table, folder structure)
- [ ] Write end-to-end tests (Playwright or Cypress) — deferred
- [ ] Configure Vercel / Railway deployment — deferred

## Deployment Config (Render + Vercel)
- [x] Remove Docker, add Render + Vercel deployment config
