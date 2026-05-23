from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from api.routes import health, schema, ai

app = FastAPI(
    title="Schema Visualization Assistant",
    version="0.1.0",
    description="Parse, infer, and visualize database schemas with AI assistance.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api/health", tags=["health"])
app.include_router(schema.router, prefix="/api/schema", tags=["schema"])
app.include_router(ai.router, prefix="/api/ai", tags=["ai"])


@app.get("/")
async def root() -> dict:
    return {"service": "Schema Visualization Assistant", "version": "0.1.0"}
