"use client";

import { useState, useCallback, useRef } from "react";
import {
  Loader2,
  Upload,
  FileText,
  Database,
  CheckCircle2,
  XCircle,
  ChevronDown,
} from "lucide-react";

import { useSchemaStore } from "@/store/schemaStore";
import { useUIStore } from "@/store/uiStore";
import { parseFromDDL, parseFromCSV, connectToDatabase } from "@/lib/api";
import type { DBConnectionParams } from "@/lib/types";

// ── Types ─────────────────────────────────────────────────────────────────────

type Tab = "ddl" | "csv" | "db";
type TestStatus = "idle" | "testing" | "ok" | "fail";

const DEFAULT_DB: DBConnectionParams = {
  db_type: "postgres",
  host: "localhost",
  port: 5432,
  user: "",
  password: "",
  database: "",
  schema_name: "public",
  use_naming_inference: false,
};

const CSV_EXPECTED_HEADERS = [
  "table_name",
  "column_name",
  "data_type",
  "is_primary_key",
  "is_foreign_key",
  "references_table",
  "references_column",
];

// ── Small helpers ─────────────────────────────────────────────────────────────

function TabButton({
  id,
  label,
  active,
  onClick,
}: {
  id: Tab;
  label: string;
  active: boolean;
  onClick: (t: Tab) => void;
}) {
  return (
    <button
      onClick={() => onClick(id)}
      className={[
        "flex-1 py-2.5 text-sm font-medium border-b-2 transition-colors",
        active
          ? "border-indigo-600 text-indigo-700 dark:text-indigo-400"
          : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200",
      ].join(" ")}
    >
      {label}
    </button>
  );
}

function SubmitButton({
  onClick,
  loading,
  disabled,
  children,
}: {
  onClick: () => void;
  loading: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading || disabled}
      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : null}
      {children}
    </button>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-3 py-2 text-sm text-red-700 dark:text-red-400">
      {message}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
      {children}
    </label>
  );
}

function Input({
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  value: string | number;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: "text" | "password" | "number";
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
    />
  );
}

// ── CSV preview parser (simple, preview-only) ─────────────────────────────────

function parseCSVPreview(text: string): string[][] {
  return text
    .split("\n")
    .filter((l) => l.trim())
    .slice(0, 6)
    .map((line) =>
      line
        .split(",")
        .map((cell) => cell.trim().replace(/^"|"$/g, ""))
    );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function InputPanel() {
  const [activeTab, setActiveTab] = useState<Tab>("ddl");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // DDL tab
  const [ddl, setDdl] = useState("");
  const sqlFileRef = useRef<HTMLInputElement>(null);

  // CSV tab
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvPreview, setCsvPreview] = useState<string[][] | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const csvFileRef = useRef<HTMLInputElement>(null);

  // DB tab
  const [dbParams, setDbParams] = useState<DBConnectionParams>(DEFAULT_DB);
  const [testStatus, setTestStatus] = useState<TestStatus>("idle");

  const setSchemaGraph = useSchemaStore((s) => s.setSchemaGraph);
  const setActivePanel = useUIStore((s) => s.setActivePanel);

  // ── DDL handlers ────────────────────────────────────────────────────────────

  const handleSqlFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        setDdl((ev.target?.result as string) ?? "");
        setError(null);
      };
      reader.readAsText(file);
    },
    []
  );

  const handleDDLSubmit = useCallback(async () => {
    if (!ddl.trim()) {
      setError("Please enter SQL DDL or upload a .sql file.");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const result = await parseFromDDL(ddl);
      setSchemaGraph(result);
      setActivePanel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse DDL.");
    } finally {
      setIsLoading(false);
    }
  }, [ddl, setSchemaGraph, setActivePanel]);

  // ── CSV handlers ─────────────────────────────────────────────────────────────

  const handleCSVFile = useCallback((file: File) => {
    if (!file.name.endsWith(".csv")) {
      setError("Only .csv files are accepted.");
      return;
    }
    setCsvFile(file);
    setError(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = (e.target?.result as string) ?? "";
      setCsvPreview(parseCSVPreview(text));
    };
    reader.readAsText(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleCSVFile(file);
    },
    [handleCSVFile]
  );

  const handleCSVSubmit = useCallback(async () => {
    if (!csvFile) {
      setError("Please select a CSV file.");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const result = await parseFromCSV(csvFile);
      setSchemaGraph(result);
      setActivePanel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse CSV.");
    } finally {
      setIsLoading(false);
    }
  }, [csvFile, setSchemaGraph, setActivePanel]);

  // ── DB handlers ──────────────────────────────────────────────────────────────

  const setDbField = useCallback(
    <K extends keyof DBConnectionParams>(key: K, value: DBConnectionParams[K]) => {
      setDbParams((prev) => ({ ...prev, [key]: value }));
      setTestStatus("idle");
    },
    []
  );

  const handleTestConnection = useCallback(async () => {
    setTestStatus("testing");
    try {
      await connectToDatabase(dbParams);
      setTestStatus("ok");
    } catch {
      setTestStatus("fail");
    }
  }, [dbParams]);

  const handleDBSubmit = useCallback(async () => {
    if (!dbParams.host || !dbParams.user || !dbParams.database) {
      setError("Host, User, and Database are required.");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const result = await connectToDatabase(dbParams);
      setSchemaGraph(result);
      setActivePanel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect to database.");
    } finally {
      setIsLoading(false);
    }
  }, [dbParams, setSchemaGraph, setActivePanel]);

  // ── Tab change ───────────────────────────────────────────────────────────────

  const handleTabChange = (tab: Tab) => {
    setActiveTab(tab);
    setError(null);
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 pt-4 pb-0">
        <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-3">
          Import Schema
        </h2>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 dark:border-gray-800">
          <TabButton id="ddl" label="SQL DDL" active={activeTab === "ddl"} onClick={handleTabChange} />
          <TabButton id="csv" label="CSV" active={activeTab === "csv"} onClick={handleTabChange} />
          <TabButton id="db" label="Database" active={activeTab === "db"} onClick={handleTabChange} />
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">

        {/* ── DDL tab ──────────────────────────────────────────────────────── */}
        {activeTab === "ddl" && (
          <>
            <div>
              <Label>SQL DDL</Label>
              <textarea
                value={ddl}
                onChange={(e) => { setDdl(e.target.value); setError(null); }}
                placeholder={"CREATE TABLE customers (\n  id SERIAL PRIMARY KEY,\n  email VARCHAR(255) NOT NULL\n);"}
                className="w-full min-h-[200px] px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-mono text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => sqlFileRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <Upload size={13} />
                Upload .sql
              </button>
              <span className="text-xs text-gray-400">or paste above</span>
              <input
                ref={sqlFileRef}
                type="file"
                accept=".sql,.txt"
                className="hidden"
                onChange={handleSqlFileChange}
              />
            </div>

            {error && <ErrorBox message={error} />}

            <SubmitButton onClick={handleDDLSubmit} loading={isLoading}>
              Visualize Schema
            </SubmitButton>
          </>
        )}

        {/* ── CSV tab ──────────────────────────────────────────────────────── */}
        {activeTab === "csv" && (
          <>
            {/* Drag-and-drop zone */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => csvFileRef.current?.click()}
              className={[
                "flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 cursor-pointer transition-colors",
                isDragging
                  ? "border-indigo-400 bg-indigo-50 dark:bg-indigo-900/20"
                  : "border-gray-200 dark:border-gray-700 hover:border-indigo-300 hover:bg-gray-50 dark:hover:bg-gray-800/50",
              ].join(" ")}
            >
              <FileText size={24} className="text-gray-400" />
              {csvFile ? (
                <span className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
                  {csvFile.name}
                </span>
              ) : (
                <>
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    Drop a CSV here or click to browse
                  </span>
                </>
              )}
              <input
                ref={csvFileRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleCSVFile(file);
                }}
              />
            </div>

            {/* Expected headers */}
            <div>
              <Label>Expected columns</Label>
              <div className="flex flex-wrap gap-1">
                {CSV_EXPECTED_HEADERS.map((h) => (
                  <span
                    key={h}
                    className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"
                  >
                    {h}
                  </span>
                ))}
              </div>
            </div>

            {/* File preview */}
            {csvPreview && csvPreview.length > 0 && (
              <div>
                <Label>Preview (first {csvPreview.length - 1} rows)</Label>
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="text-[11px] w-full">
                    <thead className="bg-gray-50 dark:bg-gray-800">
                      <tr>
                        {csvPreview[0].map((h, i) => (
                          <th
                            key={i}
                            className="px-2 py-1.5 text-left font-medium text-gray-600 dark:text-gray-400 whitespace-nowrap"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {csvPreview.slice(1).map((row, ri) => (
                        <tr key={ri} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                          {row.map((cell, ci) => (
                            <td
                              key={ci}
                              className="px-2 py-1.5 text-gray-700 dark:text-gray-300 whitespace-nowrap max-w-[120px] overflow-hidden text-ellipsis"
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {error && <ErrorBox message={error} />}

            <SubmitButton onClick={handleCSVSubmit} loading={isLoading} disabled={!csvFile}>
              Visualize Schema
            </SubmitButton>
          </>
        )}

        {/* ── Database tab ─────────────────────────────────────────────────── */}
        {activeTab === "db" && (
          <>
            {/* DB type */}
            <div>
              <Label>Database type</Label>
              <div className="relative">
                <select
                  value={dbParams.db_type}
                  onChange={(e) =>
                    setDbField("db_type", e.target.value as DBConnectionParams["db_type"])
                  }
                  className="w-full appearance-none px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 pr-8"
                >
                  <option value="postgres">PostgreSQL</option>
                  <option value="mysql">MySQL (not yet supported)</option>
                  <option value="sqlite">SQLite (not yet supported)</option>
                </select>
                <ChevronDown
                  size={14}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                />
              </div>
            </div>

            {/* Host + Port */}
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <Label>Host</Label>
                <Input
                  value={dbParams.host}
                  onChange={(v) => setDbField("host", v)}
                  placeholder="localhost"
                />
              </div>
              <div>
                <Label>Port</Label>
                <Input
                  type="number"
                  value={dbParams.port}
                  onChange={(v) => setDbField("port", Number(v))}
                  placeholder="5432"
                />
              </div>
            </div>

            {/* User + Password */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>User</Label>
                <Input
                  value={dbParams.user}
                  onChange={(v) => setDbField("user", v)}
                  placeholder="postgres"
                />
              </div>
              <div>
                <Label>Password</Label>
                <Input
                  type="password"
                  value={dbParams.password}
                  onChange={(v) => setDbField("password", v)}
                  placeholder="••••••••"
                />
              </div>
            </div>

            {/* Database + Schema */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Database</Label>
                <Input
                  value={dbParams.database}
                  onChange={(v) => setDbField("database", v)}
                  placeholder="mydb"
                />
              </div>
              <div>
                <Label>Schema</Label>
                <Input
                  value={dbParams.schema_name ?? "public"}
                  onChange={(v) => setDbField("schema_name", v)}
                  placeholder="public"
                />
              </div>
            </div>

            {/* Test connection */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleTestConnection}
                disabled={testStatus === "testing" || !dbParams.host || !dbParams.user || !dbParams.database}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {testStatus === "testing" ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : testStatus === "ok" ? (
                  <CheckCircle2 size={13} className="text-green-600" />
                ) : testStatus === "fail" ? (
                  <XCircle size={13} className="text-red-500" />
                ) : (
                  <Database size={13} />
                )}
                {testStatus === "testing"
                  ? "Testing…"
                  : testStatus === "ok"
                  ? "Connected"
                  : testStatus === "fail"
                  ? "Failed"
                  : "Test connection"}
              </button>
            </div>

            {error && <ErrorBox message={error} />}

            <SubmitButton
              onClick={handleDBSubmit}
              loading={isLoading}
              disabled={!dbParams.host || !dbParams.user || !dbParams.database}
            >
              Visualize Schema
            </SubmitButton>
          </>
        )}
      </div>
    </div>
  );
}
