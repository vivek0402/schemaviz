"use client";

import type { Column } from "@/lib/types";
import Badge from "@/components/ui/Badge";

interface ColumnRowProps {
  column: Column;
}

export default function ColumnRow({ column }: ColumnRowProps) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-800/50">
      <span className="flex-1 font-mono text-gray-700 dark:text-gray-300 truncate">
        {column.name}
      </span>
      <span className="text-gray-400 font-mono">{column.data_type}</span>
      {column.is_primary_key && <Badge variant="pk" />}
      {column.is_foreign_key && <Badge variant="fk" />}
    </div>
  );
}
