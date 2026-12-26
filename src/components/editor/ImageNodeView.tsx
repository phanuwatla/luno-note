import React, { useState, useRef, useEffect, useCallback } from "react";
import { MediaLightbox } from "@/components/shared/MediaLightbox";
import { NodeViewWrapper, NodeViewProps } from "@tiptap/react";
import { Maximize2, RotateCcw, X, ImageOff, Pencil, Copy, Scissors, Trash2, ExternalLink, FolderOpen, Download, Link as LinkIcon, FileText, Folder } from "@/components/shared/AppIcon";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
} from "@/components/ui/context-menu";
import {
  copyImageToClipboard,
  copyTextToClipboard,
  copyMediaPath,
  openMediaFileInSystemApp,
  revealMediaFileInFolder,
  downloadMediaFile,
} from "./mediaContextMenuUtils";
import { useTranslation } from "@/hooks/useTranslation";
import { QrCodeDialog, type QrCodeData } from "@/components/QrCodeDialog";
import { detectQrCodeText, generateQrCodeDataUrl } from "@/lib/qrCode";
import { extractLunoAssetPath } from "@/lib/urlUtils";
import { getImageFromIndexedDb } from "@/lib/imageStore";
import { isKnownStickerCdnUrl } from "@/lib/stickerCatalog";
import {
  getMemoryCachedStickerUrl,
  getSyncIconifyPackStickerBlobUrl,
  resolveCachedStickerUrl,
} from "@/lib/stickerStore";

// Global in-memory cache for resolved local image Data URLs to avoid repetitive disk reads and IPC calls
export const imageLocalCache = new Map<string, string>();
const MAX_IMAGE_CACHE = 150;
const origImageSet = imageLocalCache.set.bind(imageLocalCache);
const origImageDelete = imageLocalCache.delete.bind(imageLocalCache);

imageLocalCache.set = function (key: string, value: string) {
  const existing = imageLocalCache.get(key);
  if (existing && existing !== value && existing.startsWith("blob:")) {
    let stillReferenced = false;
    for (const [k, v] of imageLocalCache.entries()) {
      if (k !== key && v === existing) {
        stillReferenced = true;
        break;
      }
    }
    if (!stillReferenced) {
      try { URL.revokeObjectURL(existing); } catch { /* ignore */ }
    }
  }
  if (imageLocalCache.size >= MAX_IMAGE_CACHE && !imageLocalCache.has(key)) {
    const oldestKey = imageLocalCache.keys().next().value;
    if (oldestKey) {
      const oldVal = imageLocalCache.get(oldestKey);
      origImageDelete(oldestKey);
      if (oldVal && oldVal.startsWith("blob:") && oldVal !== value) {
        let stillReferenced = false;
        for (const v of imageLocalCache.values()) {
          if (v === oldVal) {
            stillReferenced = true;
            break;
          }
        }
        if (!stillReferenced) {
          try { URL.revokeObjectURL(oldVal); } catch { /* ignore */ }
        }
      }
    }
  }
  return origImageSet(key, value);
};

imageLocalCache.delete = function (key: string) {
  const existing = imageLocalCache.get(key);
  const res = origImageDelete(key);
  if (existing && existing.startsWith("blob:")) {
    let stillReferenced = false;
    for (const v of imageLocalCache.values()) {
      if (v === existing) {
        stillReferenced = true;
        break;
      }
    }
    if (!stillReferenced) {
      try { URL.revokeObjectURL(existing); } catch { /* ignore */ }
    }
  }
  return res;
};

export function dataUrlToBlobUrl(dataUrl: string): string {
  if (!dataUrl || !dataUrl.startsWith("data:")) return dataUrl;
  try {
    const parts = dataUrl.split(",");
    if (parts.length !== 2) return dataUrl;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
    const byteString = atob(parts[1]);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    const blob = new Blob([ab], { type: mime });
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      return URL.createObjectURL(blob);
    }
    return dataUrl;
  } catch {
    return dataUrl;
  }
}

export async function asyncDataUrlToBlobUrl(dataUrl: string): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith("data:")) return dataUrl;
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      return URL.createObjectURL(blob);
    }
    return dataUrl;
  } catch {
    return dataUrlToBlobUrl(dataUrl);
  }
}

const ImageNodeViewComponent: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  selected,
  deleteNode,
  editor,
  getPos,
}) => {
  const { t } = useTranslation();
  const {
    src,
    alt,
    title,
    width,
    "data-relative-src": dataRelativeSrc,
    "data-qr-code": dataQrCode,
    "data-qr-text": dataQrText,
    "data-qr-color": dataQrColor,
    "data-qr-bg": dataQrBg,
    "data-qr-level": dataQrLevel,
    "data-sticker": dataSticker,
  } = node.attrs;

  const isSticker = Boolean(dataSticker === "true" || dataSticker === true);

  const isQrCode = Boolean(
    !isSticker && (
      dataQrCode === "true" ||
      dataQrCode === true ||
      alt === "QR Code" ||
      alt?.toLowerCase()?.startsWith("qr code") ||
      title === "QR Code" ||
      (typeof src === "string" && src.includes("qrcode"))
    )
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [hasError, setHasError] = useState(false);
  const [localResolvedSrc, setLocalResolvedSrc] = useState<string | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isQrDialogOpen, setIsQrDialogOpen] = useState(false);
  const [currentWidth, setCurrentWidth] = useState<number | null>(() => {
    if (typeof width === "number") return width;
    if (typeof width === "string") {
      const parsed = parseInt(width, 10);
      return isNaN(parsed) ? null : parsed;
    }
    return null;
  });

  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  // Auto-detect QR text from image if missing (e.g. legacy notes, title attribute or external imports)
  useEffect(() => {
    if (isQrCode && !dataQrText) {
      if (title && title !== "QR Code" && !title.startsWith("data:")) {
        updateAttributes({
          "data-qr-code": "true",
          "data-qr-text": title,
        });
        return;
      }
      let isCancelled = false;
      const targetSrc = localResolvedSrc || src;
      if (targetSrc) {
        detectQrCodeText(targetSrc).then((detected) => {
          if (!isCancelled && detected) {
            updateAttributes({
              "data-qr-code": "true",
              "data-qr-text": detected,
            });
          }
        });
      }
      return () => {
        isCancelled = true;
      };
    }
  }, [isQrCode, dataQrText, title, localResolvedSrc, src, updateAttributes]);

  // Auto-migrate legacy in-file Base64 QR code to attachments/ file so Markdown stays clean and Obsidian can render it
  useEffect(() => {
    if (isQrCode && src && src.startsWith("data:image/") && !dataRelativeSrc) {
      let isCancelled = false;
      const migrateBase64Qr = async () => {
        try {
          const cleanSlug = (dataQrText || "qrcode")
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//i, "")
            .replace(/[^a-zA-Z0-9_-]+/g, "_")
            .slice(0, 30)
            .replace(/^_+|_+$/g, "") || "code";
          const timeTag = Date.now().toString().slice(-6);
          const targetFileName = `qrcode_${cleanSlug}_${timeTag}.png`;
          const targetRel = `attachments/${targetFileName}`;

          const electronAPI = (window as unknown as { electronAPI?: Record<string, any> }).electronAPI;
          if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileBase64) {
            const saved = await electronAPI.getSavedWorkspace();
            const workspacePath = saved?.folderPath || saved?.path;
            if (workspacePath) {
              const fullAttachmentPath = `${workspacePath}/${targetRel}`;
              const rawBase64 = src.includes("base64,") ? src.split("base64,")[1] : src;
              if (rawBase64) {
                await electronAPI.writeFileBase64({ fullPath: fullAttachmentPath, base64: rawBase64 });
              }
              const blobUrl = dataUrlToBlobUrl(src);
              imageLocalCache.set(targetRel, blobUrl);
              imageLocalCache.set(fullAttachmentPath, blobUrl);
              if (!isCancelled) {
                setLocalResolvedSrc(blobUrl);
                updateAttributes({
                  src: blobUrl,
                  "data-relative-src": targetRel,
                });
              }
              return;
            }
          }

          // Web File System Access API
          const globalRootDir = (window as any).__luno_rootDirHandle;
          if (globalRootDir && typeof globalRootDir.getDirectoryHandle === "function") {
            const attachmentsDir = await globalRootDir.getDirectoryHandle("attachments", { create: true });
            const fileHandle = await attachmentsDir.getFileHandle(targetFileName, { create: true });
            const writable = await fileHandle.createWritable();
            const res = await fetch(src);
            const blob = await res.blob();
            await writable.write(blob);
            await writable.close();

            const blobUrl = URL.createObjectURL(blob);
            imageLocalCache.set(targetRel, blobUrl);
            if (!isCancelled) {
              setLocalResolvedSrc(blobUrl);
              updateAttributes({
                src: blobUrl,
                "data-relative-src": targetRel,
              });
            }
          }
        } catch (err) {
          console.warn("Failed to auto-migrate base64 QR code:", err);
        }
      };
      void migrateBase64Qr();
      return () => {
        isCancelled = true;
      };
    }
  }, [isQrCode, src, dataRelativeSrc, dataQrText, updateAttributes]);

  // Automatically resolve relative attachment paths from disk (essential for packaged production app)
  useEffect(() => {
    let isCancelled = false;

    // If src is an HTTPS sticker URL, resolve from offline-first IndexedDB sticker cache
    if (src && /^https:\/\//i.test(src) && (isSticker || isKnownStickerCdnUrl(src))) {
      const syncCached =
        getSyncIconifyPackStickerBlobUrl(src) || getMemoryCachedStickerUrl(src);
      if (syncCached) {
        setLocalResolvedSrc(syncCached);
        setHasError(false);
        return;
      }
      void resolveCachedStickerUrl(src).then((resolved) => {
        if (!isCancelled && resolved) {
          setLocalResolvedSrc(resolved);
          setHasError(false);
        }
      });
      return () => {
        isCancelled = true;
      };
    }

    // If src is already a valid loaded image (blob:, data:, https:), no disk reading is needed!
    if (src && /^(https?:|data:|blob:)/i.test(src)) {
      setLocalResolvedSrc(null);
      return;
    }

    const effectiveSrc = (!/^(https?:|data:|blob:)/i.test(src) ? src : null) || dataRelativeSrc;

    if (!effectiveSrc || /^(https?:|data:)/i.test(effectiveSrc)) {
      setLocalResolvedSrc(null);
      return;
    }

    let cleanRel = decodeURIComponent(effectiveSrc);
    while (cleanRel.startsWith("../") || cleanRel.startsWith("./")) {
      cleanRel = cleanRel.replace(/^(\.\.\/|\.\/)/, "");
    }

    const altCleanRel = cleanRel.startsWith("attachments/")
      ? cleanRel.replace(/^attachments\//, "attachment/")
      : cleanRel.startsWith("attachment/")
      ? cleanRel.replace(/^attachment\//, "attachments/")
      : undefined;

    // Fast check in memory cache
    const cached = imageLocalCache.get(cleanRel) || (altCleanRel ? imageLocalCache.get(altCleanRel) : undefined);
    if (cached) {
      setLocalResolvedSrc(cached);
      setHasError(false);
      return;
    }

    const resolveLocal = async () => {
      try {
        const electronAPI = window.electronAPI;
        if (electronAPI?.getSavedWorkspace && electronAPI?.readImageDataUrl) {
          const saved = await electronAPI.getSavedWorkspace();
          if (saved?.folderPath) {
            const normClean = cleanRel.replace(/\\/g, "/");
            const fullPath = `${saved.folderPath}/${normClean}`.replace(/\\/g, "/");
            const cachedByFull = imageLocalCache.get(fullPath);
            if (cachedByFull) {
              if (!isCancelled) {
                setLocalResolvedSrc(cachedByFull);
                setHasError(false);
              }
              return;
            }

            let dataUrl = await electronAPI.readImageDataUrl(fullPath);
            if (!dataUrl) {
              if (fullPath.includes("/attachment/")) {
                dataUrl = await electronAPI.readImageDataUrl(fullPath.replace("/attachment/", "/attachments/"));
              } else if (fullPath.includes("/attachments/")) {
                dataUrl = await electronAPI.readImageDataUrl(fullPath.replace("/attachments/", "/attachment/"));
              }
            }
            if (!isCancelled && dataUrl) {
              const blobUrl = dataUrlToBlobUrl(dataUrl);
              imageLocalCache.set(cleanRel, blobUrl);
              if (altCleanRel) imageLocalCache.set(altCleanRel, blobUrl);
              imageLocalCache.set(fullPath, blobUrl);
              setLocalResolvedSrc(blobUrl);
              setHasError(false);
              return;
            }
          }
        }

        // Web File System Access API
        const globalRootDir = (window as any).__luno_rootDirHandle;
        if (globalRootDir && typeof globalRootDir.getDirectoryHandle === "function") {
          let targetDir = globalRootDir;
          const segments = cleanRel.split("/").filter(Boolean);
          const fileName = segments.pop();
          if (fileName) {
            for (const seg of segments) {
              try {
                targetDir = await targetDir.getDirectoryHandle(seg, { create: false });
              } catch {
                if (seg.toLowerCase() === "attachment") {
                  try {
                    targetDir = await targetDir.getDirectoryHandle("attachments", { create: false });
                  } catch { /* ignore */ }
                } else if (seg.toLowerCase() === "attachments") {
                  try {
                    targetDir = await targetDir.getDirectoryHandle("attachment", { create: false });
                  } catch { /* ignore */ }
                }
              }
            }
            try {
              const fileHandle = await targetDir.getFileHandle(fileName, { create: false });
              const file = await fileHandle.getFile();
              const blobUrl = URL.createObjectURL(file);
              imageLocalCache.set(cleanRel, blobUrl);
              if (altCleanRel) imageLocalCache.set(altCleanRel, blobUrl);
              if (!isCancelled) {
                setLocalResolvedSrc(blobUrl);
                setHasError(false);
              }
              return;
            } catch { /* ignore */ }
          }
        }

        // IndexedDB image fallback (essential for custom stickers and web-only attachments)
        try {
          const cachedBlob =
            (await getImageFromIndexedDb(cleanRel)) ||
            (altCleanRel ? await getImageFromIndexedDb(altCleanRel) : null);
          if (cachedBlob && !isCancelled) {
            const blobUrl = URL.createObjectURL(cachedBlob);
            imageLocalCache.set(cleanRel, blobUrl);
            if (altCleanRel) imageLocalCache.set(altCleanRel, blobUrl);
            setLocalResolvedSrc(blobUrl);
            setHasError(false);
            return;
          }
        } catch { /* ignore */ }

        // Dynamic QR code fallback if file is not found on disk
        if (isQrCode && (dataQrText || (title && title !== "QR Code" && !title.startsWith("data:")))) {
          try {
            const qrTextToUse = dataQrText || title;
            const generatedUrl = await generateQrCodeDataUrl(qrTextToUse);
            if (generatedUrl && !isCancelled) {
              imageLocalCache.set(cleanRel, generatedUrl);
              setLocalResolvedSrc(generatedUrl);
              setHasError(false);
              return;
            }
          } catch { /* ignore */ }
        }
      } catch (err) {
        console.warn("Failed to resolve local attachment in ImageNodeView:", err);
      }
    };

    resolveLocal();
    return () => {
      isCancelled = true;
    };
  }, [src, dataRelativeSrc]);

  // Sync internal state when node width changes externally (e.g. undo/redo)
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

      const imgEl = imgRef.current;
      if (!imgEl) return;

      const startX = e.clientX;
      const initialWidth = imgEl.getBoundingClientRect().width;
      setIsResizing(true);

      const minWidth = isSticker ? 36 : 60;

      const onPointerMove = (moveEvent: PointerEvent) => {
        moveEvent.preventDefault();
        const deltaX = moveEvent.clientX - startX;
        const newWidth = Math.max(minWidth, Math.round(initialWidth + deltaX));
        setCurrentWidth(newWidth);
      };

      const onPointerUp = (upEvent: PointerEvent) => {
        upEvent.preventDefault();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        setIsResizing(false);

        const deltaX = upEvent.clientX - startX;
        const finalWidth = Math.max(minWidth, Math.round(initialWidth + deltaX));
        setCurrentWidth(finalWidth);
        updateAttributes({ width: finalWidth });
      };

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    },
    [isSticker, updateAttributes]
  );

  const handleResetSize = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const defaultWidth = isSticker ? 96 : null;
      setCurrentWidth(defaultWidth);
      updateAttributes({ width: defaultWidth });
    },
    [isSticker, updateAttributes]
  );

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
      >
        <ContextMenu>
          <ContextMenuTrigger asChild onContextMenu={handleContextMenu}>
            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-border/80 bg-muted/40 text-muted-foreground text-xs select-none max-w-full transition-all duration-150 ${
              selected ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""
            }`}>
              <ImageOff className="w-3.5 h-3.5 opacity-60 shrink-0" />
              <span className="truncate max-w-[280px]">
                {alt || title || t("editor.imageLoadError")}
              </span>
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent className="w-56 rounded-xl">
            <ContextMenuItem
              onClick={() => {
                const target = dataRelativeSrc || src;
                if (target) {
                  void copyTextToClipboard(target, t("editor.copiedImagePath"));
                }
              }}
              className="gap-2.5"
            >
              <LinkIcon className="h-4 w-4" />
              <span>{t("editor.copyImagePath")}</span>
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem
              onClick={() => deleteNode?.()}
              variant="destructive"
              className="gap-2.5 text-destructive focus:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t("editor.deleteImage")}</span>
              <ContextMenuShortcut>Del</ContextMenuShortcut>
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </NodeViewWrapper>
    );
  }

  const displaySrc = localResolvedSrc || src;

  return (
    <NodeViewWrapper
      as="div"
      className={
        isSticker
          ? "my-1.5 inline-block max-w-full select-none leading-none align-middle"
          : "my-3 block max-w-full clear-both select-none leading-none"
      }
      contentEditable={false}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        transform: "translateZ(0)",
      }}
    >
      <ContextMenu>
        <ContextMenuTrigger asChild onContextMenu={handleContextMenu}>
          <div
            ref={containerRef}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            className={`relative inline-block max-w-full align-middle transition-all duration-150 ${
              isSticker
                ? `rounded-lg ${
                    selected
                      ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                      : isHovered
                      ? "ring-1 ring-border/70"
                      : ""
                  }`
                : `rounded-xl overflow-hidden ${
                    selected ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""
                  }`
            } ${isResizing ? "select-none" : ""}`}
            style={{
              width: currentWidth ? `${currentWidth}px` : isSticker ? "96px" : "fit-content",
              maxWidth: "100%",
            }}
          >
            {(() => {
              const imgElement = (
                <img
                  ref={imgRef}
                  src={displaySrc}
                  alt={alt || ""}
                  data-relative-src={dataRelativeSrc || undefined}
                  data-sticker={isSticker ? "true" : undefined}
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                  onLoad={() => setHasError(false)}
                  onError={() => {
                    const rel = dataRelativeSrc || (!/^(https?:|data:)/i.test(src) ? src : null);
                    if (rel) {
                      let cleanRel = rel.startsWith("luno-asset://")
                        ? extractLunoAssetPath(rel)
                        : decodeURIComponent(rel);
                      while (cleanRel.startsWith("../") || cleanRel.startsWith("./")) {
                        cleanRel = cleanRel.replace(/^(\.\.\/|\.\/)/, "");
                      }
                      imageLocalCache.delete(cleanRel);
                      if (displaySrc) imageLocalCache.delete(displaySrc);

                      const electronAPI = (window as unknown as { electronAPI?: Record<string, any> }).electronAPI;
                      if (electronAPI?.getSavedWorkspace && electronAPI?.readImageDataUrl) {
                        void (async () => {
                          try {
                            const saved = await electronAPI.getSavedWorkspace();
                            const workspacePath = saved?.folderPath || saved?.path;
                            if (workspacePath) {
                              const isAbsolute = /^[a-zA-Z]:[\\/]/.test(cleanRel) || cleanRel.startsWith("/");
                              const fullPath = (isAbsolute ? cleanRel : `${workspacePath}/${cleanRel}`).replace(/\\/g, "/");
                              imageLocalCache.delete(fullPath);

                              let dataUrl = await electronAPI.readImageDataUrl(fullPath);
                              if (!dataUrl) {
                                if (fullPath.includes("/attachment/")) {
                                  dataUrl = await electronAPI.readImageDataUrl(fullPath.replace("/attachment/", "/attachments/"));
                                } else if (fullPath.includes("/attachments/")) {
                                  dataUrl = await electronAPI.readImageDataUrl(fullPath.replace("/attachments/", "/attachment/"));
                                }
                              }
                              if (dataUrl) {
                                const blobUrl = dataUrlToBlobUrl(dataUrl);
                                imageLocalCache.set(cleanRel, blobUrl);
                                imageLocalCache.set(fullPath, blobUrl);
                                setLocalResolvedSrc(blobUrl);
                                setHasError(false);
                                return;
                              }
                            }
                          } catch { /* ignore */ }
                          if (isQrCode && (dataQrText || (title && title !== "QR Code" && !title.startsWith("data:")))) {
                            try {
                              const qrTextToUse = dataQrText || title;
                              const generatedUrl = await generateQrCodeDataUrl(qrTextToUse);
                              if (generatedUrl) {
                                setLocalResolvedSrc(generatedUrl);
                                setHasError(false);
                                return;
                              }
                            } catch { /* ignore */ }
                          }
                          setHasError(true);
                        })();
                        return;
                      }

                      if (isQrCode && (dataQrText || (title && title !== "QR Code" && !title.startsWith("data:")))) {
                        void (async () => {
                          try {
                            const qrTextToUse = dataQrText || title;
                            const generatedUrl = await generateQrCodeDataUrl(qrTextToUse);
                            if (generatedUrl) {
                              setLocalResolvedSrc(generatedUrl);
                              setHasError(false);
                              return;
                            }
                          } catch { /* ignore */ }
                          setHasError(true);
                        })();
                        return;
                      }
                    }
                    setHasError(true);
                  }}
                  className={
                    isSticker
                      ? "!m-0 !p-0 block h-auto max-w-full bg-transparent border-0 shadow-none object-contain"
                      : "!m-0 !p-0 block h-auto max-w-full rounded-xl border border-border/80 object-contain shadow-sm"
                  }
                  style={{
                    width: currentWidth ? `${currentWidth}px` : isSticker ? "96px" : "auto",
                    maxWidth: "100%",
                  }}
                />
              );

              if (title) {
                return (
                  <Tooltip>
                    <TooltipTrigger asChild>{imgElement}</TooltipTrigger>
                    <TooltipContent side="bottom" className="text-xs">
                      {title}
                    </TooltipContent>
                  </Tooltip>
                );
              }
              return imgElement;
            })()}

        {/* Floating Width Indicator while resizing */}
        {isResizing && currentWidth && (
          <div
            style={{ fontFamily: "var(--app-font-family, sans-serif)" }}
            className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-background/90 text-foreground border border-border text-[11px] font-semibold shadow-sm backdrop-blur-sm z-30 pointer-events-none"
          >
            {currentWidth}px
          </div>
        )}

        {/* Top-Right Control Buttons (Edit QR Code, View Full Image & Reset Size) */}
        {(isHovered || selected) && !isResizing && (
          <div className="absolute top-2 right-2 flex items-center gap-1.5 z-30">
            {/* Edit QR Code Button */}
            {isQrCode && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!dataQrText) {
                        const targetSrc = localResolvedSrc || src;
                        if (targetSrc) {
                          const detected = await detectQrCodeText(targetSrc);
                          if (detected) {
                            updateAttributes({
                              "data-qr-code": "true",
                              "data-qr-text": detected,
                            });
                          }
                        }
                      }
                      setIsQrDialogOpen(true);
                    }}
                    className="p-1.5 rounded-lg bg-background/90 text-muted-foreground hover:text-foreground border border-border/80 shadow-sm backdrop-blur-sm transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  {t("editor.qrEdit")}
                </TooltipContent>
              </Tooltip>
            )}

            {/* Fullscreen Preview Button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsPreviewOpen(true);
                  }}
                  className="p-1.5 rounded-lg bg-background/90 text-muted-foreground hover:text-foreground border border-border/80 shadow-sm backdrop-blur-sm transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">
                {t("editor.imageViewFull")}
              </TooltipContent>
            </Tooltip>

            {/* Reset Size Button (Shown if resized) */}
            {currentWidth && (!isSticker || currentWidth !== 96) && (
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
                  {t("editor.imageResetSize")}
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        )}

        {/* Resize Handle: Bottom Right with background matching video (Image 3) */}
        {(isHovered || selected || isResizing) && (
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                onPointerDown={handlePointerDown}
                onDoubleClick={handleResetSize}
                className={`absolute bottom-2 right-2 w-5 h-5 flex items-center justify-center rounded bg-background/90 text-muted-foreground hover:text-foreground border border-border shadow-sm cursor-nwse-resize z-30 backdrop-blur-sm transition-transform ${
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
              {t("editor.imageResizeTooltip")}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56 rounded-xl">
        <ContextMenuItem onClick={() => setIsPreviewOpen(true)} className="gap-2.5">
          <Maximize2 className="h-4 w-4" />
          <span>{t("editor.imageViewFull")}</span>
        </ContextMenuItem>

        {isQrCode && (
          <ContextMenuItem
            onClick={async () => {
              if (!dataQrText) {
                const targetSrc = localResolvedSrc || src;
                if (targetSrc) {
                  const detected = await detectQrCodeText(targetSrc);
                  if (detected) {
                    updateAttributes({
                      "data-qr-code": "true",
                      "data-qr-text": detected,
                    });
                  }
                }
              }
              setIsQrDialogOpen(true);
            }}
            className="gap-2.5"
          >
            <Pencil className="h-4 w-4" />
            <span>{t("editor.qrEdit")}</span>
          </ContextMenuItem>
        )}

        <ContextMenuSeparator />

        <ContextMenuItem
          onClick={() => void copyImageToClipboard(displaySrc, dataRelativeSrc)}
          className="gap-2.5"
        >
          <Copy className="h-4 w-4" />
          <span>{t("editor.copyImage")}</span>
        </ContextMenuItem>

        <ContextMenuSub>
          <ContextMenuSubTrigger className="gap-2.5">
            <LinkIcon className="h-4 w-4" />
            <span>{t("editor.copyImagePath")}</span>
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-48 rounded-xl">
            <ContextMenuItem
              onClick={() => {
                void copyMediaPath(displaySrc, dataRelativeSrc, "relative", {
                  title: t("editor.copiedRelativePath"),
                });
              }}
              className="gap-2.5 cursor-pointer"
            >
              <FileText className="h-4 w-4" />
              <span>{t("editor.copyRelativePath")}</span>
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => {
                void copyMediaPath(displaySrc, dataRelativeSrc, "full", {
                  title: t("editor.copiedAbsolutePath"),
                });
              }}
              className="gap-2.5 cursor-pointer"
            >
              <Folder className="h-4 w-4" />
              <span>{t("editor.copyAbsolutePath")}</span>
            </ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>

        <ContextMenuItem
          onClick={() => void openMediaFileInSystemApp(displaySrc, dataRelativeSrc)}
          className="gap-2.5"
        >
          <ExternalLink className="h-4 w-4" />
          <span>{t("editor.openInDefaultApp")}</span>
        </ContextMenuItem>

        <ContextMenuItem
          onClick={() => void revealMediaFileInFolder(displaySrc, dataRelativeSrc)}
          className="gap-2.5"
        >
          <FolderOpen className="h-4 w-4" />
          <span>{t("editor.revealInFolder")}</span>
        </ContextMenuItem>

        <ContextMenuItem
          onClick={() => downloadMediaFile(displaySrc, alt || "image.png")}
          className="gap-2.5"
        >
          <Download className="h-4 w-4" />
          <span>{t("editor.saveImageAs")}</span>
        </ContextMenuItem>

        {currentWidth && (
          <ContextMenuItem onClick={handleResetSize} className="gap-2.5">
            <RotateCcw className="h-4 w-4" />
            <span>{t("editor.imageResetSize")}</span>
          </ContextMenuItem>
        )}

        <ContextMenuSeparator />

        <ContextMenuItem
          onClick={() => {
            const targetRel = dataRelativeSrc || (!src.startsWith("http") && !src.startsWith("blob:") && !src.startsWith("data:") ? src : null);
            const md = targetRel ? `![${alt || ""}](${targetRel})` : `![${alt || ""}](${src})`;
            void copyTextToClipboard(md, t("editor.copiedMarkdown"));
            deleteNode?.();
          }}
          className="gap-2.5"
        >
          <Scissors className="h-4 w-4" />
          <span>{t("editor.cut")}</span>
          <ContextMenuShortcut>Ctrl+X</ContextMenuShortcut>
        </ContextMenuItem>

        <ContextMenuItem
          onClick={() => {
            const targetRel = dataRelativeSrc || (!src.startsWith("http") && !src.startsWith("blob:") && !src.startsWith("data:") ? src : null);
            const md = targetRel ? `![${alt || ""}](${targetRel})` : `![${alt || ""}](${src})`;
            void copyTextToClipboard(md, t("editor.copiedMarkdown"));
          }}
          className="gap-2.5"
        >
          <Copy className="h-4 w-4" />
          <span>{t("editor.copyMarkdown")}</span>
          <ContextMenuShortcut>Ctrl+C</ContextMenuShortcut>
        </ContextMenuItem>

        <ContextMenuItem
          onClick={() => deleteNode?.()}
          variant="destructive"
          className="gap-2.5 text-destructive focus:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
          <span>{t("editor.deleteImage")}</span>
          <ContextMenuShortcut>Del</ContextMenuShortcut>
        </ContextMenuItem>
      </ContextMenuContent>
      </ContextMenu>

      {/* QR Code Edit Dialog Modal */}
      {isQrCode && isQrDialogOpen && (
        <QrCodeDialog
          open={isQrDialogOpen}
          onOpenChange={setIsQrDialogOpen}
          mode="edit"
          initialText={dataQrText || ""}
          initialColor={dataQrColor || "#000000"}
          initialBgType={dataQrBg || "white"}
          initialLevel={dataQrLevel || "M"}
          onSaveQrCode={async (dataUrl, qrData) => {
            let targetRel = dataRelativeSrc;
            if (!targetRel) {
              const cleanSlug = (qrData?.text || "qrcode")
                .trim()
                .toLowerCase()
                .replace(/^https?:\/\//i, "")
                .replace(/[^a-zA-Z0-9_-]+/g, "_")
                .slice(0, 30)
                .replace(/^_+|_+$/g, "") || "code";
              const timeTag = Date.now().toString().slice(-6);
              targetRel = `attachments/qrcode_${cleanSlug}_${timeTag}.png`;
            }

            const cleanFileName = targetRel.split("/").pop()?.split("\\").pop() || "qrcode.png";

            // Save to disk if Electron API is available
            const electronAPI = (window as unknown as { electronAPI?: Record<string, any> }).electronAPI;
            if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileBase64) {
              try {
                const saved = await electronAPI.getSavedWorkspace();
                const workspacePath = saved?.folderPath || saved?.path;
                if (workspacePath) {
                  let cleanRel = decodeURIComponent(targetRel);
                  while (cleanRel.startsWith("../") || cleanRel.startsWith("./")) {
                    cleanRel = cleanRel.replace(/^(\.\.\/|\.\/)/, "");
                  }
                  const fullPath = `${workspacePath}/${cleanRel}`;
                  const rawBase64 = dataUrl.includes("base64,") ? dataUrl.split("base64,")[1] : dataUrl;
                  if (rawBase64) {
                    await electronAPI.writeFileBase64({ fullPath, base64: rawBase64 });
                  }
                }
              } catch (e) {
                console.warn("Failed to write updated QR file to disk:", e);
              }
            }

            // Web File System Access API
            const globalRootDir = (window as any).__luno_rootDirHandle;
            if (globalRootDir && typeof globalRootDir.getDirectoryHandle === "function") {
              try {
                const attachmentsDir = await globalRootDir.getDirectoryHandle("attachments", { create: true });
                const fileHandle = await attachmentsDir.getFileHandle(cleanFileName, { create: true });
                const writable = await fileHandle.createWritable();
                const res = await fetch(dataUrl);
                const blob = await res.blob();
                await writable.write(blob);
                await writable.close();
              } catch (webErr) {
                console.warn("Web FileSystem write error on QR save:", webErr);
              }
            }

            const blobUrl = await asyncDataUrlToBlobUrl(dataUrl);
            imageLocalCache.set(targetRel, blobUrl);
            setLocalResolvedSrc(blobUrl);

            updateAttributes({
              src: blobUrl || dataUrl,
              alt: "QR Code",
              "data-relative-src": targetRel,
              "data-qr-code": "true",
              "data-qr-text": qrData?.text || "",
              "data-qr-color": qrData?.color || "#000000",
              "data-qr-bg": qrData?.bgType || "white",
              "data-qr-level": qrData?.level || "M",
              // Width attribute is completely preserved so image size remains identical!
            });
          }}
        />
      )}

      {/* Full-Screen Image Lightbox Preview */}
      <MediaLightbox
        open={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        ariaLabel={alt || title || t("editor.imageCloseFull")}
        closeTooltip={`${t("editor.imageCloseFull")} (Esc)`}
        footer={
          (alt || title) ? (
            <div className="px-3 py-1 rounded-md bg-black/60 border border-white/10 text-white/90 text-xs font-medium backdrop-blur-md">
              {alt || title}
            </div>
          ) : undefined
        }
      >
        <img
          src={displaySrc}
          alt={alt || ""}
          className="max-w-full max-h-[88vh] object-contain rounded-lg md:rounded-xl shadow-2xl border border-white/10 select-none"
        />
      </MediaLightbox>
    </NodeViewWrapper>
  );
};

export const ImageNodeView = React.memo(ImageNodeViewComponent, (prevProps, nextProps) => {
  return (
    prevProps.node.attrs.src === nextProps.node.attrs.src &&
    prevProps.node.attrs.width === nextProps.node.attrs.width &&
    prevProps.node.attrs["data-relative-src"] === nextProps.node.attrs["data-relative-src"] &&
    prevProps.node.attrs["data-qr-code"] === nextProps.node.attrs["data-qr-code"] &&
    prevProps.node.attrs["data-qr-text"] === nextProps.node.attrs["data-qr-text"] &&
    prevProps.node.attrs["data-qr-color"] === nextProps.node.attrs["data-qr-color"] &&
    prevProps.node.attrs["data-qr-bg"] === nextProps.node.attrs["data-qr-bg"] &&
    prevProps.node.attrs["data-qr-level"] === nextProps.node.attrs["data-qr-level"] &&
    prevProps.node.attrs.alt === nextProps.node.attrs.alt &&
    prevProps.node.attrs.title === nextProps.node.attrs.title &&
    prevProps.selected === nextProps.selected
  );
});

export default ImageNodeView;
