import React, { useMemo } from "react";
import type { CanvasNode, CanvasViewport } from "@/lib/canvas/canvasTypes";
import { computeContentBounds, resolveCanvasColorToken } from "@/lib/canvas/canvasGeometry";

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

  if (!open || nodes.length === 0) return null;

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
      style={{ fontFamily: "var(--app-font-family, inherit)" }}
      className="pointer-events-auto absolute bottom-3 right-3 z-20 hidden sm:block overflow-hidden rounded-lg border border-border/70 bg-card/90 shadow-lg backdrop-blur-md"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <svg
        width={mapW}
        height={mapH}
        className="block cursor-crosshair bg-background/60"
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
          return (
            <rect
              key={node.id}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={2}
              fill={
                node.type === "group"
                  ? palette?.surface || "hsl(var(--muted) / 0.5)"
                  : palette?.accent || "hsl(var(--muted-foreground) / 0.55)"
              }
              fillOpacity={node.type === "group" ? 0.55 : 0.8}
              stroke={node.type === "group" ? palette?.border || "hsl(var(--border))" : "none"}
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
