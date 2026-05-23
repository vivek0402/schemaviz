import { create } from "zustand";
import type { Relationship, SchemaGraph } from "@/lib/types";

interface SchemaState {
  schemaGraph: SchemaGraph | null;
  isLoading: boolean;
  error: string | null;
  selectedTableId: string | null;
  highlightedRelationships: string[];

  setSchemaGraph: (graph: SchemaGraph) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setSelectedTable: (tableId: string | null) => void;
  highlightRelationshipsForTable: (tableId: string) => void;
  clearSchema: () => void;
}

export const useSchemaStore = create<SchemaState>((set, get) => ({
  schemaGraph: null,
  isLoading: false,
  error: null,
  selectedTableId: null,
  highlightedRelationships: [],

  setSchemaGraph: (schemaGraph) =>
    set({ schemaGraph, error: null, selectedTableId: null, highlightedRelationships: [] }),

  setLoading: (isLoading) => set({ isLoading }),

  setError: (error) => set({ error }),

  setSelectedTable: (selectedTableId) => set({ selectedTableId }),

  highlightRelationshipsForTable: (tableId) => {
    const { schemaGraph } = get();
    if (!schemaGraph) return;
    const table = schemaGraph.tables.find((t) => t.id === tableId);
    if (!table) return;
    const highlighted = schemaGraph.relationships
      .filter(
        (r: Relationship) =>
          r.source_table === table.name || r.target_table === table.name
      )
      .map((r: Relationship) => r.id);
    set({ selectedTableId: tableId, highlightedRelationships: highlighted });
  },

  clearSchema: () =>
    set({
      schemaGraph: null,
      error: null,
      selectedTableId: null,
      highlightedRelationships: [],
    }),
}));
