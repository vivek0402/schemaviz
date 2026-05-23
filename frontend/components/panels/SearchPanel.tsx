"use client";

import { useState } from "react";
import { Search, Table2, Columns } from "lucide-react";
import { useSearch, type SearchResult } from "@/hooks/useSearch";
import { useSchemaStore } from "@/store/schemaStore";
import { useUIStore } from "@/store/uiStore";

// ── Highlight matched characters ──────────────────────────────────────────────
// Bolds the first contiguous substring that matches the query.

function HighlightText({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  if (!query.trim()) return <span>{text}</span>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return <span>{text}</span>;
  return (
    <span>
      {text.slice(0, idx)}
      <strong className="font-semibold text-indigo-600 dark:text-indigo-400">
        {text.slice(idx, idx + query.length)}
      </strong>
      {text.slice(idx + query.length)}
    </span>
  );
}

// ── MATCH_REASON badges ───────────────────────────────────────────────────────

const REASON_LABELS: Record<SearchResult["matchReason"], string> = {
  name: "",
  type: "type",
  pk: "PK",
  fk: "FK",
};

const REASON_COLORS: Record<SearchResult["matchReason"], string> = {
  name: "",
  type: "bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400",
  pk: "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-600 dark:text-yellow-500",
  fk: "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400",
};

// ── Result row ────────────────────────────────────────────────────────────────

function ResultRow({
  result,
  query,
  onClick,
}: {
  result: SearchResult;
  query: string;
  onClick: (result: SearchResult) => void;
}) {
  const badge = REASON_LABELS[result.matchReason];

  return (
    <button
      onClick={() => onClick(result)}
      className="w-full text-left px-3 py-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors group"
    >
      <div className="flex items-center gap-2">
        {result.type === "table" ? (
          <Table2
            size={13}
            className="text-indigo-500 dark:text-indigo-400 flex-shrink-0"
          />
        ) : (
          <Columns
            size={13}
            className="text-gray-400 dark:text-gray-500 flex-shrink-0"
          />
        )}

        <span className="flex-1 min-w-0">
          {result.type === "table" ? (
            <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
              <HighlightText text={result.tableName} query={query} />
            </span>
          ) : (
            <span className="text-sm text-gray-700 dark:text-gray-300">
              <span className="text-gray-400 dark:text-gray-500">
                {result.tableName}.
              </span>
              <HighlightText text={result.columnName ?? ""} query={query} />
            </span>
          )}
        </span>

        {badge && (
          <span
            className={`text-[10px] font-medium px-1.5 py-0.5 rounded flex-shrink-0 ${REASON_COLORS[result.matchReason]}`}
          >
            {badge}
          </span>
        )}
      </div>
    </button>
  );
}

// ── SearchPanel ───────────────────────────────────────────────────────────────

export default function SearchPanel() {
  const [query, setQuery] = useState("");
  const { results, tableCount, columnCount, debounced } = useSearch(query);
  const { setSelectedTable, highlightRelationshipsForTable } = useSchemaStore();
  const { setFocusNode } = useUIStore();

  const handleResultClick = (result: SearchResult) => {
    setSelectedTable(result.tableId);
    highlightRelationshipsForTable(result.tableId);
    setFocusNode(result.tableId);
  };

  const tables = results.filter((r) => r.type === "table");
  const columns = results.filter((r) => r.type === "column");

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex-shrink-0">
        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
          Search
        </h2>
        <div className="relative">
          <Search
            size={14}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Table or column name…"
            className="w-full pl-8 pr-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {debounced.trim() === "" ? (
          <p className="text-xs text-gray-400 dark:text-gray-600 text-center py-10">
            Type to search tables and columns.
          </p>
        ) : results.length === 0 ? (
          <p className="text-xs text-gray-400 dark:text-gray-600 text-center py-10">
            No results for "{debounced}"
          </p>
        ) : (
          <div className="p-3 space-y-3">
            {/* Summary */}
            <p className="text-xs text-gray-400 dark:text-gray-500 px-1">
              {tableCount > 0 && `${tableCount} table${tableCount !== 1 ? "s" : ""}`}
              {tableCount > 0 && columnCount > 0 && ", "}
              {columnCount > 0 && `${columnCount} column${columnCount !== 1 ? "s" : ""}`}
              {" found"}
            </p>

            {/* Tables group */}
            {tables.length > 0 && (
              <div>
                <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wider px-1 mb-1">
                  Tables
                </p>
                {tables.map((r, i) => (
                  <ResultRow
                    key={i}
                    result={r}
                    query={debounced}
                    onClick={handleResultClick}
                  />
                ))}
              </div>
            )}

            {/* Columns group */}
            {columns.length > 0 && (
              <div>
                <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wider px-1 mb-1">
                  Columns
                </p>
                {columns.map((r, i) => (
                  <ResultRow
                    key={i}
                    result={r}
                    query={debounced}
                    onClick={handleResultClick}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
