from __future__ import annotations

import csv
import io
from typing import List, Tuple

from models.schema_models import Column, ColumnType, Table
from parsers.base import BaseParser

REQUIRED_HEADERS = {"table_name", "column_name", "data_type"}

_BOOL_TRUE = {"true", "1", "yes", "t", "y"}
_BOOL_FALSE = {"false", "0", "no", "f", "n", ""}

# Aliases for types that don't map 1-to-1 with ColumnType enum values
_TYPE_ALIASES: dict[str, ColumnType] = {
    "INTEGER": ColumnType.INT,
    "BIGINT": ColumnType.INT,
    "SMALLINT": ColumnType.INT,
    "SERIAL": ColumnType.INT,
    "BIGSERIAL": ColumnType.INT,
    "VARCHAR": ColumnType.TEXT,
    "CHARACTER VARYING": ColumnType.TEXT,
    "CHAR": ColumnType.TEXT,
    "NVARCHAR": ColumnType.TEXT,
    "DECIMAL": ColumnType.FLOAT,
    "NUMERIC": ColumnType.FLOAT,
    "DOUBLE": ColumnType.FLOAT,
    "DOUBLE PRECISION": ColumnType.FLOAT,
    "REAL": ColumnType.FLOAT,
    "BOOLEAN": ColumnType.BOOL,
    "DATETIME": ColumnType.TIMESTAMP,
    "TIMESTAMPTZ": ColumnType.TIMESTAMP,
    "TIMESTAMP WITH TIME ZONE": ColumnType.TIMESTAMP,
    "TIMESTAMP WITHOUT TIME ZONE": ColumnType.TIMESTAMP,
    "JSONB": ColumnType.JSON,
    "UNIQUEIDENTIFIER": ColumnType.UUID,
}


class CSVParser(BaseParser):
    """Parses a CSV schema manifest into List[Table].

    The CSV is NOT raw data — it is a schema descriptor where each row
    describes one column. Multiple rows sharing the same table_name are
    grouped into a single Table.

    Required columns: table_name, column_name, data_type
    Optional columns: is_primary_key, is_foreign_key, references_table,
                      references_column

    Boolean fields accept: true/false, 1/0, yes/no (case-insensitive).
    A FK with no references_table is recorded as a parse error but the
    column is still included (with is_foreign_key=False).
    """

    def parse(self, source: str) -> List[Table]:
        """Parse CSV text. Silently drops validation errors."""
        tables, _ = self.parse_with_errors(source)
        return tables

    def parse_bytes(self, data: bytes) -> Tuple[List[Table], List[str]]:
        """Decode bytes (handling BOM) and delegate to parse_with_errors."""
        try:
            text = data.decode("utf-8-sig")  # strips UTF-8 BOM if present
        except UnicodeDecodeError:
            text = data.decode("latin-1")
        return self.parse_with_errors(text)

    def parse_with_errors(self, source: str) -> Tuple[List[Table], List[str]]:
        """Parse CSV text. Returns (tables, errors).

        Errors are validation warnings — the parse continues even when
        errors are encountered so callers get maximum partial output.
        """
        source = self.sanitize(source)
        if not source:
            return [], ["CSV content is empty"]

        reader = csv.DictReader(io.StringIO(source))

        if not reader.fieldnames:
            return [], ["CSV has no header row"]

        # Normalise header names to lowercase for comparison
        headers_lower = {h.strip().lower() for h in reader.fieldnames if h}
        missing = REQUIRED_HEADERS - headers_lower
        if missing:
            return [], [f"CSV missing required columns: {', '.join(sorted(missing))}"]

        errors: List[str] = []
        tables_dict: dict[str, list[Column]] = {}  # preserves insertion order

        for row_num, row in enumerate(reader, start=2):
            norm = {
                k.strip().lower(): (v or "").strip()
                for k, v in row.items()
                if k is not None
            }

            table_name = norm.get("table_name", "")
            col_name = norm.get("column_name", "")

            if not table_name:
                errors.append(f"Row {row_num}: missing table_name, skipping")
                continue
            if not col_name:
                errors.append(f"Row {row_num}: missing column_name in table '{table_name}', skipping")
                continue

            data_type = self._map_type(norm.get("data_type", "OTHER"))
            is_pk = self._parse_bool(norm.get("is_primary_key", ""), f"Row {row_num} is_primary_key", errors)
            is_fk_raw = self._parse_bool(norm.get("is_foreign_key", ""), f"Row {row_num} is_foreign_key", errors)
            ref_table = norm.get("references_table") or None
            ref_col = norm.get("references_column") or None

            is_fk = is_fk_raw
            if is_fk and not ref_table:
                errors.append(
                    f"Row {row_num}: column '{col_name}' has is_foreign_key=true "
                    f"but references_table is empty — FK ignored"
                )
                is_fk = False

            if table_name not in tables_dict:
                tables_dict[table_name] = []

            tables_dict[table_name].append(Column(
                name=col_name,
                data_type=data_type,
                is_primary_key=is_pk,
                is_foreign_key=is_fk,
                references_table=ref_table if is_fk else None,
                references_column=ref_col if is_fk else None,
                nullable=not is_pk,
            ))

        tables = [
            Table(name=name, schema_name="public", columns=cols)
            for name, cols in tables_dict.items()
        ]
        return tables, errors

    # ── Private helpers ────────────────────────────────────────────────────────

    @staticmethod
    def _map_type(type_str: str) -> ColumnType:
        t = type_str.upper().strip()
        # Try direct ColumnType enum match first (TEXT, INT, FLOAT, …)
        try:
            return ColumnType(t)
        except ValueError:
            pass
        return _TYPE_ALIASES.get(t, ColumnType.OTHER)

    @staticmethod
    def _parse_bool(value: str, context: str, errors: List[str]) -> bool:
        v = value.lower().strip()
        if v in _BOOL_TRUE:
            return True
        if v in _BOOL_FALSE:
            return False
        errors.append(f"{context}: unrecognised boolean '{value}', treating as false")
        return False
