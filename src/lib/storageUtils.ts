import { isEncryptedNote } from "./noteCrypto";
import { isAttachmentPreviewTabId } from "./systemTabs";

export const APP_SETTINGS_STORAGE_KEY = "notes-app-settings";
export const NOTES_DATA_STORAGE_KEY = "notes-app-data";
export const TRASH_DATA_STORAGE_KEY = "notes-app-trash";
export const CHAT_SESSIONS_STORAGE_KEY = "luno-ai-chat-sessions-v2";

export const MAX_NOTE_BACKUP_CHARS = 160_000;
export const MAX_NOTE_BACKUP_KEYS = 16;
export const MAX_LOCAL_VHIST_CHARS = 250_000;
export const MAX_LOCAL_NOTES_CHARS = 1_500_000;
export const MAX_LOCAL_PDF_SIDECAR_CHARS = 250_000;

export type EvictionTier = 1 | 2 | 3 | 4;

export interface SafeSetLocalStorageOptions {
  /** When true, runs higher-tier compaction/eviction (history, disk-linked bodies) on quota failure. */
  critical?: boolean;
  /** Skips writing if `value.length` exceeds this character ceiling. */
  maxEntryChars?: number;
}

const TIER1_PREFIXES = [
  "luno_backup_fn_",
  "luno_backup_",
  "luno_folds_fn_",
  "luno_folds_",
  "luno_gdrive_folder_ids_",
  "luno_open_folders_",
] as const;

const TIER1_EXACT_KEYS = new Set<string>([
  "luno_gemini_exhausted_models",
  "luno_gemini_specialized_models",
  "luno_gemini_busy_models_v1",
  "luno_gemini_last_fast_auto_model_v1",
  "luno_gemini_thinking_strategy_v1",
  "luno_browser_history",
  "luno_last_settings_category",
  "luno_last_help_category",
]);

const TIER2_PREFIXES = [
  "luno_vhist_path_",
  "luno-pdf-annotations:",
  "luno_vhist_",
] as const;

/**
 * Returns the active browser/test `Storage` object when available and accessible.
 */
export function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== "undefined") {
      return localStorage;
    }
  } catch {
    /* ignore restricted storage environments */
  }
  return null;
}

/**
 * Detects `QuotaExceededError` across Chromium, Gecko, WebKit, and test mocks.
 */
export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const candidate = err as { name?: unknown; code?: unknown; message?: unknown };
  const name = typeof candidate.name === "string" ? candidate.name : "";
  const code = typeof candidate.code === "number" ? candidate.code : -1;
  const message = typeof candidate.message === "string" ? candidate.message.toLowerCase() : "";

  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    name === "QUOTA_EXCEEDED_ERR" ||
    code === 22 ||
    code === 1014 ||
    (message.includes("quota") && (message.includes("exceeded") || message.includes("full")))
  );
}

function listStorageKeys(storage: Storage): string[] {
  const keys: string[] = [];
  try {
    if (typeof storage.key !== "function") return keys;
    const len = typeof storage.length === "number" ? storage.length : 0;
    for (let i = 0; i < len; i++) {
      const k = storage.key(i);
      if (typeof k === "string" && k.length > 0) {
        keys.push(k);
      }
    }
  } catch {
    /* ignore mock or restricted Storage errors */
  }
  return keys;
}

function getKeyTier(key: string): EvictionTier | null {
  if (TIER1_EXACT_KEYS.has(key) || TIER1_PREFIXES.some((prefix) => key.startsWith(prefix))) {
    return 1;
  }
  if (TIER2_PREFIXES.some((prefix) => key.startsWith(prefix))) {
    return 2;
  }
  if (key === NOTES_DATA_STORAGE_KEY || key === TRASH_DATA_STORAGE_KEY) {
    return 3;
  }
  if (key === CHAT_SESSIONS_STORAGE_KEY || key.startsWith("luno-pdf-bookmarks:")) {
    return 4;
  }
  return null;
}

/**
 * Strips heavy plaintext `content` from disk-linked (`isLinkedFile: true`) records
 * stored inside a JSON array key (`notes-app-data` or `notes-app-trash`), while leaving
 * browser-only (`!isLinkedFile`) notes and metadata intact. Returns chars reclaimed.
 */
function compactDiskLinkedNoteBodiesInKey(storage: Storage, key: string): number {
  try {
    const raw = storage.getItem(key);
    if (!raw || raw.length < 128) return 0;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return 0;

    let changed = false;
    const compacted = parsed.map((entry) => {
      if (
        entry &&
        typeof entry === "object" &&
        (entry as { isLinkedFile?: unknown }).isLinkedFile === true &&
        typeof (entry as { content?: unknown }).content === "string" &&
        ((entry as { content: string }).content.length > 0)
      ) {
        changed = true;
        return { ...entry, content: "" };
      }
      return entry;
    });

    if (!changed) return 0;
    const nextRaw = JSON.stringify(compacted);
    if (nextRaw.length >= raw.length) return 0;

    storage.setItem(key, nextRaw);
    return raw.length - nextRaw.length;
  } catch {
    return 0;
  }
}

/**
 * Strips inline base64 dataUrl payloads from AI chat session attachments/images or trims
 * oldest sessions when critical quota recovery reaches Tier 4. Returns chars reclaimed.
 */
function compactChatSessionsInStorage(storage: Storage): number {
  try {
    const raw = storage.getItem(CHAT_SESSIONS_STORAGE_KEY);
    if (!raw || raw.length < 2048) return 0;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return 0;

    const stripped = parsed.map((session) => ({
      ...session,
      messages: Array.isArray(session?.messages)
        ? session.messages.map((msg: Record<string, unknown>) => ({
            ...msg,
            generatedImages: Array.isArray(msg.generatedImages)
              ? msg.generatedImages.map((img: Record<string, unknown>) => {
                  const { dataUrl: _omit, ...rest } = img || {};
                  return rest;
                })
              : msg.generatedImages,
          }))
        : [],
    }));

    let nextRaw = JSON.stringify(stripped);
    if (nextRaw.length === raw.length && stripped.length > 8) {
      const prioritized = [
        ...stripped.filter((session) => Boolean(session?.isPinned)),
        ...stripped.filter((session) => !session?.isPinned),
      ];
      nextRaw = JSON.stringify(prioritized.slice(0, 8));
    }
    if (nextRaw.length >= raw.length) return 0;

    storage.setItem(CHAT_SESSIONS_STORAGE_KEY, nextRaw);
    return raw.length - nextRaw.length;
  } catch {
    return 0;
  }
}

/**
 * Evicts rebuildable / redundant caches from `localStorage` up to `maxTier`,
 * reclaiming at least `targetFreeChars` where possible without ever removing `reserveKey`
 * or critical user settings/credentials. Returns total characters freed.
 */
export function pruneEvictableLocalStorage(options?: {
  reserveKey?: string;
  targetFreeChars?: number;
  maxTier?: EvictionTier;
  storage?: Storage | null;
}): number {
  const storage = options?.storage ?? getSafeLocalStorage();
  if (!storage) return 0;

  const reserveKey = options?.reserveKey ?? "";
  const targetFreeChars = Math.max(0, options?.targetFreeChars ?? 131_072);
  const maxTier: EvictionTier = options?.maxTier ?? 2;

  const keys = listStorageKeys(storage);
  if (keys.length === 0) return 0;

  let freedChars = 0;

  for (const tier of [1, 2, 3, 4] as const) {
    if (tier > maxTier) break;

    if (tier === 3) {
      for (const targetKey of [NOTES_DATA_STORAGE_KEY, TRASH_DATA_STORAGE_KEY]) {
        if (targetKey === reserveKey) continue;
        freedChars += compactDiskLinkedNoteBodiesInKey(storage, targetKey);
        if (freedChars >= targetFreeChars) return freedChars;
      }
      continue;
    }

    if (tier === 4 && reserveKey !== CHAT_SESSIONS_STORAGE_KEY) {
      freedChars += compactChatSessionsInStorage(storage);
      if (freedChars >= targetFreeChars) return freedChars;
    }

    const candidates: Array<{ key: string; size: number }> = [];
    for (const key of keys) {
      if (key === reserveKey || key === APP_SETTINGS_STORAGE_KEY) continue;
      if (getKeyTier(key) !== tier) continue;
      try {
        const val = storage.getItem(key);
        const size = key.length + (val ? val.length : 0);
        candidates.push({ key, size });
      } catch {
        /* ignore unreadable entries */
      }
    }

    // Reclaim largest redundant entries first to minimize key churn
    candidates.sort((a, b) => b.size - a.size);

    for (const candidate of candidates) {
      try {
        storage.removeItem(candidate.key);
        freedChars += candidate.size;
        if (freedChars >= targetFreeChars) {
          return freedChars;
        }
      } catch {
        /* ignore */
      }
    }
  }

  return freedChars;
}

/**
 * Safely writes `key` -> `value` to `localStorage`, catching `QuotaExceededError`,
 * progressively reclaiming evictable caches on quota pressure, and retrying cleanly.
 * Never throws uncaught exceptions when storage is full or disabled.
 */
export function safeSetLocalStorageItem(
  key: string,
  value: string,
  options?: SafeSetLocalStorageOptions,
): boolean {
  const storage = getSafeLocalStorage();
  if (!storage || !key) return false;

  if (options?.maxEntryChars !== undefined && value.length > options.maxEntryChars) {
    return false;
  }

  try {
    storage.setItem(key, value);
    return true;
  } catch (err) {
    if (!isQuotaExceededError(err)) {
      console.warn(`Failed to persist "${key}" to localStorage:`, err);
      return false;
    }

    const neededChars = key.length + value.length + 32_768;
    const tiersToAttempt: EvictionTier[] = options?.critical ? [1, 2, 3, 4] : [1];

    for (const tier of tiersToAttempt) {
      const reclaimed = pruneEvictableLocalStorage({
        storage,
        reserveKey: key,
        targetFreeChars: neededChars,
        maxTier: tier,
      });

      if (reclaimed > 0 || tier === 1) {
        try {
          storage.setItem(key, value);
          return true;
        } catch (retryErr) {
          if (!isQuotaExceededError(retryErr)) {
            console.warn(`Failed retry persisting "${key}" to localStorage:`, retryErr);
            return false;
          }
        }
      }
    }

    console.warn(`localStorage quota exceeded while saving "${key}" (${value.length} chars).`);
    return false;
  }
}

/**
 * Removes crash-recovery backup entries (`luno_backup_*` / `luno_backup_fn_*`) for a note.
 */
export function clearNoteRecoveryBackup(noteId?: string, fileName?: string): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    if (noteId) {
      storage.removeItem(`luno_backup_${noteId}`);
    }
    if (fileName) {
      storage.removeItem(`luno_backup_fn_${fileName}`);
    }
  } catch {
    /* ignore */
  }
}

/**
 * Persists a bounded crash-recovery draft for unlocked notes.
 * Strictly blocks encrypted/locked payloads (LN-SEC-02), skips oversized drafts,
 * and caps the total number of retained backup keys to prevent origin quota exhaustion.
 */
export function saveNoteRecoveryBackup(
  note: { id?: string; fileName?: string; isLocked?: boolean } | null | undefined,
  content: string,
): boolean {
  const noteId = note?.id;
  if (!noteId || isAttachmentPreviewTabId(noteId)) return false;

  if (note?.isLocked || isEncryptedNote(content)) {
    clearNoteRecoveryBackup(noteId, note?.fileName);
    return false;
  }

  if (!content || content.length > MAX_NOTE_BACKUP_CHARS) {
    // Avoid keeping stale smaller draft once a note becomes empty or exceeds backup size budget
    clearNoteRecoveryBackup(noteId, note?.fileName);
    return false;
  }

  const storage = getSafeLocalStorage();
  if (!storage) return false;

  const primaryKey = `luno_backup_${noteId}`;
  const fnKey = note?.fileName ? `luno_backup_fn_${note.fileName}` : null;

  // Enforce a bounded count of backup keys before adding new entries
  const existingBackupKeys = listStorageKeys(storage).filter(
    (k) => (k.startsWith("luno_backup_") || k.startsWith("luno_backup_fn_")) && k !== primaryKey && k !== fnKey,
  );
  if (existingBackupKeys.length >= MAX_NOTE_BACKUP_KEYS) {
    // Drop redundant `_fn_` keys first, then largest other backup keys
    existingBackupKeys.sort((a, b) => {
      const aFn = a.startsWith("luno_backup_fn_") ? 0 : 1;
      const bFn = b.startsWith("luno_backup_fn_") ? 0 : 1;
      if (aFn !== bFn) return aFn - bFn;
      return (storage.getItem(b)?.length ?? 0) - (storage.getItem(a)?.length ?? 0);
    });
    const toRemove = existingBackupKeys.length - MAX_NOTE_BACKUP_KEYS + 2;
    for (let i = 0; i < toRemove && i < existingBackupKeys.length; i++) {
      try {
        storage.removeItem(existingBackupKeys[i]);
      } catch {
        /* ignore */
      }
    }
  }

  const ok = safeSetLocalStorageItem(primaryKey, content, { maxEntryChars: MAX_NOTE_BACKUP_CHARS });
  if (ok && fnKey) {
    safeSetLocalStorageItem(fnKey, content, { maxEntryChars: MAX_NOTE_BACKUP_CHARS });
  }
  return ok;
}

/**
 * Compacts a version-snapshot list to fit within `maxChars` in `localStorage`
 * by dropping oldest unpinned automatic (`trigger === "auto"`) snapshots first,
 * then oldest unpinned manual snapshots, protecting pinned snapshots longest.
 */
export function trimSnapshotListForLocalStorage<T extends { trigger?: string; isPinned?: boolean }>(
  snapshots: T[],
  maxChars: number = MAX_LOCAL_VHIST_CHARS,
): T[] {
  if (!Array.isArray(snapshots) || snapshots.length === 0) return snapshots;
  const working = [...snapshots];
  let serialized = JSON.stringify(working);
  while (serialized.length > maxChars && working.length > 1) {
    // 1. Prefer removing oldest unpinned auto snapshot first (list is newest-first)
    let removeIdx = -1;
    for (let i = working.length - 1; i >= 1; i--) {
      if (!working[i]?.isPinned && working[i]?.trigger === "auto") {
        removeIdx = i;
        break;
      }
    }
    // 2. Next remove oldest unpinned non-auto snapshot before touching pinned snapshots
    if (removeIdx === -1) {
      for (let i = working.length - 1; i >= 1; i--) {
        if (!working[i]?.isPinned) {
          removeIdx = i;
          break;
        }
      }
    }
    if (removeIdx === -1) {
      removeIdx = working.length - 1;
    }
    working.splice(removeIdx, 1);
    serialized = JSON.stringify(working);
  }
  return working;
}
