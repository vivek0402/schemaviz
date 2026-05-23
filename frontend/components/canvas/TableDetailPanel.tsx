"use client";

import { useState, useCallback } from "react";
import {
  X,
  Zap,
  GitBranch,
  ChevronDown,
  ChevronRight,
  Key,
  Link,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { useSchemaStore } from "@/store/schemaStore";
import { useUIStore } from "@/store/uiStore";
import { useAIStore } from "@/store/aiStore";
import { computeLineage } from "@/lib/lineage";
import { explainTable } from "@/lib/api";
import type { Relationship } from "@/lib/types";

const TYPE_BADGE: Record<string, string> = {
  fact: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
  dimension:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  bridge:
    "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  staging:
    "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  unknown: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

export default function TableDetailPanel() {
  const { schemaGraph, selectedTableId, setSelectedTable, highlightRelationshipsForTable } =
    useSchemaStore();
  const { lineageActive, setLineage, clearLineage } = useUIStore();
  const { sessionId } = useAIStore();

  const [activeTab, setActiveTab] = useState<"outgoing" | "incoming">("outgoing");
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiExpanded, setAiExpanded] = useState(false);

  const table = schemaGraph?.tables.find((t) => t.id === selectedTableId) ?? null;
  const isVisible = table !== null;

  const relationships = schemaGraph?.relationships ?? [];
  const tableName = table?.name ?? "";
  const outgoing = relationships.filter((r) => r.source_table === tableName);
  const incoming = relationships.filter((r) => r.target_table === tableName);

  const handleExplainAI = useCallback(async () => {
    if (!table || !schemaGraph) return;
    setAiLoading(true);
    setAiExpanded(true);
    try {
      const result = await explainTable(sessionId, table.name, schemaGraph);
      setAiExplanation(result);
    } catch {
      setAiExplanation("AI explanation unavailable until Phase 4 (Groq integration).");
    } finally {
      setAiLoading(false);
    }
  }, [table, schemaGraph, sessionId]);

  const handleTraceLineage = useCallback(() => {
    if (!schemaGraph || !selectedTableId) return;
    const result = computeLineage(schemaGraph, selectedTableId);
    setLineage(result.tableIds, result.edgeIds, result.levels);
  }, [schemaGraph, selectedTableId, setLineage]);

  const handleClose = useCallback(() => {
    setSelectedTable(null);
    clearLineage();
    setAiExplanation(null);
    setAiExpanded(false);
  }, [setSelectedTable, clearLineage]);

  const handleRelClick = useCallback(
    (rel: Relationship) => {
      const otherName =
        rel.source_table === tableName ? rel.target_table : rel.source_table;
      const other = schemaGraph?.tables.find((t) => t.name === otherName);
      if (other) highlightRelationshipsForTable(other.id);
    },
    [tableName, schemaGraph, highlightRelationshipsForTable],
  );

  return (
    <div
      className={[
        "absolute right-0 top-0 h-full w-80 z-20",
        "bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-800",
        "shadow-xl flex flex-col",
        "transition-transform duration-300 ease-in-out",
        isVisible ? "translate-x-0" : "translate-x-full",
      ].join(" ")}
    >
      {table && (
        <>
          {/* Header */}
          <div className="flex-shrink-0 p-4 border-b border-gray-100 dark:border-gray-800">
            <div className="flex items-start justify-between mb-2">
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold text-sm text-gray-900 dark:text-gray-100 truncate">
                  {table.name}
                </h2>
                {table.schema_name && table.schema_name !== "public" && (
                  <p className="text-xs text-gray-400 mt-0.5">{table.schema_name}</p>
                )}
              </div>
              <button
                onClick={handleClose}
                className="ml-2 flex-shrink-0 p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                aria-label="Close detail panel"
              >
                <X size={14} />
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium capitalize ${TYPE_BADGE[table.table_type] ?? TYPE_BADGE.unknown}`}
              >
                {table.table_type}
              </span>
              {table.row_count != null && (
                <span className="text-xs text-gray-400">
                  {table.row_count.toLocaleString()} rows
                </span>
              )}
              <span className="text-xs text-gray-400">
                {table.columns.length} columns
              </span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex-shrink-0 px-4 py-3 flex gap-2 border-b border-gray-100 dark:border-gray-800">
            <button
              onClick={handleExplainAI}
              disabled={aiLoading}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:text-indigo-300 dark:hover:bg-indigo-900/50 transition-colors disabled:opacity-60"
            >
              <Zap size={12} />
              {aiLoading ? "Loading…" : "Explain with AI"}
            </button>
            {lineageActive ? (
              <button
                onClick={clearLineage}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-300 dark:hover:bg-amber-900/50 transition-colors"
              >
                <GitBranch size={12} />
                Clear Lineage
              </button>
            ) : (
              <button
                onClick={handleTraceLineage}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300 dark:hover:bg-emerald-900/50 transition-colors"
              >
                <GitBranch size={12} />
                Trace Lineage
              </button>
            )}
          </div>

          {/* AI explanation collapsible */}
          {aiExpanded && (
            <div className="flex-shrink-0 border-b border-gray-100 dark:border-gray-800">
              <button
                onClick={() => setAiExpanded((v) => !v)}
                className="w-full flex items-center gap-2 px-4 py-2 text-xs font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
              >
                <ChevronDown size={12} />
                AI Explanation
              </button>
              <div className="px-4 pb-3 text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                {aiLoading ? (
                  <div className="flex gap-1 py-1">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce"
                        style={{ animationDelay: `${i * 150}ms` }}
                      />
                    ))}
                  </div>
                ) : (
                  <p>{aiExplanation}</p>
                )}
              </div>
            </div>
          )}

          {/* Scrollable content */}
          <div className="flex-1 overflow-y-auto">
            {/* Columns list */}
            <div className="px-4 pt-3 pb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">
                Columns
              </h3>
              <div className="space-y-0.5">
                {table.columns.map((col) => (
                  <div key={col.name} className="flex items-center gap-2 py-1 text-xs">
                    {col.is_primary_key ? (
                      <Key size={10} className="flex-shrink-0 text-yellow-500" />
                    ) : col.is_foreign_key ? (
                      <Link size={10} className="flex-shrink-0 text-blue-400" />
                    ) : (
                      <span className="w-2.5 flex-shrink-0" />
                    )}

                    <span
                      className={[
                        "flex-1 truncate",
                        col.is_primary_key
                          ? "font-medium text-gray-800 dark:text-gray-200"
                          : "text-gray-600 dark:text-gray-400",
                      ].join(" ")}
                    >
                      {col.name}
                    </span>

                    {col.is_foreign_key && col.references_table && (
                      <button
                        onClick={() => {
                          const ref = schemaGraph?.tables.find(
                            (t) => t.name === col.references_table,
                          );
                          if (ref) highlightRelationshipsForTable(ref.id);
                        }}
                        className="text-blue-400 hover:text-blue-500 text-[10px] truncate max-w-[80px]"
                        title={`→ ${col.references_table}.${col.references_column}`}
                      >
                        → {col.references_table}
                      </button>
                    )}

                    <span className="font-mono text-gray-400 dark:text-gray-500 flex-shrink-0">
                      {col.data_type}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Relationship tabs */}
            <div className="px-4 pb-4 mt-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">
                Relationships
              </h3>
              <div className="flex gap-1 mb-2">
                {(
                  [
                    { key: "outgoing", icon: ArrowRight, count: outgoing.length },
                    { key: "incoming", icon: ArrowLeft, count: incoming.length },
                  ] as const
                ).map(({ key, icon: Icon, count }) => (
                  <button
                    key={key}
                    onClick={() => setActiveTab(key)}
                    className={[
                      "flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-colors capitalize",
                      activeTab === key
                        ? "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200"
                        : "text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800/50",
                    ].join(" ")}
                  >
                    <Icon size={10} />
                    {key} ({count})
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                {(activeTab === "outgoing" ? outgoing : incoming).map((rel) => {
                  const otherName =
                    activeTab === "outgoing" ? rel.target_table : rel.source_table;
                  return (
                    <button
                      key={rel.id}
                      onClick={() => handleRelClick(rel)}
                      className="w-full text-left px-2.5 py-2 rounded-md bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                          {otherName}
                        </span>
                        <span className="text-[10px] text-gray-400 flex-shrink-0 ml-1">
                          {rel.relationship_type.replace(/_/g, ":")}
                        </span>
                      </div>
                      <div className="text-[10px] text-gray-400 mt-0.5 truncate">
                        {rel.source_column} → {rel.target_column}
                      </div>
                    </button>
                  );
                })}
                {(activeTab === "outgoing" ? outgoing : incoming).length === 0 && (
                  <p className="text-xs text-gray-400 py-2">
                    No {activeTab} relationships
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
