"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, Send, Loader2 } from "lucide-react";
import { useAIStore } from "@/store/aiStore";
import { useSchemaStore } from "@/store/schemaStore";
import {
  chatWithAI,
  explainTable,
  generateJoinSQL,
  findOrphans,
} from "@/lib/api";

// ── Minimal markdown renderer — no external deps ──────────────────────────────
// Handles bold (**text**), inline code (`code`), fenced code blocks, newlines.

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          className="bg-gray-200 dark:bg-gray-600 px-1 rounded text-xs font-mono"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function MarkdownText({ content }: { content: string }) {
  const lines = content.split("\n");
  const nodes: React.ReactNode[] = [];
  let codeLines: string[] = [];
  let inCode = false;

  lines.forEach((line, i) => {
    if (line.startsWith("```")) {
      if (inCode) {
        nodes.push(
          <pre
            key={i}
            className="bg-gray-800 dark:bg-gray-900 rounded p-2 text-xs text-green-300 overflow-x-auto my-1 font-mono"
          >
            {codeLines.join("\n")}
          </pre>,
        );
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
    } else if (inCode) {
      codeLines.push(line);
    } else if (line.trim() === "") {
      nodes.push(<br key={i} />);
    } else {
      nodes.push(
        <p key={i} className="leading-relaxed">
          {renderInline(line)}
        </p>,
      );
    }
  });

  return <div className="space-y-0.5 text-sm">{nodes}</div>;
}

// ── Typing indicator ──────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="bg-gray-100 dark:bg-gray-700 rounded-xl rounded-bl-sm px-3 py-2.5">
        <span className="flex gap-1 items-center">
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-gray-500 animate-bounce"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

// ── Quick actions ─────────────────────────────────────────────────────────────

const QUICK_ACTIONS = [
  { id: "explain-schema", label: "Explain schema" },
  { id: "find-orphans", label: "Find orphans" },
  { id: "generate-joins", label: "Generate joins" },
  { id: "star-schema-tips", label: "Star schema tips" },
] as const;

// ── AIPanel ───────────────────────────────────────────────────────────────────

export default function AIPanel() {
  const { sessionId, messages, isTyping, addMessage, setTyping, clearHistory } =
    useAIStore();
  const { schemaGraph, selectedTableId } = useSchemaStore();
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // Send silent context message on first mount with a schema loaded
  useEffect(() => {
    if (!schemaGraph || initialized.current) return;
    initialized.current = true;
    chatWithAI(
      sessionId,
      `You are analyzing a database schema named "${schemaGraph.name}" with ${schemaGraph.tables.length} table(s). Be concise.`,
      schemaGraph,
    ).catch(() => {}); // silent — AI returns 501 until Phase 4
  }, [schemaGraph, sessionId]);

  // ── Helpers ─────────────────────────────────────────────────────────────────

  const sendChat = async (text: string) => {
    if (!text.trim() || !schemaGraph || isTyping) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    addMessage("user", text);
    setTyping(true);
    try {
      const reply = await chatWithAI(sessionId, text, schemaGraph, history);
      addMessage("assistant", reply);
    } catch (err) {
      addMessage("assistant", err instanceof Error ? err.message : "Error.");
    } finally {
      setTyping(false);
    }
  };

  const handleSubmit = () => {
    sendChat(input);
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && e.ctrlKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleQuickAction = async (id: string) => {
    if (!schemaGraph || isTyping) return;

    if (id === "find-orphans") {
      const orphans = await findOrphans(schemaGraph);
      addMessage("user", "Find tables with no relationships.");
      addMessage(
        "assistant",
        orphans.length === 0
          ? "No orphan tables found — all tables participate in at least one relationship."
          : `Found **${orphans.length}** orphan table(s):\n${orphans.map((n) => `- \`${n}\``).join("\n")}`,
      );
      return;
    }

    const prompts: Record<string, string> = {
      "explain-schema": "Give me a concise overview of this schema.",
      "generate-joins":
        schemaGraph.tables.length >= 2
          ? `Generate a SQL JOIN between "${schemaGraph.tables[0].name}" and "${schemaGraph.tables[1].name}".`
          : "List all tables in this schema.",
      "star-schema-tips":
        "Is this a star schema? What optimisation tips would you suggest?",
    };

    const msg = prompts[id];
    if (!msg) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    addMessage("user", msg);
    setTyping(true);
    try {
      const reply = await chatWithAI(sessionId, msg, schemaGraph, history);
      addMessage("assistant", reply);
    } catch (err) {
      addMessage("assistant", err instanceof Error ? err.message : "Error.");
    } finally {
      setTyping(false);
    }
  };

  const selectedTable = schemaGraph?.tables.find((t) => t.id === selectedTableId);

  const handleExplainTable = async () => {
    if (!schemaGraph || !selectedTable || isTyping) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    addMessage("user", `Explain the "${selectedTable.name}" table.`);
    setTyping(true);
    try {
      const reply = await explainTable(
        sessionId,
        selectedTable.name,
        schemaGraph,
        history,
      );
      addMessage("assistant", reply);
    } catch (err) {
      addMessage("assistant", err instanceof Error ? err.message : "Error.");
    } finally {
      setTyping(false);
    }
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex-shrink-0">
        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
          AI Assistant
        </h2>
        <button
          onClick={clearHistory}
          title="Clear history"
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* Message list */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
        {messages.length === 0 && (
          <p className="text-xs text-gray-400 dark:text-gray-600 text-center py-10">
            {schemaGraph
              ? "Ask me anything about your schema."
              : "Load a schema to start chatting."}
          </p>
        )}

        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={[
                "max-w-[88%] rounded-xl px-3 py-2",
                msg.role === "user"
                  ? "bg-indigo-600 text-white rounded-br-sm text-sm"
                  : "bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-bl-sm",
              ].join(" ")}
            >
              {msg.role === "assistant" ? (
                <MarkdownText content={msg.content} />
              ) : (
                <span className="text-sm">{msg.content}</span>
              )}
            </div>
          </div>
        ))}

        {isTyping && <TypingIndicator />}
        <div ref={messagesEndRef} />
      </div>

      {/* Footer */}
      <div className="border-t border-gray-200 dark:border-gray-800 p-3 space-y-2 flex-shrink-0">
        {/* Contextual explain button */}
        {selectedTable && (
          <button
            onClick={handleExplainTable}
            disabled={isTyping}
            className="w-full text-left text-xs px-3 py-1.5 rounded-md bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 disabled:opacity-40 transition-colors"
          >
            Explain "{selectedTable.name}"?
          </button>
        )}

        {/* Quick actions — horizontal scroll */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {QUICK_ACTIONS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => handleQuickAction(id)}
              disabled={isTyping || !schemaGraph}
              className="flex-shrink-0 text-xs px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              {label}
            </button>
          ))}
        </div>

        {/* Text input */}
        <div className="flex gap-2 items-end">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              schemaGraph
                ? "Ask about this schema… (Ctrl+Enter)"
                : "Load a schema first"
            }
            disabled={!schemaGraph || isTyping}
            rows={2}
            className="flex-1 resize-none text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 px-3 py-2 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
          />
          <button
            onClick={handleSubmit}
            disabled={!input.trim() || !schemaGraph || isTyping}
            className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors flex-shrink-0"
          >
            {isTyping ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Send size={16} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
