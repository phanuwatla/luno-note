/**
 * Editor Background Image Storage & Reactive Cache
 *
 * Persists the user's custom editor background image without touching the 5MB
 * localStorage quota:
 * 1. Electron workspace (.luno/editor-background.json + .luno/editor-background.bin)
 * 2. Web File System Access API (.luno/editor-background.json + .luno/editor-background.bin)
 * 3. IndexedDB fallback via src/lib/imageStore.ts (key: "luno-editor-background")
 *
 * Also caches a single Object URL in memory so multiple open tabs & split panes
 * share one decoded image without redundant disk/IDB reads.
 */

import {
  saveImageToIndexedDb,
  getImageFromIndexedDb,
  deleteImageFromIndexedDb,
} from "@/lib/imageStore";
import { getStoredFileHandle, requestPermissionIfAvailable } from "@/lib/fileHandles";

export const EDITOR_BACKGROUND_CHANGED_EVENT = "luno:editor-background-changed";
export const EDITOR_BACKGROUND_IDB_KEY = "luno-editor-background";
export const EDITOR_BACKGROUND_META_IDB_KEY = "luno-editor-background-meta";
export const MAX_EDITOR_BACKGROUND_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_IMAGE_MIME_RE = /^image\/(png|jpe?g|webp|gif|svg\+xml|bmp|avif|x-icon|vnd\.microsoft\.icon)$/i;

export interface EditorBackgroundMeta {
  fileName: string;
  mimeType: string;
  fileSize: number;
  updatedAt: number;
}

export interface LoadedEditorBackground {
  url: string | null;
  meta: EditorBackgroundMeta | null;
}

let currentWorkspaceHandle: FileSystemDirectoryHandle | null = null;
let cachedObjectUrl: string | null = null;
let cachedMeta: EditorBackgroundMeta | null = null;
let hasLoadedCache = false;
let pendingLoadPromise: Promise<LoadedEditorBackground> | null = null;

export function setEditorBackgroundWorkspaceHandle(handle: FileSystemDirectoryHandle | null): void {
  if (currentWorkspaceHandle !== handle) {
    currentWorkspaceHandle = handle;
    invalidateEditorBackgroundCache();
  }
}

export function getEditorBackgroundWorkspaceHandle(): FileSystemDirectoryHandle | null {
  return currentWorkspaceHandle;
}

export function invalidateEditorBackgroundCache(): void {
  hasLoadedCache = false;
  pendingLoadPromise = null;
}

function scheduleRevokeUrl(url: string | null): void {
  if (!url || !url.startsWith("blob:")) return;
  const doRevoke = () => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore revoke errors
    }
  };
  if (typeof setTimeout === "function") {
    setTimeout(doRevoke, 5000);
  } else {
    doRevoke();
  }
}

function revokeCachedUrlImmediate(): void {
  if (cachedObjectUrl && cachedObjectUrl.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(cachedObjectUrl);
    } catch {
      // ignore revoke errors
    }
  }
  cachedObjectUrl = null;
}

function emitBackgroundChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EDITOR_BACKGROUND_CHANGED_EVENT));
  }
}

function inferImageMimeType(fileName: string, fallbackType?: string): string {
  if (fallbackType && ALLOWED_IMAGE_MIME_RE.test(fallbackType)) {
    return fallbackType;
  }
  const lower = (fileName || "").toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".bmp")) return "image/bmp";
  if (lower.endsWith(".avif")) return "image/avif";
  if (lower.endsWith(".ico")) return "image/x-icon";
  return "image/png";
}

function isSupportedImageFile(file: File | Blob, fileName: string): boolean {
  if (file.type && ALLOWED_IMAGE_MIME_RE.test(file.type)) {
    return true;
  }
  return /\.(png|jpe?g|webp|gif|svg|bmp|avif|ico)$/i.test(fileName || "");
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function dataUrlToBlob(dataUrl: string, fallbackFileName = "background.png"): Blob | null {
  const match = dataUrl.match(/^data:([^;,]+)?(?:;charset=[^;,]+)?(;base64)?,(.*)$/i);
  if (!match) return null;
  const rawMime = match[1]?.trim() || inferImageMimeType(fallbackFileName);
  const isBase64 = Boolean(match[2]);
  const payload = match[3] || "";
  try {
    if (isBase64) {
      return base64ToBlob(payload.replace(/\s+/g, ""), rawMime);
    }
    return new Blob([decodeURIComponent(payload)], { type: rawMime });
  } catch {
    return null;
  }
}

export interface ResolveWorkspaceImageBlobParams {
  fileName: string;
  folderPath?: string;
  relativePath?: string;
  fullPath?: string;
  content?: string;
  blobUrl?: string;
  noteId?: string;
}

/**
 * Resolves a workspace image into a Blob without relying solely on `fetch("blob:...")`,
 * which fails under Electron's `file://` origin.
 */
export async function resolveWorkspaceImageBlob(
  params: ResolveWorkspaceImageBlobParams
): Promise<Blob | null> {
  const fileName = params.fileName || "background.png";
  const mimeType = inferImageMimeType(fileName);

  // 1. Direct data: URL decoding (zero fetch, immune to Electron file:// & CSP)
  for (const candidate of [params.blobUrl, params.content]) {
    if (candidate && candidate.startsWith("data:")) {
      const decoded = dataUrlToBlob(candidate, fileName);
      if (decoded && decoded.size > 0) return decoded;
    }
  }

  // 2. Electron workspace native disk read (most reliable in desktop Electron)
  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI && (electronAPI.readFileBase64 || electronAPI.readImageDataUrl)) {
    const candidatePaths: string[] = [];
    if (params.fullPath) {
      candidatePaths.push(params.fullPath);
    }
    if (electronAPI.getSavedWorkspace) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        const workspaceRoot = saved?.folderPath || saved?.path;
        if (workspaceRoot) {
          const cleanFolder = (params.folderPath || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
          if (cleanFolder) {
            candidatePaths.push(`${workspaceRoot}/${cleanFolder}/${fileName}`);
          } else {
            candidatePaths.push(`${workspaceRoot}/${fileName}`);
          }
          if (params.relativePath) {
            let decodedRel = params.relativePath;
            try {
              decodedRel = decodeURIComponent(params.relativePath);
            } catch {
              // keep raw relativePath
            }
            const cleanRel = decodedRel.replace(/\\/g, "/").replace(/^(\.\/|\.\.\/)+/, "").replace(/^\/+/, "");
            if (cleanRel) {
              const fromRel = `${workspaceRoot}/${cleanRel}`;
              if (!candidatePaths.includes(fromRel)) {
                candidatePaths.push(fromRel);
              }
            }
          }
        }
      } catch {
        // ignore saved workspace lookup errors
      }
    }

    for (const fullPath of candidatePaths) {
      if (electronAPI.readFileBase64) {
        try {
          const base64 = await electronAPI.readFileBase64(fullPath);
          if (base64) {
            return base64ToBlob(base64, mimeType);
          }
        } catch {
          // try next method/path
        }
      }
      if (electronAPI.readImageDataUrl) {
        try {
          const dataUrl = await electronAPI.readImageDataUrl(fullPath);
          if (dataUrl) {
            const decoded = dataUrlToBlob(dataUrl, fileName);
            if (decoded && decoded.size > 0) return decoded;
          }
        } catch {
          // try next path
        }
      }
    }
  }

  // 3. Web File System Access API (workspace directory handle or stored file handle)
  if (currentWorkspaceHandle) {
    try {
      let targetDir = currentWorkspaceHandle;
      const cleanFolder = (params.folderPath || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
      if (cleanFolder) {
        for (const seg of cleanFolder.split("/").filter(Boolean)) {
          targetDir = await targetDir.getDirectoryHandle(seg, { create: false });
        }
      }
      const fileHandle = await targetDir.getFileHandle(fileName, { create: false });
      const file = await fileHandle.getFile();
      if (file && file.size > 0) return file;
    } catch {
      // fall through
    }
  }

  if (params.noteId) {
    try {
      const handle = await getStoredFileHandle(params.noteId);
      if (handle) {
        const perm = await requestPermissionIfAvailable(handle, "read");
        if (perm === "granted") {
          const file = await handle.getFile();
          if (file && file.size > 0) return file;
        }
      }
    } catch {
      // fall through
    }
  }

  // 4. Browser fetch fallback (blob: or http(s): URLs) — isolated try/catch
  for (const candidate of [params.blobUrl, params.content]) {
    if (
      candidate &&
      (candidate.startsWith("blob:") ||
        candidate.startsWith("http://") ||
        candidate.startsWith("https://"))
    ) {
      try {
        const res = await fetch(candidate);
        if (res.ok) {
          const fetchedBlob = await res.blob();
          if (fetchedBlob && fetchedBlob.size > 0) return fetchedBlob;
        }
      } catch {
        // ignore fetch failure (e.g. Electron file:// origin)
      }
    }
  }

  return null;
}

function setCachedResult(blob: Blob | null, meta: EditorBackgroundMeta | null): LoadedEditorBackground {
  const previousUrl = cachedObjectUrl;
  let nextUrl: string | null = null;
  if (blob) {
    try {
      nextUrl = URL.createObjectURL(blob);
    } catch {
      nextUrl = null;
    }
  }
  cachedObjectUrl = nextUrl;
  cachedMeta = meta;
  hasLoadedCache = true;
  if (previousUrl && previousUrl !== nextUrl) {
    scheduleRevokeUrl(previousUrl);
  }
  return { url: cachedObjectUrl, meta: cachedMeta };
}

/**
 * Validates and saves a custom editor background image (from file upload or workspace image blob).
 */
export async function saveEditorBackgroundImage(
  fileOrBlob: File | Blob,
  explicitFileName?: string
): Promise<{ token: string; meta: EditorBackgroundMeta; url: string | null }> {
  const fileName =
    explicitFileName ||
    (fileOrBlob instanceof File ? fileOrBlob.name : "background.png") ||
    "background.png";

  if (!isSupportedImageFile(fileOrBlob, fileName)) {
    throw new Error("UNSUPPORTED_IMAGE_FORMAT");
  }

  if (fileOrBlob.size > MAX_EDITOR_BACKGROUND_BYTES) {
    throw new Error("IMAGE_TOO_LARGE");
  }

  const mimeType = inferImageMimeType(fileName, fileOrBlob.type);
  const normalizedBlob =
    fileOrBlob.type === mimeType
      ? fileOrBlob
      : new Blob([await fileOrBlob.arrayBuffer()], { type: mimeType });

  const meta: EditorBackgroundMeta = {
    fileName,
    mimeType,
    fileSize: normalizedBlob.size,
    updatedAt: Date.now(),
  };

  // 1. Always save to IndexedDB (fast local fallback, works without a workspace)
  await saveImageToIndexedDb(EDITOR_BACKGROUND_IDB_KEY, normalizedBlob);
  try {
    const metaBlob = new Blob([JSON.stringify(meta)], { type: "application/json" });
    await saveImageToIndexedDb(EDITOR_BACKGROUND_META_IDB_KEY, metaBlob);
  } catch {
    // ignore meta IDB failure
  }

  // 2. Persist in Electron workspace (.luno/editor-background.bin + .json) if available
  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileBase64 && electronAPI?.writeFileContent) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const buffer = await normalizedBlob.arrayBuffer();
        const base64 = arrayBufferToBase64(buffer);
        await electronAPI.writeFileBase64({
          fullPath: `${saved.folderPath}/.luno/editor-background.bin`,
          base64,
        });
        await electronAPI.writeFileContent({
          fullPath: `${saved.folderPath}/.luno/editor-background.json`,
          content: JSON.stringify(meta, null, 2),
        });
      }
    } catch (err) {
      console.warn("[EditorBackground] Failed to persist background in Electron workspace:", err);
    }
  } else if (currentWorkspaceHandle) {
    // 3. Persist via Web File System Access API
    try {
      const lunoDir = await currentWorkspaceHandle.getDirectoryHandle(".luno", { create: true });
      const binHandle = await lunoDir.getFileHandle("editor-background.bin", { create: true });
      const binWritable = await binHandle.createWritable();
      await binWritable.write(normalizedBlob);
      await binWritable.close();

      const metaHandle = await lunoDir.getFileHandle("editor-background.json", { create: true });
      const metaWritable = await metaHandle.createWritable();
      await metaWritable.write(JSON.stringify(meta, null, 2));
      await metaWritable.close();
    } catch (err) {
      console.warn("[EditorBackground] Failed to persist background in Web workspace:", err);
    }
  }

  const loaded = setCachedResult(normalizedBlob, meta);
  emitBackgroundChanged();

  return {
    token: `custom:${meta.updatedAt}`,
    meta,
    url: loaded.url,
  };
}

/**
 * Loads the persisted editor background image from workspace (.luno/) or IndexedDB.
 */
export async function loadEditorBackgroundImage(forceReload = false): Promise<LoadedEditorBackground> {
  if (!forceReload && hasLoadedCache) {
    return { url: cachedObjectUrl, meta: cachedMeta };
  }
  if (pendingLoadPromise) {
    return pendingLoadPromise;
  }

  const task = (async (): Promise<LoadedEditorBackground> => {
    const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;

    // 1. Try Electron workspace .luno/editor-background.bin
    if (electronAPI?.getSavedWorkspace && electronAPI?.readFileBase64 && electronAPI?.readFileContent) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          const metaPath = `${saved.folderPath}/.luno/editor-background.json`;
          const binPath = `${saved.folderPath}/.luno/editor-background.bin`;
          const metaStr = await electronAPI.readFileContent(metaPath);
          if (metaStr) {
            const parsedMeta = JSON.parse(metaStr) as EditorBackgroundMeta;
            const base64 = await electronAPI.readFileBase64(binPath);
            if (base64) {
              const mimeType = inferImageMimeType(parsedMeta.fileName, parsedMeta.mimeType);
              const blob = base64ToBlob(base64, mimeType);
              return setCachedResult(blob, {
                fileName: parsedMeta.fileName || "background.png",
                mimeType,
                fileSize: parsedMeta.fileSize || blob.size,
                updatedAt: parsedMeta.updatedAt || Date.now(),
              });
            }
          }
        }
      } catch {
        // Fall through to Web FSA / IndexedDB
      }
    }

    // 2. Try Web File System Access API
    if (currentWorkspaceHandle) {
      try {
        const lunoDir = await currentWorkspaceHandle.getDirectoryHandle(".luno", { create: false });
        const metaHandle = await lunoDir.getFileHandle("editor-background.json", { create: false });
        const metaText = await (await metaHandle.getFile()).text();
        const parsedMeta = JSON.parse(metaText) as EditorBackgroundMeta;

        const binHandle = await lunoDir.getFileHandle("editor-background.bin", { create: false });
        const binFile = await binHandle.getFile();
        const mimeType = inferImageMimeType(parsedMeta.fileName, parsedMeta.mimeType);
        const blob = new Blob([await binFile.arrayBuffer()], { type: mimeType });
        return setCachedResult(blob, {
          fileName: parsedMeta.fileName || "background.png",
          mimeType,
          fileSize: parsedMeta.fileSize || blob.size,
          updatedAt: parsedMeta.updatedAt || Date.now(),
        });
      } catch {
        // Fall through to IndexedDB
      }
    }

    // 3. Fallback: IndexedDB
    try {
      const blob = await getImageFromIndexedDb(EDITOR_BACKGROUND_IDB_KEY);
      if (blob) {
        let meta: EditorBackgroundMeta | null = null;
        try {
          const metaBlob = await getImageFromIndexedDb(EDITOR_BACKGROUND_META_IDB_KEY);
          if (metaBlob) {
            meta = JSON.parse(await metaBlob.text()) as EditorBackgroundMeta;
          }
        } catch {
          // ignore meta read error
        }
        return setCachedResult(
          blob,
          meta || {
            fileName: "background.png",
            mimeType: blob.type || "image/png",
            fileSize: blob.size,
            updatedAt: Date.now(),
          }
        );
      }
    } catch {
      // ignore IDB read error
    }

    return setCachedResult(null, null);
  })();

  pendingLoadPromise = task;
  const prevUrlBeforeLoad = cachedObjectUrl;
  try {
    const result = await task;
    if (forceReload && result.url !== prevUrlBeforeLoad) {
      emitBackgroundChanged();
    }
    return result;
  } finally {
    if (pendingLoadPromise === task) {
      pendingLoadPromise = null;
    }
  }
}

/**
 * Deletes the persisted editor background image from IndexedDB and workspace (.luno/).
 */
export async function clearEditorBackgroundImage(): Promise<void> {
  await deleteImageFromIndexedDb(EDITOR_BACKGROUND_IDB_KEY);
  await deleteImageFromIndexedDb(EDITOR_BACKGROUND_META_IDB_KEY);

  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI?.getSavedWorkspace && electronAPI?.deleteFile) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        await electronAPI.deleteFile(`${saved.folderPath}/.luno/editor-background.bin`).catch(() => {});
        await electronAPI.deleteFile(`${saved.folderPath}/.luno/editor-background.json`).catch(() => {});
      }
    } catch {
      // ignore workspace cleanup error
    }
  } else if (currentWorkspaceHandle) {
    try {
      const lunoDir = await currentWorkspaceHandle.getDirectoryHandle(".luno", { create: false });
      await lunoDir.removeEntry("editor-background.bin").catch(() => {});
      await lunoDir.removeEntry("editor-background.json").catch(() => {});
    } catch {
      // ignore workspace cleanup error
    }
  }

  setCachedResult(null, null);
  emitBackgroundChanged();
}

/**
 * Returns the synchronously cached background result if already loaded.
 */
export function getCachedEditorBackground(): LoadedEditorBackground & { isLoaded: boolean } {
  return { url: cachedObjectUrl, meta: cachedMeta, isLoaded: hasLoadedCache };
}

/**
 * Test-only reset helper to cleanly clear module cache between unit tests.
 */
export function __resetEditorBackgroundStoreForTests(): void {
  revokeCachedUrlImmediate();
  cachedMeta = null;
  hasLoadedCache = false;
  pendingLoadPromise = null;
  currentWorkspaceHandle = null;
}
