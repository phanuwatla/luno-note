import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  SquareDashed,
  Shapes,
  Link2,
  X,
  AlertTriangle,
} from "lucide-react";
import type { Note } from "@/hooks/useNotes";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon } from "@/lib/iconPacks";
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
  CanvasViewport,
} from "@/lib/canvas/canvasTypes";
import {
  CANVAS_MINIMAP_OPEN_STORAGE_KEY,
  CANVAS_MINIMAP_SYNC_EVENT,
  MIN_NODE_HEIGHT,
  MIN_NODE_WIDTH,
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
  computeFitViewport,
  computeSnapPosition,
  findNodesInsideGroup,
  getClosestNodeSide,
  hitTestStroke,
  isRectInViewport,
  rectsIntersect,
  screenToWorld,
  zoomViewportAtPoint,
} from "@/lib/canvas/canvasGeometry";
import {
  canRedoCanvas,
  canUndoCanvas,
  createCanvasHistory,
  pushCanvasHistory,
  redoCanvasHistory,
  undoCanvasHistory,
  type CanvasHistoryState,
} from "@/lib/canvas/canvasHistory";
import { exportCanvasAsPngBlob, generateCanvasSvg } from "@/lib/canvas/canvasExporter";
import {
  CANVAS_SHAPE_CATALOG,
  getShapeDefaultDimensions,
  getShapeDefinition,
} from "@/lib/canvas/canvasShapes";
import { CanvasBackgroundLayer } from "./CanvasBackgroundLayer";
import { CanvasEdgeLayer, type DraftEdgePreview } from "./CanvasEdgeLayer";
import {
  CanvasNodeCard,
  type CanvasMediaLightboxPayload,
  type ResizeHandle,
} from "./CanvasNodeCard";
import { CanvasShapeGlyph } from "./CanvasShapeGlyph";
import { CanvasPdfPreview } from "./CanvasPdfPreview";
import { CanvasToolbar, type CanvasTool } from "./CanvasToolbar";
import { CanvasMinimap } from "./CanvasMinimap";
import { CanvasFilePickerDialog } from "./CanvasFilePickerDialog";
import VideoPlayer from "@/components/editor/VideoPlayer";
import { resolveFilePreviewMeta } from "@/lib/canvas/canvasMediaResolver";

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
  onRelockNote?: (noteId: string) => void;
  onSelectNote?: (noteId: string, split?: boolean) => void;
  onOpenWebTab?: (url: string, title?: string) => void;
  assetBlobUrlMap?: Map<string, string>;
  resolveAssetDataUrl?: (assetPath: string) => Promise<string | null>;
  onViewerStateChange?: (state: CanvasViewerLiveState) => void;
}

function getRelativePathForNote(item: Note): string {
  const name = item.fileName || item.title || "";
  return item.folderPath ? `${item.folderPath}/${name}` : name;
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
      onRelockNote,
      onSelectNote,
      onOpenWebTab,
      assetBlobUrlMap,
      resolveAssetDataUrl,
      onViewerStateChange,
    },
    ref
  ) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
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
  const [history, setHistory] = useState<CanvasHistoryState>(() =>
    createCanvasHistory(initialParsed.doc)
  );
  const [parseError, setParseError] = useState<boolean>(initialParsed.parseError);
  const doc = history.present;
  const prevSyncedNoteIdRef = useRef<string>(note.id);

  const lastEmittedContentRef = useRef<string>(note.content || "");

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

  const viewportSyncTimerRef = useRef<number | null>(null);
  const panRafRef = useRef<number | null>(null);
  const pendingPanViewportRef = useRef<CanvasViewport | null>(null);
  const wheelRafRef = useRef<number | null>(null);
  const dragRafRef = useRef<number | null>(null);

  const [isViewportInteracting, setIsViewportInteracting] = useState(false);
  const [isPointerInteracting, setIsPointerInteracting] = useState(false);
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

  const needsFitOnOpenRef = useRef<boolean>(true);
  const hasUserAdjustedViewportRef = useRef<boolean>(false);
  const hasMeasuredContainerRef = useRef<boolean>(false);
  const lastFittedSizeRef = useRef<{ width: number; height: number } | null>(null);
  const prevIsVisibleRef = useRef<boolean>(isVisible);
  const prevSidebarOpenRef = useRef<boolean | undefined>(isSidebarOpen);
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
    const noteSwitched = prevSyncedNoteIdRef.current !== note.id;
    prevSyncedNoteIdRef.current = note.id;
    if (!noteSwitched && incoming === lastEmittedContentRef.current) return;
    const parsed = parseCanvasDocument(incoming);
    setParseError(parsed.parseError);
    setHistory(createCanvasHistory(parsed.doc));
    transientNodesRef.current = null;
    setTransientNodes(null);
    lastEmittedContentRef.current = incoming;
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(null);
    setEditingNodeId(null);
    needsFitOnOpenRef.current = true;
    hasUserAdjustedViewportRef.current = false;
    lastFittedSizeRef.current = null;
    if (!hasMeasuredContainerRef.current) {
      commitViewport(fitViewportForSize(parsed.doc, containerSize.width, containerSize.height));
    }
  }, [note.id, note.content, containerSize.width, containerSize.height, fitViewportForSize, commitViewport]);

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

  // Always auto-fit Canvas to screen whenever the sidebar opens or closes (including animated width transition)
  useLayoutEffect(() => {
    if (prevSidebarOpenRef.current === isSidebarOpen) return;
    const wasDefined = prevSidebarOpenRef.current !== undefined;
    prevSidebarOpenRef.current = isSidebarOpen;
    if (!wasDefined || isSidebarOpen === undefined) return;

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
    };

    syncFitToLiveContainer();

    sidebarSettleTimerRef.current = window.setTimeout(() => {
      sidebarSettleTimerRef.current = null;
      sidebarRefitDeadlineRef.current = 0;
      if (!containerRef.current || hasUserAdjustedViewportRef.current) return;
      syncFitToLiveContainer();
    }, 280);
  }, [isSidebarOpen, isVisible, fitViewportForSize, commitViewport]);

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
  const [penColor, setPenColor] = useState<CanvasColor>("4");
  const [penWidth, setPenWidth] = useState<number>(3);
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

  const [marqueeRect, setMarqueeRect] = useState<CanvasRect | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState<CanvasAlignmentGuide[]>([]);
  const pendingGuidesRef = useRef<CanvasAlignmentGuide[]>([]);
  const [draftEdge, setDraftEdge] = useState<DraftEdgePreview | null>(null);
  const [activeStroke, setActiveStroke] = useState<CanvasStroke | null>(null);

  // Dialogs & Lightbox state
  const [filePickerOpen, setFilePickerOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [linkTitleInput, setLinkTitleInput] = useState("");
  const [editingLinkNodeId, setEditingLinkNodeId] = useState<string | null>(null);
  const [edgeLabelDialogOpen, setEdgeLabelDialogOpen] = useState(false);
  const [edgeLabelInput, setEdgeLabelInput] = useState("");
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
        lastEmittedContentRef.current = serialized;
        queueMicrotask(() => {
          onContentChange(note.id, serialized);
        });
        return pushCanvasHistory(prevHistory, nextDoc, coalesceKey);
      });
    },
    [note.id, onContentChange]
  );

  const handleUndo = useCallback(() => {
    if (readOnly) return;
    setHistory((prev) => {
      if (!canUndoCanvas(prev)) return prev;
      const next = undoCanvasHistory(prev);
      const serialized = serializeCanvasDocument(next.present);
      lastEmittedContentRef.current = serialized;
      queueMicrotask(() => onContentChange(note.id, serialized));
      return next;
    });
  }, [readOnly, note.id, onContentChange]);

  const handleRedo = useCallback(() => {
    if (readOnly) return;
    setHistory((prev) => {
      if (!canRedoCanvas(prev)) return prev;
      const next = redoCanvasHistory(prev);
      const serialized = serializeCanvasDocument(next.present);
      lastEmittedContentRef.current = serialized;
      queueMicrotask(() => onContentChange(note.id, serialized));
      return next;
    });
  }, [readOnly, note.id, onContentChange]);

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

  const addNodeAt = useCallback(
    (newNode: CanvasNode) => {
      commitDoc((prev) => ({
        ...prev,
        nodes: [...prev.nodes, newNode],
      }));
      setSelectedNodeIds(new Set([newNode.id]));
      setSelectedEdgeId(null);
    },
    [commitDoc]
  );

  const handleAddTextCard = useCallback(
    (worldPos?: CanvasPoint, shape: CanvasNodeShape = "card") => {
      const center = worldPos || getViewportCenterWorld();
      const { width, height } = getShapeDefaultDimensions(shape);
      const id = `node-${crypto.randomUUID().slice(0, 8)}`;
      addNodeAt({
        id,
        type: "text",
        x: Math.round(center.x - width / 2),
        y: Math.round(center.y - height / 2),
        width,
        height,
        text: "",
        ...(shape !== "card" ? { shape } : {}),
        ...(shape === "sticky" ? { color: "3" } : {}),
      });
      setEditingNodeId(id);
      setActiveTool("select");
    },
    [addNodeAt, getViewportCenterWorld]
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
  }, [readOnly, selectedEdgeId, selectedNodeIds, commitDoc]);

  const handleDuplicateSelection = useCallback(() => {
    if (readOnly || selectedNodeIds.size === 0) return;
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
  }, [readOnly, selectedNodeIds, doc, commitDoc]);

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

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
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
      if (isMod && (key === "d" || code === "KeyD" || key === "ก")) {
        e.preventDefault();
        handleDuplicateSelection();
        return;
      }
      if (isMod && (key === "0" || code === "Digit0" || code === "Numpad0")) {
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

      if (isMod || e.altKey) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedNodeIds.size > 0 || selectedEdgeId) {
          e.preventDefault();
          handleDeleteSelection();
        }
        return;
      }

      if (e.key === "Escape") {
        setSelectedNodeIds(new Set());
        setSelectedEdgeId(null);
        setActiveTool("select");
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

      if (key === "v") setActiveTool("select");
      else if (key === "h") setActiveTool("hand");
      else if (!readOnly && key === "t") setActiveTool("text");
      else if (!readOnly && key === "s") setActiveTool("sticky");
      else if (!readOnly && key === "g") setActiveTool("group");
      else if (!readOnly && key === "p") setActiveTool("pen");
      else if (!readOnly && key === "m") setActiveTool("highlighter");
      else if (!readOnly && key === "e") setActiveTool("eraser");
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
  ]);

  // Pointer interaction refs
  const interactionRef = useRef<
    | null
    | {
        kind: "pan";
        startScreen: CanvasPoint;
        startViewport: CanvasViewport;
        pointerId: number;
        startedWithButtons: number;
      }
    | {
        kind: "marquee";
        startScreen: CanvasPoint;
        startWorld: CanvasPoint;
        pointerId: number;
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
        startedWithButtons: number;
      }
    | {
        kind: "connect";
        fromNodeId: string;
        fromSide: CanvasNodeSide;
        pointerId: number;
        startedWithButtons: number;
      }
    | { kind: "draw"; stroke: CanvasStroke; pointerId: number; startedWithButtons: number }
    | { kind: "erase"; pointerId: number; startedWithButtons: number }
  >(null);

  const eraseAtWorldPoint = useCallback(
    (worldPt: CanvasPoint) => {
      const currentStrokes = doc.luno?.strokes || [];
      if (currentStrokes.length === 0) return;
      const tolerance = 12 / Math.max(0.3, viewportRef.current.zoom);
      const remaining = currentStrokes.filter((s) => !hitTestStroke(s, worldPt, tolerance));
      if (remaining.length !== currentStrokes.length) {
        commitDoc(
          (prev) => ({
            ...prev,
            luno: {
              ...(prev.luno || { version: 1 }),
              strokes: remaining,
            },
          }),
          "erase-strokes"
        );
      }
    },
    [doc.luno?.strokes, commitDoc]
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
    (options?: { pointerId?: number; cancelConnect?: boolean }) => {
      const current = interactionRef.current;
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
        return;
      }

      if (current.kind === "pan") {
        if (panRafRef.current !== null) {
          window.cancelAnimationFrame(panRafRef.current);
          panRafRef.current = null;
        }
        const finalVp = pendingPanViewportRef.current ?? viewportRef.current;
        pendingPanViewportRef.current = null;
        commitViewport(finalVp);
        interactionRef.current = null;
        setIsPointerInteracting(false);
        setMarqueeRect(null);
        setAlignmentGuides([]);
        setDraftEdge(null);
        return;
      }

      if (current.kind === "dragNodes" || current.kind === "resizeNode") {
        if (dragRafRef.current !== null) {
          window.cancelAnimationFrame(dragRafRef.current);
          dragRafRef.current = null;
        }
        pendingGuidesRef.current = [];
        const finalNodes = transientNodesRef.current;
        transientNodesRef.current = null;
        setTransientNodes(null);
        if (finalNodes) {
          commitDoc((prev) => ({
            ...prev,
            nodes: finalNodes,
          }));
        }
      }

      if (current.kind === "connect" && !options?.cancelConnect && draftEdge?.snapNodeId && draftEdge.snapSide) {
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

      if (current.kind === "draw") {
        const finished = current.stroke;
        setActiveStroke(null);
        commitDoc((prev) => ({
          ...prev,
          luno: {
            ...(prev.luno || { version: 1 }),
            strokes: [...(prev.luno?.strokes || []), finished],
          },
        }));
      }

      interactionRef.current = null;
      setIsPointerInteracting(false);
      setMarqueeRect(null);
      setAlignmentGuides([]);
      setDraftEdge(null);
    },
    [commitDoc, commitViewport, draftEdge]
  );

  const finishInteractionRef = useRef(finishPointerInteraction);
  finishInteractionRef.current = finishPointerInteraction;

  const hasReleasedMouseButtons = (
    pointerType: string,
    currentButtons: number,
    startedWithButtons: number
  ) =>
    startedWithButtons !== 0 &&
    (pointerType === "mouse" || pointerType === "") &&
    (currentButtons & startedWithButtons) === 0;

  useEffect(() => {
    if (!isPointerInteracting) return;

    const handleGlobalPointerUp = (ev: PointerEvent) => {
      finishInteractionRef.current({ pointerId: ev.pointerId });
    };
    const handleGlobalMouseUp = (ev: MouseEvent) => {
      if (interactionRef.current && (ev.button === 0 || ev.button === 1)) {
        finishInteractionRef.current();
      }
    };
    const handleGlobalPointerMove = (ev: PointerEvent) => {
      const current = interactionRef.current;
      if (!current) return;
      if (hasReleasedMouseButtons(ev.pointerType, ev.buttons, current.startedWithButtons)) {
        finishInteractionRef.current({ pointerId: ev.pointerId, cancelConnect: true });
      }
    };
    const handleGlobalCancel = () => {
      finishInteractionRef.current({ cancelConnect: true });
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        finishInteractionRef.current({ cancelConnect: true });
      }
    };

    window.addEventListener("pointerup", handleGlobalPointerUp);
    window.addEventListener("pointercancel", handleGlobalCancel);
    window.addEventListener("mouseup", handleGlobalMouseUp);
    window.addEventListener("pointermove", handleGlobalPointerMove);
    window.addEventListener("blur", handleGlobalCancel);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pointerup", handleGlobalPointerUp);
      window.removeEventListener("pointercancel", handleGlobalCancel);
      window.removeEventListener("mouseup", handleGlobalMouseUp);
      window.removeEventListener("pointermove", handleGlobalPointerMove);
      window.removeEventListener("blur", handleGlobalCancel);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isPointerInteracting]);

  useEffect(() => {
    if ((!isVisible || readOnly) && interactionRef.current) {
      finishInteractionRef.current({ cancelConnect: true });
    }
  }, [isVisible, readOnly]);

  const handleBackgroundPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactionRef.current) {
      finishPointerInteraction({ cancelConnect: true });
    }
    containerRef.current?.focus({ preventScroll: true });
    if (editingNodeId) {
      setEditingNodeId(null);
    }

    const screenPt = getLocalScreenPoint(e);
    const worldPt = screenToWorld(screenPt, viewportRef.current);

    // Middle-click, Space+Drag, or Hand tool -> Pan camera
    if (e.button === 1 || spacePressed || activeTool === "hand") {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      pendingPanViewportRef.current = null;
      setIsViewportInteracting(true);
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "pan",
        startScreen: screenPt,
        startViewport: { ...viewportRef.current },
        pointerId: e.pointerId,
        startedWithButtons: e.buttons,
      };
      return;
    }

    if (e.button !== 0) return;

    if (!readOnly && (activeTool === "text" || activeTool === "sticky")) {
      handleAddTextCard(worldPt, activeTool === "sticky" ? "sticky" : "card");
      return;
    }

    if (!readOnly && activeTool === "group") {
      handleAddGroup(worldPt);
      return;
    }

    if (!readOnly && (activeTool === "pen" || activeTool === "highlighter")) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      const stroke: CanvasStroke = {
        id: `stroke-${crypto.randomUUID().slice(0, 8)}`,
        tool: activeTool,
        color: penColor,
        width: activeTool === "highlighter" ? Math.max(12, penWidth) : penWidth,
        opacity: activeTool === "highlighter" ? 0.36 : 1,
        points: [{ x: worldPt.x, y: worldPt.y, p: e.pressure || 0.5 }],
      };
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "draw",
        stroke,
        pointerId: e.pointerId,
        startedWithButtons: e.buttons,
      };
      setActiveStroke(stroke);
      return;
    }

    if (!readOnly && activeTool === "eraser") {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setIsPointerInteracting(true);
      interactionRef.current = {
        kind: "erase",
        pointerId: e.pointerId,
        startedWithButtons: e.buttons,
      };
      eraseAtWorldPoint(worldPt);
      return;
    }

    // Marquee selection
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
      captured: false,
      startedWithButtons: e.buttons,
    };
  };

  const handlePointerDownNode = useCallback(
    (e: React.PointerEvent, node: CanvasNode) => {
      if (interactionRef.current) {
        finishInteractionRef.current({ cancelConnect: true });
      }
      containerRef.current?.focus({ preventScroll: true });
      if (e.button === 1 || spacePressed || activeTool === "hand") {
        return; // Let background pan handle it
      }
      if (activeTool === "pen" || activeTool === "highlighter" || activeTool === "eraser") {
        return;
      }
      e.stopPropagation();

      if (editingNodeId && editingNodeId !== node.id) {
        setEditingNodeId(null);
      }

      setSelectedEdgeId(null);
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
        moved: false,
        startedWithButtons: e.buttons,
      };
    },
    [spacePressed, activeTool, editingNodeId, selectedNodeIds, readOnly, doc.nodes]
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
        startedWithButtons: e.buttons,
      };
    },
    [readOnly]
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
    const current = interactionRef.current;
    if (!current) return;

    if (hasReleasedMouseButtons(e.pointerType, e.buttons, current.startedWithButtons)) {
      finishPointerInteraction({ pointerId: e.pointerId, cancelConnect: true });
      return;
    }

    const screenPt = getLocalScreenPoint(e);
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
      let nextX = r.x;
      let nextY = r.y;
      let nextW = r.width;
      let nextH = r.height;

      if (current.handle.includes("e")) nextW = Math.max(MIN_NODE_WIDTH, r.width + dx);
      if (current.handle.includes("s")) nextH = Math.max(MIN_NODE_HEIGHT, r.height + dy);
      if (current.handle.includes("w")) {
        const w = Math.max(MIN_NODE_WIDTH, r.width - dx);
        nextX = r.x + (r.width - w);
        nextW = w;
      }
      if (current.handle.includes("n")) {
        const h = Math.max(MIN_NODE_HEIGHT, r.height - dy);
        nextY = r.y + (r.height - h);
        nextH = h;
      }

      if (snapToGrid) {
        nextX = Math.round(nextX / 12) * 12;
        nextY = Math.round(nextY / 12) * 12;
        nextW = Math.max(MIN_NODE_WIDTH, Math.round(nextW / 12) * 12);
        nextH = Math.max(MIN_NODE_HEIGHT, Math.round(nextH / 12) * 12);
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

    if (current.kind === "draw") {
      const pts = current.stroke.points;
      const last = pts[pts.length - 1];
      const distSq = (worldPt.x - last.x) ** 2 + (worldPt.y - last.y) ** 2;
      if (distSq >= 2.25) {
        const nextStroke: CanvasStroke = {
          ...current.stroke,
          points: [
            ...pts,
            {
              x: Math.round(worldPt.x * 100) / 100,
              y: Math.round(worldPt.y * 100) / 100,
              p: e.pressure || 0.5,
            },
          ],
        };
        current.stroke = nextStroke;
        setActiveStroke(nextStroke);
      }
      return;
    }

    if (current.kind === "erase") {
      eraseAtWorldPoint(worldPt);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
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

    let nextVp: CanvasViewport;
    if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
      nextVp = {
        ...viewportRef.current,
        x: viewportRef.current.x - e.deltaY,
        y: viewportRef.current.y - e.deltaX,
      };
    } else if (Math.abs(e.deltaX) > 0 && Math.abs(e.deltaY) === 0 && !e.ctrlKey && !e.metaKey) {
      nextVp = {
        ...viewportRef.current,
        x: viewportRef.current.x - e.deltaX,
      };
    } else {
      const zoomFactor = Math.exp(-e.deltaY * 0.0015);
      nextVp = zoomViewportAtPoint(
        viewportRef.current,
        viewportRef.current.zoom * zoomFactor,
        screenPt
      );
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
  }, []);

  const handleDoubleClickEdge = useCallback(
    (edgeId: string) => {
      if (readOnly) return;
      const edge = renderEdgesRef.current.find((item) => item.id === edgeId);
      setEditingEdgeId(edgeId);
      setEdgeLabelInput(edge?.label || "");
      setEdgeLabelDialogOpen(true);
    },
    [readOnly]
  );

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
  const handleExportSvg = async () => {
    const svg = generateCanvasSvg(doc, { isDark, title: note.fileName || note.title });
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
    const blob = await exportCanvasAsPngBlob(doc, { isDark, title: note.fileName || note.title });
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
        className={`h-3.5 w-3.5 shrink-0 fill-emerald-600 text-white dark:fill-emerald-400 dark:text-background ${
          isAnim ? "animate-in zoom-in-75 fade-in duration-300 ease-out" : ""
        }`}
      />
    );

    let icon: React.ReactNode = solidCheckIcon;
    let text = t("saveStatus.saved");
    let textClass = "text-emerald-600 dark:text-emerald-400 font-medium";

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
              {!isIconOnly && <span className="hidden sm:inline">{text}</span>}
            </div>
          </TooltipTrigger>
          <TooltipContent>{text}</TooltipContent>
        </Tooltip>
        {!isIconOnly && (
          <>
            <span className="hidden md:inline text-muted-foreground/30 font-light">|</span>
            <span className="hidden md:inline text-muted-foreground/70">{getLastEditedLabel()}</span>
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
            <div className="flex items-center gap-2 rounded-xl bg-muted/60 px-2.5 py-1.5 border border-border/60 focus-within:border-primary transition-colors">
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
                onClick={() => onRelockNote(note.id)}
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

  const cursorClass = spacePressed || activeTool === "hand"
    ? "cursor-grab active:cursor-grabbing"
    : activeTool === "pen" || activeTool === "highlighter" || activeTool === "eraser"
    ? "cursor-crosshair"
    : "cursor-default";

  return (
    <div className="relative flex flex-1 min-h-0 min-w-0 w-full h-full flex-col overflow-hidden bg-background">
      {statusPortalTarget && createPortal(renderSaveStatus(), statusPortalTarget)}
      {portalTarget && createPortal(renderBreadcrumbActions(), portalTarget)}

      {/* Top Editor Toolbar (Matches Markdown & PDF Editor Capsule Bar) */}
      <CanvasToolbar
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        onInsertShape={(shape) => handleAddTextCard(undefined, shape)}
        onOpenFilePicker={() => {
          pendingAddWorldPosRef.current = null;
          setFilePickerOpen(true);
        }}
        onOpenLinkDialog={() => openAddLinkDialog(null)}
        canUndo={canUndoCanvas(history)}
        canRedo={canRedoCanvas(history)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        penColor={penColor}
        onPenColorChange={setPenColor}
        penWidth={penWidth}
        onPenWidthChange={setPenWidth}
        selectedNodes={selectedNodes}
        selectedEdge={selectedEdge}
        onSetSelectionColor={(color) =>
          commitDoc((prev) => ({
            ...prev,
            nodes: prev.nodes.map((n) => (selectedNodeIds.has(n.id) ? { ...n, color } : n)),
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
          if (!selectedEdge) return;
          setEditingEdgeId(selectedEdge.id);
          setEdgeLabelInput(selectedEdge.label || "");
          setEdgeLabelDialogOpen(true);
        }}
        onDeleteSelection={handleDeleteSelection}
        readOnly={readOnly}
      />

      {/* Main Interactive Canvas Surface */}
      <div className="relative flex flex-1 min-h-0 w-full overflow-hidden">
        {parseError && (
          <div
            data-floating-pill="true"
            style={{ fontFamily: "var(--app-font-family, inherit)" }}
            className="pointer-events-auto absolute left-4 top-3 z-20 flex items-center gap-2 rounded-xl border border-border/70 bg-card px-3.5 py-2 text-xs text-foreground shadow-sm"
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
                }
              }}
              onPointerDown={handleBackgroundPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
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
                if (!readOnly) e.preventDefault();
              }}
              onDrop={handleDropOnCanvas}
              className={`relative flex-1 h-full w-full overflow-hidden outline-none ${cursorClass}`}
            >
              {/* 1. HTML5 Background Grid + Freehand Strokes + Marquee + Guides */}
              <CanvasBackgroundLayer
                viewport={viewport}
                liveViewportRef={viewportRef}
                drawTriggerRef={backgroundDrawRef}
                gridStyle={gridStyle}
                strokes={doc.luno?.strokes || []}
                activeStroke={activeStroke}
                marqueeRect={marqueeRect}
                alignmentGuides={alignmentGuides}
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
                draftEdge={draftEdge}
                isDark={isDark}
                onSelectEdge={handleSelectEdge}
                onDoubleClickEdge={handleDoubleClickEdge}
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
                    isViewportInteracting || spacePressed || activeTool === "hand"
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

              {/* Empty Hint Overlay (calm borderless GraphView aesthetic) */}
              {doc.nodes.length === 0 && (doc.luno?.strokes?.length ?? 0) === 0 && !readOnly && (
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
                          <ContextMenuShortcut>Ctrl+D</ContextMenuShortcut>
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
                            className="group gap-2.5 cursor-pointer py-1.5 px-2.5 rounded-lg text-[13px]"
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
                <ContextMenuSeparator />
              </>
            )}
            <ContextMenuItem
              onClick={handleFitToScreen}
              className="gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px]"
            >
              <Maximize2 className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{t("canvas.fitToScreen")}</span>
              <ContextMenuShortcut>Ctrl+0</ContextMenuShortcut>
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

      {/* Edit Edge Label Dialog */}
      <Dialog open={edgeLabelDialogOpen} onOpenChange={setEdgeLabelDialogOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:w-full sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("canvas.editEdgeLabel")}</DialogTitle>
            <DialogDescription>{t("canvas.editEdgeLabelDesc")}</DialogDescription>
          </DialogHeader>
          <div className="py-1">
            <Input
              value={edgeLabelInput}
              onChange={(e) => setEdgeLabelInput(e.target.value)}
              placeholder={t("canvas.edgeLabelPlaceholder")}
              className="rounded-xl focus-visible:ring-0 focus:border-primary focus-visible:border-primary"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (editingEdgeId) {
                    commitDoc((prev) => ({
                      ...prev,
                      edges: prev.edges.map((ed) =>
                        ed.id === editingEdgeId
                          ? { ...ed, label: edgeLabelInput.trim() || undefined }
                          : ed
                      ),
                    }));
                  }
                  setEdgeLabelDialogOpen(false);
                }
              }}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setEdgeLabelDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (editingEdgeId) {
                  commitDoc((prev) => ({
                    ...prev,
                    edges: prev.edges.map((ed) =>
                      ed.id === editingEdgeId
                        ? { ...ed, label: edgeLabelInput.trim() || undefined }
                        : ed
                    ),
                  }));
                }
                setEdgeLabelDialogOpen(false);
              }}
            >
              {t("common.save")}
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
              formatLabel={lightboxState.formatLabel || "PDF Document"}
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
