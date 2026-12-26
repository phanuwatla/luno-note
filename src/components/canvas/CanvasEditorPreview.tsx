import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Note } from "@/hooks/useNotes";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon } from "@/lib/iconPacks";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/shared/EmptyState";
import { EditorBackgroundLayer } from "@/components/shared/EditorBackgroundLayer";
import { parseCanvasDocument } from "@/lib/canvas/canvasSchema";
import { computeFitViewport, zoomViewportAtPoint } from "@/lib/canvas/canvasGeometry";
import type {
  CanvasAlignmentGuide,
  CanvasDocument,
  CanvasGridStyle,
  CanvasNode,
  CanvasPoint,
  CanvasViewport,
} from "@/lib/canvas/canvasTypes";
import { CanvasBackgroundLayer } from "./CanvasBackgroundLayer";
import { CanvasEdgeLayer } from "./CanvasEdgeLayer";
import { CanvasNodeCard } from "./CanvasNodeCard";

const EMPTY_NOTES: Note[] = [];
const EMPTY_GUIDES: CanvasAlignmentGuide[] = [];
const NOOP = () => {};

export interface CanvasEditorPreviewProps {
  content: string;
  notes?: Note[];
  className?: string;
}

interface PanInteraction {
  startScreen: CanvasPoint;
  startViewport: CanvasViewport;
  pointerId: number;
}

/**
 * 100% Editor-matching read-only Canvas preview using the exact same rendering layers
 * (EditorBackgroundLayer, CanvasBackgroundLayer, CanvasEdgeLayer, and CanvasNodeCard with live
 * TipTap Markdown cards) as CanvasEditorView.
 */
export const CanvasEditorPreview = React.memo(function CanvasEditorPreview({
  content,
  notes = EMPTY_NOTES,
  className,
}: CanvasEditorPreviewProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const pack = settings.iconPack || "lucide";

  const isDark =
    settings.colorScheme === "dark" ||
    (settings.colorScheme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches) ||
    (typeof document !== "undefined" && document.documentElement.classList.contains("dark"));

  const parsedDoc = useMemo(() => parseCanvasDocument(content || "").doc, [content]);
  const strokes = useMemo(() => parsedDoc.luno?.strokes || [], [parsedDoc]);
  const gridStyle: CanvasGridStyle = parsedDoc.luno?.grid || "dots";

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 920,
    height: 500,
  });
  const containerSizeRef = useRef(containerSize);
  containerSizeRef.current = containerSize;
  const hasMeasuredContainerRef = useRef(false);
  const hasUserAdjustedViewportRef = useRef(false);
  const lastFittedSizeRef = useRef<{ width: number; height: number } | null>(null);

  const fitViewportForSize = useCallback(
    (targetDoc: CanvasDocument, w: number, h: number): CanvasViewport => {
      const targetStrokes = targetDoc.luno?.strokes || [];
      if (targetDoc.nodes.length > 0 || targetStrokes.length > 0) {
        return computeFitViewport(targetDoc.nodes, targetStrokes, w, h);
      }
      return { x: w / 2, y: h / 2, zoom: 1 };
    },
    []
  );

  const [viewport, setViewport] = useState<CanvasViewport>(() =>
    fitViewportForSize(parsedDoc, 920, 500)
  );
  const viewportRef = useRef<CanvasViewport>(viewport);
  const lastCommittedViewportRef = useRef<CanvasViewport>(viewport);

  const worldLayerRef = useRef<HTMLDivElement | null>(null);
  const edgeGroupRef = useRef<SVGGElement | null>(null);
  const backgroundDrawRef = useRef<(() => void) | null>(null);

  const panRafRef = useRef<number | null>(null);
  const wheelRafRef = useRef<number | null>(null);
  const viewportSyncTimerRef = useRef<number | null>(null);
  const pendingPanViewportRef = useRef<CanvasViewport | null>(null);
  const panInteractionRef = useRef<PanInteraction | null>(null);

  const [isViewportInteracting, setIsViewportInteracting] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const applyVisualViewport = useCallback((nextVp: CanvasViewport) => {
    viewportRef.current = nextVp;
    if (worldLayerRef.current) {
      worldLayerRef.current.style.transform = `translate3d(${nextVp.x}px, ${nextVp.y}px, 0) scale(${nextVp.zoom})`;
    }
    if (edgeGroupRef.current) {
      edgeGroupRef.current.setAttribute(
        "transform",
        `translate(${nextVp.x}, ${nextVp.y}) scale(${nextVp.zoom})`
      );
    }
    backgroundDrawRef.current?.();
  }, []);

  const commitViewport = useCallback(
    (nextVp: CanvasViewport) => {
      if (panRafRef.current !== null) {
        window.cancelAnimationFrame(panRafRef.current);
        panRafRef.current = null;
      }
      if (wheelRafRef.current !== null) {
        window.cancelAnimationFrame(wheelRafRef.current);
        wheelRafRef.current = null;
      }
      pendingPanViewportRef.current = null;
      if (viewportSyncTimerRef.current !== null) {
        window.clearTimeout(viewportSyncTimerRef.current);
        viewportSyncTimerRef.current = null;
      }
      lastCommittedViewportRef.current = nextVp;
      applyVisualViewport(nextVp);
      setViewport(nextVp);
      setIsViewportInteracting(false);
    },
    [applyVisualViewport]
  );

  const scheduleViewportSync = useCallback(
    (nextVp: CanvasViewport, delayMs = 90) => {
      applyVisualViewport(nextVp);
      const prevCommitted = lastCommittedViewportRef.current;
      const panDelta = Math.hypot(nextVp.x - prevCommitted.x, nextVp.y - prevCommitted.y);
      const lodCrossed =
        (prevCommitted.zoom < 0.25) !== (nextVp.zoom < 0.25) ||
        (prevCommitted.zoom < 0.28) !== (nextVp.zoom < 0.28);
      const zoomShift =
        Math.abs(nextVp.zoom - prevCommitted.zoom) / Math.max(0.1, prevCommitted.zoom);

      if (panDelta > 240 || lodCrossed || zoomShift > 0.25) {
        lastCommittedViewportRef.current = nextVp;
        setViewport(nextVp);
      }

      if (viewportSyncTimerRef.current !== null) {
        window.clearTimeout(viewportSyncTimerRef.current);
      }
      viewportSyncTimerRef.current = window.setTimeout(() => {
        viewportSyncTimerRef.current = null;
        const settled = viewportRef.current;
        lastCommittedViewportRef.current = settled;
        setViewport(settled);
        setIsViewportInteracting(false);
      }, delayMs);
    },
    [applyVisualViewport]
  );

  useEffect(() => {
    return () => {
      if (panRafRef.current !== null) window.cancelAnimationFrame(panRafRef.current);
      if (wheelRafRef.current !== null) window.cancelAnimationFrame(wheelRafRef.current);
      if (viewportSyncTimerRef.current !== null) window.clearTimeout(viewportSyncTimerRef.current);
    };
  }, []);

  // Measure real container dimensions before paint and on resize
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measureAndSync = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 100 && h > 100) {
        hasMeasuredContainerRef.current = true;
        setContainerSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      }
    };
    measureAndSync();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measureAndSync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit viewport whenever template content changes
  useLayoutEffect(() => {
    hasUserAdjustedViewportRef.current = false;
    lastFittedSizeRef.current = null;
    const el = containerRef.current;
    const liveW = el && el.clientWidth > 100 ? el.clientWidth : containerSizeRef.current.width;
    const liveH = el && el.clientHeight > 100 ? el.clientHeight : containerSizeRef.current.height;
    commitViewport(fitViewportForSize(parsedDoc, liveW, liveH));
    if (hasMeasuredContainerRef.current) {
      lastFittedSizeRef.current = { width: liveW, height: liveH };
    }
  }, [parsedDoc, commitViewport, fitViewportForSize]);

  // Refit cleanly on container resize when user has not manually panned/zoomed
  useLayoutEffect(() => {
    if (!hasMeasuredContainerRef.current || hasUserAdjustedViewportRef.current) return;
    if (containerSize.width <= 100 || containerSize.height <= 100) return;
    if (
      lastFittedSizeRef.current &&
      lastFittedSizeRef.current.width === containerSize.width &&
      lastFittedSizeRef.current.height === containerSize.height
    ) {
      return;
    }
    commitViewport(fitViewportForSize(parsedDoc, containerSize.width, containerSize.height));
    lastFittedSizeRef.current = { width: containerSize.width, height: containerSize.height };
  }, [containerSize.width, containerSize.height, parsedDoc, fitViewportForSize, commitViewport]);

  const getLocalScreenPoint = useCallback((e: { clientX: number; clientY: number }): CanvasPoint => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }, []);

  const handleFitToScreen = useCallback(() => {
    hasUserAdjustedViewportRef.current = false;
    const fitted = fitViewportForSize(parsedDoc, containerSize.width, containerSize.height);
    commitViewport(fitted);
    lastFittedSizeRef.current = { width: containerSize.width, height: containerSize.height };
  }, [parsedDoc, containerSize.width, containerSize.height, fitViewportForSize, commitViewport]);

  const latestNodesRef = useRef<CanvasNode[]>(parsedDoc.nodes);
  latestNodesRef.current = parsedDoc.nodes;

  const handleZoomToNode = useCallback(
    (nodeId: string) => {
      const target = latestNodesRef.current.find((n) => n.id === nodeId);
      if (!target) return;
      hasUserAdjustedViewportRef.current = true;
      const fitted = computeFitViewport(
        [target],
        [],
        containerSize.width,
        containerSize.height,
        72,
        1
      );
      commitViewport(fitted);
    },
    [containerSize.width, containerSize.height, commitViewport]
  );

  const finishPan = useCallback(
    (pointerId?: number) => {
      const current = panInteractionRef.current;
      if (!current) return;
      if (pointerId !== undefined && current.pointerId !== pointerId) return;
      panInteractionRef.current = null;
      try {
        containerRef.current?.releasePointerCapture(current.pointerId);
      } catch {
        /* ignore */
      }
      setIsPanning(false);
      commitViewport(viewportRef.current);
    },
    [commitViewport]
  );

  useEffect(() => {
    if (!isPanning) return;
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = "grabbing";
    const handleWindowBlur = () => finishPan();
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      document.body.style.cursor = prevCursor;
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [isPanning, finishPan]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.button !== 1) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'button, a, input, textarea, select, [role="button"], [data-canvas-card-actions="true"]'
        )
      ) {
        return;
      }
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      pendingPanViewportRef.current = null;
      setIsViewportInteracting(true);
      setIsPanning(true);
      panInteractionRef.current = {
        startScreen: getLocalScreenPoint(e),
        startViewport: { ...viewportRef.current },
        pointerId: e.pointerId,
      };
    },
    [getLocalScreenPoint]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const current = panInteractionRef.current;
      if (!current || current.pointerId !== e.pointerId) return;
      const screenPt = getLocalScreenPoint(e);
      hasUserAdjustedViewportRef.current = true;
      const nextVp: CanvasViewport = {
        ...current.startViewport,
        x: current.startViewport.x + (screenPt.x - current.startScreen.x),
        y: current.startViewport.y + (screenPt.y - current.startScreen.y),
      };
      pendingPanViewportRef.current = nextVp;
      if (panRafRef.current === null) {
        panRafRef.current = window.requestAnimationFrame(() => {
          panRafRef.current = null;
          const pending = pendingPanViewportRef.current;
          if (!pending) return;
          scheduleViewportSync(pending, 90);
        });
      }
    },
    [getLocalScreenPoint, scheduleViewportSync]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      finishPan(e.pointerId);
    },
    [finishPan]
  );

  // Support Ctrl/Cmd + Wheel (and trackpad pinch) zoom without hijacking TemplatesView vertical scroll
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      hasUserAdjustedViewportRef.current = true;
      const screenPt = getLocalScreenPoint(e);
      setIsViewportInteracting(true);
      const zoomFactor = Math.exp(-e.deltaY * 0.0015);
      viewportRef.current = zoomViewportAtPoint(
        viewportRef.current,
        viewportRef.current.zoom * zoomFactor,
        screenPt
      );
      if (wheelRafRef.current === null) {
        wheelRafRef.current = window.requestAnimationFrame(() => {
          wheelRafRef.current = null;
          scheduleViewportSync(viewportRef.current, 90);
        });
      }
    },
    [getLocalScreenPoint, scheduleViewportSync]
  );

  // Quantize zoom prop passed into cards so smooth zooming/panning never forces card re-renders
  const cardLodZoom = viewport.zoom < 0.25 ? 0.2 : viewport.zoom < 0.28 ? 0.26 : 1;
  const isEmpty = parsedDoc.nodes.length === 0 && strokes.length === 0;

  return (
    <div
      data-canvas-view="true"
      data-canvas-preview="true"
      className={cn(
        "relative flex flex-1 min-h-0 min-w-0 w-full h-full flex-col overflow-hidden bg-transparent",
        className
      )}
    >
      <EditorBackgroundLayer />

      {/* Main Live Canvas Surface (100% matched with CanvasEditorView) */}
      <div
        ref={containerRef}
        data-canvas-viewport="true"
        onMouseDown={(e) => {
          if (e.button === 1) {
            e.preventDefault();
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest("[data-canvas-node-id]")) return;
          handleFitToScreen();
        }}
        className={`relative z-[1] flex-1 min-h-0 w-full overflow-hidden outline-none ${
          isPanning ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* 1. HTML5 Background Grid + Freehand Strokes */}
        <CanvasBackgroundLayer
          viewport={viewport}
          liveViewportRef={viewportRef}
          drawTriggerRef={backgroundDrawRef}
          gridStyle={gridStyle}
          strokes={strokes}
          activeStroke={null}
          marqueeRect={null}
          alignmentGuides={EMPTY_GUIDES}
          isVisible={true}
          isDark={isDark}
        />

        {/* 2. SVG Edges Layer */}
        <CanvasEdgeLayer
          nodes={parsedDoc.nodes}
          edges={parsedDoc.edges}
          viewport={viewport}
          groupRef={edgeGroupRef}
          selectedEdgeId={null}
          draftEdge={null}
          isDark={isDark}
          interactive={false}
          onSelectEdge={NOOP}
          onDoubleClickEdge={NOOP}
        />

        {/* 3. World-Transformed Cards & Groups Layer */}
        <div
          ref={worldLayerRef}
          className="pointer-events-none absolute left-0 top-0 origin-top-left"
          style={{
            transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
            willChange: isViewportInteracting ? "transform" : undefined,
          }}
        >
          <div className={isPanning ? "pointer-events-none" : "pointer-events-auto"}>
            {parsedDoc.nodes.map((node) => (
              <CanvasNodeCard
                key={node.id}
                node={node}
                notes={notes}
                isSelected={false}
                disableEmbeddedPointerEvents={isPanning}
                showResizeHandles={false}
                isEditing={false}
                readOnly={true}
                isDark={isDark}
                zoom={cardLodZoom}
                onPointerDownNode={NOOP}
                onStartResize={NOOP}
                onStartConnect={NOOP}
                onFinishConnect={NOOP}
                isConnectTargetActive={false}
                onZoomToNode={handleZoomToNode}
                onStartEdit={NOOP}
                onCancelEdit={NOOP}
                onCommitEdit={NOOP}
              />
            ))}
          </div>
        </div>

        {/* Empty Canvas State (matched with CanvasEditorView) */}
        {isEmpty && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            {(() => {
              const CanvasEmptyIcon = getToolbarIcon("canvas", pack);
              return (
                <EmptyState
                  icon={<CanvasEmptyIcon className="text-primary/50" />}
                  title={t("canvas.emptyTitle")}
                  description={t("canvas.emptyHint")}
                  className="max-w-sm"
                />
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
});

export default CanvasEditorPreview;
