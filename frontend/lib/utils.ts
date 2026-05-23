import type { ColumnType } from "./types";

export function cn(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function columnTypeLabel(type: ColumnType): string {
  const map: Record<ColumnType, string> = {
    TEXT: "text",
    INT: "int",
    FLOAT: "float",
    BOOL: "bool",
    DATE: "date",
    TIMESTAMP: "timestamp",
    JSON: "json",
    UUID: "uuid",
    OTHER: "?",
  };
  return map[type] ?? type;
}

export function generateId(): string {
  return crypto.randomUUID();
}
