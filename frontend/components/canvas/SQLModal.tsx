"use client";

import { useCallback, useEffect, useState } from "react";
import { X, Copy, Check, Loader2, MessageSquare } from "lucide-react";
import { useUIStore } from "@/store/uiStore";
import { useAIStore } from "@/store/aiStore";
import { useSchemaStore } from "@/store/schemaStore";
import { generateJoinSQL, chatWithAI } from "@/lib/api";

// ── SQL syntax highlighter ────────────────────────────────────────────────────
// Regex-based tokenizer; no external library required.

const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "JOIN", "INNER", "LEFT", "RIGHT", "OUTER", "FULL", "CROSS",
  "ON", "WHERE", "AND", "OR", "NOT", "AS", "ORDER", "BY", "GROUP", "HAVING",
  "LIMIT", "OFFSET", "DISTINCT", "ALL", "UNION", "WITH", "INSERT", "INTO",
  "VALUES", "UPDATE", "SET", "DELETE", "CREATE", "TABLE", "ALTER", "DROP",
]);

function HighlightedSQL({ sql }: { sql: string }) {
  const tokens = sql.split(
    /(\s+|--[^\n]*|'[^']*'|"[^"]*"|[(),;]|\b[A-Za-z_][A-Za-z0-9_]*\b|\d+)/g,
  );

  return (
    <code className="text-sm font-mono leading-relaxed">
      {tokens.map((tok, i) => {
        if (SQL_KEYWORDS.has(tok.toUpperCase())) {
          return (
            <span key={i} className="text-violet-400 font-medium">
              {tok}
            </span>
          );
        }
        if (tok.startsWith("'") || tok.startsWith('"')) {
          return (
            <span key={i} className="text-amber-300">
              {tok}
            </span>
          );
        }
        if (tok.startsWith("--")) {
          return (
            <span key={i} className="text-gray-500 italic">
              {tok}
            </span>
          );
        }
        if (/^\d+$/.test(tok)) {
          return (
            <span key={i} className="text-emerald-400">
              {tok}
            </span>
          );
        }
        // identifiers that look like table.column — dim the dot
        if (tok.includes(".")) {
          const [a, b] = tok.split(".", 2);
          return (
            <span key={i}>
              <span className="text-sky-300">{a}</span>
              <span className="text-gray-500">.</span>
              <span className="text-sky-200">{b}</span>
            </span>
          );
        }
        return <span key={i}>{tok}</span>;
      })}
    </code>
  );
}

// ── SQLModal ──────────────────────────────────────────────────────────────────

export default function SQLModal() {
  const { sqlModalRelationship, closeSQLModal } = useUIStore();
  const { sessionId, addMessage, setTyping } = useAIStore();
  const schemaGraph = useSchemaStore((s) => s.schemaGraph);

  const [sql, setSql] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [extending, setExtending] = useState(false);

  const rel = sqlModalRelationship;

  // Generate SQL when modal opens
  useEffect(() => {
    if (!rel || !schemaGraph) return;
    setLoading(true);
    setSql(null);
    generateJoinSQL(sessionId, rel.source_table, rel.target_table, schemaGraph)
      .then((result) => setSql(result))
      .catch((err) => {
        // Phase 4 not yet implemented — show a local fallback
        setSql(buildFallbackSQL(rel.source_table, rel.source_column, rel.target_table, rel.target_column));
        void err;
      })
      .finally(() => setLoading(false));
  }, [rel, schemaGraph, sessionId]);

  // Simple local fallback when AI is not available
  function buildFallbackSQL(
    src: string,
    srcCol: string,
    tgt: string,
    tgtCol: string,
  ): string {
    return [
      `SELECT`,
      `  ${src}.*,`,
      `  ${tgt}.*`,
      `FROM ${src}`,
      `INNER JOIN ${tgt}`,
      `  ON ${src}.${srcCol} = ${tgt}.${tgtCol};`,
    ].join("\n");
  }

  const handleCopy = useCallback(() => {
    if (!sql) return;
    navigator.clipboard.writeText(sql).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [sql]);

  const handleExtend = async () => {
    if (!rel || !schemaGraph || extending) return;
    setExtending(true);
    const prompt = `Extend the JOIN path from "${rel.source_table}" to "${rel.target_table}" through any intermediate tables and return the full query chain.`;
    try {
      const reply = await chatWithAI(sessionId, prompt, schemaGraph);
      addMessage("user", prompt);
      addMessage("assistant", reply);
    } catch (err) {
      addMessage("user", prompt);
      addMessage("assistant", err instanceof Error ? err.message : "Error.");
    } finally {
      setTyping(false);
      setExtending(false);
      closeSQLModal();
    }
  };

  if (!rel) return null;

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && closeSQLModal()}
    >
      <div className="relative w-full max-w-2xl mx-4 rounded-xl bg-gray-900 border border-gray-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-700">
          <div>
            <p className="text-sm font-semibold text-white">
              JOIN — {rel.source_table} → {rel.target_table}
            </p>
            <p className="text-xs text-gray-400 mt-0.5">
              {rel.source_table}.{rel.source_column} = {rel.target_table}.{rel.target_column}
              {" · "}
              <span className="capitalize">
                {rel.relationship_type.replace(/_/g, " ").toLowerCase()}
              </span>
              {rel.inferred && (
                <span className="ml-1 text-amber-400">
                  · inferred {Math.round(rel.confidence * 100)}%
                </span>
              )}
            </p>
          </div>
          <button
            onClick={closeSQLModal}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* SQL body */}
        <div className="relative">
          {loading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 size={20} className="animate-spin text-gray-500" />
            </div>
          ) : (
            <pre className="p-5 overflow-x-auto max-h-72 text-gray-200 leading-relaxed bg-gray-900">
              {sql && <HighlightedSQL sql={sql} />}
            </pre>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-gray-700 bg-gray-950/40">
          <button
            onClick={handleExtend}
            disabled={extending || loading}
            className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white disabled:opacity-40 transition-colors"
          >
            {extending ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <MessageSquare size={13} />
            )}
            Extend to full path
          </button>

          <button
            onClick={handleCopy}
            disabled={!sql || loading}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors"
          >
            {copied ? (
              <>
                <Check size={13} />
                Copied!
              </>
            ) : (
              <>
                <Copy size={13} />
                Copy SQL
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
