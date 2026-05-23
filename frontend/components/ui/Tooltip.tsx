"use client";

import { type ReactNode, useState, useRef, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  delay?: number;
}

export default function Tooltip({ content, children, delay = 300 }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0, above: true });
  const triggerRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const computePos = useCallback(() => {
    if (!triggerRef.current) return { x: 0, y: 0, above: true };
    const rect = triggerRef.current.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top < 60 ? rect.bottom : rect.top,
      above: rect.top >= 60,
    };
  }, []);

  const handleMouseEnter = useCallback(() => {
    timerRef.current = setTimeout(() => {
      setPos(computePos());
      setVisible(true);
    }, delay);
  }, [delay, computePos]);

  const handleMouseLeave = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setVisible(false);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="inline-flex"
      >
        {children}
      </span>
      {visible &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{
              position: "fixed",
              left: pos.x,
              top: pos.above ? pos.y - 8 : pos.y + 8,
              transform: pos.above ? "translate(-50%, -100%)" : "translate(-50%, 0)",
              zIndex: 9999,
              pointerEvents: "none",
            }}
            className="px-2 py-1 rounded bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-xs whitespace-nowrap shadow-lg"
          >
            {content}
          </div>,
          document.body,
        )}
    </>
  );
}
