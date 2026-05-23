from __future__ import annotations

from typing import List

from models.schema_models import Column, Relationship, RelationshipType, Table

_FK_SUFFIXES = ["_id", "_key", "_fk", "_ref", "_code", "_num"]
_FACT_PREFIX = "fact_"
_DIM_PREFIX = "dim_"


class RelationshipEngine:
    """Infers relationships between tables using a 6-step pipeline.

    Step 1 — Explicit FK constraints          confidence=1.0, always on
    Step 2 — Naming-convention heuristics     confidence=0.75, opt-in (lessons.md rule #5)
    Step 3 — Shared column name inference     confidence=0.5,  always on
    Step 4 — Bridge table detection           confidence=0.85, always on
    Step 5 — Relationship-type resolution     embedded in steps 1–4
    Step 6 — Deduplication (highest confidence wins per source+col+target)

    Kept strictly separate from parser logic (lessons.md rule #1).
    """

    def __init__(self, use_naming_inference: bool = False) -> None:
        self.use_naming_inference = use_naming_inference

    def infer(self, tables: List[Table]) -> List[Relationship]:
        """Run the full inference pipeline. Mutates table_type on fact/dim/bridge tables."""
        if not tables:
            return []

        self._update_table_types(tables)

        all_rels: List[Relationship] = []

        # Step 1 — Explicit FKs
        step1 = self._step1_explicit_fks(tables)
        all_rels.extend(step1)

        known: set[tuple[str, str, str]] = {
            (r.source_table.lower(), r.source_column.lower(), r.target_table.lower())
            for r in step1
        }

        # Step 2 — Naming convention (opt-in)
        if self.use_naming_inference:
            step2 = self._step2_naming(tables, known)
            all_rels.extend(step2)
            for r in step2:
                known.add((r.source_table.lower(), r.source_column.lower(), r.target_table.lower()))

        # Step 3 — Shared column names
        step3 = self._step3_shared_columns(tables, known)
        all_rels.extend(step3)
        for r in step3:
            known.add((r.source_table.lower(), r.source_column.lower(), r.target_table.lower()))

        # Step 4 — Bridge table detection (uses all rels from steps 1–3)
        step4 = self._step4_bridge_detection(tables, all_rels)
        all_rels.extend(step4)

        # Step 6 — Deduplication
        return self._deduplicate(all_rels)

    # ── Step 1: Explicit FK constraints ───────────────────────────────────────

    def _step1_explicit_fks(self, tables: List[Table]) -> List[Relationship]:
        rels: List[Relationship] = []
        for table in tables:
            for col in table.columns:
                if not col.is_foreign_key or not col.references_table:
                    continue
                rel_type = (
                    RelationshipType.ONE_TO_ONE
                    if col.is_primary_key
                    else RelationshipType.ONE_TO_MANY
                )
                rels.append(Relationship(
                    source_table=table.name,
                    source_column=col.name,
                    target_table=col.references_table,
                    target_column=col.references_column or "id",
                    relationship_type=rel_type,
                    inferred=False,
                    confidence=1.0,
                ))
        return rels

    # ── Step 2: Naming-convention inference ───────────────────────────────────

    def _step2_naming(
        self, tables: List[Table], known: set[tuple[str, str, str]]
    ) -> List[Relationship]:
        table_by_name: dict[str, Table] = {t.name.lower(): t for t in tables}
        rels: List[Relationship] = []

        for table in tables:
            for col in table.columns:
                if col.is_foreign_key:
                    continue  # already captured in step 1

                suffix = next(
                    (s for s in _FK_SUFFIXES if col.name.lower().endswith(s)), None
                )
                if not suffix:
                    continue

                prefix = col.name[: -len(suffix)].lower()
                if not prefix:
                    continue

                target_table: Table | None = None
                for variant in self._name_variants(prefix):
                    candidate = table_by_name.get(variant)
                    if candidate and candidate.name.lower() != table.name.lower():
                        target_table = candidate
                        break

                if not target_table:
                    continue

                key = (table.name.lower(), col.name.lower(), target_table.name.lower())
                if key in known:
                    continue

                target_col = self._find_target_column(target_table, col.name)
                rels.append(Relationship(
                    source_table=table.name,
                    source_column=col.name,
                    target_table=target_table.name,
                    target_column=target_col,
                    relationship_type=RelationshipType.ONE_TO_MANY,
                    inferred=True,
                    confidence=0.75,
                ))

        return rels

    # ── Step 3: Shared column name inference ──────────────────────────────────

    def _step3_shared_columns(
        self, tables: List[Table], known: set[tuple[str, str, str]]
    ) -> List[Relationship]:
        col_index: dict[str, list[tuple[Table, Column]]] = {}
        for table in tables:
            for col in table.columns:
                col_index.setdefault(col.name.lower(), []).append((table, col))

        rels: List[Relationship] = []
        for occurrences in col_index.values():
            if len(occurrences) < 2:
                continue

            pk_occurrences = [(t, c) for t, c in occurrences if c.is_primary_key]
            non_pk_occurrences = [(t, c) for t, c in occurrences if not c.is_primary_key]

            for pk_tbl, pk_col in pk_occurrences:
                for fk_tbl, fk_col in non_pk_occurrences:
                    if pk_tbl.name == fk_tbl.name:
                        continue
                    key = (fk_tbl.name.lower(), fk_col.name.lower(), pk_tbl.name.lower())
                    if key in known:
                        continue
                    rels.append(Relationship(
                        source_table=fk_tbl.name,
                        source_column=fk_col.name,
                        target_table=pk_tbl.name,
                        target_column=pk_col.name,
                        relationship_type=RelationshipType.ONE_TO_MANY,
                        inferred=True,
                        confidence=0.5,
                    ))

        return rels

    # ── Step 4: Bridge table detection ────────────────────────────────────────

    def _step4_bridge_detection(
        self, tables: List[Table], existing_rels: List[Relationship]
    ) -> List[Relationship]:
        # Build effective FK view: declared FKs + inferred from steps 1–3
        effective_fks: dict[tuple[str, str], str] = {}
        for rel in existing_rels:
            effective_fks[
                (rel.source_table.lower(), rel.source_column.lower())
            ] = rel.target_table

        rels: List[Relationship] = []

        for table in tables:
            if len(table.columns) not in (2, 3):
                continue

            fk_cols: list[tuple[Column, str]] = []  # (col, ref_table_name)
            for col in table.columns:
                ref: str | None = None
                if col.is_foreign_key and col.references_table:
                    ref = col.references_table
                else:
                    ref = effective_fks.get((table.name.lower(), col.name.lower()))
                if ref:
                    fk_cols.append((col, ref))

            if len(fk_cols) < 2:
                continue

            # Require FKs to point to at least 2 distinct tables
            unique_targets = list(dict.fromkeys(ref.lower() for _, ref in fk_cols))
            if len(unique_targets) < 2:
                continue

            # Mark as bridge
            table.table_type = "bridge"

            # MANY_TO_MANY between the first two distinct target tables
            _, src_ref = fk_cols[0]
            _, tgt_ref = fk_cols[1]

            src_pk = self._get_pk_column(src_ref, tables)
            tgt_pk = self._get_pk_column(tgt_ref, tables)

            rels.append(Relationship(
                source_table=src_ref,
                source_column=src_pk or "id",
                target_table=tgt_ref,
                target_column=tgt_pk or "id",
                relationship_type=RelationshipType.MANY_TO_MANY,
                inferred=True,
                confidence=0.85,
            ))

        return rels

    # ── Step 6: Deduplication ─────────────────────────────────────────────────

    @staticmethod
    def _deduplicate(rels: List[Relationship]) -> List[Relationship]:
        best: dict[tuple[str, str, str], Relationship] = {}
        for rel in rels:
            key = (
                rel.source_table.lower(),
                rel.source_column.lower(),
                rel.target_table.lower(),
            )
            if key not in best or rel.confidence > best[key].confidence:
                best[key] = rel
        return list(best.values())

    # ── Helpers ───────────────────────────────────────────────────────────────

    @staticmethod
    def _update_table_types(tables: List[Table]) -> None:
        """Detect fact/dimension tables by name prefix — only for 'unknown' tables."""
        for table in tables:
            if table.table_type != "unknown":
                continue
            name_lower = table.name.lower()
            if name_lower.startswith(_FACT_PREFIX):
                table.table_type = "fact"
            elif name_lower.startswith(_DIM_PREFIX):
                table.table_type = "dimension"

    @staticmethod
    def _name_variants(name: str) -> list[str]:
        """Return singular and plural variants of a name prefix for fuzzy table matching."""
        variants = [name]
        # Plurals
        if name.endswith(("s", "sh", "ch", "x", "z")):
            variants.append(name + "es")
        elif name.endswith("y") and len(name) > 1 and name[-2] not in "aeiou":
            variants.append(name[:-1] + "ies")
        else:
            variants.append(name + "s")
        # Singulars
        if name.endswith("ies") and len(name) > 3:
            variants.append(name[:-3] + "y")
        if name.endswith("es") and len(name) > 2:
            variants.append(name[:-2])
        if name.endswith("s") and not name.endswith("ss") and len(name) > 1:
            variants.append(name[:-1])
        # Deduplicate preserving order
        return list(dict.fromkeys(variants))

    @staticmethod
    def _find_target_column(target_table: Table, source_col_name: str) -> str:
        """Find the best target column: exact name match → first PK → 'id'."""
        for col in target_table.columns:
            if col.name.lower() == source_col_name.lower():
                return col.name
        for col in target_table.columns:
            if col.is_primary_key:
                return col.name
        return "id"

    @staticmethod
    def _get_pk_column(table_name: str, tables: List[Table]) -> str | None:
        for t in tables:
            if t.name.lower() == table_name.lower():
                for col in t.columns:
                    if col.is_primary_key:
                        return col.name
        return None
