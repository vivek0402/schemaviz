from fastapi import APIRouter, HTTPException, UploadFile, File
from pydantic import BaseModel

from models.schema_models import SchemaGraph
from parsers.ddl_parser import DDLParser
from parsers.csv_parser import CSVParser
from parsers.db_connector import DBConnector, DBConnectionParams
from inference.relationship_engine import RelationshipEngine
from inference.layout_engine import calculate_layout

router = APIRouter()


class DDLRequest(BaseModel):
    ddl: str
    use_naming_inference: bool = False


class DBConnectRequest(BaseModel):
    db_type: str = "postgres"
    host: str
    port: int = 5432
    user: str
    password: str
    database: str
    schema_name: str = "public"
    use_naming_inference: bool = False


def _build_graph(
    name: str,
    tables: list,
    use_naming_inference: bool = False,
    metadata: dict | None = None,
) -> SchemaGraph:
    """Parse → infer relationships → compute layout → assemble SchemaGraph."""
    engine = RelationshipEngine(use_naming_inference=use_naming_inference)
    relationships = engine.infer(tables)
    layout = calculate_layout(tables, relationships)
    return SchemaGraph(
        name=name,
        tables=tables,
        relationships=relationships,
        metadata={**(metadata or {}), "layout": layout},
    )


@router.post("/ddl", response_model=SchemaGraph)
async def parse_ddl(request: DDLRequest) -> SchemaGraph:
    """Parse a SQL DDL string, infer relationships, and return a SchemaGraph."""
    parser = DDLParser()
    try:
        tables = parser.parse(request.ddl)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    return _build_graph(
        name="Parsed DDL Schema",
        tables=tables,
        use_naming_inference=request.use_naming_inference,
    )


@router.post("/csv", response_model=SchemaGraph)
async def parse_csv(file: UploadFile = File(...)) -> SchemaGraph:
    """Parse an uploaded CSV schema manifest, infer relationships, return SchemaGraph."""
    if file.content_type not in ("text/csv", "application/csv", "text/plain") and not (
        file.filename and file.filename.endswith(".csv")
    ):
        raise HTTPException(status_code=422, detail="Only CSV files are accepted")

    data = await file.read()
    parser = CSVParser()
    tables, errors = parser.parse_bytes(data)

    if not tables and errors:
        raise HTTPException(status_code=422, detail={"errors": errors})

    return _build_graph(
        name=file.filename or "Uploaded CSV Schema",
        tables=tables,
        metadata={"parse_warnings": errors} if errors else None,
    )


@router.post("/connect", response_model=SchemaGraph)
async def connect_db(request: DBConnectRequest) -> SchemaGraph:
    """Introspect a live PostgreSQL database, infer relationships, return SchemaGraph."""
    connector = DBConnector()
    params = DBConnectionParams(
        db_type=request.db_type,
        host=request.host,
        port=request.port,
        user=request.user,
        password=request.password,
        database=request.database,
        schema_name=request.schema_name,
    )
    try:
        tables = connector.introspect(params)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Database connection failed: {exc}",
        )

    return _build_graph(
        name=f"{request.database} ({request.schema_name})",
        tables=tables,
        use_naming_inference=request.use_naming_inference,
    )


@router.get("/{schema_id}", response_model=SchemaGraph)
async def get_schema(schema_id: str) -> SchemaGraph:
    # TODO: Phase 2 persistence — fetch from SchemaRecord table
    raise HTTPException(status_code=501, detail="Schema persistence not yet implemented")
