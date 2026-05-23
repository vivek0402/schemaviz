# Canvas

## Overview

The diagram canvas is a React Flow 11 wrapper that renders schema tables as interactive ERD nodes with crow's foot relationship edges. Built in Phase 6.

- **DiagramCanvas** — `ReactFlowProvider` wrapper, edge transform, PNG/SVG export
- **TableNode** — custom ERD card node with per-column handles
- **RelationshipEdge** — bezier edge with crow's foot SVG notation and tooltip
- **MiniMap** — table-type-colored minimap, dark-mode aware

## Key Design Decisions

### `nodeTypes` and `edgeTypes` defined outside the component
React Flow compares `nodeTypes` and `edgeTypes` by reference on every render. Defining them inside a component creates new objects every render, forcing React Flow to remount all nodes and edges. Defining them as module-level constants avoids this.

### Positions always come from the server
`useLayout` reads `graph.metadata.layout` (positions computed by the Python `LayoutEngine`). The canvas never recalculates positions — only falls back to a 4-column grid when the backend omits layout data. This honours lessons.md rule #2.

### Crow's foot rendered geometrically, not via SVG markers
SVG `<marker>` elements require globally unique IDs and have tricky `refX`/`orient` interactions with `markerStart` vs `markerEnd`. Instead, each `RelationshipEdge` renders small `<line>` elements directly using the edge direction vector (`atan2`) and perpendicular vector. This is self-contained per edge and avoids ID collisions.

### Confidence-based edge encoding
| Condition | Color | Dash |
|-----------|-------|------|
| `inferred === false` (explicit FK) | Indigo `#6366f1` | Solid |
| `inferred && confidence ≥ 0.6` | Amber `#f59e0b` | `6 3` |
| `inferred && confidence < 0.6` | Red `#ef4444` | `3 3` |

### html-to-image is lazy-imported
`toPng` and `toSvg` are only imported at export time (`await import("html-to-image")`). This keeps the initial JS bundle smaller since export is an infrequent operation.

### Wider invisible path for edge hover
A 20px-wide transparent `<path>` is rendered first (below the visible edge) to make the edge easier to hover. The visible edge is `pointer-events-none`.

## Component Inputs and Outputs

### DiagramCanvas

Reads from stores — no props.

| Store | Fields used |
|-------|-------------|
| `schemaStore` | `schemaGraph`, `setSelectedTable`, `highlightRelationshipsForTable` |
| `uiStore` | `darkMode`, `setZoom` |

Derived:
- `nodes` — from `useLayout()` (positions from `metadata.layout`, type `"tableNode"`)
- `edges` — `schemaGraph.relationships` mapped to React Flow edges with `type: "relationshipEdge"`, `sourceHandle`/`targetHandle` = column names

### TableNode (`data: Table`)

| Visual state | Trigger |
|---|---|
| Indigo ring | `selectedTableId === node.id` |
| Amber ring | Any highlighted relationship connects to this table |
| Header color | `table_type` — fact/dimension/bridge/staging/unknown |

Each column row renders:
- `Handle type="target" id={col.name}` — left edge
- `Handle type="source" id={col.name}` — right edge
- PK badge (Key icon), FK badge (Link icon), or empty spacer

### RelationshipEdge (`data: Relationship`)

Crow's foot notation geometry:
- **Crow's foot (many end)**: tip at node boundary, 3 tines fan back along the edge body, perpendicular base tick
- **Single tick (one end)**: perpendicular tick 8px from the node boundary along the edge

Notation by `relationship_type`:
| Type | Source end | Target end |
|------|-----------|-----------|
| `ONE_TO_ONE` | Single tick | Single tick |
| `ONE_TO_MANY` | Single tick | Crow's foot |
| `MANY_TO_MANY` | Crow's foot | Crow's foot |

Tooltip (on hover, select, or highlight) shows: type, `source.col → target.col`, confidence % (if inferred).

## Edge Cases

| Case | Handled by |
|------|------------|
| No schema loaded | `CanvasInner` renders an empty-state placeholder |
| Table name in relationship not found in graph | `.filter(e => e.source && e.target)` removes orphan edges |
| Dark mode export | `exportAsPNG` reads `darkMode` from uiStore for background color |
| MiniMap included in export | `filter` callback in html-to-image excludes `.react-flow__minimap` |
| Node positions missing from backend | `useLayout` falls back to 4-column grid |
