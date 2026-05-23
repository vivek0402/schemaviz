from __future__ import annotations

import math
from typing import Dict, List

from models.schema_models import Relationship, SchemaGraph, Table

NodePosition = Dict[str, float]  # {"x": float, "y": float}

# Physics constants for the spring model
_REPULSION = 80_000.0   # Coulomb-like constant pushing all pairs apart
_SPRING_K = 0.03        # Hooke's constant pulling connected pairs together
_REST_LEN = 400.0       # Spring rest length in pixels
_DAMPING = 0.70         # Velocity multiplier per iteration (< 1 = energy loss)
_MAX_SPEED = 150.0      # Velocity cap to prevent explosion
_ITERATIONS = 100


def calculate_layout(
    tables: List[Table],
    relationships: List[Relationship],
) -> Dict[str, NodePosition]:
    """Force-directed layout returning {table_name: {x, y}}.

    Initialises fact tables (name starts with 'fact_') at the origin and
    dimension tables (name starts with 'dim_') in an outer ring so that the
    spring attractions from FK relationships pull them into a star topology.
    Other tables are arranged in a grid offset from the main cluster.

    Node positions are computed entirely server-side and returned to the
    frontend — they must never be recalculated inline in React (lessons.md #2).
    """
    if not tables:
        return {}
    if len(tables) == 1:
        return {tables[0].name: {"x": 0.0, "y": 0.0}}

    fact_tables = [t for t in tables if t.name.lower().startswith("fact_")]
    dim_tables = [t for t in tables if t.name.lower().startswith("dim_")]
    other_tables = [
        t for t in tables if t not in fact_tables and t not in dim_tables
    ]

    positions: dict[str, NodePosition] = {}
    velocities: dict[str, NodePosition] = {}

    # Fact tables: single table → origin; multiple → small cluster
    fact_radius = 0.0 if len(fact_tables) == 1 else 120.0 * len(fact_tables)
    _place_ring(fact_tables, fact_radius, positions, velocities)

    # Dimension tables: outer ring at 600 px
    _place_ring(dim_tables, 600.0, positions, velocities)

    # Other tables: grid further right to avoid overlap
    grid_cols = max(1, math.ceil(math.sqrt(max(len(other_tables), 1))))
    x_offset = 1000.0
    for i, t in enumerate(other_tables):
        col = i % grid_cols
        row = i // grid_cols
        positions[t.name] = {
            "x": x_offset + col * 400.0,
            "y": (row - len(other_tables) / 2.0) * 350.0,
        }
        velocities[t.name] = {"x": 0.0, "y": 0.0}

    # Build adjacency pairs for spring attraction (deduplicate via frozenset)
    spring_pairs: set[frozenset[str]] = set()
    for rel in relationships:
        if rel.source_table in positions and rel.target_table in positions:
            spring_pairs.add(frozenset([rel.source_table, rel.target_table]))

    names = list(positions.keys())

    # ── Physics loop ──────────────────────────────────────────────────────────
    for _ in range(_ITERATIONS):
        forces: dict[str, NodePosition] = {n: {"x": 0.0, "y": 0.0} for n in names}

        # Repulsion: O(n²) Coulomb-like force between every pair
        for i in range(len(names)):
            for j in range(i + 1, len(names)):
                a, b = names[i], names[j]
                dx = positions[a]["x"] - positions[b]["x"]
                dy = positions[a]["y"] - positions[b]["y"]
                dist_sq = max(dx * dx + dy * dy, 1.0)
                dist = math.sqrt(dist_sq)
                mag = _REPULSION / dist_sq
                fx = mag * dx / dist
                fy = mag * dy / dist
                forces[a]["x"] += fx
                forces[a]["y"] += fy
                forces[b]["x"] -= fx
                forces[b]["y"] -= fy

        # Attraction: Hooke's law along spring edges
        for pair in spring_pairs:
            a, b = tuple(pair)
            dx = positions[b]["x"] - positions[a]["x"]
            dy = positions[b]["y"] - positions[a]["y"]
            dist = max(math.sqrt(dx * dx + dy * dy), 1.0)
            mag = _SPRING_K * (dist - _REST_LEN)
            fx = mag * dx / dist
            fy = mag * dy / dist
            forces[a]["x"] += fx
            forces[a]["y"] += fy
            forces[b]["x"] -= fx
            forces[b]["y"] -= fy

        # Integrate: apply damped velocity to positions
        for n in names:
            vx = (velocities[n]["x"] + forces[n]["x"]) * _DAMPING
            vy = (velocities[n]["y"] + forces[n]["y"]) * _DAMPING
            speed = math.sqrt(vx * vx + vy * vy)
            if speed > _MAX_SPEED:
                vx = vx / speed * _MAX_SPEED
                vy = vy / speed * _MAX_SPEED
            velocities[n]["x"] = vx
            velocities[n]["y"] = vy
            positions[n]["x"] += vx
            positions[n]["y"] += vy

    return positions


def _place_ring(
    subset: List[Table],
    radius: float,
    positions: dict,
    velocities: dict,
) -> None:
    """Arrange tables evenly on a circle of the given radius."""
    n = len(subset)
    if n == 0:
        return
    for i, t in enumerate(subset):
        angle = 2.0 * math.pi * i / n if n > 1 else 0.0
        positions[t.name] = {
            "x": radius * math.cos(angle),
            "y": radius * math.sin(angle),
        }
        velocities[t.name] = {"x": 0.0, "y": 0.0}


class LayoutEngine:
    """Server-side layout engine.

    Positions are returned to the frontend via API — they must never be
    calculated inline in the React component tree (lessons.md #2).
    """

    def calculate(self, graph: SchemaGraph) -> Dict[str, NodePosition]:
        """Returns table_name → {x, y} for all tables in the graph."""
        return calculate_layout(graph.tables, graph.relationships)

    def calculate_for_tables(
        self,
        tables: List[Table],
        relationships: List[Relationship],
    ) -> Dict[str, NodePosition]:
        return calculate_layout(tables, relationships)
