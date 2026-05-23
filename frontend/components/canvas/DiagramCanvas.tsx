"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import ReactFlow, {
  Background,
  Controls,
  ReactFlowProvider,
  useReactFlow,
  type NodeMouseHandler,
  type Viewport,
} from "reactflow";
import "reactflow/dist/style.css";

import { useSchemaStore } from "@/store/schemaStore";
import { useUIStore } from "@/store/uiStore";
import { useLayout } from "@/hooks/useLayout";
import TableNode from "./TableNode";
import RelationshipEdge from "./RelationshipEdge";
import CanvasMiniMap from "./MiniMap";
import type { Relationship } from "@/lib/types";
import { Download, ImageIcon } from "lucide-react";

// Defined outside component to prevent re-render cascades in React Flow
const nodeTypes = { tableNode: TableNode };
const edgeTypes = { relationshipEdge: RelationshipEdge };

function CanvasInner() {
  const { schemaGraph, setSelectedTable, highlightRelationshipsForTable } =
    useSchemaStore();
  const {
    darkMode,
    setZoom,
    filters,
    focusNodeId,
    setFocusNode,
    lineageActive,
    lineageTableIds,
    lineageEdgeIds,
    clearLineage,
  } = useUIStore();
  const rawNodes = useLayout();
  const containerRef = useRef<HTMLDivElement>(null);
  const { fitView } = useReactFlow();

  // ── Pan to focused node ────────────────────────────────────────────────────
  useEffect(() => {
    if (!focusNodeId) return;
    fitView({ nodes: [{ id: focusNodeId }], duration: 400, padding: 0.3 });
    setFocusNode(null);
  }, [focusNodeId, fitView, setFocusNode]);

  // ── Build table lookups ────────────────────────────────────────────────────
  const tableIdByName = useMemo<Record<string, string>>(() => {
    if (!schemaGraph) return {};
    return Object.fromEntries(schemaGraph.tables.map((t) => [t.name, t.id]));
  }, [schemaGraph]);

  // ── Compute orphan table IDs ───────────────────────────────────────────────
  const orphanTableIds = useMemo<Set<string>>(() => {
    if (!schemaGraph) return new Set();
    const referenced = new Set<string>();
    for (const r of schemaGraph.relationships) {
      referenced.add(r.source_table);
      referenced.add(r.target_table);
    }
    return new Set(
      schemaGraph.tables
        .filter((t) => !referenced.has(t.name))
        .map((t) => t.id),
    );
  }, [schemaGraph]);

  // ── Lineage sets for quick lookup ─────────────────────────────────────────
  const lineageTableSet = useMemo(
    () => new Set(lineageTableIds),
    [lineageTableIds],
  );
  const lineageEdgeSet = useMemo(
    () => new Set(lineageEdgeIds),
    [lineageEdgeIds],
  );

  // ── Apply filter visibility and lineage opacity to nodes ──────────────────
  const nodes = useMemo(() => {
    return rawNodes.map((node) => {
      const table = schemaGraph?.tables.find((t) => t.id === node.id);
      if (!table) return node;

      const typeHidden =
        (table.table_type === "fact" && !filters.showFact) ||
        (table.table_type === "dimension" && !filters.showDimension) ||
        (table.table_type === "bridge" && !filters.showBridge) ||
        (table.table_type === "staging" && !filters.showStaging) ||
        (table.table_type === "unknown" && !filters.showUnknown);

      const orphanHidden =
        !filters.showOrphans && orphanTableIds.has(table.id);

      const schemaHidden =
        filters.schemaNames.length > 0 &&
        !filters.schemaNames.includes(table.schema_name);

      const hidden = typeHidden || orphanHidden || schemaHidden;
      const dimmed = lineageActive && !lineageTableSet.has(node.id);

      return {
        ...node,
        hidden,
        style: dimmed ? { opacity: 0.15 } : undefined,
      };
    });
  }, [rawNodes, schemaGraph, filters, orphanTableIds, lineageActive, lineageTableSet]);

  // ── Build & filter edges ───────────────────────────────────────────────────
  const edges = useMemo(() => {
    if (!schemaGraph) return [];

    const visibleNodeIds = new Set(
      nodes.filter((n) => !n.hidden).map((n) => n.id),
    );

    return schemaGraph.relationships
      .map((rel: Relationship) => {
        const dimmed = lineageActive && !lineageEdgeSet.has(rel.id);
        return {
          id: rel.id,
          source: tableIdByName[rel.source_table] ?? "",
          target: tableIdByName[rel.target_table] ?? "",
          sourceHandle: rel.source_column,
          targetHandle: rel.target_column,
          type: "relationshipEdge",
          data: rel,
          style: dimmed ? { opacity: 0.15 } : undefined,
        };
      })
      .filter((e) => {
        if (!e.source || !e.target) return false;
        if (!visibleNodeIds.has(e.source) || !visibleNodeIds.has(e.target))
          return false;

        const rel = e.data as Relationship;
        if (filters.showInferredOnly && !rel.inferred) return false;
        if (
          filters.hideLoConfidence &&
          rel.inferred &&
          rel.confidence < filters.minConfidence
        )
          return false;

        return true;
      });
  }, [schemaGraph, tableIdByName, nodes, filters, lineageActive, lineageEdgeSet]);

  // ── Canvas interactions ────────────────────────────────────────────────────
  const onNodeClick: NodeMouseHandler = useCallback(
    (_e, node) => {
      highlightRelationshipsForTable(node.id);
    },
    [highlightRelationshipsForTable],
  );

  const onPaneClick = useCallback(() => {
    setSelectedTable(null);
    clearLineage();
  }, [setSelectedTable, clearLineage]);

  const onMoveEnd = useCallback(
    (_e: MouseEvent | TouchEvent | null, viewport: Viewport) => {
      setZoom(viewport.zoom);
    },
    [setZoom],
  );

  // ── Export ─────────────────────────────────────────────────────────────────
  const exportAsPNG = useCallback(async () => {
    if (!containerRef.current) return;
    const { toPng } = await import("html-to-image");
    const dataUrl = await toPng(containerRef.current, {
      backgroundColor: darkMode ? "#030712" : "#ffffff",
      filter: (node) =>
        !(
          node instanceof Element &&
          node.classList.contains("react-flow__minimap")
        ),
    });
    const a = document.createElement("a");
    a.download = `${schemaGraph?.name ?? "schema"}.png`;
    a.href = dataUrl;
    a.click();
  }, [darkMode, schemaGraph?.name]);

  const exportAsSVG = useCallback(async () => {
    if (!containerRef.current) return;
    const { toSvg } = await import("html-to-image");
    const dataUrl = await toSvg(containerRef.current, {
      filter: (node) =>
        !(
          node instanceof Element &&
          node.classList.contains("react-flow__minimap")
        ),
    });
    const a = document.createElement("a");
    a.download = `${schemaGraph?.name ?? "schema"}.svg`;
    a.href = dataUrl;
    a.click();
  }, [schemaGraph?.name]);

  // ── Empty state ────────────────────────────────────────────────────────────
  if (!schemaGraph) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center space-y-1">
          <p className="text-gray-400 text-sm">No schema loaded</p>
          <p className="text-gray-300 dark:text-gray-600 text-xs">
            Use the Input panel to parse a schema
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="w-full h-full relative">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onMoveEnd={onMoveEnd}
        fitView
        minZoom={0.1}
        maxZoom={2}
        proOptions={{ hideAttribution: false }}
      >
        <Background gap={20} color={darkMode ? "#1f2937" : "#e5e7eb"} />
        <Controls />
        <CanvasMiniMap />
      </ReactFlow>

      {/* Floating export toolbar */}
      <div className="absolute top-3 right-3 flex gap-2 z-10">
        <button
          onClick={exportAsPNG}
          title="Export as PNG"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition-colors"
        >
          <ImageIcon size={12} />
          PNG
        </button>
        <button
          onClick={exportAsSVG}
          title="Export as SVG"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition-colors"
        >
          <Download size={12} />
          SVG
        </button>
      </div>
    </div>
  );
}

export default function DiagramCanvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
