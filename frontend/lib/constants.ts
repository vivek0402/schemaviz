import type { ColumnType, TableType } from "./types";

export const COLUMN_TYPE_COLORS: Record<ColumnType, string> = {
  TEXT: "text-blue-500",
  INT: "text-green-500",
  FLOAT: "text-green-400",
  BOOL: "text-purple-500",
  DATE: "text-orange-500",
  TIMESTAMP: "text-orange-400",
  JSON: "text-yellow-500",
  UUID: "text-pink-500",
  OTHER: "text-gray-400",
};

export const TABLE_TYPE_COLORS: Record<TableType, string> = {
  fact: "bg-blue-600",
  dimension: "bg-indigo-600",
  bridge: "bg-violet-600",
  staging: "bg-gray-500",
  unknown: "bg-gray-700",
};

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "SchemaViz";

export const MAX_VISIBLE_COLUMNS = 10;
