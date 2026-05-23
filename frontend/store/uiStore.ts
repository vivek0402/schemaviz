import { create } from "zustand";
import type { Relationship } from "@/lib/types";

export type ActivePanel = "input" | "ai" | "search" | "filter" | null;

export interface FilterState {
  showFact: boolean;
  showDimension: boolean;
  showBridge: boolean;
  showStaging: boolean;
  showUnknown: boolean;
  showOrphans: boolean;
  schemaNames: string[];      // empty = all schemas visible
  showInferredOnly: boolean;  // only show inferred edges
  hideLoConfidence: boolean;  // apply minConfidence threshold to edges
  minConfidence: number;      // 0.0–1.0
}

export interface LineageLevel {
  tableId: string;
  level: number;
}

const DEFAULT_FILTERS: FilterState = {
  showFact: true,
  showDimension: true,
  showBridge: true,
  showStaging: true,
  showUnknown: true,
  showOrphans: true,
  schemaNames: [],
  showInferredOnly: false,
  hideLoConfidence: false,
  minConfidence: 0.5,
};

interface UIState {
  darkMode: boolean;
  activePanel: ActivePanel;
  isSidebarOpen: boolean;
  zoom: number;
  filters: FilterState;
  focusNodeId: string | null;
  sqlModalRelationship: Relationship | null;

  // Lineage tracing
  lineageActive: boolean;
  lineageTableIds: string[];
  lineageEdgeIds: string[];
  lineageLevels: LineageLevel[];

  toggleDarkMode: () => void;
  setActivePanel: (panel: ActivePanel) => void;
  setZoom: (zoom: number) => void;
  initializeTheme: () => void;
  patchFilters: (patch: Partial<FilterState>) => void;
  resetFilters: () => void;
  setFocusNode: (id: string | null) => void;
  openSQLModal: (rel: Relationship) => void;
  closeSQLModal: () => void;
  setLineage: (tableIds: string[], edgeIds: string[], levels: LineageLevel[]) => void;
  clearLineage: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  darkMode: false, // SSR-safe default; initializeTheme() reads localStorage on mount
  activePanel: "input",
  isSidebarOpen: true,
  zoom: 1,
  filters: { ...DEFAULT_FILTERS },
  focusNodeId: null,
  sqlModalRelationship: null,
  lineageActive: false,
  lineageTableIds: [],
  lineageEdgeIds: [],
  lineageLevels: [],

  toggleDarkMode: () =>
    set((state) => {
      const next = !state.darkMode;
      if (typeof window !== "undefined") {
        localStorage.setItem("theme", next ? "dark" : "light");
      }
      return { darkMode: next };
    }),

  setActivePanel: (activePanel) => set({ activePanel }),

  setZoom: (zoom) => set({ zoom }),

  initializeTheme: () => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem("theme");
    set({ darkMode: saved === "dark" });
  },

  patchFilters: (patch) =>
    set((state) => ({ filters: { ...state.filters, ...patch } })),

  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS } }),

  setFocusNode: (focusNodeId) => set({ focusNodeId }),

  openSQLModal: (rel) => set({ sqlModalRelationship: rel }),

  closeSQLModal: () => set({ sqlModalRelationship: null }),

  setLineage: (lineageTableIds, lineageEdgeIds, lineageLevels) =>
    set({ lineageActive: true, lineageTableIds, lineageEdgeIds, lineageLevels }),

  clearLineage: () =>
    set({ lineageActive: false, lineageTableIds: [], lineageEdgeIds: [], lineageLevels: [] }),
}));
