import React, { useEffect, useRef } from "react";
import type {
  CanvasAlignmentGuide,
  CanvasGridStyle,
  CanvasNodeShape,
  CanvasPoint,
  CanvasRect,
  CanvasStroke,
  CanvasViewport,
} from "@/lib/canvas/canvasTypes";
import {
  computeArrowHeadPoints,
  getCachedPressureStrokeOutline,
  getPressureWidthScale,
  getStrokeBounds,
  getStrokeLocalBounds,
  getStrokeSelectionFrame,
  hasStrokePressureData,
  resolveCanvasColorToken,
} from "@/lib/canvas/canvasGeometry";
import { buildCanvasShapeSvgSpec, isVectorCanvasShape } from "@/lib/canvas/canvasShapes";

export interface CanvasDraftShapePreview {
  shape: CanvasNodeShape;
  rect: CanvasRect;
  borderColor?: string | null;
  borderWidth?: number;
  noStroke?: boolean;
  fillColor?: string | null;
  fillOpacity?: number;
}

interface CanvasBackgroundLayerProps {
  viewport: CanvasViewport;
  liveViewportRef?: React.MutableRefObject<CanvasViewport>;
  drawTriggerRef?: React.MutableRefObject<(() => void) | null>;
  layer?: "grid" | "overlay" | "all";
  gridStyle: CanvasGridStyle;
  strokes: CanvasStroke[];
  activeStroke: CanvasStroke | null;
  liveActiveStrokeRef?: React.MutableRefObject<CanvasStroke | null>;
  selectedStrokeId?: string | null;
  draftTextRect?: CanvasRect | null;
  draftShape?: CanvasDraftShapePreview | null;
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
  const dotOverride = cs.getPropertyValue("--canvas-dot-color").trim();
  const lineOverride = cs.getPropertyValue("--canvas-line-color").trim();
  const marqueeFillOverride = cs.getPropertyValue("--canvas-marquee-fill").trim();
  const marqueeStrokeOverride = cs.getPropertyValue("--canvas-marquee-stroke").trim();

  return {
    dotColor:
      dotOverride ||
      (mutedRaw
        ? `hsl(${mutedRaw} / ${isDark ? 0.2 : 0.22})`
        : isDark
        ? "rgba(148,163,184,0.2)"
        : "rgba(100,116,139,0.22)"),
    lineColor:
      lineOverride ||
      (mutedRaw
        ? `hsl(${mutedRaw} / ${isDark ? 0.09 : 0.1})`
        : isDark
        ? "rgba(148,163,184,0.09)"
        : "rgba(100,116,139,0.1)"),
    primaryColor:
      marqueeStrokeOverride || (primaryRaw ? `hsl(${primaryRaw})` : "#0d9488"),
    primaryFill:
      marqueeFillOverride ||
      (primaryRaw ? `hsl(${primaryRaw} / 0.10)` : "rgba(13,148,136,0.10)"),
    inkColor: fgRaw ? `hsl(${fgRaw})` : isDark ? "#e2e8f0" : "#0f172a",
  };
}

function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  stroke: CanvasStroke,
  palette: CachedPalette,
  isDark: boolean,
  isPreview = false
) {
  const pts: CanvasPoint[] = stroke.points;
  if (pts.length === 0) return;

  const resolved = resolveCanvasColorToken(stroke.color, isDark);
  const strokeColor = resolved?.accent || palette.inkColor;
  const baseOpacity = stroke.opacity ?? (stroke.tool === "highlighter" ? 0.4 : 1);
  const effectiveOpacity = isPreview && stroke.tool !== "pen" && stroke.tool !== "highlighter"
    ? Math.min(baseOpacity, 0.78)
    : baseOpacity;

  ctx.save();
  const rot = stroke.rotation || 0;
  if (Math.abs(rot) > 0.01) {
    const localBounds = getStrokeLocalBounds(stroke);
    if (localBounds) {
      const cx = localBounds.x + localBounds.width / 2;
      const cy = localBounds.y + localBounds.height / 2;
      ctx.translate(cx, cy);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.translate(-cx, -cy);
    }
  }
  ctx.globalAlpha = effectiveOpacity;
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if ((stroke.tool === "rectangle" || stroke.tool === "circle") && pts.length >= 2) {
    const local = getStrokeLocalBounds(stroke);
    if (!local) {
      ctx.restore();
      return;
    }
    const cx = local.x + local.width / 2;
    const cy = local.y + local.height / 2;

    const hasFill = Boolean(stroke.fillColor && stroke.fillColor !== "none");
    const noStroke = Boolean(stroke.noStroke);
    const fillHex = hasFill
      ? resolveCanvasColorToken(stroke.fillColor || undefined, isDark)?.accent || stroke.fillColor!
      : null;
    const fillAlpha = Math.max(0.05, Math.min(1, (stroke.fillOpacity ?? 100) / 100));

    ctx.beginPath();
    if (stroke.tool === "rectangle") {
      ctx.rect(local.x, local.y, local.width, local.height);
    } else {
      ctx.ellipse(
        cx,
        cy,
        Math.max(1, local.width / 2),
        Math.max(1, local.height / 2),
        0,
        0,
        Math.PI * 2
      );
    }

    if (fillHex) {
      ctx.save();
      ctx.globalAlpha = effectiveOpacity * fillAlpha;
      ctx.fillStyle = fillHex;
      ctx.fill();
      ctx.restore();
    } else if (noStroke && !isPreview) {
      // Fallback soft fill if user set both No Stroke and No Fill (matches PDF Editor)
      ctx.save();
      ctx.globalAlpha = effectiveOpacity * 0.2;
      ctx.fillStyle = strokeColor;
      ctx.fill();
      ctx.restore();
    }

    if (!noStroke) {
      if (isPreview) ctx.setLineDash([6, 4]);
      ctx.stroke();
    } else if (isPreview && !fillHex) {
      ctx.strokeStyle = palette.primaryColor;
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if ((stroke.tool === "line" || stroke.tool === "arrow") && pts.length >= 2) {
    const start = pts[0];
    const end = pts[pts.length - 1];
    if (isPreview) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    if (stroke.tool === "arrow") {
      const head = computeArrowHeadPoints(start, end, stroke.width);
      if (head) {
        ctx.beginPath();
        ctx.moveTo(head.wing1.x, head.wing1.y);
        ctx.lineTo(end.x, end.y);
        ctx.lineTo(head.wing2.x, head.wing2.y);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (pts.length === 1) {
    const dotRadius =
      stroke.tool === "pen" && hasStrokePressureData(stroke)
        ? Math.max(0.75, (stroke.width * getPressureWidthScale(pts[0].p)) / 2)
        : Math.max(1, stroke.width / 2);
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, dotRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (hasStrokePressureData(stroke)) {
    const outline = getCachedPressureStrokeOutline(stroke, isPreview);
    if (outline.length >= 3) {
      ctx.beginPath();
      const len = outline.length;
      ctx.moveTo(
        (outline[len - 1].x + outline[0].x) / 2,
        (outline[len - 1].y + outline[0].y) / 2
      );
      for (let i = 0; i < len; i++) {
        const curr = outline[i];
        const next = outline[(i + 1) % len];
        ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) / 2, (curr.y + next.y) / 2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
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
  layer = "all",
  gridStyle,
  strokes,
  activeStroke,
  liveActiveStrokeRef,
  selectedStrokeId = null,
  draftTextRect = null,
  draftShape = null,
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
      const parent = canvas.parentElement;
      if (parent && parent.clientWidth > 0 && parent.clientHeight > 0) {
        sizeRef.current = {
          width: parent.clientWidth,
          height: parent.clientHeight,
        };
      }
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
      const drawGrid = layer === "grid" || layer === "all";
      const drawOverlay = layer === "overlay" || layer === "all";

      // 1. Background Grid (single batched path for dots/lines — LN-PERF-02)
      if (drawGrid && gridStyle !== "none") {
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

      // 2. World-space strokes, selection box & alignment guides (culled to visible viewport bounds)
      if (drawOverlay) {
        const invZoom = 1 / Math.max(0.05, vp.zoom);
        const viewMinX = -vp.x * invZoom - 48;
        const viewMinY = -vp.y * invZoom - 48;
        const viewMaxX = (width - vp.x) * invZoom + 48;
        const viewMaxY = (height - vp.y) * invZoom + 48;

        ctx.save();
        ctx.translate(vp.x, vp.y);
        ctx.scale(vp.zoom, vp.zoom);

        let selectedStrokeObj: CanvasStroke | null = null;
        for (const stroke of strokes) {
          if (selectedStrokeId && stroke.id === selectedStrokeId) {
            selectedStrokeObj = stroke;
          }
          const bounds = getStrokeBounds(stroke);
          if (!bounds) continue;
          const pad = stroke.width * 2;
          if (
            bounds.x + bounds.width + pad < viewMinX ||
            bounds.x - pad > viewMaxX ||
            bounds.y + bounds.height + pad < viewMinY ||
            bounds.y - pad > viewMaxY
          ) {
            continue;
          }
          drawSmoothStroke(ctx, stroke, palette, isDark, false);
        }
        const liveActive = liveActiveStrokeRef?.current ?? activeStroke;
        if (liveActive) {
          drawSmoothStroke(ctx, liveActive, palette, isDark, true);
        }

        if (selectedStrokeObj) {
          const frame = getStrokeSelectionFrame(selectedStrokeObj, vp.zoom);
          if (frame) {
            const { box, center, rotation, handles } = frame;
            ctx.save();
            // Dashed selection frame (rotated around shape center like PDF Editor)
            ctx.save();
            if (Math.abs(rotation) > 0.01) {
              ctx.translate(center.x, center.y);
              ctx.rotate((rotation * Math.PI) / 180);
              ctx.translate(-center.x, -center.y);
            }
            ctx.strokeStyle = palette.primaryColor;
            ctx.lineWidth = 1.25 / vp.zoom;
            ctx.setLineDash([4 / vp.zoom, 4 / vp.zoom]);
            ctx.strokeRect(box.x, box.y, box.width, box.height);
            ctx.restore();

            // 8 white square resize handles with primary border (Figma-style outer-corner rotation, no top stem)
            const sqSize = 6 / vp.zoom;
            const halfSq = sqSize / 2;
            const resizeKeys = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
            for (const key of resizeKeys) {
              const hp = handles[key];
              ctx.save();
              ctx.translate(hp.x, hp.y);
              if (Math.abs(rotation) > 0.01) {
                ctx.rotate((rotation * Math.PI) / 180);
              }
              ctx.fillStyle = "#ffffff";
              ctx.strokeStyle = palette.primaryColor;
              ctx.lineWidth = 1.25 / vp.zoom;
              ctx.fillRect(-halfSq, -halfSq, sqSize, sqSize);
              ctx.strokeRect(-halfSq, -halfSq, sqSize, sqSize);
              ctx.restore();
            }
            ctx.restore();
          }
        }

        if (draftTextRect && (draftTextRect.width > 2 || draftTextRect.height > 2)) {
          ctx.save();
          ctx.fillStyle = palette.primaryFill;
          ctx.strokeStyle = palette.primaryColor;
          ctx.lineWidth = 1.5 / vp.zoom;
          ctx.setLineDash([6 / vp.zoom, 4 / vp.zoom]);
          ctx.fillRect(draftTextRect.x, draftTextRect.y, draftTextRect.width, draftTextRect.height);
          ctx.strokeRect(draftTextRect.x, draftTextRect.y, draftTextRect.width, draftTextRect.height);
          ctx.restore();
        }

        if (draftShape && (draftShape.rect.width > 2 || draftShape.rect.height > 2)) {
          const { shape, rect } = draftShape;
          const hasCustomFill = Boolean(draftShape.fillColor && draftShape.fillColor !== "none");
          const resolvedFill = hasCustomFill
            ? resolveCanvasColorToken(draftShape.fillColor || undefined, isDark)?.accent ||
              draftShape.fillColor!
            : null;
          const resolvedBorder = draftShape.borderColor
            ? resolveCanvasColorToken(draftShape.borderColor, isDark)?.accent || draftShape.borderColor
            : palette.primaryColor;
          const fillAlpha = Math.max(0.08, Math.min(0.85, ((draftShape.fillOpacity ?? 100) / 100) * 0.78));
          const previewStrokeWidth = Math.max(1.25 / vp.zoom, draftShape.borderWidth ?? 1.5);

          ctx.save();
          ctx.translate(rect.x, rect.y);
          ctx.lineJoin = "round";
          ctx.lineCap = "round";

          if (isVectorCanvasShape(shape) && typeof Path2D !== "undefined") {
            const spec = buildCanvasShapeSvgSpec(shape, rect.width, rect.height, 1.25);
            const outline = new Path2D(spec.outlinePath);
            if (resolvedFill) {
              ctx.save();
              ctx.globalAlpha = fillAlpha;
              ctx.fillStyle = resolvedFill;
              ctx.fill(outline);
              ctx.restore();
            } else if (draftShape.fillColor !== "none") {
              ctx.fillStyle = palette.primaryFill;
              ctx.fill(outline);
            }

            ctx.strokeStyle = draftShape.noStroke && resolvedFill ? palette.primaryColor : resolvedBorder;
            ctx.lineWidth = draftShape.noStroke ? 1 / vp.zoom : previewStrokeWidth;
            ctx.setLineDash([6 / vp.zoom, 4 / vp.zoom]);
            ctx.stroke(outline);

            for (const detailD of spec.detailPaths) {
              ctx.stroke(new Path2D(detailD));
            }
          } else {
            const radius =
              shape === "pill"
                ? Math.min(rect.width, rect.height) / 2
                : shape === "rect"
                ? 4
                : 12;
            const r = Math.max(0, Math.min(radius, rect.width / 2, rect.height / 2));
            ctx.beginPath();
            ctx.moveTo(r, 0);
            ctx.lineTo(rect.width - r, 0);
            ctx.quadraticCurveTo(rect.width, 0, rect.width, r);
            ctx.lineTo(rect.width, rect.height - r);
            ctx.quadraticCurveTo(rect.width, rect.height, rect.width - r, rect.height);
            ctx.lineTo(r, rect.height);
            ctx.quadraticCurveTo(0, rect.height, 0, rect.height - r);
            ctx.lineTo(0, r);
            ctx.quadraticCurveTo(0, 0, r, 0);
            ctx.closePath();

            if (resolvedFill) {
              ctx.save();
              ctx.globalAlpha = fillAlpha;
              ctx.fillStyle = resolvedFill;
              ctx.fill();
              ctx.restore();
            } else if (draftShape.fillColor !== "none") {
              ctx.fillStyle = palette.primaryFill;
              ctx.fill();
            }

            ctx.strokeStyle = draftShape.noStroke && resolvedFill ? palette.primaryColor : resolvedBorder;
            ctx.lineWidth = draftShape.noStroke ? 1 / vp.zoom : previewStrokeWidth;
            ctx.setLineDash([6 / vp.zoom, 4 / vp.zoom]);
            ctx.stroke();
          }

          ctx.restore();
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
      attributeFilter: ["class", "style", "data-app-style", "data-app-theme"],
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
  }, [
    viewport,
    layer,
    gridStyle,
    strokes,
    activeStroke,
    selectedStrokeId,
    draftTextRect,
    draftShape,
    marqueeRect,
    alignmentGuides,
    isVisible,
  ]);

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
