"use client";

import type { Table } from "@/lib/types";
import ColumnRow from "./ColumnRow";

interface TableCardProps {
  table: Table;
}

// TODO: Phase 6 — used inside TableNode for the full column list
export default function TableCard({ table }: TableCardProps) {
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="bg-indigo-600 px-3 py-2">
        <p className="text-white text-sm font-semibold">{table.name}</p>
        {table.schema_name && (
          <p className="text-indigo-200 text-xs">{table.schema_name}</p>
        )}
      </div>
      <div className="divide-y divide-gray-100 dark:divide-gray-800">
        {table.columns.map((col) => (
          <ColumnRow key={col.name} column={col} />
        ))}
      </div>
    </div>
  );
}
