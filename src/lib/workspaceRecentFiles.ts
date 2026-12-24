import type { Note } from "@/hooks/useNotes";
import { loadWorkspaceSession, type WorkspaceSessionData } from "@/hooks/useTabs";
import { safeSetLocalStorageItem } from "@/lib/storageUtils";
import { isVirtualTabId } from "@/lib/systemTabs";
import {
  getNoteWorkspaceRelativePath,
  isHiddenWorkspaceRelativePath,
  isWorkspaceVisibleNote,
  normalizeWorkspaceRelativePath,
} from "@/lib/workspaceVisibility";

/**
 * Utility for tracking and persisting files explicitly opened inside Luno Note
 * per workspace in `.luno/recent-files.json` (with workspace-scoped `localStorage` fallback).
 *
 * Ensures HomeView's Recent Files reflects only files opened in Luno that are currently
 * displayed in the workspace, never externally modified disk files or hidden/attachment items.
 */

export const MAX_RECENT_FILES = 100;
const RECENT_FILES_STORAGE_PREFIX = "luno_recent_files_";

export interface WorkspaceRecentFileEntry {
  /** Normalized workspace-relative path (e.g. "Docs/plan.md" or "welcome.md") */
  path: string;
  /** Epoch timestamp (ms) when the file was last opened inside Luno Note */
  openedAt: number;
}

export interface WorkspaceRecentFilesState {
  version: number;
  /** Ordered newest-opened first */
  items: WorkspaceRecentFileEntry[];
}

export interface ResolvedRecentNoteItem {
  note: Note;
  openedAt: number;
}

export function createEmptyRecentFilesState(): WorkspaceRecentFilesState {
  return {
    version: 1,
    items: [],
  };
}

function getStorageKey(workspaceKey?: string | null): string | null {
  const clean = (workspaceKey || "").trim();
  if (!clean) return null;
  return `${RECENT_FILES_STORAGE_PREFIX}${clean}`;
}

export function isValidRecentFilePath(rawPath?: string | null): boolean {
  const norm = normalizeWorkspaceRelativePath(rawPath);
  if (!norm) return false;
  if (isVirtualTabId(norm)) return false;
  if (norm.startsWith("img:")) return false;
  if (isHiddenWorkspaceRelativePath(norm)) return false;
  return true;
}

export function normalizeRecentFilesPayload(raw: unknown): WorkspaceRecentFilesState {
  const rawItems = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { items?: unknown }).items)
      ? (raw as { items: unknown[] }).items
      : [];

  const dedupedByLower = new Map<string, WorkspaceRecentFileEntry>();

  for (const item of rawItems) {
    if (!item || typeof item !== "object") continue;
    const rawPath = (item as { path?: unknown }).path;
    const rawOpenedAt = (item as { openedAt?: unknown }).openedAt;
    if (typeof rawPath !== "string") continue;
    if (typeof rawOpenedAt !== "number" || !Number.isFinite(rawOpenedAt) || rawOpenedAt <= 0) {
      continue;
    }

    const normPath = normalizeWorkspaceRelativePath(rawPath);
    if (!isValidRecentFilePath(normPath)) continue;

    const lower = normPath.toLowerCase();
    const existing = dedupedByLower.get(lower);
    if (!existing || rawOpenedAt > existing.openedAt) {
      dedupedByLower.set(lower, { path: normPath, openedAt: rawOpenedAt });
    }
  }

  const items = Array.from(dedupedByLower.values())
    .sort((a, b) => b.openedAt - a.openedAt || a.path.localeCompare(b.path))
    .slice(0, MAX_RECENT_FILES);

  return {
    version: 1,
    items,
  };
}

export function recordRecentFileOpen(
  state: WorkspaceRecentFilesState,
  relativePath: string,
  openedAt: number = Date.now()
): WorkspaceRecentFilesState {
  const normPath = normalizeWorkspaceRelativePath(relativePath);
  if (!isValidRecentFilePath(normPath)) {
    return state;
  }

  const ts = Number.isFinite(openedAt) && openedAt > 0 ? openedAt : Date.now();
  const targetLower = normPath.toLowerCase();
  const filtered = state.items.filter(
    (entry) => normalizeWorkspaceRelativePath(entry.path).toLowerCase() !== targetLower
  );

  const nextItems = [{ path: normPath, openedAt: ts }, ...filtered]
    .sort((a, b) => b.openedAt - a.openedAt || a.path.localeCompare(b.path))
    .slice(0, MAX_RECENT_FILES);

  return {
    version: 1,
    items: nextItems,
  };
}

export function renameRecentFilePath(
  state: WorkspaceRecentFilesState,
  oldRelativePath: string,
  newRelativePath: string
): WorkspaceRecentFilesState {
  const oldNorm = normalizeWorkspaceRelativePath(oldRelativePath);
  if (!oldNorm) return state;

  const oldLower = oldNorm.toLowerCase();
  const matched = state.items.find(
    (entry) => normalizeWorkspaceRelativePath(entry.path).toLowerCase() === oldLower
  );
  if (!matched) return state;

  const remaining = state.items.filter(
    (entry) => normalizeWorkspaceRelativePath(entry.path).toLowerCase() !== oldLower
  );

  const newNorm = normalizeWorkspaceRelativePath(newRelativePath);
  if (!isValidRecentFilePath(newNorm)) {
    return {
      version: 1,
      items: remaining,
    };
  }

  const newLower = newNorm.toLowerCase();
  const existingTarget = remaining.find(
    (entry) => normalizeWorkspaceRelativePath(entry.path).toLowerCase() === newLower
  );
  const withoutTarget = remaining.filter(
    (entry) => normalizeWorkspaceRelativePath(entry.path).toLowerCase() !== newLower
  );
  const mergedOpenedAt = existingTarget
    ? Math.max(existingTarget.openedAt, matched.openedAt)
    : matched.openedAt;

  return normalizeRecentFilesPayload({
    version: 1,
    items: [{ path: newNorm, openedAt: mergedOpenedAt }, ...withoutTarget],
  });
}

export function renameRecentFolderPath(
  state: WorkspaceRecentFilesState,
  oldFolderPath: string,
  newFolderPath: string
): WorkspaceRecentFilesState {
  const oldNorm = normalizeWorkspaceRelativePath(oldFolderPath);
  if (!oldNorm) return state;

  const oldPrefixLower = `${oldNorm.toLowerCase()}/`;
  const newNorm = normalizeWorkspaceRelativePath(newFolderPath);

  let changed = false;
  const nextItems: WorkspaceRecentFileEntry[] = [];

  for (const entry of state.items) {
    const entryNorm = normalizeWorkspaceRelativePath(entry.path);
    const entryLower = entryNorm.toLowerCase();
    if (entryLower.startsWith(oldPrefixLower)) {
      changed = true;
      const suffix = entryNorm.slice(oldNorm.length + 1);
      const relocated = newNorm ? `${newNorm}/${suffix}` : suffix;
      if (isValidRecentFilePath(relocated)) {
        nextItems.push({ path: relocated, openedAt: entry.openedAt });
      }
    } else {
      nextItems.push(entry);
    }
  }

  if (!changed) return state;
  return normalizeRecentFilesPayload({ version: 1, items: nextItems });
}

export function removeRecentFilePath(
  state: WorkspaceRecentFilesState,
  relativePath: string
): WorkspaceRecentFilesState {
  const norm = normalizeWorkspaceRelativePath(relativePath);
  if (!norm) return state;
  const targetLower = norm.toLowerCase();
  const nextItems = state.items.filter(
    (entry) => normalizeWorkspaceRelativePath(entry.path).toLowerCase() !== targetLower
  );
  if (nextItems.length === state.items.length) return state;
  return {
    version: 1,
    items: nextItems,
  };
}

export function removeRecentFolderPath(
  state: WorkspaceRecentFilesState,
  folderPath: string
): WorkspaceRecentFilesState {
  const norm = normalizeWorkspaceRelativePath(folderPath);
  if (!norm) return state;
  const prefixLower = `${norm.toLowerCase()}/`;
  const nextItems = state.items.filter((entry) => {
    const entryLower = normalizeWorkspaceRelativePath(entry.path).toLowerCase();
    return !entryLower.startsWith(prefixLower);
  });
  if (nextItems.length === state.items.length) return state;
  return {
    version: 1,
    items: nextItems,
  };
}

export function mergeRecentFilesStates(
  a?: WorkspaceRecentFilesState | null,
  b?: WorkspaceRecentFilesState | null
): WorkspaceRecentFilesState {
  return normalizeRecentFilesPayload({
    version: 1,
    items: [...(a?.items || []), ...(b?.items || [])],
  });
}

export function areRecentFilesStatesEqual(
  a?: WorkspaceRecentFilesState | null,
  b?: WorkspaceRecentFilesState | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.items.length !== b.items.length) return false;
  for (let i = 0; i < a.items.length; i++) {
    if (a.items[i].path !== b.items[i].path || a.items[i].openedAt !== b.items[i].openedAt) {
      return false;
    }
  }
  return true;
}

/**
 * One-time bootstrap helper for existing workspaces upgrading from a previous version
 * that only had `.luno/session.json` (open tabs explicitly opened inside Luno).
 * Never inspects disk modification times or external files.
 */
export function buildRecentFilesFromSession(
  session: WorkspaceSessionData | null | undefined
): WorkspaceRecentFilesState {
  if (!session || !Array.isArray(session.openTabs)) {
    return createEmptyRecentFilesState();
  }

  const orderedPaths: string[] = [];
  if (typeof session.activeTab === "string" && session.activeTab.trim()) {
    orderedPaths.push(session.activeTab);
  }
  // Iterate openTabs in reverse so the most recently added tabs appear earlier
  for (let i = session.openTabs.length - 1; i >= 0; i--) {
    const tabPath = session.openTabs[i];
    if (typeof tabPath === "string" && tabPath.trim()) {
      orderedPaths.push(tabPath);
    }
  }

  const baseTs =
    typeof session.updatedAt === "number" && Number.isFinite(session.updatedAt) && session.updatedAt > 0
      ? session.updatedAt
      : Date.now();

  const seenLower = new Set<string>();
  const items: WorkspaceRecentFileEntry[] = [];

  for (const rawPath of orderedPaths) {
    const norm = normalizeWorkspaceRelativePath(rawPath);
    if (!isValidRecentFilePath(norm)) continue;
    const lower = norm.toLowerCase();
    if (seenLower.has(lower)) continue;
    seenLower.add(lower);
    items.push({
      path: norm,
      openedAt: Math.max(1, baseTs - items.length),
    });
  }

  return normalizeRecentFilesPayload({ version: 1, items });
}

/**
 * Resolves persisted Luno-opened recent file entries against the currently visible
 * workspace notes. Any file that is hidden, virtual, deleted, trashed, or absent from
 * the open workspace is strictly excluded.
 */
export function resolveVisibleRecentNotes(
  notes: Note[],
  recentFiles: readonly WorkspaceRecentFileEntry[],
  options?: { rootFolderName?: string | null }
): ResolvedRecentNoteItem[] {
  if (options && "rootFolderName" in options && options.rootFolderName === null) {
    return [];
  }
  if (!Array.isArray(notes) || notes.length === 0 || !Array.isArray(recentFiles) || recentFiles.length === 0) {
    return [];
  }

  const visibleByRelPathLower = new Map<string, Note>();
  const visibleFallbackById = new Map<string, Note>();

  for (const note of notes) {
    if (!isWorkspaceVisibleNote(note)) continue;
    const relPath = getNoteWorkspaceRelativePath(note);
    if (relPath) {
      const lower = relPath.toLowerCase();
      if (!visibleByRelPathLower.has(lower)) {
        visibleByRelPathLower.set(lower, note);
      }
    } else if (note.id) {
      visibleFallbackById.set(note.id, note);
    }
  }

  const sortedEntries = [...recentFiles].sort(
    (a, b) => (b.openedAt || 0) - (a.openedAt || 0) || (a.path || "").localeCompare(b.path || "")
  );

  const seenNoteIds = new Set<string>();
  const resolved: ResolvedRecentNoteItem[] = [];

  for (const entry of sortedEntries) {
    if (!entry || typeof entry.path !== "string") continue;
    if (typeof entry.openedAt !== "number" || !Number.isFinite(entry.openedAt) || entry.openedAt <= 0) {
      continue;
    }

    let matched: Note | undefined;
    const normPath = normalizeWorkspaceRelativePath(entry.path);
    if (normPath && isValidRecentFilePath(normPath)) {
      matched = visibleByRelPathLower.get(normPath.toLowerCase());
    }
    if (!matched && !isVirtualTabId(entry.path) && !entry.path.startsWith("img:")) {
      matched = visibleFallbackById.get(entry.path);
    }

    if (!matched || seenNoteIds.has(matched.id)) continue;
    seenNoteIds.add(matched.id);
    resolved.push({
      note: matched,
      openedAt: entry.openedAt,
    });
  }

  return resolved;
}

function saveToLocalStorage(workspaceKey: string | null | undefined, state: WorkspaceRecentFilesState): void {
  const key = getStorageKey(workspaceKey);
  if (!key || typeof window === "undefined") return;
  try {
    safeSetLocalStorageItem(key, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function loadFromLocalStorage(workspaceKey: string | null | undefined): WorkspaceRecentFilesState | null {
  const key = getStorageKey(workspaceKey);
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return normalizeRecentFilesPayload(JSON.parse(raw));
  } catch {
    return null;
  }
}

function matchesElectronWorkspace(
  saved: { folderPath?: string | null; folderName?: string | null } | null | undefined,
  workspaceKey?: string | null
): saved is { folderPath: string; folderName?: string | null } {
  if (!saved?.folderPath) return false;
  if (!workspaceKey) return true;
  return saved.folderPath === workspaceKey || saved.folderName === workspaceKey;
}

export async function saveWorkspaceRecentFiles(
  rootDirHandle: FileSystemDirectoryHandle | null,
  state: WorkspaceRecentFilesState,
  workspaceKey?: string | null
): Promise<void> {
  const normalized = normalizeRecentFilesPayload(state);
  saveToLocalStorage(workspaceKey, normalized);
  const jsonStr = JSON.stringify(normalized, null, 2);

  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (matchesElectronWorkspace(saved, workspaceKey)) {
        const fullPath = `${saved.folderPath}/.luno/recent-files.json`;
        await electronAPI.writeFileContent({ fullPath, content: jsonStr });
        return;
      }
    } catch (err) {
      console.warn("Failed to write .luno/recent-files.json in Electron", err);
    }
  }

  if (!rootDirHandle) return;

  try {
    const metaDir = await rootDirHandle.getDirectoryHandle(".luno", { create: true });
    const fileHandle = await metaDir.getFileHandle("recent-files.json", { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(jsonStr);
    await writable.close();
  } catch (err) {
    console.warn("Failed to write .luno/recent-files.json", err);
  }
}

export async function loadWorkspaceRecentFiles(
  rootDirHandle: FileSystemDirectoryHandle | null,
  workspaceKey?: string | null
): Promise<WorkspaceRecentFilesState> {
  let electronMatchesWorkspace = false;
  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI?.getSavedWorkspace && electronAPI?.readFileContent) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (matchesElectronWorkspace(saved, workspaceKey)) {
        electronMatchesWorkspace = true;
        const fullPath = `${saved.folderPath}/.luno/recent-files.json`;
        const content = await electronAPI.readFileContent(fullPath);
        if (content) {
          const parsed = normalizeRecentFilesPayload(JSON.parse(content));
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
      const fileHandle = await metaDir.getFileHandle("recent-files.json", { create: false });
      const file = await fileHandle.getFile();
      const text = await file.text();
      if (text) {
        const parsed = normalizeRecentFilesPayload(JSON.parse(text));
        saveToLocalStorage(workspaceKey, parsed);
        return parsed;
      }
    } catch {
      // not present yet
    }
  }

  const cached = loadFromLocalStorage(workspaceKey);
  if (cached) {
    return cached;
  }

  // One-time bootstrap from existing .luno/session.json open tabs (only files opened in Luno)
  if (electronMatchesWorkspace || rootDirHandle) {
    try {
      const session = await loadWorkspaceSession(rootDirHandle);
      const bootstrapped = buildRecentFilesFromSession(session);
      if (bootstrapped.items.length > 0) {
        saveToLocalStorage(workspaceKey, bootstrapped);
        return bootstrapped;
      }
    } catch {
      // ignore bootstrap errors
    }
  }

  return createEmptyRecentFilesState();
}
