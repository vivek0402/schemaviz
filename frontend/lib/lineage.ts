import type { SchemaGraph } from "./types";

export interface LineageResult {
  tableIds: string[];
  edgeIds: string[];
  levels: Array<{ tableId: string; level: number }>;
}

export function computeLineage(graph: SchemaGraph, startTableId: string): LineageResult {
  const tableByName = new Map(graph.tables.map((t) => [t.name, t]));
  const startTable = graph.tables.find((t) => t.id === startTableId);
  if (!startTable) return { tableIds: [], edgeIds: [], levels: [] };

  // Build bidirectional adjacency list: tableId → [{relId, neighborId}]
  const adj = new Map<string, Array<{ relId: string; neighborId: string }>>();

  for (const rel of graph.relationships) {
    const src = tableByName.get(rel.source_table);
    const tgt = tableByName.get(rel.target_table);
    if (!src || !tgt) continue;

    if (!adj.has(src.id)) adj.set(src.id, []);
    if (!adj.has(tgt.id)) adj.set(tgt.id, []);

    adj.get(src.id)!.push({ relId: rel.id, neighborId: tgt.id });
    adj.get(tgt.id)!.push({ relId: rel.id, neighborId: src.id });
  }

  // BFS from startTableId
  const visitedTableIds = new Set<string>([startTableId]);
  const visitedEdgeIds = new Set<string>();
  const levels: Array<{ tableId: string; level: number }> = [
    { tableId: startTableId, level: 0 },
  ];
  const queue: Array<{ tableId: string; level: number }> = [
    { tableId: startTableId, level: 0 },
  ];

  while (queue.length > 0) {
    const { tableId, level } = queue.shift()!;
    for (const { relId, neighborId } of adj.get(tableId) ?? []) {
      visitedEdgeIds.add(relId);
      if (!visitedTableIds.has(neighborId)) {
        visitedTableIds.add(neighborId);
        const nextLevel = level + 1;
        levels.push({ tableId: neighborId, level: nextLevel });
        queue.push({ tableId: neighborId, level: nextLevel });
      }
    }
  }

  return {
    tableIds: Array.from(visitedTableIds),
    edgeIds: Array.from(visitedEdgeIds),
    levels,
  };
}
