import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Film,
  ImageOff,
  Lock,
  Maximize2,
  Music,
  Pencil,
  Columns2,
  FolderOpen,
} from "@/components/shared/AppIcon";
import type { Note } from "@/hooks/useNotes";
import type {
  CanvasFileNode,
  CanvasGroupNode,
  CanvasLinkNode,
  CanvasNode,
  CanvasNodeSide,
  CanvasTextNode,
} from "@/lib/canvas/canvasTypes";
import { resolveCanvasColorToken } from "@/lib/canvas/canvasGeometry";
import {
  buildCanvasShapeSvgSpec,
  getShapeTextPadding,
  isCenteredShapeText,
  isVectorCanvasShape,
} from "@/lib/canvas/canvasShapes";
import NoteEditorPreview from "@/components/NoteEditorPreview";
import { AudioPlayer } from "@/components/editor/AudioPlayer";
import VideoPlayer from "@/components/editor/VideoPlayer";
import { CanvasPdfPreview } from "./CanvasPdfPreview";
import { CanvasMiniPreview } from "./CanvasMiniPreview";
import { CanvasWebPreview } from "./CanvasWebPreview";
import { NoteIcon } from "@/components/shared/NoteIcon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CanvasCardZoomButton } from "./CanvasCardZoomButton";
import { formatDisplayFileName, formatFileSize, getFileCategory, getFileFormatLabel } from "@/lib/fileIconUtils";
import { getNotePreviewSnippet } from "@/lib/snippetUtils";
import { isEncryptedNote } from "@/lib/noteCrypto";
import { getToolbarIcon } from "@/lib/iconPacks";
import { FONT_FAMILY_CSS, useAppSettings, useCustomFonts } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { docxToHtml } from "@/lib/docxUtils";
import {
  evictMediaCacheEntries,
  resolveFileBinaryData,
  resolveFileMediaSrc,
  resolveFilePreviewMeta,
  resolveFileTextContent,
  type CanvasFilePreviewKind,
} from "@/lib/canvas/canvasMediaResolver";
import { isCanvasStickerNode } from "@/lib/canvas/canvasSchema";
import { getFigmaRotateCursor, getRotatedResizeCursor } from "@/lib/selectionCursor";

export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export interface CanvasMediaLightboxPayload {
  type: "image" | "video" | "pdf";
  src?: string;
  alt: string;
  pdfData?: Uint8Array | null;
  fileName?: string;
  fileSize?: number | null;
  formatLabel?: string;
  note?: Note;
}

interface CanvasNodeCardProps {
  node: CanvasNode;
  notes: Note[];
  isSelected: boolean;
  disableEmbeddedPointerEvents?: boolean;
  showResizeHandles: boolean;
  isEditing: boolean;
  readOnly: boolean;
  isDark: boolean;
  zoom: number;
  assetBlobUrlMap?: Map<string, string>;
  resolveAssetDataUrl?: (assetPath: string) => Promise<string | null>;
  onPointerDownNode: (e: React.PointerEvent, node: CanvasNode) => void;
  onStartResize: (e: React.PointerEvent, node: CanvasNode, handle: ResizeHandle) => void;
  onStartRotate?: (e: React.PointerEvent, node: CanvasNode) => void;
  onResetRotation?: (nodeId: string) => void;
  onStartConnect: (e: React.PointerEvent, node: CanvasNode, side: CanvasNodeSide) => void;
  onFinishConnect: (node: CanvasNode, side: CanvasNodeSide) => void;
  isConnectTargetActive: boolean;
  onZoomToNode?: (nodeId: string) => void;
  onStartEdit: (nodeId: string) => void;
  onCommitEdit: (nodeId: string, nextValue: string) => void;
  onCancelEdit: () => void;
  onToggleTextTask?: (nodeId: string, lineIndex: number) => void;
  onOpenNoteById?: (noteId: string, split?: boolean) => void;
  onOpenWikilink?: (targetName: string) => void;
  onOpenWebUrl?: (url: string, title?: string) => void;
  onOpenImageLightbox?: (src: string, title?: string) => void;
  onOpenMediaLightbox?: (payload: CanvasMediaLightboxPayload) => void;
}

const RESIZE_HANDLES: Array<{ handle: ResizeHandle; className: string; cursor: string }> = [
  { handle: "nw", className: "-left-1.5 -top-1.5 h-3 w-3 z-[6]", cursor: "nwse-resize" },
  { handle: "n", className: "left-3 right-3 -top-1 h-2 z-[4]", cursor: "ns-resize" },
  { handle: "ne", className: "-right-1.5 -top-1.5 h-3 w-3 z-[6]", cursor: "nesw-resize" },
  { handle: "e", className: "top-3 bottom-3 -right-1 w-2 z-[4]", cursor: "ew-resize" },
  { handle: "se", className: "-right-1.5 -bottom-1.5 h-3 w-3 z-[6]", cursor: "nwse-resize" },
  { handle: "s", className: "left-3 right-3 -bottom-1 h-2 z-[4]", cursor: "ns-resize" },
  { handle: "sw", className: "-left-1.5 -bottom-1.5 h-3 w-3 z-[6]", cursor: "nesw-resize" },
  { handle: "w", className: "top-3 bottom-3 -left-1 w-2 z-[4]", cursor: "ew-resize" },
];

const STICKER_PDF_HANDLES: ReadonlyArray<{
  handle: ResizeHandle;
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

const STICKER_ROTATE_CORNERS: ReadonlyArray<{
  corner: "nw" | "ne" | "se" | "sw";
  baseAngle: number;
  offsetX: -1 | 1;
  offsetY: -1 | 1;
}> = [
  { corner: "nw", baseAngle: 0, offsetX: -1, offsetY: -1 },
  { corner: "ne", baseAngle: 90, offsetX: 1, offsetY: -1 },
  { corner: "se", baseAngle: 180, offsetX: 1, offsetY: 1 },
  { corner: "sw", baseAngle: 270, offsetX: -1, offsetY: 1 },
];

const CONNECTOR_PORTS: Array<{ side: CanvasNodeSide; className: string }> = [
  { side: "top", className: "left-1/2 -top-4 -translate-x-1/2 h-8 w-12" },
  { side: "right", className: "-right-4 top-1/2 -translate-y-1/2 h-12 w-8" },
  { side: "bottom", className: "left-1/2 -bottom-4 -translate-x-1/2 h-8 w-12" },
  { side: "left", className: "-left-4 top-1/2 -translate-y-1/2 h-12 w-8" },
];

const TASK_CHECKBOX_TARGET_SELECTOR = 'ul[data-type="taskList"] li > label, li[data-checked] > label, input[type="checkbox"]';

function toggleMarkdownTaskAtIndex(markdown: string, taskIndex: number, checked: boolean): string {
  let seen = 0;
  let inFence = false;
  return markdown
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;
      const match = line.match(/^(\s*[-*+]\s+\[)([ xX])(\])(.*)$/);
      if (!match) return line;
      if (seen === taskIndex) {
        seen += 1;
        return `${match[1]}${checked ? "x" : " "}${match[3]}${match[4]}`;
      }
      seen += 1;
      return line;
    })
    .join("\n");
}

function resolveMatchingNote(filePath: string, notes: Note[]): Note | undefined {
  const clean = filePath.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
  if (!clean) return undefined;

  const exactRel = notes.find((n) => {
    if (!n.fileName) return false;
    const rel = (n.folderPath ? `${n.folderPath}/${n.fileName}` : n.fileName).replace(/\\/g, "/").toLowerCase();
    return rel === clean;
  });
  if (exactRel) return exactRel;

  const fileNameOnly = clean.split("/").pop() || clean;
  return notes.find((n) => (n.fileName || "").toLowerCase() === fileNameOnly);
}

export const CanvasNodeCard = React.memo(function CanvasNodeCard({
  node,
  notes,
  isSelected,
  disableEmbeddedPointerEvents = false,
  showResizeHandles,
  isEditing,
  readOnly,
  isDark,
  zoom,
  assetBlobUrlMap,
  resolveAssetDataUrl: resolveAssetDataUrlProp,
  onPointerDownNode,
  onStartResize,
  onStartRotate,
  onResetRotation,
  onStartConnect,
  onFinishConnect,
  isConnectTargetActive,
  onZoomToNode,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onOpenNoteById,
  onOpenWikilink,
  onOpenWebUrl,
  onOpenImageLightbox,
  onOpenMediaLightbox,
}: CanvasNodeCardProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const { customFonts } = useCustomFonts();
  const pack = settings.iconPack || "lucide";
  const PencilIcon = getToolbarIcon("pencil", pack, Pencil);
  const ColumnsIcon = getToolbarIcon("columns", pack, Columns2);
  const OpenFileIcon = getToolbarIcon("folderOpen", pack, FolderOpen);
  const LockIcon = getToolbarIcon("lock", pack, Lock);

  const [draftValue, setDraftValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const videoContainerRef = useRef<HTMLDivElement | null>(null);
  const resolveAssetDataUrlRef = useRef(resolveAssetDataUrlProp);
  resolveAssetDataUrlRef.current = resolveAssetDataUrlProp;
  const resolveAssetDataUrl = useCallback(
    (assetPath: string) =>
      resolveAssetDataUrlRef.current
        ? resolveAssetDataUrlRef.current(assetPath)
        : Promise.resolve(null),
    []
  );
  const handleLinkHeaderPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (isEditing) return;
      onPointerDownNode(e, nodeRef.current);
    },
    [isEditing, onPointerDownNode]
  );

  const nodeId = node.id;
  const nodeType = node.type;
  const nodeFile = node.type === "file" ? node.file : "";

  const palette = useMemo(
    () => resolveCanvasColorToken(node.color, isDark),
    [node.color, isDark]
  );

  const nodeRef = useRef(node);
  nodeRef.current = node;

  // Sync draft value when entering edit mode
  useEffect(() => {
    if (!isEditing) return;
    const currentNode = nodeRef.current;
    if (currentNode.type === "text") {
      setDraftValue(currentNode.text || "");
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
        const len = textareaRef.current?.value.length ?? 0;
        textareaRef.current?.setSelectionRange(len, len);
      });
    } else if (currentNode.type === "group") {
      setDraftValue(currentNode.label || "");
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [isEditing, nodeId]);

  // Matched workspace note for "file" cards
  const matchedNote = useMemo(() => {
    if (nodeType !== "file") return undefined;
    return resolveMatchingNote(nodeFile, notes);
  }, [nodeType, nodeFile, notes]);

  const nodeSubpath = node.type === "file" ? node.subpath : undefined;

  // Resolve file preview classification (image, audio, video, pdf, canvas, html, code, plain, markdown, docx, binary)
  const initialPreviewMeta = useMemo(() => {
    if (nodeType !== "file") return { kind: "binary" as CanvasFilePreviewKind };
    return resolveFilePreviewMeta(nodeFile, matchedNote, nodeSubpath);
  }, [nodeType, nodeFile, matchedNote, nodeSubpath]);

  const [resolvedKind, setResolvedKind] = useState<CanvasFilePreviewKind>(initialPreviewMeta.kind);
  const [resolvedMediaSrc, setResolvedMediaSrc] = useState<string | null>(null);
  const [mediaLoadFailed, setMediaLoadFailed] = useState(false);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [canvasVideoReady, setCanvasVideoReady] = useState(false);

  useEffect(() => {
    setCanvasVideoReady(false);
  }, [resolvedMediaSrc]);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [docxHtmlContent, setDocxHtmlContent] = useState<string | null>(null);
  const [hydratedTextContent, setHydratedTextContent] = useState<string | null>(null);

  const resolvedKindRef = useRef<CanvasFilePreviewKind>(resolvedKind);
  resolvedKindRef.current = resolvedKind;
  const resolvedMediaSrcRef = useRef<string | null>(resolvedMediaSrc);
  resolvedMediaSrcRef.current = resolvedMediaSrc;
  const assetBlobUrlMapRef = useRef(assetBlobUrlMap);
  assetBlobUrlMapRef.current = assetBlobUrlMap;
  const nodeFileRef = useRef(nodeFile);
  nodeFileRef.current = nodeFile;
  const mediaRetryCountRef = useRef(0);
  const mediaEffectVersionRef = useRef(0);

  const recoverFailedMedia = useCallback(() => {
    const kind = resolvedKindRef.current;
    const failedSrc = resolvedMediaSrcRef.current;
    if (
      mediaRetryCountRef.current < 1 &&
      (kind === "image" || kind === "audio" || kind === "video") &&
      failedSrc
    ) {
      mediaRetryCountRef.current += 1;
      const attemptVersion = mediaEffectVersionRef.current;
      const wasLunoAsset = failedSrc.startsWith("luno-asset:");
      const currentNodeFile = nodeFileRef.current;
      const currentMatchedNote = matchedNoteRef.current;
      const currentBlobMap = assetBlobUrlMapRef.current;

      evictMediaCacheEntries({
        mediaKind: kind,
        nodeFile: currentNodeFile,
        matchedNote: currentMatchedNote,
        assetBlobUrlMap: currentBlobMap,
        failedSrc,
      });

      setMediaLoading(true);
      void resolveFileMediaSrc({
        mediaKind: kind,
        nodeFile: currentNodeFile,
        matchedNote: currentMatchedNote,
        assetBlobUrlMap: currentBlobMap,
        resolveAssetDataUrl,
        bypassCache: true,
        preferBufferFallback: wasLunoAsset,
      })
        .then((res) => {
          if (attemptVersion !== mediaEffectVersionRef.current) return;
          setMediaLoading(false);
          if (res.detectedKind && res.detectedKind !== kind) {
            setResolvedKind(res.detectedKind);
          }
          if (res.src && res.src !== failedSrc) {
            setResolvedMediaSrc(res.src);
            setMediaLoadFailed(false);
          } else {
            setMediaLoadFailed(true);
          }
        })
        .catch(() => {
          if (attemptVersion !== mediaEffectVersionRef.current) return;
          setMediaLoading(false);
          setMediaLoadFailed(true);
        });
      return;
    }

    setMediaLoadFailed(true);
  }, [resolveAssetDataUrl]);

  const isLockedMatchedNote = Boolean(
    matchedNote && ((matchedNote.isLocked && !matchedNote.isDecrypted) || isEncryptedNote(matchedNote.content))
  );

  const matchedNoteRef = useRef(matchedNote);
  matchedNoteRef.current = matchedNote;
  const previewKind = initialPreviewMeta.kind;
  const matchedNoteId = matchedNote?.id ?? "";
  const matchedNoteFileName = matchedNote?.fileName ?? "";
  const matchedNoteFolderPath = matchedNote?.folderPath ?? "";
  const matchedNoteFileType = matchedNote?.fileType ?? "";
  const matchedNoteContent = matchedNote?.content ?? "";
  const matchedNoteFullPath =
    (matchedNote as (Note & { fullPath?: string }) | undefined)?.fullPath ?? "";

  useEffect(() => {
    mediaEffectVersionRef.current += 1;
    mediaRetryCountRef.current = 0;
    setResolvedKind(previewKind);
    setResolvedMediaSrc(null);
    setMediaLoadFailed(false);
    setMediaLoading(false);
    setPdfBytes(null);
    setDocxHtmlContent(null);
    setHydratedTextContent(null);

    if (nodeType !== "file" || isLockedMatchedNote) return;

    let cancelled = false;
    const kind = previewKind;
    const currentMatchedNote = matchedNoteRef.current;

    // 1. Image, Audio, or Video resolution
    if (kind === "image" || kind === "audio" || kind === "video") {
      setMediaLoading(true);
      void resolveFileMediaSrc({
        mediaKind: kind,
        nodeFile,
        matchedNote: currentMatchedNote,
        assetBlobUrlMap,
        resolveAssetDataUrl,
      })
        .then((res) => {
          if (cancelled) return;
          setMediaLoading(false);
          if (res.detectedKind && res.detectedKind !== kind) {
            setResolvedKind(res.detectedKind);
          }
          if (res.src) {
            setResolvedMediaSrc(res.src);
          } else {
            setMediaLoadFailed(true);
          }
        })
        .catch(() => {
          if (cancelled) return;
          setMediaLoading(false);
          setMediaLoadFailed(true);
        });

      return () => {
        cancelled = true;
      };
    }

    // 2. PDF binary loading
    if (kind === "pdf") {
      setMediaLoading(true);
      void resolveFileBinaryData({
        nodeFile,
        matchedNote: currentMatchedNote,
        resolveAssetDataUrl,
      }).then((bytes) => {
        if (cancelled) return;
        setMediaLoading(false);
        setPdfBytes(bytes);
      });

      return () => {
        cancelled = true;
      };
    }

    // 3. Word Document (.docx) conversion via lazy mammoth loader
    if (kind === "docx") {
      setMediaLoading(true);
      void resolveFileBinaryData({
        nodeFile,
        matchedNote: currentMatchedNote,
        resolveAssetDataUrl,
      })
        .then(async (bytes) => {
          if (cancelled || !bytes || bytes.byteLength === 0) return null;
          if (typeof File === "undefined") return null;
          const fileName = matchedNoteFileName || nodeFile.split("/").pop() || "document.docx";
          const file = new File([bytes.slice()], fileName, {
            type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          });
          return await docxToHtml(file);
        })
        .then((html) => {
          if (cancelled) return;
          setMediaLoading(false);
          setDocxHtmlContent(html || null);
        })
        .catch(() => {
          if (!cancelled) {
            setMediaLoading(false);
            setDocxHtmlContent(null);
          }
        });

      return () => {
        cancelled = true;
      };
    }

    // 4. Text / Markdown / Code / HTML / Canvas lazy hydration when content is empty (e.g. Web FS or >2MB Electron)
    if (
      (kind === "markdown" ||
        kind === "plain" ||
        kind === "html" ||
        kind === "code" ||
        kind === "canvas") &&
      !matchedNoteContent
    ) {
      void resolveFileTextContent({
        nodeFile,
        matchedNote: currentMatchedNote,
        resolveAssetDataUrl,
      }).then((txt) => {
        if (!cancelled && txt) {
          setHydratedTextContent(txt);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [
    nodeId,
    nodeType,
    nodeFile,
    previewKind,
    matchedNoteId,
    matchedNoteFileName,
    matchedNoteFolderPath,
    matchedNoteFileType,
    matchedNoteContent,
    matchedNoteFullPath,
    isLockedMatchedNote,
    assetBlobUrlMap,
    resolveAssetDataUrl,
  ]);

  const effectiveTextContent = matchedNote?.content || hydratedTextContent || "";

  const fileSnippet = useMemo(() => {
    if (node.type !== "file" || !matchedNote) return "";
    const cat = getFileCategory(matchedNote);
    if (cat === "image" || cat === "video" || cat === "audio" || cat === "binary") return "";
    return getNotePreviewSnippet(
      effectiveTextContent && !matchedNote.content
        ? { ...matchedNote, content: effectiveTextContent }
        : matchedNote,
      240
    );
  }, [node, matchedNote, effectiveTextContent]);

  const fileCardRawName =
    node.type === "file"
      ? matchedNote?.fileName ||
        (node as CanvasFileNode).file.split("/").pop() ||
        (node as CanvasFileNode).file
      : "";

  const showFileExtensions = settings?.showFileExtensions === true;
  const fileCardDisplayName =
    node.type === "file"
      ? resolvedKind === "markdown"
        ? matchedNote?.title?.trim() || formatDisplayFileName(fileCardRawName, showFileExtensions)
        : formatDisplayFileName(fileCardRawName, showFileExtensions)
      : "";

  const isInteractiveTarget = (target: EventTarget | null): boolean => {
    const el = target as HTMLElement | null;
    if (!el) return false;
    return Boolean(
      el.closest('button, a, input, select, textarea, [role="slider"], [role="button"], .cursor-pointer')
    );
  };

  const fileFormatLabel = useMemo(() => {
    if (node.type !== "file") return "";
    return getFileFormatLabel(
      matchedNote || { fileName: fileCardRawName },
      settings.language || "en"
    );
  }, [node.type, matchedNote, fileCardRawName, settings.language]);

  const headerNoteDescriptor = useMemo(() => {
    if (node.type !== "file") return null;
    if (matchedNote) return matchedNote;
    return {
      id: `virtual-canvas-file:${node.id}`,
      fileName: fileCardRawName,
      folderPath: undefined,
      fileType:
        resolvedKind === "image"
          ? ("image" as const)
          : resolvedKind === "video"
          ? ("video" as const)
          : resolvedKind === "audio"
          ? ("audio" as const)
          : resolvedKind === "binary" || resolvedKind === "pdf" || resolvedKind === "docx"
          ? ("binary" as const)
          : undefined,
      contentFormat:
        resolvedKind === "canvas"
          ? ("canvas" as const)
          : resolvedKind === "html"
          ? ("html" as const)
          : undefined,
      isLocked: false,
    };
  }, [node, matchedNote, fileCardRawName, resolvedKind]);

  const handleOpenFullscreenLightbox = () => {
    if (node.type !== "file") return;
    if (resolvedKind === "image" && resolvedMediaSrc) {
      if (onOpenMediaLightbox) {
        onOpenMediaLightbox({
          type: "image",
          src: resolvedMediaSrc,
          alt: fileCardRawName,
        });
      } else {
        onOpenImageLightbox?.(resolvedMediaSrc, fileCardRawName);
      }
      return;
    }
    if (resolvedKind === "video" && resolvedMediaSrc && onOpenMediaLightbox) {
      videoContainerRef.current?.querySelector("video")?.pause();
      onOpenMediaLightbox({
        type: "video",
        src: resolvedMediaSrc,
        alt: fileCardRawName,
        fileName: fileCardRawName,
        fileSize: matchedNote?.fileSize,
        formatLabel: fileFormatLabel,
      });
      return;
    }
    if (resolvedKind === "pdf" && pdfBytes && onOpenMediaLightbox) {
      onOpenMediaLightbox({
        type: "pdf",
        alt: fileCardRawName,
        pdfData: pdfBytes,
        fileName: fileCardRawName,
        fileSize: matchedNote?.fileSize,
        formatLabel: fileFormatLabel,
        note: matchedNote,
      });
    }
  };

  const handleZoomToThisNode = useCallback(() => {
    onZoomToNode?.(node.id);
  }, [onZoomToNode, node.id]);

  const handleEditLinkNode = useCallback(() => {
    onStartEdit(node.id);
  }, [onStartEdit, node.id]);

  const shapeRadiusClass =
    node.shape === "pill"
      ? "rounded-full"
      : node.shape === "rect"
      ? "rounded-lg"
      : "rounded-xl";

  const isGroup = node.type === "group";
  const isVectorShape = node.type === "text" && isVectorCanvasShape(node.shape);
  const isCenteredText = node.type === "text" && isCenteredShapeText(node.shape);
  const vectorSpec = isVectorShape
    ? buildCanvasShapeSvgSpec(
        node.shape,
        node.width,
        node.height,
        isSelected || isConnectTargetActive ? 1.5 : 1.25
      )
    : null;
  const shapeTextPadding = isCenteredText
    ? getShapeTextPadding(node.shape, node.width, node.height)
    : null;
  const customBorderColor = useMemo(
    () => (node.borderColor ? resolveCanvasColorToken(node.borderColor, isDark)?.accent || node.borderColor : null),
    [node.borderColor, isDark]
  );
  const customFillColor = useMemo(
    () =>
      node.fillColor && node.fillColor !== "none"
        ? resolveCanvasColorToken(node.fillColor, isDark)?.accent || node.fillColor
        : null,
    [node.fillColor, isDark]
  );
  const customTextColor = useMemo(
    () => (node.textColor ? resolveCanvasColorToken(node.textColor, isDark)?.accent || node.textColor : null),
    [node.textColor, isDark]
  );
  const customFontFamilyCss = useMemo(() => {
    if (!node.fontFamily) return undefined;
    if (FONT_FAMILY_CSS[node.fontFamily]) return FONT_FAMILY_CSS[node.fontFamily];
    const customMatch = customFonts?.find((f) => f.id === node.fontFamily);
    if (customMatch?.css) return customMatch.css;
    return undefined;
  }, [node.fontFamily, customFonts]);
  const hasExplicitNoFill = node.fillColor === "none";
  const isStickerNode = isCanvasStickerNode(node);
  const customFillOpacity = Math.max(0.1, Math.min(1, (node.fillOpacity ?? 100) / 100));
  const vectorStrokeColor =
    isSelected || isConnectTargetActive
      ? "hsl(var(--primary))"
      : node.noStroke
      ? "none"
      : customBorderColor || palette?.border || "hsl(var(--border))";
  const vectorStrokeWidth =
    isSelected || isConnectTargetActive
      ? Math.max(2, node.borderWidth ?? 2)
      : node.noStroke
      ? 0
      : node.borderWidth ?? 1.5;

  return (
    <div
      data-canvas-node="true"
      data-canvas-node-id={node.id}
      data-canvas-node-type={node.type}
      data-canvas-node-shape={isStickerNode ? "sticker" : node.shape || "card"}
      data-canvas-sticker={isStickerNode ? "true" : undefined}
      data-canvas-selected={isSelected || isConnectTargetActive ? "true" : undefined}
      data-canvas-colored={palette ? "true" : undefined}
      aria-selected={isSelected ? "true" : undefined}
      onPointerDown={(e) => {
        if (isEditing) {
          e.stopPropagation();
          return;
        }
        const target = e.target as HTMLElement | null;
        if (!readOnly && node.type === "text" && target?.closest(TASK_CHECKBOX_TARGET_SELECTOR)) {
          e.stopPropagation();
          return;
        }
        onPointerDownNode(e, node);
      }}
      onDragStart={(e) => {
        if (!isEditing) {
          e.preventDefault();
        }
      }}
      onDoubleClick={(e) => {
        if (readOnly) return;
        const target = e.target as HTMLElement | null;
        if (node.type === "text" && target?.closest(TASK_CHECKBOX_TARGET_SELECTOR)) {
          e.stopPropagation();
          return;
        }
        e.stopPropagation();
        if (node.type === "text" || node.type === "group") {
          onStartEdit(node.id);
        } else if (node.type === "file" && matchedNote && onOpenNoteById) {
          onOpenNoteById(matchedNote.id, false);
        } else if (node.type === "link" && onOpenWebUrl) {
          onOpenWebUrl(node.url, node.title);
        }
      }}
      style={{
        transform:
          isStickerNode && node.rotation && Math.abs(node.rotation) > 0.05
            ? `translate3d(${node.x}px, ${node.y}px, 0) rotate(${node.rotation}deg)`
            : `translate3d(${node.x}px, ${node.y}px, 0)`,
        transformOrigin: "center center",
        width: `${node.width}px`,
        height: `${node.height}px`,
        borderColor: isVectorShape
          ? undefined
          : isStickerNode
          ? isSelected || isConnectTargetActive
            ? "hsl(var(--primary))"
            : "transparent"
          : isSelected || isConnectTargetActive
          ? isGroup && palette?.accent
            ? palette.accent
            : "hsl(var(--primary))"
          : node.noStroke
          ? "transparent"
          : customBorderColor ||
            palette?.border ||
            (isGroup
              ? "var(--canvas-group-border, hsl(var(--muted-foreground) / 0.36))"
              : undefined),
        borderWidth:
          !isVectorShape && !isGroup && !isStickerNode && (node.borderWidth !== undefined || node.noStroke)
            ? isSelected || isConnectTargetActive
              ? `${Math.max(2, node.borderWidth ?? 2)}px`
              : node.noStroke
              ? "0px"
              : `${node.borderWidth}px`
            : undefined,
        backgroundColor: isVectorShape || isStickerNode
          ? "transparent"
          : hasExplicitNoFill && !isGroup
          ? "transparent"
          : isGroup
          ? palette?.surface || "var(--canvas-group-bg, hsl(var(--muted) / 0.30))"
          : undefined,
      }}
      className={`group/card absolute left-0 top-0 select-none ${
        isGroup
          ? `z-[1] rounded-xl border-solid shadow-sm ${
              isSelected || isConnectTargetActive
                ? "border-2"
                : "border-[1.5px]"
            }`
          : isStickerNode
          ? `rounded-none border-0 bg-transparent shadow-none ${
              isSelected || isConnectTargetActive
                ? "z-[5]"
                : "z-[4]"
            }`
          : isVectorShape
          ? `bg-transparent border-0 shadow-none ${
              isSelected || isConnectTargetActive ? "z-[3]" : "z-[2]"
            }`
          : `${shapeRadiusClass} bg-card text-card-foreground shadow-sm ${
              isSelected || isConnectTargetActive
                ? "z-[3] border-2"
                : "z-[2] border border-border/70 hover:border-border hover:shadow-md"
            }`
      }`}
    >
      {/* Vector SVG backdrop & border for custom shapes (diamond, cylinder, cloud, etc.) */}
      {isVectorShape && vectorSpec && (
        <svg
          data-canvas-shape-svg="true"
          aria-hidden="true"
          viewBox={`0 0 ${node.width} ${node.height}`}
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible drop-shadow-sm"
        >
          <path
            d={vectorSpec.outlinePath}
            fill={
              hasExplicitNoFill
                ? "none"
                : customFillColor
                ? customFillColor
                : "var(--canvas-node-fill, hsl(var(--card)))"
            }
            fillOpacity={customFillColor ? customFillOpacity : 1}
            stroke={vectorStrokeColor}
            strokeWidth={vectorStrokeWidth}
            strokeLinejoin="round"
          />
          {!customFillColor && !hasExplicitNoFill && palette?.surface && (
            <path
              d={vectorSpec.outlinePath}
              fill={palette.surface}
              stroke="none"
            />
          )}
          {vectorSpec.detailPaths.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke={vectorStrokeColor}
              strokeWidth={vectorStrokeWidth}
              strokeLinecap="round"
            />
          ))}
        </svg>
      )}

      {/* Colored tint overlay for non-group rectangular/card nodes (including default sticky note tint) */}
      {!isGroup &&
        !isVectorShape &&
        !isStickerNode &&
        !hasExplicitNoFill &&
        (customFillColor || palette?.surface || node.shape === "sticky") && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${shapeRadiusClass}`}
            style={{
              backgroundColor:
                customFillColor ||
                palette?.surface ||
                `var(--canvas-sticky-bg, ${isDark ? "rgba(234,179,8,0.16)" : "rgba(254,249,195,0.88)"})`,
              opacity: customFillColor ? customFillOpacity : 1,
            }}
          />
        )}

      {/* ==================== 1. GROUP NODE ==================== */}
      {node.type === "group" && (
        <div className="relative h-full w-full">
          {isEditing ? (
            <div
              data-value={draftValue || " "}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              className="absolute bottom-full left-0 z-[5] mb-1.5 inline-grid w-max min-w-[68px] max-w-full grid-cols-[minmax(0,1fr)] items-center overflow-hidden rounded-md border-2 bg-card px-3 py-0.5 text-[15px] font-medium leading-tight text-foreground shadow-sm"
              style={{
                fontFamily: "var(--app-font-family, inherit)",
                borderColor: palette?.accent || "hsl(var(--primary))",
              }}
            >
              <span
                aria-hidden="true"
                className="invisible col-start-1 row-start-1 whitespace-pre pr-1 text-[15px] font-medium leading-tight"
              >
                {draftValue || " "}
              </span>
              <input
                ref={inputRef}
                autoFocus
                size={1}
                value={draftValue}
                onChange={(e) => setDraftValue(e.target.value)}
                onBlur={() => onCommitEdit(node.id, draftValue)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onCommitEdit(node.id, draftValue);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    onCancelEdit();
                  }
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                className="col-start-1 row-start-1 w-full min-w-0 overflow-hidden bg-transparent text-[15px] font-medium leading-tight text-foreground outline-none selection:bg-primary/20"
              />
            </div>
          ) : (
            <div
              onPointerDown={(e) => {
                if (isEditing) return;
                onPointerDownNode(e, node);
              }}
              onDoubleClick={(e) => {
                if (readOnly) return;
                e.stopPropagation();
                onStartEdit(node.id);
              }}
              className="absolute bottom-full left-0 z-[4] mb-1.5 inline-flex max-w-[calc(100%-4.25rem)] items-center overflow-hidden rounded-md px-3 py-0.5 text-[15px] font-medium leading-tight shadow-sm select-none cursor-grab active:cursor-grabbing"
              style={{
                fontFamily: "var(--app-font-family, inherit)",
                backgroundColor:
                  palette?.accent || "var(--canvas-group-badge-bg, hsl(var(--muted-foreground)))",
                color: palette?.badgeText || "var(--canvas-group-badge-fg, hsl(var(--background)))",
              }}
            >
              <span className="truncate">
                {(node as CanvasGroupNode).label || t("canvas.untitledGroup")}
              </span>
            </div>
          )}
        </div>
      )}

      {/* ==================== 2. TEXT / STICKY / SHAPE NODE ==================== */}
      {node.type === "text" && (() => {
        const resolvedTextAlign = node.textAlign || "center";
        const resolvedVerticalAlign = node.verticalAlign || "middle";
        const verticalAlignClass =
          resolvedVerticalAlign === "top"
            ? "justify-start"
            : resolvedVerticalAlign === "bottom"
            ? "justify-end"
            : "justify-center";
        const horizontalTextClass =
          resolvedTextAlign === "left"
            ? "text-left"
            : resolvedTextAlign === "right"
            ? "text-right"
            : "text-center";
        const previewAlignClass =
          resolvedTextAlign === "left"
            ? "[&_p]:text-left [&_h1]:text-left [&_h2]:text-left [&_h3]:text-left"
            : resolvedTextAlign === "right"
            ? "[&_p]:text-right [&_h1]:text-right [&_h2]:text-right [&_h3]:text-right"
            : "[&_p]:text-center [&_h1]:text-center [&_h2]:text-center [&_h3]:text-center";

        return (
        <div
          data-canvas-text-align={resolvedTextAlign}
          data-canvas-vertical-align={resolvedVerticalAlign}
          data-canvas-font-family={node.fontFamily || undefined}
          data-canvas-text-color={customTextColor || undefined}
          onMouseDown={(e) => {
            if (isEditing && e.target !== textareaRef.current) {
              e.preventDefault();
              textareaRef.current?.focus();
            }
          }}
          className={`relative flex h-full w-full flex-col overflow-hidden ${verticalAlignClass} ${horizontalTextClass} ${
            isCenteredText
              ? ""
              : node.height <= 72
              ? "px-3.5 py-2.5"
              : "p-3.5"
          }`}
          style={{
            ...(shapeTextPadding
              ? {
                  padding: `${shapeTextPadding.top}px ${shapeTextPadding.right}px ${shapeTextPadding.bottom}px ${shapeTextPadding.left}px`,
                }
              : undefined),
            fontSize: `${Math.round((settings.editorFontSize ?? 15) * (node.fontScale || 1))}px`,
            fontFamily: customFontFamilyCss || "var(--editor-font-family, inherit)",
            ...(customTextColor ? { color: customTextColor } : undefined),
          }}
        >
          {isEditing ? (
            <div className="grid w-full max-h-full overflow-y-auto overflow-x-hidden no-scrollbar">
              <span
                aria-hidden="true"
                className={`invisible col-start-1 row-start-1 whitespace-pre-wrap break-words leading-relaxed ${horizontalTextClass}`}
              >
                {draftValue ? (draftValue.endsWith("\n") ? `${draftValue} ` : draftValue) : " "}
              </span>
              <textarea
                ref={textareaRef}
                autoFocus
                rows={1}
                value={draftValue}
                onChange={(e) => setDraftValue(e.target.value)}
                onBlur={() => onCommitEdit(node.id, draftValue)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Escape") {
                    e.preventDefault();
                    onCommitEdit(node.id, draftValue);
                  } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    onCommitEdit(node.id, draftValue);
                  }
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                placeholder={t("canvas.cardPlaceholder")}
                style={customTextColor ? { color: customTextColor } : undefined}
                className={`col-start-1 row-start-1 h-full w-full resize-none overflow-hidden bg-transparent placeholder:text-muted-foreground outline-none leading-relaxed select-text ${
                  customTextColor ? "" : "text-foreground"
                } ${horizontalTextClass}`}
              />
            </div>
          ) : zoom < 0.28 ? (
            <div className="flex h-full w-full items-center justify-center text-center text-xs font-semibold text-muted-foreground">
              <span className="line-clamp-2">
                {(node as CanvasTextNode).text.replace(/^#+\s*/gm, "").slice(0, 48) || t("canvas.emptyCard")}
              </span>
            </div>
          ) : (node as CanvasTextNode).text.trim() ? (
            <div
              data-canvas-scrollable="true"
              style={customTextColor ? { color: customTextColor } : undefined}
              className={`max-h-full w-full overflow-y-auto overflow-x-hidden no-scrollbar ${
                customTextColor ? "[&_p]:text-inherit [&_li]:text-inherit [&_h1]:text-inherit [&_h2]:text-inherit [&_h3]:text-inherit" : "text-foreground"
              }`}
            >
              <NoteEditorPreview
                content={(node as CanvasTextNode).text}
                format="markdown"
                fontSize={Math.round((settings.editorFontSize ?? 15) * (node.fontScale || 1))}
                fontFamily={customFontFamilyCss}
                textColor={customTextColor || undefined}
                assetBlobUrlMap={assetBlobUrlMap}
                variant="card"
                scrollable={false}
                onOpenWikilink={onOpenWikilink}
                onOpenWebUrl={onOpenWebUrl}
                onToggleTaskCheckbox={
                  readOnly
                    ? undefined
                    : (taskIndex, checked) => {
                        const currentText = (nodeRef.current as CanvasTextNode).text || "";
                        const nextText = toggleMarkdownTaskAtIndex(currentText, taskIndex, checked);
                        if (nextText !== currentText) {
                          onCommitEdit(node.id, nextText);
                        }
                      }
                }
                className={`[&_.ProseMirror]:!min-h-0 ${previewAlignClass}`}
              />
            </div>
          ) : (
            <div className={`w-full text-xs text-muted-foreground/70 ${horizontalTextClass}`}>
              {readOnly ? t("canvas.emptyCard") : t("canvas.doubleClickToEdit")}
            </div>
          )}

          {!isEditing && zoom >= 0.25 && (onZoomToNode || !readOnly) && (
            <div
              data-canvas-card-actions="true"
              className={`absolute right-2 top-2 z-[7] flex items-center gap-0.5 rounded-lg border border-border/70 bg-card/95 p-0.5 shadow-sm backdrop-blur-sm transition-opacity duration-150 ${
                isSelected
                  ? "opacity-100"
                  : "opacity-0 pointer-events-none group-hover/card:opacity-100 group-hover/card:pointer-events-auto"
              }`}
            >
              {onZoomToNode && (
                <CanvasCardZoomButton label={t("canvas.zoomToSelection")} onClick={handleZoomToThisNode} />
              )}
              {!readOnly && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartEdit(node.id);
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      aria-label={t("canvas.editCard")}
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    >
                      <PencilIcon className="h-3 w-3" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6}>{t("canvas.editCard")}</TooltipContent>
                </Tooltip>
              )}
            </div>
          )}
        </div>
        );
      })()}

      {/* ==================== 3. FILE / NOTE / MEDIA / PDF / CANVAS NODE ==================== */}
      {node.type === "file" && (
        <div
          style={{ fontFamily: "var(--app-font-family, inherit)" }}
          className="relative h-full w-full"
        >
          {/* Floating filename label above top-left border (hidden for borderless stickers) */}
          {zoom >= 0.25 && !isStickerNode && (
            <div
              onPointerDown={(e) => {
                if (isEditing) return;
                onPointerDownNode(e, node);
              }}
              className="absolute bottom-full left-0 z-[4] mb-1.5 flex max-w-[calc(100%-6.75rem)] items-center gap-1.5 select-none cursor-grab active:cursor-grabbing"
            >
              <span className="truncate text-sm font-medium text-muted-foreground/85 transition-colors group-hover/card:text-foreground">
                {fileCardDisplayName}
              </span>
              {(node as CanvasFileNode).subpath && (
                <span className="shrink-0 rounded-full bg-primary/[0.12] px-1.5 py-0.5 text-[11px] font-medium text-primary">
                  {(node as CanvasFileNode).subpath}
                </span>
              )}
            </div>
          )}

          {/* Edge-to-edge clipped body inside card frame */}
          <div
            className={`relative flex h-full w-full flex-col ${
              isStickerNode ? "overflow-visible p-1" : `overflow-hidden ${shapeRadiusClass}`
            }`}
          >
            {isLockedMatchedNote || isEncryptedNote(hydratedTextContent) ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-muted-foreground">
                <LockIcon className="h-6 w-6 opacity-75" />
                <span className="text-xs font-medium text-foreground">{t("canvas.lockedFilePreview")}</span>
              </div>
            ) : resolvedKind === "image" ? (
              resolvedMediaSrc && !mediaLoadFailed ? (
                <img
                  src={resolvedMediaSrc}
                  alt={(node as CanvasFileNode).file}
                  onError={recoverFailedMedia}
                  className={
                    isStickerNode
                      ? "h-full w-full object-contain select-none drop-shadow-sm"
                      : "h-full w-full object-cover select-none"
                  }
                  draggable={false}
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-muted/25 px-3 text-center text-muted-foreground">
                  <ImageOff className="h-5 w-5 opacity-60 shrink-0" />
                  <span className="max-w-full truncate text-[11px]">{formatDisplayFileName(fileCardRawName, showFileExtensions)}</span>
                </div>
              )
            ) : resolvedKind === "audio" ? (
              resolvedMediaSrc && !mediaLoadFailed ? (
                <div
                  onPointerDown={(e) => {
                    if (isInteractiveTarget(e.target)) {
                      e.stopPropagation();
                    }
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className="flex h-full w-full items-center"
                >
                  <AudioPlayer
                    src={resolvedMediaSrc}
                    title={fileCardRawName}
                    className="h-full w-full !border-0 !bg-transparent !shadow-none !rounded-none"
                    onError={recoverFailedMedia}
                  />
                </div>
              ) : (
                <div className="flex h-full w-full items-center justify-center gap-2 px-3 text-muted-foreground">
                  <Music className={`h-4 w-4 opacity-65 shrink-0 ${mediaLoading ? "animate-pulse" : ""}`} />
                  <span className="truncate text-[11px] font-medium">{fileFormatLabel}</span>
                </div>
              )
            ) : resolvedKind === "video" ? (
              resolvedMediaSrc && !mediaLoadFailed ? (
                <div
                  ref={videoContainerRef}
                  onPointerDown={(e) => {
                    if (isInteractiveTarget(e.target)) {
                      e.stopPropagation();
                    }
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className={`flex h-full w-full items-center justify-center overflow-hidden transition-colors duration-200 ${
                    canvasVideoReady ? "bg-black/90" : "bg-transparent"
                  }`}
                >
                  <VideoPlayer
                    src={resolvedMediaSrc}
                    title={fileCardRawName}
                    fileSize={matchedNote?.fileSize}
                    formatLabel={fileFormatLabel}
                    fitContainer
                    onReady={() => setCanvasVideoReady(true)}
                    onViewFull={onOpenMediaLightbox ? handleOpenFullscreenLightbox : undefined}
                    onError={recoverFailedMedia}
                    className="h-full w-full max-h-full max-w-full !rounded-none !border-0 !shadow-none"
                  />
                </div>
              ) : (
                <div
                  data-video-loading-placeholder={mediaLoading ? "true" : undefined}
                  className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted/25 px-3 text-center text-muted-foreground select-none"
                >
                  {headerNoteDescriptor ? (
                    <NoteIcon
                      note={headerNoteDescriptor}
                      className={`h-7 w-7 opacity-75 shrink-0 ${mediaLoading ? "animate-pulse" : ""}`}
                      alwaysShow
                    />
                  ) : (
                    <Film className={`h-7 w-7 opacity-75 shrink-0 ${mediaLoading ? "animate-pulse" : ""}`} />
                  )}
                  <span className="max-w-full truncate text-[11px] font-medium">
                    {fileCardDisplayName}
                  </span>
                  <span className="max-w-full truncate text-[10px] opacity-75">
                    {fileFormatLabel}
                  </span>
                </div>
              )
            ) : resolvedKind === "pdf" ? (
              <CanvasPdfPreview
                data={pdfBytes}
                fileName={fileCardRawName}
                fileSize={matchedNote?.fileSize}
                formatLabel={fileFormatLabel}
                note={matchedNote}
                isLoading={mediaLoading}
                compact
              />
            ) : resolvedKind === "canvas" ? (
              <CanvasMiniPreview content={effectiveTextContent} isDark={isDark} />
            ) : resolvedKind === "html" ? (
              effectiveTextContent.trim() ? (
                <div
                  onPointerDown={(e) => {
                    if (isSelected && !disableEmbeddedPointerEvents) e.stopPropagation();
                  }}
                  className={`flex h-full w-full flex-1 min-h-0 flex-col overflow-hidden ${
                    !isSelected || disableEmbeddedPointerEvents ? "pointer-events-none" : ""
                  }`}
                >
                  <NoteEditorPreview
                    content={effectiveTextContent}
                    format="html"
                    assetBlobUrlMap={assetBlobUrlMap}
                    variant="card"
                    scrollable={false}
                  />
                </div>
              ) : (
                <div className="flex h-full w-full items-center justify-center text-center text-[11px] text-muted-foreground">
                  {t("canvas.emptyFilePreview")}
                </div>
              )
            ) : resolvedKind === "docx" ? (
              docxHtmlContent ? (
                <div
                  data-canvas-scrollable="true"
                  className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar p-3.5 text-foreground"
                >
                  <NoteEditorPreview
                    content={docxHtmlContent}
                    format="docx-html"
                    assetBlobUrlMap={assetBlobUrlMap}
                    variant="card"
                    scrollable={false}
                  />
                </div>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-muted-foreground">
                  {headerNoteDescriptor && (
                    <NoteIcon note={headerNoteDescriptor} className={`h-8 w-8 opacity-75 ${mediaLoading ? "animate-pulse" : ""}`} alwaysShow />
                  )}
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span>{fileFormatLabel}</span>
                    {matchedNote?.fileSize != null && (
                      <>
                        <span>•</span>
                        <span>{formatFileSize(matchedNote.fileSize)}</span>
                      </>
                    )}
                  </div>
                </div>
              )
            ) : resolvedKind === "markdown" || resolvedKind === "plain" || resolvedKind === "code" ? (
              <div
                data-canvas-scrollable="true"
                className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar text-foreground ${
                  resolvedKind === "code" ? "p-2.5" : "p-3.5"
                }`}
              >
                {effectiveTextContent.trim() ? (
                  zoom < 0.25 ? (
                    <p className="text-xs text-muted-foreground whitespace-pre-wrap break-words">
                      {fileSnippet || effectiveTextContent.slice(0, 220)}
                    </p>
                  ) : (
                    <NoteEditorPreview
                      content={effectiveTextContent}
                      title={resolvedKind === "markdown" ? matchedNote?.title : undefined}
                      tags={matchedNote?.tags}
                      format={
                        resolvedKind === "code"
                          ? initialPreviewMeta.codeLanguage === "css"
                            ? "css"
                            : initialPreviewMeta.codeLanguage === "javascript"
                            ? "javascript"
                            : "code"
                          : resolvedKind
                      }
                      codeLanguage={initialPreviewMeta.codeLanguage}
                      assetBlobUrlMap={assetBlobUrlMap}
                      variant="card"
                      scrollable={false}
                      onOpenWikilink={onOpenWikilink}
                      onOpenWebUrl={onOpenWebUrl}
                    />
                  )
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-center text-[11px] text-muted-foreground">
                    {t("canvas.emptyFilePreview")}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-muted-foreground">
                {headerNoteDescriptor && (
                  <NoteIcon note={headerNoteDescriptor} className="h-8 w-8 opacity-75" alwaysShow />
                )}
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span>{fileFormatLabel}</span>
                  {matchedNote?.fileSize != null && (
                    <>
                      <span>•</span>
                      <span>{formatFileSize(matchedNote.fileSize)}</span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 4. WEB LINK NODE ==================== */}
      {node.type === "link" && (
        <CanvasWebPreview
          url={(node as CanvasLinkNode).url}
          title={(node as CanvasLinkNode).title}
          zoom={zoom}
          cardWidth={node.width}
          cardHeight={node.height}
          shapeRadiusClass={shapeRadiusClass}
          isSelected={isSelected}
          disablePointerEvents={disableEmbeddedPointerEvents}
          onHeaderPointerDown={handleLinkHeaderPointerDown}
          onZoomToNode={onZoomToNode ? handleZoomToThisNode : undefined}
          onEditLink={!readOnly ? handleEditLinkNode : undefined}
          onOpenWebUrl={onOpenWebUrl}
        />
      )}

      {/* ==================== HOVER / SELECTED FLOATING HEADER ACTIONS ==================== */}
      {node.type !== "link" &&
        node.type !== "text" &&
        zoom >= 0.25 &&
        !isEditing &&
        (Boolean(onZoomToNode) ||
          (node.type === "group" && !readOnly) ||
          (node.type === "file" &&
            ((resolvedKind === "image" && resolvedMediaSrc && (onOpenMediaLightbox || onOpenImageLightbox)) ||
              (resolvedKind === "video" && resolvedMediaSrc && onOpenMediaLightbox) ||
              (resolvedKind === "pdf" && pdfBytes && onOpenMediaLightbox) ||
              (matchedNote && onOpenNoteById)))) && (
        <div
          className={`absolute bottom-full right-0 z-[7] flex items-center gap-0.5 pb-1.5 transition-opacity duration-150 ${
            isSelected
              ? "opacity-100"
              : "opacity-0 pointer-events-none group-hover/card:opacity-100 group-hover/card:pointer-events-auto"
          }`}
        >
          <div
            data-canvas-card-actions="true"
            className="flex items-center gap-0.5 rounded-lg border border-border/70 bg-card/95 p-0.5 shadow-sm backdrop-blur-sm"
          >
            {onZoomToNode && (
              <CanvasCardZoomButton label={t("canvas.zoomToSelection")} onClick={handleZoomToThisNode} />
            )}
            {node.type === "group" && !readOnly && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartEdit(node.id);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label={t("canvas.editGroup")}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    <PencilIcon className="h-3 w-3" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>{t("canvas.editGroup")}</TooltipContent>
              </Tooltip>
            )}
            {node.type === "file" &&
              ((resolvedKind === "image" && resolvedMediaSrc && (onOpenMediaLightbox || onOpenImageLightbox)) ||
                (resolvedKind === "video" && resolvedMediaSrc && onOpenMediaLightbox) ||
                (resolvedKind === "pdf" && pdfBytes && onOpenMediaLightbox)) && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenFullscreenLightbox();
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      aria-label={
                        resolvedKind === "video"
                          ? t("canvas.previewVideo")
                          : resolvedKind === "pdf"
                          ? t("canvas.previewPdf")
                          : t("canvas.previewImage")
                      }
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    >
                      <Maximize2 className="h-3 w-3" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6}>
                    {resolvedKind === "video"
                      ? t("canvas.previewVideo")
                      : resolvedKind === "pdf"
                      ? t("canvas.previewPdf")
                      : t("canvas.previewImage")}
                  </TooltipContent>
                </Tooltip>
              )}
            {node.type === "file" && matchedNote && onOpenNoteById && (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenNoteById(matchedNote.id, false);
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      aria-label={t("canvas.openFile")}
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    >
                      <OpenFileIcon className="h-3 w-3" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6}>{t("canvas.openFile")}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenNoteById(matchedNote.id, true);
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      aria-label={t("canvas.openInSplitView")}
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    >
                      <ColumnsIcon className="h-3 w-3" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6}>{t("canvas.openInSplitView")}</TooltipContent>
                </Tooltip>
              </>
            )}
          </div>
        </div>
      )}

      {/* ==================== CONNECTOR PORTS (4 SIDES - SHOW EACH ON LOCAL HOVER) ==================== */}
      {!readOnly && !isEditing && !isStickerNode && CONNECTOR_PORTS.map((port) => {
        const slantedStyle: React.CSSProperties | undefined =
          node.shape === "triangle" && (port.side === "left" || port.side === "right")
            ? { [port.side]: `${Math.round(node.width * 0.25 - 16)}px` }
            : node.shape === "parallelogram" && (port.side === "left" || port.side === "right")
            ? { [port.side]: `${Math.round(Math.min(node.width * 0.22, node.height * 0.55) / 2 - 16)}px` }
            : undefined;
        return (
          <button
            key={port.side}
            type="button"
            aria-label={`${t("canvas.connectPort")} (${port.side})`}
            style={slantedStyle}
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartConnect(e, node, port.side);
            }}
            onPointerUp={() => {
              onFinishConnect(node, port.side);
            }}
            className={`group/port absolute z-[5] flex items-center justify-center rounded-full cursor-crosshair focus:outline-none ${port.className}`}
          >
            <span
              data-canvas-connector-port="true"
              className={`h-4 w-4 rounded-full border-2 shadow-sm transition-all duration-150 ${
                isConnectTargetActive
                  ? "opacity-100 scale-110 border-background bg-primary"
                  : "opacity-0 scale-75 border-primary bg-background group-hover/port:opacity-100 group-hover/port:scale-110 group-hover/port:border-background group-hover/port:bg-primary group-focus-visible/port:opacity-100 group-focus-visible/port:scale-100"
              }`}
            />
          </button>
        );
      })}

      {/* ==================== PDF-EDITOR STYLE SELECTION FRAME (FOR SELECTED STICKERS) ==================== */}
      {!readOnly && !isEditing && isStickerNode && (isSelected || isConnectTargetActive) && (() => {
        const safeZoom = Math.max(0.15, zoom || 1);
        const inv = 1 / safeZoom;
        const rotDeg = node.rotation || 0;
        const strokeW = 1.25 * inv;
        const dashLen = 4 * inv;
        const sqPx = 6 * inv;
        const hitPx = 14 * inv;
        const rotHitPx = 18 * inv;
        const rotOffsetPx = 16 * inv;

        return (
          <>
            <svg
              data-sticker-selection-frame="true"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[5] h-full w-full overflow-visible"
            >
              <rect
                x="0"
                y="0"
                width="100%"
                height="100%"
                fill="none"
                stroke="hsl(var(--primary))"
                strokeWidth={strokeW}
                strokeDasharray={`${dashLen} ${dashLen}`}
              />
            </svg>

            {/* 4 Figma-style outer-corner rotation zones (no top stem) */}
            {showResizeHandles && onStartRotate && STICKER_ROTATE_CORNERS.map(({ corner, baseAngle, offsetX, offsetY }) => (
              <div
                key={`rotate-${corner}`}
                data-sticker-rotate-zone={corner}
                role="button"
                tabIndex={-1}
                aria-label={t("sticker.rotateHandle")}
                style={{
                  width: `${rotHitPx}px`,
                  height: `${rotHitPx}px`,
                  ...(offsetX < 0 ? { left: `${-rotOffsetPx}px` } : { right: `${-rotOffsetPx}px` }),
                  ...(offsetY < 0 ? { top: `${-rotOffsetPx}px` } : { bottom: `${-rotOffsetPx}px` }),
                  cursor: getFigmaRotateCursor(baseAngle + rotDeg),
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onStartRotate(e, node);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onResetRotation?.(node.id);
                }}
                className="absolute z-[5]"
              />
            ))}

            {/* 8 crisp white square resize handles with primary border */}
            {showResizeHandles && STICKER_PDF_HANDLES.map(({ handle, positionClass }) => (
              <div
                key={handle}
                data-sticker-resize-handle={handle}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onStartResize(e, node, handle);
                }}
                style={{
                  width: `${hitPx}px`,
                  height: `${hitPx}px`,
                  cursor: getRotatedResizeCursor(handle, rotDeg),
                }}
                className={`absolute z-[7] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center ${positionClass}`}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: `${sqPx}px`,
                    height: `${sqPx}px`,
                    borderWidth: `${strokeW}px`,
                  }}
                  className="pointer-events-none block border-solid border-primary bg-white"
                />
              </div>
            ))}
          </>
        );
      })()}

      {/* ==================== RESIZE HANDLES (INVISIBLE CORNERS + EDGE RAILS FOR NON-STICKER CARDS) ==================== */}
      {!readOnly && !isEditing && !isStickerNode && showResizeHandles && RESIZE_HANDLES.map((item) => (
        <div
          key={item.handle}
          onPointerDown={(e) => {
            e.stopPropagation();
            onStartResize(e, node, item.handle);
          }}
          style={{ cursor: item.cursor }}
          className={`absolute ${item.className}`}
        />
      ))}
    </div>
  );
});
