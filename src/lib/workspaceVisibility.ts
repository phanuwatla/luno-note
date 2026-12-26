import type { Note } from "@/hooks/useNotes";
import { isVirtualTab } from "@/lib/systemTabs";

/**
 * Canonical set of workspace folders hidden from the Luno Note workspace tree.
 * Shared across Sidebar, HomeView, and recent-files tracking so visibility rules never drift.
 */
export const WORKSPACE_HIDDEN_FOLDERS = new Set([
  "attachments",
  ".attachments",
  "attachment",
  ".attachment",
  "assets",
  ".luno",
  "node_modules",
  "dist",
  "dist-desktop",
]);

/**
 * Additional cache, temporary, build, and tool-generated folders excluded from
 * Luno AI workspace counts, search, reading, citations, and action targeting.
 */
export const WORKSPACE_CACHE_AND_GENERATED_FOLDERS = new Set([
  "cache",
  "caches",
  ".cache",
  ".caches",
  "__pycache__",
  "tmp",
  "temp",
  "_tmp",
  "_temp",
  "build",
  "build-installer",
  "release",
  "src-tauri",
  "target",
  "coverage",
  "bin",
  "obj",
  "venv",
  ".venv",
  "vendor",
  "shadercache",
  "gpucache",
  "dawncache",
  "code cache",
  "thumbcache",
  "blob_storage",
  "indexeddb",
  "local storage",
  "session storage",
]);

const CACHE_FOLDER_SEGMENT_RE = /^(?:.+[-_])caches?$|^caches?[-_](?:data|files|tmp|temp|v\d+|\d+)$/i;

const CACHE_AND_GENERATED_FILE_EXTS = [
  ".peaks",
  ".cache",
  ".temp",
  ".swo",
  ".swn",
  ".bak",
  ".part",
  ".partial",
  ".download",
  ".lck",
  ".pyc",
  ".pyo",
  ".pyd",
  ".tsbuildinfo",
  ".js.map",
  ".css.map",
];

const CACHE_AND_GENERATED_EXACT_FILES = new Set([
  "cachedir.tag",
  "ehthumbs.db",
  "ehthumbs_vista.db",
]);

/**
 * Normalizes a workspace-relative path (forward slashes, no leading/trailing slashes).
 * Strips harmless "." segments and returns "" for empty or ".." traversal paths.
 */
export function normalizeWorkspaceRelativePath(rawPath?: string | null): string {
  const trimmed = (rawPath || "").trim();
  if (!trimmed) return "";

  const rawSegments = trimmed.replace(/\\/g, "/").split("/");
  const cleanSegments: string[] = [];

  for (const rawSeg of rawSegments) {
    const seg = rawSeg.trim();
    if (!seg || seg === ".") continue;
    if (seg === "..") return "";
    cleanSegments.push(seg);
  }

  return cleanSegments.join("/");
}

/**
 * Returns true if any segment of a folder path is hidden from the workspace tree
 * (matches Sidebar's buildFolderTree visibility rules).
 */
export function isHiddenWorkspaceFolderPath(folderPath?: string | null): boolean {
  if (!folderPath) return false;
  const parts = folderPath
    .replace(/\\/g, "/")
    .toLowerCase()
    .split("/")
    .filter(Boolean);
  return parts.some(
    (p) => WORKSPACE_HIDDEN_FOLDERS.has(p) || (p.startsWith(".") && p !== ".")
  );
}

/**
 * Returns true if a file name represents a hidden, OS metadata, or temporary file
 * excluded from workspace display.
 */
export function isHiddenWorkspaceFileName(fileName?: string | null): boolean {
  if (!fileName) return false;
  const trimmed = fileName.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return (
    trimmed.startsWith(".") ||
    trimmed.startsWith("~$") ||
    lower.endsWith(".tmp") ||
    lower.endsWith(".swp") ||
    lower.endsWith(".crdownload") ||
    lower.endsWith(".crswap") ||
    lower === "thumbs.db" ||
    lower === "desktop.ini"
  );
}

/**
 * Returns true if a workspace-relative file path points inside a hidden folder
 * or to a hidden/temporary file name.
 */
export function isHiddenWorkspaceRelativePath(relativePath?: string | null): boolean {
  const normalized = normalizeWorkspaceRelativePath(relativePath);
  if (!normalized) return true;
  const lastSlash = normalized.lastIndexOf("/");
  const folderPath = lastSlash === -1 ? "" : normalized.slice(0, lastSlash);
  const fileName = lastSlash === -1 ? normalized : normalized.slice(lastSlash + 1);
  return isHiddenWorkspaceFolderPath(folderPath) || isHiddenWorkspaceFileName(fileName);
}

/**
 * Returns the normalized workspace-relative path for a note ("folder/file.md" or "file.md"),
 * or "" if the note has no fileName.
 */
export function getNoteWorkspaceRelativePath(
  note: Partial<Pick<Note, "folderPath" | "fileName">> | null | undefined
): string {
  if (!note) return "";
  const fileName = (note.fileName || "").trim();
  if (!fileName) return "";
  const folder = normalizeWorkspaceRelativePath(note.folderPath);
  return folder
    ? normalizeWorkspaceRelativePath(`${folder}/${fileName}`)
    : normalizeWorkspaceRelativePath(fileName);
}

/**
 * Single source of truth for whether a note is displayed in the workspace tree (Sidebar).
 * Excludes virtual/system/web tabs, in-memory attachment image tabs (`img:*`),
 * files inside hidden folders (`attachments`, `attachment`, `assets`, `.luno`, dotfiles, etc.),
 * and hidden/OS/temp file names.
 */
export function isWorkspaceVisibleNote(
  note: Partial<Pick<Note, "id" | "fileName" | "folderPath" | "fileType">> | null | undefined
): boolean {
  if (!note) return false;
  if (isVirtualTab({ id: note.id ?? "", fileType: note.fileType })) return false;
  if (typeof note.id === "string" && note.id.startsWith("img:")) return false;
  if (isHiddenWorkspaceFolderPath(note.folderPath)) return false;
  if (isHiddenWorkspaceFileName(note.fileName)) return false;
  return true;
}

/**
 * Returns true if any segment of a folder path belongs to a hidden, cache,
 * temporary, build, or tool-generated directory that Luno AI must ignore.
 */
export function isCacheOrGeneratedWorkspaceFolderPath(folderPath?: string | null): boolean {
  if (!folderPath) return false;
  if (isHiddenWorkspaceFolderPath(folderPath)) return true;
  const parts = folderPath
    .replace(/\\/g, "/")
    .toLowerCase()
    .split("/")
    .filter(Boolean);
  return parts.some(
    (p) => WORKSPACE_CACHE_AND_GENERATED_FOLDERS.has(p) || CACHE_FOLDER_SEGMENT_RE.test(p)
  );
}

/**
 * Returns true if a file name represents a hidden, OS metadata, temporary,
 * waveform/index cache, or build artifact that Luno AI must ignore.
 */
export function isCacheOrGeneratedWorkspaceFileName(fileName?: string | null): boolean {
  if (!fileName) return false;
  if (isHiddenWorkspaceFileName(fileName)) return true;
  const lower = fileName.trim().toLowerCase();
  if (!lower) return false;
  if (CACHE_AND_GENERATED_EXACT_FILES.has(lower)) return true;
  return CACHE_AND_GENERATED_FILE_EXTS.some((ext) => lower.endsWith(ext));
}

/**
 * Canonical single source of truth for whether a note/file may be counted,
 * searched, read, cited, or targeted by Luno AI.
 * Excludes virtual/system/web tabs, inline attachment tabs (`img:*`),
 * hidden/attachment/build/cache/temp folders, and hidden/cache/temp files.
 */
export function isAiEligibleWorkspaceNote(
  note: Partial<Pick<Note, "id" | "fileName" | "folderPath" | "fileType">> | null | undefined
): boolean {
  if (!isWorkspaceVisibleNote(note)) return false;
  if (isCacheOrGeneratedWorkspaceFolderPath(note?.folderPath)) return false;
  if (isCacheOrGeneratedWorkspaceFileName(note?.fileName)) return false;
  return true;
}
