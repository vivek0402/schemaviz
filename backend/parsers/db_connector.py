from __future__ import annotations

from dataclasses import dataclass
from typing import List

from sqlalchemy import create_engine, text

from models.schema_models import Column, ColumnType, Table
from parsers.base import BaseParser
from parsers.type_maps import SQL_TYPE_MAP

# PostgreSQL returns verbose type names from information_schema;
# supplement SQL_TYPE_MAP with those spellings.
_PG_EXTRA: dict[str, ColumnType] = {
    "CHARACTER VARYING": ColumnType.TEXT,
    "CHARACTER": ColumnType.TEXT,
    "DOUBLE PRECISION": ColumnType.FLOAT,
    "TIMESTAMP WITH TIME ZONE": ColumnType.TIMESTAMP,
    "TIMESTAMP WITHOUT TIME ZONE": ColumnType.TIMESTAMP,
    "USER-DEFINED": ColumnType.OTHER,
    "ARRAY": ColumnType.OTHER,
}
_PG_TYPE_MAP = {**SQL_TYPE_MAP, **_PG_EXTRA}

_SUPPORTED_DIALECTS = {"postgres", "postgresql"}


@dataclass
class DBConnectionParams:
    db_type: str
    host: str
    port: int
    user: str
    password: str
    database: str
    schema_name: str = "public"

    def to_dsn(self) -> str:
        return (
            f"postgresql://{self.user}:{self.password}"
            f"@{self.host}:{self.port}/{self.database}"
        )


class DBConnector(BaseParser):
    """Introspects a live PostgreSQL database via information_schema queries.

    Only PostgreSQL is supported in Phase 2. MySQL and SQLite are
    documented as not yet implemented.

    `parse(dsn)` accepts a DSN string (postgresql://…).
    `introspect(params)` accepts structured connection parameters.
    """

    def parse(self, source: str) -> List[Table]:
        """Parse a PostgreSQL DSN string into a list of Tables."""
        source = self.sanitize(source)
        if not (source.startswith("postgresql://") or source.startswith("postgres://")):
            raise ValueError(
                "Only PostgreSQL DSNs are supported (postgresql://user:pass@host:port/db)"
            )
        return self._introspect_postgres(source, "public")

    def introspect(self, params: DBConnectionParams) -> List[Table]:
        """Introspect a database using structured connection parameters."""
        if params.db_type.lower() not in _SUPPORTED_DIALECTS:
            raise ValueError(
                f"Unsupported database type: '{params.db_type}'. "
                f"Only 'postgres' / 'postgresql' is supported in Phase 2."
            )
        return self._introspect_postgres(params.to_dsn(), params.schema_name)

    # ── Private helpers ────────────────────────────────────────────────────────

    def _introspect_postgres(self, dsn: str, schema_name: str) -> List[Table]:
        engine = create_engine(dsn, pool_pre_ping=True)
        try:
            with engine.connect() as conn:
                col_rows = conn.execute(
                    text("""
                        SELECT
                            c.table_name,
                            c.column_name,
                            c.data_type,
                            c.is_nullable,
                            c.column_default
                        FROM information_schema.columns c
                        WHERE c.table_schema = :schema
                          AND c.table_name NOT LIKE 'pg_%'
                        ORDER BY c.table_name, c.ordinal_position
                    """),
                    {"schema": schema_name},
                ).fetchall()

                pk_rows = conn.execute(
                    text("""
                        SELECT kcu.table_name, kcu.column_name
                        FROM information_schema.table_constraints tc
                        JOIN information_schema.key_column_usage kcu
                          ON tc.constraint_name = kcu.constraint_name
                         AND tc.table_schema   = kcu.table_schema
                        WHERE tc.constraint_type = 'PRIMARY KEY'
                          AND tc.table_schema = :schema
                    """),
                    {"schema": schema_name},
                ).fetchall()

                fk_rows = conn.execute(
                    text("""
                        SELECT
                            tc.table_name,
                            kcu.column_name,
                            ccu.table_name  AS references_table,
                            ccu.column_name AS references_column
                        FROM information_schema.table_constraints AS tc
                        JOIN information_schema.key_column_usage AS kcu
                          ON tc.constraint_name = kcu.constraint_name
                         AND tc.table_schema    = kcu.table_schema
                        JOIN information_schema.constraint_column_usage AS ccu
                          ON ccu.constraint_name = tc.constraint_name
                         AND ccu.table_schema    = tc.table_schema
                        WHERE tc.constraint_type = 'FOREIGN KEY'
                          AND tc.table_schema = :schema
                    """),
                    {"schema": schema_name},
                ).fetchall()
        finally:
            engine.dispose()

        # Build lookup sets
        pk_set: set[tuple[str, str]] = {
            (r.table_name, r.column_name) for r in pk_rows
        }
        fk_map: dict[tuple[str, str], tuple[str, str]] = {
            (r.table_name, r.column_name): (r.references_table, r.references_column)
            for r in fk_rows
        }

        # Group columns by table (preserving order)
        tables_cols: dict[str, list] = {}
        for row in col_rows:
            tables_cols.setdefault(row.table_name, []).append(row)

        tables: List[Table] = []
        for table_name, rows in tables_cols.items():
            columns: List[Column] = []
            for row in rows:
                is_pk = (table_name, row.column_name) in pk_set
                ref = fk_map.get((table_name, row.column_name))
                columns.append(Column(
                    name=row.column_name,
                    data_type=self._map_pg_type(row.data_type),
                    is_primary_key=is_pk,
                    is_foreign_key=ref is not None,
                    references_table=ref[0] if ref else None,
                    references_column=ref[1] if ref else None,
                    nullable=(row.is_nullable.upper() == "YES"),
                    default_value=row.column_default,
                ))
            tables.append(Table(
                name=table_name,
                schema_name=schema_name,
                columns=columns,
            ))

        return tables

    @staticmethod
    def _map_pg_type(pg_type: str) -> ColumnType:
        t = pg_type.upper().strip()
        return _PG_TYPE_MAP.get(t, ColumnType.OTHER)
