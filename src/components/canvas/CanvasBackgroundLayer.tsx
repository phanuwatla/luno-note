import React, { useEffect, useRef } from "react";
import type {
  CanvasAlignmentGuide,
  CanvasGridStyle,
  CanvasPoint,
  CanvasRect,
  CanvasStroke,
  CanvasViewport,
} from "@/lib/canvas/canvasTypes";
import { resolveCanvasColorToken } from "@/lib/canvas/canvasGeometry";

interface CanvasBackgroundLayerProps {
  viewport: CanvasViewport;
  liveViewportRef?: React.MutableRefObject<CanvasViewport>;
  drawTriggerRef?: React.MutableRefObject<(() => void) | null>;
  gridStyle: CanvasGridStyle;
  strokes: CanvasStroke[];
  activeStroke: CanvasStroke | null;
  marqueeRect: CanvasRect | null;
  alignmentGuides: CanvasAlignmentGuide[];
  isVisible: boolean;
  isDark: boolean;
}

interface CachedPalette {
  dotColor: string;
  lineColor: string;
  primaryColor: string;
  primaryFill: string;
  inkColor: string;
}

function readThemePalette(isDark: boolean): CachedPalette {
  if (typeof document === "undefined") {
    return {
      dotColor: isDark ? "rgba(148,163,184,0.22)" : "rgba(100,116,139,0.22)",
      lineColor: isDark ? "rgba(148,163,184,0.12)" : "rgba(100,116,139,0.12)",
      primaryColor: "#0d9488",
      primaryFill: "rgba(13,148,136,0.12)",
      inkColor: isDark ? "#e2e8f0" : "#0f172a",
    };
  }

  const cs = getComputedStyle(document.documentElement);
  const primaryRaw = cs.getPropertyValue("--primary").trim();
  const mutedRaw = cs.getPropertyValue("--muted-foreground").trim();
  const fgRaw = cs.getPropertyValue("--foreground").trim();

  return {
    dotColor: mutedRaw ? `hsl(${mutedRaw} / ${isDark ? 0.18 : 0.2})` : (isDark ? "rgba(148,163,184,0.18)" : "rgba(100,116,139,0.2)"),
    lineColor: mutedRaw ? `hsl(${mutedRaw} / ${isDark ? 0.08 : 0.09})` : (isDark ? "rgba(148,163,184,0.08)" : "rgba(100,116,139,0.09)"),
    primaryColor: primaryRaw ? `hsl(${primaryRaw})` : "#0d9488",
    primaryFill: primaryRaw ? `hsl(${primaryRaw} / 0.10)` : "rgba(13,148,136,0.10)",
    inkColor: fgRaw ? `hsl(${fgRaw})` : (isDark ? "#e2e8f0" : "#0f172a"),
  };
}

function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  stroke: CanvasStroke,
  palette: CachedPalette,
  isDark: boolean
) {
  const pts: CanvasPoint[] = stroke.points;
  if (pts.length === 0) return;

  const resolved = resolveCanvasColorToken(stroke.color, isDark);
  const strokeColor = resolved?.accent || palette.inkColor;
  const opacity = stroke.opacity ?? (stroke.tool === "highlighter" ? 0.36 : 1);

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(1, stroke.width / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) / 2;
    const midY = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

/**
 * Demand-driven HTML5 canvas layer for background grid, freehand strokes,
 * smart alignment guides, and marquee selection box (LN-PERF-02).
 */
export const CanvasBackgroundLayer = React.memo(function CanvasBackgroundLayer({
  viewport,
  liveViewportRef,
  drawTriggerRef,
  gridStyle,
  strokes,
  activeStroke,
  marqueeRect,
  alignmentGuides,
  isVisible,
  isDark,
}: CanvasBackgroundLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paletteRef = useRef<CachedPalette>(readThemePalette(isDark));
  const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const rafRef = useRef<number | null>(null);

  const scheduleDraw = useRef<() => void>(() => {});

  scheduleDraw.current = () => {
    if (!isVisible || (typeof document !== "undefined" && document.hidden)) return;
    if (rafRef.current !== null) return;

    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { width, height } = sizeRef.current;
      if (width <= 0 || height <= 0) return;

      const vp = liveViewportRef?.current ?? viewport;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const palette = paletteRef.current;

      // 1. Background Grid (single batched path for dots/lines — LN-PERF-02)
      if (gridStyle !== "none") {
        let worldStep = 24;
        while (worldStep * vp.zoom < 12) {
          worldStep *= 2;
        }
        const screenStep = worldStep * vp.zoom;
        const offsetX = ((vp.x % screenStep) + screenStep) % screenStep;
        const offsetY = ((vp.y % screenStep) + screenStep) % screenStep;

        if (gridStyle === "dots") {
          ctx.fillStyle = palette.dotColor;
          const radius = Math.min(1.6, Math.max(0.85, vp.zoom * 1.15));
          ctx.beginPath();
          for (let x = offsetX; x < width; x += screenStep) {
            for (let y = offsetY; y < height; y += screenStep) {
              ctx.moveTo(x + radius, y);
              ctx.arc(x, y, radius, 0, Math.PI * 2);
            }
          }
          ctx.fill();
        } else if (gridStyle === "lines") {
          ctx.strokeStyle = palette.lineColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = offsetX; x < width; x += screenStep) {
            const px = Math.round(x) + 0.5;
            ctx.moveTo(px, 0);
            ctx.lineTo(px, height);
          }
          for (let y = offsetY; y < height; y += screenStep) {
            const py = Math.round(y) + 0.5;
            ctx.moveTo(0, py);
            ctx.lineTo(width, py);
          }
          ctx.stroke();
        }
      }

      // 2. World-space strokes & alignment guides (culled to visible viewport bounds)
      const invZoom = 1 / Math.max(0.05, vp.zoom);
      const viewMinX = -vp.x * invZoom - 48;
      const viewMinY = -vp.y * invZoom - 48;
      const viewMaxX = (width - vp.x) * invZoom + 48;
      const viewMaxY = (height - vp.y) * invZoom + 48;

      ctx.save();
      ctx.translate(vp.x, vp.y);
      ctx.scale(vp.zoom, vp.zoom);

      for (const stroke of strokes) {
        const pts = stroke.points;
        if (pts.length === 0) continue;
        let minX = pts[0].x;
        let maxX = pts[0].x;
        let minY = pts[0].y;
        let maxY = pts[0].y;
        for (let i = 1; i < pts.length; i++) {
          const px = pts[i].x;
          const py = pts[i].y;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        const pad = stroke.width;
        if (maxX + pad < viewMinX || minX - pad > viewMaxX || maxY + pad < viewMinY || minY - pad > viewMaxY) {
          continue;
        }
        drawSmoothStroke(ctx, stroke, palette, isDark);
      }
      if (activeStroke) {
        drawSmoothStroke(ctx, activeStroke, palette, isDark);
      }

      if (alignmentGuides.length > 0) {
        ctx.save();
        ctx.strokeStyle = palette.primaryColor;
        ctx.lineWidth = 1.25 / vp.zoom;
        ctx.setLineDash([5 / vp.zoom, 4 / vp.zoom]);
        for (const guide of alignmentGuides) {
          ctx.beginPath();
          if (guide.axis === "x") {
            ctx.moveTo(guide.position, guide.start);
            ctx.lineTo(guide.position, guide.end);
          } else {
            ctx.moveTo(guide.start, guide.position);
            ctx.lineTo(guide.end, guide.position);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();

      // 3. Screen-space Marquee Selection Box
      if (marqueeRect && (marqueeRect.width > 1 || marqueeRect.height > 1)) {
        const sx = marqueeRect.x * vp.zoom + vp.x;
        const sy = marqueeRect.y * vp.zoom + vp.y;
        const sw = marqueeRect.width * vp.zoom;
        const sh = marqueeRect.height * vp.zoom;

        ctx.save();
        ctx.fillStyle = palette.primaryFill;
        ctx.strokeStyle = palette.primaryColor;
        ctx.lineWidth = 1.5;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.restore();
      }
    });
  };

  if (drawTriggerRef) {
    drawTriggerRef.current = () => scheduleDraw.current();
  }

  // Cache theme CSS variables via MutationObserver (LN-PERF-02)
  useEffect(() => {
    paletteRef.current = readThemePalette(isDark);
    scheduleDraw.current();

    if (typeof MutationObserver === "undefined" || typeof document === "undefined") return;
    const observer = new MutationObserver(() => {
      paletteRef.current = readThemePalette(isDark);
      scheduleDraw.current();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-app-style", "data-theme"],
    });
    return () => observer.disconnect();
  }, [isDark]);

  // Observe canvas container size
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const updateSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      sizeRef.current = {
        width: parent.clientWidth,
        height: parent.clientHeight,
      };
      scheduleDraw.current();
    };
    updateSize();

    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateSize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    return () => ro.disconnect();
  }, []);

  // Redraw when visible state inputs change
  useEffect(() => {
    scheduleDraw.current();
  }, [viewport, gridStyle, strokes, activeStroke, marqueeRect, alignmentGuides, isVisible]);

  // Redraw when tab/window becomes visible again
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden && isVisible) {
        scheduleDraw.current();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isVisible]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
});
