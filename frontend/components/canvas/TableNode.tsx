"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "reactflow";
import { Key, Link } from "lucide-react";
import type { Table } from "@/lib/types";
import { useSchemaStore } from "@/store/schemaStore";
import Tooltip from "@/components/ui/Tooltip";

const HEADER_COLORS: Record<string, string> = {
  fact: "bg-indigo-600 text-white",
  dimension: "bg-emerald-600 text-white",
  bridge: "bg-amber-600 text-white",
  staging: "bg-slate-500 text-white",
  unknown: "bg-gray-500 text-white",
};

function TableNode({ id, data }: NodeProps<Table>) {
  const isSelected = useSchemaStore((s) => s.selectedTableId === id);
  const isHighlighted = useSchemaStore((s) => {
    if (!s.highlightedRelationships.length || !s.schemaGraph) return false;
    return s.schemaGraph.relationships
      .filter((r) => s.highlightedRelationships.includes(r.id))
      .some((r) => {
        const tables = s.schemaGraph!.tables;
        const srcId = tables.find((t) => t.name === r.source_table)?.id;
        const tgtId = tables.find((t) => t.name === r.target_table)?.id;
        return srcId === id || tgtId === id;
      });
  });

  const headerColor = HEADER_COLORS[data.table_type] ?? HEADER_COLORS.unknown;

  return (
    <div
      className={[
        "rounded-lg border shadow-md overflow-hidden bg-white dark:bg-gray-800 w-[280px]",
        isSelected
          ? "ring-2 ring-indigo-500 border-indigo-400 dark:border-indigo-500"
          : isHighlighted
          ? "ring-2 ring-amber-400 border-amber-300 dark:border-amber-500"
          : "border-gray-200 dark:border-gray-700",
      ].join(" ")}
    >
      {/* Header — color-coded by table type */}
      <div className={`px-3 py-2 ${headerColor}`}>
        <p className="font-semibold text-sm truncate">{data.name}</p>
        <p className="text-xs opacity-70 capitalize">{data.table_type}</p>
      </div>

      {/* Column rows */}
      <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
        {data.columns.map((col) => {
          const fkLabel = col.references_table
            ? `FK → ${col.references_table}.${col.references_column ?? ""}`
            : "Foreign Key";

          return (
            <div
              key={col.name}
              className="relative flex items-center gap-2 px-3 py-1.5 text-xs"
            >
              {/* Target handle — left edge, aligned to this row */}
              <Handle
                type="target"
                position={Position.Left}
                id={col.name}
                className="!w-2 !h-2 !bg-gray-300 dark:!bg-gray-600 !border-0 !rounded-full !top-1/2 !-translate-y-1/2"
              />

              {/* PK / FK badge with tooltip */}
              {col.is_primary_key ? (
                <Tooltip content="Primary Key">
                  <Key size={10} className="text-yellow-500 flex-shrink-0 cursor-default" />
                </Tooltip>
              ) : col.is_foreign_key ? (
                <Tooltip content={fkLabel}>
                  <Link size={10} className="text-blue-400 flex-shrink-0 cursor-default" />
                </Tooltip>
              ) : (
                <span className="w-[10px] flex-shrink-0" />
              )}

              {/* Column name */}
              <Tooltip content={`${col.data_type}${col.nullable ? " (nullable)" : ""}`}>
                <span
                  className={[
                    "flex-1 truncate cursor-default",
                    col.is_primary_key
                      ? "font-medium text-gray-800 dark:text-gray-100"
                      : "text-gray-600 dark:text-gray-400",
                  ].join(" ")}
                >
                  {col.name}
                </span>
              </Tooltip>

              {/* Data type */}
              <span className="text-gray-400 dark:text-gray-500 flex-shrink-0 font-mono">
                {col.data_type}
              </span>

              {/* Source handle — right edge, aligned to this row */}
              <Handle
                type="source"
                position={Position.Right}
                id={col.name}
                className="!w-2 !h-2 !bg-gray-300 dark:!bg-gray-600 !border-0 !rounded-full !top-1/2 !-translate-y-1/2"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(TableNode);
