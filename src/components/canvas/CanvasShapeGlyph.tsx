import React from "react";
import type { CanvasNodeShape } from "@/lib/canvas/canvasTypes";
import { buildCanvasShapeSvgSpec } from "@/lib/canvas/canvasShapes";

interface CanvasShapeGlyphProps {
  shape: CanvasNodeShape;
  className?: string;
}

/**
 * Renders a crisp 18x18 miniature vector preview of any Canvas shape
 * for toolbar pickers, shape switchers, and context menus.
 */
export const CanvasShapeGlyph = React.memo(function CanvasShapeGlyph({
  shape,
  className = "h-4 w-4 shrink-0",
}: CanvasShapeGlyphProps) {
  if (shape === "card") {
    return (
      <svg viewBox="0 0 18 18" className={className} fill="none" aria-hidden="true">
        <rect x="2" y="3.5" width="14" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
        <line x1="4.5" y1="7" x2="13.5" y2="7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="4.5" y1="10" x2="10.5" y2="10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }

  if (shape === "sticky") {
    return (
      <svg viewBox="0 0 18 18" className={className} fill="none" aria-hidden="true">
        <path
          d="M3 2.5H15V11.5L11.5 15H3V2.5Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M11.5 15V11.5H15" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    );
  }

  const w = 18;
  const h =
    shape === "pill"
      ? 12
      : shape === "rect" || shape === "parallelogram" || shape === "cloud"
      ? 13
      : 16;
  const spec = buildCanvasShapeSvgSpec(shape, w, h, 1.5);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} fill="none" aria-hidden="true">
      <path d={spec.outlinePath} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      {spec.detailPaths.map((d, idx) => (
        <path key={idx} d={d} stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      ))}
    </svg>
  );
});
