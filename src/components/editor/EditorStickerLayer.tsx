import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CopyPlus,
  ImageOff,
  Layers,
  RotateCcw,
  Trash2,
} from "@/components/shared/AppIcon";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useTranslation } from "@/hooks/useTranslation";
import {
  DEFAULT_PAGE_STICKER_WIDTH,
  MAX_PAGE_STICKER_WIDTH,
  MAX_PAGE_STICKER_X_PX,
  MIN_PAGE_STICKER_WIDTH,
  MIN_PAGE_STICKER_X_PX,
  MIN_PAGE_STICKER_Y,
  type PageStickerItem,
} from "@/lib/pageStickers";
import { snapRotationAngle } from "@/lib/canvas/canvasGeometry";
import {
  computeAnchoredProportionalResize,
  getFigmaRotateCursor,
  getRotatedResizeCursor,
  type SelectionResizeHandle,
} from "@/lib/selectionCursor";
import {
  getMemoryCachedStickerUrl,
  getSyncIconifyPackStickerBlobUrl,
  resolveCachedStickerUrl,
} from "@/lib/stickerStore";
import { dataUrlToBlobUrl, imageLocalCache } from "@/components/editor/ImageNodeView";
import { getImageFromIndexedDb } from "@/lib/imageStore";

export interface EditorStickerLayerProps {
  stickers: PageStickerItem[];
  selectedStickerId: string | null;
  onSelectSticker: (id: string | null) => void;
  onChangeStickers: (next: PageStickerItem[]) => void;
  readOnly?: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  assetBlobUrlMap?: React.MutableRefObject<Map<string, string>>;
}

const PDF_RESIZE_HANDLES: ReadonlyArray<{
  handle: SelectionResizeHandle;
  positionClass: string;
}> = [
  { handle: "nw", positionClass: "left-0 top-0" },
  { handle: "n", positionClass: "left-1/2 top-0" },
  { handle: "ne", positionClass: "left-full top-0" },
  { handle: "e", positionClass: "left-full top-1/2" },
  { handle: "se", positionClass: "left-full top-full" },
  { handle: "s", positionClass: "left-1/2 top-full" },
  { handle: "sw", positionClass: "left-0 top-full" },
  { handle: "w", positionClass: "left-0 top-1/2" },
];

const PDF_ROTATE_CORNERS: ReadonlyArray<{
  corner: "nw" | "ne" | "se" | "sw";
  positionClass: string;
  baseAngle: number;
}> = [
  { corner: "nw", positionClass: "-left-[16px] -top-[16px]", baseAngle: 0 },
  { corner: "ne", positionClass: "-right-[16px] -top-[16px]", baseAngle: 90 },
  { corner: "se", positionClass: "-right-[16px] -bottom-[16px]", baseAngle: 180 },
  { corner: "sw", positionClass: "-left-[16px] -bottom-[16px]", baseAngle: 270 },
];

function normalizeDeg(deg: number): number {
  let n = ((deg + 180) % 360 + 360) % 360 - 180;
  if (n === -180) n = 180;
  return Math.round(n * 10) / 10;
}

interface ResolvedStickerImageProps {
  src: string;
  alt: string;
  assetBlobUrlMap?: React.MutableRefObject<Map<string, string>>;
}

const ResolvedStickerImage = React.memo(function ResolvedStickerImage({
  src,
  alt,
  assetBlobUrlMap,
}: ResolvedStickerImageProps) {
  const getInitialUrl = () => {
    if (!src) return null;
    if (src.startsWith("data:") || src.startsWith("blob:")) return src;
    if (/^https?:\/\//i.test(src)) {
      return getSyncIconifyPackStickerBlobUrl(src) || getMemoryCachedStickerUrl(src);
    }
    const cleanRel = src.replace(/\\/g, "/").replace(/^(\.\.\/|\.\/)+/, "");
    return (
      assetBlobUrlMap?.current.get(cleanRel) ||
      assetBlobUrlMap?.current.get(src) ||
      imageLocalCache.get(cleanRel) ||
      imageLocalCache.get(src) ||
      null
    );
  };

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(getInitialUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);

    if (!src) {
      setResolvedUrl(null);
      return;
    }

    if (src.startsWith("data:") || src.startsWith("blob:")) {
      setResolvedUrl(src);
      return;
    }

    if (/^https?:\/\//i.test(src)) {
      const syncHit = getSyncIconifyPackStickerBlobUrl(src) || getMemoryCachedStickerUrl(src);
      if (syncHit) {
        setResolvedUrl(syncHit);
        return;
      }
      void resolveCachedStickerUrl(src).then((nextUrl) => {
        if (cancelled) return;
        if (nextUrl) {
          setResolvedUrl(nextUrl);
        } else {
          setResolvedUrl(src);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    // Workspace-relative custom sticker path
    let cleanRel = src;
    try {
      cleanRel = decodeURIComponent(src);
    } catch {
      /* ignore */
    }
    cleanRel = cleanRel.replace(/\\/g, "/").replace(/^(\.\.\/|\.\/)+/, "");

    const cached =
      assetBlobUrlMap?.current.get(cleanRel) ||
      assetBlobUrlMap?.current.get(src) ||
      imageLocalCache.get(cleanRel) ||
      imageLocalCache.get(src);
    if (cached) {
      setResolvedUrl(cached);
      return;
    }

    const resolveLocal = async () => {
      try {
        const electronAPI = window.electronAPI;
        if (electronAPI?.getSavedWorkspace && electronAPI?.readImageDataUrl) {
          const saved = await electronAPI.getSavedWorkspace();
          if (saved?.folderPath) {
            const fullPath = `${saved.folderPath}/${cleanRel}`.replace(/\\/g, "/");
            const dataUrl = await electronAPI.readImageDataUrl(fullPath);
            if (!cancelled && dataUrl) {
              const blobUrl = dataUrlToBlobUrl(dataUrl);
              imageLocalCache.set(cleanRel, blobUrl);
              assetBlobUrlMap?.current.set(cleanRel, blobUrl);
              setResolvedUrl(blobUrl);
              return;
            }
          }
        }

        const globalRootDir = (
          window as unknown as { __luno_rootDirHandle?: FileSystemDirectoryHandle }
        ).__luno_rootDirHandle;
        if (globalRootDir && typeof globalRootDir.getDirectoryHandle === "function") {
          const segments = cleanRel.split("/").filter(Boolean);
          const fileName = segments.pop();
          if (fileName) {
            let dir = globalRootDir;
            for (const seg of segments) {
              dir = await dir.getDirectoryHandle(seg, { create: false });
            }
            const fileHandle = await dir.getFileHandle(fileName, { create: false });
            const file = await fileHandle.getFile();
            const blobUrl = URL.createObjectURL(file);
            imageLocalCache.set(cleanRel, blobUrl);
            assetBlobUrlMap?.current.set(cleanRel, blobUrl);
            if (!cancelled) {
              setResolvedUrl(blobUrl);
              return;
            }
          }
        }

        const idbBlob = await getImageFromIndexedDb(cleanRel);
        if (!cancelled && idbBlob) {
          const blobUrl = URL.createObjectURL(idbBlob);
          imageLocalCache.set(cleanRel, blobUrl);
          assetBlobUrlMap?.current.set(cleanRel, blobUrl);
          setResolvedUrl(blobUrl);
          return;
        }
      } catch {
        /* ignore */
      }
      if (!cancelled) {
        setFailed(true);
      }
    };

    void resolveLocal();
    return () => {
      cancelled = true;
    };
  }, [src, assetBlobUrlMap]);

  if (failed) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/40 text-muted-foreground/60">
        <ImageOff className="h-5 w-5 shrink-0" />
      </div>
    );
  }

  if (!resolvedUrl) {
    return <div className="aspect-square w-full rounded-xl bg-muted/30 animate-pulse" aria-hidden="true" />;
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      draggable={false}
      decoding="async"
      onError={() => setFailed(true)}
      className="block h-auto w-full select-none object-contain pointer-events-none drop-shadow-sm"
    />
  );
});

export const EditorStickerLayer: React.FC<EditorStickerLayerProps> = ({
  stickers,
  selectedStickerId,
  onSelectSticker,
  onChangeStickers,
  readOnly = false,
  containerRef,
  assetBlobUrlMap,
}) => {
  const { t } = useTranslation();

  // Local transient override during 60fps drag / resize / rotate so parent editor never re-renders per frame
  const [transientSticker, setTransientSticker] = useState<PageStickerItem | null>(null);
  const [activeMode, setActiveMode] = useState<"drag" | "resize" | "rotate" | null>(null);

  const stickersRef = useRef(stickers);
  stickersRef.current = stickers;
  const onChangeStickersRef = useRef(onChangeStickers);
  onChangeStickersRef.current = onChangeStickers;
  const transientRef = useRef<PageStickerItem | null>(null);
  const activeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      activeCleanupRef.current?.();
      activeCleanupRef.current = null;
    };
  }, []);

  // Deselect sticker when clicking anywhere outside a sticker item
  useEffect(() => {
    if (!selectedStickerId || readOnly) return;
    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("[data-page-sticker-id], [data-radix-popper-content-wrapper], [role='menu']")) {
        return;
      }
      onSelectSticker(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditingText = Boolean(
        activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.isContentEditable)
      );
      if (e.key === "Escape") {
        onSelectSticker(null);
        return;
      }
      if (!isEditingText && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        const next = stickersRef.current.filter((item) => item.id !== selectedStickerId);
        onChangeStickersRef.current(next);
        onSelectSticker(null);
      }
    };
    window.addEventListener("pointerdown", handlePointerDownOutside, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDownOutside, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedStickerId, readOnly, onSelectSticker]);

  const sortedStickers = useMemo(() => {
    return [...stickers].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  }, [stickers]);

  const getNextZ = useCallback(() => {
    return stickersRef.current.reduce((max, s) => Math.max(max, s.z ?? 0), 0) + 1;
  }, []);

  const handleBringToFront = useCallback(
    (id: string) => {
      const nextZ = getNextZ();
      const next = stickersRef.current.map((s) => (s.id === id ? { ...s, z: nextZ } : s));
      onChangeStickersRef.current(next);
    },
    [getNextZ]
  );

  const handleDuplicate = useCallback(
    (id: string) => {
      const source = stickersRef.current.find((s) => s.id === id);
      if (!source) return;
      const newId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? `st-${crypto.randomUUID().slice(0, 8)}`
          : `st-${Date.now().toString(36)}`;
      const containerW = Math.max(240, containerRef.current?.getBoundingClientRect().width || 720);
      const nextXPx =
        typeof source.xPx === "number"
          ? Math.min(MAX_PAGE_STICKER_X_PX, Math.round(source.xPx + 24))
          : Math.min(MAX_PAGE_STICKER_X_PX, Math.round((source.x / 100) * containerW + 24));
      const copy: PageStickerItem = {
        ...source,
        id: newId,
        x: Math.max(-200, Math.min(300, Math.round((nextXPx / containerW) * 100 * 100) / 100)),
        xPx: nextXPx,
        y: Math.round(source.y + 24),
        z: getNextZ(),
      };
      onChangeStickersRef.current([...stickersRef.current, copy]);
      onSelectSticker(newId);
    },
    [containerRef, getNextZ, onSelectSticker]
  );

  const handleDelete = useCallback(
    (id: string) => {
      onChangeStickersRef.current(stickersRef.current.filter((s) => s.id !== id));
      if (selectedStickerId === id) {
        onSelectSticker(null);
      }
    },
    [selectedStickerId, onSelectSticker]
  );

  const handleResetRotation = useCallback((id: string) => {
    const next = stickersRef.current.map((s) => {
      if (s.id !== id) return s;
      const { rotation: _removed, ...rest } = s;
      return rest;
    });
    onChangeStickersRef.current(next);
  }, []);

  const handleResetSize = useCallback((id: string) => {
    const next = stickersRef.current.map((s) =>
      s.id === id ? { ...s, width: DEFAULT_PAGE_STICKER_WIDTH } : s
    );
    onChangeStickersRef.current(next);
  }, []);

  const startDrag = useCallback(
    (e: React.PointerEvent, sticker: PageStickerItem) => {
      if (readOnly || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      activeCleanupRef.current?.();

      // Blur text editor so Delete/Backspace acts on the selected sticker
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      onSelectSticker(sticker.id);
      const container = containerRef.current;
      const rect = container?.getBoundingClientRect();
      const containerWidth = Math.max(240, rect?.width || 720);
      const scrollEl = container?.closest?.(".overflow-y-auto") as HTMLElement | null;
      const scrollRect = scrollEl?.getBoundingClientRect();

      const minDragXPx =
        scrollRect && rect
          ? Math.max(MIN_PAGE_STICKER_X_PX, Math.round(scrollRect.left - rect.left))
          : MIN_PAGE_STICKER_X_PX;
      const maxDragXPx =
        scrollRect && rect
          ? Math.min(MAX_PAGE_STICKER_X_PX, Math.round(scrollRect.right - rect.left))
          : MAX_PAGE_STICKER_X_PX;
      const minDragY =
        scrollRect && rect && scrollEl
          ? Math.max(MIN_PAGE_STICKER_Y, Math.round(scrollRect.top - scrollEl.scrollTop - rect.top))
          : MIN_PAGE_STICKER_Y;

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const baseXPx =
        typeof sticker.xPx === "number"
          ? sticker.xPx
          : (sticker.x / 100) * containerWidth;
      const baseY = sticker.y;
      const pointerId = e.pointerId;
      const captureTarget = e.currentTarget as HTMLElement | null;
      try {
        captureTarget?.setPointerCapture?.(pointerId);
      } catch {
        /* ignore */
      }

      let moved = false;
      let finished = false;

      setActiveMode("drag");
      transientRef.current = sticker;
      setTransientSticker(sticker);

      const onPointerMove = (moveEvent: PointerEvent) => {
        moveEvent.preventDefault();
        const dx = moveEvent.clientX - startClientX;
        const dy = moveEvent.clientY - startClientY;
        if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
        moved = true;

        const nextXPx = Math.max(minDragXPx, Math.min(maxDragXPx, Math.round(baseXPx + dx)));
        const nextX = Math.max(
          -200,
          Math.min(300, Math.round((nextXPx / containerWidth) * 100 * 100) / 100)
        );
        const nextY = Math.max(minDragY, Math.min(100000, Math.round(baseY + dy)));
        const updated: PageStickerItem = { ...sticker, x: nextX, xPx: nextXPx, y: nextY };
        transientRef.current = updated;
        setTransientSticker(updated);
      };

      const cleanup = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerEnd);
        window.removeEventListener("pointercancel", onPointerEnd);
        try {
          if (captureTarget?.hasPointerCapture?.(pointerId)) {
            captureTarget.releasePointerCapture(pointerId);
          }
        } catch {
          /* ignore */
        }
        if (activeCleanupRef.current === cleanup) {
          activeCleanupRef.current = null;
        }
      };

      const onPointerEnd = () => {
        if (finished) return;
        finished = true;
        cleanup();
        const finalItem = transientRef.current;
        transientRef.current = null;
        setTransientSticker(null);
        setActiveMode(null);

        if (moved && finalItem) {
          const next = stickersRef.current.map((s) =>
            s.id === finalItem.id
              ? { ...s, x: finalItem.x, xPx: finalItem.xPx, y: finalItem.y }
              : s
          );
          onChangeStickersRef.current(next);
        }
      };

      activeCleanupRef.current = cleanup;
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerEnd);
      window.addEventListener("pointercancel", onPointerEnd);
    },
    [readOnly, containerRef, onSelectSticker]
  );

  const startResize = useCallback(
    (
      e: React.PointerEvent,
      sticker: PageStickerItem,
      handle: SelectionResizeHandle,
      wrapperEl: HTMLDivElement | null
    ) => {
      if (readOnly || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      activeCleanupRef.current?.();

      onSelectSticker(sticker.id);
      const containerRect = containerRef.current?.getBoundingClientRect();
      const containerW = Math.max(240, containerRect?.width || 720);
      const baseWidth = sticker.width;
      const rot = sticker.rotation || 0;
      const measuredW = wrapperEl && wrapperEl.offsetWidth > 10 ? wrapperEl.offsetWidth : 0;
      const measuredH = wrapperEl && wrapperEl.offsetHeight > 10 ? wrapperEl.offsetHeight : 0;
      const fallbackRect =
        (!measuredW || !measuredH) && Math.abs(rot) < 0.05
          ? wrapperEl?.getBoundingClientRect()
          : null;
      const baseHeight =
        measuredW > 0 && measuredH > 0
          ? measuredH
          : fallbackRect && fallbackRect.width > 10 && fallbackRect.height > 10
          ? (fallbackRect.height / fallbackRect.width) * baseWidth
          : baseWidth;
      // Wrapper uses `p-[3px]` (6px total box padding); compute exact inner image aspect ratio
      const innerPadding = 6;
      const innerAspect = Math.max(
        0.2,
        Math.min(5, Math.max(1, baseHeight - innerPadding) / Math.max(1, baseWidth - innerPadding))
      );
      const heightForWidth = (nextW: number) =>
        Math.max(1, (nextW - innerPadding) * innerAspect + innerPadding);

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const baseXPx =
        typeof sticker.xPx === "number"
          ? sticker.xPx
          : (sticker.x / 100) * containerW;
      const baseY = sticker.y;
      const baseCenterX = baseXPx;
      const baseCenterY = baseY + baseHeight / 2;

      const pointerId = e.pointerId;
      const captureTarget = e.currentTarget as HTMLElement | null;
      try {
        captureTarget?.setPointerCapture?.(pointerId);
      } catch {
        /* ignore */
      }

      let finished = false;

      setActiveMode("resize");
      transientRef.current = sticker;
      setTransientSticker(sticker);

      const onPointerMove = (moveEvent: PointerEvent) => {
        moveEvent.preventDefault();
        const resized = computeAnchoredProportionalResize({
          handle,
          centerX: baseCenterX,
          centerY: baseCenterY,
          width: baseWidth,
          height: baseHeight,
          rotationDeg: rot,
          dx: moveEvent.clientX - startClientX,
          dy: moveEvent.clientY - startClientY,
          minWidth: MIN_PAGE_STICKER_WIDTH,
          maxWidth: MAX_PAGE_STICKER_WIDTH,
          heightForWidth,
        });

        const nextXPx = Math.max(
          MIN_PAGE_STICKER_X_PX,
          Math.min(MAX_PAGE_STICKER_X_PX, Math.round(resized.centerX))
        );
        const nextY = Math.max(
          MIN_PAGE_STICKER_Y,
          Math.min(100000, Math.round(resized.centerY - resized.height / 2))
        );
        const nextX = Math.max(
          -200,
          Math.min(300, Math.round((nextXPx / containerW) * 100 * 100) / 100)
        );
        const updated: PageStickerItem = {
          ...sticker,
          width: resized.width,
          x: nextX,
          xPx: nextXPx,
          y: nextY,
        };
        transientRef.current = updated;
        setTransientSticker(updated);
      };

      const cleanup = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerEnd);
        window.removeEventListener("pointercancel", onPointerEnd);
        try {
          if (captureTarget?.hasPointerCapture?.(pointerId)) {
            captureTarget.releasePointerCapture(pointerId);
          }
        } catch {
          /* ignore */
        }
        if (activeCleanupRef.current === cleanup) {
          activeCleanupRef.current = null;
        }
      };

      const onPointerEnd = () => {
        if (finished) return;
        finished = true;
        cleanup();
        const finalItem = transientRef.current;
        transientRef.current = null;
        setTransientSticker(null);
        setActiveMode(null);

        if (finalItem && finalItem.width !== baseWidth) {
          const next = stickersRef.current.map((s) =>
            s.id === finalItem.id
              ? { ...s, width: finalItem.width, x: finalItem.x, xPx: finalItem.xPx, y: finalItem.y }
              : s
          );
          onChangeStickersRef.current(next);
        }
      };

      activeCleanupRef.current = cleanup;
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerEnd);
      window.addEventListener("pointercancel", onPointerEnd);
    },
    [readOnly, containerRef, onSelectSticker]
  );

  const startRotate = useCallback(
    (e: React.PointerEvent, sticker: PageStickerItem, wrapperEl: HTMLDivElement | null) => {
      if (readOnly || e.button !== 0 || !wrapperEl) return;
      e.preventDefault();
      e.stopPropagation();

      activeCleanupRef.current?.();

      onSelectSticker(sticker.id);
      const rect = wrapperEl.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const startAngle = (Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180) / Math.PI;
      const baseRot = sticker.rotation || 0;
      const pointerId = e.pointerId;
      const captureTarget = e.currentTarget as HTMLElement | null;
      try {
        captureTarget?.setPointerCapture?.(pointerId);
      } catch {
        /* ignore */
      }

      let moved = false;
      let finished = false;

      setActiveMode("rotate");
      transientRef.current = sticker;
      setTransientSticker(sticker);

      const onPointerMove = (moveEvent: PointerEvent) => {
        moveEvent.preventDefault();
        moved = true;
        const curAngle =
          (Math.atan2(moveEvent.clientY - centerY, moveEvent.clientX - centerX) * 180) / Math.PI;
        const rawTarget = baseRot + (curAngle - startAngle);
        const snapped = snapRotationAngle(rawTarget, moveEvent.shiftKey);
        const nextRot = normalizeDeg(snapped);
        const updated: PageStickerItem = {
          ...sticker,
          ...(Math.abs(nextRot) > 0.05 ? { rotation: nextRot } : { rotation: 0 }),
        };
        transientRef.current = updated;
        setTransientSticker(updated);
      };

      const cleanup = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerEnd);
        window.removeEventListener("pointercancel", onPointerEnd);
        try {
          if (captureTarget?.hasPointerCapture?.(pointerId)) {
            captureTarget.releasePointerCapture(pointerId);
          }
        } catch {
          /* ignore */
        }
        if (activeCleanupRef.current === cleanup) {
          activeCleanupRef.current = null;
        }
      };

      const onPointerEnd = () => {
        if (finished) return;
        finished = true;
        cleanup();
        const finalItem = transientRef.current;
        transientRef.current = null;
        setTransientSticker(null);
        setActiveMode(null);

        if (moved && finalItem) {
          const cleanedRot = finalItem.rotation && Math.abs(finalItem.rotation) > 0.05 ? finalItem.rotation : undefined;
          const next = stickersRef.current.map((s) => {
            if (s.id !== finalItem.id) return s;
            const { rotation: _old, ...rest } = s;
            return cleanedRot !== undefined ? { ...rest, rotation: cleanedRot } : rest;
          });
          onChangeStickersRef.current(next);
        }
      };

      activeCleanupRef.current = cleanup;
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerEnd);
      window.addEventListener("pointercancel", onPointerEnd);
    },
    [readOnly, onSelectSticker]
  );

  if (sortedStickers.length === 0) return null;

  return (
    <div
      data-editor-sticker-layer="true"
      className="pointer-events-none absolute inset-0 z-[12] overflow-visible select-none"
    >
      {sortedStickers.map((item) => {
        const display =
          transientSticker && transientSticker.id === item.id ? transientSticker : item;
        const isSelected = !readOnly && selectedStickerId === item.id;
        const isManipulating = activeMode !== null && transientSticker?.id === item.id;
        const rotation = display.rotation ?? 0;

        return (
          <StickerItemView
            key={item.id}
            item={display}
            rotation={rotation}
            isSelected={isSelected}
            activeMode={isManipulating ? activeMode : null}
            readOnly={readOnly}
            assetBlobUrlMap={assetBlobUrlMap}
            onStartDrag={(e) => startDrag(e, display)}
            onStartResize={(e, handle, el) => startResize(e, display, handle, el)}
            onStartRotate={(e, el) => startRotate(e, display, el)}
            onSelect={() => {
              if (!readOnly) onSelectSticker(item.id);
            }}
            onDuplicate={() => handleDuplicate(item.id)}
            onBringToFront={() => handleBringToFront(item.id)}
            onResetRotation={() => handleResetRotation(item.id)}
            onResetSize={() => handleResetSize(item.id)}
            onDelete={() => handleDelete(item.id)}
            t={t}
          />
        );
      })}
    </div>
  );
};

interface StickerItemViewProps {
  item: PageStickerItem;
  rotation: number;
  isSelected: boolean;
  activeMode: "drag" | "resize" | "rotate" | null;
  readOnly: boolean;
  assetBlobUrlMap?: React.MutableRefObject<Map<string, string>>;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (
    e: React.PointerEvent,
    handle: SelectionResizeHandle,
    wrapperEl: HTMLDivElement | null
  ) => void;
  onStartRotate: (e: React.PointerEvent, wrapperEl: HTMLDivElement | null) => void;
  onSelect: () => void;
  onDuplicate: () => void;
  onBringToFront: () => void;
  onResetRotation: () => void;
  onResetSize: () => void;
  onDelete: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const StickerItemView: React.FC<StickerItemViewProps> = ({
  item,
  rotation,
  isSelected,
  activeMode,
  readOnly,
  assetBlobUrlMap,
  onStartDrag,
  onStartResize,
  onStartRotate,
  onSelect,
  onDuplicate,
  onBringToFront,
  onResetRotation,
  onResetSize,
  onDelete,
  t,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const stickerBody = (
    <div
      ref={wrapperRef}
      data-page-sticker-id={item.id}
      data-page-sticker-selected={isSelected ? "true" : undefined}
      onPointerDown={onStartDrag}
      onContextMenu={(e) => {
        if (readOnly) return;
        e.stopPropagation();
        onSelect();
      }}
      style={{
        left: typeof item.xPx === "number" ? `${item.xPx}px` : `${item.x}%`,
        top: `${item.y}px`,
        width: `${item.width}px`,
        zIndex: isSelected ? 20 : 12 + Math.min(7, item.z ?? 0),
        transform: `translate(-50%, 0) rotate(${rotation}deg)`,
        transformOrigin: "center center",
      }}
      className={`absolute p-[3px] ${
        readOnly
          ? "pointer-events-none"
          : `pointer-events-auto ${activeMode === "drag" ? "cursor-grabbing" : "cursor-grab"}`
      }`}
    >
      <ResolvedStickerImage src={item.src} alt={item.alt} assetBlobUrlMap={assetBlobUrlMap} />

      {/* PDF-Editor Style Selection Frame: Dashed [4,4] Primary Box + 8 White Square Handles + 4 Figma Outer-Corner Rotate Zones */}
      {isSelected && !readOnly && (
        <>
          <svg
            data-sticker-selection-frame="true"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          >
            <rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill="none"
              stroke="hsl(var(--primary))"
              strokeWidth="1.25"
              strokeDasharray="4 4"
            />
          </svg>

          {/* 4 Figma-style outer-corner rotation zones (no top stem) */}
          {PDF_ROTATE_CORNERS.map(({ corner, positionClass, baseAngle }) => (
            <div
              key={`rotate-${corner}`}
              data-sticker-rotate-zone={corner}
              role="button"
              tabIndex={-1}
              aria-label={t("sticker.rotateHandle")}
              style={{ cursor: getFigmaRotateCursor(baseAngle + rotation) }}
              onPointerDown={(e) => onStartRotate(e, wrapperRef.current)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onResetRotation();
              }}
              className={`absolute z-[4] h-[18px] w-[18px] ${positionClass}`}
            />
          ))}

          {/* 8 crisp white square resize handles with primary border */}
          {PDF_RESIZE_HANDLES.map(({ handle, positionClass }) => (
            <div
              key={handle}
              data-sticker-resize-handle={handle}
              role="button"
              tabIndex={-1}
              aria-label={t("sticker.resizeHandle")}
              style={{ cursor: getRotatedResizeCursor(handle, rotation) }}
              onPointerDown={(e) => onStartResize(e, handle, wrapperRef.current)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onResetSize();
              }}
              className={`absolute z-[6] flex h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 items-center justify-center ${positionClass}`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none block h-[6px] w-[6px] border-[1.25px] border-primary bg-white"
              />
            </div>
          ))}
        </>
      )}
    </div>
  );

  if (readOnly) {
    return stickerBody;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{stickerBody}</ContextMenuTrigger>
      <ContextMenuContent className="w-52 rounded-xl">
        <ContextMenuItem onClick={onDuplicate} className="gap-2.5 cursor-pointer">
          <CopyPlus className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span>{t("sticker.duplicate")}</span>
        </ContextMenuItem>
        <ContextMenuItem onClick={onBringToFront} className="gap-2.5 cursor-pointer">
          <Layers className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span>{t("sticker.bringToFront")}</span>
        </ContextMenuItem>
        {Math.abs(rotation) > 0.05 && (
          <ContextMenuItem onClick={onResetRotation} className="gap-2.5 cursor-pointer">
            <RotateCcw className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>{t("sticker.resetRotation")}</span>
          </ContextMenuItem>
        )}
        {item.width !== DEFAULT_PAGE_STICKER_WIDTH && (
          <ContextMenuItem onClick={onResetSize} className="gap-2.5 cursor-pointer">
            <RotateCcw className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>{t("editor.imageResetSize")}</span>
          </ContextMenuItem>
        )}
        <ContextMenuSeparator />
        <ContextMenuItem
          onClick={onDelete}
          variant="destructive"
          className="gap-2.5 cursor-pointer text-destructive focus:text-destructive"
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          <span>{t("common.delete")}</span>
          <ContextMenuShortcut>Del</ContextMenuShortcut>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};

export default EditorStickerLayer;
