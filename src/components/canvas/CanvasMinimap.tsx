import React, { useMemo } from "react";
import type { CanvasNode, CanvasViewport } from "@/lib/canvas/canvasTypes";
import { computeContentBounds, resolveCanvasColorToken } from "@/lib/canvas/canvasGeometry";
import { buildCanvasShapeSvgSpec, isVectorCanvasShape } from "@/lib/canvas/canvasShapes";

interface CanvasMinimapProps {
  nodes: CanvasNode[];
  viewport: CanvasViewport;
  containerSize: { width: number; height: number };
  isDark: boolean;
  open: boolean;
  onPanToWorld: (worldX: number, worldY: number) => void;
}

/**
 * Clean corner overview window for Canvas when toggled on in the bottom status bar,
 * adhering to Luno Note's [data-floating-window="true"] surface styling.
 */
export const CanvasMinimap = React.memo(function CanvasMinimap({
  nodes,
  viewport,
  containerSize,
  isDark,
  open,
  onPanToWorld,
}: CanvasMinimapProps) {
  const pad = 5;
  const mapW = 166;
  const safeRatio =
    containerSize.width > 100 && containerSize.height > 100
      ? containerSize.height / containerSize.width
      : 10 / 16;
  const mapH = Math.min(130, Math.max(76, Math.round((mapW - pad * 2) * safeRatio) + pad * 2));

  const minimapGeometry = useMemo(() => {
    const viewWorld = {
      x: -viewport.x / viewport.zoom,
      y: -viewport.y / viewport.zoom,
      width: Math.max(100, containerSize.width / viewport.zoom),
      height: Math.max(100, containerSize.height / viewport.zoom),
    };

    const contentBounds = computeContentBounds(nodes) || viewWorld;
    const minX = Math.min(contentBounds.x, viewWorld.x);
    const minY = Math.min(contentBounds.y, viewWorld.y);
    const maxX = Math.max(contentBounds.x + contentBounds.width, viewWorld.x + viewWorld.width);
    const maxY = Math.max(contentBounds.y + contentBounds.height, viewWorld.y + viewWorld.height);

    const spanW = Math.max(1, maxX - minX);
    const spanH = Math.max(1, maxY - minY);
    const scale = Math.min((mapW - pad * 2) / spanW, (mapH - pad * 2) / spanH);

    const offsetX = (mapW - spanW * scale) / 2 - minX * scale;
    const offsetY = (mapH - spanH * scale) / 2 - minY * scale;

    return { scale, offsetX, offsetY, viewWorld };
  }, [nodes, viewport, containerSize, mapW, mapH]);

  if (!open || nodes.length === 0 || (containerSize.width > 0 && containerSize.width < 640)) return null;

  const handleMinimapPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const worldX = (lx - minimapGeometry.offsetX) / minimapGeometry.scale;
    const worldY = (ly - minimapGeometry.offsetY) / minimapGeometry.scale;
    onPanToWorld(worldX, worldY);
  };

  return (
    <div
      data-floating-window="true"
      data-canvas-minimap="true"
      style={{ fontFamily: "var(--app-font-family, inherit)" }}
      className="pointer-events-auto absolute bottom-2.5 right-2.5 z-20 overflow-hidden rounded-xl border border-border/70 bg-card/90 shadow-lg backdrop-blur-md"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <svg
        data-canvas-minimap-svg="true"
        width={mapW}
        height={mapH}
        className="block cursor-crosshair bg-transparent touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          handleMinimapPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) {
            handleMinimapPointer(e);
          }
        }}
      >
        {nodes.map((node) => {
          const x = node.x * minimapGeometry.scale + minimapGeometry.offsetX;
          const y = node.y * minimapGeometry.scale + minimapGeometry.offsetY;
          const w = Math.max(3, node.width * minimapGeometry.scale);
          const h = Math.max(2, node.height * minimapGeometry.scale);
          const palette = resolveCanvasColorToken(node.color, isDark);
          const hasExplicitNoFill = node.fillColor === "none";
          const customFill =
            node.fillColor && node.fillColor !== "none"
              ? resolveCanvasColorToken(node.fillColor, isDark)?.accent || node.fillColor
              : null;
          const customBorder = node.borderColor
            ? resolveCanvasColorToken(node.borderColor, isDark)?.accent || node.borderColor
            : null;

          const fill =
            node.type === "group"
              ? palette?.surface || "hsl(var(--muted) / 0.5)"
              : hasExplicitNoFill
              ? "none"
              : customFill || palette?.accent || "hsl(var(--muted-foreground) / 0.55)";
          const fillOpacity =
            node.type === "group"
              ? 0.55
              : hasExplicitNoFill
              ? 0
              : customFill
              ? Math.max(0.2, ((node.fillOpacity ?? 100) / 100) * 0.85)
              : 0.8;
          const stroke =
            node.type === "group"
              ? palette?.border || "hsl(var(--border))"
              : node.noStroke && !hasExplicitNoFill
              ? "none"
              : customBorder ||
                (hasExplicitNoFill
                  ? palette?.accent || "hsl(var(--muted-foreground) / 0.75)"
                  : "none");

          if (node.type !== "group" && isVectorCanvasShape(node.shape)) {
            const spec = buildCanvasShapeSvgSpec(node.shape, node.width, node.height, 0);
            const sx = w / Math.max(1, node.width);
            const sy = h / Math.max(1, node.height);
            return (
              <g
                key={node.id}
                data-minimap-node-id={node.id}
                data-minimap-node-shape={node.shape}
                transform={`translate(${x} ${y}) scale(${sx} ${sy})`}
              >
                <path
                  d={spec.outlinePath}
                  fill={fill}
                  fillOpacity={fillOpacity}
                  stroke={stroke}
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
                {spec.detailPaths.map((detailPath, idx) => (
                  <path
                    key={idx}
                    d={detailPath}
                    fill="none"
                    stroke={stroke !== "none" ? stroke : "hsl(var(--background) / 0.55)"}
                    strokeWidth={0.75}
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="round"
                  />
                ))}
              </g>
            );
          }

          const rx =
            node.shape === "pill"
              ? Math.min(w, h) / 2
              : node.shape === "rect"
              ? 0.75
              : 2;

          return (
            <rect
              key={node.id}
              data-minimap-node-id={node.id}
              data-minimap-node-shape={node.shape || "card"}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={rx}
              fill={fill}
              fillOpacity={fillOpacity}
              stroke={stroke}
              strokeWidth={1}
            />
          );
        })}

        <rect
          x={minimapGeometry.viewWorld.x * minimapGeometry.scale + minimapGeometry.offsetX}
          y={minimapGeometry.viewWorld.y * minimapGeometry.scale + minimapGeometry.offsetY}
          width={Math.max(8, minimapGeometry.viewWorld.width * minimapGeometry.scale)}
          height={Math.max(8, minimapGeometry.viewWorld.height * minimapGeometry.scale)}
          rx={2}
          fill="hsl(var(--primary) / 0.12)"
          stroke="hsl(var(--primary))"
          strokeWidth={1.25}
        />
      </svg>
    </div>
  );
});
