"use client";

import { MiniMap as ReactFlowMiniMap } from "reactflow";
import { useUIStore } from "@/store/uiStore";

const NODE_COLORS: Record<string, string> = {
  fact: "#6366f1",
  dimension: "#10b981",
  bridge: "#f59e0b",
  staging: "#64748b",
  unknown: "#9ca3af",
};

export default function CanvasMiniMap() {
  const darkMode = useUIStore((s) => s.darkMode);

  return (
    <ReactFlowMiniMap
      nodeColor={(node) => {
        const tableType =
          (node.data as { table_type?: string })?.table_type ?? "unknown";
        return NODE_COLORS[tableType] ?? NODE_COLORS.unknown;
      }}
      maskColor={
        darkMode ? "rgba(17, 24, 39, 0.65)" : "rgba(255, 255, 255, 0.65)"
      }
      style={{ width: 160, height: 100 }}
      className={[
        "!rounded-lg !border !shadow-lg",
        darkMode
          ? "!bg-gray-900 !border-gray-700"
          : "!bg-white !border-gray-200",
      ].join(" ")}
    />
  );
}
