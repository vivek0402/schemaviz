import pytest
from httpx import AsyncClient, ASGITransport
from main import app


@pytest.mark.asyncio
async def test_health_check():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_root():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/")
    assert response.status_code == 200
    assert response.json()["service"] == "Schema Visualization Assistant"


@pytest.mark.asyncio
async def test_parse_ddl_returns_schema_graph():
    ddl = "CREATE TABLE users (id SERIAL PRIMARY KEY, email VARCHAR(255) NOT NULL);"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/schema/ddl", json={"ddl": ddl})
    assert response.status_code == 200
    body = response.json()
    assert "tables" in body
    assert len(body["tables"]) == 1
    assert body["tables"][0]["name"] == "users"


@pytest.mark.asyncio
async def test_parse_ddl_empty_returns_empty_graph():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/schema/ddl", json={"ddl": ""})
    assert response.status_code == 200
    assert response.json()["tables"] == []


@pytest.mark.asyncio
async def test_parse_ddl_infers_relationships():
    ddl = """
    CREATE TABLE customers (id SERIAL PRIMARY KEY, name TEXT);
    CREATE TABLE orders (id SERIAL PRIMARY KEY, customer_id INT REFERENCES customers(id));
    """
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/schema/ddl", json={"ddl": ddl})
    assert response.status_code == 200
    body = response.json()
    assert len(body["relationships"]) >= 1
    rel = body["relationships"][0]
    assert rel["source_table"] == "orders"
    assert rel["target_table"] == "customers"


@pytest.mark.asyncio
async def test_parse_ddl_layout_included():
    ddl = "CREATE TABLE widgets (id SERIAL PRIMARY KEY, name TEXT);"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/schema/ddl", json={"ddl": ddl})
    assert response.status_code == 200
    body = response.json()
    assert "layout" in body["metadata"]
    assert "widgets" in body["metadata"]["layout"]


@pytest.mark.asyncio
async def test_ai_query_returns_200_no_key():
    """Without GROQ_API_KEY the endpoint returns 200 with a 'not configured' message."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            "/api/ai/query",
            json={"schema_id": "abc", "message": "Explain this schema"},
        )
    assert response.status_code == 200
    body = response.json()
    assert "reply" in body and "session_id" in body
