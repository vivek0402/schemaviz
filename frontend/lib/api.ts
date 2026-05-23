import axios from "axios";
import type { DBConnectionParams, SchemaGraph } from "./types";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 30_000,
});

// ── Error normalisation ───────────────────────────────────────────────────────

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const detail = error.response?.data?.detail;
      const message =
        typeof detail === "string"
          ? detail
          : status === 503
          ? "Database connection failed. Check your connection settings."
          : status === 422
          ? "Invalid input. Check your schema format."
          : status === 501
          ? "This feature is not yet implemented."
          : error.message || "An unexpected error occurred.";
      return Promise.reject(new Error(message));
    }
    return Promise.reject(error);
  }
);

// ── Schema parse endpoints ────────────────────────────────────────────────────

export async function parseFromDDL(
  ddl: string,
  useNamingInference = false
): Promise<SchemaGraph> {
  const res = await apiClient.post<SchemaGraph>("/api/schema/ddl", {
    ddl,
    use_naming_inference: useNamingInference,
  });
  return res.data;
}

export async function parseFromCSV(file: File): Promise<SchemaGraph> {
  const form = new FormData();
  form.append("file", file);
  const res = await apiClient.post<SchemaGraph>("/api/schema/csv", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
}

export async function connectToDatabase(
  params: DBConnectionParams
): Promise<SchemaGraph> {
  const res = await apiClient.post<SchemaGraph>("/api/schema/connect", params);
  return res.data;
}

// ── AI endpoints ──────────────────────────────────────────────────────────────

type HistoryMessage = { role: "user" | "assistant"; content: string };

export async function chatWithAI(
  sessionId: string,
  message: string,
  schema: SchemaGraph,
  history: HistoryMessage[] = []
): Promise<string> {
  const res = await apiClient.post<{ reply: string; session_id: string }>(
    "/api/ai/query",
    {
      schema_id: schema.id,
      graph: schema,
      message,
      session_id: sessionId,
      history,
    }
  );
  return res.data.reply;
}

export async function explainTable(
  sessionId: string,
  tableName: string,
  schema: SchemaGraph,
  history: HistoryMessage[] = []
): Promise<string> {
  return chatWithAI(
    sessionId,
    `Explain the "${tableName}" table and its role in this schema.`,
    schema,
    history
  );
}

export async function generateJoinSQL(
  sessionId: string,
  table1: string,
  table2: string,
  schema: SchemaGraph,
  history: HistoryMessage[] = []
): Promise<string> {
  return chatWithAI(
    sessionId,
    `Generate a SQL JOIN query between the "${table1}" and "${table2}" tables.`,
    schema,
    history
  );
}

// ── Local utilities ───────────────────────────────────────────────────────────

export async function findOrphans(schema: SchemaGraph): Promise<string[]> {
  const referenced = new Set<string>();
  for (const rel of schema.relationships) {
    referenced.add(rel.source_table);
    referenced.add(rel.target_table);
  }
  return schema.tables
    .filter((t) => !referenced.has(t.name))
    .map((t) => t.name);
}
