import type { Note } from "@/hooks/useNotes";
import { safeSetLocalStorageItem } from "./storageUtils";

/**
 * Utility for persisting shared file and folder metadata in `.luno/shared.json`
 * (with workspace-scoped `localStorage` fallback for cloud-only or browser sessions).
 */

export const ROOT_SHARED_FOLDER_KEY = "__opened_root__";
const SHARED_STORAGE_PREFIX = "luno_shared_items_";

export interface SharedItemEntry {
  driveId?: string;
  shareLink?: string;
  sharedAt: number;
}

export interface WorkspaceSharedState {
  version: number;
  /** Map of normalized relative file paths (e.g. "Docs/spec.md" or "welcome.md") -> metadata */
  files: Record<string, SharedItemEntry>;
  /** Map of normalized relative folder paths (e.g. "Docs", "Docs/Sub", or "__opened_root__") -> metadata */
  folders: Record<string, SharedItemEntry>;
}

export interface EffectiveShareStatus {
  isShared: boolean;
  isDirect: boolean;
  driveId?: string;
  shareLink?: string;
  /** Normalized folder path (or "__opened_root__") that grants inherited sharing, if not directly shared. */
  inheritedFrom?: string;
}

export function createEmptySharedState(): WorkspaceSharedState {
  return {
    version: 1,
    files: {},
    folders: {},
  };
}

export function normalizeSharedPath(rawPath?: string | null): string {
  const trimmed = (rawPath || "").trim();
  if (!trimmed) return "";
  if (trimmed === ROOT_SHARED_FOLDER_KEY) return ROOT_SHARED_FOLDER_KEY;
  return trimmed
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .trim();
}

export function getNoteSharedRelativePath(
  note: Partial<Pick<Note, "folderPath" | "fileName" | "title">> | null | undefined
): string {
  if (!note) return "";
  const fileName = (note.fileName || "").trim();
  if (!fileName) return "";
  const folder = normalizeSharedPath(note.folderPath);
  return folder && folder !== ROOT_SHARED_FOLDER_KEY
    ? normalizeSharedPath(`${folder}/${fileName}`)
    : normalizeSharedPath(fileName);
}

function findEntryCaseInsensitive(
  record: Record<string, SharedItemEntry>,
  targetPath: string
): { key: string; entry: SharedItemEntry } | null {
  const norm = normalizeSharedPath(targetPath);
  if (!norm) return null;
  if (record[norm]) {
    return { key: norm, entry: record[norm] };
  }
  const lower = norm.toLowerCase();
  for (const [key, entry] of Object.entries(record)) {
    if (normalizeSharedPath(key).toLowerCase() === lower) {
      return { key, entry };
    }
  }
  return null;
}

export function getSharedAncestorFolderPath(
  folderPath: string | undefined,
  sharedState?: WorkspaceSharedState | null,
  includeSelf = true
): { folderPath: string; entry: SharedItemEntry } | null {
  if (!sharedState || Object.keys(sharedState.folders).length === 0) {
    return null;
  }

  const norm = normalizeSharedPath(folderPath);
  if (norm && norm !== ROOT_SHARED_FOLDER_KEY) {
    const segments = norm.split("/").filter(Boolean);
    const maxLen = includeSelf ? segments.length : segments.length - 1;
    // Check nearest shared ancestor first (deepest to shallowest)
    for (let len = maxLen; len >= 1; len--) {
      const candidate = segments.slice(0, len).join("/");
      const found = findEntryCaseInsensitive(sharedState.folders, candidate);
      if (found) {
        return { folderPath: found.key, entry: found.entry };
      }
    }
  }

  // Finally check workspace root share (for non-root items, or self when includeSelf && norm === root)
  const checkRoot = norm === ROOT_SHARED_FOLDER_KEY ? includeSelf : true;
  if (checkRoot) {
    const rootEntry = sharedState.folders[ROOT_SHARED_FOLDER_KEY];
    if (rootEntry) {
      return { folderPath: ROOT_SHARED_FOLDER_KEY, entry: rootEntry };
    }
  }

  return null;
}

export function getFolderShareStatus(
  folderPath: string,
  sharedState?: WorkspaceSharedState | null
): EffectiveShareStatus {
  if (!sharedState) {
    return { isShared: false, isDirect: false };
  }
  const norm = normalizeSharedPath(folderPath);
  if (!norm) {
    return { isShared: false, isDirect: false };
  }

  const direct = findEntryCaseInsensitive(sharedState.folders, norm);
  if (direct) {
    return {
      isShared: true,
      isDirect: true,
      driveId: direct.entry.driveId,
      shareLink: direct.entry.shareLink,
    };
  }

  const ancestor = getSharedAncestorFolderPath(norm, sharedState, false);
  if (ancestor) {
    return {
      isShared: true,
      isDirect: false,
      driveId: ancestor.entry.driveId,
      shareLink: ancestor.entry.shareLink,
      inheritedFrom: ancestor.folderPath,
    };
  }

  return { isShared: false, isDirect: false };
}

export function getNoteShareStatus(
  note: Partial<Pick<Note, "folderPath" | "fileName" | "title" | "driveFileId" | "isShared" | "driveShareLink">> | null | undefined,
  sharedState?: WorkspaceSharedState | null
): EffectiveShareStatus {
  if (!note) {
    return { isShared: false, isDirect: false };
  }

  const relPath = getNoteSharedRelativePath(note);

  if (sharedState && relPath) {
    const directByPath = findEntryCaseInsensitive(sharedState.files, relPath);
    if (directByPath) {
      return {
        isShared: true,
        isDirect: true,
        driveId: directByPath.entry.driveId || note.driveFileId,
        shareLink: directByPath.entry.shareLink || note.driveShareLink,
      };
    }
  }

  if (sharedState && note.driveFileId) {
    for (const entry of Object.values(sharedState.files)) {
      if (entry.driveId && entry.driveId === note.driveFileId) {
        return {
          isShared: true,
          isDirect: true,
          driveId: entry.driveId,
          shareLink: entry.shareLink || note.driveShareLink,
        };
      }
    }
  }

  if (note.isShared) {
    return {
      isShared: true,
      isDirect: true,
      driveId: note.driveFileId,
      shareLink: note.driveShareLink,
    };
  }

  const inherited = getSharedAncestorFolderPath(note.folderPath, sharedState, true);
  if (inherited) {
    return {
      isShared: true,
      isDirect: false,
      driveId: inherited.entry.driveId,
      shareLink: inherited.entry.shareLink,
      inheritedFrom: inherited.folderPath,
    };
  }

  return { isShared: false, isDirect: false };
}

export function setSharedFileEntry(
  state: WorkspaceSharedState,
  relativeFilePath: string,
  entry: SharedItemEntry
): WorkspaceSharedState {
  const norm = normalizeSharedPath(relativeFilePath);
  if (!norm || norm === ROOT_SHARED_FOLDER_KEY) return state;

  const nextFiles: Record<string, SharedItemEntry> = {};
  const targetLower = norm.toLowerCase();
  for (const [k, v] of Object.entries(state.files)) {
    if (normalizeSharedPath(k).toLowerCase() !== targetLower) {
      nextFiles[k] = v;
    }
  }
  nextFiles[norm] = { ...entry };

  return {
    ...state,
    files: nextFiles,
  };
}

export function removeSharedFilePath(
  state: WorkspaceSharedState,
  relativeFilePath: string
): WorkspaceSharedState {
  const norm = normalizeSharedPath(relativeFilePath);
  if (!norm) return state;
  const targetLower = norm.toLowerCase();
  let changed = false;
  const nextFiles: Record<string, SharedItemEntry> = {};
  for (const [k, v] of Object.entries(state.files)) {
    if (normalizeSharedPath(k).toLowerCase() === targetLower) {
      changed = true;
      continue;
    }
    nextFiles[k] = v;
  }
  return changed ? { ...state, files: nextFiles } : state;
}

export function renameSharedFilePath(
  state: WorkspaceSharedState,
  oldRelativeFilePath: string,
  newRelativeFilePath: string
): WorkspaceSharedState {
  const oldNorm = normalizeSharedPath(oldRelativeFilePath);
  const newNorm = normalizeSharedPath(newRelativeFilePath);
  if (!oldNorm || !newNorm || oldNorm.toLowerCase() === newNorm.toLowerCase()) {
    if (oldNorm && newNorm && oldNorm !== newNorm) {
      const found = findEntryCaseInsensitive(state.files, oldNorm);
      if (found) {
        return setSharedFileEntry(removeSharedFilePath(state, oldNorm), newNorm, found.entry);
      }
    }
    return state;
  }

  const found = findEntryCaseInsensitive(state.files, oldNorm);
  if (!found) return state;
  return setSharedFileEntry(removeSharedFilePath(state, oldNorm), newNorm, found.entry);
}

export function setSharedFolderEntry(
  state: WorkspaceSharedState,
  folderPath: string,
  entry: SharedItemEntry
): WorkspaceSharedState {
  const norm = normalizeSharedPath(folderPath);
  if (!norm) return state;

  const nextFolders: Record<string, SharedItemEntry> = {};
  const targetLower = norm.toLowerCase();
  for (const [k, v] of Object.entries(state.folders)) {
    if (normalizeSharedPath(k).toLowerCase() !== targetLower) {
      nextFolders[k] = v;
    }
  }
  nextFolders[norm] = { ...entry };

  return {
    ...state,
    folders: nextFolders,
  };
}

export function removeSharedFolderPath(
  state: WorkspaceSharedState,
  folderPath: string,
  options: { cascadeChildren?: boolean } = { cascadeChildren: true }
): WorkspaceSharedState {
  const norm = normalizeSharedPath(folderPath);
  if (!norm) return state;
  const cascade = options.cascadeChildren !== false;
  const targetLower = norm.toLowerCase();
  const prefixLower = `${targetLower}/`;

  let changed = false;
  const nextFolders: Record<string, SharedItemEntry> = {};
  for (const [k, v] of Object.entries(state.folders)) {
    const kLower = normalizeSharedPath(k).toLowerCase();
    if (kLower === targetLower || (cascade && norm !== ROOT_SHARED_FOLDER_KEY && kLower.startsWith(prefixLower))) {
      changed = true;
      continue;
    }
    nextFolders[k] = v;
  }

  let nextFiles = state.files;
  if (cascade && norm !== ROOT_SHARED_FOLDER_KEY) {
    const filteredFiles: Record<string, SharedItemEntry> = {};
    for (const [k, v] of Object.entries(state.files)) {
      const kLower = normalizeSharedPath(k).toLowerCase();
      if (kLower.startsWith(prefixLower)) {
        changed = true;
        continue;
      }
      filteredFiles[k] = v;
    }
    nextFiles = filteredFiles;
  }

  return changed ? { ...state, files: nextFiles, folders: nextFolders } : state;
}

export function renameSharedFolderPath(
  state: WorkspaceSharedState,
  oldFolderPath: string,
  newFolderPath: string
): WorkspaceSharedState {
  const oldNorm = normalizeSharedPath(oldFolderPath);
  const newNorm = normalizeSharedPath(newFolderPath);
  if (!oldNorm || !newNorm || oldNorm === ROOT_SHARED_FOLDER_KEY || newNorm === ROOT_SHARED_FOLDER_KEY) {
    return state;
  }
  if (oldNorm === newNorm) return state;

  const oldLower = oldNorm.toLowerCase();
  const oldPrefixLower = `${oldLower}/`;
  let changed = false;

  const nextFolders: Record<string, SharedItemEntry> = {};
  for (const [k, v] of Object.entries(state.folders)) {
    const kNorm = normalizeSharedPath(k);
    const kLower = kNorm.toLowerCase();
    if (kLower === oldLower) {
      nextFolders[newNorm] = v;
      changed = true;
    } else if (kLower.startsWith(oldPrefixLower)) {
      const suffix = kNorm.slice(oldNorm.length);
      nextFolders[`${newNorm}${suffix}`] = v;
      changed = true;
    } else {
      nextFolders[k] = v;
    }
  }

  const nextFiles: Record<string, SharedItemEntry> = {};
  for (const [k, v] of Object.entries(state.files)) {
    const kNorm = normalizeSharedPath(k);
    const kLower = kNorm.toLowerCase();
    if (kLower.startsWith(oldPrefixLower)) {
      const suffix = kNorm.slice(oldNorm.length);
      nextFiles[`${newNorm}${suffix}`] = v;
      changed = true;
    } else {
      nextFiles[k] = v;
    }
  }

  return changed ? { ...state, files: nextFiles, folders: nextFolders } : state;
}

export function normalizeSharedStatePayload(raw: unknown): WorkspaceSharedState {
  if (!raw || typeof raw !== "object") {
    return createEmptySharedState();
  }
  const obj = raw as Partial<WorkspaceSharedState>;
  const sanitizeMap = (
    input: unknown,
    allowRootKey: boolean
  ): Record<string, SharedItemEntry> => {
    const result: Record<string, SharedItemEntry> = {};
    if (!input || typeof input !== "object") return result;
    for (const [rawKey, val] of Object.entries(input as Record<string, unknown>)) {
      const normKey = normalizeSharedPath(rawKey);
      if (!normKey) continue;
      if (!allowRootKey && normKey === ROOT_SHARED_FOLDER_KEY) continue;
      if (!val || typeof val !== "object") continue;
      const item = val as Partial<SharedItemEntry>;
      result[normKey] = {
        ...(typeof item.driveId === "string" && item.driveId.trim() ? { driveId: item.driveId.trim() } : {}),
        ...(typeof item.shareLink === "string" && item.shareLink.trim() ? { shareLink: item.shareLink.trim() } : {}),
        sharedAt: typeof item.sharedAt === "number" && Number.isFinite(item.sharedAt) ? item.sharedAt : Date.now(),
      };
    }
    return result;
  };

  return {
    version: 1,
    files: sanitizeMap(obj.files, false),
    folders: sanitizeMap(obj.folders, true),
  };
}

function getStorageKey(workspaceKey?: string | null): string | null {
  const clean = (workspaceKey || "").trim();
  if (!clean) return null;
  return `${SHARED_STORAGE_PREFIX}${clean}`;
}

function loadFromLocalStorage(workspaceKey?: string | null): WorkspaceSharedState | null {
  const key = getStorageKey(workspaceKey);
  if (!key || typeof window === "undefined" || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return normalizeSharedStatePayload(JSON.parse(raw));
  } catch {
    return null;
  }
}

function saveToLocalStorage(workspaceKey: string | null | undefined, state: WorkspaceSharedState): void {
  const key = getStorageKey(workspaceKey);
  if (!key || typeof window === "undefined" || !window.localStorage) return;
  try {
    safeSetLocalStorageItem(key, JSON.stringify(state));
  } catch {
    // ignore storage quota failures
  }
}

export async function saveWorkspaceSharedState(
  rootDirHandle: FileSystemDirectoryHandle | null,
  state: WorkspaceSharedState,
  workspaceKey?: string | null
): Promise<void> {
  const normalized = normalizeSharedStatePayload(state);
  saveToLocalStorage(workspaceKey, normalized);
  const jsonStr = JSON.stringify(normalized, null, 2);

  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullPath = `${saved.folderPath}/.luno/shared.json`;
        await electronAPI.writeFileContent({ fullPath, content: jsonStr });
        return;
      }
    } catch (err) {
      console.warn("Failed to write .luno/shared.json in Electron", err);
    }
  }

  if (!rootDirHandle) return;

  try {
    const metaDir = await rootDirHandle.getDirectoryHandle(".luno", { create: true });
    const fileHandle = await metaDir.getFileHandle("shared.json", { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(jsonStr);
    await writable.close();
  } catch (err) {
    console.warn("Failed to write .luno/shared.json", err);
  }
}

export async function loadWorkspaceSharedState(
  rootDirHandle: FileSystemDirectoryHandle | null,
  workspaceKey?: string | null
): Promise<WorkspaceSharedState> {
  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI?.getSavedWorkspace && electronAPI?.readFileContent) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullPath = `${saved.folderPath}/.luno/shared.json`;
        const content = await electronAPI.readFileContent(fullPath);
        if (content) {
          const parsed = normalizeSharedStatePayload(JSON.parse(content));
          saveToLocalStorage(workspaceKey, parsed);
          return parsed;
        }
      }
    } catch {
      // file might not exist yet
    }
  }

  if (rootDirHandle) {
    try {
      const metaDir = await rootDirHandle.getDirectoryHandle(".luno", { create: false });
      const fileHandle = await metaDir.getFileHandle("shared.json", { create: false });
      const file = await fileHandle.getFile();
      const text = await file.text();
      if (text) {
        const parsed = normalizeSharedStatePayload(JSON.parse(text));
        saveToLocalStorage(workspaceKey, parsed);
        return parsed;
      }
    } catch {
      // not present
    }
  }

  return loadFromLocalStorage(workspaceKey) || createEmptySharedState();
}

export function areSharedStatesEqual(
  a?: WorkspaceSharedState | null,
  b?: WorkspaceSharedState | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const aFileKeys = Object.keys(a.files);
  const bFileKeys = Object.keys(b.files);
  if (aFileKeys.length !== bFileKeys.length) return false;
  for (const k of aFileKeys) {
    const av = a.files[k];
    const bv = b.files[k];
    if (!bv || av.driveId !== bv.driveId || av.shareLink !== bv.shareLink) return false;
  }
  const aFolderKeys = Object.keys(a.folders);
  const bFolderKeys = Object.keys(b.folders);
  if (aFolderKeys.length !== bFolderKeys.length) return false;
  for (const k of aFolderKeys) {
    const av = a.folders[k];
    const bv = b.folders[k];
    if (!bv || av.driveId !== bv.driveId || av.shareLink !== bv.shareLink) return false;
  }
  return true;
}
