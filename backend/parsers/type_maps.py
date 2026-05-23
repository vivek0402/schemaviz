"""Shared SQL → ColumnType mapping used by DDL parser and DB connector."""
from models.schema_models import ColumnType

SQL_TYPE_MAP: dict[str, ColumnType] = {
    # INT family
    "INT": ColumnType.INT,
    "INT2": ColumnType.INT,
    "INT4": ColumnType.INT,
    "INT8": ColumnType.INT,
    "INTEGER": ColumnType.INT,
    "BIGINT": ColumnType.INT,
    "SMALLINT": ColumnType.INT,
    "TINYINT": ColumnType.INT,
    "SERIAL": ColumnType.INT,
    "BIGSERIAL": ColumnType.INT,
    "SMALLSERIAL": ColumnType.INT,
    # FLOAT family
    "FLOAT": ColumnType.FLOAT,
    "FLOAT4": ColumnType.FLOAT,
    "FLOAT8": ColumnType.FLOAT,
    "DOUBLE": ColumnType.FLOAT,
    "DOUBLE PRECISION": ColumnType.FLOAT,
    "REAL": ColumnType.FLOAT,
    "NUMERIC": ColumnType.FLOAT,
    "DECIMAL": ColumnType.FLOAT,
    "MONEY": ColumnType.FLOAT,
    # TEXT family
    "VARCHAR": ColumnType.TEXT,
    "NVARCHAR": ColumnType.TEXT,
    "TEXT": ColumnType.TEXT,
    "CHAR": ColumnType.TEXT,
    "BPCHAR": ColumnType.TEXT,
    "NCHAR": ColumnType.TEXT,
    "STRING": ColumnType.TEXT,
    "CLOB": ColumnType.TEXT,
    "CHARACTER VARYING": ColumnType.TEXT,
    "CHARACTER": ColumnType.TEXT,
    # BOOL family
    "BOOLEAN": ColumnType.BOOL,
    "BOOL": ColumnType.BOOL,
    "BIT": ColumnType.BOOL,
    # DATE
    "DATE": ColumnType.DATE,
    # TIMESTAMP family
    "TIMESTAMP": ColumnType.TIMESTAMP,
    "TIMESTAMPTZ": ColumnType.TIMESTAMP,
    "TIMESTAMP WITH TIME ZONE": ColumnType.TIMESTAMP,
    "TIMESTAMP WITHOUT TIME ZONE": ColumnType.TIMESTAMP,
    "DATETIME": ColumnType.TIMESTAMP,
    # JSON
    "JSON": ColumnType.JSON,
    "JSONB": ColumnType.JSON,
    # UUID
    "UUID": ColumnType.UUID,
    "UNIQUEIDENTIFIER": ColumnType.UUID,
}
