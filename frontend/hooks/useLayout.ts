import { useMemo } from "react";
import type { Node } from "reactflow";
import { useSchemaStore } from "@/store/schemaStore";

// Node positions come from the backend layout engine (SchemaGraph.metadata.layout).
// This hook maps those server-side positions onto React Flow Node objects.
// Positions must NOT be recalculated inline here — see lessons.md rule #2.

type LayoutMap = Record<string, { x: number; y: number }>;

export function useLayout(): Node[] {
  const graph = useSchemaStore((s) => s.schemaGraph);

  return useMemo(() => {
    if (!graph) return [];

    const layout = (graph.metadata?.layout ?? {}) as LayoutMap;

    return graph.tables.map((table, index) => {
      const serverPos = layout[table.name];
      return {
        id: table.id,
        type: "tableNode",
        // Use server position if available; fall back to a grid for safety
        position: serverPos ?? {
          x: (index % 4) * 300,
          y: Math.floor(index / 4) * 350,
        },
        data: table,
      };
    });
  }, [graph]);
}
