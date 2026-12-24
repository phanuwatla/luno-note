import type { Note } from "@/hooks/useNotes";
import { imageLocalCache } from "@/components/editor/ImageNodeView";
import { audioLocalCache, getAudioMimeType } from "@/components/editor/AudioNodeView";
import { videoLocalCache, getVideoMimeType } from "@/components/editor/VideoNodeView";
import { getFileCategory } from "@/lib/fileIconUtils";
import { canUseNativeFileSystem, getStoredFileHandle, requestPermissionIfAvailable } from "@/lib/fileHandles";
import { getImageFromIndexedDb } from "@/lib/imageStore";
import { isAudioMedia, isVideoMedia, probeWebmMediaKind } from "@/lib/webmClassifier";
import { pdfSessionCleanBase64Map } from "@/components/PdfEditorView";
import { buildLunoAssetUrl } from "@/lib/urlUtils";
import { isKnownStickerCdnUrl } from "@/lib/stickerCatalog";
import { resolveCachedStickerUrl } from "@/lib/stickerStore";

export type CanvasFilePreviewKind =
  | "image"
  | "audio"
  | "video"
  | "pdf"
  | "canvas"
  | "html"
  | "code"
  | "plain"
  | "markdown"
  | "docx"
  | "binary";

export interface ResolvedFilePreviewMeta {
  kind: CanvasFilePreviewKind;
  codeLanguage?: string;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif|tiff?)$/i;
const PDF_EXT_RE = /\.pdf$/i;
const DOCX_EXT_RE = /\.docx$/i;

const EXT_TO_CODE_LANG: Record<string, string> = {
  css: "css",
  scss: "scss",
  sass: "scss",
  less: "less",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "jsx",
  ts: "typescript",
  tsx: "tsx",
  json: "json",
  json5: "json",
  py: "python",
  yaml: "yaml",
  yml: "yaml",
  toml: "ini",
  xml: "xml",
  sql: "sql",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  fish: "bash",
  ps1: "bash",
  bat: "bash",
  cmd: "bash",
  go: "go",
  rs: "rust",
  java: "java",
  c: "c",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  h: "c",
  hpp: "cpp",
  cs: "csharp",
  php: "php",
  rb: "ruby",
  swift: "swift",
  kt: "kotlin",
  kts: "kotlin",
  r: "r",
  lua: "lua",
  dart: "dart",
  graphql: "graphql",
  gql: "graphql",
  vue: "xml",
  svelte: "xml",
  ini: "ini",
  cfg: "ini",
  conf: "ini",
  config: "ini",
  env: "ini",
  dockerfile: "bash",
  makefile: "bash",
};

const PLAIN_TEXT_EXTS = new Set(["txt", "log", "text", "rtf", "csv", "tsv"]);

export function getExtensionFromPath(pathOrName?: string | null): string {
  if (!pathOrName) return "";
  const clean = pathOrName.split(/[?#]/)[0].trim().toLowerCase();
  const base = clean.split("/").pop()?.split("\\").pop() || "";
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot + 1) : "";
}

export function getImageMimeType(pathOrName: string): string {
  const lower = (pathOrName || "").toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".bmp")) return "image/bmp";
  if (lower.endsWith(".ico")) return "image/x-icon";
  if (lower.endsWith(".avif")) return "image/avif";
  if (lower.endsWith(".tif") || lower.endsWith(".tiff")) return "image/tiff";
  return "image/jpeg";
}

/**
 * Classifies any linked file node into the exact preview renderer matching
 * Luno Note's main editor capabilities.
 */
export function resolveFilePreviewMeta(
  nodeFile: string,
  matchedNote?: Note,
  subpath?: string
): ResolvedFilePreviewMeta {
  const fileName = matchedNote?.fileName || nodeFile || "";
  const ext = getExtensionFromPath(fileName);

  if (subpath === "#image" || subpath === "#sticker") {
    return { kind: "image" };
  }
  if (PDF_EXT_RE.test(fileName)) {
    return { kind: "pdf" };
  }
  if (DOCX_EXT_RE.test(fileName)) {
    return { kind: "docx" };
  }
  if (ext === "canvas" || matchedNote?.contentFormat === "canvas") {
    return { kind: "canvas" };
  }
  if (matchedNote?.fileType === "image" || IMAGE_EXT_RE.test(fileName)) {
    return { kind: "image" };
  }
  if (isAudioMedia(fileName, matchedNote)) {
    return { kind: "audio" };
  }
  if (matchedNote?.fileType === "video" || isVideoMedia(fileName, matchedNote)) {
    return { kind: "video" };
  }
  if (matchedNote?.contentFormat === "html" || ext === "html" || ext === "htm") {
    return { kind: "html" };
  }
  if (matchedNote?.contentFormat === "css" || ext === "css") {
    return { kind: "code", codeLanguage: "css" };
  }
  if (
    matchedNote?.contentFormat === "javascript" ||
    matchedNote?.contentFormat === "js" ||
    ext === "js" ||
    ext === "mjs" ||
    ext === "cjs"
  ) {
    return { kind: "code", codeLanguage: "javascript" };
  }
  if (ext && EXT_TO_CODE_LANG[ext]) {
    return { kind: "code", codeLanguage: EXT_TO_CODE_LANG[ext] };
  }
  if (matchedNote?.contentFormat === "plain" || PLAIN_TEXT_EXTS.has(ext)) {
    return { kind: "plain" };
  }

  if (matchedNote) {
    const category = getFileCategory(matchedNote);
    if (category === "image") return { kind: "image" };
    if (category === "audio") return { kind: "audio" };
    if (category === "video") return { kind: "video" };
    if (category === "canvas") return { kind: "canvas" };
    if (category === "binary") return { kind: "binary" };
    if (category === "code") return { kind: "code", codeLanguage: EXT_TO_CODE_LANG[ext] || "plaintext" };
    if (category === "text") return { kind: "plain" };
    return { kind: "markdown" };
  }

  return ext === "md" || ext === "markdown" || !ext
    ? { kind: "markdown" }
    : { kind: "binary" };
}

function buildPathCandidates(nodeFile: string, matchedNote?: Note): {
  cleanFile: string;
  matchedRelPath: string;
  candidateKeys: string[];
  fullPathProp?: string;
} {
  const cleanFile = nodeFile.replace(/\\/g, "/").replace(/^\/+/, "");
  const matchedRelPath = matchedNote?.fileName
    ? matchedNote.folderPath
      ? `${matchedNote.folderPath}/${matchedNote.fileName}`.replace(/\\/g, "/")
      : matchedNote.fileName
    : cleanFile;
  const fileNameOnly = matchedNote?.fileName || cleanFile.split("/").pop() || cleanFile;

  const candidateKeys = Array.from(
    new Set(
      [
        matchedRelPath,
        cleanFile,
        fileNameOnly,
        matchedRelPath.replace(/^attachments\//i, "attachment/"),
        matchedRelPath.replace(/^attachment\//i, "attachments/"),
        `attachments/${fileNameOnly}`,
        `attachment/${fileNameOnly}`,
      ].filter(Boolean)
    )
  );

  const fullPathProp = (matchedNote as { fullPath?: string } | undefined)?.fullPath;
  return { cleanFile, matchedRelPath, candidateKeys, fullPathProp };
}

async function resolveElectronPathCandidates(
  matchedRelPath: string,
  cleanFile: string,
  fullPathProp?: string
): Promise<string[]> {
  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  const results: string[] = [];

  if (fullPathProp) {
    results.push(fullPathProp.replace(/\\/g, "/"));
  }

  if (electronAPI?.getSavedWorkspace) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      const wsFolder = typeof saved === "string" ? saved : saved?.folderPath;
      if (wsFolder && typeof wsFolder === "string") {
        const base = wsFolder.replace(/[\\/]+$/, "").replace(/\\/g, "/");
        if (matchedRelPath) results.push(`${base}/${matchedRelPath}`);
        if (cleanFile && cleanFile !== matchedRelPath) results.push(`${base}/${cleanFile}`);
      }
    } catch {
      /* ignore */
    }
  }

  const expanded: string[] = [];
  for (const p of results) {
    expanded.push(p);
    if (p.includes("/attachment/")) {
      expanded.push(p.replace("/attachment/", "/attachments/"));
    } else if (p.includes("/attachments/")) {
      expanded.push(p.replace("/attachments/", "/attachment/"));
    }
  }
  return Array.from(new Set(expanded));
}

function base64ToUint8Array(b64: string): Uint8Array {
  const byteCharacters = atob(b64);
  const bytes = new Uint8Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    bytes[i] = byteCharacters.charCodeAt(i);
  }
  return bytes;
}

function deleteFromCacheAndRevoke(cache: Map<string, string>, key: string): void {
  if (!key) return;
  cache.delete(key);
}

export const toLunoAssetUrl = buildLunoAssetUrl;

export function evictMediaCacheEntries(params: {
  mediaKind: "image" | "audio" | "video";
  nodeFile: string;
  matchedNote?: Note;
  assetBlobUrlMap?: Map<string, string>;
  failedSrc?: string | null;
}): void {
  const { mediaKind, nodeFile, matchedNote, assetBlobUrlMap, failedSrc } = params;
  const cache =
    mediaKind === "image"
      ? imageLocalCache
      : mediaKind === "audio"
      ? audioLocalCache
      : videoLocalCache;
  const { candidateKeys } = buildPathCandidates(nodeFile, matchedNote);

  for (const key of candidateKeys) {
    deleteFromCacheAndRevoke(cache, key);
    if (assetBlobUrlMap?.has(key)) {
      const existing = assetBlobUrlMap.get(key);
      if (!failedSrc || existing === failedSrc) {
        assetBlobUrlMap.delete(key);
      }
    }
  }

  if (failedSrc) {
    for (const [k, v] of Array.from(cache.entries())) {
      if (v === failedSrc) {
        deleteFromCacheAndRevoke(cache, k);
      }
    }
    if (assetBlobUrlMap) {
      if (assetBlobUrlMap.has(failedSrc)) {
        assetBlobUrlMap.delete(failedSrc);
      }
      for (const [k, v] of Array.from(assetBlobUrlMap.entries())) {
        if (v === failedSrc) {
          assetBlobUrlMap.delete(k);
        }
      }
    }
  }
}

export async function resolveFileMediaSrc(params: {
  mediaKind: "image" | "audio" | "video";
  nodeFile: string;
  matchedNote?: Note;
  assetBlobUrlMap?: Map<string, string>;
  resolveAssetDataUrl?: (assetPath: string) => Promise<string | null>;
  bypassCache?: boolean;
  preferBufferFallback?: boolean;
}): Promise<{ src: string | null; detectedKind?: "image" | "audio" | "video" }> {
  const {
    mediaKind,
    nodeFile,
    matchedNote,
    assetBlobUrlMap,
    resolveAssetDataUrl,
    bypassCache = false,
    preferBufferFallback = false,
  } = params;
  const cache =
    mediaKind === "image"
      ? imageLocalCache
      : mediaKind === "audio"
      ? audioLocalCache
      : videoLocalCache;
  const mimeType =
    mediaKind === "image"
      ? getImageMimeType(matchedNote?.fileName || nodeFile)
      : mediaKind === "audio"
      ? getAudioMimeType(matchedNote?.fileName || nodeFile)
      : getVideoMimeType(matchedNote?.fileName || nodeFile);

  const directContent = matchedNote?.content;
  if (
    directContent &&
    (directContent.startsWith("data:") ||
      directContent.startsWith("blob:") ||
      directContent.startsWith("http://") ||
      directContent.startsWith("https://"))
  ) {
    return { src: directContent, detectedKind: mediaKind };
  }

  if (
    nodeFile &&
    (nodeFile.startsWith("http://") || nodeFile.startsWith("https://"))
  ) {
    if (mediaKind === "image" && nodeFile.startsWith("https://") && isKnownStickerCdnUrl(nodeFile)) {
      const cachedStickerUrl = await resolveCachedStickerUrl(nodeFile);
      if (cachedStickerUrl) {
        return { src: cachedStickerUrl, detectedKind: "image" };
      }
    }
    return { src: nodeFile, detectedKind: mediaKind };
  }

  const { cleanFile, matchedRelPath, candidateKeys, fullPathProp } = buildPathCandidates(
    nodeFile,
    matchedNote
  );
  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  const isElectronRuntime = Boolean(electronAPI);

  if (!bypassCache) {
    for (const key of candidateKeys) {
      const cached = assetBlobUrlMap?.get(key) || cache.get(key);
      if (
        cached &&
        (!cached.startsWith("luno-asset:") || (isElectronRuntime && mediaKind === "video"))
      ) {
        return { src: cached, detectedKind: mediaKind };
      }
    }
  }

  const probeIfWebm = async (url: string): Promise<"image" | "audio" | "video"> => {
    if (mediaKind === "image") return "image";
    const ext = getExtensionFromPath(matchedNote?.fileName || nodeFile);
    if (ext !== "webm") return mediaKind;
    try {
      return await probeWebmMediaKind(url, matchedNote?.fileName || nodeFile);
    } catch {
      return mediaKind;
    }
  };

  // 1. Electron IPC
  if (electronAPI) {
    try {
      const pathCandidates = await resolveElectronPathCandidates(
        matchedRelPath,
        cleanFile,
        fullPathProp
      );

      // Prefer range-streamed luno-asset:/// URLs for verified Electron videos so large files preview instantly without full-file IPC copies or blob revocation issues
      if (mediaKind === "video" && !preferBufferFallback && electronAPI.fileExists) {
        for (const candidate of pathCandidates) {
          const exists = await electronAPI.fileExists(candidate);
          if (exists) {
            const assetUrl = toLunoAssetUrl(candidate);
            const detected = await probeIfWebm(assetUrl);
            const targetCache = detected === "audio" ? audioLocalCache : videoLocalCache;
            targetCache.set(matchedRelPath, assetUrl);
            targetCache.set(cleanFile, assetUrl);
            return { src: assetUrl, detectedKind: detected };
          }
        }
      }

      for (const candidate of pathCandidates) {
        if (mediaKind === "image" && electronAPI.readImageDataUrl) {
          const dataUrl = await electronAPI.readImageDataUrl(candidate);
          if (dataUrl) {
            cache.set(matchedRelPath, dataUrl);
            cache.set(cleanFile, dataUrl);
            return { src: dataUrl, detectedKind: "image" };
          }
        }
        if (electronAPI.readFileBuffer) {
          const buf = await electronAPI.readFileBuffer(candidate);
          if (buf && buf.byteLength > 0) {
            const blobPart: BlobPart = buf instanceof ArrayBuffer ? buf : new Uint8Array(buf);
            const blobUrl = URL.createObjectURL(new Blob([blobPart], { type: mimeType }));
            const detected = await probeIfWebm(blobUrl);
            const targetCache =
              detected === "image"
                ? imageLocalCache
                : detected === "audio"
                ? audioLocalCache
                : videoLocalCache;
            targetCache.set(matchedRelPath, blobUrl);
            targetCache.set(cleanFile, blobUrl);
            return { src: blobUrl, detectedKind: detected };
          }
        }
        if (mediaKind !== "image" && electronAPI.readImageDataUrl) {
          const dataUrl = await electronAPI.readImageDataUrl(candidate);
          if (dataUrl) {
            const detected = await probeIfWebm(dataUrl);
            const targetCache = detected === "audio" ? audioLocalCache : videoLocalCache;
            targetCache.set(matchedRelPath, dataUrl);
            targetCache.set(cleanFile, dataUrl);
            return { src: dataUrl, detectedKind: detected };
          }
        }
        if (electronAPI.readFileBase64) {
          const b64 = await electronAPI.readFileBase64(candidate);
          if (b64) {
            const dataUrl = `data:${mimeType};base64,${b64}`;
            const detected = await probeIfWebm(dataUrl);
            const targetCache =
              detected === "image"
                ? imageLocalCache
                : detected === "audio"
                ? audioLocalCache
                : videoLocalCache;
            targetCache.set(matchedRelPath, dataUrl);
            targetCache.set(cleanFile, dataUrl);
            return { src: dataUrl, detectedKind: detected };
          }
        }
      }
    } catch {
      /* fall through to asset resolver */
    }
  }

  // 2. Editor root-anchored + relative asset resolver
  if (resolveAssetDataUrl) {
    try {
      const rootAnchored = await resolveAssetDataUrl(`/${matchedRelPath}`);
      if (rootAnchored) {
        return { src: rootAnchored, detectedKind: await probeIfWebm(rootAnchored) };
      }
      const relativeFallback = await resolveAssetDataUrl(nodeFile);
      if (relativeFallback) {
        return { src: relativeFallback, detectedKind: await probeIfWebm(relativeFallback) };
      }
    } catch {
      /* ignore */
    }
  }

  // 3. Web File System Access API fallback
  if (matchedNote && canUseNativeFileSystem()) {
    try {
      const handle = await getStoredFileHandle(matchedNote.id);
      if (handle) {
        const perm = await requestPermissionIfAvailable(handle, "read");
        if (perm === "granted") {
          const file = await handle.getFile();
          const url = URL.createObjectURL(file);
          const detected = await probeIfWebm(url);
          const targetCache =
            detected === "image"
              ? imageLocalCache
              : detected === "audio"
              ? audioLocalCache
              : videoLocalCache;
          targetCache.set(matchedRelPath, url);
          return { src: url, detectedKind: detected };
        }
      }
    } catch {
      /* ignore */
    }
  }

  // 4. IndexedDB image fallback (supports workspace notes and web-only custom stickers/uploads)
  if (mediaKind === "image") {
    try {
      const idbKeys = [
        ...(matchedNote ? [matchedNote.id] : []),
        ...candidateKeys,
      ];
      for (const key of idbKeys) {
        const idbBlob = await getImageFromIndexedDb(key);
        if (idbBlob) {
          const url = URL.createObjectURL(idbBlob);
          imageLocalCache.set(matchedRelPath, url);
          imageLocalCache.set(cleanFile, url);
          return { src: url, detectedKind: "image" };
        }
      }
    } catch {
      /* ignore */
    }
  }

  // 5. Custom luno-asset protocol fallback in Electron
  if (fullPathProp) {
    return {
      src: toLunoAssetUrl(fullPathProp),
      detectedKind: mediaKind,
    };
  }

  return { src: null, detectedKind: mediaKind };
}

export async function resolveFileBinaryData(params: {
  nodeFile: string;
  matchedNote?: Note;
  resolveAssetDataUrl?: (assetPath: string) => Promise<string | null>;
}): Promise<Uint8Array | null> {
  const { nodeFile, matchedNote, resolveAssetDataUrl } = params;

  const directContent = matchedNote?.content;
  if (directContent) {
    if (directContent.startsWith("data:") && directContent.includes(";base64,")) {
      try {
        return base64ToUint8Array(directContent.split(";base64,")[1] || "");
      } catch {
        /* ignore */
      }
    }
    if (
      directContent.startsWith("blob:") ||
      directContent.startsWith("http://") ||
      directContent.startsWith("https://")
    ) {
      try {
        const res = await fetch(directContent);
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 0) return new Uint8Array(buf);
      } catch {
        /* ignore */
      }
    }
  }

  const { cleanFile, matchedRelPath, fullPathProp } = buildPathCandidates(nodeFile, matchedNote);

  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI) {
    try {
      const pathCandidates = await resolveElectronPathCandidates(
        matchedRelPath,
        cleanFile,
        fullPathProp
      );
      for (const candidate of pathCandidates) {
        if (electronAPI.readFileBuffer) {
          const buf = await electronAPI.readFileBuffer(candidate);
          if (buf && buf.byteLength > 0) {
            return new Uint8Array(buf);
          }
        }
        if (electronAPI.readFileBase64) {
          const b64 = await electronAPI.readFileBase64(candidate);
          if (b64) {
            return base64ToUint8Array(b64);
          }
        }
      }
    } catch {
      /* fall through */
    }
  }

  if (matchedNote && canUseNativeFileSystem()) {
    try {
      const handle = await getStoredFileHandle(matchedNote.id);
      if (handle) {
        const perm = await requestPermissionIfAvailable(handle, "read");
        if (perm === "granted") {
          const file = await handle.getFile();
          const buf = await file.arrayBuffer();
          if (buf.byteLength > 0) return new Uint8Array(buf);
        }
      }
    } catch {
      /* ignore */
    }
  }

  if (resolveAssetDataUrl) {
    try {
      const assetUrl =
        (await resolveAssetDataUrl(`/${matchedRelPath}`)) ||
        (await resolveAssetDataUrl(nodeFile));
      if (assetUrl) {
        const res = await fetch(assetUrl);
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 0) return new Uint8Array(buf);
      }
    } catch {
      /* ignore */
    }
  }

  // Fallback to active Editor clean session base64 if disk/handle did not yield bytes
  if (matchedNote) {
    const sessionB64 = pdfSessionCleanBase64Map.get(matchedNote.id);
    if (sessionB64) {
      try {
        return base64ToUint8Array(sessionB64);
      } catch {
        /* ignore */
      }
    }
  }

  return null;
}

export async function resolveFileTextContent(params: {
  nodeFile: string;
  matchedNote?: Note;
  resolveAssetDataUrl?: (assetPath: string) => Promise<string | null>;
}): Promise<string | null> {
  const { nodeFile, matchedNote, resolveAssetDataUrl } = params;
  if (matchedNote?.content && matchedNote.content.length > 0) {
    return matchedNote.content;
  }

  const { cleanFile, matchedRelPath, fullPathProp } = buildPathCandidates(nodeFile, matchedNote);
  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI?.readFileContent) {
    try {
      const pathCandidates = await resolveElectronPathCandidates(
        matchedRelPath,
        cleanFile,
        fullPathProp
      );
      for (const candidate of pathCandidates) {
        const txt = await electronAPI.readFileContent(candidate);
        if (txt && txt.length > 0) return txt;
      }
    } catch {
      /* ignore */
    }
  }

  if (matchedNote && canUseNativeFileSystem()) {
    try {
      const handle = await getStoredFileHandle(matchedNote.id);
      if (handle) {
        const perm = await requestPermissionIfAvailable(handle, "read");
        if (perm === "granted") {
          const file = await handle.getFile();
          const text = await file.text();
          if (text) return text;
        }
      }
    } catch {
      /* ignore */
    }
  }

  if (resolveAssetDataUrl) {
    try {
      const assetUrl =
        (await resolveAssetDataUrl(`/${matchedRelPath}`)) ||
        (await resolveAssetDataUrl(nodeFile));
      if (assetUrl) {
        const res = await fetch(assetUrl);
        const text = await res.text();
        if (text) return text;
      }
    } catch {
      /* ignore */
    }
  }

  return null;
}
