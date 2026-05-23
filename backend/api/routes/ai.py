from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ai.groq_client import GroqClient
from ai.prompts import SCHEMA_SYSTEM_PROMPT, build_schema_context

router = APIRouter()
_groq = GroqClient()


class HistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class AIQueryRequest(BaseModel):
    schema_id: str
    message: str
    session_id: str | None = None
    graph: dict | None = None        # full SchemaGraph for context
    history: list[HistoryMessage] = []  # prior turns for multi-turn continuity


class AIQueryResponse(BaseModel):
    reply: str
    session_id: str


@router.post("/query", response_model=AIQueryResponse)
async def query_ai(request: AIQueryRequest) -> AIQueryResponse:
    sid = request.session_id or str(uuid4())
    system = SCHEMA_SYSTEM_PROMPT
    if request.graph:
        system = f"{SCHEMA_SYSTEM_PROMPT}\n\n{build_schema_context(request.graph)}"
    history = [{"role": h.role, "content": h.content} for h in request.history]
    reply = await _groq.chat(system=system, user=request.message, history=history, session_id=sid)
    return AIQueryResponse(reply=reply, session_id=sid)


@router.post("/explain/{schema_id}")
async def explain_schema(schema_id: str) -> dict:
    # Schema persistence not yet implemented — explain-by-ID deferred
    raise HTTPException(status_code=501, detail="Not implemented")
