import { translate } from "@/translation/translate";
/**
 * Persistent Version History Storage
 * Manages snapshots and historical versions of notes with auto-trimming, throttling, deduplication,
 * frontmatter/property preservation, and cross-session persistence across program restarts.
 */

import {
  isSystemGeneratedUntitledName,
  extractBaseTitleFromFileName,
  type Note,
} from "@/hooks/useNotes";
import { countWords, countCharacters } from "./wordCount";
import {
  parseFrontmatterAndTags,
  updateFrontmatterTags,
  updateFrontmatterIcon,
  updateFrontmatterFavorite,
  isMarkdownNote,
} from "./frontmatter";
import { isEncryptedNote } from "./noteCrypto";
import { formatDate } from "./dateTimeFormatter";
import {
  MAX_LOCAL_VHIST_CHARS,
  safeSetLocalStorageItem,
  trimSnapshotListForLocalStorage,
} from "./storageUtils";

export interface NoteVersionSnapshot {
  id: string;
  noteId: string;
  relPath?: string;
  timestamp: number;
  title: string;
  content: string;
  contentFormat?: "plain" | "markdown" | "html" | "css" | "javascript" | "js" | "canvas";
  wordCount: number;
  charCount: number;
  trigger: "auto" | "manual" | "pre-restore";
  label?: string;
  isPinned?: boolean;
  pinnedAt?: number;
  tags?: string[];
  icon?: string;
  iconColor?: string;
  isFavorite?: boolean;
  frontmatterData?: Record<string, any>;
}

const MAX_VERSIONS_PER_NOTE = 50;
const STORAGE_PREFIX = "luno_vhist_";
const PATH_PREFIX = "luno_vhist_path_";

/** Minimum interval between automatic version snapshots (5 minutes) */
export const AUTO_SNAPSHOT_MIN_INTERVAL_MS = 5 * 60 * 1000;

/** Minimum characters changed to qualify for an auto snapshot */
export const AUTO_SNAPSHOT_MIN_CHAR_DIFF = 50;

/**
 * Computes canonical relative file path for a note within a workspace
 */
export function getNoteRelativePath(
  note: Pick<Note, "fileName" | "folderPath"> | null | undefined
): string | null {
  if (!note || !note.fileName) return null;
  const raw = note.folderPath ? `${note.folderPath}/${note.fileName}` : note.fileName;
  return raw.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}

/**
 * Resolves the content format of a note accurately based on contentFormat or fileName extension.
 */
export function resolveNoteContentFormat(
  note: { contentFormat?: string; fileName?: string } | null | undefined
): "plain" | "markdown" | "html" | "css" | "javascript" | "canvas" {
  if (!note) return "markdown";
  if (note.contentFormat === "canvas" || note.contentFormat === "css" || note.contentFormat === "html" || note.contentFormat === "plain" || note.contentFormat === "markdown" || note.contentFormat === "javascript" || note.contentFormat === "js") {
    return note.contentFormat === "js" ? "javascript" : note.contentFormat;
  }
  const fn = (note.fileName || "").toLowerCase();
  if (fn.endsWith(".canvas")) return "canvas";
  if (fn.endsWith(".css")) return "css";
  if (fn.endsWith(".html") || fn.endsWith(".htm")) return "html";
  if (fn.endsWith(".js") || fn.endsWith(".mjs") || fn.endsWith(".cjs")) return "javascript";
  if (fn.endsWith(".txt")) return "plain";
  return "markdown";
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== "undefined") {
      return localStorage;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function getStorageKey(noteId: string): string {
  return `${STORAGE_PREFIX}${noteId}`;
}

export function getPathStorageKey(relPath: string): string {
  const normalized = (relPath || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  return `${PATH_PREFIX}${encodeURIComponent(normalized)}`;
}

/**
 * Persists a bounded JSON mirror of version history into `localStorage`
 * (keeping `.luno/history/` on disk unconstrained and guarding against quota errors).
 */
function persistHistoryToLocalStorage(
  storage: Storage,
  noteId: string | undefined,
  relPath: string | null | undefined,
  snapshots: NoteVersionSnapshot[],
  onlyIfChanged = false,
): void {
  const localSnapshots = trimSnapshotListForLocalStorage(snapshots, MAX_LOCAL_VHIST_CHARS);
  const jsonStr = JSON.stringify(localSnapshots);
  const noteKey = noteId ? getStorageKey(noteId) : null;
  const pathKey = relPath ? getPathStorageKey(relPath) : null;

  if (noteKey && (!onlyIfChanged || storage.getItem(noteKey) !== jsonStr)) {
    safeSetLocalStorageItem(noteKey, jsonStr, { maxEntryChars: MAX_LOCAL_VHIST_CHARS * 2 });
  }
  if (pathKey && (!onlyIfChanged || storage.getItem(pathKey) !== jsonStr)) {
    safeSetLocalStorageItem(pathKey, jsonStr, { maxEntryChars: MAX_LOCAL_VHIST_CHARS * 2 });
  }
}

/**
 * Loads all version snapshots for a given note (by note object, note ID, and/or relative file path).
 * Automatically links and merges records between ephemeral noteId and persistent relative file path.
 */
export function getNoteVersionHistory(
  noteOrId: string | Note,
  explicitRelPath?: string | null
): NoteVersionSnapshot[] {
  if (!noteOrId && !explicitRelPath) return [];

  let noteId = "";
  let relPath: string | null = explicitRelPath ?? null;
  const noteObj: Note | null = typeof noteOrId === "object" ? (noteOrId as Note) : null;

  if (typeof noteOrId === "object") {
    noteId = noteOrId.id || "";
    if (!relPath) {
      relPath = getNoteRelativePath(noteOrId);
    }
  } else {
    noteId = noteOrId || "";
  }

  const storage = getStorage();
  if (!storage) return [];

  const snapshotsMap = new Map<string, NoteVersionSnapshot>();

  // 1. Read from noteId key
  if (noteId) {
    try {
      const raw = storage.getItem(getStorageKey(noteId));
      if (raw) {
        const list: NoteVersionSnapshot[] = JSON.parse(raw);
        if (Array.isArray(list)) {
          for (const s of list) {
            if (s && s.id) {
              snapshotsMap.set(s.id, s);
              if (!relPath && s.relPath) {
                relPath = s.relPath;
              }
            }
          }
        }
      }
    } catch (err) {
      console.warn("Failed to load version history from noteId:", noteId, err);
    }
  }

  // 2. Read from persistent relPath key (retains history across program restarts!)
  if (relPath) {
    try {
      const raw = storage.getItem(getPathStorageKey(relPath));
      if (raw) {
        const list: NoteVersionSnapshot[] = JSON.parse(raw);
        if (Array.isArray(list)) {
          const rawFileName = relPath.split("/").pop() || "";
          const baseName = extractBaseTitleFromFileName(rawFileName);
          const isUntitled = isSystemGeneratedUntitledName(baseName);

          for (const s of list) {
            if (s && s.id) {
              // Stale check for untitled files:
              // Never adopt snapshots from a different noteId if untitled, or if created before the note was created.
              if (isUntitled) {
                if (noteId && s.noteId && s.noteId !== noteId) {
                  continue;
                }
                if (noteObj?.createdAt && s.timestamp < noteObj.createdAt - 2000) {
                  continue;
                }
              } else if (noteObj?.createdAt && s.timestamp < noteObj.createdAt - 5000 && noteId && s.noteId && s.noteId !== noteId) {
                continue;
              }

              const existing = snapshotsMap.get(s.id);
              if (!existing) {
                snapshotsMap.set(s.id, s);
              } else {
                // Merge in case one has more metadata
                snapshotsMap.set(s.id, { ...existing, ...s });
              }
            }
          }
        }
      }
    } catch (err) {
      console.warn("Failed to load version history from relPath:", relPath, err);
    }
  }

  const result = Array.from(snapshotsMap.values()).sort((a, b) => b.timestamp - a.timestamp);

  // Sync back to both keys if one was empty or out-of-sync
  if (result.length > 0) {
    try {
      persistHistoryToLocalStorage(storage, noteId, relPath, result, true);
    } catch {
      /* ignore quota errors */
    }
  }

  return result;
}

/**
 * Saves a new version snapshot for a note with smart deduplication, interval throttling,
 * frontmatter/property preservation, and persistent storage.
 */
export function saveVersionSnapshot(
  note: Note,
  trigger: "auto" | "manual" | "pre-restore" = "auto",
  label?: string,
  force: boolean = false,
  explicitWordCount?: number,
  explicitCharCount?: number
): NoteVersionSnapshot | null {
  if (!note || !note.id || note.isLocked || isEncryptedNote(note.content)) return null;

  const relPath = getNoteRelativePath(note) || undefined;
  let content = note.content || "";

  // 1. Ensure frontmatter properties are preserved in Markdown content
  let parsedFm: ReturnType<typeof parseFrontmatterAndTags> | undefined;
  if (isMarkdownNote(note)) {
    parsedFm = parseFrontmatterAndTags(content);
    let updatedContent = content;

    // Ensure tags are in frontmatter if tags exist on note
    if (note.tags && note.tags.length > 0) {
      const currentFmTags = parsedFm.frontmatterTags || [];
      const hasAllTags = note.tags.every((t) => currentFmTags.includes(t));
      if (!hasAllTags || !parsedFm.hasFrontmatter) {
        updatedContent = updateFrontmatterTags(updatedContent, note.tags);
        parsedFm = parseFrontmatterAndTags(updatedContent);
      }
    }

    // Ensure icon / iconColor are in frontmatter if present
    if (note.icon !== undefined || note.iconColor !== undefined) {
      updatedContent = updateFrontmatterIcon(updatedContent, note.icon, note.iconColor);
      parsedFm = parseFrontmatterAndTags(updatedContent);
    }

    // Ensure favorite is in frontmatter if present
    if (note.isFavorite !== undefined) {
      updatedContent = updateFrontmatterFavorite(updatedContent, note.isFavorite);
      parsedFm = parseFrontmatterAndTags(updatedContent);
    }

    content = updatedContent;
  }

  const existingHistory = getNoteVersionHistory(note, relPath);

  // Throttling and Deduplication
  if (existingHistory.length > 0 && !force) {
    const latest = existingHistory[0];

    // For pre-restore, never create duplicate snapshot if identical content
    if (trigger === "pre-restore" && latest.content === content) {
      return null;
    }

    // If identical content, never create a new auto snapshot
    if (latest.content === content && trigger === "auto" && !label) {
      return null;
    }

    // For auto snapshots, enforce minimum time interval and change thresholds
    if (trigger === "auto" && !label) {
      const timeSinceLastSnapshot = Date.now() - latest.timestamp;

      // Minimum cooldown between automatic snapshots: 60 seconds (1 minute)
      if (timeSinceLastSnapshot < 60 * 1000) {
        return null;
      }

      // If under AUTO_SNAPSHOT_MIN_INTERVAL_MS (5 minutes), require meaningful character change (>= 50 chars)
      const charDiff = Math.abs(content.length - latest.content.length);
      if (timeSinceLastSnapshot < AUTO_SNAPSHOT_MIN_INTERVAL_MS && charDiff < AUTO_SNAPSHOT_MIN_CHAR_DIFF) {
        return null;
      }
    }
  }

  const wordCount = explicitWordCount !== undefined ? explicitWordCount : countWords(content);
  const charCount = explicitCharCount !== undefined ? explicitCharCount : countCharacters(content);

  const snapshotTags = (note.tags && note.tags.length > 0)
    ? note.tags
    : (parsedFm ? parsedFm.allTags : []);

  const snapshot: NoteVersionSnapshot = {
    id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    noteId: note.id,
    relPath,
    timestamp: Date.now(),
    title: note.title || note.fileName || "Untitled",
    content,
    contentFormat: resolveNoteContentFormat(note),
    wordCount,
    charCount,
    trigger,
    label: label?.trim() || undefined,
    tags: snapshotTags.length > 0 ? snapshotTags : undefined,
    icon: note.icon || (typeof parsedFm?.frontmatterData?.icon === "string" ? parsedFm.frontmatterData.icon : undefined),
    iconColor: note.iconColor || (typeof (parsedFm?.frontmatterData?.iconColor || parsedFm?.frontmatterData?.icon_color) === "string"
      ? (parsedFm?.frontmatterData?.iconColor || parsedFm?.frontmatterData?.icon_color)
      : undefined),
    isFavorite: note.isFavorite ?? (typeof parsedFm?.frontmatterData?.favorite === "boolean"
      ? parsedFm.frontmatterData.favorite
      : (typeof parsedFm?.frontmatterData?.isFavorite === "boolean" ? parsedFm.frontmatterData.isFavorite : undefined)),
    frontmatterData: parsedFm?.hasFrontmatter ? parsedFm.frontmatterData : undefined,
  };

  // Add new snapshot at beginning and trim to max limit while protecting pinned snapshots
  const combined = [snapshot, ...existingHistory];
  let updated = combined;
  if (combined.length > MAX_VERSIONS_PER_NOTE) {
    const pinned = combined.filter((s) => Boolean(s.isPinned));
    const unpinned = combined.filter((s) => !s.isPinned);
    const keepUnpinnedCount = Math.max(0, MAX_VERSIONS_PER_NOTE - pinned.length);
    const keptIds = new Set([
      ...pinned.slice(0, MAX_VERSIONS_PER_NOTE).map((s) => s.id),
      ...unpinned.slice(0, keepUnpinnedCount).map((s) => s.id),
    ]);
    updated = combined.filter((s) => keptIds.has(s.id));
  }

  try {
    const storage = getStorage();
    if (storage) {
      persistHistoryToLocalStorage(storage, note.id, relPath, updated);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("luno:version-snapshot-saved", {
          detail: { noteId: note.id, versionId: snapshot.id },
        })
      );
    }
  } catch (err) {
    console.warn("Failed to save version history to localStorage:", err);
  }

  // Also asynchronously persist to workspace folder if available
  if (relPath) {
    scheduleSaveWorkspaceHistory(relPath, updated);
  }

  return snapshot;
}

/**
 * Toggles the pinned state of a single version snapshot while preserving its original timestamp.
 */
export function toggleVersionSnapshotPin(
  noteOrId: string | Note,
  versionId: string,
  explicitRelPath?: string | null
): NoteVersionSnapshot | null {
  if (!noteOrId || !versionId) return null;
  const history = getNoteVersionHistory(noteOrId, explicitRelPath);
  const target = history.find((v) => v.id === versionId);
  if (!target) return null;

  const nextIsPinned = !target.isPinned;
  const maxPinnedAt = history.reduce(
    (max, v) => (v.isPinned && typeof v.pinnedAt === "number" && v.pinnedAt > max ? v.pinnedAt : max),
    0
  );
  const nextPinnedAt = nextIsPinned ? Math.max(Date.now(), maxPinnedAt + 1) : undefined;

  let updatedSnapshot: NoteVersionSnapshot | null = null;
  const updated = history.map((v) => {
    if (v.id !== versionId) return v;
    if (nextIsPinned) {
      updatedSnapshot = { ...v, isPinned: true, pinnedAt: nextPinnedAt };
      return updatedSnapshot;
    }
    const { isPinned: _omitPinned, pinnedAt: _omitPinnedAt, ...rest } = v;
    updatedSnapshot = rest;
    return rest;
  });

  const noteId = typeof noteOrId === "object" ? noteOrId.id : noteOrId;
  let relPath = explicitRelPath || (typeof noteOrId === "object" ? getNoteRelativePath(noteOrId) : null);
  if (!relPath && history[0]?.relPath) {
    relPath = history[0].relPath;
  }

  try {
    const storage = getStorage();
    if (storage) {
      persistHistoryToLocalStorage(storage, noteId, relPath, updated);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("luno:version-snapshot-saved", {
          detail: { noteId, versionId },
        })
      );
    }
  } catch (err) {
    console.warn("Failed to toggle version snapshot pin in localStorage:", err);
  }

  if (relPath) {
    scheduleSaveWorkspaceHistory(relPath, updated);
  }

  return updatedSnapshot;
}

/**
 * Deletes a single version snapshot
 */
export function deleteVersionSnapshot(
  noteOrId: string | Note,
  versionId: string,
  explicitRelPath?: string | null
): void {
  if (!noteOrId || !versionId) return;
  const history = getNoteVersionHistory(noteOrId, explicitRelPath);
  const updated = history.filter((v) => v.id !== versionId);

  const noteId = typeof noteOrId === "object" ? noteOrId.id : noteOrId;
  let relPath = explicitRelPath || (typeof noteOrId === "object" ? getNoteRelativePath(noteOrId) : null);
  if (!relPath && history[0]?.relPath) {
    relPath = history[0].relPath;
  }

  try {
    const storage = getStorage();
    if (storage) {
      persistHistoryToLocalStorage(storage, noteId, relPath, updated);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("luno:version-snapshot-saved", {
          detail: { noteId, versionId },
        })
      );
    }
  } catch (err) {
    console.warn("Failed to delete version snapshot from localStorage:", err);
  }

  if (relPath) {
    scheduleSaveWorkspaceHistory(relPath, updated);
  }
}

/**
 * Clears all version history for a note
 */
export function clearNoteHistory(
  noteOrId: string | Note,
  explicitRelPath?: string | null,
  rootDirHandle?: FileSystemDirectoryHandle | null
): void {
  if (!noteOrId && !explicitRelPath) return;

  const noteId = typeof noteOrId === "object" ? noteOrId.id : (noteOrId || "");
  const relPath = explicitRelPath || (typeof noteOrId === "object" ? getNoteRelativePath(noteOrId) : null);

  // Cancel any pending debounced timers
  if (relPath) {
    const existing = debouncedHistoryTimers.get(relPath);
    if (existing) {
      clearTimeout(existing);
      debouncedHistoryTimers.delete(relPath);
    }
  }

  try {
    const storage = getStorage();
    if (storage) {
      if (noteId) storage.removeItem(getStorageKey(noteId));
      if (relPath) storage.removeItem(getPathStorageKey(relPath));
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("luno:version-snapshot-saved", {
          detail: { noteId, relPath, cleared: true },
        })
      );
    }
  } catch (err) {
    console.warn("Failed to clear version history from localStorage:", err);
  }

  if (relPath) {
    void deleteWorkspaceHistoryFromDisk(rootDirHandle ?? null, relPath);
  }
}

export const clearNoteVersionHistory = clearNoteHistory;

/**
 * Gets a specific snapshot by ID
 */
export function getVersionSnapshot(
  noteOrId: string | Note,
  versionId: string,
  explicitRelPath?: string | null
): NoteVersionSnapshot | null {
  if (!noteOrId || !versionId) return null;
  const history = getNoteVersionHistory(noteOrId, explicitRelPath);
  return history.find((v) => v.id === versionId) || null;
}

// ---------------------------------------------------------------------------
// Workspace Disk Persistence (.luno/history/<file>.json)
// ---------------------------------------------------------------------------

const debouncedHistoryTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function scheduleSaveWorkspaceHistory(
  relPath: string,
  history: NoteVersionSnapshot[],
  rootDirHandle: FileSystemDirectoryHandle | null = null
) {
  const existing = debouncedHistoryTimers.get(relPath);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    debouncedHistoryTimers.delete(relPath);
    void saveWorkspaceHistoryToDisk(rootDirHandle, relPath, history);
  }, 1000);

  debouncedHistoryTimers.set(relPath, timer);
}

/**
 * 64-bit fast deterministic string hash (combining two 32-bit hashes).
 * Returns a 16-character hexadecimal string.
 */
export function hashHistoryPath(str: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c64e6d;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const hex2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${hex1}${hex2}`;
}

/**
 * Computes a filesystem-safe filename for storing history snapshots in `.luno/history/`.
 * Ensures:
 * 1. Safe characters across Windows, macOS, and Linux (replaces \ / : * ? " < > | and control chars).
 * 2. Guaranteed total length <= 90 characters (Windows NTFS / ext4 255 character limit is never exceeded).
 * 3. Preserves human-readable title/path prefix (including UTF-8/Thai/Unicode without bloated percent encoding).
 * 4. Deterministic 64-bit hash suffix ensures uniqueness and collision resistance.
 */
export function getHistoryDiskFilename(relPath: string): string {
  const normalized = (relPath || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!normalized) return `note_${hashHistoryPath("")}.json`;

  const sanitized = normalized
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\x00-\x1F]/g, "_")
    .replace(/\s+/g, " ")
    .replace(/_+/g, "_")
    .trim()
    .replace(/^_+|_+$/g, "");

  const safePrefix = sanitized.slice(0, 60).trim().replace(/\.+$/, "") || "note";
  const hash = hashHistoryPath(normalized);
  return `${safePrefix}_${hash}.json`;
}

/**
 * Legacy filename used prior to safe hash-prefixing (for backward compatibility).
 */
export function getLegacyHistoryDiskFilename(relPath: string): string {
  const safeName = encodeURIComponent(relPath).replace(/%/g, "_");
  return `${safeName}.json`;
}

export async function saveWorkspaceHistoryToDisk(
  rootDirHandle: FileSystemDirectoryHandle | null,
  relPath: string,
  history: NoteVersionSnapshot[]
): Promise<void> {
  if (!relPath) return;
  if (!history || history.length === 0) {
    await deleteWorkspaceHistoryFromDisk(rootDirHandle, relPath);
    return;
  }

  const electronAPI = window.electronAPI;
  const jsonStr = JSON.stringify(history, null, 2);
  const filename = getHistoryDiskFilename(relPath);

  if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullPath = `${saved.folderPath}/.luno/history/${filename}`;
        await electronAPI.writeFileContent({ fullPath, content: jsonStr });
        return;
      }
    } catch (err) {
      console.warn("Failed to write .luno/history in Electron", err);
    }
  }

  if (!rootDirHandle) return;

  try {
    const metaDir = await rootDirHandle.getDirectoryHandle(".luno", { create: true });
    const historyDir = await metaDir.getDirectoryHandle("history", { create: true });
    const fileHandle = await historyDir.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(jsonStr);
    await writable.close();
  } catch (err) {
    console.warn("Failed to write .luno/history file", err);
  }
}

export async function deleteWorkspaceHistoryFromDisk(
  rootDirHandle: FileSystemDirectoryHandle | null,
  relPath: string
): Promise<void> {
  if (!relPath) return;
  const electronAPI = window.electronAPI;
  const safeFilename = getHistoryDiskFilename(relPath);
  const legacyFilename = getLegacyHistoryDiskFilename(relPath);

  if (electronAPI?.getSavedWorkspace && electronAPI?.deleteFileOrFolder) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullPath = `${saved.folderPath}/.luno/history/${safeFilename}`;
        await electronAPI.deleteFileOrFolder(fullPath);
        if (legacyFilename !== safeFilename) {
          const legacyFullPath = `${saved.folderPath}/.luno/history/${legacyFilename}`;
          await electronAPI.deleteFileOrFolder(legacyFullPath);
        }
        return;
      }
    } catch (err) {
      console.warn("Failed to delete .luno/history in Electron", err);
    }
  }

  if (!rootDirHandle) return;

  try {
    const metaDir = await rootDirHandle.getDirectoryHandle(".luno", { create: false });
    const historyDir = await metaDir.getDirectoryHandle("history", { create: false });
    try {
      await historyDir.removeEntry(safeFilename);
    } catch { /* ignore */ }
    if (legacyFilename !== safeFilename) {
      try {
        await historyDir.removeEntry(legacyFilename);
      } catch { /* ignore */ }
    }
  } catch {
    // ignore
  }
}

/**
 * Migrates version history when a file is renamed or moved to a new relative path.
 * Updates snapshots' relPath, transfers localStorage entries, and updates/renames disk files.
 */
export async function renameNoteVersionHistory(
  oldRelPath: string,
  newRelPath: string,
  noteId?: string,
  rootDirHandle?: FileSystemDirectoryHandle | null
): Promise<void> {
  if (!oldRelPath || !newRelPath || oldRelPath === newRelPath) return;

  // Cancel any pending debounced save for oldRelPath
  const existingTimer = debouncedHistoryTimers.get(oldRelPath);
  if (existingTimer) {
    clearTimeout(existingTimer);
    debouncedHistoryTimers.delete(oldRelPath);
  }

  // Load current history for this file
  const history = getNoteVersionHistory(noteId || "", oldRelPath);

  // Update relPath in all snapshots
  const updatedHistory = history.map((s) => ({
    ...s,
    relPath: newRelPath,
  }));

  const storage = getStorage();
  try {
    if (storage) {
      // Remove old path key
      storage.removeItem(getPathStorageKey(oldRelPath));

      if (updatedHistory.length > 0) {
        persistHistoryToLocalStorage(storage, noteId || undefined, newRelPath, updatedHistory);
      }
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("luno:version-snapshot-saved", {
          detail: { noteId, oldRelPath, newRelPath },
        })
      );
    }
  } catch (err) {
    console.warn("Failed migrating version history in localStorage:", err);
  }

  // Disk operations: delete old history from disk, write updated history to new path
  try {
    await deleteWorkspaceHistoryFromDisk(rootDirHandle ?? null, oldRelPath);
    if (updatedHistory.length > 0) {
      await saveWorkspaceHistoryToDisk(rootDirHandle ?? null, newRelPath, updatedHistory);
    }
  } catch (err) {
    console.warn("Failed migrating workspace history on disk:", err);
  }
}

export async function loadWorkspaceHistoryFromDisk(
  rootDirHandle: FileSystemDirectoryHandle | null,
  relPath: string
): Promise<NoteVersionSnapshot[] | null> {
  const electronAPI = window.electronAPI;
  const safeFilename = getHistoryDiskFilename(relPath);
  const legacyFilename = getLegacyHistoryDiskFilename(relPath);

  if (electronAPI?.getSavedWorkspace && electronAPI?.readFileContent) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        // 1. Try reading the safe hashed filename
        const fullPath = `${saved.folderPath}/.luno/history/${safeFilename}`;
        let content = await electronAPI.readFileContent(fullPath);

        // 2. If not found, fallback to legacy percent-encoded filename
        if (!content && legacyFilename !== safeFilename) {
          const legacyFullPath = `${saved.folderPath}/.luno/history/${legacyFilename}`;
          content = await electronAPI.readFileContent(legacyFullPath);
        }

        if (content) {
          const list = JSON.parse(content);
          if (Array.isArray(list)) return list;
        }
      }
    } catch { /* ignore */ }
  }

  if (!rootDirHandle) return null;

  try {
    const metaDir = await rootDirHandle.getDirectoryHandle(".luno", { create: false });
    const historyDir = await metaDir.getDirectoryHandle("history", { create: false });

    // 1. Try reading safe hashed filename
    let fileHandle: FileSystemFileHandle | null = null;
    try {
      fileHandle = await historyDir.getFileHandle(safeFilename, { create: false });
    } catch {
      // 2. Fallback to legacy filename
      if (legacyFilename !== safeFilename) {
        try {
          fileHandle = await historyDir.getFileHandle(legacyFilename, { create: false });
        } catch { /* ignore */ }
      }
    }

    if (fileHandle) {
      const file = await fileHandle.getFile();
      const content = await file.text();
      if (content) {
        const list = JSON.parse(content);
        if (Array.isArray(list)) return list;
      }
    }
  } catch { /* ignore */ }

  return null;
}

export interface HistoryDateGroup {
  id: string;
  title: string;
  items: NoteVersionSnapshot[];
}

/**
 * Groups version snapshots chronologically into categorized subheadings:
 * - Today (วันนี้)
 * - Yesterday (เมื่อวาน)
 * - Specific dates within past 7 days (formatted with user's dateFormat e.g. "2026-09-19" or "19/09/2026")
 * - Last week (สัปดาห์ที่แล้ว)
 * - Last month (เดือนที่แล้ว)
 * - Older (เก่ากว่านี้)
 */
export function groupVersionSnapshots(
  snapshots: NoteVersionSnapshot[],
  dateFormat: string = "YYYY-MM-DD",
  language: string = "en",
  translations?: {
    today?: string;
    yesterday?: string;
    lastWeek?: string;
    lastMonth?: string;
    older?: string;
  }
): HistoryDateGroup[] {
  if (!snapshots || snapshots.length === 0) return [];

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86400000;
  const sevenDaysAgo = todayStart - 6 * 86400000;
  const fourteenDaysAgo = todayStart - 13 * 86400000;
  const thirtyDaysAgo = todayStart - 29 * 86400000;

  const isTh = language === "th";
  const labelToday = translations?.today || (translate(isTh ? "th" : "en", "webViewer.today"));
  const labelYesterday = translations?.yesterday || (translate(isTh ? "th" : "en", "webViewer.yesterday"));
  const labelLastWeek = translations?.lastWeek || (translate(isTh ? "th" : "en", "versionHistoryPanel.lastWeek"));
  const labelLastMonth = translations?.lastMonth || (translate(isTh ? "th" : "en", "versionHistoryPanel.lastMonth"));
  const labelOlder = translations?.older || (translate(isTh ? "th" : "en", "versionHistoryPanel.older"));

  const groupMap = new Map<string, HistoryDateGroup>();
  const groupOrder: string[] = [];

  for (const item of snapshots) {
    const ts = item.timestamp || 0;
    let groupId: string;
    let groupTitle: string;

    if (ts >= todayStart) {
      groupId = "today";
      groupTitle = labelToday;
    } else if (ts >= yesterdayStart) {
      groupId = "yesterday";
      groupTitle = labelYesterday;
    } else if (ts >= sevenDaysAgo) {
      const d = new Date(ts);
      const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      groupId = `date_${dayKey}`;
      groupTitle = formatDate(ts, dateFormat, language);
    } else if (ts >= fourteenDaysAgo) {
      groupId = "lastWeek";
      groupTitle = labelLastWeek;
    } else if (ts >= thirtyDaysAgo) {
      groupId = "lastMonth";
      groupTitle = labelLastMonth;
    } else {
      groupId = "older";
      groupTitle = labelOlder;
    }

    if (!groupMap.has(groupId)) {
      groupMap.set(groupId, {
        id: groupId,
        title: groupTitle,
        items: [],
      });
      groupOrder.push(groupId);
    }

    groupMap.get(groupId)!.items.push(item);
  }

  return groupOrder.map((id) => groupMap.get(id)!);
}


