# AI Assistant

## Overview

The AI assistant provides conversational schema analysis powered by Groq. It is scaffolded in Phases 5–7 and fully wired in Phase 4. Until Phase 4 is complete, all AI endpoints return HTTP 501 and the frontend falls back gracefully in every case.

## Backend: GroqClient

`backend/ai/groq_client.py` wraps the Groq Python SDK.

```python
class GroqClient:
    PRIMARY_MODEL  = "llama3-70b-8192"   # used when quota is available
    FALLBACK_MODEL = "llama3-8b-8192"    # smaller model on rate-limit
```

**Mandatory fallback rule (lessons.md rule #3):** `GroqClient.chat` must never propagate a `RateLimitError`. It catches the exception and returns a plain-language fallback string. The caller never sees a 429 — only a degraded response.

## Backend: Routes

All AI routes live under `/api/ai/`:

| Method | Path | Current status |
|--------|------|----------------|
| POST | `/api/ai/query` | HTTP 501 until Phase 4 |
| POST | `/api/ai/explain/{schema_id}` | HTTP 501 until Phase 4 |

### Request/response shapes

```python
# POST /api/ai/query
class AIQueryRequest(BaseModel):
    schema_id: str
    message: str
    session_id: str | None = None   # used for multi-turn continuity

class AIQueryResponse(BaseModel):
    reply: str
    session_id: str
```

## Frontend: AI State (in-memory only)

⚠️ **Session management warning: AI session state is NOT persisted.**

The `aiStore` (Zustand) holds `sessionId`, `messages`, and `isTyping` in browser memory only. State is lost on:
- Page reload
- Tab close
- Browser restart

There is no server-side session store. The `session_id` sent to `/api/ai/query` is a client-generated UUID (`crypto.randomUUID()`) used only to group messages in a single browser session. It is discarded when the page unloads.

**Implication for multi-turn conversations:** Because the backend is stateless (currently 501), session continuity depends entirely on the frontend passing the full conversation context in each request. When Phase 4 is wired, the Groq client will need to receive the conversation history on each call to maintain context.

## Frontend: API Client

```typescript
// lib/api.ts
export async function chatWithAI(sessionId: string, message: string, schema: SchemaGraph): Promise<string>
export async function explainTable(sessionId: string, tableName: string, schema: SchemaGraph): Promise<string>
export async function generateJoinSQL(sessionId: string, table1: string, table2: string, schema: SchemaGraph): Promise<string>
```

All three call `/api/ai/query`. The 501 error is caught by the axios interceptor and re-thrown as `new Error("This feature is not yet implemented.")`.

## Frontend: AI Panel

`components/panels/AIPanel.tsx` — full chat UI:

| Feature | Behaviour |
|---------|-----------|
| Silent init | On mount, sends a schema-priming message to give context; error is caught and discarded |
| Quick actions | "Explain schema", "Find orphans" (local), "Generate joins", "Star schema tips" |
| Contextual explain | "Explain [table]?" button appears when a table is selected |
| Typing indicator | Three staggered bouncing dots while `isTyping = true` |
| Markdown renderer | Bold, inline code, fenced code blocks — inline `MarkdownText` (no react-markdown) |
| Error handling | 501 errors surface as assistant message "not yet implemented" |

## Frontend: Table Detail Panel

`components/canvas/TableDetailPanel.tsx` — per-table AI explain:

- "Explain with AI" button calls `explainTable(sessionId, table.name, schemaGraph)`
- 501 response shows: "AI explanation unavailable until Phase 4 (Groq integration)."
- Result is displayed in a collapsible section; does NOT persist to `aiStore`

## Frontend: SQL Modal

`components/canvas/SQLModal.tsx` — join SQL generation:

- Calls `generateJoinSQL` on mount
- Fallback: if 501, builds a simple `INNER JOIN` query locally from the relationship's column data
- The local fallback always succeeds; no empty states shown to the user

## Phase 4 Implementation Notes

When Phase 4 is implemented:
1. Wire `GroqClient.chat` with the Groq SDK
2. Update `/api/ai/query` to call `GroqClient.chat(system_prompt, user_message, session_id)`
3. Pass conversation history from the client in each request (backend is stateless)
4. Add rate-limit handling: catch `groq.RateLimitError`, log it, return `_fallback_response()`
5. Consider streaming: Groq supports SSE; the frontend does NOT currently have streaming support

## Not Yet Implemented

- Groq API integration (Phase 4 — `GroqClient.chat` raises `NotImplementedError`)
- Streaming responses (single-shot only)
- Server-side session persistence
- Conversation history passed from frontend to backend
- `react-markdown` / full GFM rendering (using inline `MarkdownText` to avoid ESM/Next.js 14 transpile complexity)
