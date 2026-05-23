import { useEffect, useMemo, useState } from "react";
import { useSchemaStore } from "@/store/schemaStore";

export type SearchResult = {
  type: "table" | "column";
  tableName: string;
  tableId: string;
  columnName?: string;
  matchReason: "name" | "type" | "pk" | "fk";
};

// Simple character-overlap fuzzy match: every character in query must appear
// in the target string in order (Sublime Text–style subsequence match).
function fuzzyMatch(query: string, target: string): boolean {
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  let qi = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi++;
  }
  return qi === q.length;
}

export function useSearch(searchQuery: string): {
  results: SearchResult[];
  tableCount: number;
  columnCount: number;
  debounced: string;
} {
  const schemaGraph = useSchemaStore((s) => s.schemaGraph);
  const [debounced, setDebounced] = useState(searchQuery);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(searchQuery), 150);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const results = useMemo<SearchResult[]>(() => {
    if (!schemaGraph || debounced.trim().length < 1) return [];
    const q = debounced.trim();

    const matches: SearchResult[] = [];

    for (const table of schemaGraph.tables) {
      if (fuzzyMatch(q, table.name)) {
        matches.push({
          type: "table",
          tableName: table.name,
          tableId: table.id,
          matchReason: "name",
        });
      }

      for (const col of table.columns) {
        const nameMatch = fuzzyMatch(q, col.name);
        const typeMatch = col.data_type.toLowerCase().includes(q.toLowerCase());

        if (nameMatch || typeMatch) {
          matches.push({
            type: "column",
            tableName: table.name,
            tableId: table.id,
            columnName: col.name,
            matchReason: nameMatch
              ? col.is_primary_key
                ? "pk"
                : col.is_foreign_key
                ? "fk"
                : "name"
              : "type",
          });
        }
      }
    }

    return matches;
  }, [schemaGraph, debounced]);

  const tableCount = useMemo(
    () => results.filter((r) => r.type === "table").length,
    [results],
  );
  const columnCount = useMemo(
    () => results.filter((r) => r.type === "column").length,
    [results],
  );

  return { results, tableCount, columnCount, debounced };
}
