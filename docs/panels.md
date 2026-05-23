# Panels

## Overview

Phase 7 implements the three sidebar panels (AI, Search, Filter) and a SQL JOIN generator modal. All panels read from and write to Zustand stores; no prop-drilling is used.

- **AIPanel** — full chat interface with quick actions, typing indicator, and contextual table explain
- **SearchPanel** — real-time fuzzy search across tables and columns, with click-to-focus on the canvas
- **FilterPanel** — checkboxes, toggles, and a slider that hide nodes/edges on the diagram canvas
- **SQLModal** — standalone modal triggered from relationship edge tooltips; generates JOIN SQL with syntax highlighting

## Key Design Decisions

### Markdown renderer is built-in, not react-markdown
`react-markdown` v9+ is ESM-only and requires a large `transpilePackages` list in Next.js 14. A small inline renderer (`MarkdownText`) handles the subset of markdown that AI responses actually use: bold, inline code, fenced code blocks, and newlines. This keeps the bundle clean with no additional dependencies.

### focusNodeId in uiStore bridges panels ↔ canvas
SearchPanel cannot call `fitView` directly — it lives outside `ReactFlowProvider`. Instead, clicking a result writes `focusNodeId` to `uiStore`. An `useEffect` inside `CanvasInner` (which has `useReactFlow` access) watches that field and calls `fitView({ nodes: [{ id }], duration: 400 })`, then clears it. This decouples panel logic from React Flow internals.

### Filters live in uiStore, applied in DiagramCanvas
`FilterState` is stored in `uiStore` (UI concern). `DiagramCanvas` reads it and computes `hidden: true` on nodes and edges via `useMemo`. React Flow's `hidden` prop suppresses both rendering and layout impact. No separate "visible schema" data structure is needed.

### SQLModal falls back to local SQL when AI returns 501
`generateJoinSQL` calls the AI endpoint which returns HTTP 501 until Phase 4. The modal catches that error and builds a simple `INNER JOIN` query locally from the relationship's column data. This gives an immediately useful result even without the AI backend.

### AI init message is silent
On AIPanel mount, if a schema exists, a context-priming message is sent via `chatWithAI`. This is never added to `aiStore.messages` (not shown in the UI). The error is caught and discarded — it always returns 501 currently. The intent is to give the AI model the schema name/size once, so follow-up questions have context.

### schemaNames filter uses empty-array = all
When `filters.schemaNames` is an empty array, all schema names are visible. A non-empty array filters to only those names. The multiselect in FilterPanel shows schema names only when `availableSchemas.length > 1` (single-schema setups don't need this control).

## Inputs and Outputs

### uiStore additions

```typescript
interface FilterState {
  showFact: boolean;         // default true
  showDimension: boolean;    // default true
  showBridge: boolean;       // default true
  showStaging: boolean;      // default true
  showUnknown: boolean;      // default true
  showOrphans: boolean;      // default true
  schemaNames: string[];     // empty = all
  showInferredOnly: boolean; // default false
  hideLoConfidence: boolean; // default false
  minConfidence: number;     // default 0.5
}

// New actions
patchFilters(patch: Partial<FilterState>): void
resetFilters(): void
setFocusNode(id: string | null): void
openSQLModal(rel: Relationship): void
closeSQLModal(): void
```

### useSearch(searchQuery: string)

```typescript
type SearchResult = {
  type: "table" | "column";
  tableName: string;
  tableId: string;
  columnName?: string;
  matchReason: "name" | "type" | "pk" | "fk";
};

// Returns
{ results: SearchResult[], tableCount: number, columnCount: number, debounced: string }
```

Match logic: fuzzy subsequence match (every character in query must appear in the target in order). `matchReason` is "pk"/"fk" if the matched column has that flag, "type" if the data type matched (and name didn't), "name" otherwise.

### AIPanel

No props. Reads `aiStore` (sessionId, messages, isTyping) and `schemaStore` (schemaGraph, selectedTableId). Calls `chatWithAI`, `explainTable`, `generateJoinSQL`, `findOrphans` from `lib/api`.

Quick actions:
| Button | Behaviour |
|--------|-----------|
| Explain schema | `chatWithAI` with overview prompt |
| Find orphans | Local `findOrphans()` — no HTTP |
| Generate joins | `chatWithAI` between first two tables |
| Star schema tips | `chatWithAI` with optimisation prompt |

### FilterPanel

No props. Reads `uiStore.filters` and `schemaStore.schemaGraph`. Calls `patchFilters`, `resetFilters`.

### SearchPanel

No props. Reads `schemaStore.schemaGraph`. Writes `schemaStore.setSelectedTable`, `schemaStore.highlightRelationshipsForTable`, `uiStore.setFocusNode`.

### SQLModal

No props. Reads `uiStore.sqlModalRelationship`, `schemaStore.schemaGraph`. Calls `generateJoinSQL`, falls back to local SQL generator. Writes to `aiStore` when "Extend to full path" is used.

## Edge Cases

| Case | Handled by |
|------|------------|
| AI endpoints return 501 | `chatWithAI` rejects with "not yet implemented"; caught and shown as assistant message |
| Silent init message fails | Error swallowed with `.catch(() => {})` — never surfaced to user |
| generateJoinSQL returns 501 in SQLModal | Fallback local `buildFallbackSQL()` runs, showing a valid INNER JOIN |
| Search query < 1 char | `useSearch` returns empty array immediately (no debounce needed) |
| Schema has only one schema_name | FilterPanel hides the schemaNames section |
| No schema loaded | AIPanel shows "Load a schema first"; FilterPanel shows hint; SearchPanel shows prompt |
| focusNodeId set before React Flow mounts | `fitView` is called in `useEffect`; if canvas isn't mounted yet, the effect simply doesn't fire |
| Filter hides all nodes | Canvas shows empty background — no error |

## Not Yet Implemented

- react-markdown / full GFM rendering in AI messages (using inline `MarkdownText` instead)
- AI streaming responses (single-shot replies only)
- Search highlight for fuzzy matches where characters aren't contiguous (only contiguous substring is bolded)
- SearchPanel keyboard navigation (↑/↓ to select results, Enter to confirm)
- "Extend to full path" in SQLModal opens the AI panel for the full conversation
- FilterPanel changes don't persist across page reloads (localStorage persistence deferred)

## Usage Example

### Triggering a search and panning the canvas

```typescript
// SearchPanel calls:
setSelectedTable(result.tableId);          // highlight node ring
highlightRelationshipsForTable(result.tableId); // dim unrelated edges
setFocusNode(result.tableId);              // writes to uiStore

// DiagramCanvas effect picks up focusNodeId:
useEffect(() => {
  if (!focusNodeId) return;
  fitView({ nodes: [{ id: focusNodeId }], duration: 400, padding: 0.3 });
  setFocusNode(null);
}, [focusNodeId]);
```

### Opening the SQL modal from an edge

```tsx
// RelationshipEdge tooltip:
<button onClick={() => openSQLModal(rel)}>Generate SQL →</button>

// SQLModal on mount:
generateJoinSQL(sessionId, rel.source_table, rel.target_table, schemaGraph)
  .then(setSql)
  .catch(() => setSql(buildFallbackSQL(...)));
```
