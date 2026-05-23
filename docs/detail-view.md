# Detail View, Lineage Tracing, and Tooltips

## Overview

Phase 8 adds three interactive layers on top of the diagram canvas:

- **TableDetailPanel** — slide-in right panel triggered by `selectedTableId`
- **Lineage tracing** — BFS from selected table, dimming unrelated nodes/edges to 15% opacity
- **Tooltip system** — 300ms-delay portal tooltips on column badges and names
- **Dark mode finalization** — CSS custom properties, brighter edge colors, smooth ThemeToggle animation

## Key Design Decisions

### TableDetailPanel is absolute within `<main>`, not a sidebar
The panel lives at `absolute right-0 top-0 h-full w-80` inside the `<main>` element (which is `relative overflow-hidden`). This keeps it co-located with the canvas so it can visually "slide over" the diagram, rather than pushing the layout. The canvas and panel share the same stacking context so z-index conflicts with React Flow are avoided.

### Lineage state lives in uiStore
`lineageActive`, `lineageTableIds`, `lineageEdgeIds`, and `lineageLevels` are stored in `uiStore` (UI concern). `DiagramCanvas` reads them and applies `style: { opacity: 0.15 }` to non-lineage nodes and edges via `useMemo`. This is orthogonal to the `hidden` prop used by FilterState — lineage dims rather than hides.

### BFS is bidirectional (lib/lineage.ts)
`computeLineage` builds an undirected adjacency list from `schemaGraph.relationships` and runs BFS. Every relationship touching the traversal is included in `edgeIds`, regardless of direction. This means the lineage view shows the full connected component reachable from the selected table.

### Lineage is cleared on pane click
`DiagramCanvas.onPaneClick` calls both `setSelectedTable(null)` and `clearLineage()`. Clicking the X in `TableDetailPanel` also calls both. This keeps the two pieces of state in sync: when no table is selected, lineage is always off.

### Tooltip uses createPortal
`Tooltip` renders its popup via `createPortal(element, document.body)` so it escapes any parent `overflow: hidden` containers and React Flow's SVG layer. The 300ms delay is implemented with `useRef<ReturnType<typeof setTimeout>>` and cleared on `mouseLeave`. Position is computed from `getBoundingClientRect()` on the trigger element; the tooltip flips to below-the-trigger when `rect.top < 60px`.

### Dark mode edge colors
`RelationshipEdge` reads `darkMode` from `uiStore` and selects between light-mode (`#6366f1 / #f59e0b / #ef4444`) and dark-mode (`#818cf8 / #fbbf24 / #f87171`) colors for explicit, inferred, and low-confidence edges respectively. This is a pure render-time switch — no re-mount needed.

### CSS custom properties in globals.css
`--color-pk`, `--color-fk`, `--color-fact`, `--color-dimension`, `--color-bridge` are defined in `:root` (light) and `.dark` (dark). These are available via `var(--color-pk)` in any CSS or Tailwind `[var(--color-pk)]` utility.

## Component Reference

### `components/canvas/TableDetailPanel.tsx`

No props. Reads from:
- `schemaStore`: `schemaGraph`, `selectedTableId`, `setSelectedTable`, `highlightRelationshipsForTable`
- `uiStore`: `lineageActive`, `setLineage`, `clearLineage`
- `aiStore`: `sessionId`

Sections:
| Section | Behaviour |
|---------|-----------|
| Header | Table name, schema (if not "public"), type badge, row count, column count, close button |
| Action buttons | "Explain with AI" (calls `explainTable`, falls back to placeholder message on 501); "Trace Lineage" / "Clear Lineage" toggle |
| AI explanation | Collapsible; shown after "Explain with AI" is clicked; displays typing dots while loading |
| Columns list | Key/Link icons, column name, FK link button (→ navigates to referenced table), data type |
| Relationships | Outgoing / Incoming tabs; each row is a button that calls `highlightRelationshipsForTable` |

### `lib/lineage.ts`

```typescript
export function computeLineage(
  graph: SchemaGraph,
  startTableId: string
): LineageResult
```

Returns:
- `tableIds: string[]` — all table IDs reachable from start (including start)
- `edgeIds: string[]` — all relationship IDs traversed
- `levels: Array<{ tableId: string; level: number }>` — BFS depth per table

### `components/ui/Tooltip.tsx`

```typescript
interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  delay?: number;  // default 300ms
}
```

- Renders via `createPortal` to `document.body`
- Positions with `getBoundingClientRect()` on the trigger span
- Flips below trigger when `rect.top < 60px`

## State Shape

### uiStore additions

```typescript
// Lineage
lineageActive: boolean;
lineageTableIds: string[];
lineageEdgeIds: string[];
lineageLevels: Array<{ tableId: string; level: number }>;

setLineage(tableIds: string[], edgeIds: string[], levels: LineageLevel[]): void;
clearLineage(): void;
```

## Behaviour Flows

### Clicking a table node → detail panel opens
1. React Flow `onNodeClick` fires → `highlightRelationshipsForTable(node.id)` → sets `selectedTableId` in schemaStore
2. `TableDetailPanel` reads `selectedTableId`; `isVisible = table !== null` → `translate-x-0` CSS class applied
3. Panel renders header, columns, relationships for the selected table

### Tracing lineage
1. User clicks "Trace Lineage" in `TableDetailPanel`
2. `computeLineage(schemaGraph, selectedTableId)` runs BFS
3. `setLineage(tableIds, edgeIds, levels)` stores result in uiStore
4. `DiagramCanvas` `useMemo` for nodes/edges sees `lineageActive = true`; nodes not in `lineageTableSet` get `style: { opacity: 0.15 }`; edges not in `lineageEdgeSet` likewise
5. Canvas re-renders with dimmed non-lineage elements

### Clearing lineage
- Clicking "Clear Lineage" in the panel: calls `clearLineage()`
- Clicking canvas background: `onPaneClick` calls `setSelectedTable(null)` and `clearLineage()`
- Both paths return `lineageActive` to `false`, removing all opacity overrides

## Edge Cases

| Case | Handled by |
|------|------------|
| Disconnected graph: selected table has no relationships | BFS returns only `[startTableId]`; all other tables/edges dim to 15% |
| AI explain returns 501 | Catch block sets explanation to placeholder string |
| Panel opened before schema loads | `isVisible = false`; panel stays off-screen via `translate-x-full` |
| FK column references unknown table | `highlightRelationshipsForTable` no-ops when table not found |
| Tooltip trigger unmounts while timer pending | `useEffect` cleanup clears the timer |
| Dark mode toggled while lineage active | Edge colors update immediately via re-render; opacity overrides are unaffected |

## Not Yet Implemented

- Lineage level badges (hop distance) on dimmed nodes
- Keyboard navigation in the detail panel (Tab through columns/relationships)
- Panel width resizing
- "Copy column list" button
