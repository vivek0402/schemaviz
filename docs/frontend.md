# Frontend

## Overview

The frontend is a Next.js 14 App Router application. This document covers the base layer built in Phase 5:

- **Three Zustand stores** managing schema state, UI state, and AI chat state
- **Typed API client** (`lib/api.ts`) wrapping all backend endpoints
- **InputPanel** — the primary user entry point with three input modes
- **Root layout** with SSR-safe dark mode and a toolbar-driven panel system

## Key Design Decisions

### Single `activePanel` replaces per-panel booleans
The Phase 1 scaffold used four separate booleans (`inputPanelOpen`, `aiPanelOpen`, etc.). This was replaced with a single `activePanel: "input" | "ai" | "search" | "filter" | null` discriminated union. Only one panel is visible at a time; clicking the active toolbar icon closes it (toggle). This maps better to the one-sidebar layout and avoids impossible states.

### SSR-safe dark mode via ThemeProvider
`uiStore.darkMode` starts as `false` (safe for server render). A `ThemeProvider` client component calls `initializeTheme()` on mount, which reads `localStorage.theme` and syncs to the store. The same component watches `darkMode` and applies/removes the `dark` class on `<html>`. This prevents hydration mismatches and works correctly in Next.js 14 App Router.

### aiStore sessionId generated at store creation
The session ID is created once when the Zustand store is initialized via `crypto.randomUUID()`. Clearing history (`clearHistory`) generates a new session ID. This avoids requiring the backend to manage sessions at the schema-graph level — the frontend owns the conversation context.

### Axios interceptor for user-friendly errors
All API error responses are transformed in a single interceptor rather than scattered across call sites. HTTP 422 → validation message, 503 → "connection failed", 501 → "not yet implemented". Callers just `catch (err)` and render `err.message` directly.

### `findOrphans` is a local computation
The spec places `findOrphans` in `lib/api.ts` (implying it calls the backend), but the logic is purely a set difference between table names and referenced tables. It's implemented locally and returns `Promise<string[]>` for API consistency.

### InputPanel owns its own loading/error state
The InputPanel maintains local `isLoading` and `error` state rather than using `schemaStore.error`. This avoids flash-of-error when switching tabs or clearing the schema. The store's error field is reserved for persistent/background errors surfaced elsewhere (e.g., canvas overlay).

### Server positions preferred, grid fallback in useLayout
`useLayout` reads `graph.metadata.layout` (server-computed positions) and only falls back to a 4-column grid if the backend doesn't include layout data. This honours lessons.md rule #2 while remaining resilient.

## Inputs and Outputs

### schemaStore

```typescript
// State
schemaGraph: SchemaGraph | null
isLoading: boolean
error: string | null
selectedTableId: string | null       // table UUID
highlightedRelationships: string[]   // relationship UUIDs

// Actions
setSchemaGraph(graph: SchemaGraph)
setLoading(loading: boolean)
setError(error: string | null)
setSelectedTable(tableId: string | null)
highlightRelationshipsForTable(tableId: string)   // sets both selectedTableId + highlighted IDs
clearSchema()
```

### uiStore

```typescript
// State
darkMode: boolean
activePanel: "input" | "ai" | "search" | "filter" | null
isSidebarOpen: boolean
zoom: number   // React Flow zoom level

// Actions
toggleDarkMode()
setActivePanel(panel)
setZoom(zoom)
initializeTheme()   // reads localStorage, called by ThemeProvider on mount
```

### aiStore

```typescript
// State
sessionId: string   // UUID, stable across messages, reset on clearHistory
messages: Array<{ role: "user"|"assistant", content: string, timestamp: Date }>
isTyping: boolean

// Actions
addMessage(role: "user"|"assistant", content: string)
setTyping(typing: boolean)
clearHistory()   // empties messages + generates new sessionId
```

### lib/api.ts

```typescript
parseFromDDL(ddl: string, useNamingInference?: boolean): Promise<SchemaGraph>
parseFromCSV(file: File): Promise<SchemaGraph>
connectToDatabase(params: DBConnectionParams): Promise<SchemaGraph>
chatWithAI(sessionId, message, schema): Promise<string>
explainTable(sessionId, tableName, schema): Promise<string>
generateJoinSQL(sessionId, table1, table2, schema): Promise<string>
findOrphans(schema): Promise<string[]>   // local, no HTTP request
```

## Edge Cases

| Case | Handled by |
|------|------------|
| Server rendering with `window` undefined | `uiStore.darkMode` starts `false`; `initializeTheme` guards `typeof window` |
| Dark mode not in localStorage | Defaults to `false` (light) |
| CSV with BOM (Excel export) | Backend `CSVParser.parse_bytes` strips it; frontend sends raw bytes via FormData |
| Non-.csv file dropped on CSV zone | `handleCSVFile` checks extension and sets error |
| Empty DDL textarea submitted | Validation before API call |
| DB submit with missing required fields | Button disabled; validation before API call |
| Test connection passes but visualization fails | `testStatus` is independent of `isLoading`; errors shown separately |
| AI endpoints return 501 (not yet implemented) | Interceptor → "This feature is not yet implemented." |
| Axios network timeout (30s) | `Promise.reject(new Error(message))` from interceptor |

## Not Yet Implemented

- AI panel (Phase 7) — AIPanel.tsx is a placeholder
- Search panel (Phase 7) — SearchPanel.tsx is a placeholder
- Filter panel (Phase 7) — FilterPanel.tsx is a placeholder
- React Flow canvas (Phase 6) — DiagramCanvas.tsx is a placeholder
- `use_naming_inference` toggle in InputPanel (currently hardcoded `false`)
- File drag-and-drop for SQL files in DDL tab (click-to-upload only)
- Validation feedback per-field in DB tab (currently only submit-time validation)
- CSV format download/example button

## Usage Example

### Triggering schema load from InputPanel

The InputPanel submits directly and updates the store:

```typescript
// What happens when user clicks "Visualize Schema" in the DDL tab:
const result = await parseFromDDL(ddl);   // POST /api/schema/ddl
setSchemaGraph(result);                    // updates schemaStore
setActivePanel(null);                      // collapses sidebar
```

### Using the schema store in a component

```typescript
import { useSchemaStore } from "@/store/schemaStore";

function MyComponent() {
  const { schemaGraph, isLoading, error } = useSchemaStore();
  const setSelectedTable = useSchemaStore(s => s.setSelectedTable);
  const highlight = useSchemaStore(s => s.highlightRelationshipsForTable);

  if (isLoading) return <Spinner />;
  if (error) return <ErrorBanner message={error} />;
  if (!schemaGraph) return <EmptyState />;

  return (
    <ul>
      {schemaGraph.tables.map(t => (
        <li key={t.id} onClick={() => highlight(t.id)}>{t.name}</li>
      ))}
    </ul>
  );
}
```
