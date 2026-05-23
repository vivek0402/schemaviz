import groq
from config import settings


class GroqClient:
    """Wraps the Groq async API.

    Always provides a fallback when rate-limited (lessons.md rule #3).
    Returns a no-op message when GROQ_API_KEY is not set.
    """

    PRIMARY_MODEL = "llama3-70b-8192"
    FALLBACK_MODEL = "llama3-8b-8192"

    def __init__(self) -> None:
        self._client = (
            groq.AsyncGroq(api_key=settings.groq_api_key)
            if settings.groq_api_key
            else None
        )

    async def chat(
        self,
        system: str,
        user: str,
        history: list[dict] | None = None,
        session_id: str | None = None,
    ) -> str:
        if not self._client:
            return (
                "AI assistant is not configured. "
                "Set the GROQ_API_KEY environment variable to enable it."
            )

        messages: list[dict] = [{"role": "system", "content": system}]
        if history:
            messages.extend(history)
        messages.append({"role": "user", "content": user})

        try:
            return await self._call(self.PRIMARY_MODEL, messages)
        except groq.RateLimitError:
            try:
                return await self._call(self.FALLBACK_MODEL, messages)
            except groq.RateLimitError:
                return self._fallback_response()

    async def _call(self, model: str, messages: list[dict]) -> str:
        completion = await self._client.chat.completions.create(
            model=model,
            messages=messages,
            max_tokens=1024,
            temperature=0.3,
        )
        return completion.choices[0].message.content or ""

    def _fallback_response(self) -> str:
        return (
            "The AI assistant is temporarily unavailable due to rate limiting. "
            "Please try again in a moment."
        )
