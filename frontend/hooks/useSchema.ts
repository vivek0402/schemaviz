import { useCallback } from "react";
import { parseFromDDL, parseFromCSV, connectToDatabase } from "@/lib/api";
import { useSchemaStore } from "@/store/schemaStore";
import type { DBConnectionParams } from "@/lib/types";

export function useSchema() {
  const { setSchemaGraph, setLoading, setError } = useSchemaStore();

  const loadFromDDL = useCallback(
    async (ddl: string, useNamingInference = false) => {
      setLoading(true);
      setError(null);
      try {
        const graph = await parseFromDDL(ddl, useNamingInference);
        setSchemaGraph(graph);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to parse DDL");
      } finally {
        setLoading(false);
      }
    },
    [setSchemaGraph, setLoading, setError]
  );

  const loadFromCSV = useCallback(
    async (file: File) => {
      setLoading(true);
      setError(null);
      try {
        const graph = await parseFromCSV(file);
        setSchemaGraph(graph);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to parse CSV");
      } finally {
        setLoading(false);
      }
    },
    [setSchemaGraph, setLoading, setError]
  );

  const loadFromDB = useCallback(
    async (params: DBConnectionParams) => {
      setLoading(true);
      setError(null);
      try {
        const graph = await connectToDatabase(params);
        setSchemaGraph(graph);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to connect to database");
      } finally {
        setLoading(false);
      }
    },
    [setSchemaGraph, setLoading, setError]
  );

  return { loadFromDDL, loadFromCSV, loadFromDB };
}
