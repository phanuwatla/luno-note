import React, { useState, useEffect, useRef, useCallback } from "react";
import { MediaLightbox } from "@/components/shared/MediaLightbox";
import { NodeViewWrapper, NodeViewProps } from "@tiptap/react";
import { VideoOff, Maximize2, RotateCcw, X, Trash2, Link as LinkIcon } from "@/components/shared/AppIcon";
import { useTranslation } from "@/hooks/useTranslation";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "@/components/ui/context-menu";
import { copyTextToClipboard } from "./mediaContextMenuUtils";
import { dataUrlToBlobUrl, asyncDataUrlToBlobUrl } from "./ImageNodeView";
import VideoPlayer from "./VideoPlayer";
import AudioPlayer from "./AudioPlayer";
import { isAudioMedia } from "@/lib/webmClassifier";
import { useActivePipVideo } from "@/lib/videoPipStore";
import { extractLunoAssetPath } from "@/lib/urlUtils";

export const videoLocalCache = new Map<string, string>();
const MAX_VIDEO_CACHE = 60;
const origVideoSet = videoLocalCache.set.bind(videoLocalCache);
const origVideoDelete = videoLocalCache.delete.bind(videoLocalCache);

// Shared in-flight resolution promises to prevent multiple instances from racing and reading the disk simultaneously
const pendingVideoResolutions = new Map<string, Promise<string | null>>();

function isBlobUrlReferencedInDom(url: string): boolean {
  if (typeof document === "undefined" || !url.startsWith("blob:")) return false;
  const mediaElements = document.querySelectorAll("video, audio");
  for (let i = 0; i < mediaElements.length; i++) {
    const el = mediaElements[i] as HTMLMediaElement;
    if (el.src === url || el.currentSrc === url) return true;
  }
  return false;
}

videoLocalCache.set = function (key: string, value: string) {
  const existing = videoLocalCache.get(key);
  if (existing && existing !== value && existing.startsWith("blob:")) {
    let stillReferenced = false;
    for (const [k, v] of videoLocalCache.entries()) {
      if (k !== key && v === existing) {
        stillReferenced = true;
        break;
      }
    }
    if (!stillReferenced && !isBlobUrlReferencedInDom(existing)) {
      try { URL.revokeObjectURL(existing); } catch { /* ignore */ }
    }
  }
  if (videoLocalCache.size >= MAX_VIDEO_CACHE && !videoLocalCache.has(key)) {
    const oldestKey = videoLocalCache.keys().next().value;
    if (oldestKey) {
      const oldVal = videoLocalCache.get(oldestKey);
      origVideoDelete(oldestKey);
      if (oldVal && oldVal.startsWith("blob:") && oldVal !== value) {
        let stillReferenced = false;
        for (const v of videoLocalCache.values()) {
          if (v === oldVal) {
            stillReferenced = true;
            break;
          }
        }
        if (!stillReferenced && !isBlobUrlReferencedInDom(oldVal)) {
          try { URL.revokeObjectURL(oldVal); } catch { /* ignore */ }
        }
      }
    }
  }
  return origVideoSet(key, value);
};

videoLocalCache.delete = function (key: string) {
  const existing = videoLocalCache.get(key);
  const res = origVideoDelete(key);
  if (existing && existing.startsWith("blob:")) {
    let stillReferenced = false;
    for (const v of videoLocalCache.values()) {
      if (v === existing) {
        stillReferenced = true;
        break;
      }
    }
    if (!stillReferenced && !isBlobUrlReferencedInDom(existing)) {
      try { URL.revokeObjectURL(existing); } catch { /* ignore */ }
    }
  }
  return res;
};

export function getVideoMimeType(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() || "mp4";
  if (ext === "webm") return "video/webm";
  if (ext === "mov") return "video/quicktime";
  if (ext === "ogg" || ext === "ogv") return "video/ogg";
  if (ext === "mkv") return "video/x-matroska";
  if (ext === "avi") return "video/x-msvideo";
  return "video/mp4";
}

export function sanitizeVideoRelPath(raw: string): string {
  if (!raw) return "";
  let clean = raw.trim();
  if (clean.startsWith("luno-asset://")) {
    clean = extractLunoAssetPath(clean);
  }
  try {
    clean = decodeURIComponent(clean);
  } catch { /* ignore */ }
  while (clean.startsWith("../") || clean.startsWith("./")) {
    clean = clean.replace(/^(\.\.\/|\.\/)/, "");
  }
  return clean;
}

function getInitialCachedVideoSrc(src?: string, dataRelativeSrc?: string): string | null {
  if (src && /^(https?:|data:|blob:)/i.test(src)) return null;
  const rawCandidate = (!/^(https?:|data:|blob:)/i.test(src || "") ? src : null) || dataRelativeSrc;
  if (!rawCandidate) return null;
  const cleanRel = sanitizeVideoRelPath(rawCandidate);
  if (!cleanRel || /^(https?:|data:)/i.test(cleanRel)) return null;
  const cached = videoLocalCache.get(cleanRel);
  return cached && !cached.startsWith("luno-asset:") ? cached : null;
}

const VideoNodeViewComponent: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  selected,
  deleteNode,
  editor,
  getPos,
}) => {
  const { t } = useTranslation();
  const { src, title, width, textAlign, "data-relative-src": dataRelativeSrc } = node.attrs;
  const fileName = (dataRelativeSrc || src || "").split("/").pop()?.split("\\").pop();
  const displayTitle = title || (fileName && !fileName.startsWith("blob:") && !fileName.startsWith("data:") ? decodeURIComponent(fileName) : undefined);
  const currentTabId = typeof localStorage !== "undefined" ? localStorage.getItem("notes-app-active-tab") || undefined : undefined;
  const activePip = useActivePipVideo();

  const instanceIdRef = useRef<string | null>(null);
  if (!instanceIdRef.current) {
    instanceIdRef.current = `vnode_${Math.random().toString(36).slice(2, 9)}_${Date.now()}`;
  }
  const instanceId = instanceIdRef.current;

  const containerRef = useRef<HTMLDivElement | null>(null);

  const [hasError, setHasError] = useState(false);
  const [localResolvedSrc, setLocalResolvedSrc] = useState<string | null>(() =>
    getInitialCachedVideoSrc(src, dataRelativeSrc)
  );
  const [isResolvingLocal, setIsResolvingLocal] = useState<boolean>(() => {
    if (src && /^(https?:|data:|blob:)/i.test(src)) return false;
    const rawCandidate = (!/^(https?:|data:|blob:)/i.test(src) ? src : null) || dataRelativeSrc;
    if (!rawCandidate) return false;
    const cleanRel = sanitizeVideoRelPath(rawCandidate);
    if (!cleanRel || /^(https?:|data:)/i.test(cleanRel)) return false;
    const cached = videoLocalCache.get(cleanRel);
    return !(cached && !cached.startsWith("luno-asset:"));
  });
  const [isResizing, setIsResizing] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [currentWidth, setCurrentWidth] = useState<number | null>(() => {
    if (typeof width === "number") return width;
    if (typeof width === "string") {
      const parsed = parseInt(width, 10);
      return isNaN(parsed) ? null : parsed;
    }
    return null;
  });

  useEffect(() => {
    setHasError(false);
  }, [src]);

  useEffect(() => {
    // If src is already a valid blob:, data:, or http(s): URL
    if (src && /^(https?:|data:|blob:)/i.test(src)) {
      setLocalResolvedSrc(null);
      setIsResolvingLocal(false);
      return;
    }

    const rawCandidate = (!/^(https?:|data:|blob:)/i.test(src) ? src : null) || dataRelativeSrc;
    if (!rawCandidate) {
      setLocalResolvedSrc(null);
      setIsResolvingLocal(false);
      return;
    }

    const cleanRel = sanitizeVideoRelPath(rawCandidate);
    if (!cleanRel || /^(https?:|data:)/i.test(cleanRel)) {
      setLocalResolvedSrc(null);
      setIsResolvingLocal(false);
      return;
    }

    const cached = videoLocalCache.get(cleanRel);
    if (cached && !cached.startsWith("luno-asset:")) {
      setLocalResolvedSrc(cached);
      setHasError(false);
      setIsResolvingLocal(false);
      return;
    }

    let isCancelled = false;
    setIsResolvingLocal(true);
    const resolveLocal = async () => {
      try {
        const inFlight = pendingVideoResolutions.get(cleanRel);
        if (inFlight) {
          const res = await inFlight;
          if (!isCancelled) {
            if (res) {
              setLocalResolvedSrc(res);
              setHasError(false);
            } else {
              setHasError(true);
            }
            setIsResolvingLocal(false);
          }
          return;
        }

        const task = (async (): Promise<string | null> => {
          const electronAPI = (window as unknown as { electronAPI?: Record<string, any> }).electronAPI;
          if (electronAPI?.getSavedWorkspace && (electronAPI?.readFileBuffer || electronAPI?.readImageDataUrl || electronAPI?.readFileBase64)) {
            const saved = await electronAPI.getSavedWorkspace();
            const workspacePath = saved?.folderPath || saved?.path;
            if (workspacePath) {
              const isAbsolute = /^[a-zA-Z]:[\\/]/.test(cleanRel) || cleanRel.startsWith("/");
              const fullPath = isAbsolute ? cleanRel : `${workspacePath}/${cleanRel}`;

              const cachedByFull = videoLocalCache.get(fullPath);
              if (cachedByFull && !cachedByFull.startsWith("luno-asset:")) {
                return cachedByFull;
              }

              // 1. Preferred: High performance binary buffer directly to Blob URL
              if (electronAPI.readFileBuffer) {
                try {
                  const buf = await electronAPI.readFileBuffer(fullPath);
                  if (buf && buf.byteLength > 0) {
                    const mime = getVideoMimeType(cleanRel);
                    const blob = new Blob([buf], { type: mime });
                    const blobUrl = URL.createObjectURL(blob);
                    videoLocalCache.set(cleanRel, blobUrl);
                    videoLocalCache.set(fullPath, blobUrl);
                    return blobUrl;
                  }
                } catch (bufErr) {
                  console.warn("electronAPI.readFileBuffer failed, trying fallback:", bufErr);
                }
              }

              // 2. Fallback: readImageDataUrl
              let dataUrl = electronAPI.readImageDataUrl ? await electronAPI.readImageDataUrl(fullPath) : null;
              if (!dataUrl && electronAPI.readFileBase64) {
                const b64 = await electronAPI.readFileBase64(fullPath);
                if (b64) {
                  const mime = getVideoMimeType(cleanRel);
                  dataUrl = `data:${mime};base64,${b64}`;
                }
              }

              if (dataUrl) {
                const blobUrl = await asyncDataUrlToBlobUrl(dataUrl);
                videoLocalCache.set(cleanRel, blobUrl);
                videoLocalCache.set(fullPath, blobUrl);
                return blobUrl;
              }
            }
          }
          return null;
        })();

        pendingVideoResolutions.set(cleanRel, task);
        const resolved = await task;
        pendingVideoResolutions.delete(cleanRel);

        if (!isCancelled && resolved) {
          setLocalResolvedSrc(resolved);
          setHasError(false);
          setIsResolvingLocal(false);
          return;
        }
      } catch (err) {
        console.warn("Failed to resolve local video in VideoNodeView:", err);
      } finally {
        pendingVideoResolutions.delete(cleanRel);
      }
      if (!isCancelled) {
        setIsResolvingLocal(false);
        setHasError(true);
      }
    };

    void resolveLocal();
    return () => {
      isCancelled = true;
    };
  }, [src, dataRelativeSrc]);

  // Sync internal state when node width changes externally
  useEffect(() => {
    if (!isResizing) {
      if (typeof width === "number") {
        setCurrentWidth(width);
      } else if (typeof width === "string") {
        const parsed = parseInt(width, 10);
        setCurrentWidth(isNaN(parsed) ? null : parsed);
      } else {
        setCurrentWidth(null);
      }
    }
  }, [width, isResizing]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();

      const containerEl = containerRef.current;
      if (!containerEl) return;

      const startX = e.clientX;
      const initialWidth = containerEl.getBoundingClientRect().width;
      setIsResizing(true);

      const onPointerMove = (moveEvent: PointerEvent) => {
        moveEvent.preventDefault();
        const deltaX = moveEvent.clientX - startX;
        const newWidth = Math.max(160, Math.round(initialWidth + deltaX));
        setCurrentWidth(newWidth);
      };

      const onPointerUp = (upEvent: PointerEvent) => {
        upEvent.preventDefault();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        setIsResizing(false);

        const deltaX = upEvent.clientX - startX;
        const finalWidth = Math.max(160, Math.round(initialWidth + deltaX));
        setCurrentWidth(finalWidth);
        updateAttributes({ width: finalWidth });
      };

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    },
    [updateAttributes]
  );

  const handleResetSize = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setCurrentWidth(null);
      updateAttributes({ width: null });
    },
    [updateAttributes]
  );

  const displaySrc = localResolvedSrc || src;
  const isThisVideoInPip = Boolean(
    activePip &&
      (activePip.instanceId ? activePip.instanceId === instanceId : activePip.src === (localResolvedSrc || src))
  );

  const handlePlayerError = useCallback(async () => {
    console.warn("VideoPlayer error loading displaySrc:", displaySrc);
    const target = dataRelativeSrc || (!/^(https?:|data:)/i.test(src) ? src : null);
    if (target) {
      const cleanRel = sanitizeVideoRelPath(target);
      if (cleanRel) {
        // If the cache currently has a valid blobUrl different from displaySrc, try it first
        const currentCached = videoLocalCache.get(cleanRel);
        if (currentCached && currentCached !== displaySrc) {
          setLocalResolvedSrc(currentCached);
          setHasError(false);
          return;
        }

        const electronAPI = (window as unknown as { electronAPI?: Record<string, any> }).electronAPI;
        if (electronAPI?.getSavedWorkspace && (electronAPI?.readFileBuffer || electronAPI?.readImageDataUrl || electronAPI?.readFileBase64)) {
          try {
            const saved = await electronAPI.getSavedWorkspace();
            const workspacePath = saved?.folderPath || saved?.path;
            if (workspacePath) {
              const isAbsolute = /^[a-zA-Z]:[\\/]/.test(cleanRel) || cleanRel.startsWith("/");
              const fullPath = isAbsolute ? cleanRel : `${workspacePath}/${cleanRel}`;

              let recoveredBlobUrl: string | null = null;
              if (electronAPI.readFileBuffer) {
                try {
                  const buf = await electronAPI.readFileBuffer(fullPath);
                  if (buf && buf.byteLength > 0) {
                    const mime = getVideoMimeType(cleanRel);
                    recoveredBlobUrl = URL.createObjectURL(new Blob([buf], { type: mime }));
                  }
                } catch { /* ignore */ }
              }
              if (!recoveredBlobUrl && electronAPI.readImageDataUrl) {
                const dUrl = await electronAPI.readImageDataUrl(fullPath);
                if (dUrl) recoveredBlobUrl = await asyncDataUrlToBlobUrl(dUrl);
              }
              if (!recoveredBlobUrl && electronAPI.readFileBase64) {
                const b64 = await electronAPI.readFileBase64(fullPath);
                if (b64) {
                  const mime = getVideoMimeType(cleanRel);
                  recoveredBlobUrl = await asyncDataUrlToBlobUrl(`data:${mime};base64,${b64}`);
                }
              }

              if (recoveredBlobUrl) {
                videoLocalCache.set(cleanRel, recoveredBlobUrl);
                videoLocalCache.set(fullPath, recoveredBlobUrl);
                setLocalResolvedSrc(recoveredBlobUrl);
                setHasError(false);
                return;
              }
            }
          } catch (e) {
            console.warn("Player error recovery disk read failed:", e);
          }
        }
      }
    }

    setHasError(true);
  }, [dataRelativeSrc, src, displaySrc]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (editor && typeof getPos === "function") {
      const pos = getPos();
      if (typeof pos === "number") {
        editor.chain().setNodeSelection(pos).run();
      }
    }
  }, [editor, getPos]);

  if (hasError) {
    return (
      <NodeViewWrapper
        as="div"
        className="my-2 inline-flex max-w-full clear-both select-none align-middle"
        contentEditable={false}
        style={{ textAlign: textAlign || undefined }}
      >
        <ContextMenu>
          <ContextMenuTrigger asChild onContextMenu={handleContextMenu}>
            <div
              style={{ fontFamily: "var(--app-font-family, sans-serif)" }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-border/80 bg-muted/40 text-muted-foreground text-xs select-none max-w-full transition-all duration-150 ${
              selected ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""
            }`}>
              <VideoOff className="w-3.5 h-3.5 opacity-60 shrink-0" />
              <span className="truncate max-w-[280px]">
                {displayTitle || fileName || t("editor.videoLoadError")}
              </span>
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent className="w-56 rounded-xl">
            <ContextMenuItem
              onClick={() => {
                const target = dataRelativeSrc || src;
                if (target) {
                  void copyTextToClipboard(target, t("editor.copiedVideoPath"));
                }
              }}
              className="gap-2.5"
            >
              <LinkIcon className="h-4 w-4" />
              <span>{t("editor.copyVideoPath")}</span>
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem
              onClick={() => deleteNode?.()}
              variant="destructive"
              className="gap-2.5 text-destructive focus:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t("editor.deleteVideo")}</span>
              <ContextMenuShortcut>Del</ContextMenuShortcut>
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </NodeViewWrapper>
    );
  }

  if (isAudioMedia(dataRelativeSrc || src || "")) {
    return (
      <NodeViewWrapper
        as="div"
        className="my-3 block w-full max-w-full clear-both select-none leading-none group/audio"
        contentEditable={false}
        style={{ textAlign: textAlign || undefined }}
      >
        <div className="block w-full max-w-full" onContextMenu={handleContextMenu}>
          <AudioPlayer
            src={displaySrc}
            title={displayTitle}
            dataRelativeSrc={dataRelativeSrc}
            onDelete={deleteNode}
          />
        </div>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      as="div"
      className="my-3 block max-w-full clear-both select-none leading-none group/video"
      contentEditable={false}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        transform: "translateZ(0)",
        textAlign: textAlign || undefined,
      }}
    >
      <div
        ref={containerRef}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`relative inline-block max-w-full rounded-xl overflow-hidden align-middle transition-all duration-150 ${
          selected ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""
        } ${isResizing ? "select-none" : ""}`}
        style={{
          width: currentWidth ? `${currentWidth}px` : "fit-content",
          maxWidth: "100%",
        }}
      >
        <VideoPlayer
          src={isResolvingLocal ? "" : displaySrc}
          title={displayTitle}
          noteId={currentTabId}
          instanceId={instanceId}
          width={currentWidth}
          isLoading={isResolvingLocal}
          dataRelativeSrc={dataRelativeSrc}
          onDelete={deleteNode}
          onResetSize={handleResetSize}
          onViewFull={() => {
            containerRef.current?.querySelector("video")?.pause();
            setIsPreviewOpen(true);
          }}
          onError={handlePlayerError}
        />

        {/* Floating Width Indicator while resizing */}
        {isResizing && currentWidth && (
          <div
            style={{ fontFamily: "var(--app-font-family, sans-serif)" }}
            className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-background/90 text-foreground border border-border text-[11px] font-semibold shadow-sm backdrop-blur-sm z-30 pointer-events-none"
          >
            {currentWidth}px
          </div>
        )}

        {/* Hover Action Bar: Top Right */}
        {(isHovered || selected) && !isResizing && !isThisVideoInPip && (
          <div className="absolute top-2 right-2 flex items-center gap-1.5 z-30 animate-in fade-in-0 duration-150">
            {/* Fullscreen Lightbox Preview Button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    containerRef.current?.querySelector("video")?.pause();
                    setIsPreviewOpen(true);
                  }}
                  className="p-1.5 rounded-lg bg-background/90 text-muted-foreground hover:text-foreground border border-border/80 shadow-sm backdrop-blur-sm transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">
                {t("editor.videoViewFull")}
              </TooltipContent>
            </Tooltip>

            {/* Reset Size Button (Shown if resized) */}
            {currentWidth && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handleResetSize}
                    className="p-1.5 rounded-lg bg-background/90 text-muted-foreground hover:text-foreground border border-border/80 shadow-sm backdrop-blur-sm transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  {t("editor.videoResetSize")}
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        )}

        {/* Resize Handle: Bottom Right */}
        {(isHovered || selected || isResizing) && (
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                onPointerDown={handlePointerDown}
                className={`absolute bottom-2 right-2 w-5 h-5 flex items-center justify-center rounded bg-background/90 text-muted-foreground hover:text-foreground border border-border shadow-sm cursor-nwse-resize z-40 backdrop-blur-sm transition-transform ${
                  isResizing ? "scale-110 text-primary border-primary" : "hover:scale-105"
                }`}
              >
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-3 h-3"
                >
                  <path d="M5 13h6a2 2 0 0 0 2-2V5" />
                </svg>
              </div>
            </TooltipTrigger>
            <TooltipContent side="top">
              {t("editor.videoResizeTooltip")}
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Full-Screen Video Lightbox Preview Modal */}
      <MediaLightbox
        open={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        ariaLabel={displayTitle || t("editor.videoCloseFull")}
        closeTooltip={`${t("editor.videoCloseFull")} (Esc)`}
      >
        <VideoPlayer
          src={isResolvingLocal ? "" : displaySrc}
          title={displayTitle}
          noteId={currentTabId}
          autoPlay
          isLoading={isResolvingLocal}
          className="max-w-full max-h-[88vh]"
          onError={handlePlayerError}
        />
      </MediaLightbox>
    </NodeViewWrapper>
  );
};

export const VideoNodeView = React.memo(VideoNodeViewComponent, (prevProps, nextProps) => {
  return (
    prevProps.node.attrs.src === nextProps.node.attrs.src &&
    prevProps.node.attrs.title === nextProps.node.attrs.title &&
    prevProps.node.attrs.width === nextProps.node.attrs.width &&
    prevProps.node.attrs.textAlign === nextProps.node.attrs.textAlign &&
    prevProps.node.attrs["data-relative-src"] === nextProps.node.attrs["data-relative-src"] &&
    prevProps.selected === nextProps.selected
  );
});

export default VideoNodeView;
