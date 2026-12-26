import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Download,
  ExternalLink,
  History,
  Loader2,
  Lock,
  Maximize2,
  Save,
  Scissors,
  Search,
  Share2,
  Trash2,
  XCircle,
  Image as ImageIcon,
  FileCode,
  FileText,
  StickyNote,
  Sticker,
  SquareDashed,
  Shapes,
  Link2,
  X,
  AlertTriangle,
} from "@/components/shared/AppIcon";
import type { Note } from "@/hooks/useNotes";
import { FONT_FAMILY_CSS, useAppSettings, useCustomFonts } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon } from "@/lib/iconPacks";
import {
  formatShortcutCompact,
  getEffectiveShortcut,
  isShortcutRecordingActive,
  matchesActionShortcut,
  type ShortcutActionId,
} from "@/lib/shortcuts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MediaLightbox } from "@/components/shared/MediaLightbox";
import { EmptyState } from "@/components/shared/EmptyState";
import { CircleDotDashedIcon } from "@/components/icons/CircleDotDashedIcon";
import { toast } from "@/hooks/use-toast";
import { copyToClipboard } from "@/lib/clipboardUtils";
import type {
  CanvasAlignmentGuide,
  CanvasColor,
  CanvasDocument,
  CanvasEdge,
  CanvasEdgeStyle,
  CanvasGridStyle,
  CanvasLinkNode,
  CanvasNode,
  CanvasNodeShape,
  CanvasNodeSide,
  CanvasPoint,
  CanvasRect,
  CanvasStroke,
  CanvasTextAlign,
  CanvasVerticalAlign,
  CanvasViewport,
} from "@/lib/canvas/canvasTypes";
import {
  CANVAS_MINIMAP_OPEN_STORAGE_KEY,
  CANVAS_MINIMAP_SYNC_EVENT,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
  MIN_NODE_HEIGHT,
  MIN_NODE_WIDTH,
  MIN_STICKER_DIMENSION,
  isCanvasStickerNode,
  loadPersistedCanvasMinimapOpen,
  parseCanvasDocument,
  sanitizeCanvasLinkUrl,
  savePersistedCanvasMinimapOpen,
  serializeCanvasDocument,
} from "@/lib/canvas/canvasSchema";
import {
  buildExternalPasteNode,
  cloneCanvasSubgraph,
  collectCanvasSubgraph,
  getCanvasClipboardSnapshot,
  getNodesBoundingBox,
  hasCanvasClipboardContent,
  incrementCanvasClipboardPasteCount,
  readSystemClipboardText,
  resolveCanvasPasteFromTexts,
  setCanvasClipboardSelection,
  subscribeCanvasClipboard,
} from "@/lib/canvas/canvasClipboard";
import {
  arrangeGroupChildren,
  computeFitViewport,
  computeSnapPosition,
  constrainDrawPoint,
  eraseStrokeByCapsule,
  findNodesInsideGroup,
  getClosestNodeSide,
  getStrokeLocalBounds,
  hitTestStroke,
  hitTestStrokeHandle,
  isPointInStrokeSelectionBox,
  isRectInViewport,
  rectsIntersect,
  rotateStrokeByDelta,
  scaleStrokeFromHandle,
  screenToWorld,
  snapRotationAngle,
  translateStroke,
  zoomViewportAtPoint,
  type CanvasGroupLayoutAction,
  type StrokeHandleName,
} from "@/lib/canvas/canvasGeometry";
import { ANNOTATION_TOOL_DEFAULTS } from "@/lib/annotationPresets";
import {
  canRedoCanvas,
  canUndoCanvas,
  clearCanvasHistorySession,
  createCanvasHistory,
  loadCanvasHistorySession,
  pushCanvasHistory,
  redoCanvasHistory,
  saveCanvasHistorySession,
  undoCanvasHistory,
  type CanvasHistoryState,
} from "@/lib/canvas/canvasHistory";
import {
  collectEmbeddedCanvasFontCss,
  exportCanvasAsPngBlob,
  generateCanvasSvg,
} from "@/lib/canvas/canvasExporter";
import {
  CANVAS_SHAPE_CATALOG,
  getShapeDefaultDimensions,
  getShapeDefinition,
} from "@/lib/canvas/canvasShapes";
import { CanvasBackgroundLayer, type CanvasDraftShapePreview } from "./CanvasBackgroundLayer";
import { CanvasEdgeLayer, type DraftEdgePreview } from "./CanvasEdgeLayer";
import {
  CanvasNodeCard,
  type CanvasMediaLightboxPayload,
  type ResizeHandle,
} from "./CanvasNodeCard";
import { CanvasShapeGlyph } from "./CanvasShapeGlyph";
import { CanvasPdfPreview } from "./CanvasPdfPreview";
import {
  CanvasToolbar,
  type CanvasNodeStylePatch,
  type CanvasStrokeStylePatch,
  type CanvasTool,
} from "./CanvasToolbar";
import { CanvasMinimap } from "./CanvasMinimap";
import { CanvasFilePickerDialog } from "./CanvasFilePickerDialog";
import { WorkspaceImagePickerDialog } from "@/components/editor/WorkspaceImagePickerDialog";
import { StickerSidePanel } from "@/components/shared/StickerSidePanel";
import { imageLocalCache } from "@/components/editor/ImageNodeView";
import VideoPlayer from "@/components/editor/VideoPlayer";
import { resolveFilePreviewMeta } from "@/lib/canvas/canvasMediaResolver";
import { compressImageFile } from "@/lib/imageCompressor";
import { getImageFromIndexedDb, saveImageToIndexedDb } from "@/lib/imageStore";
import {
  hasStickerDragPayload,
  isKnownStickerCdnUrl,
  LUNO_STICKER_DRAG_MIME,
  parseStickerDragPayload,
  recordRecentSticker,
  type StickerSelectionPayload,
} from "@/lib/stickerCatalog";
import {
  blobToDataUrl,
  persistCustomStickerToWorkspace,
  resolveCachedStickerDataUrl,
  warmStickerCache,
} from "@/lib/stickerStore";
import {
  computeAnchoredProportionalResize,
  computeAnchoredRectResize,
  getRotateCursorForPoint,
} from "@/lib/selectionCursor";

export type CanvasSaveStatus =
  | "idle"
  | "saving"
  | "auto_saving"
  | "auto_saved"
  | "manually_saved"
  | "saved"
  | "unsaved"
  | "failed"
  | "unavailable";

export interface CanvasViewerLiveState {
  zoom: number;
  gridStyle: CanvasGridStyle;
  snapToGrid: boolean;
  showMinimap: boolean;
  nodeCount: number;
  edgeCount: number;
}

export interface CanvasEditorViewHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  setZoom: (zoom: number) => void;
  fitToScreen: () => void;
  cycleGrid: () => void;
  setGridStyle: (grid: CanvasGridStyle) => void;
  toggleSnap: () => void;
  toggleMinimap: () => void;
  undo: () => void;
  redo: () => void;
  exportPng: () => Promise<void>;
  exportSvg: () => void;
  copyJson: () => Promise<void>;
  insertSticker: (payload: StickerSelectionPayload) => Promise<void>;
  clearPendingStickerPosition: () => void;
  syncLayout: () => void;
}

interface CanvasEditorViewProps {
  note: Note;
  notes: Note[];
  paneId: string;
  isVisible: boolean;
  isSidebarOpen?: boolean;
  readOnly?: boolean;
  saveStatus: CanvasSaveStatus;
  lastEditedTime: number | null;
  onContentChange: (noteId: string, serializedJson: string) => void;
  onRequestSave: () => Promise<void> | void;
  onRequestSaveAs?: () => Promise<void> | void;
  onRequestShare?: () => void;
  isSharingLoading?: boolean;
  onOpenVersionHistory?: () => void;
  externalRightPanelOpen?: boolean;
  externalStickerPanelOpen?: boolean;
  onToggleExternalStickerPanel?: () => void;
  onRequestOpenExternalStickerPanel?: () => void;
  onWillOpenStickerPanel?: () => void;
  onRelockNote?: (noteId: string) => void;
  onSelectNote?: (noteId: string, split?: boolean) => void;
  onOpenWebTab?: (url: string, title?: string) => void;
  rootDirHandle?: FileSystemDirectoryHandle | null;
  assetBlobUrlMap?: Map<string, string>;
  resolveAssetDataUrl?: (assetPath: string) => Promise<string | null>;
  onViewerStateChange?: (state: CanvasViewerLiveState) => void;
}

function getRelativePathForNote(item: Note): string {
  const name = item.fileName || item.title || "";
  return item.folderPath ? `${item.folderPath}/${name}` : name;
}

function normalizeCanvasContent(content: string | null | undefined): string {
  return (content || "").replace(/\r\n/g, "\n");
}

const MAX_PENDING_EMITTED_SNAPSHOTS = 64;
const PEN_PALM_REJECTION_GRACE_MS = 800;
const PALM_TOUCH_MAX_DIM_PX = 28;
const MULTI_TOUCH_COOLDOWN_MS = 260;

function isStylusEraserEvent(e: {
  pointerType?: string;
  button?: number;
  buttons?: number;
}): boolean {
  return e.pointerType === "pen" && (e.button === 5 || ((e.buttons ?? 0) & 32) !== 0);
}

function extractPenPressure(
  pointerType: string,
  pressure: number,
  prevPressure?: number
): number | undefined {
  if (pointerType !== "pen" || !Number.isFinite(pressure) || pressure <= 0) {
    return undefined;
  }
  const clamped = Math.max(0.05, Math.min(1, pressure));
  const smoothed = prevPressure !== undefined ? prevPressure * 0.35 + clamped * 0.65 : clamped;
  return Math.round(smoothed * 1000) / 1000;
}

export const CanvasEditorView = forwardRef<CanvasEditorViewHandle, CanvasEditorViewProps>(
  function CanvasEditorView(
    {
      note,
      notes,
      paneId,
      isVisible,
      isSidebarOpen,
      readOnly = false,
      saveStatus,
      lastEditedTime,
      onContentChange,
      onRequestSave,
      onRequestSaveAs,
      onRequestShare,
      isSharingLoading = false,
      onOpenVersionHistory,
      externalRightPanelOpen = false,
      externalStickerPanelOpen,
      onToggleExternalStickerPanel,
      onRequestOpenExternalStickerPanel,
      onWillOpenStickerPanel,
      onRelockNote,
      onSelectNote,
      onOpenWebTab,
      rootDirHandle,
      assetBlobUrlMap,
      resolveAssetDataUrl,
      onViewerStateChange,
    },
    ref
  ) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const { customFonts } = useCustomFonts();
  const isDark =
    settings.colorScheme === "dark" ||
    (settings.colorScheme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches) ||
    (typeof document !== "undefined" && document.documentElement.classList.contains("dark"));
  const pack = settings.iconPack || "lucide";

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 1000,
    height: 700,
  });

  // Document & Undo/Redo State
  const initialParsedRef = useRef<ReturnType<typeof parseCanvasDocument> | null>(null);
  if (!initialParsedRef.current) {
    initialParsedRef.current = parseCanvasDocument(note.content);
  }
  const initialParsed = initialParsedRef.current;
  const [history, setHistory] = useState<CanvasHistoryState>(() => {
    const restored = loadCanvasHistorySession(note.id, note.content || "");
    if (restored) return restored;
    return createCanvasHistory(initialParsed.doc);
  });
  const [parseError, setParseError] = useState<boolean>(initialParsed.parseError);
  const doc = history.present;
  const prevSyncedNoteIdRef = useRef<string>(note.id);
  const prevSyncedContentRef = useRef<string>(normalizeCanvasContent(note.content));
  const lastEmittedContentRef = useRef<string>(normalizeCanvasContent(note.content));
  const pendingEmittedContentsRef = useRef<string[]>([]);

  const recordEmittedContent = useCallback((serialized: string) => {
    const normalized = normalizeCanvasContent(serialized);
    lastEmittedContentRef.current = normalized;
    const queue = pendingEmittedContentsRef.current;
    if (queue[queue.length - 1] !== normalized) {
      queue.push(normalized);
      if (queue.length > MAX_PENDING_EMITTED_SNAPSHOTS) {
        queue.splice(0, queue.length - MAX_PENDING_EMITTED_SNAPSHOTS);
      }
    }
  }, []);

  const fitViewportForSize = useCallback(
    (targetDoc: CanvasDocument, w: number, h: number): CanvasViewport => {
      const strokes = targetDoc.luno?.strokes || [];
      if (targetDoc.nodes.length > 0 || strokes.length > 0) {
        return computeFitViewport(targetDoc.nodes, strokes, w, h);
      }
      return { x: w / 2, y: h / 2, zoom: 1 };
    },
    []
  );

  // Viewport State (always fit-to-screen synchronously before first paint)
  const [viewport, setViewport] = useState<CanvasViewport>(() =>
    fitViewportForSize(initialParsed.doc, 1000, 700)
  );
  const viewportRef = useRef(viewport);
  const lastCommittedViewportRef = useRef<CanvasViewport>(viewport);

  const worldLayerRef = useRef<HTMLDivElement | null>(null);
  const edgeGroupRef = useRef<SVGGElement | null>(null);
  const backgroundDrawRef = useRef<(() => void) | null>(null);
  const overlayDrawRef = useRef<(() => void) | null>(null);

  const viewportSyncTimerRef = useRef<number | null>(null);
  const panRafRef = useRef<number | null>(null);
  const pendingPanViewportRef = useRef<CanvasViewport | null>(null);
  const wheelRafRef = useRef<number | null>(null);
  const dragRafRef = useRef<number | null>(null);

  const [isViewportInteracting, setIsViewportInteracting] = useState(false);
  const [isPointerInteracting, setIsPointerInteracting] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [transientNodes, setTransientNodes] = useState<CanvasNode[] | null>(null);
  const transientNodesRef = useRef<CanvasNode[] | null>(null);

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const onSelectNoteRef = useRef(onSelectNote);
  onSelectNoteRef.current = onSelectNote;
  const onOpenWebTabRef = useRef(onOpenWebTab);
  onOpenWebTabRef.current = onOpenWebTab;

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
    overlayDrawRef.current?.();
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
      const zoomShift = Math.abs(nextVp.zoom - prevCommitted.zoom) / Math.max(0.1, prevCommitted.zoom);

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

  const containerSizeRef = useRef(containerSize);
  containerSizeRef.current = containerSize;
  const latestDocRef = useRef(doc);
  latestDocRef.current = doc;

  const [stickerPanelOpen, setStickerPanelOpen] = useState(false);
  const isStickerPanelExternallyManaged = Boolean(
    onToggleExternalStickerPanel || onRequestOpenExternalStickerPanel
  );
  const effectiveStickerPanelOpen = isStickerPanelExternallyManaged
    ? Boolean(externalStickerPanelOpen)
    : stickerPanelOpen;
  const isRightDrawerOpen = Boolean(externalRightPanelOpen || effectiveStickerPanelOpen);

  const needsFitOnOpenRef = useRef<boolean>(true);
  const hasUserAdjustedViewportRef = useRef<boolean>(false);
  const hasMeasuredContainerRef = useRef<boolean>(false);
  const lastFittedSizeRef = useRef<{ width: number; height: number } | null>(null);
  const prevIsVisibleRef = useRef<boolean>(isVisible);
  const prevSidebarOpenRef = useRef<boolean | undefined>(isSidebarOpen);
  const prevRightDrawerOpenRef = useRef<boolean>(isRightDrawerOpen);
  const sidebarRefitDeadlineRef = useRef<number>(0);
  const sidebarSettleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (viewportSyncTimerRef.current !== null) window.clearTimeout(viewportSyncTimerRef.current);
      if (panRafRef.current !== null) window.cancelAnimationFrame(panRafRef.current);
      if (wheelRafRef.current !== null) window.cancelAnimationFrame(wheelRafRef.current);
      if (dragRafRef.current !== null) window.cancelAnimationFrame(dragRafRef.current);
      if (sidebarSettleTimerRef.current !== null) window.clearTimeout(sidebarSettleTimerRef.current);
    };
  }, []);

  // Sync external content changes (e.g., disk reload, version restore, unlock) before paint
  useLayoutEffect(() => {
    const incoming = note.content || "";
    const normalizedIncoming = normalizeCanvasContent(incoming);
    const noteSwitched = prevSyncedNoteIdRef.current !== note.id;
    const propContentChanged = prevSyncedContentRef.current !== normalizedIncoming;
    prevSyncedNoteIdRef.current = note.id;
    prevSyncedContentRef.current = normalizedIncoming;

    if (!noteSwitched) {
      if (!propContentChanged) return;
      if (normalizedIncoming === lastEmittedContentRef.current) {
        pendingEmittedContentsRef.current = [];
        return;
      }
      const pendingQueue = pendingEmittedContentsRef.current;
      const staleEchoIndex = pendingQueue.indexOf(normalizedIncoming);
      if (staleEchoIndex !== -1) {
        pendingEmittedContentsRef.current = pendingQueue.slice(staleEchoIndex + 1);
        return;
      }
    }

    const parsed = parseCanvasDocument(incoming);
    setParseError(parsed.parseError);
    const restoredHistory = noteSwitched ? loadCanvasHistorySession(note.id, incoming) : null;
    setHistory(restoredHistory || createCanvasHistory(parsed.doc));
    transientNodesRef.current = null;
    setTransientNodes(null);
    transientStrokeRef.current = null;
    setTransientStroke(null);
    transientErasedStrokesRef.current = null;
    setTransientErasedStrokes(null);
    lastEmittedContentRef.current = normalizedIncoming;
    pendingEmittedContentsRef.current = [];
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(null);
    setSelectedStrokeId(null);
    setEditingNodeId(null);
    needsFitOnOpenRef.current = true;
    hasUserAdjustedViewportRef.current = false;
    lastFittedSizeRef.current = null;
    if (!hasMeasuredContainerRef.current) {
      const { width, height } = containerSizeRef.current;
      commitViewport(fitViewportForSize(parsed.doc, width, height));
    }
  }, [note.id, note.content, fitViewportForSize, commitViewport]);

  useLayoutEffect(() => {
    needsFitOnOpenRef.current = true;
    hasUserAdjustedViewportRef.current = false;
    hasMeasuredContainerRef.current = false;
    lastFittedSizeRef.current = null;
  }, [note.id]);

  // Measure real container dimensions before paint and on visibility/resize changes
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
  }, [note.id, isVisible]);

  // Always auto-fit Canvas to screen whenever the left sidebar or any right drawer (Stickers / More / Version History) opens or closes
  useLayoutEffect(() => {
    const sidebarChanged = prevSidebarOpenRef.current !== isSidebarOpen;
    const wasSidebarDefined = prevSidebarOpenRef.current !== undefined;
    prevSidebarOpenRef.current = isSidebarOpen;

    const rightDrawerChanged = prevRightDrawerOpenRef.current !== isRightDrawerOpen;
    prevRightDrawerOpenRef.current = isRightDrawerOpen;

    const shouldRefitForSidebar = sidebarChanged && wasSidebarDefined && isSidebarOpen !== undefined;
    if (!shouldRefitForSidebar && !rightDrawerChanged) return;

    needsFitOnOpenRef.current = true;
    hasUserAdjustedViewportRef.current = false;
    lastFittedSizeRef.current = null;
    sidebarRefitDeadlineRef.current = Date.now() + 420;

    if (sidebarSettleTimerRef.current !== null) {
      window.clearTimeout(sidebarSettleTimerRef.current);
      sidebarSettleTimerRef.current = null;
    }

    if (!isVisible) return;

    const syncFitToLiveContainer = () => {
      const targetEl = containerRef.current;
      const domW = targetEl?.clientWidth || 0;
      const domH = targetEl?.clientHeight || 0;
      const liveW = domW > 100 ? domW : containerSizeRef.current.width;
      const liveH = domH > 100 ? domH : containerSizeRef.current.height;
      if (domW > 100 && domH > 100) {
        hasMeasuredContainerRef.current = true;
        setContainerSize((prev) =>
          prev.width === domW && prev.height === domH ? prev : { width: domW, height: domH }
        );
      }
      if (liveW > 100 && liveH > 100) {
        commitViewport(fitViewportForSize(latestDocRef.current, liveW, liveH));
        lastFittedSizeRef.current = { width: liveW, height: liveH };
        needsFitOnOpenRef.current = false;
      }
      backgroundDrawRef.current?.();
      overlayDrawRef.current?.();
    };

    syncFitToLiveContainer();

    sidebarSettleTimerRef.current = window.setTimeout(() => {
      sidebarSettleTimerRef.current = null;
      sidebarRefitDeadlineRef.current = 0;
      if (!containerRef.current || hasUserAdjustedViewportRef.current) return;
      syncFitToLiveContainer();
    }, 280);
  }, [isSidebarOpen, isRightDrawerOpen, isVisible, fitViewportForSize, commitViewport]);

  // Fit to screen before paint whenever opening, revealing from hidden tab, or settling layout
  useLayoutEffect(() => {
    if (!isVisible) {
      prevIsVisibleRef.current = false;
      return;
    }
    if (!prevIsVisibleRef.current) {
      prevIsVisibleRef.current = true;
      needsFitOnOpenRef.current = true;
      hasUserAdjustedViewportRef.current = false;
      lastFittedSizeRef.current = null;
    }
    if (!hasMeasuredContainerRef.current) return;
    if (containerSize.width <= 100 || containerSize.height <= 100) return;

    const withinSidebarTransition = Date.now() <= sidebarRefitDeadlineRef.current;
    const sizeChangedSinceLastFit =
      !lastFittedSizeRef.current ||
      lastFittedSizeRef.current.width !== containerSize.width ||
      lastFittedSizeRef.current.height !== containerSize.height;

    if (
      !needsFitOnOpenRef.current &&
      (withinSidebarTransition
        ? !sizeChangedSinceLastFit
        : hasUserAdjustedViewportRef.current || !sizeChangedSinceLastFit)
    ) {
      return;
    }

    commitViewport(fitViewportForSize(doc, containerSize.width, containerSize.height));
    lastFittedSizeRef.current = { width: containerSize.width, height: containerSize.height };
    needsFitOnOpenRef.current = false;
  }, [isVisible, containerSize.width, containerSize.height, doc, fitViewportForSize, commitViewport]);

  // Tool & interaction state
  const [activeTool, setActiveTool] = useState<CanvasTool>("select");
  const [spacePressed, setSpacePressed] = useState(false);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(() => new Set());
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [hasClipboardItems, setHasClipboardItems] = useState<boolean>(() => hasCanvasClipboardContent());
  const lastHandledPasteAtRef = useRef<number>(0);

  useEffect(() => {
    return subscribeCanvasClipboard(() => {
      setHasClipboardItems(hasCanvasClipboardContent());
    });
  }, []);
  const [gridStyle, setGridStyle] = useState<CanvasGridStyle>(
    initialParsed.doc.luno?.grid || "dots"
  );
  const [snapToGrid, setSnapToGrid] = useState<boolean>(
    Boolean(initialParsed.doc.luno?.snapToGrid)
  );
  const prevGridNoteIdRef = useRef<string>(note.id);
  useLayoutEffect(() => {
    if (prevGridNoteIdRef.current === note.id) return;
    prevGridNoteIdRef.current = note.id;
    const parsed = parseCanvasDocument(note.content || "");
    setGridStyle(parsed.doc.luno?.grid || "dots");
    setSnapToGrid(Boolean(parsed.doc.luno?.snapToGrid));
  }, [note.id, note.content]);
  const defaultPenColor = isDark
    ? ANNOTATION_TOOL_DEFAULTS.penColorDark
    : ANNOTATION_TOOL_DEFAULTS.penColorLight;
  const hasCustomPenColorRef = useRef(false);
  const [activeInsertShape, setActiveInsertShape] = useState<CanvasNodeShape>("rect");
  const [penColor, setPenColorState] = useState<CanvasColor>(defaultPenColor);
  const [penWidth, setPenWidth] = useState<number>(ANNOTATION_TOOL_DEFAULTS.penWidth);
  const [shapeBorderColor, setShapeBorderColor] = useState<string | null>(null);
  const [shapeBorderWidth, setShapeBorderWidth] = useState<number>(2);
  const [shapeNoStroke, setShapeNoStroke] = useState<boolean>(false);
  const [shapeFillColor, setShapeFillColor] = useState<string | null>(null);
  const [shapeFillOpacity, setShapeFillOpacity] = useState<number>(100);
  const [highlightColor, setHighlightColor] = useState<CanvasColor>(
    ANNOTATION_TOOL_DEFAULTS.highlightColor
  );
  const [highlightWidth, setHighlightWidth] = useState<number>(
    ANNOTATION_TOOL_DEFAULTS.highlightWidth
  );
  const [eraserWidth, setEraserWidth] = useState<number>(ANNOTATION_TOOL_DEFAULTS.eraserWidth);
  const [textFontSize, setTextFontSize] = useState<number | null>(null);
  const [fontFamily, setFontFamily] = useState<string | undefined>(undefined);
  const [textColor, setTextColor] = useState<string | undefined>(undefined);
  const [textAlign, setTextAlign] = useState<CanvasTextAlign>("center");
  const [verticalAlign, setVerticalAlign] = useState<CanvasVerticalAlign>("middle");
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
  const [transientStroke, setTransientStroke] = useState<CanvasStroke | null>(null);
  const transientStrokeRef = useRef<CanvasStroke | null>(null);
  const [transientErasedStrokes, setTransientErasedStrokes] = useState<CanvasStroke[] | null>(null);
  const transientErasedStrokesRef = useRef<CanvasStroke[] | null>(null);
  const [hoverCursor, setHoverCursor] = useState<string | null>(null);

  useEffect(() => {
    if (!hasCustomPenColorRef.current) {
      setPenColorState(defaultPenColor);
    }
  }, [defaultPenColor]);

  const handlePenColorChange = useCallback((nextColor: CanvasColor) => {
    hasCustomPenColorRef.current = true;
    setPenColorState(nextColor);
  }, []);

  const handleSelectTool = useCallback((tool: CanvasTool) => {
    setActiveTool(tool);
    setHoverCursor(null);
    if (tool !== "select") {
      setSelectedNodeIds(new Set());
      setSelectedEdgeId(null);
      setSelectedStrokeId(null);
      setEditingNodeId(null);
    }
  }, []);

  const handleSelectInsertShape = useCallback(
    (shape: CanvasNodeShape) => {
      setActiveInsertShape(shape);
      handleSelectTool("shape");
    },
    [handleSelectTool]
  );

  const [showMinimap, setShowMinimap] = useState<boolean>(() => loadPersistedCanvasMinimapOpen());

  // Sync persisted Mini Map visibility across open panes
  useEffect(() => {
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<{ open?: boolean }>).detail;
      if (typeof detail?.open === "boolean") {
        setShowMinimap(detail.open);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === CANVAS_MINIMAP_OPEN_STORAGE_KEY) {
        setShowMinimap(loadPersistedCanvasMinimapOpen());
      }
    };
    window.addEventListener(CANVAS_MINIMAP_SYNC_EVENT, handleSync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(CANVAS_MINIMAP_SYNC_EVENT, handleSync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [currentMatchIndex, setCurrentMatchIndex] = useState<number>(-1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [draftTextRect, setDraftTextRect] = useState<CanvasRect | null>(null);
  const draftTextRectRef = useRef<CanvasRect | null>(null);
  const [draftShape, setDraftShape] = useState<CanvasDraftShapePreview | null>(null);
  const draftShapeRef = useRef<CanvasDraftShapePreview | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<CanvasRect | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState<CanvasAlignmentGuide[]>([]);
  const pendingGuidesRef = useRef<CanvasAlignmentGuide[]>([]);
  const [draftEdge, setDraftEdge] = useState<DraftEdgePreview | null>(null);
  const [activeStroke, setActiveStroke] = useState<CanvasStroke | null>(null);
  const activeStrokeRef = useRef<CanvasStroke | null>(null);
  const activeTouchesRef = useRef<Map<number, CanvasPoint>>(new Map());
  const isPenHoveringRef = useRef<boolean>(false);
  const lastPenActivityAtRef = useRef<number>(0);
  const multiTouchCooldownUntilRef = useRef<number>(0);

  // Dialogs & Lightbox state
  const [filePickerOpen, setFilePickerOpen] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [workspaceImageDialogOpen, setWorkspaceImageDialogOpen] = useState(false);
  const stickerInsertStaggerRef = useRef(0);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const assetBlobUrlMapRef = useRef<Map<string, string>>(assetBlobUrlMap || new Map());
  if (assetBlobUrlMap && assetBlobUrlMapRef.current !== assetBlobUrlMap) {
    assetBlobUrlMapRef.current = assetBlobUrlMap;
  }
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [linkTitleInput, setLinkTitleInput] = useState("");
  const [editingLinkNodeId, setEditingLinkNodeId] = useState<string | null>(null);
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<CanvasMediaLightboxPayload | null>(null);
  const pendingAddWorldPosRef = useRef<CanvasPoint | null>(null);
  const contextWorldPosRef = useRef<CanvasPoint>({ x: 0, y: 0 });

  // Commit document mutation and notify Editor save pipeline
  const commitDoc = useCallback(
    (updater: (prev: CanvasDocument) => CanvasDocument, coalesceKey?: string) => {
      hasUserAdjustedViewportRef.current = true;
      setHistory((prevHistory) => {
        const nextDoc = updater(prevHistory.present);
        if (nextDoc === prevHistory.present) return prevHistory;
        const serialized = serializeCanvasDocument(nextDoc);
        const nextHistory = pushCanvasHistory(prevHistory, nextDoc, coalesceKey);
        saveCanvasHistorySession(note.id, nextHistory, serialized);
        recordEmittedContent(serialized);
        queueMicrotask(() => {
          onContentChange(note.id, serialized);
        });
        return nextHistory;
      });
    },
    [note.id, onContentChange, recordEmittedContent]
  );

  const handleUndo = useCallback(() => {
    if (readOnly) return;
    setHistory((prev) => {
      if (!canUndoCanvas(prev)) return prev;
      const next = undoCanvasHistory(prev);
      const serialized = serializeCanvasDocument(next.present);
      saveCanvasHistorySession(note.id, next, serialized);
      recordEmittedContent(serialized);
      queueMicrotask(() => onContentChange(note.id, serialized));
      return next;
    });
  }, [readOnly, note.id, onContentChange, recordEmittedContent]);

  const handleRedo = useCallback(() => {
    if (readOnly) return;
    setHistory((prev) => {
      if (!canRedoCanvas(prev)) return prev;
      const next = redoCanvasHistory(prev);
      const serialized = serializeCanvasDocument(next.present);
      saveCanvasHistorySession(note.id, next, serialized);
      recordEmittedContent(serialized);
      queueMicrotask(() => onContentChange(note.id, serialized));
      return next;
    });
  }, [readOnly, note.id, onContentChange, recordEmittedContent]);

  // Listen for canvas jump-to-node events from RightPanel Outline
  useEffect(() => {
    const handleFocusNode = (e: Event) => {
      const detail = (e as CustomEvent<{ noteId?: string; nodeId?: string }>).detail;
      if (!detail || detail.noteId !== note.id || !detail.nodeId) return;
      const target = doc.nodes.find((n) => n.id === detail.nodeId);
      if (!target) return;
      const zoom = Math.max(viewportRef.current.zoom, 0.85);
      commitViewport({
        zoom,
        x: containerSize.width / 2 - (target.x + target.width / 2) * zoom,
        y: containerSize.height / 2 - (target.y + target.height / 2) * zoom,
      });
      setSelectedNodeIds(new Set([target.id]));
      setSelectedEdgeId(null);
    };
    window.addEventListener("luno:canvas-focus-node", handleFocusNode);
    return () => window.removeEventListener("luno:canvas-focus-node", handleFocusNode);
  }, [note.id, doc.nodes, containerSize.width, containerSize.height, commitViewport]);

  const getViewportCenterWorld = useCallback((): CanvasPoint => {
    if (pendingAddWorldPosRef.current) {
      const pt = pendingAddWorldPosRef.current;
      pendingAddWorldPosRef.current = null;
      return pt;
    }
    return screenToWorld(
      { x: containerSize.width / 2, y: containerSize.height / 2 },
      viewportRef.current
    );
  }, [containerSize.width, containerSize.height]);

  const baseEditorFontSize = settings.editorFontSize ?? 15;

  const addNodeAt = useCallback(
    (newNode: CanvasNode) => {
      commitDoc((prev) => ({
        ...prev,
        nodes: [...prev.nodes, newNode],
      }));
      setSelectedNodeIds(new Set([newNode.id]));
      setSelectedEdgeId(null);
      setSelectedStrokeId(null);
    },
    [commitDoc]
  );

  const handleAddTextCard = useCallback(
    (
      worldPos?: CanvasPoint,
      shape: CanvasNodeShape = "card",
      customBounds?: { x: number; y: number; width: number; height: number },
      options?: { enterEdit?: boolean; applyShapeStyle?: boolean }
    ) => {
      const center = worldPos || getViewportCenterWorld();
      const { width: defaultW, height: defaultH } = getShapeDefaultDimensions(shape);
      const width = customBounds ? Math.max(MIN_NODE_WIDTH, Math.round(customBounds.width)) : defaultW;
      const height = customBounds ? Math.max(MIN_NODE_HEIGHT, Math.round(customBounds.height)) : defaultH;
      const id = `node-${crypto.randomUUID().slice(0, 8)}`;
      const customFontScale =
        textFontSize !== null && textFontSize !== baseEditorFontSize
          ? Number((textFontSize / baseEditorFontSize).toFixed(3))
          : undefined;
      const useShapeStyle = Boolean(options?.applyShapeStyle && shape !== "card" && shape !== "sticky");
      addNodeAt({
        id,
        type: "text",
        x: customBounds ? Math.round(customBounds.x) : Math.round(center.x - width / 2),
        y: customBounds ? Math.round(customBounds.y) : Math.round(center.y - height / 2),
        width,
        height,
        text: "",
        ...(shape !== "card" ? { shape } : {}),
        ...(shape === "sticky" ? { color: "3" } : {}),
        ...(useShapeStyle && shapeBorderColor ? { borderColor: shapeBorderColor } : {}),
        ...(useShapeStyle && shapeBorderWidth !== 2 ? { borderWidth: shapeBorderWidth } : {}),
        ...(useShapeStyle && shapeNoStroke ? { noStroke: true } : {}),
        ...(useShapeStyle && shapeFillColor ? { fillColor: shapeFillColor } : {}),
        ...(useShapeStyle && shapeFillColor && shapeFillColor !== "none" && shapeFillOpacity !== 100
          ? { fillOpacity: shapeFillOpacity }
          : {}),
        ...(customFontScale && customFontScale !== 1 ? { fontScale: customFontScale } : {}),
        ...(fontFamily ? { fontFamily } : {}),
        ...(textColor ? { textColor } : {}),
        ...(textAlign !== "center" ? { textAlign } : {}),
        ...(verticalAlign !== "middle" ? { verticalAlign } : {}),
      });
      if (options?.enterEdit !== false) {
        setEditingNodeId(id);
      }
      setActiveTool("select");
    },
    [
      addNodeAt,
      getViewportCenterWorld,
      textFontSize,
      baseEditorFontSize,
      fontFamily,
      textColor,
      textAlign,
      verticalAlign,
      shapeBorderColor,
      shapeBorderWidth,
      shapeNoStroke,
      shapeFillColor,
      shapeFillOpacity,
    ]
  );

  const handleAddGroup = useCallback(
    (worldPos?: CanvasPoint) => {
      const center = worldPos || getViewportCenterWorld();
      const width = 420;
      const height = 300;
      const id = `group-${crypto.randomUUID().slice(0, 8)}`;
      addNodeAt({
        id,
        type: "group",
        x: Math.round(center.x - width / 2),
        y: Math.round(center.y - height / 2),
        width,
        height,
        label: t("canvas.untitledGroup"),
        color: "5",
      });
      setEditingNodeId(id);
      setActiveTool("select");
    },
    [addNodeAt, getViewportCenterWorld, t]
  );

  const handleAddFileNode = useCallback(
    (targetNote: Note, worldPos?: CanvasPoint) => {
      const center = worldPos || getViewportCenterWorld();
      const relPath = getRelativePathForNote(targetNote);
      const { kind } = resolveFilePreviewMeta(relPath, targetNote);
      const width =
        kind === "audio"
          ? 320
          : kind === "video" || kind === "pdf" || kind === "html" || kind === "canvas"
          ? 340
          : 290;
      const height =
        kind === "audio"
          ? 48
          : kind === "video" || kind === "pdf" || kind === "html" || kind === "canvas"
          ? 250
          : 200;
      const id = `file-${crypto.randomUUID().slice(0, 8)}`;
      addNodeAt({
        id,
        type: "file",
        x: Math.round(center.x - width / 2),
        y: Math.round(center.y - height / 2),
        width,
        height,
        file: relPath,
      });
      setActiveTool("select");
    },
    [addNodeAt, getViewportCenterWorld]
  );

  const handleAddImageNode = useCallback(
    (fileOrUrl: string, options?: { worldPos?: CanvasPoint | null; subpath?: string }) => {
      const center = options?.worldPos || pendingAddWorldPosRef.current || getViewportCenterWorld();
      const width = 320;
      const height = 240;
      const id = `file-${crypto.randomUUID().slice(0, 8)}`;
      addNodeAt({
        id,
        type: "file",
        x: Math.round(center.x - width / 2),
        y: Math.round(center.y - height / 2),
        width,
        height,
        file: fileOrUrl,
        ...(options?.subpath ? { subpath: options.subpath } : {}),
      });
      pendingAddWorldPosRef.current = null;
      setActiveTool("select");
    },
    [addNodeAt, getViewportCenterWorld]
  );

  const syncCanvasLayout = useCallback(() => {
    const syncOnce = () => {
      const el = containerRef.current;
      if (el && el.clientWidth > 100 && el.clientHeight > 100) {
        const w = el.clientWidth;
        const h = el.clientHeight;
        hasMeasuredContainerRef.current = true;
        setContainerSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
        if (
          !hasUserAdjustedViewportRef.current &&
          (needsFitOnOpenRef.current ||
            Date.now() <= sidebarRefitDeadlineRef.current ||
            !lastFittedSizeRef.current ||
            lastFittedSizeRef.current.width !== w ||
            lastFittedSizeRef.current.height !== h)
        ) {
          commitViewport(fitViewportForSize(latestDocRef.current, w, h));
          lastFittedSizeRef.current = { width: w, height: h };
          needsFitOnOpenRef.current = false;
        }
      }
      backgroundDrawRef.current?.();
      overlayDrawRef.current?.();
    };
    syncOnce();
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(syncOnce);
    }
  }, [commitViewport, fitViewportForSize]);

  // Re-sync Canvas viewport & background grid cleanly after right drawer transitions settle
  useEffect(() => {
    if (!isVisible) return;
    const rafId = window.requestAnimationFrame(() => syncCanvasLayout());
    const settleId = window.setTimeout(() => syncCanvasLayout(), 280);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleId);
    };
  }, [effectiveStickerPanelOpen, externalRightPanelOpen, isVisible, syncCanvasLayout]);

  // Close docked Canvas sticker panel when an external right panel (More / Version History) opens or view becomes read-only
  useEffect(() => {
    if ((externalRightPanelOpen || readOnly) && stickerPanelOpen) {
      setStickerPanelOpen(false);
      pendingAddWorldPosRef.current = null;
    }
  }, [externalRightPanelOpen, readOnly, stickerPanelOpen]);

  const toggleStickerPanel = useCallback(() => {
    if (onToggleExternalStickerPanel) {
      pendingAddWorldPosRef.current = null;
      stickerInsertStaggerRef.current = 0;
      onToggleExternalStickerPanel();
      return;
    }
    setStickerPanelOpen((prev) => {
      if (prev) {
        pendingAddWorldPosRef.current = null;
        return false;
      }
      pendingAddWorldPosRef.current = null;
      stickerInsertStaggerRef.current = 0;
      onWillOpenStickerPanel?.();
      return true;
    });
  }, [onToggleExternalStickerPanel, onWillOpenStickerPanel]);

  const openStickerPanelAt = useCallback(
    (worldPos?: CanvasPoint | null) => {
      pendingAddWorldPosRef.current = worldPos ?? null;
      stickerInsertStaggerRef.current = 0;
      if (onRequestOpenExternalStickerPanel) {
        onRequestOpenExternalStickerPanel();
        return;
      }
      onWillOpenStickerPanel?.();
      setStickerPanelOpen(true);
    },
    [onRequestOpenExternalStickerPanel, onWillOpenStickerPanel]
  );

  const handleInsertSticker = useCallback(
    async (payload: StickerSelectionPayload, worldPos?: CanvasPoint | null) => {
      const explicitPos = worldPos || pendingAddWorldPosRef.current;
      const baseCenter = explicitPos || getViewportCenterWorld();
      const stagger = explicitPos ? 0 : (stickerInsertStaggerRef.current % 5) * 24;
      if (!explicitPos) {
        stickerInsertStaggerRef.current += 1;
      }
      const center = { x: baseCenter.x + stagger, y: baseCenter.y + stagger };
      const size = 128;
      let targetFile = payload.url;

      if (payload.packId === "custom" && payload.customStickerId) {
        const persisted = await persistCustomStickerToWorkspace(
          payload.customStickerId,
          rootDirHandle
        );
        if (!persisted) return;
        targetFile = persisted.relativePath;
        imageLocalCache.set(persisted.relativePath, persisted.previewUrl);
        assetBlobUrlMapRef.current.set(persisted.relativePath, persisted.previewUrl);
      } else if (payload.url) {
        warmStickerCache(payload.url);
      }

      if (!targetFile) return;

      recordRecentSticker({
        id: payload.id,
        label: payload.label,
        packId: payload.packId,
        url: payload.packId === "custom" ? "" : payload.url,
        customStickerId: payload.customStickerId,
        mimeType: payload.mimeType,
      });

      const id = `sticker-${crypto.randomUUID().slice(0, 8)}`;
      addNodeAt({
        id,
        type: "file",
        x: Math.round(center.x - size / 2),
        y: Math.round(center.y - size / 2),
        width: size,
        height: size,
        file: targetFile,
        subpath: "#sticker",
      });
      pendingAddWorldPosRef.current = null;
      setActiveTool("select");
    },
    [addNodeAt, getViewportCenterWorld, rootDirHandle]
  );

  const handleApplyImageUrl = useCallback(() => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    const normalizedInput =
      !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && trimmed.includes(".")
        ? `https://${trimmed}`
        : trimmed;
    let safeUrl = "";
    try {
      const parsed = new URL(normalizedInput);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        safeUrl = parsed.href;
      }
    } catch {
      safeUrl = "";
    }
    if (!safeUrl) {
      toast({
        title: t("common.error"),
        description: t("canvas.invalidLinkUrl"),
        variant: "destructive",
      });
      return;
    }
    handleAddImageNode(safeUrl, { subpath: "#image" });
    setImageUrlInput("");
    setImageDialogOpen(false);
  }, [imageUrlInput, handleAddImageNode, t]);

  const handleInsertWorkspaceImage = useCallback(
    (targetNote: Note, relativePath: string, blobUrl?: string) => {
      const normalizedRelPath = targetNote.fileName
        ? targetNote.folderPath
          ? `${targetNote.folderPath}/${targetNote.fileName}`.replace(/\\/g, "/").replace(/^\/+/, "")
          : targetNote.fileName.replace(/\\/g, "/").replace(/^\/+/, "")
        : relativePath.replace(/\\/g, "/").replace(/^(\.\.\/)+/, "").replace(/^\/+/, "");

      let decodedRelPath = normalizedRelPath;
      try {
        decodedRelPath = decodeURIComponent(normalizedRelPath);
      } catch {
        /* ignore */
      }

      if (blobUrl) {
        imageLocalCache.set(normalizedRelPath, blobUrl);
        imageLocalCache.set(decodedRelPath, blobUrl);
        assetBlobUrlMapRef.current.set(normalizedRelPath, blobUrl);
        assetBlobUrlMapRef.current.set(decodedRelPath, blobUrl);
      }

      handleAddImageNode(decodedRelPath, { subpath: "#image" });
      setWorkspaceImageDialogOpen(false);
    },
    [handleAddImageNode]
  );

  const handleImageUpload = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      const isImageFile =
        file.type.startsWith("image/") ||
        /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif|tiff?)$/i.test(file.name || "");
      if (!isImageFile) {
        toast({
          title: t("common.error"),
          description: t("editor.invalidImageFile"),
          variant: "destructive",
        });
        return;
      }

      const rawName = (file.name || `image_${Date.now()}.png`).replace(/[\\/:*?"<>|]+/g, "_");
      let finalBlob: Blob = file;
      try {
        const compressed = await compressImageFile(file);
        if (compressed?.blob) {
          finalBlob = compressed.blob;
        }
      } catch {
        finalBlob = file;
      }

      let uniqueTargetName = rawName;
      const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
      if (electronAPI?.getSavedWorkspace && electronAPI?.readDirectoryFiles) {
        try {
          const saved = await electronAPI.getSavedWorkspace();
          if (saved?.folderPath) {
            const attachmentsFolder = `${saved.folderPath}/attachments`;
            const existingFiles = (await electronAPI.readDirectoryFiles(attachmentsFolder)) || [];
            const existingNames = new Set(
              existingFiles.map((f) => (typeof f === "string" ? f : f?.name))
            );
            const lastDot = rawName.lastIndexOf(".");
            const baseName = lastDot > 0 ? rawName.slice(0, lastDot) : rawName;
            const ext = lastDot > 0 ? rawName.slice(lastDot) : "";
            let counter = 1;
            while (existingNames.has(uniqueTargetName)) {
              uniqueTargetName = `${baseName} ${counter}${ext}`;
              counter += 1;
            }
          }
        } catch {
          /* ignore */
        }
      }

      const relPath = `attachments/${uniqueTargetName}`;
      const blobUrl = URL.createObjectURL(finalBlob);
      imageLocalCache.set(relPath, blobUrl);
      imageLocalCache.set(uniqueTargetName, blobUrl);
      assetBlobUrlMapRef.current.set(relPath, blobUrl);
      assetBlobUrlMapRef.current.set(uniqueTargetName, blobUrl);

      handleAddImageNode(relPath, { subpath: "#image" });

      void saveImageToIndexedDb(relPath, finalBlob).catch(() => {
        /* ignore */
      });

      // Persist to Electron workspace attachments/ folder
      if (electronAPI?.getSavedWorkspace) {
        void (async () => {
          try {
            const saved = await electronAPI.getSavedWorkspace();
            if (!saved?.folderPath) return;
            const fullAttachmentPath = `${saved.folderPath}/attachments/${uniqueTargetName}`;
            if (electronAPI.writeFileBuffer) {
              const buffer = await finalBlob.arrayBuffer();
              await electronAPI.writeFileBuffer({ fullPath: fullAttachmentPath, buffer });
            }
          } catch (err) {
            console.warn("Failed to save canvas image attachment in Electron workspace:", err);
          }
        })();
      }

      // Persist to Web File System Access API attachments/ folder
      if (rootDirHandle) {
        void (async () => {
          try {
            const attachmentsDir = await rootDirHandle.getDirectoryHandle("attachments", { create: true });
            const fileHandle = await attachmentsDir.getFileHandle(uniqueTargetName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(finalBlob);
            await writable.close();
          } catch (err) {
            console.warn("Failed to save canvas image attachment to workspace folder:", err);
          }
        })();
      }
    },
    [handleAddImageNode, rootDirHandle, t]
  );

  const openAddLinkDialog = useCallback((worldPos?: CanvasPoint | null) => {
    pendingAddWorldPosRef.current = worldPos ?? null;
    setEditingLinkNodeId(null);
    setLinkUrlInput("");
    setLinkTitleInput("");
    setLinkDialogOpen(true);
  }, []);

  const openEditLinkDialog = useCallback((target: CanvasLinkNode) => {
    setEditingNodeId(null);
    pendingAddWorldPosRef.current = null;
    setEditingLinkNodeId(target.id);
    setLinkUrlInput(target.url || "");
    setLinkTitleInput(target.title || "");
    setLinkDialogOpen(true);
  }, []);

  const handleSaveLinkNode = useCallback(() => {
    const trimmedUrl = linkUrlInput.trim();
    const normalizedInput =
      trimmedUrl && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmedUrl) && trimmedUrl.includes(".")
        ? `https://${trimmedUrl}`
        : trimmedUrl;
    const safeUrl = sanitizeCanvasLinkUrl(normalizedInput);
    if (!safeUrl) {
      toast({
        title: t("common.error"),
        description: t("canvas.invalidLinkUrl"),
        variant: "destructive",
      });
      return;
    }
    const trimmedTitle = linkTitleInput.trim();

    if (editingLinkNodeId) {
      commitDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== editingLinkNodeId || n.type !== "link") return n;
          const next: CanvasLinkNode = { ...n, url: safeUrl };
          if (trimmedTitle) {
            next.title = trimmedTitle;
          } else {
            delete next.title;
          }
          return next;
        }),
      }));
    } else {
      const center = pendingAddWorldPosRef.current || getViewportCenterWorld();
      const width = 440;
      const height = 300;
      const id = `link-${crypto.randomUUID().slice(0, 8)}`;
      addNodeAt({
        id,
        type: "link",
        x: Math.round(center.x - width / 2),
        y: Math.round(center.y - height / 2),
        width,
        height,
        url: safeUrl,
        ...(trimmedTitle ? { title: trimmedTitle } : {}),
      });
    }

    pendingAddWorldPosRef.current = null;
    setEditingLinkNodeId(null);
    setLinkDialogOpen(false);
    setLinkUrlInput("");
    setLinkTitleInput("");
    setActiveTool("select");
  }, [linkUrlInput, linkTitleInput, editingLinkNodeId, commitDoc, getViewportCenterWorld, addNodeAt, t]);

  const handleDeleteSelection = useCallback(() => {
    if (readOnly) return;
    if (selectedStrokeId) {
      commitDoc((prev) => ({
        ...prev,
        luno: {
          ...(prev.luno || { version: 1 }),
          strokes: (prev.luno?.strokes || []).filter((s) => s.id !== selectedStrokeId),
        },
      }));
      setSelectedStrokeId(null);
      return;
    }
    if (selectedEdgeId) {
      commitDoc((prev) => ({
        ...prev,
        edges: prev.edges.filter((edge) => edge.id !== selectedEdgeId),
      }));
      setSelectedEdgeId(null);
      return;
    }
    if (selectedNodeIds.size === 0) return;
    commitDoc((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => !selectedNodeIds.has(n.id)),
      edges: prev.edges.filter(
        (e) => !selectedNodeIds.has(e.fromNode) && !selectedNodeIds.has(e.toNode)
      ),
    }));
    setSelectedNodeIds(new Set());
  }, [readOnly, selectedStrokeId, selectedEdgeId, selectedNodeIds, commitDoc]);

  const handleDuplicateSelection = useCallback(() => {
    if (readOnly) return;
    if (selectedStrokeId) {
      const targetStroke = (latestDocRef.current.luno?.strokes || []).find(
        (s) => s.id === selectedStrokeId
      );
      if (!targetStroke) return;
      const cloned: CanvasStroke = {
        ...translateStroke(targetStroke, 24, 24),
        id: `stroke-${crypto.randomUUID().slice(0, 8)}`,
      };
      commitDoc((prev) => ({
        ...prev,
        luno: {
          ...(prev.luno || { version: 1 }),
          strokes: [...(prev.luno?.strokes || []), cloned],
        },
      }));
      setSelectedStrokeId(cloned.id);
      setSelectedNodeIds(new Set());
      setSelectedEdgeId(null);
      return;
    }
    if (selectedNodeIds.size === 0) return;
    const { nodes: selected, edges: internalEdges } = collectCanvasSubgraph(doc, selectedNodeIds);
    if (selected.length === 0) return;
    const { nodes: clones, edges: clonedEdges } = cloneCanvasSubgraph(selected, internalEdges, {
      offsetX: 28,
      offsetY: 28,
    });
    commitDoc((prev) => ({
      ...prev,
      nodes: [...prev.nodes, ...clones],
      edges: [...prev.edges, ...clonedEdges],
    }));
    setSelectedNodeIds(new Set(clones.map((c) => c.id)));
    setSelectedEdgeId(null);
    setSelectedStrokeId(null);
  }, [readOnly, selectedStrokeId, selectedNodeIds, doc, commitDoc]);

  const copyOrCutSelection = useCallback(
    async (mode: "copy" | "cut") => {
      if (selectedNodeIds.size === 0) return;
      if (mode === "cut" && readOnly) return;
      const { nodes: selected, edges: internalEdges } = collectCanvasSubgraph(doc, selectedNodeIds);
      if (selected.length === 0) return;
      const serialized = setCanvasClipboardSelection(selected, internalEdges, note.id);
      if (!serialized) return;

      if (mode === "cut") {
        const cutIds = new Set(selected.map((n) => n.id));
        commitDoc((prev) => ({
          ...prev,
          nodes: prev.nodes.filter((n) => !cutIds.has(n.id)),
          edges: prev.edges.filter((e) => !cutIds.has(e.fromNode) && !cutIds.has(e.toNode)),
        }));
        setSelectedNodeIds(new Set());
        setSelectedEdgeId(null);
      }

      const hadCanvasFocus =
        typeof document !== "undefined" &&
        Boolean(
          containerRef.current &&
            (document.activeElement === containerRef.current || containerRef.current.contains(document.activeElement))
        );
      await copyToClipboard(serialized);
      if (hadCanvasFocus) {
        containerRef.current?.focus({ preventScroll: true });
      }
      toast({
        title:
          mode === "cut"
            ? selected.length === 1
              ? t("canvas.cutCardsOne")
              : t("canvas.cutCardsMany", { count: selected.length })
            : selected.length === 1
            ? t("canvas.copiedCardsOne")
            : t("canvas.copiedCardsMany", { count: selected.length }),
        description:
          mode === "cut" ? t("canvas.cutCardsDesc") : t("canvas.copiedCardsDesc"),
      });
    },
    [readOnly, selectedNodeIds, doc, note.id, commitDoc, t]
  );

  const handleCopySelection = useCallback(() => copyOrCutSelection("copy"), [copyOrCutSelection]);
  const handleCutSelection = useCallback(() => copyOrCutSelection("cut"), [copyOrCutSelection]);

  const handlePasteFromClipboard = useCallback(
    async (options?: { anchorWorldPos?: CanvasPoint; explicitClipboardText?: string }) => {
      if (readOnly) return;
      const clipboardText =
        options?.explicitClipboardText !== undefined
          ? options.explicitClipboardText
          : await readSystemClipboardText();
      const resolved = resolveCanvasPasteFromTexts(clipboardText);
      if (!resolved) return;

      if (resolved.kind === "external-text") {
        const anchor = options?.anchorWorldPos ?? getViewportCenterWorld();
        const pastedNode = buildExternalPasteNode(resolved.text, anchor);
        commitDoc((prev) => ({
          ...prev,
          nodes: [...prev.nodes, pastedNode],
        }));
        setSelectedNodeIds(new Set([pastedNode.id]));
        setSelectedEdgeId(null);
        setActiveTool("select");
        return;
      }

      const clip = getCanvasClipboardSnapshot();
      let clones: CanvasNode[];
      let clonedEdges: CanvasEdge[];

      if (options?.anchorWorldPos) {
        const cloned = cloneCanvasSubgraph(resolved.nodes, resolved.edges, {
          anchorCenter: options.anchorWorldPos,
          offsetX: 0,
          offsetY: 0,
        });
        clones = cloned.nodes;
        clonedEdges = cloned.edges;
      } else {
        const step = incrementCanvasClipboardPasteCount();
        const bbox = getNodesBoundingBox(resolved.nodes);
        const sameCanvas = Boolean(resolved.fromInternalMemory && clip?.sourceCanvasId === note.id);
        const hasViewportSize = containerSize.width > 0 && containerSize.height > 0;
        const sourceVisibleInView =
          !hasViewportSize ||
          (bbox
            ? isRectInViewport(bbox, viewportRef.current, containerSize.width, containerSize.height, 80)
            : true);

        if (sameCanvas && sourceVisibleInView) {
          const cloned = cloneCanvasSubgraph(resolved.nodes, resolved.edges, {
            offsetX: 28 * step,
            offsetY: 28 * step,
          });
          clones = cloned.nodes;
          clonedEdges = cloned.edges;
        } else {
          const center = getViewportCenterWorld();
          const stagger = Math.max(0, step - 1) * 24;
          const cloned = cloneCanvasSubgraph(resolved.nodes, resolved.edges, {
            anchorCenter: center,
            offsetX: stagger,
            offsetY: stagger,
          });
          clones = cloned.nodes;
          clonedEdges = cloned.edges;
        }
      }

      if (clones.length === 0) return;
      commitDoc((prev) => ({
        ...prev,
        nodes: [...prev.nodes, ...clones],
        edges: [...prev.edges, ...clonedEdges],
      }));
      setSelectedNodeIds(new Set(clones.map((c) => c.id)));
      setSelectedEdgeId(null);
      setActiveTool("select");
    },
    [readOnly, note.id, containerSize.width, containerSize.height, getViewportCenterWorld, commitDoc]
  );

  const handleFitToScreen = useCallback(() => {
    const fitted = computeFitViewport(
      doc.nodes,
      doc.luno?.strokes || [],
      containerSize.width,
      containerSize.height
    );
    commitViewport(fitted);
  }, [doc.nodes, doc.luno?.strokes, containerSize.width, containerSize.height, commitViewport]);

  const handleZoomIn = useCallback(() => {
    hasUserAdjustedViewportRef.current = true;
    commitViewport(
      zoomViewportAtPoint(viewportRef.current, viewportRef.current.zoom * 1.2, {
        x: containerSize.width / 2,
        y: containerSize.height / 2,
      })
    );
  }, [containerSize.width, containerSize.height, commitViewport]);

  const handleZoomOut = useCallback(() => {
    hasUserAdjustedViewportRef.current = true;
    commitViewport(
      zoomViewportAtPoint(viewportRef.current, viewportRef.current.zoom / 1.2, {
        x: containerSize.width / 2,
        y: containerSize.height / 2,
      })
    );
  }, [containerSize.width, containerSize.height, commitViewport]);

  const handleResetZoom = useCallback(() => {
    hasUserAdjustedViewportRef.current = true;
    commitViewport(
      zoomViewportAtPoint(viewportRef.current, 1, {
        x: containerSize.width / 2,
        y: containerSize.height / 2,
      })
    );
  }, [containerSize.width, containerSize.height, commitViewport]);

  const handleSetZoom = useCallback(
    (nextZoom: number) => {
      hasUserAdjustedViewportRef.current = true;
      commitViewport(
        zoomViewportAtPoint(viewportRef.current, nextZoom, {
          x: containerSize.width / 2,
          y: containerSize.height / 2,
        })
      );
    },
    [containerSize.width, containerSize.height, commitViewport]
  );

  const handleSetGridStyle = useCallback(
    (nextGrid: CanvasGridStyle) => {
      setGridStyle(nextGrid);
      commitDoc((prev) => ({
        ...prev,
        luno: { ...(prev.luno || { version: 1 }), grid: nextGrid },
      }));
    },
    [commitDoc]
  );

  const handleCycleGrid = useCallback(() => {
    const nextGrid: CanvasGridStyle =
      gridStyle === "dots" ? "lines" : gridStyle === "lines" ? "none" : "dots";
    handleSetGridStyle(nextGrid);
  }, [gridStyle, handleSetGridStyle]);

  const handleToggleSnap = useCallback(() => {
    const nextSnap = !snapToGrid;
    setSnapToGrid(nextSnap);
    commitDoc((prev) => ({
      ...prev,
      luno: { ...(prev.luno || { version: 1 }), snapToGrid: nextSnap },
    }));
  }, [snapToGrid, commitDoc]);

  const handleToggleMinimap = useCallback(() => {
    const next = !showMinimap;
    setShowMinimap(next);
    savePersistedCanvasMinimapOpen(next);
  }, [showMinimap]);

  const exportActionsRef = useRef<{
    exportPng: () => Promise<void>;
    exportSvg: () => void;
    copyJson: () => Promise<void>;
  } | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: handleZoomIn,
      zoomOut: handleZoomOut,
      resetZoom: handleResetZoom,
      setZoom: handleSetZoom,
      fitToScreen: handleFitToScreen,
      cycleGrid: handleCycleGrid,
      setGridStyle: handleSetGridStyle,
      toggleSnap: handleToggleSnap,
      toggleMinimap: handleToggleMinimap,
      undo: handleUndo,
      redo: handleRedo,
      exportPng: () => exportActionsRef.current?.exportPng() ?? Promise.resolve(),
      exportSvg: () => exportActionsRef.current?.exportSvg(),
      copyJson: () => exportActionsRef.current?.copyJson() ?? Promise.resolve(),
      insertSticker: (payload: StickerSelectionPayload) =>
        handleInsertSticker(payload, pendingAddWorldPosRef.current),
      clearPendingStickerPosition: () => {
        pendingAddWorldPosRef.current = null;
      },
      syncLayout: syncCanvasLayout,
    }),
    [
      handleZoomIn,
      handleZoomOut,
      handleResetZoom,
      handleSetZoom,
      handleFitToScreen,
      handleCycleGrid,
      handleSetGridStyle,
      handleToggleSnap,
      handleToggleMinimap,
      handleUndo,
      handleRedo,
      handleInsertSticker,
      syncCanvasLayout,
    ]
  );

  useEffect(() => {
    onViewerStateChange?.({
      zoom: viewport.zoom,
      gridStyle,
      snapToGrid,
      showMinimap,
      nodeCount: doc.nodes.length,
      edgeCount: doc.edges.length,
    });
  }, [
    onViewerStateChange,
    viewport.zoom,
    gridStyle,
    snapToGrid,
    showMinimap,
    doc.nodes.length,
    doc.edges.length,
  ]);

  const matchedNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return doc.nodes.filter((n) => {
      if (n.type === "text") return (n.text || "").toLowerCase().includes(q);
      if (n.type === "group") return (n.label || "").toLowerCase().includes(q);
      if (n.type === "file") return (n.file || "").toLowerCase().includes(q);
      if (n.type === "link") {
        return (n.title || "").toLowerCase().includes(q) || (n.url || "").toLowerCase().includes(q);
      }
      return false;
    });
  }, [doc.nodes, searchQuery]);

  const focusMatchedNode = useCallback(
    (index: number) => {
      if (matchedNodes.length === 0) return;
      const safeIdx = ((index % matchedNodes.length) + matchedNodes.length) % matchedNodes.length;
      const target = matchedNodes[safeIdx];
      if (!target) return;
      setCurrentMatchIndex(safeIdx);
      const zoom = Math.max(viewportRef.current.zoom, 0.85);
      commitViewport({
        zoom,
        x: containerSize.width / 2 - (target.x + target.width / 2) * zoom,
        y: containerSize.height / 2 - (target.y + target.height / 2) * zoom,
      });
      setSelectedNodeIds(new Set([target.id]));
      setSelectedEdgeId(null);
    },
    [matchedNodes, containerSize.width, containerSize.height, commitViewport]
  );

  useEffect(() => {
    if (!searchQuery.trim() || matchedNodes.length === 0) {
      setCurrentMatchIndex(-1);
      return;
    }
    focusMatchedNode(0);
    // Only jump automatically when search query or match count changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, matchedNodes.length]);

  const paneIdRef = useRef(paneId);
  paneIdRef.current = paneId;

  // Scoped Keyboard Shortcuts & Clipboard Handlers (LN-KBD-01)
  const lastHandledCopyAtRef = useRef<number>(0);

  useEffect(() => {
    if (!isVisible) return;

    const isEditableElement = (el: HTMLElement | null) =>
      Boolean(
        el &&
          (el.tagName === "INPUT" ||
            el.tagName === "TEXTAREA" ||
            el.tagName === "SELECT" ||
            el.isContentEditable ||
            el.closest?.("input, textarea, select, [contenteditable='true'], [role='textbox']"))
      );

    const canHandleCanvasEvent = (target: HTMLElement | null): boolean => {
      const activeEl = (typeof document !== "undefined" ? document.activeElement : null) as HTMLElement | null;
      if (isEditableElement(target) || isEditableElement(activeEl)) return false;
      if (
        target?.closest?.('[role="dialog"], [role="alertdialog"], [role="menu"]') ||
        activeEl?.closest?.('[role="dialog"], [role="alertdialog"], [role="menu"]')
      ) {
        return false;
      }
      if (!containerRef.current) return false;
      const currentPaneId = paneIdRef.current;
      const targetPaneEl = target?.closest?.("[data-editor-pane]");
      const activePaneEl = activeEl?.closest?.("[data-editor-pane]");
      if (
        (targetPaneEl && targetPaneEl.getAttribute("data-editor-pane") !== currentPaneId) ||
        (activePaneEl && activePaneEl.getAttribute("data-editor-pane") !== currentPaneId)
      ) {
        return false;
      }
      return true;
    };

    const hasNativeTextSelection = () =>
      Boolean(typeof window !== "undefined" && window.getSelection()?.toString());

    const customShortcuts = settings.customShortcuts;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (isShortcutRecordingActive()) return;
      if (!canHandleCanvasEvent(e.target as HTMLElement | null)) return;

      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      const isMod = e.ctrlKey || e.metaKey;
      const key = e.key ? e.key.toLowerCase() : "";
      const code = e.code || "";

      if (isMod && !e.altKey && !e.shiftKey && (key === "c" || code === "KeyC" || key === "แ")) {
        if (!hasNativeTextSelection() && selectedNodeIds.size > 0) {
          e.preventDefault();
          lastHandledCopyAtRef.current = Date.now();
          void handleCopySelection();
        }
        return;
      }
      if (isMod && !e.altKey && !e.shiftKey && (key === "x" || code === "KeyX" || key === "ป")) {
        if (!readOnly && !hasNativeTextSelection() && selectedNodeIds.size > 0) {
          e.preventDefault();
          lastHandledCopyAtRef.current = Date.now();
          void handleCutSelection();
        }
        return;
      }
      if (isMod && !e.altKey && !e.shiftKey && (key === "v" || code === "KeyV" || key === "อ")) {
        if (!readOnly) {
          e.preventDefault();
          lastHandledPasteAtRef.current = Date.now();
          void handlePasteFromClipboard();
        }
        return;
      }
      if (isMod && !e.altKey && !e.shiftKey && (key === "z" || code === "KeyZ" || key === "ผ")) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (
        isMod &&
        !e.altKey &&
        ((!e.shiftKey && (key === "y" || code === "KeyY" || key === "ั")) ||
          (e.shiftKey && (key === "z" || code === "KeyZ" || key === "ผ")))
      ) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (isMod && (key === "a" || code === "KeyA" || key === "ฟ")) {
        e.preventDefault();
        setSelectedNodeIds(new Set(doc.nodes.map((n) => n.id)));
        setSelectedEdgeId(null);
        return;
      }
      if (matchesActionShortcut(e, "canvasDuplicate", customShortcuts)) {
        e.preventDefault();
        handleDuplicateSelection();
        return;
      }
      if (matchesActionShortcut(e, "canvasFitToScreen", customShortcuts)) {
        e.preventDefault();
        handleFitToScreen();
        return;
      }
      if (isMod && (key === "f" || code === "KeyF" || key === "ด")) {
        e.preventDefault();
        setIsSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 40);
        return;
      }
      if (isMod && (key === "=" || key === "+" || code === "Equal" || code === "NumpadAdd")) {
        e.preventDefault();
        handleZoomIn();
        return;
      }
      if (isMod && (key === "-" || code === "Minus" || code === "NumpadSubtract")) {
        e.preventDefault();
        handleZoomOut();
        return;
      }

      // Customizable tool switching (supports single keys or custom modifier combos, English & Thai layouts)
      const canvasToolActions: Array<[ShortcutActionId, CanvasTool]> = [
        ["canvasSelect", "select"],
        ["canvasHand", "hand"],
        ["canvasTextCard", "text"],
        ["canvasSticky", "sticky"],
        ["canvasGroup", "group"],
        ["canvasPen", "pen"],
        ["canvasHighlighter", "highlighter"],
        ["canvasEraser", "eraser"],
      ];
      for (const [actionId, targetTool] of canvasToolActions) {
        if (matchesActionShortcut(e, actionId, customShortcuts)) {
          if (readOnly && targetTool !== "select" && targetTool !== "hand") {
            return;
          }
          e.preventDefault();
          handleSelectTool(targetTool);
          return;
        }
      }

      if (isMod || e.altKey) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedNodeIds.size > 0 || selectedEdgeId || selectedStrokeId) {
          e.preventDefault();
          handleDeleteSelection();
        }
        return;
      }

      if (e.key === "Escape") {
        setSelectedNodeIds(new Set());
        setSelectedEdgeId(null);
        setSelectedStrokeId(null);
        handleSelectTool("select");
        return;
      }

      if (e.key === "Enter" && selectedNodeIds.size === 1 && !readOnly) {
        const onlyId = Array.from(selectedNodeIds)[0];
        const targetNode = doc.nodes.find((n) => n.id === onlyId);
        if (targetNode?.type === "link") {
          e.preventDefault();
          openEditLinkDialog(targetNode);
        } else if (targetNode && (targetNode.type === "text" || targetNode.type === "group")) {
          e.preventDefault();
          setEditingNodeId(onlyId);
        }
        return;
      }

      // Arrow key nudging (1px, Shift+Arrow = 10px) — exact PDF Editor parity
      if (
        !readOnly &&
        (e.key === "ArrowLeft" ||
          e.key === "ArrowRight" ||
          e.key === "ArrowUp" ||
          e.key === "ArrowDown")
      ) {
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (selectedStrokeId) {
          e.preventDefault();
          commitDoc(
            (prev) => ({
              ...prev,
              luno: {
                ...(prev.luno || { version: 1 }),
                strokes: (prev.luno?.strokes || []).map((s) =>
                  s.id === selectedStrokeId ? translateStroke(s, dx, dy) : s
                ),
              },
            }),
            `nudge-stroke-${selectedStrokeId}`
          );
          return;
        }
        if (selectedNodeIds.size > 0) {
          e.preventDefault();
          commitDoc(
            (prev) => ({
              ...prev,
              nodes: prev.nodes.map((n) =>
                selectedNodeIds.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n
              ),
            }),
            "nudge-nodes"
          );
          return;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setSpacePressed(false);
      }
    };

    const onNativeCopyOrCut = (mode: "copy" | "cut") => (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      if (Date.now() - lastHandledCopyAtRef.current < 120) return;
      if (!canHandleCanvasEvent(e.target as HTMLElement | null)) return;
      if (mode === "cut" && readOnly) return;
      if (hasNativeTextSelection() || selectedNodeIds.size === 0) return;
      e.preventDefault();
      if (mode === "cut") {
        void handleCutSelection();
      } else {
        void handleCopySelection();
      }
    };

    const onNativeCopy = onNativeCopyOrCut("copy");
    const onNativeCut = onNativeCopyOrCut("cut");

    const onNativePaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || readOnly) return;
      if (Date.now() - lastHandledPasteAtRef.current < 120) return;
      if (!canHandleCanvasEvent(e.target as HTMLElement | null)) return;
      const pastedText = e.clipboardData?.getData("text/plain");
      e.preventDefault();
      void handlePasteFromClipboard({
        explicitClipboardText: typeof pastedText === "string" ? pastedText : undefined,
      });
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("copy", onNativeCopy);
    window.addEventListener("cut", onNativeCut);
    window.addEventListener("paste", onNativePaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("copy", onNativeCopy);
      window.removeEventListener("cut", onNativeCut);
      window.removeEventListener("paste", onNativePaste);
    };
  }, [
    isVisible,
    readOnly,
    doc.nodes,
    selectedNodeIds,
    selectedEdgeId,
    selectedStrokeId,
    handleSelectTool,
    commitDoc,
    handleCopySelection,
    handleCutSelection,
    handlePasteFromClipboard,
    handleUndo,
    handleRedo,
    handleDuplicateSelection,
    handleFitToScreen,
    handleZoomIn,
    handleZoomOut,
    handleDeleteSelection,
    openEditLinkDialog,
    settings.customShortcuts,
  ]);

  // Pointer interaction refs
  const interactionRef = useRef<
    | null
    | {
        kind: "pan";
        startScreen: CanvasPoint;
        startViewport: CanvasViewport;
        pointerId: number;
        pointerType: string;
        startedWithButtons: number;
      }
    | {
        kind: "pinch";
        pointerIds: [number, number];
        startMidScreen: CanvasPoint;
        startDist: number;
        startViewport: CanvasViewport;
        pointerId: number;
        pointerType: "touch";
        startedWithButtons: number;
      }
    | {
        kind: "dragText";
        startScreen: CanvasPoint;
        startWorld: CanvasPoint;
        pointerId: number;
        pointerType: string;
        startedWithButtons: number;
      }
    | {
        kind: "marquee";
        startScreen: CanvasPoint;
        startWorld: CanvasPoint;
        pointerId: number;
        pointerType: string;
        captured: boolean;
        startedWithButtons: number;
      }
    | {
        kind: "dragNodes";
        startScreen: CanvasPoint;
        startWorld: CanvasPoint;
        initialPositions: Map<string, { x: number; y: number }>;
        primaryId: string;
        pointerId: number;
        pointerType: string;
        moved: boolean;
        startedWithButtons: number;
      }
    | {
        kind: "resizeNode";
        nodeId: string;
        handle: ResizeHandle;
        startWorld: CanvasPoint;
        initialRect: CanvasRect;
        pointerId: number;
        pointerType: string;
        startedWithButtons: number;
      }
    | {
        kind: "rotateNode";
        nodeId: string;
        center: CanvasPoint;
        startMouseDeg: number;
        baseRot: number;
        pointerId: number;
        pointerType: string;
        startedWithButtons: number;
      }
    | {
        kind: "connect";
        fromNodeId: string;
        fromSide: CanvasNodeSide;
        pointerId: number;
        pointerType: string;
        startedWithButtons: number;
      }
    | {
        kind: "draw";
        stroke: CanvasStroke;
        startWorld: CanvasPoint;
        pointerId: number;
        pointerType: string;
        lastPressure?: number;
        startedWithButtons: number;
      }
    | {
        kind: "dragShape";
        shape: CanvasNodeShape;
        startScreen: CanvasPoint;
        startWorld: CanvasPoint;
        pointerId: number;
        pointerType: string;
        startedWithButtons: number;
      }
    | {
        kind: "erase";
        lastWorld: CanvasPoint;
        didErase: boolean;
        pointerId: number;
        pointerType: string;
        startedWithButtons: number;
      }
    | {
        kind: "dragStroke";
        strokeId: string;
        initialStroke: CanvasStroke;
        startScreen: CanvasPoint;
        startWorld: CanvasPoint;
        pointerId: number;
        pointerType: string;
        moved: boolean;
        startedWithButtons: number;
      }
    | {
        kind: "resizeStroke";
        strokeId: string;
        handle: Exclude<StrokeHandleName, "rotate">;
        initialStroke: CanvasStroke;
        startWorld: CanvasPoint;
        pointerId: number;
        pointerType: string;
        startedWithButtons: number;
      }
    | {
        kind: "rotateStroke";
        strokeId: string;
        initialStroke: CanvasStroke;
        center: CanvasPoint;
        startMouseDeg: number;
        baseRot: number;
        pointerId: number;
        pointerType: string;
        startedWithButtons: number;
      }
  >(null);

  const eraseWithCapsule = useCallback(
    (segA: CanvasPoint, segB: CanvasPoint): boolean => {
      const sourceStrokes =
        transientErasedStrokesRef.current ?? latestDocRef.current.luno?.strokes ?? [];
      if (sourceStrokes.length === 0) return false;
      // Match visual circular SVG cursor diameter (clamped 8..96px) exactly in world space
      const zoom = Math.max(0.15, viewportRef.current.zoom);
      const screenDiam = Math.max(8, Math.min(96, Math.round(eraserWidth * zoom)));
      const worldRadius = Math.max(3, screenDiam / 2 / zoom);

      let changed = false;
      const nextStrokes: CanvasStroke[] = [];
      for (const stroke of sourceStrokes) {
        const result = eraseStrokeByCapsule(stroke, segA, segB, worldRadius);
        if (result.length !== 1 || result[0] !== stroke) {
          changed = true;
        }
        for (const piece of result) {
          nextStrokes.push(piece);
        }
      }
      if (changed) {
        transientErasedStrokesRef.current = nextStrokes;
        setTransientErasedStrokes(nextStrokes);
        if (selectedStrokeId && !nextStrokes.some((s) => s.id === selectedStrokeId)) {
          setSelectedStrokeId(null);
        }
      }
      return changed;
    },
    [eraserWidth, selectedStrokeId]
  );

  const getLocalScreenPoint = (e: React.PointerEvent | React.WheelEvent | React.DragEvent): CanvasPoint => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const finishPointerInteraction = useCallback(
    (options?: { pointerId?: number; cancelConnect?: boolean; discard?: boolean }) => {
      const current = interactionRef.current;
      const discard = Boolean(options?.discard);
      const pointerIdToRelease = options?.pointerId ?? current?.pointerId;
      if (pointerIdToRelease != null) {
        try {
          if (containerRef.current?.hasPointerCapture?.(pointerIdToRelease)) {
            containerRef.current.releasePointerCapture(pointerIdToRelease);
          }
        } catch {
          /* ignore */
        }
      }

      if (!current) {
        setIsPointerInteracting(false);
        setIsPanning(false);
        return;
      }

      if (current.kind === "pan" || current.kind === "pinch") {
        if (panRafRef.current !== null) {
          window.cancelAnimationFrame(panRafRef.current);
          panRafRef.current = null;
        }
        const finalVp = pendingPanViewportRef.current ?? viewportRef.current;
        pendingPanViewportRef.current = null;
        commitViewport(finalVp);
        interactionRef.current = null;
        setIsPointerInteracting(false);
        setIsPanning(false);
        setMarqueeRect(null);
        setAlignmentGuides([]);
        setDraftEdge(null);
        return;
      }

      if (current.kind === "dragNodes" || current.kind === "resizeNode" || current.kind === "rotateNode") {
        if (dragRafRef.current !== null) {
          window.cancelAnimationFrame(dragRafRef.current);
          dragRafRef.current = null;
        }
        pendingGuidesRef.current = [];
        const finalNodes = transientNodesRef.current;
        transientNodesRef.current = null;
        setTransientNodes(null);
        if (!discard && finalNodes) {
          commitDoc((prev) => ({
            ...prev,
            nodes: finalNodes,
          }));
        }
      }

      if (
        current.kind === "connect" &&
        !discard &&
        !options?.cancelConnect &&
        draftEdge?.snapNodeId &&
        draftEdge.snapSide
      ) {
        const targetNode = latestDocRef.current.nodes.find((n) => n.id === draftEdge.snapNodeId);
        if (targetNode && current.fromNodeId !== targetNode.id) {
          const edgeId = `edge-${crypto.randomUUID().slice(0, 8)}`;
          commitDoc((prev) => ({
            ...prev,
            edges: [
              ...prev.edges,
              {
                id: edgeId,
                fromNode: current.fromNodeId,
                fromSide: current.fromSide,
                toNode: targetNode.id,
                toSide: draftEdge.snapSide!,
                toEnd: "arrow",
              },
            ],
          }));
          setSelectedEdgeId(edgeId);
          setSelectedNodeIds(new Set());
        }
      }

      if (
        current.kind === "dragStroke" ||
        current.kind === "resizeStroke" ||
        current.kind === "rotateStroke"
      ) {
        if (dragRafRef.current !== null) {
          window.cancelAnimationFrame(dragRafRef.current);
          dragRafRef.current = null;
        }
        const finalStroke = transientStrokeRef.current;
        transientStrokeRef.current = null;
        setTransientStroke(null);
        setHoverCursor(null);
        if (!discard && finalStroke) {
          commitDoc((prev) => ({
            ...prev,
            luno: {
              ...(prev.luno || { version: 1 }),
              strokes: (prev.luno?.strokes || []).map((s) =>
                s.id === finalStroke.id ? finalStroke : s
              ),
            },
          }));
        }
      }

      if (current.kind === "erase") {
        const finalErased = transientErasedStrokesRef.current;
        transientErasedStrokesRef.current = null;
        setTransientErasedStrokes(null);
        if (!discard && current.didErase && finalErased !== null) {
          commitDoc((prev) => ({
            ...prev,
            luno: {
              ...(prev.luno || { version: 1 }),
              strokes: finalErased,
            },
          }));
        }
      }

      if (current.kind === "dragText") {
        const finalBox = draftTextRectRef.current;
        draftTextRectRef.current = null;
        setDraftTextRect(null);
        if (!discard && !options?.cancelConnect) {
          if (finalBox && finalBox.width >= MIN_NODE_WIDTH && finalBox.height >= MIN_NODE_HEIGHT) {
            handleAddTextCard(undefined, "card", finalBox);
          } else {
            handleAddTextCard(current.startWorld, "card");
          }
        }
      }

      if (current.kind === "draw") {
        const finished = current.stroke;
        activeStrokeRef.current = null;
        setActiveStroke(null);
        overlayDrawRef.current?.();
        // Match PDF Editor: Pen allows single-click dots, Highlighter requires drag (> 1 point)
        if (!discard && (finished.tool === "pen" || finished.points.length > 1)) {
          const committedStroke: CanvasStroke = {
            ...finished,
            points: finished.points.map((pt) => ({ ...pt })),
          };
          commitDoc((prev) => ({
            ...prev,
            luno: {
              ...(prev.luno || { version: 1 }),
              strokes: [...(prev.luno?.strokes || []), committedStroke],
            },
          }));
        }
      }

      if (current.kind === "dragShape") {
        const finalDraft = draftShapeRef.current;
        draftShapeRef.current = null;
        setDraftShape(null);
        if (!discard && !options?.cancelConnect) {
          if (finalDraft && (finalDraft.rect.width >= 16 || finalDraft.rect.height >= 16)) {
            handleAddTextCard(undefined, current.shape, finalDraft.rect, {
              enterEdit: false,
              applyShapeStyle: true,
            });
          } else {
            handleAddTextCard(current.startWorld, current.shape, undefined, {
              enterEdit: true,
              applyShapeStyle: true,
            });
          }
        }
      }

      interactionRef.current = null;
      setIsPointerInteracting(false);
      setIsPanning(false);
      setMarqueeRect(null);
      setAlignmentGuides([]);
      setDraftEdge(null);
    },
    [commitDoc, commitViewport, draftEdge, handleAddTextCard]
  );

  useEffect(() => {
    if (!isPanning) return;
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = "grabbing";
    return () => {
      document.body.style.cursor = prevCursor;
    };
  }, [isPanning]);

  const finishInteractionRef = useRef(finishPointerInteraction);
  finishInteractionRef.current = finishPointerInteraction;

  const hasReleasedMouseButtons = (
    pointerType: string,
    currentButtons: number,
    startedWithButtons: number
  ) =>
    startedWithButtons !== 0 &&
    (pointerType === "mouse" || pointerType === "pen" || pointerType === "") &&
    (currentButtons & startedWithButtons) === 0;

  useEffect(() => {
    if (!isPointerInteracting) return;

    const handleGlobalPointerUp = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") {
        activeTouchesRef.current.delete(ev.pointerId);
      }
      const current = interactionRef.current;
      if (!current) return;
      if (current.kind === "pinch") {
        if (activeTouchesRef.current.size < 2) {
          multiTouchCooldownUntilRef.current = performance.now() + MULTI_TOUCH_COOLDOWN_MS;
          finishInteractionRef.current({ pointerId: ev.pointerId });
        }
        return;
      }
      if (ev.pointerId !== current.pointerId) return;
      finishInteractionRef.current({ pointerId: ev.pointerId });
    };
    const handleGlobalPointerCancel = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") {
        activeTouchesRef.current.delete(ev.pointerId);
      }
      const current = interactionRef.current;
      if (!current) return;
      if (current.kind === "pinch") {
        if (activeTouchesRef.current.size < 2) {
          multiTouchCooldownUntilRef.current = performance.now() + MULTI_TOUCH_COOLDOWN_MS;
          finishInteractionRef.current({ pointerId: ev.pointerId, cancelConnect: true });
        }
        return;
      }
      if (ev.pointerId !== current.pointerId) return;
      finishInteractionRef.current({ pointerId: ev.pointerId, cancelConnect: true });
    };
    const handleGlobalMouseUp = (ev: MouseEvent) => {
      const current = interactionRef.current;
      if (
        current &&
        (current.pointerType === "mouse" || current.pointerType === "") &&
        (ev.button === 0 || ev.button === 1)
      ) {
        finishInteractionRef.current();
      }
    };
    const handleGlobalPointerMove = (ev: PointerEvent) => {
      const current = interactionRef.current;
      if (!current || current.kind === "pinch") return;
      if (ev.pointerId !== current.pointerId) return;
      if (hasReleasedMouseButtons(ev.pointerType, ev.buttons, current.startedWithButtons)) {
        finishInteractionRef.current({ pointerId: ev.pointerId, cancelConnect: true });
      }
    };
    const handleGlobalBlur = () => {
      activeTouchesRef.current.clear();
      finishInteractionRef.current({ cancelConnect: true });
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        activeTouchesRef.current.clear();
        finishInteractionRef.current({ cancelConnect: true });
      }
    };

    window.addEventListener("pointerup", handleGlobalPointerUp);
    window.addEventListener("pointercancel", handleGlobalPointerCancel);
    window.addEventListener("mouseup", handleGlobalMouseUp);
    window.addEventListener("pointermove", handleGlobalPointerMove);
    window.addEventListener("blur", handleGlobalBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pointerup", handleGlobalPointerUp);
      window.removeEventListener("pointercancel", handleGlobalPointerCancel);
      window.removeEventListener("mouseup", handleGlobalMouseUp);
      window.removeEventListener("pointermove", handleGlobalPointerMove);
      window.removeEventListener("blur", handleGlobalBlur);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isPointerInteracting]);

  useEffect(() => {
    if ((!isVisible || readOnly) && interactionRef.current) {
      activeTouchesRef.current.clear();
      finishInteractionRef.current({ cancelConnect: true });
    }
  }, [isVisible, readOnly]);

  const shouldRejectTouchAsPalm = useCallback(
    (e: React.PointerEvent, tool: CanvasTool): boolean => {
      if (e.pointerType !== "touch") return false;
      const current = interactionRef.current;
      if (current && current.pointerType === "pen") return true;
      const isInkTool = tool === "pen" || tool === "highlighter" || tool === "eraser";
      if (!isInkTool) return false;
      const now = performance.now();
      if (
        isPenHoveringRef.current ||
        now - lastPenActivityAtRef.current < PEN_PALM_REJECTION_GRACE_MS
      ) {
        return true;
      }
      const contactW = typeof e.width === "number" ? e.width : 0;
      const contactH = typeof e.height === "number" ? e.height : 0;
      if (contactW > PALM_TOUCH_MAX_DIM_PX || contactH > PALM_TOUCH_MAX_DIM_PX) {
        return true;
      }
      return false;
    },
    []
  );

  const handleBackgroundPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointerType = e.pointerType || "mouse";
    const screenPt = getLocalScreenPoint(e);

    if (pointerType === "pen") {
      isPenHoveringRef.current = true;
      lastPenActivityAtRef.current = performance.now();
    }

    // Active stylus palm rejection: never let stray palm/touch disrupt stylus writing
    if (shouldRejectTouchAsPalm(e, activeTool)) {
      return;
    }

    // Track multi-touch pointers for 2-finger pinch-zoom & pan (matching PDF Editor multi-touch guard)
    if (pointerType === "touch") {
      activeTouchesRef.current.set(e.pointerId, screenPt);
      if (activeTouchesRef.current.size >= 2) {
        e.preventDefault();
        const existing = interactionRef.current;
        if (existing && existing.pointerType === "touch" && existing.kind !== "pinch") {
          finishPointerInteraction({ cancelConnect: true, discard: true });
        }
        if (!interactionRef.current || interactionRef.current.kind === "pinch") {
          const entries = Array.from(activeTouchesRef.current.entries());
          const [id1, p1] = entries[0];
          const [id2, p2] = entries[1];
          pendingPanViewportRef.current = null;
          hasUserAdjustedViewportRef.current = true;
          setIsViewportInteracting(true);
          setIsPointerInteracting(true);
          interactionRef.current = {
            kind: "pinch",
            pointerIds: [id1, id2],
            startMidScreen: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
            startDist: Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
            startViewport: { ...viewportRef.current },
            pointerId: id1,
            pointerType: "touch",
            startedWithButtons: 0,
          };
        }
        return;
      }
      if (performance.now() < multiTouchCooldownUntilRef.current) {
        return;
      }
    }

    // Ignore secondary non-primary pointers while another interaction is active
    if (e.isPrimary === false) {
      return;
    }

    if (interactionRef.current) {
      if (interactionRef.current.pointerId !== e.pointerId) {
        // Never allow another pointer to cancel an active stylus stroke
        if (interactionRef.current.pointerType === "pen") {
          return;
        }
      }
      finishPointerInteraction({ cancelConnect: true });
    }

    containerRef.current?.focus({ preventScroll: true });
    if (editingNodeId) {
      setEditingNodeId(null);
    }
    if (editingEdgeId) {
      setEditingEdgeId(null);
    }

    const worldPt = screenToWorld(screenPt, viewportRef.current);
    const isStylusEraser = isStylusEraserEvent(e);

    // Prevent Radix ContextMenuTrigger's 700ms touch/pen long-press timer and compat mouse events
    // while keeping mouse right-click context menu 100% functional
    if (
      pointerType === "pen" ||
      (pointerType === "touch" &&
        (activeTool !== "select" || spacePressed))
    ) {
      e.preventDefault();
    }

    // Middle-click, Space+Drag, or Hand tool -> Pan camera
    if (e.button === 1 || (e.button === 0 && (spacePressed || activeTool === "hand"))) {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      pendingPanViewportRef.current = null;
      setIsViewportInteracting(true);
      setIsPointerInteracting(true);
      setIsPanning(true);
      interactionRef.current = {
        kind: "pan",
        startScreen: screenPt,
        startViewport: { ...viewportRef.current },
        pointerId: e.pointerId,
        pointerType,
        startedWithButtons: e.buttons,
      };
      return;
    }

    // Hardware stylus tail eraser (button === 5 / buttons & 32) works from any tool!
    if (!readOnly && isStylusEraser) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      transientErasedStrokesRef.current = latestDocRef.current.luno?.strokes ?? [];
      const didErase = eraseWithCapsule(worldPt, worldPt);
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "erase",
        lastWorld: worldPt,
        didErase,
        pointerId: e.pointerId,
        pointerType,
        startedWithButtons: e.buttons,
      };
      return;
    }

    if (e.button !== 0) {
      if (pointerType === "touch") activeTouchesRef.current.delete(e.pointerId);
      return;
    }

    if (!readOnly && activeTool === "sticky") {
      if (pointerType === "touch") activeTouchesRef.current.delete(e.pointerId);
      handleAddTextCard(worldPt, "sticky");
      return;
    }

    if (!readOnly && activeTool === "text") {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "dragText",
        startScreen: screenPt,
        startWorld: worldPt,
        pointerId: e.pointerId,
        pointerType,
        startedWithButtons: e.buttons,
      };
      return;
    }

    if (!readOnly && activeTool === "group") {
      if (pointerType === "touch") activeTouchesRef.current.delete(e.pointerId);
      handleAddGroup(worldPt);
      return;
    }

    if (!readOnly && (activeTool === "pen" || activeTool === "highlighter")) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      const isHighlighter = activeTool === "highlighter";
      const initialPressure = isHighlighter
        ? undefined
        : extractPenPressure(pointerType, e.pressure);
      const startPoint: CanvasPoint = {
        x: Math.round(worldPt.x * 100) / 100,
        y: Math.round(worldPt.y * 100) / 100,
        ...(initialPressure !== undefined ? { p: initialPressure } : {}),
      };
      const stroke: CanvasStroke = {
        id: `stroke-${crypto.randomUUID().slice(0, 8)}`,
        tool: activeTool,
        color: isHighlighter ? highlightColor : penColor,
        width: isHighlighter ? highlightWidth : penWidth,
        opacity: isHighlighter ? ANNOTATION_TOOL_DEFAULTS.highlightOpacity : 1,
        points: [startPoint],
      };
      activeStrokeRef.current = stroke;
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "draw",
        stroke,
        startWorld: worldPt,
        pointerId: e.pointerId,
        pointerType,
        lastPressure: initialPressure,
        startedWithButtons: e.buttons,
      };
      setActiveStroke(stroke);
      overlayDrawRef.current?.();
      return;
    }

    if (!readOnly && activeTool === "shape") {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "dragShape",
        shape: activeInsertShape,
        startScreen: screenPt,
        startWorld: worldPt,
        pointerId: e.pointerId,
        pointerType,
        startedWithButtons: e.buttons,
      };
      return;
    }

    if (!readOnly && activeTool === "eraser") {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      transientErasedStrokesRef.current = latestDocRef.current.luno?.strokes ?? [];
      const didErase = eraseWithCapsule(worldPt, worldPt);
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "erase",
        lastWorld: worldPt,
        didErase,
        pointerId: e.pointerId,
        pointerType,
        startedWithButtons: e.buttons,
      };
      return;
    }

    // In Select mode: 1) check selected stroke's 8 resize handles & rotation handle,
    // 2) check hit-tested strokes (top-most first), 3) check inside selected stroke's frame.
    if (activeTool === "select") {
      const existingStrokes = latestDocRef.current.luno?.strokes || [];
      const zoom = Math.max(0.15, viewportRef.current.zoom);
      if (selectedStrokeId && !readOnly) {
        const currentSelected = existingStrokes.find((s) => s.id === selectedStrokeId);
        if (currentSelected) {
          const hitHandle = hitTestStrokeHandle(currentSelected, worldPt, zoom);
          if (hitHandle) {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* ignore */
            }
            setIsPointerInteracting(true);
            if (hitHandle === "rotate") {
              const local = getStrokeLocalBounds(currentSelected);
              const center = local
                ? { x: local.x + local.width / 2, y: local.y + local.height / 2 }
                : worldPt;
              const startMouseDeg =
                (Math.atan2(worldPt.y - center.y, worldPt.x - center.x) * 180) / Math.PI;
              setHoverCursor(getRotateCursorForPoint(center, worldPt));
              interactionRef.current = {
                kind: "rotateStroke",
                strokeId: currentSelected.id,
                initialStroke: currentSelected,
                center,
                startMouseDeg,
                baseRot: currentSelected.rotation || 0,
                pointerId: e.pointerId,
                pointerType,
                startedWithButtons: e.buttons,
              };
            } else {
              interactionRef.current = {
                kind: "resizeStroke",
                strokeId: currentSelected.id,
                handle: hitHandle,
                initialStroke: currentSelected,
                startWorld: worldPt,
                pointerId: e.pointerId,
                pointerType,
                startedWithButtons: e.buttons,
              };
            }
            return;
          }
        }
      }

      const hitTolerance = (pointerType === "touch" ? 14 : 8) / Math.max(0.3, zoom);
      let hitStroke: CanvasStroke | null = null;
      for (let i = existingStrokes.length - 1; i >= 0; i--) {
        if (hitTestStroke(existingStrokes[i], worldPt, hitTolerance)) {
          hitStroke = existingStrokes[i];
          break;
        }
      }
      if (!hitStroke && selectedStrokeId) {
        const currentSelected = existingStrokes.find((s) => s.id === selectedStrokeId);
        if (currentSelected && isPointInStrokeSelectionBox(currentSelected, worldPt, zoom)) {
          hitStroke = currentSelected;
        }
      }
      if (hitStroke) {
        setSelectedNodeIds(new Set());
        setSelectedEdgeId(null);
        setSelectedStrokeId(hitStroke.id);
        if (!readOnly) {
          setIsPointerInteracting(true);
          interactionRef.current = {
            kind: "dragStroke",
            strokeId: hitStroke.id,
            initialStroke: hitStroke,
            startScreen: screenPt,
            startWorld: worldPt,
            pointerId: e.pointerId,
            pointerType,
            moved: false,
            startedWithButtons: e.buttons,
          };
        }
        return;
      }
    }

    // Marquee selection
    setSelectedStrokeId(null);
    if (!e.shiftKey) {
      setSelectedNodeIds(new Set());
      setSelectedEdgeId(null);
    }
    setIsPointerInteracting(true);
    interactionRef.current = {
      kind: "marquee",
      startScreen: screenPt,
      startWorld: worldPt,
      pointerId: e.pointerId,
      pointerType,
      captured: false,
      startedWithButtons: e.buttons,
    };
  };

  const handlePointerDownNode = useCallback(
    (e: React.PointerEvent, node: CanvasNode) => {
      const pointerType = e.pointerType || "mouse";
      if (pointerType === "pen") {
        isPenHoveringRef.current = true;
        lastPenActivityAtRef.current = performance.now();
      }
      if (isStylusEraserEvent(e)) {
        return; // Let background stylus tail eraser work over cards
      }
      if (pointerType === "touch") {
        if (shouldRejectTouchAsPalm(e, activeTool)) {
          e.stopPropagation();
          return;
        }
        // Let 2nd finger bubble to canvas viewport for seamless 2-finger pinch-zoom over cards
        if (activeTouchesRef.current.size >= 1) {
          return;
        }
        if (performance.now() < multiTouchCooldownUntilRef.current) {
          e.stopPropagation();
          return;
        }
      }
      if (e.isPrimary === false) {
        return;
      }
      if (interactionRef.current) {
        if (interactionRef.current.pointerType === "pen" && pointerType === "touch") {
          e.stopPropagation();
          return;
        }
        finishInteractionRef.current({ cancelConnect: true });
      }
      containerRef.current?.focus({ preventScroll: true });
      if (e.button === 1 || spacePressed || activeTool === "hand") {
        return; // Let background pan handle it
      }
      if (
        activeTool === "pen" ||
        activeTool === "highlighter" ||
        activeTool === "eraser" ||
        activeTool === "shape" ||
        activeTool === "sticky" ||
        activeTool === "group"
      ) {
        return;
      }
      e.stopPropagation();

      if (editingNodeId && editingNodeId !== node.id) {
        setEditingNodeId(null);
      }

      setSelectedEdgeId(null);
      setSelectedStrokeId(null);
      let nextSelected = new Set(selectedNodeIds);
      if (e.shiftKey) {
        if (nextSelected.has(node.id)) nextSelected.delete(node.id);
        else nextSelected.add(node.id);
      } else if (!nextSelected.has(node.id)) {
        nextSelected = new Set([node.id]);
      }
      setSelectedNodeIds(nextSelected);

      if (readOnly || e.button !== 0) return;

      const screenPt = getLocalScreenPoint(e);
      if (pointerType === "touch") {
        activeTouchesRef.current.set(e.pointerId, screenPt);
      }
      const worldPt = screenToWorld(screenPt, viewportRef.current);

      const initialPositions = new Map<string, { x: number; y: number }>();
      const nodesToMove = new Set<string>(nextSelected);
      for (const id of nextSelected) {
        const target = doc.nodes.find((n) => n.id === id);
        if (target && target.type === "group") {
          for (const child of findNodesInsideGroup(target, doc.nodes)) {
            nodesToMove.add(child.id);
          }
        }
      }
      for (const n of doc.nodes) {
        if (nodesToMove.has(n.id)) {
          initialPositions.set(n.id, { x: n.x, y: n.y });
        }
      }

      // Defer pointer capture until pointer moves beyond click threshold so double-click targets stay intact
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "dragNodes",
        startScreen: screenPt,
        startWorld: worldPt,
        initialPositions,
        primaryId: node.id,
        pointerId: e.pointerId,
        pointerType,
        moved: false,
        startedWithButtons: e.buttons,
      };
    },
    [spacePressed, activeTool, editingNodeId, selectedNodeIds, readOnly, doc.nodes, shouldRejectTouchAsPalm]
  );

  const handleStartResize = useCallback(
    (e: React.PointerEvent, node: CanvasNode, handle: ResizeHandle) => {
      if (readOnly) return;
      if (interactionRef.current) {
        finishInteractionRef.current({ cancelConnect: true });
      }
      e.stopPropagation();
      const screenPt = getLocalScreenPoint(e);
      const worldPt = screenToWorld(screenPt, viewportRef.current);
      try {
        containerRef.current?.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "resizeNode",
        nodeId: node.id,
        handle,
        startWorld: worldPt,
        initialRect: { x: node.x, y: node.y, width: node.width, height: node.height },
        pointerId: e.pointerId,
        pointerType: e.pointerType || "mouse",
        startedWithButtons: e.buttons,
      };
    },
    [readOnly]
  );

  const handleStartRotateNode = useCallback(
    (e: React.PointerEvent, node: CanvasNode) => {
      if (readOnly) return;
      if (interactionRef.current) {
        finishInteractionRef.current({ cancelConnect: true });
      }
      e.stopPropagation();
      const screenPt = getLocalScreenPoint(e);
      const worldPt = screenToWorld(screenPt, viewportRef.current);
      const center = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
      const startMouseDeg =
        (Math.atan2(worldPt.y - center.y, worldPt.x - center.x) * 180) / Math.PI;
      try {
        containerRef.current?.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setHoverCursor(getRotateCursorForPoint(center, worldPt));
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "rotateNode",
        nodeId: node.id,
        center,
        startMouseDeg,
        baseRot: node.rotation || 0,
        pointerId: e.pointerId,
        pointerType: e.pointerType || "mouse",
        startedWithButtons: e.buttons,
      };
    },
    [readOnly]
  );

  const handleResetNodeRotation = useCallback(
    (nodeId: string) => {
      if (readOnly) return;
      commitDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const { rotation: _removed, ...rest } = n;
          return rest;
        }),
      }));
    },
    [commitDoc, readOnly]
  );

  const handleStartConnect = useCallback(
    (e: React.PointerEvent, node: CanvasNode, side: CanvasNodeSide) => {
      if (readOnly) return;
      if (interactionRef.current) {
        finishInteractionRef.current({ cancelConnect: true });
      }
      e.stopPropagation();
      const screenPt = getLocalScreenPoint(e);
      const worldPt = screenToWorld(screenPt, viewportRef.current);
      try {
        containerRef.current?.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "connect",
        fromNodeId: node.id,
        fromSide: side,
        pointerId: e.pointerId,
        pointerType: e.pointerType || "mouse",
        startedWithButtons: e.buttons,
      };
      setDraftEdge({
        fromNodeId: node.id,
        fromSide: side,
        toWorldPoint: worldPt,
      });
    },
    [readOnly]
  );

  const handleFinishConnect = useCallback(
    (targetNode: CanvasNode, targetSide: CanvasNodeSide) => {
      const current = interactionRef.current;
      if (!current || current.kind !== "connect") return;
      const pointerId = current.pointerId;
      if (current.fromNodeId !== targetNode.id) {
        const edgeId = `edge-${crypto.randomUUID().slice(0, 8)}`;
        commitDoc((prev) => ({
          ...prev,
          edges: [
            ...prev.edges,
            {
              id: edgeId,
              fromNode: current.fromNodeId,
              fromSide: current.fromSide,
              toNode: targetNode.id,
              toSide: targetSide,
              toEnd: "arrow",
            },
          ],
        }));
        setSelectedEdgeId(edgeId);
        setSelectedNodeIds(new Set());
      }
      try {
        if (containerRef.current?.hasPointerCapture?.(pointerId)) {
          containerRef.current.releasePointerCapture(pointerId);
        }
      } catch {
        /* ignore */
      }
      interactionRef.current = null;
      setIsPointerInteracting(false);
      setDraftEdge(null);
    },
    [commitDoc]
  );

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointerType = e.pointerType || "mouse";
    if (pointerType === "pen") {
      isPenHoveringRef.current = true;
      lastPenActivityAtRef.current = performance.now();
    }

    const screenPt = getLocalScreenPoint(e);
    if (pointerType === "touch" && activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, screenPt);
    }

    const current = interactionRef.current;

    if (!current) {
      if (activeTool === "select" && !spacePressed && !readOnly) {
        const worldPt = screenToWorld(screenPt, viewportRef.current);
        const existingStrokes = latestDocRef.current.luno?.strokes || [];
        const zoom = Math.max(0.15, viewportRef.current.zoom);
        let nextCursor: string | null = null;

        if (selectedStrokeId) {
          const sel = existingStrokes.find((s) => s.id === selectedStrokeId);
          if (sel) {
            const handleHit = hitTestStrokeHandle(sel, worldPt, zoom);
            if (handleHit) {
              const selLocal = handleHit === "rotate" ? getStrokeLocalBounds(sel) : null;
              const selCenter = selLocal
                ? { x: selLocal.x + selLocal.width / 2, y: selLocal.y + selLocal.height / 2 }
                : worldPt;
              const handleCursors: Record<StrokeHandleName, string> = {
                rotate: getRotateCursorForPoint(selCenter, worldPt),
                nw: "nwse-resize",
                se: "nwse-resize",
                ne: "nesw-resize",
                sw: "nesw-resize",
                n: "ns-resize",
                s: "ns-resize",
                e: "ew-resize",
                w: "ew-resize",
              };
              nextCursor = handleCursors[handleHit];
            } else if (isPointInStrokeSelectionBox(sel, worldPt, zoom)) {
              nextCursor = "move";
            }
          }
        }
        if (!nextCursor) {
          const hitTol = 8 / Math.max(0.3, zoom);
          for (let i = existingStrokes.length - 1; i >= 0; i--) {
            if (hitTestStroke(existingStrokes[i], worldPt, hitTol)) {
              nextCursor = existingStrokes[i].id === selectedStrokeId ? "move" : "pointer";
              break;
            }
          }
        }
        if (nextCursor !== hoverCursor) {
          setHoverCursor(nextCursor);
        }
      } else if (hoverCursor !== null) {
        setHoverCursor(null);
      }
      return;
    }

    if (current.kind === "pinch") {
      const p1 = activeTouchesRef.current.get(current.pointerIds[0]);
      const p2 = activeTouchesRef.current.get(current.pointerIds[1]);
      if (!p1 || !p2) return;
      const midScreen: CanvasPoint = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const scale = dist / current.startDist;
      const nextZoom = Math.min(
        MAX_CANVAS_ZOOM,
        Math.max(MIN_CANVAS_ZOOM, current.startViewport.zoom * scale)
      );
      const worldAtStartMid = screenToWorld(current.startMidScreen, current.startViewport);
      const nextVp: CanvasViewport = {
        zoom: nextZoom,
        x: midScreen.x - worldAtStartMid.x * nextZoom,
        y: midScreen.y - worldAtStartMid.y * nextZoom,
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
      return;
    }

    // Strictly isolate the active pointer so stray palm/secondary touches never pollute strokes or drags
    if (e.pointerId !== current.pointerId) {
      return;
    }

    if (hasReleasedMouseButtons(pointerType, e.buttons, current.startedWithButtons)) {
      finishPointerInteraction({ pointerId: e.pointerId, cancelConnect: true });
      return;
    }

    const worldPt = screenToWorld(screenPt, viewportRef.current);

    if (current.kind === "pan") {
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
      return;
    }

    if (current.kind === "dragText") {
      const dist = Math.hypot(screenPt.x - current.startScreen.x, screenPt.y - current.startScreen.y);
      if (dist > 10) {
        const nextBox = {
          x: Math.min(current.startWorld.x, worldPt.x),
          y: Math.min(current.startWorld.y, worldPt.y),
          width: Math.abs(worldPt.x - current.startWorld.x),
          height: Math.abs(worldPt.y - current.startWorld.y),
        };
        draftTextRectRef.current = nextBox;
        setDraftTextRect(nextBox);
      } else if (draftTextRectRef.current) {
        draftTextRectRef.current = null;
        setDraftTextRect(null);
      }
      return;
    }

    if (current.kind === "marquee") {
      if (!current.captured) {
        if (Math.hypot(screenPt.x - current.startScreen.x, screenPt.y - current.startScreen.y) < 3) {
          return;
        }
        current.captured = true;
        try {
          containerRef.current?.setPointerCapture(current.pointerId);
        } catch {
          /* ignore */
        }
      }
      const x = Math.min(current.startWorld.x, worldPt.x);
      const y = Math.min(current.startWorld.y, worldPt.y);
      const width = Math.abs(worldPt.x - current.startWorld.x);
      const height = Math.abs(worldPt.y - current.startWorld.y);
      const rect: CanvasRect = { x, y, width, height };
      setMarqueeRect(rect);

      const hits = new Set<string>();
      for (const n of doc.nodes) {
        if (rectsIntersect(rect, n)) {
          hits.add(n.id);
        }
      }
      setSelectedNodeIds(hits);
      return;
    }

    if (current.kind === "dragNodes") {
      if (!current.moved) {
        if (Math.hypot(screenPt.x - current.startScreen.x, screenPt.y - current.startScreen.y) < 4) {
          return;
        }
        current.moved = true;
        try {
          containerRef.current?.setPointerCapture(current.pointerId);
        } catch {
          /* ignore */
        }
      }
      const dx = worldPt.x - current.startWorld.x;
      const dy = worldPt.y - current.startWorld.y;
      const primaryInitial = current.initialPositions.get(current.primaryId);
      const primaryNode = doc.nodes.find((n) => n.id === current.primaryId);

      let snapDx = dx;
      let snapDy = dy;
      let nextGuides: CanvasAlignmentGuide[] = [];

      if (primaryInitial && primaryNode) {
        const movingRect: CanvasRect = {
          x: primaryInitial.x + dx,
          y: primaryInitial.y + dy,
          width: primaryNode.width,
          height: primaryNode.height,
        };
        const others = doc.nodes.filter((n) => !current.initialPositions.has(n.id));
        const snapped = computeSnapPosition(movingRect, others, {
          gridSize: 24,
          snapToGrid,
          snapThreshold: 6 / viewportRef.current.zoom,
        });
        snapDx = snapped.x - primaryInitial.x;
        snapDy = snapped.y - primaryInitial.y;
        nextGuides = snapped.guides;
      }

      pendingGuidesRef.current = nextGuides;
      transientNodesRef.current = doc.nodes.map((n) => {
        const init = current.initialPositions.get(n.id);
        if (!init) return n;
        return {
          ...n,
          x: Math.round(init.x + snapDx),
          y: Math.round(init.y + snapDy),
        };
      });
      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          if (transientNodesRef.current) {
            setTransientNodes(transientNodesRef.current);
          }
          setAlignmentGuides(pendingGuidesRef.current);
        });
      }
      return;
    }

    if (current.kind === "resizeNode") {
      const dx = worldPt.x - current.startWorld.x;
      const dy = worldPt.y - current.startWorld.y;
      const r = current.initialRect;
      const targetNode = doc.nodes.find((n) => n.id === current.nodeId);
      const isSticker = isCanvasStickerNode(targetNode);
      const minW = isSticker ? MIN_STICKER_DIMENSION : MIN_NODE_WIDTH;
      const minH = isSticker ? MIN_STICKER_DIMENSION : MIN_NODE_HEIGHT;
      let nextX = r.x;
      let nextY = r.y;
      let nextW = r.width;
      let nextH = r.height;

      if (isSticker) {
        const aspect = Math.max(0.1, r.height / Math.max(1, r.width));
        const effectiveMinW = Math.max(minW, Math.ceil(minH / aspect));
        const rotDeg = targetNode?.rotation || 0;
        const resized = computeAnchoredProportionalResize({
          handle: current.handle,
          centerX: r.x + r.width / 2,
          centerY: r.y + r.height / 2,
          width: r.width,
          height: r.height,
          rotationDeg: rotDeg,
          dx,
          dy,
          minWidth: effectiveMinW,
          snapWidthStep: snapToGrid && Math.abs(rotDeg) < 0.05 ? 12 : undefined,
        });
        nextW = resized.width;
        nextH = resized.height;
        nextX = resized.centerX - nextW / 2;
        nextY = resized.centerY - nextH / 2;
      } else {
        const resized = computeAnchoredRectResize({
          handle: current.handle,
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          rotationDeg: 0,
          dx,
          dy,
          minWidth: minW,
          minHeight: minH,
          snapGrid: snapToGrid ? 12 : undefined,
        });
        nextX = resized.x;
        nextY = resized.y;
        nextW = resized.width;
        nextH = resized.height;
      }

      transientNodesRef.current = doc.nodes.map((n) =>
        n.id === current.nodeId
          ? {
              ...n,
              x: Math.round(nextX),
              y: Math.round(nextY),
              width: Math.round(nextW),
              height: Math.round(nextH),
            }
          : n
      );
      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          if (transientNodesRef.current) {
            setTransientNodes(transientNodesRef.current);
          }
        });
      }
      return;
    }

    if (current.kind === "rotateNode") {
      setHoverCursor(getRotateCursorForPoint(current.center, worldPt));
      const curMouseDeg =
        (Math.atan2(worldPt.y - current.center.y, worldPt.x - current.center.x) * 180) / Math.PI;
      const rawTargetDeg = current.baseRot + (curMouseDeg - current.startMouseDeg);
      const snappedDeg = snapRotationAngle(rawTargetDeg, e.shiftKey);
      let normalized = ((snappedDeg + 180) % 360 + 360) % 360 - 180;
      if (normalized === -180) normalized = 180;
      const finalRot = Math.round(normalized * 10) / 10;

      transientNodesRef.current = doc.nodes.map((n) =>
        n.id === current.nodeId
          ? Math.abs(finalRot) > 0.05
            ? { ...n, rotation: finalRot }
            : (() => {
                const { rotation: _r, ...rest } = n;
                return rest;
              })()
          : n
      );
      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          if (transientNodesRef.current) {
            setTransientNodes(transientNodesRef.current);
          }
        });
      }
      return;
    }

    if (current.kind === "connect") {
      const hoveredNode = doc.nodes.find(
        (n) =>
          n.id !== current.fromNodeId &&
          worldPt.x >= n.x - 16 &&
          worldPt.x <= n.x + n.width + 16 &&
          worldPt.y >= n.y - 16 &&
          worldPt.y <= n.y + n.height + 16
      );
      const snapSide = hoveredNode ? getClosestNodeSide(hoveredNode, worldPt) : undefined;
      setDraftEdge({
        fromNodeId: current.fromNodeId,
        fromSide: current.fromSide,
        toWorldPoint: worldPt,
        snapNodeId: hoveredNode?.id,
        snapSide,
      });
      return;
    }

    if (current.kind === "dragStroke") {
      if (!current.moved) {
        if (Math.hypot(screenPt.x - current.startScreen.x, screenPt.y - current.startScreen.y) < 3) {
          return;
        }
        current.moved = true;
        try {
          containerRef.current?.setPointerCapture(current.pointerId);
        } catch {
          /* ignore */
        }
      }
      const dx = worldPt.x - current.startWorld.x;
      const dy = worldPt.y - current.startWorld.y;
      transientStrokeRef.current = translateStroke(current.initialStroke, dx, dy);
      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          if (transientStrokeRef.current) {
            setTransientStroke(transientStrokeRef.current);
          }
        });
      }
      return;
    }

    if (current.kind === "resizeStroke") {
      transientStrokeRef.current = scaleStrokeFromHandle(
        current.initialStroke,
        current.handle,
        current.startWorld,
        worldPt
      );
      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          if (transientStrokeRef.current) {
            setTransientStroke(transientStrokeRef.current);
          }
        });
      }
      return;
    }

    if (current.kind === "rotateStroke") {
      setHoverCursor(getRotateCursorForPoint(current.center, worldPt));
      const curMouseDeg =
        (Math.atan2(worldPt.y - current.center.y, worldPt.x - current.center.x) * 180) / Math.PI;
      const rawTargetDeg = current.baseRot + (curMouseDeg - current.startMouseDeg);
      const snappedTargetDeg = snapRotationAngle(rawTargetDeg, e.shiftKey);
      const deltaDeg = snappedTargetDeg - current.baseRot;
      transientStrokeRef.current = rotateStrokeByDelta(
        current.initialStroke,
        current.center,
        deltaDeg
      );
      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          if (transientStrokeRef.current) {
            setTransientStroke(transientStrokeRef.current);
          }
        });
      }
      return;
    }

    if (current.kind === "draw") {
      const pts = current.stroke.points;
      if (current.stroke.tool === "highlighter" && e.shiftKey) {
        const snappedEnd = constrainDrawPoint(current.startWorld, worldPt, "highlighter", true);
        current.stroke.points = [
          {
            x: Math.round(current.startWorld.x * 100) / 100,
            y: Math.round(current.startWorld.y * 100) / 100,
          },
          {
            x: Math.round(snappedEnd.x * 100) / 100,
            y: Math.round(snappedEnd.y * 100) / 100,
          },
        ];
        activeStrokeRef.current = current.stroke;
        overlayDrawRef.current?.();
        return;
      }

      const rect = containerRef.current?.getBoundingClientRect();
      const nativeEv = e.nativeEvent as PointerEvent & {
        getCoalescedEvents?: () => PointerEvent[];
      };
      const coalesced =
        typeof nativeEv?.getCoalescedEvents === "function"
          ? nativeEv.getCoalescedEvents()
          : null;
      const samples: Array<{
        clientX: number;
        clientY: number;
        pressure: number;
        pointerType?: string;
      }> = coalesced && coalesced.length > 0 ? coalesced : [e];

      const safeZoom = Math.max(0.15, viewportRef.current.zoom);
      const minScreenStep = pointerType === "pen" ? 1.0 : 1.5;
      const minWorldStep = minScreenStep / safeZoom;
      const minDistSq = minWorldStep * minWorldStep;
      const isPenTool = current.stroke.tool === "pen";
      let appended = false;

      for (let i = 0; i < samples.length; i++) {
        const sample = samples[i];
        const sPt: CanvasPoint = rect
          ? { x: sample.clientX - rect.left, y: sample.clientY - rect.top }
          : screenPt;
        const wPt = screenToWorld(sPt, viewportRef.current);
        const last = pts[pts.length - 1];
        const distSq = (wPt.x - last.x) ** 2 + (wPt.y - last.y) ** 2;
        if (distSq >= minDistSq) {
          const samplePressure = isPenTool
            ? extractPenPressure(
                sample.pointerType || pointerType,
                sample.pressure,
                current.lastPressure
              )
            : undefined;
          if (samplePressure !== undefined) {
            current.lastPressure = samplePressure;
            if (pts.length === 1 && pts[0].p === undefined) {
              pts[0].p = samplePressure;
            }
          }
          pts.push({
            x: Math.round(wPt.x * 100) / 100,
            y: Math.round(wPt.y * 100) / 100,
            ...(samplePressure !== undefined ? { p: samplePressure } : {}),
          });
          appended = true;
        }
      }

      if (appended) {
        activeStrokeRef.current = current.stroke;
        overlayDrawRef.current?.();
      }
      return;
    }

    if (current.kind === "dragShape") {
      const dist = Math.hypot(screenPt.x - current.startScreen.x, screenPt.y - current.startScreen.y);
      if (dist > 6) {
        const endPt = constrainDrawPoint(current.startWorld, worldPt, "rectangle", e.shiftKey);
        const nextDraft: CanvasDraftShapePreview = {
          shape: current.shape,
          rect: {
            x: Math.min(current.startWorld.x, endPt.x),
            y: Math.min(current.startWorld.y, endPt.y),
            width: Math.abs(endPt.x - current.startWorld.x),
            height: Math.abs(endPt.y - current.startWorld.y),
          },
          borderColor: shapeBorderColor,
          borderWidth: shapeBorderWidth,
          noStroke: shapeNoStroke,
          fillColor: shapeFillColor,
          fillOpacity: shapeFillOpacity,
        };
        draftShapeRef.current = nextDraft;
        setDraftShape(nextDraft);
      } else if (draftShapeRef.current) {
        draftShapeRef.current = null;
        setDraftShape(null);
      }
      return;
    }

    if (current.kind === "erase") {
      const rect = containerRef.current?.getBoundingClientRect();
      const nativeEv = e.nativeEvent as PointerEvent & {
        getCoalescedEvents?: () => PointerEvent[];
      };
      const coalesced =
        typeof nativeEv?.getCoalescedEvents === "function"
          ? nativeEv.getCoalescedEvents()
          : null;
      const samples: Array<{ clientX: number; clientY: number }> =
        coalesced && coalesced.length > 0 ? coalesced : [e];
      for (let i = 0; i < samples.length; i++) {
        const sample = samples[i];
        const sPt: CanvasPoint = rect
          ? { x: sample.clientX - rect.left, y: sample.clientY - rect.top }
          : screenPt;
        const wPt = screenToWorld(sPt, viewportRef.current);
        if (eraseWithCapsule(current.lastWorld, wPt)) {
          current.didErase = true;
        }
        current.lastWorld = wPt;
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") {
      activeTouchesRef.current.delete(e.pointerId);
    } else if (e.pointerType === "pen") {
      lastPenActivityAtRef.current = performance.now();
    }
    const current = interactionRef.current;
    if (!current) return;
    if (current.kind === "pinch") {
      if (activeTouchesRef.current.size < 2) {
        multiTouchCooldownUntilRef.current = performance.now() + MULTI_TOUCH_COOLDOWN_MS;
        finishPointerInteraction({
          pointerId: e.pointerId,
          cancelConnect: e.type === "pointercancel",
        });
      }
      return;
    }
    if (e.pointerId !== current.pointerId) return;
    finishPointerInteraction({
      pointerId: e.pointerId,
      cancelConnect: e.type === "pointercancel",
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    // Allow scrolling inside cards when hovering scrollable card text without Ctrl/Meta
    if (!e.ctrlKey && !e.metaKey) {
      const target = e.target as HTMLElement | null;
      const scrollable = target?.closest('[data-canvas-scrollable="true"]') as HTMLElement | null;
      if (scrollable && scrollable.scrollHeight > scrollable.clientHeight + 2) {
        return;
      }
    }

    e.preventDefault();
    hasUserAdjustedViewportRef.current = true;
    const screenPt = getLocalScreenPoint(e);
    setIsViewportInteracting(true);

    const deltaMultiplier = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const deltaX = e.deltaX * deltaMultiplier;
    const deltaY = e.deltaY * deltaMultiplier;

    let nextVp: CanvasViewport;
    if (e.ctrlKey || e.metaKey) {
      const zoomFactor = Math.exp(-deltaY * 0.0015);
      nextVp = zoomViewportAtPoint(
        viewportRef.current,
        viewportRef.current.zoom * zoomFactor,
        screenPt
      );
    } else if (e.shiftKey) {
      const horizontalDelta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
      nextVp = {
        ...viewportRef.current,
        x: viewportRef.current.x - horizontalDelta,
      };
    } else {
      nextVp = {
        ...viewportRef.current,
        x: viewportRef.current.x - deltaX,
        y: viewportRef.current.y - deltaY,
      };
    }

    viewportRef.current = nextVp;
    if (wheelRafRef.current === null) {
      wheelRafRef.current = window.requestAnimationFrame(() => {
        wheelRafRef.current = null;
        scheduleViewportSync(viewportRef.current, 90);
      });
    }
  };

  const handleDropOnCanvas = (e: React.DragEvent<HTMLDivElement>) => {
    if (readOnly) return;
    e.preventDefault();
    hasUserAdjustedViewportRef.current = true;
    const screenPt = getLocalScreenPoint(e);
    const worldPt = screenToWorld(screenPt, viewportRef.current);

    if (hasStickerDragPayload(e.dataTransfer)) {
      const payload = parseStickerDragPayload(
        e.dataTransfer.getData(LUNO_STICKER_DRAG_MIME)
      );
      if (payload) {
        void handleInsertSticker(payload, worldPt);
        return;
      }
    }

    const rawIds = e.dataTransfer.getData("application/x-luno-note-ids");
    if (rawIds) {
      try {
        const ids = JSON.parse(rawIds);
        if (Array.isArray(ids)) {
          ids.forEach((id, idx) => {
            const found = notes.find((n) => n.id === id);
            if (found && found.id !== note.id) {
              handleAddFileNode(found, {
                x: worldPt.x + idx * 36,
                y: worldPt.y + idx * 36,
              });
            }
          });
          return;
        }
      } catch {
        /* fallback below */
      }
    }

    const plain = e.dataTransfer.getData("text/plain")?.trim();
    if (plain) {
      const firstLine = plain.split(/\r?\n/)[0]?.trim();
      if (firstLine) {
        const matched = notes.find((n) => {
          const rel = getRelativePathForNote(n);
          return n.fileName === firstLine || n.title === firstLine || rel === firstLine;
        });
        if (matched && matched.id !== note.id) {
          handleAddFileNode(matched, worldPt);
          return;
        }
        const safeUrl = /^https?:\/\//i.test(firstLine) ? sanitizeCanvasLinkUrl(firstLine) : "";
        if (safeUrl) {
          addNodeAt({
            id: `link-${crypto.randomUUID().slice(0, 8)}`,
            type: "link",
            x: Math.round(worldPt.x - 220),
            y: Math.round(worldPt.y - 150),
            width: 440,
            height: 300,
            url: safeUrl,
          });
          return;
        }
        const estimatedLines = Math.min(6, Math.max(1, plain.split(/\r?\n/).length));
        const dropHeight = Math.min(180, Math.max(56, estimatedLines * 24 + 28));
        addNodeAt({
          id: `node-${crypto.randomUUID().slice(0, 8)}`,
          type: "text",
          x: Math.round(worldPt.x - 140),
          y: Math.round(worldPt.y - dropHeight / 2),
          width: 280,
          height: dropHeight,
          text: plain,
        });
      }
    }
  };

  const renderNodes = transientNodes ?? doc.nodes;
  const renderNodesRef = useRef(renderNodes);
  renderNodesRef.current = renderNodes;
  const renderEdgesRef = useRef(doc.edges);
  renderEdgesRef.current = doc.edges;

  // Visible culled nodes (groups sorted before cards)
  const visibleNodes = useMemo(() => {
    const groups: CanvasNode[] = [];
    const cards: CanvasNode[] = [];
    for (const n of renderNodes) {
      if (
        !selectedNodeIds.has(n.id) &&
        editingNodeId !== n.id &&
        !isRectInViewport(n, viewport, containerSize.width, containerSize.height, 560)
      ) {
        continue;
      }
      if (n.type === "group") groups.push(n);
      else cards.push(n);
    }
    return [...groups, ...cards];
  }, [renderNodes, viewport, containerSize.width, containerSize.height, selectedNodeIds, editingNodeId]);

  const selectedNodes = useMemo(
    () => renderNodes.filter((n) => selectedNodeIds.has(n.id)),
    [renderNodes, selectedNodeIds]
  );
  const selectedEdge = useMemo(
    () => (selectedEdgeId ? doc.edges.find((e) => e.id === selectedEdgeId) || null : null),
    [doc.edges, selectedEdgeId]
  );
  const renderStrokes = useMemo(() => {
    const base = transientErasedStrokes ?? (doc.luno?.strokes || []);
    if (!transientStroke) return base;
    return base.map((s) => (s.id === transientStroke.id ? transientStroke : s));
  }, [doc.luno?.strokes, transientErasedStrokes, transientStroke]);
  const selectedStroke = useMemo(
    () => (selectedStrokeId ? renderStrokes.find((s) => s.id === selectedStrokeId) || null : null),
    [renderStrokes, selectedStrokeId]
  );

  const handleUpdateSelectedStroke = useCallback(
    (patch: CanvasStrokeStylePatch) => {
      if (readOnly || !selectedStrokeId) return;
      commitDoc(
        (prev) => ({
          ...prev,
          luno: {
            ...(prev.luno || { version: 1 }),
            strokes: (prev.luno?.strokes || []).map((s) =>
              s.id === selectedStrokeId ? { ...s, ...patch } : s
            ),
          },
        }),
        `stroke-style-${selectedStrokeId}`
      );
    },
    [readOnly, selectedStrokeId, commitDoc]
  );

  const selectedGroupChildCount = useMemo(() => {
    if (selectedNodes.length !== 1 || selectedNodes[0].type !== "group") return 0;
    return findNodesInsideGroup(selectedNodes[0], doc.nodes).length;
  }, [selectedNodes, doc.nodes]);

  const handleArrangeGroupChildren = useCallback(
    (action: CanvasGroupLayoutAction) => {
      if (readOnly || selectedNodes.length !== 1 || selectedNodes[0].type !== "group") return;
      const groupId = selectedNodes[0].id;
      commitDoc((prev) => {
        const grp = prev.nodes.find((n) => n.id === groupId && n.type === "group");
        if (!grp) return prev;
        const nextNodes = arrangeGroupChildren(grp, prev.nodes, action);
        if (nextNodes === prev.nodes) return prev;
        return { ...prev, nodes: nextNodes };
      });
    },
    [readOnly, selectedNodes, commitDoc]
  );

  const handleUpdateSelectedNodesStyle = useCallback(
    (patch: CanvasNodeStylePatch) => {
      if (readOnly || selectedNodeIds.size === 0) return;
      commitDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (selectedNodeIds.has(n.id) ? { ...n, ...patch } : n)),
      }));
    },
    [readOnly, selectedNodeIds, commitDoc]
  );

  const activeFontFamily = useMemo(() => {
    if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
      return selectedNodes[0].fontFamily;
    }
    return fontFamily;
  }, [selectedNodes, fontFamily]);

  const handleFontFamilyChange = useCallback(
    (nextFont: string | undefined) => {
      setFontFamily(nextFont);
      if (readOnly) return;
      if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
        commitDoc((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (!selectedNodeIds.has(n.id) || n.type !== "text") return n;
            if (!nextFont) {
              const { fontFamily: _removed, ...rest } = n;
              return rest;
            }
            return { ...n, fontFamily: nextFont };
          }),
        }));
      }
    },
    [readOnly, selectedNodes, selectedNodeIds, commitDoc]
  );

  const activeTextColor = useMemo(() => {
    if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
      return selectedNodes[0].textColor;
    }
    return textColor;
  }, [selectedNodes, textColor]);

  const activeTextAlign = useMemo<CanvasTextAlign>(() => {
    if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
      return selectedNodes[0].textAlign || "center";
    }
    return textAlign;
  }, [selectedNodes, textAlign]);

  const activeVerticalAlign = useMemo<CanvasVerticalAlign>(() => {
    if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
      return selectedNodes[0].verticalAlign || "middle";
    }
    return verticalAlign;
  }, [selectedNodes, verticalAlign]);

  const handleTextAlignChange = useCallback(
    (nextAlign: CanvasTextAlign) => {
      setTextAlign(nextAlign);
      if (readOnly) return;
      if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
        commitDoc((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            selectedNodeIds.has(n.id) && n.type === "text" ? { ...n, textAlign: nextAlign } : n
          ),
        }));
      }
    },
    [readOnly, selectedNodes, selectedNodeIds, commitDoc]
  );

  const handleVerticalAlignChange = useCallback(
    (nextAlign: CanvasVerticalAlign) => {
      setVerticalAlign(nextAlign);
      if (readOnly) return;
      if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
        commitDoc((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            selectedNodeIds.has(n.id) && n.type === "text" ? { ...n, verticalAlign: nextAlign } : n
          ),
        }));
      }
    },
    [readOnly, selectedNodes, selectedNodeIds, commitDoc]
  );

  const handleTextColorChange = useCallback(
    (nextColor: string | undefined) => {
      setTextColor(nextColor);
      if (readOnly) return;
      if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
        commitDoc((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (!selectedNodeIds.has(n.id) || n.type !== "text") return n;
            if (!nextColor) {
              const { textColor: _removed, ...rest } = n;
              return rest;
            }
            return { ...n, textColor: nextColor };
          }),
        }));
      }
    },
    [readOnly, selectedNodes, selectedNodeIds, commitDoc]
  );

  const activeTextFontSize = useMemo(() => {
    if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
      return Math.round(baseEditorFontSize * (selectedNodes[0].fontScale || 1));
    }
    return textFontSize ?? baseEditorFontSize;
  }, [selectedNodes, baseEditorFontSize, textFontSize]);

  const handleTextFontSizeChange = useCallback(
    (nextSize: number) => {
      setTextFontSize(nextSize);
      if (readOnly) return;
      if (selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text")) {
        const nextScale =
          nextSize === baseEditorFontSize
            ? undefined
            : Number((nextSize / baseEditorFontSize).toFixed(3));
        commitDoc((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (!selectedNodeIds.has(n.id) || n.type !== "text") return n;
            if (nextScale === undefined || nextScale === 1) {
              const { fontScale: _removed, ...rest } = n;
              return rest;
            }
            return { ...n, fontScale: nextScale };
          }),
        }));
      }
    },
    [readOnly, selectedNodes, selectedNodeIds, baseEditorFontSize, commitDoc]
  );

  // Quantize zoom prop passed into cards so smooth zooming/panning never forces card or <webview> re-renders
  const cardLodZoom = viewport.zoom < 0.25 ? 0.2 : viewport.zoom < 0.28 ? 0.26 : 1;

  const handleStartEdit = useCallback(
    (nodeId: string) => {
      const targetNode = renderNodesRef.current.find((n) => n.id === nodeId);
      if (targetNode?.type === "link") {
        if (!readOnly) {
          openEditLinkDialog(targetNode);
        }
        return;
      }
      setEditingNodeId(nodeId);
    },
    [openEditLinkDialog, readOnly]
  );

  const handleCancelEdit = useCallback(() => {
    setEditingNodeId(null);
  }, []);

  const handleCommitEdit = useCallback(
    (nodeId: string, nextValue: string) => {
      setEditingNodeId(null);
      commitDoc((prev) => {
        const existing = prev.nodes.find((n) => n.id === nodeId);
        if (!existing) return prev;
        if (existing.type === "text" && (existing.text || "") === nextValue) {
          return prev;
        }
        if (existing.type === "group" && (existing.label || "") === nextValue) {
          return prev;
        }
        return {
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== nodeId) return n;
            if (n.type === "text") return { ...n, text: nextValue };
            if (n.type === "group") return { ...n, label: nextValue };
            return n;
          }),
        };
      });
    },
    [commitDoc]
  );

  const handleOpenNoteById = useCallback((targetId: string, split?: boolean) => {
    onSelectNoteRef.current?.(targetId, split);
  }, []);

  const handleOpenWikilink = useCallback((targetName: string) => {
    const clean = targetName.trim().toLowerCase();
    const found = notesRef.current.find((n) => {
      const title = (n.title || "").trim().toLowerCase();
      const base = (n.fileName || "").replace(/\.[^/.]+$/, "").trim().toLowerCase();
      const fname = (n.fileName || "").trim().toLowerCase();
      return title === clean || base === clean || fname === clean;
    });
    if (found) onSelectNoteRef.current?.(found.id, false);
  }, []);

  const handleOpenWebUrl = useCallback((url: string, title?: string) => {
    if (onOpenWebTabRef.current) onOpenWebTabRef.current(url, title);
    else window.open(url, "_blank", "noopener,noreferrer");
  }, []);

  const handleOpenMediaLightbox = useCallback((payload: CanvasMediaLightboxPayload) => {
    setLightboxState(payload);
  }, []);

  const handleSelectEdge = useCallback((edgeId: string) => {
    setSelectedEdgeId(edgeId);
    setSelectedNodeIds(new Set());
    setSelectedStrokeId(null);
  }, []);

  const handleDoubleClickEdge = useCallback(
    (edgeId: string) => {
      if (readOnly) return;
      setSelectedEdgeId(edgeId);
      setSelectedNodeIds(new Set());
      setSelectedStrokeId(null);
      setEditingNodeId(null);
      setEditingEdgeId(edgeId);
    },
    [readOnly]
  );

  const handleCommitEdgeLabel = useCallback(
    (edgeId: string, nextLabel: string) => {
      setEditingEdgeId(null);
      const trimmed = nextLabel.trim();
      commitDoc((prev) => {
        const existing = prev.edges.find((ed) => ed.id === edgeId);
        if (!existing) return prev;
        if ((existing.label || "") === trimmed) return prev;
        return {
          ...prev,
          edges: prev.edges.map((ed) =>
            ed.id === edgeId ? { ...ed, label: trimmed || undefined } : ed
          ),
        };
      });
    },
    [commitDoc]
  );

  const handleCancelEdgeLabel = useCallback(() => {
    setEditingEdgeId(null);
  }, []);

  const handleMinimapPanToWorld = useCallback(
    (wx: number, wy: number) => {
      hasUserAdjustedViewportRef.current = true;
      const vp = viewportRef.current;
      commitViewport({
        ...vp,
        x: containerSize.width / 2 - wx * vp.zoom,
        y: containerSize.height / 2 - wy * vp.zoom,
      });
    },
    [containerSize.width, containerSize.height, commitViewport]
  );

  const latestNodesRef = useRef(renderNodes);
  latestNodesRef.current = renderNodes;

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
      setSelectedNodeIds(new Set([target.id]));
      setSelectedEdgeId(null);
    },
    [containerSize.width, containerSize.height, commitViewport]
  );

  // Export handlers
  const buildExportOptions = async () => {
    const activeFontKey = settings.editorFontFamily || settings.fontFamily || "inter";
    const defaultFontFamily =
      FONT_FAMILY_CSS[activeFontKey] ||
      customFonts?.find((f) => f.id === activeFontKey)?.css ||
      undefined;

    const imageDataUrls: Record<string, string> = {};
    const imageNodes = doc.nodes.filter((n) => n.type === "file");
    await Promise.all(
      imageNodes.map(async (node) => {
        if (node.type !== "file") return;
        const cleanFile = node.file.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
        const matched = notes.find((item) => {
          if (!item.fileName) return false;
          const rel = (item.folderPath ? `${item.folderPath}/${item.fileName}` : item.fileName)
            .replace(/\\/g, "/")
            .toLowerCase();
          return rel === cleanFile || item.fileName.toLowerCase() === (cleanFile.split("/").pop() || cleanFile);
        });
        const { kind } = resolveFilePreviewMeta(node.file, matched, node.subpath);
        if (kind !== "image") return;
        if (matched?.content && matched.content.startsWith("data:image/")) {
          imageDataUrls[node.id] = matched.content;
          return;
        }
        if (/^https:\/\//i.test(node.file) && (isCanvasStickerNode(node) || isKnownStickerCdnUrl(node.file))) {
          try {
            const stickerDataUrl = await resolveCachedStickerDataUrl(node.file);
            if (stickerDataUrl && stickerDataUrl.startsWith("data:image/")) {
              imageDataUrls[node.id] = stickerDataUrl;
              return;
            }
          } catch {
            /* ignore */
          }
        }
        if (resolveAssetDataUrl) {
          try {
            const dataUrl = await resolveAssetDataUrl(node.file);
            if (dataUrl && dataUrl.startsWith("data:image/")) {
              imageDataUrls[node.id] = dataUrl;
              return;
            }
          } catch {
            /* ignore */
          }
        }
        try {
          const idbBlob = await getImageFromIndexedDb(node.file);
          if (idbBlob) {
            const dataUrl = await blobToDataUrl(idbBlob);
            if (dataUrl.startsWith("data:image/")) {
              imageDataUrls[node.id] = dataUrl;
            }
          }
        } catch {
          /* ignore */
        }
      })
    );

    const usedFontCss: string[] = [];
    if (defaultFontFamily) usedFontCss.push(defaultFontFamily);
    for (const node of doc.nodes) {
      if (node.type === "text" && node.fontFamily) {
        const css =
          FONT_FAMILY_CSS[node.fontFamily] ||
          customFonts?.find((f) => f.id === node.fontFamily)?.css;
        if (css) usedFontCss.push(css);
      }
    }
    const embeddedFontCss = await collectEmbeddedCanvasFontCss(usedFontCss);

    return {
      isDark,
      title: note.fileName || note.title,
      gridStyle,
      baseFontSize: baseEditorFontSize,
      defaultFontFamily,
      customFonts: customFonts?.map((f) => ({ id: f.id, css: f.css })),
      imageDataUrls,
      embeddedFontCss,
    };
  };

  const handleExportSvg = async () => {
    const exportOptions = await buildExportOptions();
    const svg = generateCanvasSvg(doc, exportOptions);
    const baseName = (note.fileName || note.title || "canvas").replace(/\.canvas$/i, "");
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: t("canvas.exportSuccess"),
      description: `${baseName}.svg`,
    });
  };

  const handleExportPng = async () => {
    const exportOptions = await buildExportOptions();
    const blob = await exportCanvasAsPngBlob(doc, exportOptions);
    if (!blob) {
      toast({
        title: t("common.error"),
        description: t("canvas.exportFailed"),
        variant: "destructive",
      });
      return;
    }
    const baseName = (note.fileName || note.title || "canvas").replace(/\.canvas$/i, "");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}.png`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: t("canvas.exportSuccess"),
      description: `${baseName}.png`,
    });
  };

  const handleCopyJson = async () => {
    await copyToClipboard(serializeCanvasDocument(doc));
    toast({
      title: t("common.copied"),
      description: t("canvas.copiedJsonDesc"),
    });
  };

  exportActionsRef.current = {
    exportPng: handleExportPng,
    exportSvg: handleExportSvg,
    copyJson: handleCopyJson,
  };

  // Breadcrumb Portal Targets (preserved per LN-ARCH-01 / Breadcrumb contract)
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [statusPortalTarget, setStatusPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const actionId = `breadcrumb-editor-actions-${paneId}`;
    const statusId = `breadcrumb-save-status-${paneId}`;

    const syncTargets = () => {
      const a = document.getElementById(actionId);
      const s = document.getElementById(statusId);
      setPortalTarget(a && a.isConnected ? a : null);
      setStatusPortalTarget(s && s.isConnected ? s : null);
    };
    syncTargets();

    window.addEventListener("luno:breadcrumb-mounted", syncTargets);
    window.addEventListener("luno:breadcrumb-unmounted", syncTargets);
    return () => {
      window.removeEventListener("luno:breadcrumb-mounted", syncTargets);
      window.removeEventListener("luno:breadcrumb-unmounted", syncTargets);
    };
  }, [paneId, note.id]);

  const renderSaveStatus = () => {
    const isAnim = settings?.enableAnimations !== false;
    const solidCheckIcon = (
      <CheckCircle2
        key={saveStatus}
        className={`h-3.5 w-3.5 shrink-0 fill-primary text-primary-foreground [&_circle]:stroke-primary ${
          isAnim ? "animate-in zoom-in-75 fade-in duration-300 ease-out" : ""
        }`}
      />
    );

    let icon: React.ReactNode = solidCheckIcon;
    let text = t("saveStatus.saved");
    let textClass = "text-primary font-medium";

    switch (saveStatus) {
      case "saving":
        icon = <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground/70" />;
        text = t("saveStatus.saving");
        textClass = "text-muted-foreground/70 font-medium";
        break;
      case "auto_saving":
        icon = <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground/70" />;
        text = t("saveStatus.autoSaving");
        textClass = "text-muted-foreground/70 font-medium";
        break;
      case "auto_saved":
        text = t("saveStatus.autoSaved");
        break;
      case "manually_saved":
        text = t("saveStatus.manuallySaved");
        break;
      case "unsaved":
        icon = <CircleDotDashedIcon className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />;
        text = t("saveStatus.unsavedChanges");
        textClass = "text-amber-600 dark:text-amber-400 font-medium";
        break;
      case "failed":
        icon = <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />;
        text = t("saveStatus.saveFailed");
        textClass = "text-rose-600 dark:text-rose-400 font-medium";
        break;
    }

    const getLastEditedLabel = () => {
      if (!lastEditedTime) return t("saveStatus.editedJustNow");
      const diffSec = Math.floor((Date.now() - lastEditedTime) / 1000);
      if (diffSec < 10) return t("saveStatus.editedJustNow");
      if (diffSec < 60) return t("saveStatus.editedAt", { time: t("saveStatus.secondsAgo", { count: diffSec }) });
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return t("saveStatus.editedAt", { time: t("saveStatus.minutesAgo", { count: diffMin }) });
      const diffHr = Math.floor(diffMin / 60);
      return t("saveStatus.editedAt", { time: t("saveStatus.hoursAgo", { count: diffHr }) });
    };

    const isIconOnly = paneId !== "main";

    return (
      <div className="flex items-center gap-1.5 select-none text-[11.5px] shrink-0 transition-opacity duration-300">
        <Tooltip>
          <TooltipTrigger asChild>
            <div className={`flex items-center gap-1 cursor-default transition-colors duration-200 ${textClass}`}>
              {icon}
              {!isIconOnly && <span className="hidden @sm:inline">{text}</span>}
            </div>
          </TooltipTrigger>
          <TooltipContent>{text}</TooltipContent>
        </Tooltip>
        {!isIconOnly && (
          <>
            <span className="hidden @md:inline text-muted-foreground/30 font-light">|</span>
            <span className="hidden @md:inline text-muted-foreground/70">{getLastEditedLabel()}</span>
          </>
        )}
      </div>
    );
  };

  const renderBreadcrumbActions = () => {
    const SearchIcon = getToolbarIcon("search", pack, Search);
    const SaveIcon = getToolbarIcon("save", pack, Save);
    const ShareIcon = getToolbarIcon("share", pack, Share2);
    const HistoryIcon = getToolbarIcon("history", pack, History);
    const LockIcon = getToolbarIcon("lock", pack, Lock);
    const FileIcon = getToolbarIcon("file", pack, FileText);

    return (
      <>
        <Popover open={isSearchOpen} onOpenChange={setIsSearchOpen}>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("sidebar.searchShortPlaceholder")}
                  className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
                >
                  <SearchIcon className="h-3.5 w-3.5" />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("sidebar.searchShortPlaceholder")}</TooltipContent>
          </Tooltip>
          <PopoverContent
            data-canvas-search-popover="true"
            align="end"
            sideOffset={6}
            className="w-64 sm:w-72 p-2 rounded-2xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md select-text"
          >
            <div
              data-search-box="true"
              className="flex items-center gap-2 rounded-xl bg-muted/60 px-2.5 py-1.5 border border-border/60 focus-within:border-primary transition-colors"
            >
              <SearchIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (e.shiftKey) focusMatchedNode(currentMatchIndex - 1);
                    else focusMatchedNode(currentMatchIndex + 1);
                  } else if (e.key === "Escape") {
                    if (searchQuery) setSearchQuery("");
                    else setIsSearchOpen(false);
                  }
                }}
                placeholder={t("canvas.searchPlaceholder")}
                className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none font-normal"
                autoFocus
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label={t("home.clearSearch")}
                  onClick={() => setSearchQuery("")}
                  className="p-0.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            {searchQuery.trim() && (
              <div className="mt-2 px-1 text-[11px] text-muted-foreground flex items-center justify-between border-t border-border/40 pt-1.5">
                <span>
                  {matchedNodes.length > 0
                    ? t(matchedNodes.length === 1 ? "canvas.foundItemsOne" : "canvas.foundItemsMany", {
                        total: matchedNodes.length,
                        progress:
                          currentMatchIndex >= 0 ? ` (${currentMatchIndex + 1}/${matchedNodes.length})` : "",
                      })
                    : t("canvas.noMatchingItems")}
                </span>
                {matchedNodes.length > 0 && (
                  <div className="flex items-center gap-0.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={t("relations.previousMatchShiftEnter")}
                          onClick={() => focusMatchedNode(currentMatchIndex - 1)}
                          className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top">{t("relations.previousMatchShiftEnter")}</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={t("relations.nextMatchEnter")}
                          onClick={() => focusMatchedNode(currentMatchIndex + 1)}
                          className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top">{t("relations.nextMatchEnter")}</TooltipContent>
                    </Tooltip>
                  </div>
                )}
              </div>
            )}
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("editor.saveFile")}
                  className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
                >
                  <SaveIcon className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("editor.saveFile")}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5 shadow-md">
            <DropdownMenuItem
              onClick={() => void onRequestSave()}
              className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
            >
              <SaveIcon className="h-4 w-4 shrink-0" />
              <span>{t("editor.save")}</span>
            </DropdownMenuItem>
            {onRequestSaveAs && (
              <DropdownMenuItem
                onClick={() => void onRequestSaveAs()}
                className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
              >
                <FileIcon className="h-4 w-4 shrink-0" />
                <span>{t("editor.saveAs")}</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => void handleExportPng()}
              className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
            >
              <ImageIcon className="h-4 w-4 shrink-0" />
              <span>{t("canvas.exportPng")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => void handleExportSvg()}
              className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>{t("canvas.exportSvg")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => void handleCopyJson()}
              className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
            >
              <FileCode className="h-4 w-4 shrink-0" />
              <span>{t("canvas.copyJson")}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {onRequestShare && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={!note || isSharingLoading || (note.isLocked && !note.isDecrypted)}
                onClick={onRequestShare}
                aria-label={t("breadcrumb.share")}
                className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
              >
                {isSharingLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShareIcon className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("breadcrumb.share")}</TooltipContent>
          </Tooltip>
        )}

        {onOpenVersionHistory && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onOpenVersionHistory}
                aria-label={t("breadcrumb.versionHistory")}
                className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
              >
                <HistoryIcon className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("breadcrumb.versionHistory")}</TooltipContent>
          </Tooltip>
        )}

        {note.isLocked && note.isDecrypted && onRelockNote && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  clearCanvasHistorySession(note.id);
                  onRelockNote(note.id);
                }}
                aria-label={t("pinLock.relockNote")}
                className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
              >
                <LockIcon className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("pinLock.relockNote")}</TooltipContent>
          </Tooltip>
        )}
      </>
    );
  };

  // Native SVG cursors for Eraser (PDF Editor parity), Sticky Note, and Group placement
  const eraserCursorStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (isPanning) {
      return { cursor: "grabbing" };
    }
    if (spacePressed || readOnly) {
      return hoverCursor ? { cursor: hoverCursor } : undefined;
    }
    if (activeTool === "sticky") {
      const stickySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><path d="M6 1v10M1 6h10" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round"/><path d="M6 1v10M1 6h10" stroke="#ffffff" stroke-width="1.25" stroke-linecap="round"/><path d="M11 10h13a1.5 1.5 0 0 1 1.5 1.5v10.5L21 26.5H11A1.5 1.5 0 0 1 9.5 25V11.5A1.5 1.5 0 0 1 11 10Z" fill="#fef08a" stroke="#ca8a04" stroke-width="1.35" stroke-linejoin="round"/><path d="M21 26.5V22h4.5" fill="#fde047" stroke="#ca8a04" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
      return {
        cursor: `url("data:image/svg+xml;utf8,${encodeURIComponent(stickySvg)}") 6 6, crosshair`,
      };
    }
    if (activeTool === "group") {
      const groupFill = isDark ? "#164e63" : "#cffafe";
      const groupSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><path d="M6 1v10M1 6h10" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round"/><path d="M6 1v10M1 6h10" stroke="#ffffff" stroke-width="1.25" stroke-linecap="round"/><rect x="9.5" y="10" width="8.5" height="3.5" rx="1.25" fill="#06b6d4"/><rect x="9.5" y="15" width="16.5" height="11.5" rx="2.2" fill="${groupFill}" stroke="#06b6d4" stroke-width="1.4"/></svg>`;
      return {
        cursor: `url("data:image/svg+xml;utf8,${encodeURIComponent(groupSvg)}") 6 6, crosshair`,
      };
    }
    if (activeTool !== "eraser") {
      return hoverCursor ? { cursor: hoverCursor } : undefined;
    }
    const diam = Math.max(8, Math.min(96, Math.round(eraserWidth * viewport.zoom)));
    const rad = Math.max(3, Math.floor((diam - 2) / 2));
    const half = Math.ceil(diam / 2) + 1;
    const sz = half * 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}"><circle cx="${half}" cy="${half}" r="${rad}" fill="rgba(255,255,255,0.45)" stroke="#334155" stroke-width="1.25"/></svg>`;
    return {
      cursor: `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") ${half} ${half}, crosshair`,
    };
  }, [isPanning, activeTool, spacePressed, readOnly, hoverCursor, eraserWidth, viewport.zoom, isDark]);

  const cursorClass = isPanning
    ? "cursor-grabbing"
    : spacePressed || activeTool === "hand"
    ? "cursor-grab active:cursor-grabbing"
    : activeTool === "pen" ||
      activeTool === "highlighter" ||
      activeTool === "shape" ||
      activeTool === "sticky" ||
      activeTool === "group"
    ? "cursor-crosshair"
    : activeTool === "text"
    ? "cursor-text"
    : "cursor-default";

  return (
    <div
      data-canvas-view="true"
      className="relative flex flex-1 min-h-0 min-w-0 w-full h-full flex-row overflow-hidden bg-transparent"
    >
      <div className="relative flex flex-1 min-h-0 min-w-0 h-full flex-col overflow-hidden">
        {statusPortalTarget && createPortal(renderSaveStatus(), statusPortalTarget)}
        {portalTarget && createPortal(renderBreadcrumbActions(), portalTarget)}

        {/* Top Editor Toolbar (Matches Markdown & PDF Editor Capsule Bar) */}
        <CanvasToolbar
          activeTool={activeTool}
          activeInsertShape={activeInsertShape}
          onSelectTool={handleSelectTool}
          onSelectInsertShape={handleSelectInsertShape}
          onOpenFilePicker={() => {
            pendingAddWorldPosRef.current = null;
            setFilePickerOpen(true);
          }}
          onOpenImageUrlDialog={() => {
            pendingAddWorldPosRef.current = null;
            setImageUrlInput("");
            setImageDialogOpen(true);
          }}
          onOpenWorkspaceImagePicker={() => {
            pendingAddWorldPosRef.current = null;
            setWorkspaceImageDialogOpen(true);
          }}
          onTriggerUploadImage={() => {
            pendingAddWorldPosRef.current = null;
            imageInputRef.current?.click();
          }}
          isStickerPanelOpen={effectiveStickerPanelOpen}
          onToggleStickerPanel={toggleStickerPanel}
          onOpenLinkDialog={() => openAddLinkDialog(null)}
        canUndo={canUndoCanvas(history)}
        canRedo={canRedoCanvas(history)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        penColor={penColor}
        defaultPenColor={defaultPenColor}
        onPenColorChange={handlePenColorChange}
        penWidth={penWidth}
        onPenWidthChange={setPenWidth}
        shapeBorderColor={shapeBorderColor}
        onShapeBorderColorChange={setShapeBorderColor}
        shapeBorderWidth={shapeBorderWidth}
        onShapeBorderWidthChange={setShapeBorderWidth}
        shapeNoStroke={shapeNoStroke}
        onShapeNoStrokeChange={setShapeNoStroke}
        shapeFillColor={shapeFillColor}
        onShapeFillColorChange={setShapeFillColor}
        shapeFillOpacity={shapeFillOpacity}
        onShapeFillOpacityChange={setShapeFillOpacity}
        highlightColor={highlightColor}
        onHighlightColorChange={setHighlightColor}
        highlightWidth={highlightWidth}
        onHighlightWidthChange={setHighlightWidth}
        eraserWidth={eraserWidth}
        onEraserWidthChange={setEraserWidth}
        activeTextFontSize={activeTextFontSize}
        onTextFontSizeChange={handleTextFontSizeChange}
        activeFontFamily={activeFontFamily}
        onFontFamilyChange={handleFontFamilyChange}
        activeTextColor={activeTextColor}
        onTextColorChange={handleTextColorChange}
        activeTextAlign={activeTextAlign}
        onTextAlignChange={handleTextAlignChange}
        activeVerticalAlign={activeVerticalAlign}
        onVerticalAlignChange={handleVerticalAlignChange}
        selectedNodes={selectedNodes}
        selectedEdge={selectedEdge}
        selectedStroke={selectedStroke}
        onUpdateSelectedStroke={handleUpdateSelectedStroke}
        onUpdateSelectedNodesStyle={handleUpdateSelectedNodesStyle}
        onSetSelectionColor={(color) =>
          commitDoc((prev) => ({
            ...prev,
            nodes: prev.nodes.map((n) =>
              selectedNodeIds.has(n.id) && !isCanvasStickerNode(n) ? { ...n, color } : n
            ),
          }))
        }
        onSetNodesShape={(shape) => {
          const shapeDef = getShapeDefinition(shape);
          commitDoc((prev) => ({
            ...prev,
            nodes: prev.nodes.map((n) => {
              if (!selectedNodeIds.has(n.id) || n.type !== "text") return n;
              return {
                ...n,
                shape: shape === "card" ? undefined : shape,
                ...(shapeDef
                  ? {
                      width: Math.max(n.width, shapeDef.minComfortableWidth),
                      height: Math.max(n.height, shapeDef.minComfortableHeight),
                    }
                  : {}),
              };
            }),
          }));
        }}
        selectedGroupChildCount={selectedGroupChildCount}
        onArrangeGroupChildren={handleArrangeGroupChildren}
        canPaste={hasClipboardItems}
        onCopySelection={() => void handleCopySelection()}
        onCutSelection={() => void handleCutSelection()}
        onPaste={() => void handlePasteFromClipboard()}
        onDuplicateSelection={handleDuplicateSelection}
        onSetEdgeColor={(color) => {
          if (!selectedEdge) return;
          commitDoc((prev) => ({
            ...prev,
            edges: prev.edges.map((ed) => (ed.id === selectedEdge.id ? { ...ed, color } : ed)),
          }));
        }}
        onSetEdgeStyle={(style) => {
          if (!selectedEdge) return;
          commitDoc((prev) => ({
            ...prev,
            edges: prev.edges.map((ed) =>
              ed.id === selectedEdge.id ? { ...ed, style: style === "bezier" ? undefined : style } : ed
            ),
          }));
        }}
        onCycleEdgeArrow={() => {
          if (!selectedEdge) return;
          commitDoc((prev) => ({
            ...prev,
            edges: prev.edges.map((ed) => {
              if (ed.id !== selectedEdge.id) return ed;
              const isTwoWay = ed.fromEnd === "arrow" && ed.toEnd !== "none";
              const isNone = ed.toEnd === "none" && ed.fromEnd !== "arrow";
              if (isNone) return { ...ed, fromEnd: "none", toEnd: "arrow" };
              if (isTwoWay) return { ...ed, fromEnd: "none", toEnd: "none" };
              return { ...ed, fromEnd: "arrow", toEnd: "arrow" };
            }),
          }));
        }}
        onToggleEdgeDashed={() => {
          if (!selectedEdge) return;
          commitDoc((prev) => ({
            ...prev,
            edges: prev.edges.map((ed) =>
              ed.id === selectedEdge.id ? { ...ed, dashed: !ed.dashed } : ed
            ),
          }));
        }}
        onEditEdgeLabel={() => {
          if (!selectedEdge || readOnly) return;
          setEditingNodeId(null);
          setEditingEdgeId(selectedEdge.id);
        }}
        onDeleteSelection={handleDeleteSelection}
        readOnly={readOnly}
      />

      {/* Main Interactive Canvas Surface */}
      <div className="relative flex flex-1 min-h-0 min-w-0 w-full overflow-hidden">
        {parseError && (
          <div
            data-floating-pill="true"
            style={{ fontFamily: "var(--app-font-family, inherit)" }}
            className="pointer-events-auto absolute left-4 top-14 z-20 flex items-center gap-2 rounded-xl border border-border/70 bg-card px-3.5 py-2 text-xs text-foreground shadow-sm"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <span className="font-medium">
              {t("canvas.malformedJsonWarning")}
            </span>
          </div>
        )}

        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div
              ref={containerRef}
              tabIndex={0}
              data-canvas-viewport="true"
              onContextMenu={(e) => {
                const activeKind = interactionRef.current?.kind;
                if (activeKind === "draw" || activeKind === "erase" || activeKind === "pinch") {
                  e.preventDefault();
                  return;
                }
                if (interactionRef.current) {
                  finishPointerInteraction({ cancelConnect: true });
                }
                const rect = containerRef.current?.getBoundingClientRect();
                if (!rect) return;
                contextWorldPosRef.current = screenToWorld(
                  { x: e.clientX - rect.left, y: e.clientY - rect.top },
                  viewportRef.current
                );
                const targetEl = e.target as HTMLElement | null;
                if (!targetEl?.closest("[data-canvas-node-id]")) {
                  setSelectedNodeIds(new Set());
                  setSelectedEdgeId(null);
                  setSelectedStrokeId(null);
                }
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === "pen") {
                  isPenHoveringRef.current = true;
                  lastPenActivityAtRef.current = performance.now();
                }
              }}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                }
              }}
              onPointerDown={handleBackgroundPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              onPointerLeave={(e) => {
                if (e.pointerType === "pen") {
                  isPenHoveringRef.current = false;
                  lastPenActivityAtRef.current = performance.now();
                }
                if (hoverCursor !== null) {
                  setHoverCursor(null);
                }
              }}
              onDoubleClick={(e) => {
                if (readOnly || activeTool !== "select") return;
                const target = e.target as HTMLElement | null;
                if (target?.closest("[data-canvas-node-id]")) return;
                const rect = containerRef.current?.getBoundingClientRect();
                if (!rect) return;
                const worldPt = screenToWorld(
                  { x: e.clientX - rect.left, y: e.clientY - rect.top },
                  viewportRef.current
                );
                handleAddTextCard(worldPt, "card");
              }}
              onWheel={handleWheel}
              onDragOver={(e) => {
                if (!readOnly) {
                  e.preventDefault();
                  if (hasStickerDragPayload(e.dataTransfer)) {
                    e.dataTransfer.dropEffect = "copy";
                  }
                }
              }}
              onDrop={handleDropOnCanvas}
              style={{
                ...eraserCursorStyle,
                touchAction: editingNodeId || editingEdgeId ? "auto" : "none",
              }}
              className={`relative flex-1 min-w-0 h-full w-full overflow-hidden outline-none ${
                editingNodeId || editingEdgeId ? "" : "touch-none select-none"
              } ${cursorClass}`}
            >
              {/* 1. HTML5 Background Grid */}
              <CanvasBackgroundLayer
                layer="grid"
                viewport={viewport}
                liveViewportRef={viewportRef}
                drawTriggerRef={backgroundDrawRef}
                gridStyle={gridStyle}
                strokes={[]}
                activeStroke={null}
                marqueeRect={null}
                alignmentGuides={[]}
                isVisible={isVisible}
                isDark={isDark}
              />

              {/* 2. SVG Edges Layer */}
              <CanvasEdgeLayer
                nodes={renderNodes}
                edges={doc.edges}
                viewport={viewport}
                groupRef={edgeGroupRef}
                selectedEdgeId={selectedEdgeId}
                editingEdgeId={editingEdgeId}
                draftEdge={draftEdge}
                isDark={isDark}
                interactive={activeTool === "select" && !spacePressed && !isViewportInteracting && !isPanning}
                onSelectEdge={handleSelectEdge}
                onDoubleClickEdge={handleDoubleClickEdge}
                onCommitEdgeLabel={handleCommitEdgeLabel}
                onCancelEdgeLabel={handleCancelEdgeLabel}
              />

              {/* 3. World-Transformed Cards Layer */}
              <div
                ref={worldLayerRef}
                className="pointer-events-none absolute left-0 top-0 origin-top-left"
                style={{
                  transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
                  willChange: isViewportInteracting ? "transform" : undefined,
                }}
              >
                <div
                  className={
                    isViewportInteracting ||
                    isPanning ||
                    spacePressed ||
                    activeTool === "hand" ||
                    activeTool === "pen" ||
                    activeTool === "highlighter" ||
                    activeTool === "eraser" ||
                    activeTool === "shape" ||
                    activeTool === "sticky" ||
                    activeTool === "group"
                      ? "pointer-events-none"
                      : "pointer-events-auto"
                  }
                >
                  {visibleNodes.map((node) => (
                    <CanvasNodeCard
                      key={node.id}
                      node={node}
                      notes={notes}
                      isSelected={selectedNodeIds.has(node.id)}
                      disableEmbeddedPointerEvents={isPointerInteracting}
                      showResizeHandles={selectedNodeIds.size === 1 && selectedNodeIds.has(node.id)}
                      isEditing={editingNodeId === node.id}
                      readOnly={readOnly}
                      isDark={isDark}
                      zoom={cardLodZoom}
                      assetBlobUrlMap={assetBlobUrlMap}
                      resolveAssetDataUrl={resolveAssetDataUrl}
                      onPointerDownNode={handlePointerDownNode}
                      onStartResize={handleStartResize}
                      onStartRotate={handleStartRotateNode}
                      onResetRotation={handleResetNodeRotation}
                      onStartConnect={handleStartConnect}
                      onFinishConnect={handleFinishConnect}
                      isConnectTargetActive={Boolean(draftEdge && draftEdge.snapNodeId === node.id)}
                      onZoomToNode={handleZoomToNode}
                      onStartEdit={handleStartEdit}
                      onCancelEdit={handleCancelEdit}
                      onCommitEdit={handleCommitEdit}
                      onOpenNoteById={handleOpenNoteById}
                      onOpenWikilink={handleOpenWikilink}
                      onOpenWebUrl={handleOpenWebUrl}
                      onOpenMediaLightbox={handleOpenMediaLightbox}
                    />
                  ))}
                </div>
              </div>

              {/* 4. Top Annotation Overlay: Freehand Strokes, Vector Shapes, Selection Handles, Guides & Marquee */}
              <CanvasBackgroundLayer
                layer="overlay"
                viewport={viewport}
                liveViewportRef={viewportRef}
                drawTriggerRef={overlayDrawRef}
                gridStyle="none"
                strokes={renderStrokes}
                activeStroke={activeStroke}
                liveActiveStrokeRef={activeStrokeRef}
                selectedStrokeId={selectedStrokeId}
                draftTextRect={draftTextRect}
                draftShape={draftShape}
                marqueeRect={marqueeRect}
                alignmentGuides={alignmentGuides}
                isVisible={isVisible}
                isDark={isDark}
              />

              {/* Empty Hint Overlay (calm borderless GraphView aesthetic) */}
              {doc.nodes.length === 0 && (doc.luno?.strokes?.length ?? 0) === 0 && !readOnly && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                  {(() => {
                    const CanvasEmptyIcon = getToolbarIcon("canvas", pack);
                    return (
                      <EmptyState
                        icon={<CanvasEmptyIcon />}
                        title={t("canvas.emptyTitle")}
                        description={t("canvas.emptyHint")}
                        className="max-w-sm"
                      />
                    );
                  })()}
                </div>
              )}
            </div>
          </ContextMenuTrigger>

          <ContextMenuContent className="w-56 rounded-xl p-1.5 shadow-md">
            {(selectedNodeIds.size > 0 || !readOnly) && (
              <>
                {selectedNodeIds.size > 0 && (
                  <>
                    <ContextMenuItem
                      onClick={() => void handleCopySelection()}
                      className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                    >
                      <Copy className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span>{t("canvas.copy")}</span>
                      <ContextMenuShortcut>Ctrl+C</ContextMenuShortcut>
                    </ContextMenuItem>
                    {!readOnly && (
                      <>
                        <ContextMenuItem
                          onClick={() => void handleCutSelection()}
                          className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                        >
                          <Scissors className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span>{t("canvas.cut")}</span>
                          <ContextMenuShortcut>Ctrl+X</ContextMenuShortcut>
                        </ContextMenuItem>
                        <ContextMenuItem
                          onClick={handleDuplicateSelection}
                          className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                        >
                          <CopyPlus className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span>{t("canvas.duplicate")}</span>
                          <ContextMenuShortcut>
                            {formatShortcutCompact(getEffectiveShortcut("canvasDuplicate", settings.customShortcuts))}
                          </ContextMenuShortcut>
                        </ContextMenuItem>
                      </>
                    )}
                  </>
                )}
                {!readOnly && (
                  <ContextMenuItem
                    onClick={() => void handlePasteFromClipboard({ anchorWorldPos: contextWorldPosRef.current })}
                    className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                  >
                    <ClipboardPaste className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span>{t("canvas.paste")}</span>
                    <ContextMenuShortcut>Ctrl+V</ContextMenuShortcut>
                  </ContextMenuItem>
                )}
                {selectedNodeIds.size > 0 && !readOnly && (
                  <ContextMenuItem
                    onClick={handleDeleteSelection}
                    className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                  >
                    <Trash2 className="h-4 w-4 shrink-0 text-destructive" />
                    <span>{t("canvas.deleteSelection")}</span>
                    <ContextMenuShortcut>Del</ContextMenuShortcut>
                  </ContextMenuItem>
                )}
                <ContextMenuSeparator />
              </>
            )}
            {!readOnly && (
              <>
                <ContextMenuItem
                  onClick={() => handleAddTextCard(contextWorldPosRef.current, "card")}
                  className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                >
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{t("canvas.toolTextCard")}</span>
                  <ContextMenuShortcut>T</ContextMenuShortcut>
                </ContextMenuItem>
                <ContextMenuItem
                  onClick={() => handleAddTextCard(contextWorldPosRef.current, "sticky")}
                  className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                >
                  <StickyNote className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{t("canvas.toolSticky")}</span>
                  <ContextMenuShortcut>S</ContextMenuShortcut>
                </ContextMenuItem>
                <ContextMenuSub>
                  <ContextMenuSubTrigger className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]">
                    <Shapes className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span>{t("canvas.toolInsertShape")}</span>
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="w-56 max-h-80 overflow-y-auto rounded-xl p-1.5 shadow-md">
                    {(["flowchart", "basic"] as const).map((category, categoryIndex) => (
                      <React.Fragment key={category}>
                        {categoryIndex > 0 && <ContextMenuSeparator />}
                        <ContextMenuLabel className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {t(
                            category === "flowchart"
                              ? "canvas.shapeCategoryFlowchart"
                              : "canvas.shapeCategoryBasic"
                          )}
                        </ContextMenuLabel>
                        {CANVAS_SHAPE_CATALOG.filter((item) => item.category === category).map((item) => (
                          <ContextMenuItem
                            key={item.id}
                            onClick={() => handleAddTextCard(contextWorldPosRef.current, item.id)}
                            className="group gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                          >
                            <CanvasShapeGlyph
                              shape={item.id}
                              className="h-4 w-4 shrink-0 opacity-85 transition-opacity group-hover:opacity-100 group-data-[highlighted]:opacity-100"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium leading-tight">
                                {t(`canvas.shape_${item.id}`)}
                              </div>
                              <div className="truncate text-[10px] text-muted-foreground group-hover:text-primary/80 group-data-[highlighted]:text-primary/80">
                                {t(`canvas.shapeHint_${item.id}`)}
                              </div>
                            </div>
                          </ContextMenuItem>
                        ))}
                      </React.Fragment>
                    ))}
                  </ContextMenuSubContent>
                </ContextMenuSub>
                <ContextMenuItem
                  onClick={() => handleAddGroup(contextWorldPosRef.current)}
                  className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                >
                  <SquareDashed className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{t("canvas.toolGroup")}</span>
                  <ContextMenuShortcut>G</ContextMenuShortcut>
                </ContextMenuItem>
                <ContextMenuItem
                  onClick={() => {
                    pendingAddWorldPosRef.current = contextWorldPosRef.current;
                    setFilePickerOpen(true);
                  }}
                  className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                >
                  <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{t("canvas.toolAddFile")}</span>
                </ContextMenuItem>
                <ContextMenuItem
                  onClick={() => openAddLinkDialog(contextWorldPosRef.current)}
                  className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                >
                  <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{t("canvas.toolAddLink")}</span>
                </ContextMenuItem>
                <ContextMenuItem
                  onClick={() => {
                    openStickerPanelAt(contextWorldPosRef.current);
                  }}
                  className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
                >
                  <Sticker className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{t("sticker.insertSticker")}</span>
                </ContextMenuItem>
                <ContextMenuSeparator />
              </>
            )}
            <ContextMenuItem
              onClick={handleFitToScreen}
              className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
            >
              <Maximize2 className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{t("canvas.fitToScreen")}</span>
              <ContextMenuShortcut>
                {formatShortcutCompact(getEffectiveShortcut("canvasFitToScreen", settings.customShortcuts))}
              </ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => void handleExportPng()}
              className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
            >
              <ImageIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{t("canvas.exportPng")}</span>
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => void handleExportSvg()}
              className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
            >
              <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{t("canvas.exportSvg")}</span>
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>

        {/* Optional Corner Minimap Preview Window */}
        <CanvasMinimap
          nodes={renderNodes}
          viewport={viewport}
          containerSize={containerSize}
          isDark={isDark}
          open={showMinimap}
          onPanToWorld={handleMinimapPanToWorld}
        />
      </div>
      </div>

      {/* Standalone Docked Right Slide-In Sticker Panel fallback (when not hosted by Editor right-panel dock) */}
      {!isStickerPanelExternallyManaged && (
        <AnimatePresence onExitComplete={syncCanvasLayout}>
          {stickerPanelOpen && !readOnly && (
            <StickerSidePanel
              key="canvas-sticker-panel"
              isOpen={stickerPanelOpen}
              dragPreviewSize={Math.round(Math.max(24, Math.min(360, 120 * viewport.zoom)))}
              dragPreviewFit="contain"
              onClose={() => {
                setStickerPanelOpen(false);
                pendingAddWorldPosRef.current = null;
              }}
              onSelect={(payload) => {
                void handleInsertSticker(payload, pendingAddWorldPosRef.current);
              }}
            />
          )}
        </AnimatePresence>
      )}

      {/* Hidden Image Upload Input (Matches Editor) */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        style={{ display: "none" }}
        onChange={(e) => void handleImageUpload(e)}
      />

      {/* Insert Image by URL Dialog (Matches Editor) */}
      <Dialog open={imageDialogOpen} onOpenChange={setImageDialogOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:w-full sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("editor.insertImageByUrl")}</DialogTitle>
            <DialogDescription>{t("editor.imageDescription")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label htmlFor="canvas-image-url" className="block text-xs font-medium text-muted-foreground">
                {t("editor.imageUrl")}
              </label>
              <div className="flex gap-2">
                <input
                  id="canvas-image-url"
                  type="url"
                  value={imageUrlInput}
                  onChange={(event) => setImageUrlInput(event.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyImageUrl();
                    }
                  }}
                  placeholder={t("editor.imageUrlPlaceholder")}
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
                  autoFocus
                />
                <Button type="button" onClick={handleApplyImageUrl} disabled={!imageUrlInput.trim()}>
                  {t("editor.insertImage")}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Workspace Image Picker Dialog (Matches Editor) */}
      <WorkspaceImagePickerDialog
        isOpen={workspaceImageDialogOpen}
        onClose={() => setWorkspaceImageDialogOpen(false)}
        notes={notes}
        currentNote={note}
        rootDirHandle={rootDirHandle}
        assetBlobUrlMap={assetBlobUrlMapRef}
        onSelectImage={handleInsertWorkspaceImage}
      />

      {/* Workspace File Picker Dialog */}
      <CanvasFilePickerDialog
        open={filePickerOpen}
        onOpenChange={setFilePickerOpen}
        notes={notes}
        currentNoteId={note.id}
        onSelectFile={(picked) => handleAddFileNode(picked)}
      />

      {/* Add / Edit Web Link Dialog */}
      <Dialog
        open={linkDialogOpen}
        onOpenChange={(open) => {
          setLinkDialogOpen(open);
          if (!open) {
            setEditingLinkNodeId(null);
            pendingAddWorldPosRef.current = null;
          }
        }}
      >
        <DialogContent className="w-[calc(100vw-2rem)] sm:w-full sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingLinkNodeId ? t("canvas.editLinkTitle") : t("canvas.addLinkTitle")}
            </DialogTitle>
            <DialogDescription>{t("canvas.addLinkDescription")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <label htmlFor="canvas-link-url" className="text-xs font-medium text-foreground">
                URL
              </label>
              <Input
                id="canvas-link-url"
                value={linkUrlInput}
                onChange={(e) => setLinkUrlInput(e.target.value)}
                placeholder="https://example.com"
                className="rounded-xl focus-visible:ring-0 focus:border-primary focus-visible:border-primary"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveLinkNode();
                  }
                }}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="canvas-link-title" className="text-xs font-medium text-foreground">
                {t("canvas.linkTitleOptional")}
              </label>
              <Input
                id="canvas-link-title"
                value={linkTitleInput}
                onChange={(e) => setLinkTitleInput(e.target.value)}
                placeholder={t("canvas.linkTitlePlaceholder")}
                className="rounded-xl focus-visible:ring-0 focus:border-primary focus-visible:border-primary"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveLinkNode();
                  }
                }}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLinkDialogOpen(false);
                setEditingLinkNodeId(null);
                pendingAddWorldPosRef.current = null;
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button type="button" onClick={handleSaveLinkNode}>
              {editingLinkNodeId ? t("common.save") : t("canvas.addCard")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Full-Screen Media Lightbox */}
      <MediaLightbox
        open={Boolean(lightboxState)}
        onClose={() => setLightboxState(null)}
        ariaLabel={lightboxState?.alt || t("canvas.previewImage")}
      >
        {lightboxState && lightboxState.type === "video" && lightboxState.src && (
          <VideoPlayer
            src={lightboxState.src}
            title={lightboxState.fileName || lightboxState.alt}
            fileSize={lightboxState.fileSize}
            formatLabel={lightboxState.formatLabel}
            autoPlay
            className="max-w-full max-h-[88vh]"
          />
        )}
        {lightboxState && lightboxState.type === "pdf" && (
          <div className="h-[86vh] w-[min(92vw,880px)] overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <CanvasPdfPreview
              data={lightboxState.pdfData || null}
              fileName={lightboxState.fileName || lightboxState.alt}
              fileSize={lightboxState.fileSize}
              formatLabel={lightboxState.formatLabel || t("pdfEditor.pdfDocument")}
              note={lightboxState.note}
              compact={false}
            />
          </div>
        )}
        {lightboxState && lightboxState.type === "image" && lightboxState.src && (
          <img
            src={lightboxState.src}
            alt={lightboxState.alt}
            className="max-h-[88vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
        )}
      </MediaLightbox>
    </div>
  );
  }
);

export default CanvasEditorView;
