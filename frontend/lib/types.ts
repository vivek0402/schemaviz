// Mirrors backend schema_models.py — keep in sync

export type ColumnType =
  | "TEXT"
  | "INT"
  | "FLOAT"
  | "BOOL"
  | "DATE"
  | "TIMESTAMP"
  | "JSON"
  | "UUID"
  | "OTHER";

export interface Column {
  name: string;
  data_type: ColumnType;
  is_primary_key: boolean;
  is_foreign_key: boolean;
  references_table: string | null;
  references_column: string | null;
  nullable: boolean;
  default_value: string | null;
  description: string | null;
}

export type TableType = "fact" | "dimension" | "bridge" | "staging" | "unknown";

export interface Table {
  id: string;
  name: string;
  schema_name: string;
  columns: Column[];
  row_count: number | null;
  description: string | null;
  table_type: TableType;
}

export type RelationshipType = "ONE_TO_ONE" | "ONE_TO_MANY" | "MANY_TO_MANY";

export interface Relationship {
  id: string;
  source_table: string;
  source_column: string;
  target_table: string;
  target_column: string;
  relationship_type: RelationshipType;
  inferred: boolean;
  confidence: number;
}

export interface SchemaGraph {
  id: string;
  name: string;
  tables: Table[];
  relationships: Relationship[];
  created_at: string;
  metadata: Record<string, unknown>;
}

export interface DBConnectionParams {
  db_type: "postgres" | "postgresql" | "mysql" | "sqlite";
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  schema_name?: string;
  use_naming_inference?: boolean;
}
