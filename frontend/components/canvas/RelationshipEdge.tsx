"use client";

import { memo, useState } from "react";
import {
  getBezierPath,
  EdgeLabelRenderer,
  type EdgeProps,
} from "reactflow";
import type { Relationship } from "@/lib/types";
import { useSchemaStore } from "@/store/schemaStore";
import { useUIStore } from "@/store/uiStore";

// Light-mode base colors
const EXPLICIT_LIGHT = "#6366f1"; // indigo-500
const INFERRED_LIGHT = "#f59e0b"; // amber-500
const LOW_CONF_LIGHT = "#ef4444"; // red-500

// Dark-mode brighter variants
const EXPLICIT_DARK = "#818cf8";  // indigo-400
const INFERRED_DARK = "#fbbf24";  // amber-400
const LOW_CONF_DARK = "#f87171";  // red-400

function edgeStyle(rel: Relationship, dark: boolean) {
  const EXPLICIT = dark ? EXPLICIT_DARK : EXPLICIT_LIGHT;
  const INFERRED = dark ? INFERRED_DARK : INFERRED_LIGHT;
  const LOW = dark ? LOW_CONF_DARK : LOW_CONF_LIGHT;

  if (!rel.inferred) return { color: EXPLICIT, dash: undefined };
  if (rel.confidence >= 0.6) return { color: INFERRED, dash: "6 3" };
  return { color: LOW, dash: "3 3" };
}

// Crow's foot: tip at (tx,ty), tines branch in direction (ax,ay) from tip.
function CrowFoot({
  tx, ty, ax, ay, pc, ps, color,
}: {
  tx: number; ty: number; ax: number; ay: number;
  pc: number; ps: number; color: string;
}) {
  const d = 11;
  const sp = 5;
  const bx = tx + ax * d;
  const by = ty + ay * d;
  return (
    <>
      <line x1={tx} y1={ty} x2={bx} y2={by} stroke={color} strokeWidth={1.5} />
      <line
        x1={tx} y1={ty}
        x2={tx + ax * d * 0.65 + pc * sp}
        y2={ty + ay * d * 0.65 + ps * sp}
        stroke={color} strokeWidth={1.5}
      />
      <line
        x1={tx} y1={ty}
        x2={tx + ax * d * 0.65 - pc * sp}
        y2={ty + ay * d * 0.65 - ps * sp}
        stroke={color} strokeWidth={1.5}
      />
      <line
        x1={bx + pc * 4} y1={by + ps * 4}
        x2={bx - pc * 4} y2={by - ps * 4}
        stroke={color} strokeWidth={1.5}
      />
    </>
  );
}

function SingleTick({
  tx, ty, ax, ay, offset, pc, ps, color,
}: {
  tx: number; ty: number; ax: number; ay: number;
  offset: number; pc: number; ps: number; color: string;
}) {
  const cx = tx + ax * offset;
  const cy = ty + ay * offset;
  return (
    <line
      x1={cx + pc * 5} y1={cy + ps * 5}
      x2={cx - pc * 5} y2={cy - ps * 5}
      stroke={color} strokeWidth={1.5}
    />
  );
}

function RelationshipEdge({
  id,
  sourceX, sourceY, sourcePosition,
  targetX, targetY, targetPosition,
  data,
  selected,
}: EdgeProps<Relationship>) {
  const [hovered, setHovered] = useState(false);
  const isHighlighted = useSchemaStore((s) =>
    s.highlightedRelationships.includes(id),
  );
  const darkMode = useUIStore((s) => s.darkMode);
  const openSQLModal = useUIStore((s) => s.openSQLModal);

  const rel = data!;
  const { color, dash } = edgeStyle(rel, darkMode);
  const strokeW = selected || isHighlighted ? 2.5 : 1.5;
  const opacity = isHighlighted || selected ? 1 : 0.65;

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition,
  });

  const angle = Math.atan2(targetY - sourceY, targetX - sourceX);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pc = Math.cos(angle + Math.PI / 2);
  const ps = Math.sin(angle + Math.PI / 2);

  const targetIsMany = rel.relationship_type !== "ONE_TO_ONE";
  const sourceIsMany = rel.relationship_type === "MANY_TO_MANY";

  const showTooltip = hovered || selected || isHighlighted;

  return (
    <>
      {/* Wider invisible hit area for easier hover */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="cursor-pointer"
      />

      {/* Visible edge path */}
      <path
        id={id}
        d={edgePath}
        fill="none"
        stroke={color}
        strokeWidth={strokeW}
        strokeDasharray={dash}
        opacity={opacity}
        className="react-flow__edge-path pointer-events-none"
      />

      {sourceIsMany ? (
        <CrowFoot tx={sourceX} ty={sourceY} ax={cos} ay={sin} pc={pc} ps={ps} color={color} />
      ) : (
        <SingleTick tx={sourceX} ty={sourceY} ax={cos} ay={sin} offset={8} pc={pc} ps={ps} color={color} />
      )}

      {targetIsMany ? (
        <CrowFoot tx={targetX} ty={targetY} ax={-cos} ay={-sin} pc={pc} ps={ps} color={color} />
      ) : (
        <SingleTick tx={targetX} ty={targetY} ax={-cos} ay={-sin} offset={8} pc={pc} ps={ps} color={color} />
      )}

      {showTooltip && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -100%) translate(${labelX}px,${labelY - 10}px)`,
              pointerEvents: "all",
            }}
            className="text-xs bg-gray-900 dark:bg-gray-800 text-white rounded-md shadow-lg whitespace-nowrap z-50 overflow-hidden nodrag nopan"
          >
            <div className="px-2.5 py-1.5">
              <span className="font-medium">
                {rel.relationship_type.replace(/_/g, " ")}
              </span>
              <span className="block text-gray-300 mt-0.5">
                {rel.source_table}.{rel.source_column} → {rel.target_table}.{rel.target_column}
              </span>
              {rel.inferred && (
                <span className="block text-gray-400">
                  confidence: {Math.round(rel.confidence * 100)}%
                </span>
              )}
            </div>
            <button
              onClick={() => openSQLModal(rel)}
              className="w-full text-left px-2.5 py-1 text-indigo-300 hover:bg-gray-700 dark:hover:bg-gray-700 border-t border-gray-700 transition-colors text-[11px] font-medium"
            >
              Generate SQL →
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export default memo(RelationshipEdge);
