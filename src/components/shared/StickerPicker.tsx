import React, {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Clock,
  FolderHeart,
  ImageOff,
  Loader2,
  Palette,
  PenTool,
  Plus,
  Search,
  SearchX,
  Smile,
  Sparkles,
  Sticker,
  Trash2,
  Upload,
  WifiOff,
  X,
} from "@/components/shared/AppIcon";
import { AppTabs } from "@/components/shared/AppTabs";
import { EmptyState } from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTranslation } from "@/hooks/useTranslation";
import { toast } from "@/hooks/use-toast";
import {
  ALL_CURATED_STICKERS,
  CURATED_STICKERS_BY_PACK,
  getRecentStickers,
  hasStickerDragPayload,
  LUNO_STICKER_DRAG_MIME,
  RECENT_STICKERS_UPDATED_EVENT,
  recordRecentSticker,
  serializeStickerDragPayload,
  STICKER_PACK_METAS,
  type BuiltinStickerPackId,
  type IconifyJsonPackId,
  type RecentStickerEntry,
  type StickerItem,
  type StickerPackId,
  type StickerSelectionPayload,
} from "@/lib/stickerCatalog";
import {
  deleteCustomSticker,
  getMemoryCachedStickerUrl,
  getSyncIconifyPackStickerBlobUrl,
  importCustomStickerFile,
  listCustomStickers,
  loadIconifyPackStickers,
  resolveCachedStickerUrl,
  type CustomStickerViewItem,
} from "@/lib/stickerStore";

export interface StickerPickerHandle {
  openImport: () => void;
}

export type StickerDragPreviewFit = "width" | "contain";

export interface StickerPickerProps {
  onSelect: (payload: StickerSelectionPayload) => void;
  variant?: "popover" | "panel";
  /** Target CSS pixel size for drag preview so it matches the placed sticker size */
  dragPreviewSize?: number;
  /** "width" fixes width (Editor stickers); "contain" fits inside a square box (Canvas stickers) */
  dragPreviewFit?: StickerDragPreviewFit;
  onImportingChange?: (importing: boolean) => void;
  onOfflineChange?: (offline: boolean) => void;
  className?: string;
}

const DEFAULT_DRAG_PREVIEW_SIZE = 90;

export function computeStickerDragPreviewDimensions(
  naturalWidth: number,
  naturalHeight: number,
  targetSize: number,
  fit: StickerDragPreviewFit
): { width: number; height: number } {
  const safeTarget = Math.max(24, Math.min(400, Math.round(targetSize || DEFAULT_DRAG_PREVIEW_SIZE)));
  if (!naturalWidth || !naturalHeight || !Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight)) {
    return { width: safeTarget, height: safeTarget };
  }
  const ratio = Math.max(0.2, Math.min(5, naturalHeight / naturalWidth));
  if (fit === "contain") {
    if (ratio <= 1) {
      return { width: safeTarget, height: Math.max(1, Math.round(safeTarget * ratio)) };
    }
    return { width: Math.max(1, Math.round(safeTarget / ratio)), height: safeTarget };
  }
  return {
    width: safeTarget,
    height: Math.max(1, Math.round(safeTarget * ratio)),
  };
}

const PAGE_SIZE = 60;
const SEARCH_RESULT_LIMIT = 84;

const PACK_TAB_ICONS: Record<StickerPackId, React.ComponentType<{ className?: string }>> = {
  recent: Clock,
  "fluent-3d": Sparkles,
  stickies: Sticker,
  plump: Smile,
  freehand: PenTool,
  openmoji: Palette,
  custom: FolderHeart,
};

const ICONIFY_PACK_IDS: ReadonlySet<StickerPackId> = new Set<IconifyJsonPackId>([
  "stickies",
  "plump",
  "freehand",
]);

const PACK_PREVIEW_STICKER_IDS: Partial<Record<BuiltinStickerPackId, string>> = {
  "fluent-3d": "fluent-3d:1f600",
  stickies: "stickies:star",
  plump: "plump:chat-bubble-oval-smiley-1",
  freehand: "freehand:business-metaphor-lucky-cat",
  openmoji: "openmoji:1F973",
};

function getBuiltinPackPreviewSticker(packId: BuiltinStickerPackId): StickerItem | undefined {
  const list = CURATED_STICKERS_BY_PACK[packId] || [];
  const preferredId = PACK_PREVIEW_STICKER_IDS[packId];
  return (preferredId ? list.find((item) => item.id === preferredId) : undefined) || list[0];
}

interface PackTabPreviewThumbProps {
  sticker?: StickerItem;
  FallbackIcon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
}

const PackTabPreviewThumb = React.memo(function PackTabPreviewThumb({
  sticker,
  FallbackIcon,
  isActive,
}: PackTabPreviewThumbProps) {
  const initialUrl = sticker
    ? getSyncIconifyPackStickerBlobUrl(sticker.url) || getMemoryCachedStickerUrl(sticker.url)
    : null;

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(initialUrl);
  const stickerUrl = sticker?.url;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);

    if (!stickerUrl) {
      setResolvedUrl(null);
      return;
    }

    const syncHit =
      getSyncIconifyPackStickerBlobUrl(stickerUrl) ||
      getMemoryCachedStickerUrl(stickerUrl);
    if (syncHit) {
      setResolvedUrl(syncHit);
      return;
    }

    void resolveCachedStickerUrl(stickerUrl).then((nextUrl) => {
      if (cancelled) return;
      if (nextUrl) {
        setResolvedUrl(nextUrl);
      } else {
        setFailed(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [stickerUrl]);

  if (!sticker || !resolvedUrl || failed) {
    return <FallbackIcon className="h-4 w-4 shrink-0" />;
  }

  return (
    <img
      src={resolvedUrl}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className={`h-[18px] w-[18px] shrink-0 object-contain select-none pointer-events-none transition-all duration-150 ${
        isActive ? "opacity-100 scale-105" : "opacity-80 hover:opacity-100"
      }`}
    />
  );
});

interface CachedStickerThumbProps {
  sticker: StickerItem;
  previewOverride?: string;
}

const CachedStickerThumb = React.memo(function CachedStickerThumb({
  sticker,
  previewOverride,
}: CachedStickerThumbProps) {
  const initialUrl =
    previewOverride ||
    (sticker.packId === "custom" ? sticker.url : null) ||
    getSyncIconifyPackStickerBlobUrl(sticker.url) ||
    getMemoryCachedStickerUrl(sticker.url);

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(initialUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);

    if (previewOverride) {
      setResolvedUrl(previewOverride);
      return;
    }

    if (sticker.packId === "custom") {
      setResolvedUrl(sticker.url || null);
      return;
    }

    const syncHit =
      getSyncIconifyPackStickerBlobUrl(sticker.url) ||
      getMemoryCachedStickerUrl(sticker.url);
    if (syncHit) {
      setResolvedUrl(syncHit);
      return;
    }

    setResolvedUrl(null);
    void resolveCachedStickerUrl(sticker.url).then((nextUrl) => {
      if (cancelled) return;
      if (nextUrl) {
        setResolvedUrl(nextUrl);
      } else {
        setFailed(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [sticker.url, sticker.packId, previewOverride]);

  if (failed) {
    return (
      <div className="flex h-10 w-10 items-center justify-center text-muted-foreground/50">
        <ImageOff className="h-4 w-4 shrink-0" />
      </div>
    );
  }

  if (!resolvedUrl) {
    return <div className="h-9 w-9 rounded-lg bg-muted/40 animate-pulse" aria-hidden="true" />;
  }

  return (
    <img
      src={resolvedUrl}
      alt={sticker.label}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className="h-10 w-10 object-contain select-none pointer-events-none transition-transform duration-150 group-hover/sticker:scale-110"
    />
  );
});

export const StickerPicker = forwardRef<StickerPickerHandle, StickerPickerProps>(function StickerPicker(
  {
    onSelect,
    variant = "popover",
    dragPreviewSize = DEFAULT_DRAG_PREVIEW_SIZE,
    dragPreviewFit = "width",
    onImportingChange,
    onOfflineChange,
    className = "",
  },
  ref
) {
  const isPanel = variant === "panel";
  const { t } = useTranslation();
  const pickerId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const activeDragGhostRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      activeDragGhostRef.current?.remove();
      activeDragGhostRef.current = null;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      openImport: () => {
        fileInputRef.current?.click();
      },
    }),
    []
  );

  const [activeTab, setActiveTab] = useState<StickerPackId>("fluent-3d");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [recentEntries, setRecentEntries] = useState<RecentStickerEntry[]>(() => getRecentStickers());
  const [customStickers, setCustomStickers] = useState<CustomStickerViewItem[]>([]);
  const [loadedPacks, setLoadedPacks] = useState<Partial<Record<IconifyJsonPackId, StickerItem[]>>>({});
  const [loadingPack, setLoadingPack] = useState<IconifyJsonPackId | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [isDragOverCustom, setIsDragOverCustom] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine === false : false
  );

  // Track online/offline state cleanly
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const handleRecentUpdated = () => setRecentEntries(getRecentStickers());
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener(RECENT_STICKERS_UPDATED_EVENT, handleRecentUpdated);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener(RECENT_STICKERS_UPDATED_EVENT, handleRecentUpdated);
    };
  }, []);

  useEffect(() => {
    onOfflineChange?.(isOffline);
  }, [isOffline, onOfflineChange]);

  useEffect(() => {
    onImportingChange?.(isImporting);
  }, [isImporting, onImportingChange]);

  // Debounce search input slightly for smooth typing across 2,000+ stickers
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim().toLowerCase());
    }, 120);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Load persisted custom stickers on mount
  useEffect(() => {
    let cancelled = false;
    void listCustomStickers().then((items) => {
      if (!cancelled) {
        setCustomStickers(items);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Lazily load full Iconify pack JSON from jsDelivr (or IndexedDB offline cache) when viewing an Iconify tab
  useEffect(() => {
    if (!ICONIFY_PACK_IDS.has(activeTab)) return;
    const packId = activeTab as IconifyJsonPackId;
    if (loadedPacks[packId]) return;

    let cancelled = false;
    setLoadingPack(packId);
    void loadIconifyPackStickers(packId)
      .then((items) => {
        if (cancelled) return;
        setLoadedPacks((prev) => ({ ...prev, [packId]: items }));
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPack((curr) => (curr === packId ? null : curr));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, loadedPacks]);

  const customStickerById = useMemo(() => {
    const map = new Map<string, CustomStickerViewItem>();
    for (const item of customStickers) {
      map.set(item.customStickerId, item);
    }
    return map;
  }, [customStickers]);

  const tabs = useMemo(
    () =>
      [
        { id: "recent" as StickerPackId, label: t("sticker.packRecent") },
        { id: "fluent-3d" as StickerPackId, label: t("sticker.packFluent3d") },
        { id: "stickies" as StickerPackId, label: t("sticker.packStickies") },
        { id: "plump" as StickerPackId, label: t("sticker.packPlump") },
        { id: "freehand" as StickerPackId, label: t("sticker.packFreehand") },
        { id: "openmoji" as StickerPackId, label: t("sticker.packOpenMoji") },
        { id: "custom" as StickerPackId, label: t("sticker.packCustom") },
      ] as const,
    [t]
  );

  // Full searchable pool (curated + any loaded Iconify packs + custom stickers)
  const allSearchableStickers = useMemo(() => {
    const seen = new Set<string>();
    const list: StickerItem[] = [];

    const pushUnique = (items: StickerItem[]) => {
      for (const item of items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        list.push(item);
      }
    };

    pushUnique(customStickers);
    pushUnique(ALL_CURATED_STICKERS);
    for (const packId of ["stickies", "plump", "freehand"] as IconifyJsonPackId[]) {
      const extra = loadedPacks[packId];
      if (extra) pushUnique(extra);
    }
    return list;
  }, [customStickers, loadedPacks]);

  const searchResults = useMemo(() => {
    if (!debouncedQuery) return [];
    const tokens = debouncedQuery.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];

    const matched: StickerItem[] = [];
    for (const item of allSearchableStickers) {
      const haystack = `${item.label.toLowerCase()} ${item.keywords.join(" ").toLowerCase()}`;
      if (tokens.every((tok) => haystack.includes(tok))) {
        matched.push(item);
        if (matched.length >= SEARCH_RESULT_LIMIT) break;
      }
    }
    return matched;
  }, [allSearchableStickers, debouncedQuery]);

  const activeItems = useMemo<StickerItem[]>(() => {
    if (activeTab === "recent") {
      const resolved: StickerItem[] = [];
      for (const entry of recentEntries) {
        if (entry.packId === "custom") {
          const customId = entry.customStickerId || entry.id.replace(/^custom:/, "");
          const match = customStickerById.get(customId);
          if (match) resolved.push(match);
        } else {
          resolved.push({
            id: entry.id,
            label: entry.label,
            packId: entry.packId,
            url: entry.url,
            keywords: [entry.label.toLowerCase()],
            mimeType: entry.mimeType,
          });
        }
      }
      return resolved;
    }

    if (activeTab === "custom") {
      return customStickers;
    }

    if (ICONIFY_PACK_IDS.has(activeTab)) {
      const loaded = loadedPacks[activeTab as IconifyJsonPackId];
      if (loaded && loaded.length > 0) return loaded;
    }

    return CURATED_STICKERS_BY_PACK[activeTab as BuiltinStickerPackId] || [];
  }, [activeTab, recentEntries, customStickers, customStickerById, loadedPacks]);

  const displayedItems = useMemo(() => {
    if (debouncedQuery) return searchResults;
    return activeItems.slice(0, visibleCount);
  }, [debouncedQuery, searchResults, activeItems, visibleCount]);

  const hasMoreItems = !debouncedQuery && activeItems.length > visibleCount;

  const handleTabChange = (nextTab: StickerPackId) => {
    setActiveTab(nextTab);
    setVisibleCount(PAGE_SIZE);
    if (searchQuery) {
      setSearchQuery("");
      setDebouncedQuery("");
    }
    if (gridContainerRef.current) {
      gridContainerRef.current.scrollTop = 0;
    }
  };

  const buildSelectionPayload = useCallback((item: StickerItem): StickerSelectionPayload => {
    const isCustom = item.packId === "custom";
    const customId = isCustom
      ? (item as CustomStickerViewItem).customStickerId || item.id.replace(/^custom:/, "")
      : undefined;

    const previewUrl = isCustom
      ? (item as CustomStickerViewItem).previewUrl || item.url
      : getSyncIconifyPackStickerBlobUrl(item.url) || getMemoryCachedStickerUrl(item.url) || undefined;

    return {
      id: item.id,
      label: item.label,
      packId: item.packId,
      url: isCustom ? "" : item.url,
      previewUrl,
      customStickerId: customId,
      mimeType: item.mimeType,
    };
  }, []);

  const handleSelectSticker = useCallback(
    (item: StickerItem) => {
      const payload = buildSelectionPayload(item);

      const nextRecent = recordRecentSticker({
        id: payload.id,
        label: payload.label,
        packId: payload.packId,
        url: payload.url,
        customStickerId: payload.customStickerId,
        mimeType: payload.mimeType,
      });
      setRecentEntries(nextRecent);

      onSelect(payload);
    },
    [buildSelectionPayload, onSelect]
  );

  const handleDragStartSticker = useCallback(
    (e: React.DragEvent<HTMLButtonElement>, item: StickerItem) => {
      const img = e.currentTarget.querySelector("img");
      const hasNaturalSize = Boolean(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
      const naturalW = hasNaturalSize && img ? img.naturalWidth : 0;
      const naturalH = hasNaturalSize && img ? img.naturalHeight : 0;

      const payload: StickerSelectionPayload = {
        ...buildSelectionPayload(item),
        ...(naturalW > 0 && naturalH > 0 ? { aspectRatio: naturalH / naturalW } : {}),
      };
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData(LUNO_STICKER_DRAG_MIME, serializeStickerDragPayload(payload));

      if (typeof e.dataTransfer.setDragImage === "function" && img && img.complete && img.naturalWidth > 0) {
        activeDragGhostRef.current?.remove();
        activeDragGhostRef.current = null;

        const { width: ghostW, height: ghostH } = computeStickerDragPreviewDimensions(
          naturalW,
          naturalH,
          dragPreviewSize,
          dragPreviewFit
        );

        // Render an off-screen DOM wrapper at the exact placed CSS pixel size so Chromium/Electron
        // snapshots the drag image at 1:1 placed scale across all DPI settings and SVG/raster formats.
        const wrapper = document.createElement("div");
        wrapper.style.position = "fixed";
        wrapper.style.left = "-9999px";
        wrapper.style.top = "-9999px";
        wrapper.style.width = `${ghostW}px`;
        wrapper.style.height = `${ghostH}px`;
        wrapper.style.pointerEvents = "none";
        wrapper.style.margin = "0";
        wrapper.style.padding = "0";
        wrapper.style.border = "0";
        wrapper.style.background = "transparent";
        wrapper.style.overflow = "hidden";
        wrapper.style.zIndex = "-1";

        let drewCanvas = false;
        try {
          const canvas = document.createElement("canvas");
          const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
          canvas.width = Math.max(1, Math.round(ghostW * dpr));
          canvas.height = Math.max(1, Math.round(ghostH * dpr));
          canvas.style.display = "block";
          canvas.style.width = `${ghostW}px`;
          canvas.style.height = `${ghostH}px`;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.scale(dpr, dpr);
            ctx.drawImage(img, 0, 0, ghostW, ghostH);
            wrapper.appendChild(canvas);
            drewCanvas = true;
          }
        } catch {
          drewCanvas = false;
        }

        if (!drewCanvas) {
          const fallbackImg = document.createElement("img");
          fallbackImg.src = img.currentSrc || img.src;
          fallbackImg.style.display = "block";
          fallbackImg.style.width = `${ghostW}px`;
          fallbackImg.style.height = `${ghostH}px`;
          fallbackImg.style.objectFit = "contain";
          wrapper.appendChild(fallbackImg);
        }

        document.body.appendChild(wrapper);
        activeDragGhostRef.current = wrapper;

        e.dataTransfer.setDragImage(wrapper, Math.round(ghostW / 2), Math.round(ghostH / 2));

        const cleanupGhost = () => {
          wrapper.remove();
          if (activeDragGhostRef.current === wrapper) {
            activeDragGhostRef.current = null;
          }
        };
        if (typeof window.requestAnimationFrame === "function") {
          window.requestAnimationFrame(cleanupGhost);
        } else {
          setTimeout(cleanupGhost, 0);
        }
      }
    },
    [buildSelectionPayload, dragPreviewFit, dragPreviewSize]
  );

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;

      setIsImporting(true);
      let importedCount = 0;
      let firstErrorCode: string | null = null;

      try {
        for (const file of fileArray) {
          const res = await importCustomStickerFile(file);
          if (res.item) {
            importedCount += 1;
          } else if (res.errorCode && !firstErrorCode) {
            firstErrorCode = res.errorCode;
          }
        }

        const refreshed = await listCustomStickers();
        setCustomStickers(refreshed);

        if (importedCount > 0) {
          setActiveTab("custom");
          toast({
            title: t("sticker.importSuccessTitle"),
            description: t("sticker.importSuccessDesc", { count: String(importedCount) }),
          });
        } else if (firstErrorCode) {
          const descKey =
            firstErrorCode === "FILE_TOO_LARGE"
              ? "sticker.importErrorTooLarge"
              : firstErrorCode === "INVALID_SVG"
              ? "sticker.importErrorInvalidSvg"
              : "sticker.importErrorInvalidType";
          toast({
            title: t("common.error"),
            description: t(descKey),
            variant: "destructive",
          });
        }
      } finally {
        setIsImporting(false);
      }
    },
    [t]
  );

  const handleDeleteCustom = useCallback(
    async (e: React.MouseEvent, customStickerId: string, label: string) => {
      e.preventDefault();
      e.stopPropagation();
      await deleteCustomSticker(customStickerId);
      setCustomStickers((prev) => prev.filter((item) => item.customStickerId !== customStickerId));
      setRecentEntries(getRecentStickers());
      toast({
        title: t("sticker.deletedTitle"),
        description: t("sticker.deletedDesc", { name: label }),
      });
    },
    [t]
  );

  const activePackMeta =
    activeTab !== "recent" && activeTab !== "custom"
      ? STICKER_PACK_METAS[activeTab]
      : null;

  const activeHeaderLabel =
    tabs.find((tab) => tab.id === activeTab)?.label || t("sticker.insertSticker");

  const gridColumnsClass = isPanel ? "grid-cols-4" : "grid-cols-5";

  return (
    <div
      className={`${
        isPanel
          ? "w-full flex-1 min-h-0 flex flex-col"
          : "w-[344px] sm:w-[368px] flex flex-col gap-2"
      } ${className}`}
    >
      {/* Hidden Custom Sticker File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".png,.webp,.gif,.svg,image/png,image/webp,image/gif,image/svg+xml"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />

      {/* Compact Header (hidden when hosted inside StickerSidePanel which renders its own standard Luno header bar) */}
      {!isPanel && (
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-semibold text-muted-foreground truncate">
              {t("sticker.insertSticker")}
            </span>
            {isOffline && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center text-muted-foreground/80">
                    <WifiOff className="h-3.5 w-3.5 shrink-0" />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("sticker.offlineCacheHint")}</TooltipContent>
              </Tooltip>
            )}
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isImporting}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => fileInputRef.current?.click()}
                aria-label={t("sticker.importButton")}
                className="h-6 px-2 rounded-lg text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground gap-1"
              >
                {isImporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{t("sticker.importShort")}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("sticker.importTooltip")}</TooltipContent>
          </Tooltip>
        </div>
      )}

      {/* System Search Box (Matches BrowserRightPanel & WorkspacePickerSearchBox right-drawer tokens) */}
      <div className={isPanel ? "px-3.5 pt-3 pb-2 shrink-0" : ""}>
        <div
          data-search-box="true"
          className={`flex h-9 items-center gap-2 rounded-xl px-3 border focus-within:border-primary focus-within:ring-0 w-full transition-all shadow-none ${
            isPanel
              ? "bg-muted/50 border-border/50"
              : "bg-sidebar-accent/50 border-sidebar-border/40 hover:border-primary/60"
          }`}
        >
          <Search className="h-4 w-4 shrink-0 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder={t("sticker.searchPlaceholder")}
            aria-label={t("sticker.searchPlaceholder")}
            className="w-full bg-transparent text-[13px] font-medium text-foreground placeholder:text-muted-foreground outline-none"
          />
          {searchQuery && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t("common.clear")}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSearchQuery("");
                    setDebouncedQuery("");
                  }}
                  className="shrink-0 text-muted-foreground hover:text-foreground transition-colors p-0.5 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("common.clear")}</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Pack Tabs (Full-bleed System Underline Style in Panel Mode) */}
      <AppTabs
        variant="underline"
        size="sm"
        fit="equal"
        ariaLabel={t("sticker.panelTitle")}
        value={debouncedQuery ? null : activeTab}
        onValueChange={handleTabChange}
        preventMouseDownFocus
        layoutId={`stickerPickerTabUnderline-${pickerId}`}
        className={isPanel ? "shrink-0 px-2.5" : ""}
        items={tabs.map((tab) => {
          const FallbackIcon = PACK_TAB_ICONS[tab.id];
          const isTabActive = !debouncedQuery && activeTab === tab.id;
          if (tab.id === "recent" || tab.id === "custom") {
            return {
              id: tab.id,
              icon: <FallbackIcon className="h-4 w-4 shrink-0" />,
              ariaLabel: tab.label,
              tooltip: tab.label,
            };
          }
          const previewSticker = getBuiltinPackPreviewSticker(tab.id);
          return {
            id: tab.id,
            icon: (
              <PackTabPreviewThumb
                sticker={previewSticker}
                FallbackIcon={FallbackIcon}
                isActive={isTabActive}
              />
            ),
            ariaLabel: tab.label,
            tooltip: tab.label,
          };
        })}
      />

      {/* Active Pack Subheading (Matches VersionHistoryPanel / BrowserRightPanel 10px uppercase drawer subheading) */}
      {!debouncedQuery && (
        <div
          className={`flex items-center justify-between shrink-0 ${
            isPanel ? "px-3.5 pt-3 pb-1.5" : "px-1"
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={
                isPanel
                  ? "text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 truncate"
                  : "text-[11px] font-semibold text-muted-foreground tracking-wide truncate"
              }
            >
              {activeHeaderLabel}
            </span>
            {loadingPack === activeTab && (
              <Loader2 className="h-3 w-3 animate-spin text-muted-foreground/70 shrink-0" />
            )}
          </div>
          <span className="text-[10px] font-medium text-muted-foreground/85 tabular-nums">
            {activeItems.length}
          </span>
        </div>
      )}

      {/* Scrollable Sticker Grid */}
      <div
        ref={gridContainerRef}
        role="tabpanel"
        aria-label={debouncedQuery ? t("sticker.searchResultsLabel") : activeHeaderLabel}
        onDragOver={(e) => {
          if (activeTab === "custom" && !hasStickerDragPayload(e.dataTransfer)) {
            e.preventDefault();
            setIsDragOverCustom(true);
          }
        }}
        onDragLeave={() => {
          if (isDragOverCustom) setIsDragOverCustom(false);
        }}
        onDrop={(e) => {
          if (activeTab === "custom" && !hasStickerDragPayload(e.dataTransfer)) {
            e.preventDefault();
            setIsDragOverCustom(false);
            if (e.dataTransfer?.files?.length) {
              void handleImportFiles(e.dataTransfer.files);
            }
          }
        }}
        className={`${
          isPanel
            ? `flex-1 min-h-0 px-3.5 pb-3 luno-drawer-scroll ${debouncedQuery ? "pt-2.5" : "pt-0.5"}`
            : "h-60 pr-1 rounded-lg"
        } overflow-y-auto select-none transition-colors ${
          isDragOverCustom ? "ring-1 ring-inset ring-primary bg-primary/[0.04]" : ""
        } ${displayedItems.length === 0 ? "flex flex-col" : ""}`}
      >
        {debouncedQuery ? (
          displayedItems.length > 0 ? (
            <div className={`grid ${gridColumnsClass} gap-1 luno-section-enter`}>
              {displayedItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  draggable
                  aria-label={item.label}
                  onMouseEnter={() => setHoveredLabel(item.label)}
                  onMouseLeave={() => setHoveredLabel(null)}
                  onDragStart={(e) => handleDragStartSticker(e, item)}
                  onClick={() => handleSelectSticker(item)}
                  className="group/sticker relative flex h-[54px] w-full items-center justify-center rounded-xl border border-transparent hover:border-border/50 hover:bg-muted/60 focus-visible:outline-none focus-visible:border-primary active:scale-95 transition-all cursor-pointer"
                >
                  <CachedStickerThumb
                    sticker={item}
                    previewOverride={
                      item.packId === "custom"
                        ? (item as CustomStickerViewItem).previewUrl
                        : undefined
                    }
                  />
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              variant="compact"
              icon={<SearchX />}
              title={t("sticker.noResults")}
              className="h-full"
            />
          )
        ) : activeTab === "recent" && displayedItems.length === 0 ? (
          <EmptyState
            variant="compact"
            icon={<Clock />}
            title={t("sticker.noRecent")}
            className="h-full"
          />
        ) : activeTab === "custom" && displayedItems.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 px-3 text-center luno-section-enter">
            <Upload className="h-7 w-7 text-muted-foreground/60 shrink-0" />
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-foreground">{t("sticker.customEmptyTitle")}</p>
              <p className="text-[11px] text-muted-foreground">{t("sticker.customEmptyDesc")}</p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isImporting}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 rounded-xl text-xs gap-1.5 border-border/80 bg-background hover:bg-muted hover:text-foreground"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" />
              <span>{t("sticker.importButton")}</span>
            </Button>
          </div>
        ) : (
          <div key={activeTab} className="space-y-2 luno-section-enter">
            <div className={`grid ${gridColumnsClass} gap-1`}>
              {displayedItems.map((item) => {
                const isCustom = item.packId === "custom";
                const customId = isCustom
                  ? (item as CustomStickerViewItem).customStickerId || item.id.replace(/^custom:/, "")
                  : "";
                return (
                  <div key={item.id} className="relative group/tile">
                    <button
                      type="button"
                      draggable
                      aria-label={item.label}
                      onMouseEnter={() => setHoveredLabel(item.label)}
                      onMouseLeave={() => setHoveredLabel(null)}
                      onDragStart={(e) => handleDragStartSticker(e, item)}
                      onClick={() => handleSelectSticker(item)}
                      className="group/sticker flex h-[54px] w-full items-center justify-center rounded-xl border border-transparent hover:border-border/50 hover:bg-muted/60 focus-visible:outline-none focus-visible:border-primary active:scale-95 transition-all cursor-pointer"
                    >
                      <CachedStickerThumb
                        sticker={item}
                        previewOverride={
                          isCustom ? (item as CustomStickerViewItem).previewUrl : undefined
                        }
                      />
                    </button>
                    {isCustom && activeTab === "custom" && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={t("sticker.deleteCustomAria", { name: item.label })}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => void handleDeleteCustom(e, customId, item.label)}
                            className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-md bg-popover/95 border border-border/80 text-muted-foreground hover:text-destructive opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3 shrink-0" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top">{t("common.delete")}</TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                );
              })}
            </div>

            {hasMoreItems && (
              <div className="pt-1.5 pb-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="w-full h-8 rounded-lg border-border/70 bg-background text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                >
                  {t("sticker.loadMore", {
                    remaining: String(activeItems.length - visibleCount),
                  })}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full-bleed Footer (Matches AiAssistantPanel border-t border-border/50 footer) */}
      <div
        className={`shrink-0 flex items-center justify-between gap-2 border-t border-border/50 text-muted-foreground/80 ${
          isPanel ? "px-3.5 py-2 text-[11px]" : "pt-1.5 px-0.5 text-[10px]"
        }`}
      >
        <span className="truncate">
          {hoveredLabel
            ? hoveredLabel
            : activePackMeta
            ? `${activePackMeta.author} (${activePackMeta.license})`
            : activeTab === "custom"
            ? t("sticker.customDropHint")
            : t("sticker.offlineCacheHint")}
        </span>
      </div>
    </div>
  );
});

export default StickerPicker;
