/**
 * Offline-first IndexedDB storage & CDN cache for Luno Note Stickers:
 * - `assetCache`: Caches fetched CDN sticker blobs (Fluent Emoji 3D, Iconify, OpenMoji) for offline use.
 * - `packCache`: Caches bulk @iconify-json pack definitions from jsDelivr for instant, rate-limit-free browsing/search.
 * - `customStickers`: Stores user-imported PNG / WebP / SVG / GIF stickers persistently across sessions.
 */

import { saveImageToIndexedDb } from "./imageStore";
import {
  buildIconifySvgMarkup,
  buildIconifySvgUrl,
  CURATED_STICKERS_BY_PACK,
  formatStickerSlugToLabel,
  getStickerFallbackUrls,
  ICONIFY_JSON_PACK_PREFIX,
  ICONIFY_PREFIX_TO_PACK,
  parseIconifyStickerUrl,
  removeRecentStickerById,
  sanitizeSvgMarkup,
  type IconifyJsonPackId,
  type StickerItem,
} from "./stickerCatalog";

const DB_NAME = "luno-note-sticker-store";
const DB_VERSION = 1;
const STORE_ASSET_CACHE = "assetCache";
const STORE_PACK_CACHE = "packCache";
const STORE_CUSTOM_STICKERS = "customStickers";

const MAX_CACHED_ASSETS = 500;
const MAX_MEMORY_BLOB_URLS = 350;
const MAX_CUSTOM_STICKER_BYTES = 5 * 1024 * 1024; // 5 MB
const PACK_SOFT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const ALLOWED_CUSTOM_MIME_TYPES = new Set([
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);

const ALLOWED_CUSTOM_EXT_RE = /\.(png|webp|gif|svg)$/i;

export interface CachedAssetRecord {
  url: string;
  blob: Blob;
  mimeType: string;
  updatedAt: number;
}

export interface IconifyIconGlyph {
  body: string;
  width?: number;
  height?: number;
  left?: number;
  top?: number;
}

export interface CachedIconifyPackRecord {
  prefix: string;
  width: number;
  height: number;
  icons: Record<string, IconifyIconGlyph>;
  updatedAt: number;
}

export interface CustomStickerRecord {
  id: string;
  name: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

export interface CustomStickerViewItem extends StickerItem {
  customStickerId: string;
  previewUrl: string;
  createdAt: number;
}

// ============================================================================
// In-Memory Caches
// ============================================================================
const memoryBlobUrlCache = new Map<string, string>();
const inFlightUrlResolutions = new Map<string, Promise<string | null>>();
const memoryPackCache = new Map<string, CachedIconifyPackRecord>();
const inFlightPackLoads = new Map<IconifyJsonPackId, Promise<StickerItem[]>>();
const customBlobUrlCache = new Map<string, string>();

function setMemoryBlobUrl(key: string, blobUrl: string): void {
  if (memoryBlobUrlCache.size >= MAX_MEMORY_BLOB_URLS && !memoryBlobUrlCache.has(key)) {
    const oldestKey = memoryBlobUrlCache.keys().next().value;
    if (oldestKey) {
      memoryBlobUrlCache.delete(oldestKey);
    }
  }
  memoryBlobUrlCache.set(key, blobUrl);
}

/**
 * Exposes memory cache lookup synchronously for instant initial renders.
 */
export function getMemoryCachedStickerUrl(canonicalUrl: string): string | null {
  return memoryBlobUrlCache.get(canonicalUrl) || null;
}

/**
 * Clears in-memory sticker caches (intended for tests).
 */
export function clearStickerMemoryCaches(): void {
  memoryBlobUrlCache.clear();
  inFlightUrlResolutions.clear();
  memoryPackCache.clear();
  inFlightPackLoads.clear();
  customBlobUrlCache.clear();
}

// ============================================================================
// IndexedDB Layer
// ============================================================================
function openStickerDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not supported"));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_ASSET_CACHE)) {
        db.createObjectStore(STORE_ASSET_CACHE, { keyPath: "url" });
      }
      if (!db.objectStoreNames.contains(STORE_PACK_CACHE)) {
        db.createObjectStore(STORE_PACK_CACHE, { keyPath: "prefix" });
      }
      if (!db.objectStoreNames.contains(STORE_CUSTOM_STICKERS)) {
        db.createObjectStore(STORE_CUSTOM_STICKERS, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open sticker IndexedDB"));
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  try {
    const db = await openStickerDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

async function idbPut<T>(storeName: string, record: T): Promise<void> {
  try {
    const db = await openStickerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    /* ignore IndexedDB write failures in restricted environments */
  }
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  try {
    const db = await openStickerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    /* ignore */
  }
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openStickerDb();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

async function pruneAssetCacheIfNeeded(): Promise<void> {
  try {
    const all = await idbGetAll<CachedAssetRecord>(STORE_ASSET_CACHE);
    if (all.length <= MAX_CACHED_ASSETS) return;
    all.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
    const excess = all.length - MAX_CACHED_ASSETS;
    const db = await openStickerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ASSET_CACHE, "readwrite");
      const store = tx.objectStore(STORE_ASSET_CACHE);
      for (let i = 0; i < excess; i++) {
        store.delete(all[i].url);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    /* ignore prune errors */
  }
}

// ============================================================================
// Blob & Data URL Helpers
// ============================================================================
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read blob as data URL"));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader error"));
    reader.readAsDataURL(blob);
  });
}

function createSafeBlobUrl(blob: Blob): string | null {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return null;
  }
  try {
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

function getExtensionFromMimeOrName(mimeType: string, fallbackName = ""): string {
  const lowerMime = (mimeType || "").toLowerCase();
  if (lowerMime === "image/webp") return "webp";
  if (lowerMime === "image/gif") return "gif";
  if (lowerMime === "image/svg+xml") return "svg";
  if (lowerMime === "image/png") return "png";
  const match = fallbackName.toLowerCase().match(/\.(png|webp|gif|svg)$/);
  return match ? match[1] : "png";
}

function inferCustomMimeType(file: File): string | null {
  const type = (file.type || "").toLowerCase().split(";")[0].trim();
  if (ALLOWED_CUSTOM_MIME_TYPES.has(type)) return type;
  const name = (file.name || "").toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".gif")) return "image/gif";
  if (name.endsWith(".svg")) return "image/svg+xml";
  return null;
}

// ============================================================================
// Iconify Pack Bulk Loader (jsDelivr -> unpkg -> IndexedDB offline cache)
// ============================================================================
function buildSvgBlobFromPackRecord(
  pack: CachedIconifyPackRecord,
  iconName: string
): Blob | null {
  const glyph = pack.icons?.[iconName];
  if (!glyph || typeof glyph.body !== "string") return null;
  const svgMarkup = buildIconifySvgMarkup(
    glyph.body,
    glyph.width ?? pack.width ?? 24,
    glyph.height ?? pack.height ?? 24,
    glyph.left ?? 0,
    glyph.top ?? 0
  );
  if (!svgMarkup) return null;
  return new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
}

function buildStickerItemsFromPackRecord(
  packId: IconifyJsonPackId,
  record: CachedIconifyPackRecord
): StickerItem[] {
  const curatedList = CURATED_STICKERS_BY_PACK[packId] || [];
  const curatedById = new Map(curatedList.map((item) => [item.id, item]));
  const items: StickerItem[] = [...curatedList];
  const seenIds = new Set(curatedList.map((item) => item.id));

  const iconNames = Object.keys(record.icons || {});
  for (const name of iconNames) {
    // Skip duplicate flat/duo variants when the primary color variant already exists
    if (
      (packId === "stickies" && name.endsWith("-duo") && record.icons[name.slice(0, -4)]) ||
      (packId === "plump" && name.endsWith("-flat") && record.icons[name.slice(0, -5)])
    ) {
      continue;
    }
    const id = `${packId}:${name}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const existingCurated = curatedById.get(id);
    if (existingCurated) {
      items.push(existingCurated);
      continue;
    }

    const label = formatStickerSlugToLabel(name);
    items.push({
      id,
      label,
      packId,
      url: buildIconifySvgUrl(record.prefix, name),
      keywords: [label.toLowerCase(), name.replace(/-/g, " ")],
      mimeType: "image/svg+xml",
    });
  }

  return items;
}

async function fetchIconifyPackJson(prefix: string): Promise<CachedIconifyPackRecord | null> {
  if (typeof fetch !== "function") return null;
  const endpoints = [
    `https://cdn.jsdelivr.net/npm/@iconify-json/${encodeURIComponent(prefix)}@latest/icons.json`,
    `https://unpkg.com/@iconify-json/${encodeURIComponent(prefix)}@latest/icons.json`,
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, { mode: "cors" });
      if (!res.ok) continue;
      const data = await res.json();
      if (!data || typeof data !== "object" || !data.icons || typeof data.icons !== "object") {
        continue;
      }
      return {
        prefix,
        width: typeof data.width === "number" ? data.width : 24,
        height: typeof data.height === "number" ? data.height : 24,
        icons: data.icons as Record<string, IconifyIconGlyph>,
        updatedAt: Date.now(),
      };
    } catch {
      /* try next mirror */
    }
  }
  return null;
}

/**
 * Loads the full Iconify JSON sticker pack (from memory -> IndexedDB -> jsDelivr/unpkg)
 * so all stickers in the pack render and search locally with zero per-icon API throttling.
 */
export async function loadIconifyPackStickers(packId: IconifyJsonPackId): Promise<StickerItem[]> {
  const prefix = ICONIFY_JSON_PACK_PREFIX[packId];
  const cachedInMemory = memoryPackCache.get(prefix);
  if (cachedInMemory) {
    return buildStickerItemsFromPackRecord(packId, cachedInMemory);
  }

  const existingPromise = inFlightPackLoads.get(packId);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<StickerItem[]> => {
    // 1. Check IndexedDB pack cache first (instant & works 100% offline)
    const idbPack = await idbGet<CachedIconifyPackRecord>(STORE_PACK_CACHE, prefix);
    if (idbPack && idbPack.icons && Object.keys(idbPack.icons).length > 0) {
      memoryPackCache.set(prefix, idbPack);
      const isStale = Date.now() - (idbPack.updatedAt || 0) > PACK_SOFT_TTL_MS;
      if (isStale && (typeof navigator === "undefined" || navigator.onLine !== false)) {
        // Refresh gently in the background without blocking UI
        void fetchIconifyPackJson(prefix).then((fresh) => {
          if (fresh) {
            memoryPackCache.set(prefix, fresh);
            void idbPut(STORE_PACK_CACHE, fresh);
          }
        });
      }
      return buildStickerItemsFromPackRecord(packId, idbPack);
    }

    // 2. Fetch bulk JSON from jsDelivr / unpkg
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return CURATED_STICKERS_BY_PACK[packId] || [];
    }

    const fetched = await fetchIconifyPackJson(prefix);
    if (fetched) {
      memoryPackCache.set(prefix, fetched);
      void idbPut(STORE_PACK_CACHE, fetched);
      return buildStickerItemsFromPackRecord(packId, fetched);
    }

    return CURATED_STICKERS_BY_PACK[packId] || [];
  })();

  inFlightPackLoads.set(packId, task);
  try {
    return await task;
  } finally {
    inFlightPackLoads.delete(packId);
  }
}

/**
 * Synchronously synthesizes and caches a blob URL if the Iconify pack is already in memory.
 */
export function getSyncIconifyPackStickerBlobUrl(canonicalUrl: string): string | null {
  const mem = memoryBlobUrlCache.get(canonicalUrl);
  if (mem) return mem;

  const parsed = parseIconifyStickerUrl(canonicalUrl);
  if (!parsed) return null;
  const pack = memoryPackCache.get(parsed.prefix);
  if (!pack) return null;

  const blob = buildSvgBlobFromPackRecord(pack, parsed.name);
  if (!blob) return null;

  const blobUrl = createSafeBlobUrl(blob);
  if (blobUrl) {
    setMemoryBlobUrl(canonicalUrl, blobUrl);
  }
  return blobUrl;
}

// ============================================================================
// CDN Sticker Resolution & Offline Asset Cache
// ============================================================================
async function resolveStickerBlobInternal(canonicalUrl: string): Promise<Blob | null> {
  if (!canonicalUrl || !/^https:\/\//i.test(canonicalUrl)) return null;

  // 1. Check IndexedDB assetCache (works 100% offline)
  const cachedRecord = await idbGet<CachedAssetRecord>(STORE_ASSET_CACHE, canonicalUrl);
  if (cachedRecord?.blob instanceof Blob && cachedRecord.blob.size > 0) {
    return cachedRecord.blob;
  }

  // 2. Check cached Iconify JSON pack (in memory or IndexedDB) before hitting any network
  const iconifyParsed = parseIconifyStickerUrl(canonicalUrl);
  if (iconifyParsed) {
    let packRecord = memoryPackCache.get(iconifyParsed.prefix) ?? null;
    if (!packRecord) {
      packRecord = await idbGet<CachedIconifyPackRecord>(STORE_PACK_CACHE, iconifyParsed.prefix);
      if (packRecord) {
        memoryPackCache.set(iconifyParsed.prefix, packRecord);
      }
    }
    if (packRecord) {
      const svgBlob = buildSvgBlobFromPackRecord(packRecord, iconifyParsed.name);
      if (svgBlob) {
        void idbPut<CachedAssetRecord>(STORE_ASSET_CACHE, {
          url: canonicalUrl,
          blob: svgBlob,
          mimeType: "image/svg+xml",
          updatedAt: Date.now(),
        });
        return svgBlob;
      }
    }

    // If this prefix maps to one of our jsDelivr JSON packs, load the bulk pack once to avoid Iconify per-icon rate limits
    const mappedPackId = ICONIFY_PREFIX_TO_PACK[iconifyParsed.prefix];
    if (mappedPackId && (typeof navigator === "undefined" || navigator.onLine !== false)) {
      await loadIconifyPackStickers(mappedPackId);
      const loadedPack = memoryPackCache.get(iconifyParsed.prefix);
      if (loadedPack) {
        const svgBlob = buildSvgBlobFromPackRecord(loadedPack, iconifyParsed.name);
        if (svgBlob) {
          void idbPut<CachedAssetRecord>(STORE_ASSET_CACHE, {
            url: canonicalUrl,
            blob: svgBlob,
            mimeType: "image/svg+xml",
            updatedAt: Date.now(),
          });
          return svgBlob;
        }
      }
    }
  }

  // 3. Network fetch across primary CDN and fallback mirrors
  if (typeof fetch !== "function") return null;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;

  const candidateUrls = getStickerFallbackUrls(canonicalUrl);
  for (const targetUrl of candidateUrls) {
    try {
      const res = await fetch(targetUrl, { mode: "cors" });
      if (!res.ok) continue;
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      const isSvg = contentType.includes("svg") || targetUrl.toLowerCase().endsWith(".svg");

      let finalBlob: Blob;
      let mimeType: string;

      if (isSvg) {
        const rawText = await res.text();
        const safeSvg = sanitizeSvgMarkup(rawText);
        if (!safeSvg) continue;
        mimeType = "image/svg+xml";
        finalBlob = new Blob([safeSvg], { type: "image/svg+xml;charset=utf-8" });
      } else {
        const rawBlob = await res.blob();
        if (!rawBlob || rawBlob.size === 0) continue;
        mimeType = rawBlob.type || (targetUrl.endsWith(".webp") ? "image/webp" : "image/png");
        finalBlob = rawBlob;
      }

      await idbPut<CachedAssetRecord>(STORE_ASSET_CACHE, {
        url: canonicalUrl,
        blob: finalBlob,
        mimeType,
        updatedAt: Date.now(),
      });
      void pruneAssetCacheIfNeeded();
      return finalBlob;
    } catch {
      /* try next mirror */
    }
  }

  return null;
}

/**
 * Resolves a canonical sticker CDN URL into a local cached `blob:` URL
 * (checks memory -> IndexedDB -> Iconify pack cache -> CDN + mirrors -> saves to IndexedDB).
 */
export async function resolveCachedStickerUrl(canonicalUrl: string): Promise<string | null> {
  if (!canonicalUrl) return null;

  const syncHit = getSyncIconifyPackStickerBlobUrl(canonicalUrl);
  if (syncHit) return syncHit;

  const existing = inFlightUrlResolutions.get(canonicalUrl);
  if (existing) return existing;

  const task = (async (): Promise<string | null> => {
    const blob = await resolveStickerBlobInternal(canonicalUrl);
    if (!blob) return null;
    const blobUrl = createSafeBlobUrl(blob);
    if (blobUrl) {
      setMemoryBlobUrl(canonicalUrl, blobUrl);
      return blobUrl;
    }
    try {
      return await blobToDataUrl(blob);
    } catch {
      return null;
    }
  })();

  inFlightUrlResolutions.set(canonicalUrl, task);
  try {
    return await task;
  } finally {
    inFlightUrlResolutions.delete(canonicalUrl);
  }
}

/**
 * Resolves a sticker CDN URL directly to a `data:image/...` URL for PDF, SVG, and PNG exports.
 */
export async function resolveCachedStickerDataUrl(canonicalUrl: string): Promise<string | null> {
  if (!canonicalUrl) return null;
  if (canonicalUrl.startsWith("data:image/")) return canonicalUrl;
  const blob = await resolveStickerBlobInternal(canonicalUrl);
  if (!blob) return null;
  try {
    return await blobToDataUrl(blob);
  } catch {
    return null;
  }
}

/**
 * Explicitly ensures a sticker URL is warmed into IndexedDB cache right after insertion.
 */
export function warmStickerCache(canonicalUrl: string): void {
  if (!canonicalUrl || !/^https:\/\//i.test(canonicalUrl)) return;
  void resolveStickerBlobInternal(canonicalUrl).catch(() => {
    /* ignore background warm errors */
  });
}

// ============================================================================
// Custom User Stickers (Import, List, Delete, Persist to Workspace)
// ============================================================================
export type CustomStickerImportErrorCode =
  | "INVALID_TYPE"
  | "FILE_TOO_LARGE"
  | "INVALID_SVG"
  | "STORAGE_ERROR";

export interface CustomStickerImportResult {
  item?: CustomStickerViewItem;
  errorCode?: CustomStickerImportErrorCode;
}

function toCustomStickerViewItem(record: CustomStickerRecord): CustomStickerViewItem {
  let previewUrl = customBlobUrlCache.get(record.id);
  if (!previewUrl) {
    previewUrl = createSafeBlobUrl(record.blob) || "";
    if (previewUrl) {
      customBlobUrlCache.set(record.id, previewUrl);
    }
  }
  return {
    id: `custom:${record.id}`,
    customStickerId: record.id,
    label: record.name,
    packId: "custom",
    url: previewUrl,
    previewUrl,
    keywords: [record.name.toLowerCase(), "custom", "my sticker", "สติกเกอร์ของฉัน"],
    mimeType: record.mimeType,
    createdAt: record.createdAt,
  };
}

export async function listCustomStickers(): Promise<CustomStickerViewItem[]> {
  const records = await idbGetAll<CustomStickerRecord>(STORE_CUSTOM_STICKERS);
  records.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return records.map(toCustomStickerViewItem);
}

export async function getCustomStickerRecord(id: string): Promise<CustomStickerRecord | null> {
  if (!id) return null;
  return idbGet<CustomStickerRecord>(STORE_CUSTOM_STICKERS, id);
}

export async function importCustomStickerFile(file: File): Promise<CustomStickerImportResult> {
  if (!file) return { errorCode: "INVALID_TYPE" };

  const mimeType = inferCustomMimeType(file);
  if (!mimeType || (!ALLOWED_CUSTOM_EXT_RE.test(file.name || "") && !ALLOWED_CUSTOM_MIME_TYPES.has(file.type))) {
    return { errorCode: "INVALID_TYPE" };
  }

  if (file.size > MAX_CUSTOM_STICKER_BYTES) {
    return { errorCode: "FILE_TOO_LARGE" };
  }

  let finalBlob: Blob = file;
  if (mimeType === "image/svg+xml") {
    try {
      const rawText = await file.text();
      const safeSvg = sanitizeSvgMarkup(rawText);
      if (!safeSvg) {
        return { errorCode: "INVALID_SVG" };
      }
      finalBlob = new Blob([safeSvg], { type: "image/svg+xml;charset=utf-8" });
    } catch {
      return { errorCode: "INVALID_SVG" };
    }
  }

  const cleanName =
    (file.name || "sticker")
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim()
      .slice(0, 48) || "Sticker";

  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const record: CustomStickerRecord = {
    id,
    name: cleanName,
    mimeType,
    blob: finalBlob,
    createdAt: Date.now(),
  };

  try {
    await idbPut<CustomStickerRecord>(STORE_CUSTOM_STICKERS, record);
    return { item: toCustomStickerViewItem(record) };
  } catch {
    return { errorCode: "STORAGE_ERROR" };
  }
}

export async function deleteCustomSticker(customStickerId: string): Promise<void> {
  if (!customStickerId) return;
  await idbDelete(STORE_CUSTOM_STICKERS, customStickerId);
  const existingUrl = customBlobUrlCache.get(customStickerId);
  if (existingUrl && existingUrl.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(existingUrl);
    } catch {
      /* ignore */
    }
  }
  customBlobUrlCache.delete(customStickerId);
  removeRecentStickerById(`custom:${customStickerId}`);
}

export interface PersistedCustomStickerAsset {
  relativePath: string;
  previewUrl: string;
  label: string;
  mimeType: string;
}

/**
 * Persists a Custom Sticker into the active workspace's `attachments/` folder
 * (Electron IPC or Web File System Access API) and IndexedDB `imageStore` so any
 * `.md` or `.canvas` referencing it works offline and remains portable.
 */
export async function persistCustomStickerToWorkspace(
  customStickerId: string,
  rootDirHandle?: FileSystemDirectoryHandle | null
): Promise<PersistedCustomStickerAsset | null> {
  const record = await getCustomStickerRecord(customStickerId);
  if (!record) return null;

  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, "");
  const ext = getExtensionFromMimeOrName(record.mimeType, record.name);
  const fileName = `sticker_${safeId}.${ext}`;
  const relativePath = `attachments/${fileName}`;

  const previewUrl =
    customBlobUrlCache.get(record.id) ||
    createSafeBlobUrl(record.blob) ||
    (await blobToDataUrl(record.blob));

  if (previewUrl && previewUrl.startsWith("blob:")) {
    customBlobUrlCache.set(record.id, previewUrl);
  }

  // Always cache in IndexedDB imageStore for web/offline fallback
  await saveImageToIndexedDb(relativePath, record.blob);

  // Persist to Electron workspace attachments/ folder if open
  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileBuffer) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullAttachmentPath = `${saved.folderPath}/attachments/${fileName}`;
        const buffer = await record.blob.arrayBuffer();
        await electronAPI.writeFileBuffer({ fullPath: fullAttachmentPath, buffer });
      }
    } catch (err) {
      console.warn("Failed to persist custom sticker to Electron workspace:", err);
    }
  }

  // Persist to Web File System Access API attachments/ folder if available
  const effectiveRootDir =
    rootDirHandle ||
    (typeof window !== "undefined"
      ? (window as unknown as { __luno_rootDirHandle?: FileSystemDirectoryHandle }).__luno_rootDirHandle
      : null);

  if (effectiveRootDir && typeof effectiveRootDir.getDirectoryHandle === "function") {
    try {
      const attachmentsDir = await effectiveRootDir.getDirectoryHandle("attachments", { create: true });
      const fileHandle = await attachmentsDir.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(record.blob);
      await writable.close();
    } catch (err) {
      console.warn("Failed to persist custom sticker to workspace folder:", err);
    }
  }

  return {
    relativePath,
    previewUrl,
    label: record.name,
    mimeType: record.mimeType,
  };
}
