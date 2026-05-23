from __future__ import annotations

from typing import List

import sqlglot
import sqlglot.expressions as exp

from models.schema_models import Column, ColumnType, Table
from parsers.base import BaseParser
from parsers.type_maps import SQL_TYPE_MAP


class DDLParser(BaseParser):
    """Parses SQL DDL (CREATE TABLE + ALTER TABLE) into List[Table].

    Uses sqlglot for AST-level parsing to handle dialect differences
    reliably. Input is sanitized before parsing (lessons.md rule #4).

    Explicit FK constraints are extracted here.
    Naming-convention FK inference is NOT performed — that is the
    inference engine's job (lessons.md rule #5).
    """

    def parse(self, source: str) -> List[Table]:
        ddl = self.sanitize(source)
        if not ddl:
            return []

        # table_map preserves insertion order and allows ALTER TABLE
        # patches to update already-parsed tables.
        table_map: dict[str, Table] = {}

        try:
            statements = sqlglot.parse(ddl, error_level=sqlglot.ErrorLevel.WARN)
        except Exception as exc:
            raise ValueError(f"DDL parse error: {exc}") from exc

        for stmt in statements:
            if stmt is None:
                continue
            if isinstance(stmt, exp.Create) and str(stmt.kind).upper() == "TABLE":
                table = self._extract_table(stmt)
                if table:
                    table_map[table.name.lower()] = table
            elif isinstance(stmt, exp.AlterTable):
                self._apply_alter(stmt, table_map)

        return list(table_map.values())

    # ── Private helpers ────────────────────────────────────────────────────────

    def _extract_table(self, stmt: exp.Create) -> Table | None:
        this = stmt.this  # Schema(Table, [col_defs…]) or bare Table

        if isinstance(this, exp.Schema):
            table_ref = this.this
            col_defs: list = list(this.expressions)
        elif isinstance(this, exp.Table):
            table_ref = this
            col_defs = []
        else:
            return None

        if not isinstance(table_ref, exp.Table):
            return None

        table_name = table_ref.name
        db_node = table_ref.args.get("db")
        schema_name = (
            db_node.name if isinstance(db_node, exp.Identifier)
            else (str(db_node) if db_node else "public")
        )

        # First pass — collect table-level PK and FK constraints
        pk_cols: set[str] = set()
        fk_map: dict[str, tuple[str, str]] = {}  # col_lower → (ref_table, ref_col)

        for expr in col_defs:
            # Named constraints: CONSTRAINT pk_name PRIMARY KEY (…)
            # sqlglot puts the inner expressions in a list under `expressions`,
            # not under `kind`, so we flatten both the anonymous and named cases.
            candidates = (
                list(expr.expressions)  # Constraint(this=name, expressions=[PrimaryKey(…)])
                if isinstance(expr, exp.Constraint)
                else [expr]
            )

            for inner in candidates:
                if isinstance(inner, exp.PrimaryKey):
                    for col_expr in inner.expressions:
                        pk_cols.add(col_expr.name.lower())
                elif isinstance(inner, exp.ForeignKey):
                    from_names = [c.name for c in inner.expressions]
                    ref = inner.args.get("reference")
                    if isinstance(ref, exp.Reference):
                        ref_tbl = self._ref_table_name(ref.this)
                        ref_col = ref.expressions[0].name if ref.expressions else "id"
                        if ref_tbl:
                            for fn in from_names:
                                fk_map[fn.lower()] = (ref_tbl, ref_col)

        # Second pass — build Column objects from ColumnDef nodes
        columns: List[Column] = []
        for expr in col_defs:
            if not isinstance(expr, exp.ColumnDef):
                continue

            col_name: str = expr.name
            data_type = self._map_type(expr.args.get("kind"))

            is_pk = col_name.lower() in pk_cols
            nullable = True
            default_value: str | None = None
            is_fk = col_name.lower() in fk_map
            ref_table = fk_map[col_name.lower()][0] if is_fk else None
            ref_col = fk_map[col_name.lower()][1] if is_fk else None

            for constraint in expr.args.get("constraints") or []:
                kind = constraint.args.get("kind")
                if isinstance(kind, exp.PrimaryKeyColumnConstraint):
                    is_pk = True
                elif isinstance(kind, exp.NotNullColumnConstraint):
                    nullable = False
                elif isinstance(kind, exp.DefaultColumnConstraint):
                    default_value = kind.this.sql() if kind.this else None
                elif isinstance(kind, exp.Reference):
                    # Inline REFERENCES clause: col INT REFERENCES other(id)
                    is_fk = True
                    ref_table = self._ref_table_name(kind.this)
                    ref_col = kind.expressions[0].name if kind.expressions else "id"

            # PK columns are implicitly NOT NULL
            if is_pk:
                nullable = False

            columns.append(Column(
                name=col_name,
                data_type=data_type,
                is_primary_key=is_pk,
                is_foreign_key=is_fk,
                references_table=ref_table,
                references_column=ref_col,
                nullable=nullable,
                default_value=default_value,
            ))

        return Table(name=table_name, schema_name=schema_name, columns=columns)

    def _apply_alter(self, stmt: exp.AlterTable, table_map: dict[str, Table]) -> None:
        """Apply ALTER TABLE … ADD CONSTRAINT … FOREIGN KEY to already-parsed tables."""
        if not stmt.this:
            return
        target = stmt.this.name.lower()
        if target not in table_map:
            return

        fk_updates: dict[str, tuple[str, str]] = {}
        for fk in stmt.find_all(exp.ForeignKey):
            from_names = [c.name for c in fk.expressions]
            ref = fk.args.get("reference")
            if isinstance(ref, exp.Reference):
                ref_tbl = self._ref_table_name(ref.this)
                ref_col = ref.expressions[0].name if ref.expressions else "id"
                if ref_tbl:
                    for fn in from_names:
                        fk_updates[fn.lower()] = (ref_tbl, ref_col)

        if not fk_updates:
            return

        table = table_map[target]
        new_columns = [
            col.model_copy(update={
                "is_foreign_key": True,
                "references_table": fk_updates[col.name.lower()][0],
                "references_column": fk_updates[col.name.lower()][1],
            })
            if col.name.lower() in fk_updates else col
            for col in table.columns
        ]
        table_map[target] = table.model_copy(update={"columns": new_columns})

    def _map_type(self, dtype_expr) -> ColumnType:
        if not isinstance(dtype_expr, exp.DataType):
            return ColumnType.OTHER
        # DataType.Type is an enum; derive the string from the SQL representation
        # so we don't depend on internal enum spellings across sqlglot versions.
        type_str = dtype_expr.sql().split("(")[0].strip().upper()
        return SQL_TYPE_MAP.get(type_str, ColumnType.OTHER)

    @staticmethod
    def _ref_table_name(node) -> str | None:
        """Extract the table name from a Reference's `this` node (Table or Schema)."""
        if isinstance(node, exp.Table):
            return node.name
        if isinstance(node, exp.Schema):
            inner = node.this
            return inner.name if isinstance(inner, exp.Table) else None
        return None
