"use client";

import { useMemo } from "react";
import { RotateCcw } from "lucide-react";
import { useUIStore, type FilterState } from "@/store/uiStore";
import { useSchemaStore } from "@/store/schemaStore";

// ── Small reusable controls ───────────────────────────────────────────────────

function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer group">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-0 bg-white dark:bg-gray-800"
      />
      <span className="text-sm text-gray-700 dark:text-gray-300 select-none">
        {label}
      </span>
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between cursor-pointer">
      <span className="text-sm text-gray-700 dark:text-gray-300 select-none">
        {label}
      </span>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={[
          "relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1",
          checked
            ? "bg-indigo-600"
            : "bg-gray-200 dark:bg-gray-700",
        ].join(" ")}
      >
        <span
          className={[
            "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-4" : "translate-x-0.5",
          ].join(" ")}
        />
      </button>
    </label>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wider">
      {children}
    </p>
  );
}

// ── FilterPanel ───────────────────────────────────────────────────────────────

export default function FilterPanel() {
  const { filters, patchFilters, resetFilters } = useUIStore();
  const schemaGraph = useSchemaStore((s) => s.schemaGraph);

  // Derive unique schema names from loaded graph
  const availableSchemas = useMemo<string[]>(() => {
    if (!schemaGraph) return [];
    return [...new Set(schemaGraph.tables.map((t) => t.schema_name))].filter(
      Boolean,
    );
  }, [schemaGraph]);

  const patch = <K extends keyof FilterState>(key: K, value: FilterState[K]) =>
    patchFilters({ [key]: value });

  const toggleSchemaName = (name: string, selected: boolean) => {
    const next = selected
      ? [...filters.schemaNames, name]
      : filters.schemaNames.filter((n) => n !== name);
    patch("schemaNames", next);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex-shrink-0">
        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
          Filters
        </h2>
        <button
          onClick={resetFilters}
          title="Reset all filters"
          className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
        >
          <RotateCcw size={12} />
          Reset
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 min-h-0">
        {/* Table types */}
        <div className="space-y-2">
          <SectionLabel>Table types</SectionLabel>
          <Checkbox
            label="Fact tables"
            checked={filters.showFact}
            onChange={(v) => patch("showFact", v)}
          />
          <Checkbox
            label="Dimension tables"
            checked={filters.showDimension}
            onChange={(v) => patch("showDimension", v)}
          />
          <Checkbox
            label="Bridge tables"
            checked={filters.showBridge}
            onChange={(v) => patch("showBridge", v)}
          />
          <Checkbox
            label="Staging tables"
            checked={filters.showStaging}
            onChange={(v) => patch("showStaging", v)}
          />
          <Checkbox
            label="Unknown type"
            checked={filters.showUnknown}
            onChange={(v) => patch("showUnknown", v)}
          />
          <Checkbox
            label="Orphan tables (no relationships)"
            checked={filters.showOrphans}
            onChange={(v) => patch("showOrphans", v)}
          />
        </div>

        {/* Schema names — only shown when multiple schemas exist */}
        {availableSchemas.length > 1 && (
          <div className="space-y-2">
            <SectionLabel>Schema names</SectionLabel>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              Leave all unchecked to show all schemas.
            </p>
            {availableSchemas.map((name) => (
              <Checkbox
                key={name}
                label={name}
                checked={filters.schemaNames.includes(name)}
                onChange={(v) => toggleSchemaName(name, v)}
              />
            ))}
          </div>
        )}

        {/* Relationship visibility */}
        <div className="space-y-3">
          <SectionLabel>Relationships</SectionLabel>
          <Toggle
            label="Show inferred only"
            checked={filters.showInferredOnly}
            onChange={(v) => patch("showInferredOnly", v)}
          />
          <Toggle
            label="Hide low-confidence edges"
            checked={filters.hideLoConfidence}
            onChange={(v) => patch("hideLoConfidence", v)}
          />

          {/* Confidence slider — only relevant when hideLoConfidence is on */}
          <div
            className={[
              "space-y-1.5 transition-opacity",
              filters.hideLoConfidence ? "opacity-100" : "opacity-40",
            ].join(" ")}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-700 dark:text-gray-300">
                Min. confidence
              </span>
              <span className="text-sm font-medium text-indigo-600 dark:text-indigo-400 tabular-nums">
                {Math.round(filters.minConfidence * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={filters.minConfidence}
              disabled={!filters.hideLoConfidence}
              onChange={(e) => patch("minConfidence", parseFloat(e.target.value))}
              className="w-full h-1.5 rounded-full accent-indigo-600 cursor-pointer disabled:cursor-not-allowed"
            />
            <div className="flex justify-between text-[10px] text-gray-400 dark:text-gray-500">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
          </div>
        </div>

        {!schemaGraph && (
          <p className="text-xs text-gray-400 dark:text-gray-600 text-center py-4">
            Load a schema to apply filters.
          </p>
        )}
      </div>
    </div>
  );
}
