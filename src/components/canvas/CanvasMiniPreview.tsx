import React, { useMemo } from "react";
import { parseCanvasDocument } from "@/lib/canvas/canvasSchema";
import {
  buildPressureStrokeOutline,
  buildPressureStrokeSvgPath,
  computeContentBounds,
  computeEdgeGeometry,
  getNodeAnchorPoint,
  hasStrokePressureData,
  resolveAutoEdgeSides,
  resolveCanvasColorToken,
} from "@/lib/canvas/canvasGeometry";
import { useTranslation } from "@/hooks/useTranslation";

interface CanvasMiniPreviewProps {
  content: string;
  isDark: boolean;
}

export const CanvasMiniPreview: React.FC<CanvasMiniPreviewProps> = ({ content, isDark }) => {
  const { t } = useTranslation();

  const { nodes, edges, strokes } = useMemo(() => {
    const parsedDoc = parseCanvasDocument(content || "").doc;
    return {
      nodes: parsedDoc.nodes || [],
      edges: parsedDoc.edges || [],
      strokes: parsedDoc.luno?.strokes || [],
    };
  }, [content]);

  const viewBoxData = useMemo(() => {
    const bounds = computeContentBounds(nodes, strokes);
    if (!bounds) return null;
    const pad = 28;
    return {
      x: bounds.x - pad,
      y: bounds.y - pad,
      width: Math.max(80, bounds.width + pad * 2),
      height: Math.max(60, bounds.height + pad * 2),
    };
  }, [nodes, strokes]);

  const nodeMap = useMemo(() => {
    const m = new Map(nodes.map((n) => [n.id, n]));
    return m;
  }, [nodes]);

  if (!viewBoxData || (nodes.length === 0 && strokes.length === 0)) {
    return (
      <div
        data-canvas-mini-preview="true"
        className="flex h-full w-full items-center justify-center rounded-xl bg-muted/25 px-3 text-center text-[11px] text-muted-foreground"
      >
        {t("canvas.emptyCanvasPreview")}
      </div>
    );
  }

  return (
    <div
      data-canvas-mini-preview="true"
      className="relative h-full w-full overflow-hidden rounded-xl bg-muted/25 border border-border/40"
    >
      <svg
        viewBox={`${viewBoxData.x} ${viewBoxData.y} ${viewBoxData.width} ${viewBoxData.height}`}
        className="h-full w-full select-none"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Groups first */}
        {nodes
          .filter((n) => n.type === "group")
          .map((n) => {
            const palette = resolveCanvasColorToken(n.color, isDark);
            return (
              <rect
                key={n.id}
                x={n.x}
                y={n.y}
                width={n.width}
                height={n.height}
                rx={12}
                fill={palette?.surface || "hsl(var(--muted) / 0.45)"}
                stroke={palette?.border || "hsl(var(--border))"}
                strokeWidth={Math.max(2, viewBoxData.width * 0.004)}
                strokeDasharray="8 6"
              />
            );
          })}

        {/* Edges */}
        {edges.map((edge) => {
          const fromNode = nodeMap.get(edge.fromNode);
          const toNode = nodeMap.get(edge.toNode);
          if (!fromNode || !toNode) return null;
          const { fromSide, toSide } = resolveAutoEdgeSides(
            fromNode,
            toNode,
            edge.fromSide,
            edge.toSide
          );
          const fromPt = getNodeAnchorPoint(fromNode, fromSide);
          const toPt = getNodeAnchorPoint(toNode, toSide);
          const geom = computeEdgeGeometry(fromPt, fromSide, toPt, toSide, edge.style || "bezier");
          const colorToken = resolveCanvasColorToken(edge.color, isDark);
          const strokeColor = colorToken?.accent || "hsl(var(--muted-foreground))";
          return (
            <path
              key={edge.id}
              d={geom.path}
              fill="none"
              stroke={strokeColor}
              strokeOpacity={0.7}
              strokeWidth={Math.max(2, viewBoxData.width * 0.0035)}
              strokeLinecap="round"
            />
          );
        })}

        {/* Cards */}
        {nodes
          .filter((n) => n.type !== "group")
          .map((n) => {
            const palette = resolveCanvasColorToken(n.color, isDark);
            const rawLabel =
              n.type === "text"
                ? n.text
                : n.type === "file"
                ? n.file.split("/").pop() || n.file
                : n.title || n.url;
            const snippet = (rawLabel || "").replace(/^#+\s*/gm, "").trim().slice(0, 26);
            return (
              <g key={n.id}>
                <rect
                  x={n.x}
                  y={n.y}
                  width={n.width}
                  height={n.height}
                  rx={n.shape === "pill" ? Math.min(n.height / 2, 48) : 12}
                  fill={
                    palette?.surface ||
                    (n.shape === "sticky" ? "var(--canvas-sticky-bg, hsl(var(--card)))" : "hsl(var(--card))")
                  }
                  stroke={palette?.border || "hsl(var(--border))"}
                  strokeWidth={Math.max(2, viewBoxData.width * 0.004)}
                />
                {snippet && viewBoxData.width < 3200 && (
                  <text
                    x={n.x + 14}
                    y={n.y + Math.min(n.height * 0.52, 28)}
                    fill="hsl(var(--foreground))"
                    fontSize={Math.max(12, Math.min(20, viewBoxData.width * 0.024))}
                    opacity={0.78}
                  >
                    {snippet}
                  </text>
                )}
              </g>
            );
          })}

        {/* Freehand strokes & drawn vector shapes */}
        {strokes.map((st) => {
          if (st.points.length < 2) return null;
          const strokeCol = resolveCanvasColorToken(st.color, isDark)?.accent || "hsl(var(--primary))";
          if (st.tool === "rectangle" || st.tool === "circle") {
            const x = Math.min(st.points[0].x, st.points[1].x);
            const y = Math.min(st.points[0].y, st.points[1].y);
            const w = Math.max(2, Math.abs(st.points[1].x - st.points[0].x));
            const h = Math.max(2, Math.abs(st.points[1].y - st.points[0].y));
            const cx = x + w / 2;
            const cy = y + h / 2;
            const hasFill = Boolean(st.fillColor && st.fillColor !== "none");
            const fillCol = hasFill
              ? resolveCanvasColorToken(st.fillColor || undefined, isDark)?.accent || st.fillColor!
              : "none";
            const fillOp = hasFill ? Math.max(0.05, Math.min(1, (st.fillOpacity ?? 100) / 100)) : 0;
            const transform = st.rotation ? `rotate(${st.rotation} ${cx} ${cy})` : undefined;
            return st.tool === "rectangle" ? (
              <rect
                key={st.id}
                x={x}
                y={y}
                width={w}
                height={h}
                fill={fillCol}
                fillOpacity={fillOp}
                stroke={st.noStroke ? "none" : strokeCol}
                strokeWidth={Math.max(2, st.width)}
                transform={transform}
              />
            ) : (
              <ellipse
                key={st.id}
                cx={cx}
                cy={cy}
                rx={w / 2}
                ry={h / 2}
                fill={fillCol}
                fillOpacity={fillOp}
                stroke={st.noStroke ? "none" : strokeCol}
                strokeWidth={Math.max(2, st.width)}
                transform={transform}
              />
            );
          }
          if (hasStrokePressureData(st)) {
            const outline = buildPressureStrokeOutline(st.points, Math.max(2, st.width));
            const outlinePath = buildPressureStrokeSvgPath(outline);
            if (outlinePath) {
              return (
                <path
                  key={st.id}
                  d={outlinePath}
                  fill={strokeCol}
                  fillOpacity={st.opacity ?? 0.85}
                  stroke="none"
                />
              );
            }
          }
          const d = st.points
            .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
            .join(" ");
          return (
            <path
              key={st.id}
              d={d}
              fill="none"
              stroke={strokeCol}
              strokeOpacity={st.opacity ?? 0.85}
              strokeWidth={Math.max(2, st.width)}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
      </svg>

      <div className="pointer-events-none absolute bottom-1.5 right-2 rounded-full border border-border/60 bg-background/85 px-2 py-0.5 text-[10px] font-medium text-muted-foreground shadow-sm backdrop-blur-sm tabular-nums">
        {t("canvas.summarySnippet", { nodes: nodes.length, edges: edges.length })}
      </div>
    </div>
  );
};
