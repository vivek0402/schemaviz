"use client";

import { Database, Bot, Search, SlidersHorizontal } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useSchemaStore } from "@/store/schemaStore";
import { useUIStore } from "@/store/uiStore";
import type { ActivePanel } from "@/store/uiStore";

import DiagramCanvas from "@/components/canvas/DiagramCanvas";
import SQLModal from "@/components/canvas/SQLModal";
import TableDetailPanel from "@/components/canvas/TableDetailPanel";
import InputPanel from "@/components/panels/InputPanel";
import AIPanel from "@/components/panels/AIPanel";
import SearchPanel from "@/components/panels/SearchPanel";
import FilterPanel from "@/components/panels/FilterPanel";
import ThemeToggle from "@/components/ui/ThemeToggle";

// ── Toolbar button ────────────────────────────────────────────────────────────

function ToolbarButton({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={[
        "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
        active
          ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
          : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800",
      ].join(" ")}
    >
      <Icon size={15} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

// ── Panel renderer ────────────────────────────────────────────────────────────

function ActivePanelContent({ panel }: { panel: ActivePanel }) {
  if (panel === "input") return <InputPanel />;
  if (panel === "ai") return <AIPanel />;
  if (panel === "search") return <SearchPanel />;
  if (panel === "filter") return <FilterPanel />;
  return null;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function HomePage() {
  const { schemaGraph } = useSchemaStore();
  const { activePanel, setActivePanel } = useUIStore();

  // If no schema is loaded, default to showing the input panel
  const displayPanel: ActivePanel = activePanel ?? (schemaGraph ? null : "input");

  const toggle = (panel: NonNullable<ActivePanel>) =>
    setActivePanel(activePanel === panel ? null : panel);

  return (
    <div className="h-screen flex flex-col bg-white dark:bg-gray-950 overflow-hidden">

      {/* ── Top toolbar ───────────────────────────────────────────────────── */}
      <header className="h-12 flex items-center gap-1 px-3 border-b border-gray-200 dark:border-gray-800 flex-shrink-0">
        <ToolbarButton
          icon={Database}
          label="Input"
          active={displayPanel === "input"}
          onClick={() => toggle("input")}
        />
        <ToolbarButton
          icon={Bot}
          label="AI"
          active={displayPanel === "ai"}
          onClick={() => toggle("ai")}
        />
        <ToolbarButton
          icon={Search}
          label="Search"
          active={displayPanel === "search"}
          onClick={() => toggle("search")}
        />
        <ToolbarButton
          icon={SlidersHorizontal}
          label="Filter"
          active={displayPanel === "filter"}
          onClick={() => toggle("filter")}
        />

        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>

      {/* ── Body ──────────────────────────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden">

        {/* Left sidebar — only when a panel is active */}
        {displayPanel && (
          <aside className="w-80 flex-shrink-0 border-r border-gray-200 dark:border-gray-800 overflow-y-auto bg-white dark:bg-gray-950">
            <ActivePanelContent panel={displayPanel} />
          </aside>
        )}

        {/* Main canvas area */}
        <main className="flex-1 relative overflow-hidden">
          <DiagramCanvas />
          {/* Table detail panel — slide-in from right, absolute within canvas */}
          <TableDetailPanel />
        </main>
      </div>

      {/* SQL JOIN modal — rendered at root level to escape canvas stacking context */}
      <SQLModal />
    </div>
  );
}
