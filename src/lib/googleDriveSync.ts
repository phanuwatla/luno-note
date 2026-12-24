import { Note } from "@/hooks/useNotes";
import { isEncryptedNote } from "./noteCrypto";
import { parseFrontmatterAndTags } from "./frontmatter";
import { safeSetLocalStorageItem } from "./storageUtils";
import {
  getStoredTokenInfo,
  getValidAccessToken,
  GoogleUserProfile,
  getStoredUserProfile,
  isGoogleDriveConnected,
} from "./googleDriveAuth";
import {
  ensureLunoFolderStructure,
  listDriveWorkspaceTree,
  fetchDriveFileContent,
  exportDriveGoogleFileText,
  exportDriveGoogleFileBytes,
  fetchWithRetry,
  uploadDriveNoteFile,
  renameDriveItemExact,
  moveDriveItem,
  trashDriveFile,
  untrashDriveFile,
  cleanDriveDuplicates,
  syncLocalAttachmentsToDrive,
  syncWorkspaceMediaAndFoldersToDrive,
  syncDriveAttachmentsToLocal,
  syncLocalLunoMetaToDrive,
  reconcileDriveWorkspace,
  findDriveFolderByPath,
  findDriveFilesByPath,
  findDriveFilesByNameInFolder,
  mergeAndTrashDuplicateFolder,
  clearFolderPathCache,
  normalizeDriveRelativePath,
  normalizeDrivePathKey,
  IGNORED_DRIVE_SYNC_FOLDERS,
  isIgnoredDriveSyncPath,
  isIgnoredDriveSyncFileName,
  BINARY_IMAGE_EXT_SET,
  LunoFolderStructure,
  DriveFileItem,
  ensureDriveFolderPath,
  uploadDriveAttachmentFile,
  getDriveItemPublicShareInfo,
  fetchWorkspaceDriveShareStatus,
  DriveWorkspaceShareSnapshot,
} from "./googleDriveApi";

export type CloudSyncStatus =
  | "idle"
  | "saving"
  | "syncing"
  | "synced"
  | "offline"
  | "error"
  | "conflict";

export function getFullDriveFolderPath(note: Note): string {
  return normalizeDriveRelativePath(note.folderPath);
}

const VIRTUAL_SYSTEM_NOTE_IDS = new Set([
  "settings",
  "luno-ai",
  "home",
  "trash",
  "templates",
  "relations",
  "favorites",
  "tags",
  "help",
  "whats-new",
]);

const VIRTUAL_SYSTEM_FILE_TYPES = new Set([
  "settings",
  "luno-ai",
  "web-viewer",
  "whats-new",
  "help",
  "home",
  "trash",
  "templates",
  "relations",
  "favorites",
  "tags",
]);

function isVirtualOrSystemNote(note: Note): boolean {
  if (!note) return true;
  if (VIRTUAL_SYSTEM_NOTE_IDS.has(note.id)) return true;
  if (note.id.startsWith("web:") || note.id.startsWith("settings:") || note.id.startsWith("help:")) return true;
  if (note.fileType && VIRTUAL_SYSTEM_FILE_TYPES.has(note.fileType)) return true;
  return false;
}

function isBinaryOrMediaNote(note: Note): boolean {
  if (
    note.fileType === "image" ||
    note.fileType === "binary" ||
    note.fileType === "video" ||
    note.fileType === "audio" ||
    note.fileType === "other"
  ) {
    return true;
  }
  const fname = (note.fileName || "").trim();
  const dotIdx = fname.lastIndexOf(".");
  if (dotIdx > 0) {
    const ext = fname.slice(dotIdx).toLowerCase();
    if (BINARY_IMAGE_EXT_SET.has(ext)) return true;
  }
  return false;
}

function getEffectiveNoteRelativePath(folderPath: string | undefined, fileName: string): string {
  const cleanFolder = normalizeDriveRelativePath(folderPath);
  const cleanFile = fileName.trim().normalize("NFC");
  return cleanFolder ? `${cleanFolder}/${cleanFile}` : cleanFile;
}

function hashTextContent(content: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < content.length; i++) {
    const ch = content.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}:${content.length}`;
}

function ensureFileExtension(name: string, acceptedExts: string[], defaultExt: string): string {
  const trimmed = name.trim().normalize("NFC");
  const lower = trimmed.toLowerCase();
  if (acceptedExts.some((ext) => lower.endsWith(ext))) {
    return trimmed;
  }
  return `${trimmed}${defaultExt}`;
}

interface ResolvedRemoteFileSpec {
  kind: "direct-text" | "direct-image" | "direct-binary" | "google-export-text" | "google-export-binary" | "unsupported";
  downloadFileId: string;
  localFileName: string;
  contentFormat: "markdown" | "plain" | "html" | "css" | "javascript" | "canvas";
  fileType?: "image" | "binary";
  isGoogleNative: boolean;
  exportMimeTypes?: string[];
}

function resolveRemoteDriveFileSpec(
  file: DriveFileItem & { folderPath?: string },
  existingMdRelKeys?: Set<string>
): ResolvedRemoteFileSpec {
  const cleanFolder = normalizeDriveRelativePath(file.folderPath);
  const cleanName = file.name.trim().normalize("NFC");
  let downloadFileId = file.id;
  let effectiveMimeType = file.mimeType || "";

  // Resolve Google Drive Shortcuts to their target file
  if (effectiveMimeType === "application/vnd.google-apps.shortcut") {
    const targetId = file.shortcutDetails?.targetId;
    const targetMime = file.shortcutDetails?.targetMimeType || "";
    if (!targetId || targetMime === "application/vnd.google-apps.folder") {
      return {
        kind: "unsupported",
        downloadFileId: file.id,
        localFileName: cleanName,
        contentFormat: "plain",
        isGoogleNative: true,
      };
    }
    downloadFileId = targetId;
    effectiveMimeType = targetMime;
  }

  // Exportable Google Workspace native files (Docs, Sheets, Slides, Drawings)
  if (effectiveMimeType === "application/vnd.google-apps.document") {
    return {
      kind: "google-export-text",
      downloadFileId,
      localFileName: ensureFileExtension(cleanName, [".md", ".markdown"], ".md"),
      contentFormat: "markdown",
      isGoogleNative: true,
      exportMimeTypes: ["text/markdown", "text/plain"],
    };
  }
  if (effectiveMimeType === "application/vnd.google-apps.spreadsheet") {
    return {
      kind: "google-export-binary",
      downloadFileId,
      localFileName: ensureFileExtension(cleanName, [".xlsx"], ".xlsx"),
      contentFormat: "plain",
      fileType: "binary",
      isGoogleNative: true,
      exportMimeTypes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    };
  }
  if (effectiveMimeType === "application/vnd.google-apps.presentation") {
    return {
      kind: "google-export-binary",
      downloadFileId,
      localFileName: ensureFileExtension(cleanName, [".pptx"], ".pptx"),
      contentFormat: "plain",
      fileType: "binary",
      isGoogleNative: true,
      exportMimeTypes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    };
  }
  if (effectiveMimeType === "application/vnd.google-apps.drawing") {
    return {
      kind: "google-export-binary",
      downloadFileId,
      localFileName: ensureFileExtension(cleanName, [".png"], ".png"),
      contentFormat: "plain",
      fileType: "image",
      isGoogleNative: true,
      exportMimeTypes: ["image/png"],
    };
  }
  if (isGoogleNativeMimeType(effectiveMimeType)) {
    return {
      kind: "unsupported",
      downloadFileId,
      localFileName: cleanName,
      contentFormat: "plain",
      isGoogleNative: true,
    };
  }

  // Merge extensionless text/markdown Drive copies into an existing matching `.md` file in the same folder
  let resolvedLocalName = cleanName;
  const dotIdx = cleanName.lastIndexOf(".");
  const hasExt = dotIdx > 0;
  if (
    !hasExt &&
    existingMdRelKeys &&
    (!effectiveMimeType ||
      effectiveMimeType.startsWith("text/") ||
      effectiveMimeType === "application/octet-stream")
  ) {
    const candidateMdKey = normalizeDrivePathKey(getEffectiveNoteRelativePath(cleanFolder, `${cleanName}.md`));
    if (existingMdRelKeys.has(candidateMdKey)) {
      resolvedLocalName = `${cleanName}.md`;
    }
  }

  const classified = classifyRemoteDriveFile(resolvedLocalName, effectiveMimeType);
  if (classified.kind === "image") {
    return {
      kind: "direct-image",
      downloadFileId,
      localFileName: resolvedLocalName,
      contentFormat: "plain",
      fileType: "image",
      isGoogleNative: false,
    };
  }
  if (classified.kind === "binary") {
    return {
      kind: "direct-binary",
      downloadFileId,
      localFileName: resolvedLocalName,
      contentFormat: "plain",
      fileType: "binary",
      isGoogleNative: false,
    };
  }
  return {
    kind: "direct-text",
    downloadFileId,
    localFileName: resolvedLocalName,
    contentFormat: classified.contentFormat,
    isGoogleNative: false,
  };
}

const REMOTE_IMAGE_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico", ".tiff", ".tif", ".avif",
]);

const REMOTE_TEXT_EXTS = new Set([
  ".md", ".markdown", ".txt", ".text", ".rtf", ".log",
  ".html", ".htm", ".css", ".scss", ".sass", ".less",
  ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx",
  ".json", ".json5", ".canvas", ".yaml", ".yml", ".toml", ".xml", ".csv", ".tsv",
  ".ini", ".cfg", ".conf", ".config", ".env",
  ".py", ".rb", ".go", ".rs", ".java", ".c", ".cpp", ".cc", ".cxx", ".h", ".hpp", ".cs", ".php", ".swift", ".kt", ".kts",
  ".sh", ".bash", ".zsh", ".fish", ".sql", ".r", ".scala", ".lua", ".vim", ".dart", ".graphql", ".gql", ".vue", ".svelte",
]);

const IGNORED_REMOTE_FILE_NAMES = new Set(["thumbs.db", "desktop.ini", ".ds_store"]);

function isGoogleNativeMimeType(mimeType?: string): boolean {
  return typeof mimeType === "string" && mimeType.startsWith("application/vnd.google-apps.");
}

function isSafeRemoteSegment(segment: string): boolean {
  const trimmed = segment.trim();
  if (!trimmed || trimmed === "." || trimmed === "..") return false;
  if (trimmed.includes("/") || trimmed.includes("\\") || trimmed.includes("\0")) return false;
  const lower = trimmed.toLowerCase();
  if (trimmed.startsWith(".") || trimmed.startsWith("~$")) return false;
  if (IGNORED_REMOTE_FILE_NAMES.has(lower) || isIgnoredDriveSyncFileName(trimmed)) return false;
  return true;
}

function isSafeRemoteFolderPath(folderPath?: string): boolean {
  const norm = normalizeDriveRelativePath(folderPath);
  if (!norm) return true;
  const segments = norm.split("/").filter(Boolean);
  if (segments.length === 0) return true;
  const firstLower = segments[0].toLowerCase();
  if (firstLower === "attachments" || firstLower === ".luno") return false;
  return segments.every((seg) => isSafeRemoteSegment(seg) && !IGNORED_DRIVE_SYNC_FOLDERS.has(seg.toLowerCase()));
}

function classifyRemoteDriveFile(
  fileName: string,
  mimeType?: string
): {
  kind: "image" | "text" | "binary";
  contentFormat: "markdown" | "plain" | "html" | "css" | "javascript" | "canvas";
} {
  const dotIdx = fileName.lastIndexOf(".");
  const ext = dotIdx > 0 ? fileName.slice(dotIdx).toLowerCase() : "";

  if (REMOTE_IMAGE_EXTS.has(ext)) {
    return { kind: "image", contentFormat: "plain" };
  }

  if (REMOTE_TEXT_EXTS.has(ext)) {
    const contentFormat =
      ext === ".md" || ext === ".markdown"
        ? "markdown"
        : ext === ".canvas"
          ? "canvas"
          : ext === ".html" || ext === ".htm"
            ? "html"
            : ext === ".css"
              ? "css"
              : ext === ".js" || ext === ".mjs" || ext === ".cjs"
                ? "javascript"
                : "plain";
    return { kind: "text", contentFormat };
  }

  if (
    ext === "" &&
    (!mimeType || mimeType.startsWith("text/") || mimeType === "application/json")
  ) {
    return { kind: "text", contentFormat: "markdown" };
  }

  if (mimeType && mimeType.startsWith("text/") && !BINARY_IMAGE_EXT_SET.has(ext)) {
    return { kind: "text", contentFormat: "plain" };
  }

  return { kind: "binary", contentFormat: "plain" };
}

interface SyncedFileBaselineEntry {
  driveFileId: string;
  remoteModifiedTime?: number;
  localUpdatedAt?: number;
  contentHash?: string;
  isGoogleNative?: boolean;
  originalDriveRelPath?: string;
}

interface SyncedWorkspaceBaseline {
  files: Record<string, SyncedFileBaselineEntry | string>;
  folders: Record<string, string>;
  attachments: Record<string, string>;
  updatedAt: number;
}

function normalizeBaselineFileEntry(
  raw: SyncedFileBaselineEntry | string | undefined
): SyncedFileBaselineEntry | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    return { driveFileId: raw };
  }
  if (typeof raw === "object" && typeof raw.driveFileId === "string" && raw.driveFileId) {
    return raw;
  }
  return null;
}

export interface NotesSyncUpdateMeta {
  remoteUpdatedNoteIds?: Set<string>;
}

export type OnNotesUpdatedCallback = (updatedNotes: Note[], meta?: NotesSyncUpdateMeta) => void;

export interface DriveTrashTarget {
  driveFileId?: string;
  noteId?: string;
  folderPath?: string;
  fileName?: string;
}

export interface DriveMoveNoteParams {
  note: Note;
  oldFolderPath?: string;
  oldFileName?: string;
  newFolderPath?: string;
  newFileName?: string;
}

export interface WorkspaceSyncSnapshot {
  notes: Note[];
  folderPaths: string[];
  onNotesUpdated?: OnNotesUpdatedCallback;
  onFoldersUpdated?: (folderPaths: string[]) => void;
  isAutoSyncEnabled?: boolean;
  isWorkspaceReady?: boolean;
}

export interface SyncAllNotesOptions {
  pruneRemote?: boolean;
  pullRemote?: boolean;
  onFoldersUpdated?: (folderPaths: string[]) => void;
}

export interface SyncConflictInfo {
  noteId: string;
  localNote: Note;
  remoteContent: string;
  remoteModifiedTime: string;
}

export interface SyncExecutionResult {
  status: "synced" | "offline" | "error" | "idle" | "syncing";
  errorMessage?: string;
}

export interface GoogleDriveSyncState {
  status: CloudSyncStatus;
  lastSyncedAt: number | null;
  conflict: SyncConflictInfo | null;
  folderStructure: LunoFolderStructure | null;
  userProfile: GoogleUserProfile | null;
  errorMessage?: string;
}

type SyncListener = (state: GoogleDriveSyncState) => void;

class GoogleDriveSyncEngine {
  private state: GoogleDriveSyncState = {
    status: typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "idle",
    lastSyncedAt: null,
    conflict: null,
    folderStructure: null,
    userProfile: getStoredUserProfile(),
  };

  private listeners: Set<SyncListener> = new Set();
  private pollInterval: NodeJS.Timeout | null = null;
  private isFullSyncing = false;
  private get isSyncing(): boolean {
    return this.isFullSyncing || this.inFlightNoteSyncs.size > 0;
  }
  private rootDirHandle: FileSystemDirectoryHandle | null = null;
  private electronWorkspacePath: string | null = null;
  private rootFolderName: string | null = null;
  private noteIdToDriveFileId = new Map<string, string>();
  private inFlightNoteSyncs = new Map<string, Promise<void>>();
  private deletedNoteIds = new Set<string>();
  private structuralOpChain: Promise<void> = Promise.resolve();
  private workspaceSyncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingFollowUpWorkspaceSync = false;
  private workspaceSnapshotProvider: (() => WorkspaceSyncSnapshot | null) | null = null;
  private lastSyncedNotes: Note[] = [];
  private inMemoryBaselines = new Map<string, SyncedWorkspaceBaseline>();
  private isPullingRemote = false;
  private lastRemoteWriteAt = 0;

  public isApplyingRemoteChanges(): boolean {
    return this.isPullingRemote || (this.lastRemoteWriteAt > 0 && Date.now() - this.lastRemoteWriteAt < 4000);
  }

  private getBaselineStorageKey(): string {
    const cleanName = (this.rootFolderName || "Luno Notes").trim().toLowerCase();
    const cleanPath = (this.electronWorkspacePath || "").replace(/\\/g, "/").trim().toLowerCase();
    return cleanPath
      ? `luno_gdrive_sync_baseline_${cleanName}::${cleanPath}`
      : `luno_gdrive_sync_baseline_${cleanName}`;
  }

  private loadSyncedBaseline(): SyncedWorkspaceBaseline | null {
    const key = this.getBaselineStorageKey();
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<SyncedWorkspaceBaseline>;
          const baseline: SyncedWorkspaceBaseline = {
            files: parsed && typeof parsed.files === "object" && parsed.files ? parsed.files : {},
            folders: parsed && typeof parsed.folders === "object" && parsed.folders ? parsed.folders : {},
            attachments: parsed && typeof parsed.attachments === "object" && parsed.attachments ? parsed.attachments : {},
            updatedAt: typeof parsed?.updatedAt === "number" ? parsed.updatedAt : Date.now(),
          };
          this.inMemoryBaselines.set(key, baseline);
          return baseline;
        }
      }
    } catch {
      // ignore storage errors
    }
    return this.inMemoryBaselines.get(key) || null;
  }

  private saveSyncedBaseline(baseline: SyncedWorkspaceBaseline): void {
    const key = this.getBaselineStorageKey();
    this.inMemoryBaselines.set(key, baseline);
    try {
      if (typeof localStorage !== "undefined") {
        safeSetLocalStorageItem(key, JSON.stringify(baseline));
      }
    } catch {
      // ignore storage errors
    }
  }

  private recordSyncedFileInBaseline(
    relPath: string,
    driveFileId: string,
    meta?: { remoteModifiedTime?: number; localUpdatedAt?: number; contentHash?: string; isGoogleNative?: boolean; originalDriveRelPath?: string }
  ): void {
    const norm = normalizeDrivePathKey(relPath);
    if (!norm || !driveFileId) return;
    const baseline = this.loadSyncedBaseline();
    if (!baseline) return;
    const prev = normalizeBaselineFileEntry(baseline.files[norm]);
    baseline.files[norm] = {
      driveFileId,
      remoteModifiedTime: meta?.remoteModifiedTime ?? prev?.remoteModifiedTime,
      localUpdatedAt: meta?.localUpdatedAt ?? prev?.localUpdatedAt,
      contentHash: meta?.contentHash ?? prev?.contentHash,
      isGoogleNative: meta?.isGoogleNative ?? prev?.isGoogleNative,
      originalDriveRelPath: meta?.originalDriveRelPath ?? prev?.originalDriveRelPath,
    };
    baseline.updatedAt = Date.now();
    this.saveSyncedBaseline(baseline);
  }

  private recordSyncedFolderInBaseline(folderPath: string, driveFolderId: string): void {
    const norm = normalizeDrivePathKey(folderPath);
    if (!norm || !driveFolderId) return;
    const baseline = this.loadSyncedBaseline();
    if (!baseline) return;
    baseline.folders[norm] = driveFolderId;
    baseline.updatedAt = Date.now();
    this.saveSyncedBaseline(baseline);
  }

  private removeFileFromBaseline(relPath: string): void {
    const norm = normalizeDrivePathKey(relPath);
    if (!norm) return;
    const baseline = this.loadSyncedBaseline();
    if (!baseline || !(norm in baseline.files)) return;
    delete baseline.files[norm];
    baseline.updatedAt = Date.now();
    this.saveSyncedBaseline(baseline);
  }

  private removeFolderFromBaseline(folderPath: string): void {
    const norm = normalizeDrivePathKey(folderPath);
    if (!norm) return;
    const baseline = this.loadSyncedBaseline();
    if (!baseline) return;
    const prefix = `${norm}/`;
    let changed = false;
    for (const k of Object.keys(baseline.folders)) {
      if (k === norm || k.startsWith(prefix)) {
        delete baseline.folders[k];
        changed = true;
      }
    }
    for (const k of Object.keys(baseline.files)) {
      if (k.startsWith(prefix)) {
        delete baseline.files[k];
        changed = true;
      }
    }
    if (changed) {
      baseline.updatedAt = Date.now();
      this.saveSyncedBaseline(baseline);
    }
  }

  private moveFileInBaseline(oldRelPath: string, newRelPath: string, driveFileId?: string): void {
    const oldNorm = normalizeDrivePathKey(oldRelPath);
    const newNorm = normalizeDrivePathKey(newRelPath);
    if (!newNorm) return;
    const baseline = this.loadSyncedBaseline();
    if (!baseline) return;
    const prevEntry = oldNorm ? normalizeBaselineFileEntry(baseline.files[oldNorm]) : null;
    const preservedId = driveFileId || prevEntry?.driveFileId;
    if (oldNorm && oldNorm !== newNorm) {
      delete baseline.files[oldNorm];
    }
    if (preservedId) {
      baseline.files[newNorm] = {
        ...(prevEntry || {}),
        driveFileId: preservedId,
      };
    }
    baseline.updatedAt = Date.now();
    this.saveSyncedBaseline(baseline);
  }

  private moveFolderInBaseline(oldFolderPath: string, newFolderPath: string): void {
    const oldNorm = normalizeDrivePathKey(oldFolderPath);
    const newNorm = normalizeDrivePathKey(newFolderPath);
    if (!oldNorm || !newNorm || oldNorm === newNorm) return;
    const baseline = this.loadSyncedBaseline();
    if (!baseline) return;
    const oldPrefix = `${oldNorm}/`;
    const nextFolders: Record<string, string> = {};
    for (const [k, v] of Object.entries(baseline.folders)) {
      if (k === oldNorm) {
        nextFolders[newNorm] = v;
      } else if (k.startsWith(oldPrefix)) {
        nextFolders[`${newNorm}/${k.slice(oldPrefix.length)}`] = v;
      } else {
        nextFolders[k] = v;
      }
    }
    const nextFiles: Record<string, SyncedFileBaselineEntry | string> = {};
    for (const [k, v] of Object.entries(baseline.files)) {
      if (k.startsWith(oldPrefix)) {
        nextFiles[`${newNorm}/${k.slice(oldPrefix.length)}`] = v;
      } else {
        nextFiles[k] = v;
      }
    }
    baseline.folders = nextFolders;
    baseline.files = nextFiles;
    baseline.updatedAt = Date.now();
    this.saveSyncedBaseline(baseline);
  }

  private async ensureLocalFolder(folderPath: string): Promise<boolean> {
    const clean = normalizeDriveRelativePath(folderPath);
    if (!clean || !isSafeRemoteFolderPath(clean)) return false;
    const segments = clean.split("/").filter(Boolean);
    const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
    let ok = false;

    if (this.electronWorkspacePath && electronAPI?.createWorkspaceFolder) {
      this.lastRemoteWriteAt = Date.now();
      let parent = "";
      for (const seg of segments) {
        await electronAPI.createWorkspaceFolder({
          workspacePath: this.electronWorkspacePath,
          folderPath: parent || undefined,
          folderName: seg,
        });
        parent = parent ? `${parent}/${seg}` : seg;
      }
      this.lastRemoteWriteAt = Date.now();
      ok = true;
    }

    if (this.rootDirHandle) {
      let dirHandle = this.rootDirHandle;
      for (const seg of segments) {
        dirHandle = await dirHandle.getDirectoryHandle(seg, { create: true });
      }
      ok = true;
    }

    return ok;
  }

  private async writeLocalTextFile(
    folderPath: string | undefined,
    fileName: string,
    content: string
  ): Promise<boolean> {
    if (!isSafeRemoteSegment(fileName) || !isSafeRemoteFolderPath(folderPath)) return false;
    const cleanFolder = normalizeDriveRelativePath(folderPath);
    const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
    let ok = false;

    if (this.electronWorkspacePath && electronAPI?.writeFileContent) {
      this.lastRemoteWriteAt = Date.now();
      const fullPath = cleanFolder
        ? `${this.electronWorkspacePath}/${cleanFolder}/${fileName}`
        : `${this.electronWorkspacePath}/${fileName}`;
      ok = Boolean(await electronAPI.writeFileContent({ fullPath, content }));
      this.lastRemoteWriteAt = Date.now();
    }

    if (this.rootDirHandle) {
      let dirHandle = this.rootDirHandle;
      if (cleanFolder) {
        for (const seg of cleanFolder.split("/").filter(Boolean)) {
          dirHandle = await dirHandle.getDirectoryHandle(seg, { create: true });
        }
      }
      const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(content);
      await writable.close();
      ok = true;
    }

    return ok;
  }

  private async writeLocalBinaryFile(
    folderPath: string | undefined,
    fileName: string,
    bytes: Uint8Array<ArrayBuffer>
  ): Promise<boolean> {
    if (!isSafeRemoteSegment(fileName) || !isSafeRemoteFolderPath(folderPath)) return false;
    const cleanFolder = normalizeDriveRelativePath(folderPath);
    const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
    let ok = false;

    if (this.electronWorkspacePath) {
      this.lastRemoteWriteAt = Date.now();
      const fullPath = cleanFolder
        ? `${this.electronWorkspacePath}/${cleanFolder}/${fileName}`
        : `${this.electronWorkspacePath}/${fileName}`;
      if (electronAPI?.writeFileBuffer) {
        ok = Boolean(await electronAPI.writeFileBuffer({ fullPath, buffer: bytes }));
      } else if (bytes.length > 0 && electronAPI?.writeFileBase64) {
        let binaryStr = "";
        const CHUNK = 8192;
        for (let i = 0; i < bytes.length; i += CHUNK) {
          binaryStr += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
        }
        const b64 = btoa(binaryStr);
        ok = Boolean(await electronAPI.writeFileBase64({ fullPath, base64: b64 }));
      } else if (electronAPI?.writeFileContent) {
        ok = Boolean(await electronAPI.writeFileContent({ fullPath, content: "" }));
      }
      this.lastRemoteWriteAt = Date.now();
    }

    if (this.rootDirHandle) {
      let dirHandle = this.rootDirHandle;
      if (cleanFolder) {
        for (const seg of cleanFolder.split("/").filter(Boolean)) {
          dirHandle = await dirHandle.getDirectoryHandle(seg, { create: true });
        }
      }
      const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(new Blob([bytes]));
      await writable.close();
      ok = true;
    }

    return ok;
  }

  private async downloadRemoteDriveFileToNote(
    accessToken: string,
    file: DriveFileItem & { folderPath?: string },
    specOverride?: ResolvedRemoteFileSpec,
    existingLocalNote?: Note
  ): Promise<{ note: Note; contentChanged: boolean; spec: ResolvedRemoteFileSpec }> {
    const spec = specOverride || resolveRemoteDriveFileSpec(file);
    if (spec.kind === "unsupported") {
      throw new Error(`Unsupported Google Drive file type: ${file.mimeType}`);
    }
    const cleanFolder = existingLocalNote
      ? (normalizeDriveRelativePath(existingLocalNote.folderPath) || undefined)
      : (normalizeDriveRelativePath(file.folderPath) || undefined);
    const targetFileName = existingLocalNote?.fileName?.trim() || spec.localFileName;
    const isImage = spec.fileType === "image";
    const isBinary = spec.fileType === "binary";
    const remoteTime = new Date(file.modifiedTime).getTime() || Date.now();
    let content = "";
    let downloadedByteSize: number | undefined = file.size ? Number(file.size) || undefined : undefined;
    let contentChanged = !existingLocalNote;

    if (spec.kind === "direct-image" || spec.kind === "direct-binary") {
      const resMedia = await fetchWithRetry(`https://www.googleapis.com/drive/v3/files/${spec.downloadFileId}?alt=media`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!resMedia.ok) {
        throw new Error(`Failed downloading binary file ${targetFileName} (${resMedia.status})`);
      }
      const arrayBuffer = await resMedia.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      downloadedByteSize = bytes.length || downloadedByteSize;

      if (this.electronWorkspacePath || this.rootDirHandle) {
        await this.writeLocalBinaryFile(cleanFolder, targetFileName, bytes);
      }
      contentChanged = true;
    } else if (spec.kind === "google-export-binary") {
      const exportMime = spec.exportMimeTypes?.[0] || "application/pdf";
      const bytes = await exportDriveGoogleFileBytes(accessToken, spec.downloadFileId, exportMime);
      downloadedByteSize = bytes.length || downloadedByteSize;
      if (this.electronWorkspacePath || this.rootDirHandle) {
        await this.writeLocalBinaryFile(cleanFolder, targetFileName, bytes);
      }
      contentChanged = true;
    } else if (spec.kind === "google-export-text") {
      const candidates = spec.exportMimeTypes || ["text/markdown", "text/plain"];
      let exported: string | null = null;
      let lastErr: unknown = null;
      for (const mime of candidates) {
        try {
          exported = await exportDriveGoogleFileText(accessToken, spec.downloadFileId, mime);
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (exported === null) {
        throw lastErr instanceof Error ? lastErr : new Error(`Failed exporting Google Doc ${targetFileName}`);
      }
      content = exported;
      contentChanged = !existingLocalNote || existingLocalNote.content !== content;
      if (contentChanged && (this.electronWorkspacePath || this.rootDirHandle)) {
        await this.writeLocalTextFile(cleanFolder, targetFileName, content);
      }
    } else {
      content = await fetchDriveFileContent(accessToken, spec.downloadFileId);
      contentChanged = !existingLocalNote || existingLocalNote.content !== content;
      if (contentChanged && (this.electronWorkspacePath || this.rootDirHandle)) {
        await this.writeLocalTextFile(cleanFolder, targetFileName, content);
      }
    }

    const baseName = isImage || isBinary
      ? targetFileName
      : (targetFileName.replace(/\.[^.]+$/, "") || targetFileName);
    const noteId = existingLocalNote?.id || crypto.randomUUID();
    const resolvedDriveId = spec.isGoogleNative ? existingLocalNote?.driveFileId : file.id;
    if (resolvedDriveId) {
      this.noteIdToDriveFileId.set(noteId, resolvedDriveId);
    }

    const locked = !isImage && !isBinary && isEncryptedNote(content);
    const parsedMeta = !locked && spec.contentFormat === "markdown" && content
      ? parseFrontmatterAndTags(content)
      : null;

    const fileShareInfo = getDriveItemPublicShareInfo(file);
    const fullPath = existingLocalNote && (existingLocalNote as any).fullPath
      ? (existingLocalNote as any).fullPath
      : (this.electronWorkspacePath
          ? (cleanFolder
              ? `${this.electronWorkspacePath}/${cleanFolder}/${targetFileName}`
              : `${this.electronWorkspacePath}/${targetFileName}`)
          : undefined);

    const newNote: Note = {
      ...(existingLocalNote || {}),
      id: noteId,
      title: existingLocalNote?.title || baseName,
      content,
      fileName: targetFileName,
      fileType: existingLocalNote?.fileType ?? (isImage ? "image" : isBinary ? "binary" : undefined),
      isLinkedFile: existingLocalNote?.isLinkedFile ?? (Boolean(this.electronWorkspacePath || this.rootDirHandle) || undefined),
      createdAt: existingLocalNote?.createdAt ?? remoteTime,
      updatedAt: contentChanged ? remoteTime : (existingLocalNote?.updatedAt ?? remoteTime),
      driveFileId: resolvedDriveId,
      driveSyncedAt: remoteTime,
      ...(fileShareInfo.hasAuthoritativePermissions
        ? {
            isShared: fileShareInfo.isDirectlyShared,
            driveShareLink: fileShareInfo.isDirectlyShared ? fileShareInfo.shareLink : undefined,
          }
        : {}),
      contentFormat: existingLocalNote?.contentFormat ?? spec.contentFormat,
      folderPath: cleanFolder,
      ...(fullPath ? ({ fullPath } as Record<string, unknown>) : {}),
      ...(downloadedByteSize !== undefined ? ({ fileSize: downloadedByteSize } as Record<string, unknown>) : {}),
      ...(locked
        ? { isLocked: true, isDecrypted: false, encryptedContent: content }
        : { isLocked: false, isDecrypted: false, encryptedContent: undefined }),
      ...(parsedMeta ? { tags: parsedMeta.allTags } : {}),
      ...(parsedMeta?.frontmatterData?.icon ? { icon: String(parsedMeta.frontmatterData.icon) } : {}),
      ...(parsedMeta?.frontmatterData?.iconColor ? { iconColor: String(parsedMeta.frontmatterData.iconColor) } : {}),
      ...(parsedMeta?.frontmatterData?.favorite !== undefined ? { isFavorite: Boolean(parsedMeta.frontmatterData.favorite) } : {}),
    };

    return { note: newNote, contentChanged, spec };
  }

  private enqueueStructuralOp<T>(task: () => Promise<T>, fallbackValue: T): Promise<T> {
    const run = this.structuralOpChain.then(
      () => task(),
      () => task()
    );
    this.structuralOpChain = run.then(
      () => undefined,
      () => undefined
    );
    return run.catch((err) => {
      console.warn("[GDrive] Structural sync operation warning:", err);
      return fallbackValue;
    });
  }

  public setWorkspaceSnapshotProvider(provider: (() => WorkspaceSyncSnapshot | null) | null): void {
    this.workspaceSnapshotProvider = provider;
  }

  public cancelPendingNoteSync(noteId: string): void {
    const timer = this.noteDebounceTimers.get(noteId);
    if (timer) {
      clearTimeout(timer);
      this.noteDebounceTimers.delete(noteId);
    }
    this.latestPendingNoteMap.delete(noteId);
  }

  public unmarkDeletedNotes(noteIds: string[]): void {
    for (const id of noteIds) {
      this.deletedNoteIds.delete(id);
    }
  }

  public scheduleWorkspaceSync(delayMs = 1200): void {
    if (!isGoogleDriveConnected()) return;
    if (this.isPullingRemote || this.isApplyingRemoteChanges()) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline" });
      return;
    }

    if (this.workspaceSyncDebounceTimer) {
      clearTimeout(this.workspaceSyncDebounceTimer);
      this.workspaceSyncDebounceTimer = null;
    }

    this.workspaceSyncDebounceTimer = setTimeout(() => {
      this.workspaceSyncDebounceTimer = null;
      if (this.isPullingRemote || this.isApplyingRemoteChanges()) {
        return;
      }
      const snapshot = this.workspaceSnapshotProvider?.();
      if (!snapshot || snapshot.isWorkspaceReady === false || snapshot.isAutoSyncEnabled === false) {
        return;
      }
      if (this.isFullSyncing) {
        this.pendingFollowUpWorkspaceSync = true;
        return;
      }
      void this.syncAllNotes(snapshot.notes, snapshot.onNotesUpdated, snapshot.folderPaths, {
        pruneRemote: true,
        pullRemote: true,
        onFoldersUpdated: snapshot.onFoldersUpdated,
      });
    }, delayMs);
  }

  public setRootFolderName(name: string | null): void {
    const cleanName = (name || "").trim();
    const prevCleanName = (this.rootFolderName || "").trim();
    if (cleanName !== prevCleanName) {
      this.rootFolderName = name;
      clearFolderPathCache();
      this.noteIdToDriveFileId.clear();
      this.deletedNoteIds.clear();
      this.latestPendingNoteMap.clear();
      for (const timer of this.noteDebounceTimers.values()) clearTimeout(timer);
      this.noteDebounceTimers.clear();
      if (this.workspaceSyncDebounceTimer) {
        clearTimeout(this.workspaceSyncDebounceTimer);
        this.workspaceSyncDebounceTimer = null;
      }
      this.pendingFollowUpWorkspaceSync = false;
      this.inFlightNoteSyncs.clear();
      this.updateState({ folderStructure: null });
    }
  }

  public setRootDirHandle(handle: FileSystemDirectoryHandle | null): void {
    this.rootDirHandle = handle;
  }

  public setElectronWorkspacePath(path: string | null): void {
    if (this.electronWorkspacePath !== path) {
      this.electronWorkspacePath = path;
      clearFolderPathCache();
      this.noteIdToDriveFileId.clear();
      this.deletedNoteIds.clear();
      this.latestPendingNoteMap.clear();
      for (const timer of this.noteDebounceTimers.values()) clearTimeout(timer);
      this.noteDebounceTimers.clear();
      if (this.workspaceSyncDebounceTimer) {
        clearTimeout(this.workspaceSyncDebounceTimer);
        this.workspaceSyncDebounceTimer = null;
      }
      this.pendingFollowUpWorkspaceSync = false;
      this.inFlightNoteSyncs.clear();
      this.updateState({ folderStructure: null });
    }
  }

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.handleNetworkChange);
      window.addEventListener("offline", this.handleNetworkChange);
      window.addEventListener("luno:gdrive-profile-changed", this.handleProfileChange as EventListener);
    }
  }

  private handleProfileChange = (event: CustomEvent<GoogleUserProfile | null>) => {
    this.setUserProfile(event.detail || null);
  };

  public setUserProfile(profile: GoogleUserProfile | null): void {
    this.updateState({ userProfile: profile });
  }

  public disconnect(): void {
    this.stopPolling();
    clearFolderPathCache();
    this.noteIdToDriveFileId.clear();
    this.deletedNoteIds.clear();
    this.latestPendingNoteMap.clear();
    this.inMemoryBaselines.clear();
    this.isPullingRemote = false;
    this.lastRemoteWriteAt = 0;
    for (const timer of this.noteDebounceTimers.values()) clearTimeout(timer);
    this.noteDebounceTimers.clear();
    if (this.workspaceSyncDebounceTimer) {
      clearTimeout(this.workspaceSyncDebounceTimer);
      this.workspaceSyncDebounceTimer = null;
    }
    this.pendingFollowUpWorkspaceSync = false;
    this.inFlightNoteSyncs.clear();
    this.updateState({
      status: "idle",
      folderStructure: null,
      userProfile: null,
      conflict: null,
      errorMessage: undefined,
    });
  }

  private handleNetworkChange = () => {
    if (!navigator.onLine) {
      this.updateState({ status: "offline" });
    } else if (isGoogleDriveConnected()) {
      this.updateState({ status: "idle" });
      const snapshot = this.workspaceSnapshotProvider?.();
      if (snapshot) {
        if (snapshot.isAutoSyncEnabled && snapshot.isWorkspaceReady !== false) {
          void this.triggerFullSync(snapshot.notes, snapshot.onNotesUpdated, snapshot.folderPaths);
        }
      } else if (this.lastSyncedNotes.length > 0) {
        void this.triggerFullSync(this.lastSyncedNotes);
      }
    }
  };

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): GoogleDriveSyncState {
    return this.state;
  }

  private updateState(partial: Partial<GoogleDriveSyncState>) {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((l) => l(this.state));
    try {
      const electronAPI = (window as unknown as { electronAPI?: { updateSyncState?: (payload: any) => Promise<any> } })?.electronAPI;
      if (electronAPI?.updateSyncState) {
        electronAPI.updateSyncState({
          status: this.state.status,
          lastSyncedAt: this.state.lastSyncedAt,
          folderStructure: this.state.folderStructure,
        }).catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  public async initializeSync(): Promise<LunoFolderStructure | null> {
    const accessToken = await getValidAccessToken();
    if (!accessToken) {
      this.updateState({ status: "offline", folderStructure: null });
      return null;
    }

    if (!navigator.onLine) {
      this.updateState({ status: "offline" });
      return null;
    }

    try {
      this.updateState({ status: "syncing", errorMessage: undefined });
      const structure = await ensureLunoFolderStructure(accessToken, this.rootFolderName || "Luno Notes");
      const profile = getStoredUserProfile();

      this.updateState({
        status: "synced",
        folderStructure: structure,
        userProfile: profile || this.state.userProfile,
        lastSyncedAt: Date.now(),
      });

      this.startPolling();
      return structure;
    } catch (err: any) {
      this.updateState({
        status: "error",
        errorMessage: err.message || "Failed to connect to Google Drive",
      });
      return null;
    }
  }

  private startPolling() {
    this.stopPolling();
    this.pollInterval = setInterval(() => {
      if (navigator.onLine && isGoogleDriveConnected() && !this.isSyncing) {
        // Poll for external changes quietly
        this.checkForExternalChanges();
      }
    }, 30000); // 30 seconds
  }

  private stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  // Import existing files in Luno/Notes/ on Google Drive into local notes
  public async importDriveNotes(
    existingLocalNotes: Note[],
    onImportComplete: (importedNotes: Note[], importedFolderPaths?: string[]) => void
  ): Promise<void> {
    const accessToken = await getValidAccessToken();
    if (!accessToken || !navigator.onLine) return;

    try {
      const structure = await this.initializeSync();
      if (!structure) return;

      // Clean up any pre-existing duplicate files on Google Drive first
      await cleanDriveDuplicates(accessToken, structure.projectId);

      if (this.rootDirHandle || this.electronWorkspacePath) {
        await syncDriveAttachmentsToLocal(
          accessToken,
          structure.attachmentsId,
          this.rootDirHandle,
          this.electronWorkspacePath
        );
      }

      const driveTree = await listDriveWorkspaceTree(accessToken, structure.projectId);
      const rawDriveFiles = driveTree.files;
      const importedFolderPaths = Array.from(
        new Set(
          driveTree.folders
            .map((f) => normalizeDriveRelativePath(f.folderPath))
            .filter((fp) => Boolean(fp) && isSafeRemoteFolderPath(fp))
        )
      ).sort((a, b) => {
        const depthA = a.split("/").length;
        const depthB = b.split("/").length;
        if (depthA !== depthB) return depthA - depthB;
        return a.localeCompare(b);
      });

      if (this.electronWorkspacePath || this.rootDirHandle) {
        for (const fp of importedFolderPaths) {
          try {
            await this.ensureLocalFolder(fp);
          } catch (folderErr) {
            console.warn(`Failed creating local folder ${fp} during Drive import:`, folderErr);
          }
        }
      }

      // Deduplicate drive files by effective local path (NFC + lowercase, keep newest)
      const existingMdRelKeys = new Set<string>();
      for (const n of existingLocalNotes) {
        if (n.fileName && /\.(md|markdown)$/i.test(n.fileName)) {
          existingMdRelKeys.add(normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName)));
        }
      }
      for (const f of rawDriveFiles) {
        if (f.name && /\.(md|markdown)$/i.test(f.name) && !isGoogleNativeMimeType(f.mimeType)) {
          existingMdRelKeys.add(normalizeDrivePathKey(getEffectiveNoteRelativePath(f.folderPath, f.name)));
        }
      }

      const driveFilesByPathName = new Map<
        string,
        Array<{ file: DriveFileItem & { folderPath?: string }; spec: ResolvedRemoteFileSpec }>
      >();
      for (const file of rawDriveFiles) {
        const cleanFolder = normalizeDriveRelativePath(file.folderPath);
        if (!isSafeRemoteSegment(file.name) || !isSafeRemoteFolderPath(cleanFolder)) continue;
        const normalizedFile = { ...file, folderPath: cleanFolder || undefined };
        const spec = resolveRemoteDriveFileSpec(normalizedFile, existingMdRelKeys);
        if (spec.kind === "unsupported") continue;
        const pathKey = normalizeDrivePathKey(getEffectiveNoteRelativePath(cleanFolder, spec.localFileName));
        if (!driveFilesByPathName.has(pathKey)) {
          driveFilesByPathName.set(pathKey, []);
        }
        driveFilesByPathName.get(pathKey)!.push({ file: normalizedFile, spec });
      }

      const driveFiles: Array<{ file: DriveFileItem & { folderPath?: string }; spec: ResolvedRemoteFileSpec }> = [];
      for (const [, group] of driveFilesByPathName) {
        if (group.length > 1) {
          group.sort((a, b) => new Date(b.file.modifiedTime).getTime() - new Date(a.file.modifiedTime).getTime());
        }
        driveFiles.push(group[0]);
      }

      const localByDriveId = new Map<string, Note>();
      const localByFileName = new Map<string, Note>();

      existingLocalNotes.forEach((n) => {
        if (n.driveFileId) {
          localByDriveId.set(n.driveFileId, n);
          this.noteIdToDriveFileId.set(n.id, n.driveFileId);
        }
        if (n.fileName) {
          const key = normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName));
          localByFileName.set(key, n);
        }
      });

      const newOrUpdatedNotes: Note[] = [...existingLocalNotes];
      let hasChanges = false;
      const baselineFiles: Record<string, SyncedFileBaselineEntry> = {};
      const baselineFolders: Record<string, string> = {};
      for (const rf of driveTree.folders) {
        const cleanFp = normalizeDriveRelativePath(rf.folderPath);
        if (cleanFp && isSafeRemoteFolderPath(cleanFp)) {
          baselineFolders[normalizeDrivePathKey(cleanFp)] = rf.id;
        }
      }

      for (const { file, spec } of driveFiles) {
        const cleanFolder = normalizeDriveRelativePath(file.folderPath);
        const relPath = getEffectiveNoteRelativePath(cleanFolder, spec.localFileName);
        const relKey = normalizeDrivePathKey(relPath);
        const matchingByDriveId = localByDriveId.get(file.id);
        const matchingByName = localByFileName.get(relKey);
        const matchingNote = matchingByDriveId || matchingByName;
        const remoteTime = new Date(file.modifiedTime).getTime() || Date.now();

        if (!matchingNote) {
          try {
            const { note: newNote } = await this.downloadRemoteDriveFileToNote(accessToken, file, spec);
            newOrUpdatedNotes.push(newNote);
            if (newNote.driveFileId) localByDriveId.set(newNote.driveFileId, newNote);
            localByFileName.set(relKey, newNote);
            baselineFiles[relKey] = {
              driveFileId: file.id,
              remoteModifiedTime: remoteTime,
              localUpdatedAt: newNote.updatedAt,
              contentHash: !newNote.fileType ? hashTextContent(newNote.content || "") : undefined,
              isGoogleNative: spec.isGoogleNative || undefined,
              originalDriveRelPath: spec.isGoogleNative ? getEffectiveNoteRelativePath(cleanFolder, file.name) : undefined,
            };
            hasChanges = true;
          } catch (dlErr) {
            console.warn(`Failed importing Drive file ${file.name}:`, dlErr);
          }
        } else {
          baselineFiles[relKey] = {
            driveFileId: file.id,
            remoteModifiedTime: remoteTime,
            localUpdatedAt: matchingNote.updatedAt,
            contentHash: !matchingNote.fileType ? hashTextContent(matchingNote.content || "") : undefined,
            isGoogleNative: spec.isGoogleNative || undefined,
            originalDriveRelPath: spec.isGoogleNative ? getEffectiveNoteRelativePath(cleanFolder, file.name) : undefined,
          };
          const fileShareInfo = getDriveItemPublicShareInfo(file);
          const nextIsShared = fileShareInfo.hasAuthoritativePermissions
            ? fileShareInfo.isDirectlyShared
            : matchingNote.isShared;
          const nextShareLink = fileShareInfo.hasAuthoritativePermissions
            ? (fileShareInfo.isDirectlyShared ? fileShareInfo.shareLink : undefined)
            : matchingNote.driveShareLink;
          const nextDriveFileId = spec.isGoogleNative ? matchingNote.driveFileId : file.id;

          if (
            matchingNote.driveFileId !== nextDriveFileId ||
            matchingNote.isShared !== nextIsShared ||
            matchingNote.driveShareLink !== nextShareLink
          ) {
            const updatedNote: Note = {
              ...matchingNote,
              driveFileId: nextDriveFileId,
              driveSyncedAt: remoteTime,
              isShared: nextIsShared,
              driveShareLink: nextShareLink,
            };
            const idx = newOrUpdatedNotes.findIndex((n) => n.id === matchingNote.id);
            if (idx >= 0) {
              newOrUpdatedNotes[idx] = updatedNote;
            }
            if (nextDriveFileId) {
              this.noteIdToDriveFileId.set(matchingNote.id, nextDriveFileId);
              localByDriveId.set(nextDriveFileId, updatedNote);
            }
            localByFileName.set(relKey, updatedNote);
            hasChanges = true;
          }
        }
      }

      this.saveSyncedBaseline({
        files: baselineFiles,
        folders: baselineFolders,
        attachments: this.loadSyncedBaseline()?.attachments || {},
        updatedAt: Date.now(),
      });

      if (hasChanges || importedFolderPaths.length > 0) {
        onImportComplete(newOrUpdatedNotes, importedFolderPaths);
        this.updateState({ status: "synced", lastSyncedAt: Date.now() });
      }
    } catch (err: any) {
      console.warn("Drive import warning:", err);
    }
  }

  private noteDebounceTimers = new Map<string, NodeJS.Timeout>();
  private latestPendingNoteMap = new Map<string, { note: Note; onNoteUpdated: (updatedNote: Note) => void }>();

  // Sync a note edit to Google Drive (with optimal 800ms debounce per note)
  public queueNoteSync(
    note: Note,
    onNoteUpdated: (updatedNote: Note) => void,
    delayMs = 800
  ): void {
    if (isVirtualOrSystemNote(note) || isBinaryOrMediaNote(note)) {
      return;
    }
    if (this.deletedNoteIds.has(note.id)) {
      return;
    }
    if (!isGoogleDriveConnected() || !navigator.onLine) {
      this.updateState({ status: "offline" });
      return;
    }

    this.updateState({ status: "saving" });

    // Store latest state of this note
    this.latestPendingNoteMap.set(note.id, { note, onNoteUpdated });

    const existingTimer = this.noteDebounceTimers.get(note.id);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(async () => {
      this.noteDebounceTimers.delete(note.id);
      if (this.deletedNoteIds.has(note.id)) {
        this.latestPendingNoteMap.delete(note.id);
        return;
      }
      const pending = this.latestPendingNoteMap.get(note.id);
      if (pending) {
        await this.executeNoteSync(pending.note, pending.onNoteUpdated);
      }
    }, delayMs);

    this.noteDebounceTimers.set(note.id, timer);
  }

  // Execute sync immediately for a note
  public async executeNoteSync(
    note: Note,
    onNoteUpdated: (updatedNote: Note) => void
  ): Promise<void> {
    if (isVirtualOrSystemNote(note) || isBinaryOrMediaNote(note)) {
      return;
    }
    if (this.deletedNoteIds.has(note.id)) {
      this.cancelPendingNoteSync(note.id);
      return;
    }
    const accessToken = await getValidAccessToken();
    if (!accessToken || !navigator.onLine) {
      this.updateState({ status: "offline" });
      return;
    }

    if (this.inFlightNoteSyncs.has(note.id)) {
      try {
        await this.inFlightNoteSyncs.get(note.id);
      } catch {
        // ignore previous in-flight error
      }
    }

    if (this.deletedNoteIds.has(note.id)) {
      this.cancelPendingNoteSync(note.id);
      return;
    }

    // Always pick latest content snapshot for this note if newer exists
    const currentPending = this.latestPendingNoteMap.get(note.id);
    const targetNote = currentPending?.note || note;
    const currentContentToUpload = (targetNote.isLocked && targetNote.encryptedContent)
      ? targetNote.encryptedContent
      : targetNote.content;

    const syncPromise = (async () => {
      this.updateState({ status: "syncing" });

      try {
        let structure = this.state.folderStructure;
        if (!structure) {
          structure = await ensureLunoFolderStructure(accessToken, this.rootFolderName || "Luno Notes");
          this.updateState({ folderStructure: structure });
        }

        const fileName = targetNote.fileName || `${targetNote.title.trim() || "Untitled"}.md`;
        const targetFolderPath = getFullDriveFolderPath(targetNote);
        const targetDriveId = targetNote.driveFileId || this.noteIdToDriveFileId.get(targetNote.id);

        const uploaded = await uploadDriveNoteFile(
          accessToken,
          structure.projectId,
          fileName,
          currentContentToUpload,
          targetDriveId,
          targetFolderPath
        );

        // If the note was deleted while this upload was in flight, immediately trash the uploaded Drive file
        if (this.deletedNoteIds.has(targetNote.id)) {
          await trashDriveFile(accessToken, uploaded.id).catch(() => {});
          this.noteIdToDriveFileId.delete(targetNote.id);
          this.cancelPendingNoteSync(targetNote.id);
          return;
        }

        const remoteTime = new Date(uploaded.modifiedTime).getTime();
        this.noteIdToDriveFileId.set(targetNote.id, uploaded.id);
        this.recordSyncedFileInBaseline(
          getEffectiveNoteRelativePath(targetFolderPath, uploaded.name),
          uploaded.id,
          {
            remoteModifiedTime: remoteTime,
            localUpdatedAt: targetNote.updatedAt || Date.now(),
            contentHash: hashTextContent(currentContentToUpload || ""),
          }
        );

        const updatedNote: Note = {
          ...targetNote,
          fileName: uploaded.name,
          driveFileId: uploaded.id,
          driveSyncedAt: remoteTime,
        };

        onNoteUpdated(updatedNote);

        // If user typed newer content while this sync was uploading in background, schedule follow-up sync!
        const latestAfterUpload = this.latestPendingNoteMap.get(targetNote.id);
        const latestContent = latestAfterUpload
          ? ((latestAfterUpload.note.isLocked && latestAfterUpload.note.encryptedContent)
              ? latestAfterUpload.note.encryptedContent
              : latestAfterUpload.note.content)
          : undefined;
        if (latestAfterUpload && !this.deletedNoteIds.has(targetNote.id) && latestContent !== currentContentToUpload) {
          this.queueNoteSync(latestAfterUpload.note, latestAfterUpload.onNoteUpdated, 400);
        } else {
          this.latestPendingNoteMap.delete(targetNote.id);
          this.updateState({
            status: "synced",
            lastSyncedAt: Date.now(),
            conflict: null,
          });
        }
      } catch (err: any) {
        this.updateState({
          status: "error",
          errorMessage: err.message || "Failed to sync note to Google Drive",
        });
      }
    })();

    this.inFlightNoteSyncs.set(note.id, syncPromise);
    try {
      await syncPromise;
    } finally {
      this.inFlightNoteSyncs.delete(note.id);
    }
  }

  private async resolveActiveStructure(accessToken: string): Promise<LunoFolderStructure> {
    if (this.state.folderStructure) {
      return this.state.folderStructure;
    }
    const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
    if ((!this.electronWorkspacePath || !this.rootFolderName) && electronAPI?.getSavedWorkspace) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath && !this.electronWorkspacePath) {
          this.electronWorkspacePath = saved.folderPath;
        }
        if (saved?.folderName && !this.rootFolderName) {
          this.rootFolderName = saved.folderName;
        } else if (saved?.folderPath && !this.rootFolderName) {
          this.rootFolderName = saved.folderPath.split(/[\\/]/).pop() || null;
        }
      } catch {
        // ignore
      }
    }
    const structure = await ensureLunoFolderStructure(accessToken, this.rootFolderName || "Luno Notes");
    this.updateState({ folderStructure: structure });
    return structure;
  }

  // Create a folder path immediately on Google Drive (for real-time auto-sync)
  public async ensureFolderOnDrive(folderPath: string): Promise<void> {
    const cleanPath = normalizeDriveRelativePath(folderPath);
    if (!cleanPath || !isGoogleDriveConnected()) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline" });
      return;
    }

    await this.enqueueStructuralOp(async () => {
      const accessToken = await getValidAccessToken();
      if (!accessToken || (typeof navigator !== "undefined" && !navigator.onLine)) return;
      this.updateState({ status: "syncing", errorMessage: undefined });
      const structure = await this.resolveActiveStructure(accessToken);
      const ensuredFolderId = await ensureDriveFolderPath(accessToken, structure.projectId, cleanPath);
      this.recordSyncedFolderInBaseline(cleanPath, ensuredFolderId);
      this.updateState({ status: "synced", lastSyncedAt: Date.now() });
    }, undefined);
  }

  // Resolve the Google Drive folder ID for a relative workspace folder path (or "__opened_root__" / "")
  public async resolveDriveFolderId(
    folderPath: string,
    options?: { createIfMissing?: boolean }
  ): Promise<string | null> {
    if (!isGoogleDriveConnected()) return null;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline" });
      return null;
    }

    const accessToken = await getValidAccessToken();
    if (!accessToken) return null;

    const structure = await this.resolveActiveStructure(accessToken);
    if (!folderPath || folderPath === "__opened_root__") {
      return structure.projectId;
    }

    const cleanPath = normalizeDriveRelativePath(folderPath);
    if (!cleanPath) {
      return structure.projectId;
    }

    const existing = await findDriveFolderByPath(accessToken, structure.projectId, cleanPath);
    if (existing?.id) {
      return existing.id;
    }

    if (options?.createIfMissing) {
      return await ensureDriveFolderPath(accessToken, structure.projectId, cleanPath);
    }

    return null;
  }

  public async untrashDriveItem(driveFileId: string): Promise<boolean> {
    if (!driveFileId || !isGoogleDriveConnected()) return false;
    if (typeof navigator !== "undefined" && !navigator.onLine) return false;
    return await this.enqueueStructuralOp<boolean>(async () => {
      const accessToken = await getValidAccessToken();
      if (!accessToken || (typeof navigator !== "undefined" && !navigator.onLine)) return false;
      return await untrashDriveFile(accessToken, driveFileId);
    }, false);
  }

  // Query Google Drive for the current workspace's directly publicly shared files and folders
  public async fetchDriveShareStatus(): Promise<DriveWorkspaceShareSnapshot | null> {
    if (!isGoogleDriveConnected()) return null;
    if (typeof navigator !== "undefined" && !navigator.onLine) return null;

    try {
      const accessToken = await getValidAccessToken();
      if (!accessToken) return null;
      const structure = await this.resolveActiveStructure(accessToken);
      return await fetchWorkspaceDriveShareStatus(accessToken, structure.projectId);
    } catch (err) {
      console.warn("[GDrive] Failed fetching workspace share status:", err);
      return null;
    }
  }

  // Rename note file on Drive (resolves by driveFileId or falls back to old folderPath/fileName)
  public async renameNoteOnDrive(
    note: Note,
    newFileName: string,
    oldFileName?: string
  ): Promise<string | null> {
    const cleanNewName = newFileName.trim();
    if (!cleanNewName || !isGoogleDriveConnected()) return null;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline" });
      return null;
    }

    // Update any queued edit for this note to the new filename so it doesn't recreate the old name
    const pending = this.latestPendingNoteMap.get(note.id);
    if (pending) {
      this.latestPendingNoteMap.set(note.id, {
        ...pending,
        note: { ...pending.note, fileName: cleanNewName },
      });
    }

    return await this.enqueueStructuralOp<string | null>(async () => {
      if (this.inFlightNoteSyncs.has(note.id)) {
        await this.inFlightNoteSyncs.get(note.id)?.catch(() => {});
      }
      const accessToken = await getValidAccessToken();
      if (!accessToken || (typeof navigator !== "undefined" && !navigator.onLine)) return null;

      try {
        this.updateState({ status: "syncing", errorMessage: undefined });
        const structure = await this.resolveActiveStructure(accessToken);
        const folderPath = getFullDriveFolderPath(note);
        const previousName = (oldFileName || note.fileName || "").trim();

        let targetDriveId = note.driveFileId || this.noteIdToDriveFileId.get(note.id);
        let duplicateIdsToTrash: string[] = [];

        if (!targetDriveId && previousName) {
          const matches = await findDriveFilesByPath(accessToken, structure.projectId, folderPath, previousName);
          if (matches.length > 0) {
            targetDriveId = matches[0].id;
            duplicateIdsToTrash = matches.slice(1).map((m) => m.id);
          }
        }

        if (targetDriveId) {
          try {
            const renamed = await renameDriveItemExact(accessToken, targetDriveId, cleanNewName);
            this.noteIdToDriveFileId.set(note.id, renamed.id);
            for (const dupId of duplicateIdsToTrash) {
              await trashDriveFile(accessToken, dupId).catch(() => {});
            }
            // Trash any stale copy still living under the old name if we renamed by ID
            if (previousName && previousName.toLowerCase() !== cleanNewName.toLowerCase()) {
              const lingeringOld = await findDriveFilesByPath(
                accessToken,
                structure.projectId,
                folderPath,
                previousName
              );
              for (const oldFile of lingeringOld) {
                if (oldFile.id !== renamed.id) {
                  await trashDriveFile(accessToken, oldFile.id).catch(() => {});
                }
              }
            }
            this.moveFileInBaseline(
              getEffectiveNoteRelativePath(folderPath, previousName),
              getEffectiveNoteRelativePath(folderPath, cleanNewName),
              renamed.id
            );
            this.updateState({ status: "synced", lastSyncedAt: Date.now() });
            return renamed.id;
          } catch {
            // Fallback below if stored driveFileId was 404/stale
            targetDriveId = undefined;
          }
        }

        // Fallback: lookup by old path if stored ID failed
        if (previousName) {
          const matches = await findDriveFilesByPath(accessToken, structure.projectId, folderPath, previousName);
          if (matches.length > 0) {
            const renamed = await renameDriveItemExact(accessToken, matches[0].id, cleanNewName);
            this.noteIdToDriveFileId.set(note.id, renamed.id);
            for (const dup of matches.slice(1)) {
              await trashDriveFile(accessToken, dup.id).catch(() => {});
            }
            this.moveFileInBaseline(
              getEffectiveNoteRelativePath(folderPath, previousName),
              getEffectiveNoteRelativePath(folderPath, cleanNewName),
              renamed.id
            );
            this.updateState({ status: "synced", lastSyncedAt: Date.now() });
            return renamed.id;
          }
        }

        // File wasn't on Drive yet -> upload text note or schedule workspace sync for binary/media
        if (!isBinaryOrMediaNote(note) && !isVirtualOrSystemNote(note)) {
          const contentToUpload = (note.isLocked && note.encryptedContent) ? note.encryptedContent : note.content;
          const uploaded = await uploadDriveNoteFile(
            accessToken,
            structure.projectId,
            cleanNewName,
            contentToUpload,
            undefined,
            folderPath
          );
          this.noteIdToDriveFileId.set(note.id, uploaded.id);
          this.moveFileInBaseline(
            getEffectiveNoteRelativePath(folderPath, previousName),
            getEffectiveNoteRelativePath(folderPath, uploaded.name),
            uploaded.id
          );
          this.updateState({ status: "synced", lastSyncedAt: Date.now() });
          return uploaded.id;
        }

        this.scheduleWorkspaceSync(400);
        return null;
      } catch (err: any) {
        this.updateState({ status: "error", errorMessage: err.message });
        return null;
      }
    }, null);
  }

  // Rename a folder on Google Drive in-place (preserves all child files & IDs)
  public async renameFolderOnDrive(oldFolderPath: string, newFolderName: string): Promise<void> {
    const cleanOldPath = normalizeDriveRelativePath(oldFolderPath);
    const cleanNewName = newFolderName.trim();
    if (!cleanOldPath || !cleanNewName || !isGoogleDriveConnected()) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline" });
      return;
    }

    await this.enqueueStructuralOp(async () => {
      const accessToken = await getValidAccessToken();
      if (!accessToken || (typeof navigator !== "undefined" && !navigator.onLine)) return;

      try {
        this.updateState({ status: "syncing", errorMessage: undefined });
        const structure = await this.resolveActiveStructure(accessToken);
        const existingFolder = await findDriveFolderByPath(accessToken, structure.projectId, cleanOldPath);

        if (existingFolder && existingFolder.id !== structure.projectId) {
          const segments = cleanOldPath.split("/").filter(Boolean);
          const parentPath = segments.slice(0, -1).join("/");
          const newRelPath = parentPath ? `${parentPath}/${cleanNewName}` : cleanNewName;
          const conflictingTarget =
            cleanNewName.toLowerCase() !== segments[segments.length - 1].toLowerCase()
              ? await findDriveFolderByPath(accessToken, structure.projectId, newRelPath)
              : null;

          if (conflictingTarget && conflictingTarget.id !== existingFolder.id) {
            await mergeAndTrashDuplicateFolder(accessToken, conflictingTarget.id, existingFolder.id);
            if (conflictingTarget.name !== cleanNewName) {
              await renameDriveItemExact(accessToken, conflictingTarget.id, cleanNewName);
            }
          } else {
            await renameDriveItemExact(accessToken, existingFolder.id, cleanNewName);
          }

          clearFolderPathCache();
          this.moveFolderInBaseline(cleanOldPath, newRelPath);
          this.updateState({ status: "synced", lastSyncedAt: Date.now() });
          return;
        }

        // Folder did not exist on Drive yet -> mirror workspace
        this.scheduleWorkspaceSync(400);
      } catch (err: any) {
        this.updateState({ status: "error", errorMessage: err.message });
      }
    }, undefined);
  }

  // Move a file to another folder on Google Drive (atomic addParents/removeParents)
  public async moveNoteOnDrive(params: DriveMoveNoteParams): Promise<string | null> {
    const { note } = params;
    if (!isGoogleDriveConnected()) return null;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline" });
      return null;
    }

    const oldFolderPath = normalizeDriveRelativePath(params.oldFolderPath ?? note.folderPath);
    const oldFileName = (params.oldFileName || note.fileName || "").trim();
    const newFolderPath = normalizeDriveRelativePath(params.newFolderPath);
    const newFileName = (params.newFileName || oldFileName).trim();
    if (!newFileName) return null;

    // Update any queued edit for this note so it uploads to the NEW location, never the old one
    const pending = this.latestPendingNoteMap.get(note.id);
    if (pending) {
      this.latestPendingNoteMap.set(note.id, {
        ...pending,
        note: { ...pending.note, folderPath: newFolderPath || undefined, fileName: newFileName },
      });
    }

    return await this.enqueueStructuralOp<string | null>(async () => {
      if (this.inFlightNoteSyncs.has(note.id)) {
        await this.inFlightNoteSyncs.get(note.id)?.catch(() => {});
      }
      const accessToken = await getValidAccessToken();
      if (!accessToken || (typeof navigator !== "undefined" && !navigator.onLine)) return null;

      try {
        this.updateState({ status: "syncing", errorMessage: undefined });
        const structure = await this.resolveActiveStructure(accessToken);
        const targetParentId = newFolderPath
          ? await ensureDriveFolderPath(accessToken, structure.projectId, newFolderPath)
          : structure.projectId;

        let targetDriveId = note.driveFileId || this.noteIdToDriveFileId.get(note.id);
        let sourceParents: string[] | undefined;
        let oldMatches: DriveFileItem[] = [];

        if (oldFileName) {
          oldMatches = await findDriveFilesByPath(accessToken, structure.projectId, oldFolderPath, oldFileName);
        }

        if (!targetDriveId && oldMatches.length > 0) {
          targetDriveId = oldMatches[0].id;
          sourceParents = oldMatches[0].parents;
        }

        if (targetDriveId) {
          try {
            const moved = await moveDriveItem(accessToken, targetDriveId, targetParentId, {
              newName: newFileName,
              currentParents: sourceParents,
            });
            this.noteIdToDriveFileId.set(note.id, moved.id);

            // Clean any duplicate copies left in old folder or already existing in target folder
            for (const oldItem of oldMatches) {
              if (oldItem.id !== moved.id) {
                await trashDriveFile(accessToken, oldItem.id).catch(() => {});
              }
            }
            const targetDupes = await findDriveFilesByNameInFolder(accessToken, targetParentId, newFileName);
            for (const dup of targetDupes) {
              if (dup.id !== moved.id) {
                await trashDriveFile(accessToken, dup.id).catch(() => {});
              }
            }

            this.moveFileInBaseline(
              getEffectiveNoteRelativePath(oldFolderPath, oldFileName),
              getEffectiveNoteRelativePath(newFolderPath, newFileName),
              moved.id
            );
            this.updateState({ status: "synced", lastSyncedAt: Date.now() });
            return moved.id;
          } catch {
            // Stored ID may be stale/trashed; retry with path match if different
            if (oldMatches.length > 0 && oldMatches[0].id !== targetDriveId) {
              const moved = await moveDriveItem(accessToken, oldMatches[0].id, targetParentId, {
                newName: newFileName,
                currentParents: oldMatches[0].parents,
              });
              this.noteIdToDriveFileId.set(note.id, moved.id);
              for (const dup of oldMatches.slice(1)) {
                await trashDriveFile(accessToken, dup.id).catch(() => {});
              }
              this.moveFileInBaseline(
                getEffectiveNoteRelativePath(oldFolderPath, oldFileName),
                getEffectiveNoteRelativePath(newFolderPath, newFileName),
                moved.id
              );
              this.updateState({ status: "synced", lastSyncedAt: Date.now() });
              return moved.id;
            }
          }
        }

        // File wasn't on Drive yet -> upload directly to new location or schedule sync for binary/media
        if (!isBinaryOrMediaNote(note) && !isVirtualOrSystemNote(note)) {
          const contentToUpload = (note.isLocked && note.encryptedContent) ? note.encryptedContent : note.content;
          const uploaded = await uploadDriveNoteFile(
            accessToken,
            structure.projectId,
            newFileName,
            contentToUpload,
            undefined,
            newFolderPath
          );
          this.noteIdToDriveFileId.set(note.id, uploaded.id);
          this.moveFileInBaseline(
            getEffectiveNoteRelativePath(oldFolderPath, oldFileName),
            getEffectiveNoteRelativePath(newFolderPath, uploaded.name),
            uploaded.id
          );
          this.updateState({ status: "synced", lastSyncedAt: Date.now() });
          return uploaded.id;
        }

        this.scheduleWorkspaceSync(400);
        return null;
      } catch (err: any) {
        this.updateState({ status: "error", errorMessage: err.message });
        return null;
      }
    }, null);
  }

  // Move multiple files to a new folder on Google Drive
  public async moveNotesOnDrive(items: DriveMoveNoteParams[]): Promise<void> {
    for (const item of items) {
      await this.moveNoteOnDrive(item);
    }
  }

  // Move an entire folder hierarchy on Google Drive atomically
  public async moveFolderOnDrive(
    sourceFolderPath: string,
    targetParentFolderPath: string,
    targetFolderName?: string
  ): Promise<void> {
    const cleanSource = normalizeDriveRelativePath(sourceFolderPath);
    const cleanTargetParent = normalizeDriveRelativePath(targetParentFolderPath);
    const finalName = (targetFolderName || cleanSource.split("/").filter(Boolean).pop() || "").trim();
    if (!cleanSource || !finalName || !isGoogleDriveConnected()) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline" });
      return;
    }

    await this.enqueueStructuralOp(async () => {
      const accessToken = await getValidAccessToken();
      if (!accessToken || (typeof navigator !== "undefined" && !navigator.onLine)) return;

      try {
        this.updateState({ status: "syncing", errorMessage: undefined });
        const structure = await this.resolveActiveStructure(accessToken);
        const sourceFolder = await findDriveFolderByPath(accessToken, structure.projectId, cleanSource);

        if (sourceFolder && sourceFolder.id !== structure.projectId) {
          const targetParentId = cleanTargetParent
            ? await ensureDriveFolderPath(accessToken, structure.projectId, cleanTargetParent)
            : structure.projectId;
          const destinationRelPath = cleanTargetParent ? `${cleanTargetParent}/${finalName}` : finalName;
          const existingAtDest = await findDriveFolderByPath(accessToken, structure.projectId, destinationRelPath);

          if (existingAtDest && existingAtDest.id !== sourceFolder.id) {
            await mergeAndTrashDuplicateFolder(accessToken, existingAtDest.id, sourceFolder.id);
            if (existingAtDest.name !== finalName) {
              await renameDriveItemExact(accessToken, existingAtDest.id, finalName);
            }
          } else {
            await moveDriveItem(accessToken, sourceFolder.id, targetParentId, {
              newName: finalName,
              currentParents: sourceFolder.parents,
            });
          }

          clearFolderPathCache();
          this.moveFolderInBaseline(cleanSource, destinationRelPath);
          this.updateState({ status: "synced", lastSyncedAt: Date.now() });
          return;
        }

        // Source folder did not exist on Drive yet -> mirror full workspace
        this.scheduleWorkspaceSync(400);
      } catch (err: any) {
        this.updateState({ status: "error", errorMessage: err.message });
      }
    }, undefined);
  }

  // Move note to Drive Trash (accepts legacy driveFileId string or rich target with folderPath/fileName lookup)
  public async trashNoteOnDrive(target: string | DriveTrashTarget): Promise<void> {
    const normalizedTarget: DriveTrashTarget =
      typeof target === "string" ? { driveFileId: target } : target;

    if (normalizedTarget.noteId) {
      this.deletedNoteIds.add(normalizedTarget.noteId);
      this.cancelPendingNoteSync(normalizedTarget.noteId);
    }

    if (!isGoogleDriveConnected()) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline" });
      return;
    }

    await this.enqueueStructuralOp(async () => {
      if (normalizedTarget.noteId && this.inFlightNoteSyncs.has(normalizedTarget.noteId)) {
        await this.inFlightNoteSyncs.get(normalizedTarget.noteId)?.catch(() => {});
      }

      const accessToken = await getValidAccessToken();
      if (!accessToken || (typeof navigator !== "undefined" && !navigator.onLine)) return;

      try {
        this.updateState({ status: "syncing", errorMessage: undefined });
        const idsToTrash = new Set<string>();
        if (normalizedTarget.driveFileId) {
          idsToTrash.add(normalizedTarget.driveFileId);
        }
        if (normalizedTarget.noteId) {
          const cachedId = this.noteIdToDriveFileId.get(normalizedTarget.noteId);
          if (cachedId) idsToTrash.add(cachedId);
        }

        if (normalizedTarget.fileName) {
          const structure = await this.resolveActiveStructure(accessToken);
          const matches = await findDriveFilesByPath(
            accessToken,
            structure.projectId,
            normalizedTarget.folderPath,
            normalizedTarget.fileName
          );
          for (const m of matches) {
            idsToTrash.add(m.id);
          }
        }

        for (const id of idsToTrash) {
          await trashDriveFile(accessToken, id);
        }

        if (normalizedTarget.noteId) {
          this.noteIdToDriveFileId.delete(normalizedTarget.noteId);
        }
        if (normalizedTarget.fileName) {
          this.removeFileFromBaseline(
            getEffectiveNoteRelativePath(normalizedTarget.folderPath, normalizedTarget.fileName)
          );
        }

        this.updateState({ status: "synced", lastSyncedAt: Date.now() });
      } catch (err: any) {
        console.warn("Failed to trash Drive file:", err);
      }
    }, undefined);
  }

  // Move multiple notes to Drive Trash (cancels pending uploads synchronously first)
  public async trashNotesOnDrive(targets: DriveTrashTarget[]): Promise<void> {
    if (!targets.length) return;
    for (const target of targets) {
      if (target.noteId) {
        this.deletedNoteIds.add(target.noteId);
        this.cancelPendingNoteSync(target.noteId);
      }
    }
    for (const target of targets) {
      await this.trashNoteOnDrive(target);
    }
  }

  // Move an entire folder to Drive Trash without creating missing segments
  public async trashFolderOnDrive(folderPath: string, noteIdsInFolder: string[] = []): Promise<void> {
    const cleanPath = normalizeDriveRelativePath(folderPath);
    for (const id of noteIdsInFolder) {
      this.deletedNoteIds.add(id);
      this.cancelPendingNoteSync(id);
    }

    if (!cleanPath || !isGoogleDriveConnected()) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline" });
      return;
    }

    await this.enqueueStructuralOp(async () => {
      for (const id of noteIdsInFolder) {
        if (this.inFlightNoteSyncs.has(id)) {
          await this.inFlightNoteSyncs.get(id)?.catch(() => {});
        }
      }

      const accessToken = await getValidAccessToken();
      if (!accessToken || (typeof navigator !== "undefined" && !navigator.onLine)) return;

      try {
        this.updateState({ status: "syncing", errorMessage: undefined });
        const structure = await this.resolveActiveStructure(accessToken);
        const existingFolder = await findDriveFolderByPath(accessToken, structure.projectId, cleanPath);

        if (existingFolder && existingFolder.id !== structure.projectId) {
          await trashDriveFile(accessToken, existingFolder.id);
          clearFolderPathCache();
        }

        for (const id of noteIdsInFolder) {
          this.noteIdToDriveFileId.delete(id);
        }
        this.removeFolderFromBaseline(cleanPath);

        this.updateState({ status: "synced", lastSyncedAt: Date.now() });
      } catch (err: any) {
        console.warn("Failed to trash Drive folder:", err);
      }
    }, undefined);
  }

  // Heartbeat check for Drive connectivity without wasting full recursive folder listing quota
  private async checkForExternalChanges() {
    if (!isGoogleDriveConnected() || !this.state.folderStructure || !navigator.onLine) return;
    const accessToken = await getValidAccessToken();
    if (!accessToken) return;
    if (this.state.status === "offline") {
      this.updateState({ status: "synced" });
    }
  }

  // Resolve Conflict: Choose local or remote version
  public resolveConflict(choice: "local" | "remote", onResolve: (content: string) => void): void {
    if (!this.state.conflict) return;

    if (choice === "remote") {
      onResolve(this.state.conflict.remoteContent);
    }
    this.updateState({ conflict: null, status: "synced" });
  }

  // Sync ALL local notes to Google Drive and mirror workspace structure (trashing removed/moved items)
  public async syncAllNotes(
    notes: Note[],
    onNotesUpdated?: OnNotesUpdatedCallback,
    folderPaths?: string[],
    options?: SyncAllNotesOptions
  ): Promise<SyncExecutionResult> {
    if (!isGoogleDriveConnected()) {
      return { status: "idle" };
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline", errorMessage: undefined });
      return { status: "offline" };
    }
    if (this.isFullSyncing) {
      return { status: "syncing" };
    }

    this.lastSyncedNotes = notes;
    this.isFullSyncing = true;
    this.updateState({ status: "syncing", errorMessage: undefined });

    let shouldTriggerFollowUp = false;

    try {
      // Wait for any queued live rename/move/delete ops and in-flight single-note uploads first
      await this.structuralOpChain.catch(() => {});
      if (this.inFlightNoteSyncs.size > 0) {
        await Promise.allSettled(Array.from(this.inFlightNoteSyncs.values()));
      }

      // Notes currently present in the workspace are active (unmark if previously restored from trash)
      // and supersede any stale debounced single-note timers
      for (const n of notes) {
        this.deletedNoteIds.delete(n.id);
        this.cancelPendingNoteSync(n.id);
      }

      const accessToken = await getValidAccessToken();
      if (!accessToken) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          this.updateState({ status: "offline", errorMessage: undefined });
          return { status: "offline" };
        }
        const errorMessage = "Failed to authenticate with Google Drive";
        this.updateState({ status: "error", errorMessage });
        return { status: "error", errorMessage };
      }

      const electronAPI = window.electronAPI;
      const shouldPrune = options?.pruneRemote !== false;
      const shouldPullRemote = options?.pullRemote === true;

      // 0. Ensure electronWorkspacePath and rootFolderName are populated before folder structure creation
      if ((!this.electronWorkspacePath || !this.rootFolderName) && electronAPI?.getSavedWorkspace) {
        try {
          const saved = await electronAPI.getSavedWorkspace();
          if (saved?.folderPath && !this.electronWorkspacePath) {
            this.electronWorkspacePath = saved.folderPath;
          }
          if (saved?.folderName && !this.rootFolderName) {
            this.rootFolderName = saved.folderName;
          } else if (saved?.folderPath && !this.rootFolderName) {
            this.rootFolderName = saved.folderPath.split(/[\\/]/).pop() || null;
          }
        } catch {
          // ignore
        }
      }

      const activeWorkspaceName = this.rootFolderName || "Luno Notes";
      const structure = await ensureLunoFolderStructure(accessToken, activeWorkspaceName);
      this.updateState({ folderStructure: structure });

      if (!shouldPullRemote) {
        await cleanDriveDuplicates(accessToken, structure.projectId);
      }
      clearFolderPathCache();

      // 1. Collect live disk tree (Electron) so manual sync always reflects current disk truth
      const allFolderPaths = new Set<string>();
      const addFolderChain = (rawPath?: string) => {
        const clean = normalizeDriveRelativePath(rawPath);
        if (!clean) return;
        const firstLower = clean.split("/")[0]?.toLowerCase() || "";
        if (firstLower === ".luno" || firstLower === "attachments") return;
        if (isIgnoredDriveSyncPath(clean)) return;
        const parts = clean.split("/").filter(Boolean);
        let cur = "";
        for (const p of parts) {
          cur = cur ? `${cur}/${p}` : p;
          allFolderPaths.add(cur);
        }
      };

      let diskTreeSucceeded = false;
      let diskScanFailed = false;
      const diskEntriesByRelLower = new Map<string, any>();
      const diskDiscoveredBinaryNotes: Note[] = [];
      const diskDiscoveredTextNotes: Note[] = [];

      const existingNoteKeysLower = new Set(
        notes
          .filter((n) => !isVirtualOrSystemNote(n) && n.fileName)
          .map((n) => normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName!)))
      );

      if (this.electronWorkspacePath && electronAPI?.readWorkspaceTree) {
        try {
          const tree = await electronAPI.readWorkspaceTree(this.electronWorkspacePath);
          if (tree && Array.isArray(tree.entries) && Array.isArray(tree.folderPaths)) {
            diskTreeSucceeded = true;
            for (const fp of tree.folderPaths) {
              addFolderChain(fp);
            }
            for (const entry of tree.entries) {
              if (!entry?.fileName) continue;
              const cleanFp = normalizeDriveRelativePath(entry.folderPath);
              if (isIgnoredDriveSyncPath(cleanFp) || isIgnoredDriveSyncFileName(entry.fileName)) {
                continue;
              }
              const relPath = getEffectiveNoteRelativePath(cleanFp, entry.fileName);
              const lowerKey = normalizeDrivePathKey(relPath);
              diskEntriesByRelLower.set(lowerKey, entry);

              if (!existingNoteKeysLower.has(lowerKey)) {
                existingNoteKeysLower.add(lowerKey);
                const lname = entry.fileName.toLowerCase();
                const dotIdx = lname.lastIndexOf(".");
                const ext = dotIdx >= 0 ? lname.slice(dotIdx) : "";
                const isBin =
                  entry.fileType === "image" ||
                  entry.fileType === "binary" ||
                  BINARY_IMAGE_EXT_SET.has(ext);

                const newId = crypto.randomUUID();
                if (isBin) {
                  diskDiscoveredBinaryNotes.push({
                    id: newId,
                    title: entry.fileName,
                    content: "",
                    fileName: entry.fileName,
                    folderPath: cleanFp || undefined,
                    fileType:
                      entry.fileType === "image" ||
                      /\.(png|jpe?g|gif|webp|svg|bmp|ico|tiff?|avif)$/i.test(ext)
                        ? "image"
                        : "binary",
                    createdAt: entry.createdAt || Date.now(),
                    updatedAt: entry.updatedAt || Date.now(),
                    ...(entry.fullPath ? ({ fullPath: entry.fullPath } as any) : {}),
                  });
                } else {
                  const allowedFormats = new Set(["plain", "markdown", "html", "css", "javascript", "js", "canvas"]);
                  const resolvedFormat: Note["contentFormat"] =
                    typeof entry.contentFormat === "string" && allowedFormats.has(entry.contentFormat)
                      ? (entry.contentFormat as Note["contentFormat"])
                      : "markdown";
                  diskDiscoveredTextNotes.push({
                    id: newId,
                    title: entry.fileName.replace(/\.[^.]+$/, "") || entry.fileName,
                    content: typeof entry.content === "string" ? entry.content : "",
                    fileName: entry.fileName,
                    folderPath: cleanFp || undefined,
                    contentFormat: resolvedFormat,
                    createdAt: entry.createdAt || Date.now(),
                    updatedAt: entry.updatedAt || Date.now(),
                  });
                }
              }
            }
          } else {
            diskScanFailed = true;
          }
        } catch {
          diskScanFailed = true;
        }
      }

      // 1.5 Pull newly added remote files/folders AND in-place remote edits from Google Drive when requested
      const pulledNotes: Note[] = [];
      const remoteUpdatedNotesById = new Map<string, Note>();
      const remoteUpdatedNoteIds = new Set<string>();
      const pulledRelPathsLower = new Set<string>();
      const pulledBaselineEntriesByRelLower: Record<string, SyncedFileBaselineEntry> = {};
      const pulledFolderIdsByRelLower: Record<string, string> = {};
      const protectedRemoteFilePaths = new Set<string>();
      const remoteMetaByRelLower = new Map<string, DriveFileItem & { folderPath?: string }>();
      let pullHadErrors = false;
      const previousBaseline = shouldPullRemote ? this.loadSyncedBaseline() : null;
      const pulledAttachmentNames: string[] = [];

      if (shouldPullRemote) {
        this.isPullingRemote = true;
        try {
        const localFoldersLower = new Set<string>(
          Array.from(allFolderPaths).map((fp) => normalizeDrivePathKey(fp))
        );
        if (!diskTreeSucceeded) {
          if (folderPaths && Array.isArray(folderPaths)) {
            for (const fp of folderPaths) {
              const norm = normalizeDriveRelativePath(fp);
              if (norm) {
                addFolderChain(norm);
                localFoldersLower.add(normalizeDrivePathKey(norm));
              }
            }
          }
          for (const n of notes) {
            if (!isVirtualOrSystemNote(n) && n.folderPath) {
              const norm = normalizeDriveRelativePath(n.folderPath);
              if (norm) {
                addFolderChain(norm);
                localFoldersLower.add(normalizeDrivePathKey(norm));
              }
            }
          }
        }

        const localFilesLower = new Set<string>(
          diskTreeSucceeded
            ? Array.from(diskEntriesByRelLower.keys())
            : Array.from(existingNoteKeysLower)
        );
        const localNoteByRelKey = new Map<string, Note>();
        const localNoteByDriveId = new Map<string, Note>();
        const existingMdRelKeys = new Set<string>();

        const registerLocalNoteForPull = (n: Note) => {
          if (isVirtualOrSystemNote(n) || !n.fileName) return;
          const relKey = normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName));
          if (!localNoteByRelKey.has(relKey)) {
            localNoteByRelKey.set(relKey, n);
          }
          const knownDriveId = n.driveFileId || this.noteIdToDriveFileId.get(n.id);
          if (knownDriveId && !localNoteByDriveId.has(knownDriveId)) {
            localNoteByDriveId.set(knownDriveId, n);
          }
          if (/\.(md|markdown)$/i.test(n.fileName)) {
            existingMdRelKeys.add(relKey);
          }
        };
        notes.forEach(registerLocalNoteForPull);
        diskDiscoveredTextNotes.forEach(registerLocalNoteForPull);
        diskDiscoveredBinaryNotes.forEach(registerLocalNoteForPull);

        try {
          const driveTree = await listDriveWorkspaceTree(accessToken, structure.projectId);

          // Register all remote .md files so extensionless text/markdown copies merge into them
          for (const f of driveTree.files) {
            if (f.name && /\.(md|markdown)$/i.test(f.name) && !isGoogleNativeMimeType(f.mimeType)) {
              const cleanFolder = normalizeDriveRelativePath(f.folderPath);
              existingMdRelKeys.add(normalizeDrivePathKey(getEffectiveNoteRelativePath(cleanFolder, f.name)));
            }
          }

          // Sort remote folders shallowest-first and create any newly added Drive folders locally
          const sortedRemoteFolders = [...driveTree.folders]
            .map((rf) => ({ ...rf, cleanPath: normalizeDriveRelativePath(rf.folderPath) }))
            .filter((rf) => Boolean(rf.cleanPath) && isSafeRemoteFolderPath(rf.cleanPath))
            .sort((a, b) => {
              const depthA = a.cleanPath.split("/").length;
              const depthB = b.cleanPath.split("/").length;
              if (depthA !== depthB) return depthA - depthB;
              return a.cleanPath.localeCompare(b.cleanPath);
            });

          for (const rf of sortedRemoteFolders) {
            const relLower = normalizeDrivePathKey(rf.cleanPath);
            if (localFoldersLower.has(relLower)) {
              pulledFolderIdsByRelLower[relLower] = rf.id;
              continue;
            }
            const wasPreviouslySyncedSameFolder = Boolean(
              previousBaseline && previousBaseline.folders[relLower] === rf.id
            );
            if (!wasPreviouslySyncedSameFolder) {
              try {
                if (this.electronWorkspacePath || this.rootDirHandle) {
                  await this.ensureLocalFolder(rf.cleanPath);
                }
                addFolderChain(rf.cleanPath);
                localFoldersLower.add(relLower);
                pulledFolderIdsByRelLower[relLower] = rf.id;
              } catch (folderErr) {
                pullHadErrors = true;
                addFolderChain(rf.cleanPath);
                console.warn(`Failed creating remote folder ${rf.cleanPath} locally:`, folderErr);
              }
            }
          }

          // Group remote files by effective local path (NFC + lowercase), merging Google Docs / extensionless copies
          // into the same local note path and keeping the newest modified version as winner!
          type RemoteCandidate = {
            file: DriveFileItem & { folderPath?: string };
            spec: ResolvedRemoteFileSpec;
            originalRelPath: string;
            effectiveRelPath: string;
            effectiveRelKey: string;
          };
          const remoteGroups = new Map<string, RemoteCandidate[]>();
          for (const file of driveTree.files) {
            const cleanFolder = normalizeDriveRelativePath(file.folderPath);
            if (!isSafeRemoteSegment(file.name) || !isSafeRemoteFolderPath(cleanFolder)) continue;
            const normalizedFile = { ...file, folderPath: cleanFolder || undefined };
            const originalRelPath = getEffectiveNoteRelativePath(cleanFolder, file.name);
            const spec = resolveRemoteDriveFileSpec(normalizedFile, existingMdRelKeys);

            if (spec.kind === "unsupported") {
              const prevUnsupported = normalizeBaselineFileEntry(
                previousBaseline?.files[normalizeDrivePathKey(originalRelPath)]
              );
              if (!prevUnsupported || prevUnsupported.driveFileId !== file.id) {
                protectedRemoteFilePaths.add(originalRelPath);
                if (cleanFolder) addFolderChain(cleanFolder);
              }
              continue;
            }

            // If this Drive file matches an existing local note by driveFileId in the same folder,
            // map it to that existing local note's exact path so we update in-place instead of duplicating
            let effectiveFileName = spec.localFileName;
            const matchedById = localNoteByDriveId.get(file.id);
            if (
              matchedById?.fileName &&
              normalizeDrivePathKey(matchedById.folderPath) === normalizeDrivePathKey(cleanFolder)
            ) {
              effectiveFileName = matchedById.fileName;
            }

            const effectiveRelPath = getEffectiveNoteRelativePath(cleanFolder, effectiveFileName);
            const effectiveRelKey = normalizeDrivePathKey(effectiveRelPath);
            if (!remoteGroups.has(effectiveRelKey)) remoteGroups.set(effectiveRelKey, []);
            remoteGroups.get(effectiveRelKey)!.push({
              file: normalizedFile,
              spec: { ...spec, localFileName: effectiveFileName },
              originalRelPath,
              effectiveRelPath,
              effectiveRelKey,
            });
          }

          const remoteGroupsList = Array.from(remoteGroups.values());
          const PULL_CHUNK_SIZE = 4;

          const processRemoteGroup = async (group: RemoteCandidate[]) => {
            if (group.length > 1) {
              group.sort((a, b) => new Date(b.file.modifiedTime).getTime() - new Date(a.file.modifiedTime).getTime());
            }
            const winner = group[0];
            const companionRegular = group.find((c) => !c.spec.isGoogleNative);
            const { file, spec, originalRelPath, effectiveRelPath, effectiveRelKey } = winner;
            const remoteMod = new Date(file.modifiedTime).getTime() || 0;
            const prevEntry = normalizeBaselineFileEntry(previousBaseline?.files[effectiveRelKey]);

            // Protect original Google Docs/Sheets/Slides/Shortcut Drive paths from accidental prune
            for (const candidate of group) {
              if (candidate.spec.isGoogleNative && candidate.originalRelPath !== candidate.effectiveRelPath) {
                protectedRemoteFilePaths.add(candidate.originalRelPath);
              }
            }

            if (localFilesLower.has(effectiveRelKey)) {
              const existingLocalNote = localNoteByRelKey.get(effectiveRelKey);
              const diskEntry = diskEntriesByRelLower.get(effectiveRelKey);
              const localUpdatedAt = Math.max(
                Number(diskEntry?.updatedAt) || 0,
                Number(existingLocalNote?.updatedAt) || 0
              );
              const localFileSize =
                Number(diskEntry?.fileSize ?? diskEntry?.size ?? (existingLocalNote as any)?.fileSize) || 0;
              const remoteFileSize = Number(file.size) || 0;
              const localTextContent =
                typeof diskEntry?.content === "string"
                  ? diskEntry.content
                  : existingLocalNote?.content;
              const isTextCandidate =
                spec.kind === "direct-text" || spec.kind === "google-export-text";

              // Determine if Google Drive has a genuine edit that should update the existing local file IN PLACE.
              // IMPORTANT: Without a prior baseline, Drive's modifiedTime is simply the original upload time
              // (which is naturally later than disk mtime), so we NEVER re-download existing local files blindly!
              let shouldPullUpdate = false;
              let localChanged = false;
              if (prevEntry) {
                const remoteChanged =
                  file.id !== prevEntry.driveFileId ||
                  (prevEntry.remoteModifiedTime !== undefined && remoteMod > prevEntry.remoteModifiedTime + 2000);
                localChanged =
                  isTextCandidate && prevEntry.contentHash && typeof localTextContent === "string"
                    ? hashTextContent(localTextContent) !== prevEntry.contentHash
                    : prevEntry.localUpdatedAt !== undefined
                      ? localUpdatedAt > prevEntry.localUpdatedAt + 2000
                      : false;
                if (isTextCandidate) {
                  shouldPullUpdate = remoteChanged && (!localChanged || remoteMod > localUpdatedAt + 2000);
                } else {
                  const binaryLikelyChanged =
                    file.id !== prevEntry.driveFileId ||
                    (localFileSize > 0 && remoteFileSize > 0 && localFileSize !== remoteFileSize);
                  shouldPullUpdate = remoteChanged && binaryLikelyChanged && !localChanged;
                }
              } else if (isTextCandidate) {
                const syncedAt = Number(existingLocalNote?.driveSyncedAt) || 0;
                const companionMod = companionRegular
                  ? (new Date(companionRegular.file.modifiedTime).getTime() || 0)
                  : 0;
                if (syncedAt > 0 && remoteMod > syncedAt + 2000) {
                  shouldPullUpdate = true;
                } else if (spec.isGoogleNative && companionRegular && remoteMod > companionMod + 2000) {
                  shouldPullUpdate = true;
                }
              }

              if (shouldPullUpdate) {
                try {
                  const targetLocalNote: Note | undefined = existingLocalNote
                    ? {
                        ...existingLocalNote,
                        ...(typeof localTextContent === "string" ? { content: localTextContent } : {}),
                        ...(companionRegular && spec.isGoogleNative
                          ? { driveFileId: companionRegular.file.id }
                          : {}),
                      }
                    : undefined;
                  const { note: updatedNote, contentChanged } = await this.downloadRemoteDriveFileToNote(
                    accessToken,
                    file,
                    spec,
                    targetLocalNote
                  );
                  if (contentChanged) {
                    if (existingLocalNote) {
                      remoteUpdatedNotesById.set(existingLocalNote.id, updatedNote);
                      remoteUpdatedNoteIds.add(existingLocalNote.id);
                    } else {
                      pulledNotes.push(updatedNote);
                    }
                  }
                  if (spec.isGoogleNative) {
                    protectedRemoteFilePaths.add(originalRelPath);
                  }
                  // Skip re-uploading unless a Google Doc edit needs to also update an older Drive `.md` companion
                  if (!(spec.isGoogleNative && companionRegular && contentChanged)) {
                    pulledRelPathsLower.add(effectiveRelKey);
                  }
                  pulledBaselineEntriesByRelLower[effectiveRelKey] = {
                    driveFileId: file.id,
                    remoteModifiedTime: remoteMod,
                    localUpdatedAt: updatedNote.updatedAt,
                    contentHash: isTextCandidate ? hashTextContent(updatedNote.content || "") : undefined,
                    isGoogleNative: spec.isGoogleNative || undefined,
                    originalDriveRelPath: spec.isGoogleNative ? originalRelPath : undefined,
                  };
                  remoteMetaByRelLower.set(effectiveRelKey, companionRegular?.file || file);
                } catch (updateErr) {
                  pullHadErrors = true;
                  protectedRemoteFilePaths.add(originalRelPath);
                  protectedRemoteFilePaths.add(effectiveRelPath);
                  console.warn(`Failed pulling remote update for ${effectiveRelPath}:`, updateErr);
                }
              } else {
                const keptRemote = companionRegular?.file || file;
                const keptRemoteMod = new Date(keptRemote.modifiedTime).getTime() || remoteMod;
                remoteMetaByRelLower.set(effectiveRelKey, keptRemote);
                if (spec.isGoogleNative) {
                  protectedRemoteFilePaths.add(originalRelPath);
                }
                // Skip redundantly re-uploading files that already exist unchanged on Google Drive
                const skipRedundantUpload =
                  !spec.isGoogleNative &&
                  (
                    (Boolean(prevEntry) && !localChanged) ||
                    (!isTextCandidate && (localFileSize === 0 || remoteFileSize === 0 || localFileSize === remoteFileSize))
                  );
                if (skipRedundantUpload) {
                  pulledRelPathsLower.add(effectiveRelKey);
                  protectedRemoteFilePaths.add(effectiveRelPath);
                }
                pulledBaselineEntriesByRelLower[effectiveRelKey] = {
                  driveFileId: keptRemote.id,
                  remoteModifiedTime: keptRemoteMod,
                  localUpdatedAt,
                  contentHash:
                    isTextCandidate && typeof localTextContent === "string"
                      ? hashTextContent(localTextContent)
                      : undefined,
                  isGoogleNative: spec.isGoogleNative || undefined,
                  originalDriveRelPath: spec.isGoogleNative ? originalRelPath : undefined,
                };
              }
              return;
            }

            // File exists on Drive, NOT locally: download unless it was previously synced (same Drive ID) & deleted locally
            const wasPreviouslySyncedSameFile = Boolean(
              prevEntry &&
                (prevEntry.driveFileId === file.id ||
                  (companionRegular && prevEntry.driveFileId === companionRegular.file.id))
            );
            if (!wasPreviouslySyncedSameFile) {
              try {
                const { note: downloadedNote } = await this.downloadRemoteDriveFileToNote(accessToken, file, spec);
                pulledNotes.push(downloadedNote);
                pulledRelPathsLower.add(effectiveRelKey);
                pulledBaselineEntriesByRelLower[effectiveRelKey] = {
                  driveFileId: file.id,
                  remoteModifiedTime: remoteMod,
                  localUpdatedAt: downloadedNote.updatedAt,
                  contentHash: !downloadedNote.fileType ? hashTextContent(downloadedNote.content || "") : undefined,
                  isGoogleNative: spec.isGoogleNative || undefined,
                  originalDriveRelPath: spec.isGoogleNative ? originalRelPath : undefined,
                };
                localFilesLower.add(effectiveRelKey);
                if (spec.isGoogleNative) {
                  protectedRemoteFilePaths.add(originalRelPath);
                }
                if (file.folderPath) {
                  addFolderChain(file.folderPath);
                  localFoldersLower.add(normalizeDrivePathKey(file.folderPath));
                }
              } catch (dlErr) {
                pullHadErrors = true;
                protectedRemoteFilePaths.add(originalRelPath);
                protectedRemoteFilePaths.add(effectiveRelPath);
                if (file.folderPath) addFolderChain(file.folderPath);
                console.warn(`Failed downloading new Drive file ${effectiveRelPath}:`, dlErr);
              }
            }
          };

          for (let i = 0; i < remoteGroupsList.length; i += PULL_CHUNK_SIZE) {
            const batch = remoteGroupsList.slice(i, i + PULL_CHUNK_SIZE);
            await Promise.all(batch.map((group) => processRemoteGroup(group)));
          }
        } catch (pullErr) {
          pullHadErrors = true;
          console.warn("Failed pulling remote workspace additions from Google Drive:", pullErr);
        }

        // Pull newly added attachments from Drive attachments/ before local->Drive attachment reconciliation
        if (structure.attachmentsId && (this.rootDirHandle || this.electronWorkspacePath)) {
          const pullAttachRes = await syncDriveAttachmentsToLocal(
            accessToken,
            structure.attachmentsId,
            this.rootDirHandle,
            this.electronWorkspacePath,
            { skipAttachmentIdsByLowerName: previousBaseline?.attachments }
          );
          if (pullAttachRes.hadErrors) {
            pullHadErrors = true;
          }
          pulledAttachmentNames.push(...pullAttachRes.downloadedNames);
        }
        } finally {
          this.isPullingRemote = false;
        }
      }

      // 2. Sync & reconcile local attachments/ folder with Drive attachments/ (awaited!)
      let attachmentsSyncOk = true;
      let syncedAttachmentsBaseline: Record<string, string> = {};
      if (structure.attachmentsId) {
        const attachRes = await syncLocalAttachmentsToDrive(
          accessToken,
          structure.attachmentsId,
          this.rootDirHandle,
          this.electronWorkspacePath,
          {
            pruneRemote: shouldPrune && !pullHadErrors,
            protectedLowerNames: pulledAttachmentNames,
          }
        );
        attachmentsSyncOk = attachRes.success;
        syncedAttachmentsBaseline = attachRes.syncedAttachmentsByLowerName;
      }

      // 3. Sync all local workspace subfolders and media files directly from disk to Google Drive
      const mediaSyncResult = await syncWorkspaceMediaAndFoldersToDrive(
        accessToken,
        structure.projectId,
        this.electronWorkspacePath,
        this.rootDirHandle,
        {
          skipUploadRelPathsLower: pulledRelPathsLower.size > 0 ? pulledRelPathsLower : undefined,
          knownFolderIdsByRelLower:
            Object.keys(pulledFolderIdsByRelLower).length > 0 ? pulledFolderIdsByRelLower : undefined,
        }
      );

      for (const fp of mediaSyncResult.folders) {
        addFolderChain(fp);
      }

      // If not backed by a live disk tree scan (e.g. cloud-only workspace or tests without disk),
      // include explicit folderPaths and note folderPaths
      const hasLiveDiskFolders = diskTreeSucceeded || mediaSyncResult.scanned;
      if (!hasLiveDiskFolders) {
        if (folderPaths && Array.isArray(folderPaths)) {
          for (const fp of folderPaths) {
            addFolderChain(fp);
          }
        }
        notes.forEach((n) => {
          if (!isVirtualOrSystemNote(n) && n.folderPath) {
            addFolderChain(n.folderPath);
          }
        });
      }

      // Ensure all folder paths exist on Google Drive (shallowest first)
      const sortedFolderPaths = Array.from(allFolderPaths).sort((a, b) => {
        const depthA = a.split("/").length;
        const depthB = b.split("/").length;
        if (depthA !== depthB) return depthA - depthB;
        return a.localeCompare(b);
      });

      const syncedFoldersBaseline: Record<string, string> = {
        ...pulledFolderIdsByRelLower,
        ...(mediaSyncResult.folderIdsByRelLower || {}),
      };
      let folderSyncFailures = 0;
      for (const fp of sortedFolderPaths) {
        const fpKey = normalizeDrivePathKey(fp);
        if (syncedFoldersBaseline[fpKey]) {
          continue;
        }
        try {
          const folderId = await ensureDriveFolderPath(accessToken, structure.projectId, fp);
          syncedFoldersBaseline[fpKey] = folderId;
        } catch (err) {
          folderSyncFailures++;
          console.warn(`Failed ensuring Drive folder path ${fp}:`, err);
        }
      }

      // 4. Sync portable metadata files in .luno/ (workspace.json, favorites.json) to Google Drive
      if (structure.lunoMetaId) {
        await syncLocalLunoMetaToDrive(
          accessToken,
          structure.lunoMetaId,
          this.electronWorkspacePath,
          this.rootDirHandle
        );
      }

      // Build live disk file allowlist when a live disk scan succeeded, so deleted files aren't re-uploaded
      const liveDiskFilesLower: Set<string> | null =
        diskTreeSucceeded || mediaSyncResult.scanned
          ? new Set<string>([
              ...Array.from(diskEntriesByRelLower.keys()),
              ...mediaSyncResult.allFiles.map((p) => normalizeDrivePathKey(p)),
            ])
          : null;

      const survivingNotes = notes.filter((n) => {
        if (isVirtualOrSystemNote(n)) return false;
        if (isIgnoredDriveSyncPath(n.folderPath) || (n.fileName && isIgnoredDriveSyncFileName(n.fileName))) {
          return false;
        }
        if (liveDiskFilesLower && n.fileName) {
          const relLower = normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName));
          return liveDiskFilesLower.has(relLower);
        }
        return true;
      });

      const updatedNotesMap = new Map<string, Note>();
      survivingNotes.forEach((n) => {
        const remoteUpdated = remoteUpdatedNotesById.get(n.id);
        const clone = remoteUpdated ? { ...remoteUpdated } : { ...n };
        if (clone.fileName) {
          const relLower = normalizeDrivePathKey(getEffectiveNoteRelativePath(clone.folderPath, clone.fileName));
          const remoteMeta = remoteMetaByRelLower.get(relLower);
          if (remoteMeta) {
            if (!clone.driveFileId && !isGoogleNativeMimeType(remoteMeta.mimeType)) {
              clone.driveFileId = remoteMeta.id;
              this.noteIdToDriveFileId.set(clone.id, remoteMeta.id);
            }
            const shareInfo = getDriveItemPublicShareInfo(remoteMeta);
            if (shareInfo.hasAuthoritativePermissions) {
              clone.isShared = shareInfo.isDirectlyShared;
              clone.driveShareLink = shareInfo.isDirectlyShared ? shareInfo.shareLink : undefined;
            }
          }
        }
        updatedNotesMap.set(clone.id, clone);
      });
      for (const pulled of pulledNotes) {
        updatedNotesMap.set(pulled.id, pulled);
      }

      // Separate text notes vs binary/image files (skip freshly pulled files so we don't re-upload them)
      const textNotes = [
        ...survivingNotes
          .map((n) => updatedNotesMap.get(n.id) || n)
          .filter((n) => {
            if (isVirtualOrSystemNote(n) || isBinaryOrMediaNote(n)) return false;
            const fp = normalizeDrivePathKey(n.folderPath);
            if (fp === "attachments" || fp.startsWith("attachments/") || fp === ".luno" || fp.startsWith(".luno/")) {
              return false;
            }
            if (n.fileName) {
              const relLower = normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName));
              if (pulledRelPathsLower.has(relLower)) return false;
            }
            return true;
          }),
        ...diskDiscoveredTextNotes.filter((n) => {
          if (!n.fileName) return true;
          const relLower = normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName));
          return !pulledRelPathsLower.has(relLower);
        }),
      ];

      // Avoid double-uploading workspace disk binaries that were already uploaded in step 3 above,
      // while still uploading any non-text binary files whose extension wasn't covered by mediaSyncResult.
      const uploadedMediaLowerSet = new Set(
        mediaSyncResult.uploadedMediaFiles.map((p) => normalizeDrivePathKey(p))
      );
      const binaryNotes = [
        ...survivingNotes.filter((n) => {
          if (isVirtualOrSystemNote(n)) return false;
          const fp = normalizeDrivePathKey(n.folderPath);
          if (fp === "attachments" || fp.startsWith("attachments/")) {
            return !(this.electronWorkspacePath || this.rootDirHandle);
          }
          if (!isBinaryOrMediaNote(n)) return false;
          if (!n.fileName) return false;
          const relLower = normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName));
          return !uploadedMediaLowerSet.has(relLower) && !pulledRelPathsLower.has(relLower);
        }),
        ...diskDiscoveredBinaryNotes.filter((n) => {
          if (!n.fileName) return false;
          const relLower = normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName));
          return !uploadedMediaLowerSet.has(relLower) && !pulledRelPathsLower.has(relLower);
        }),
      ];

      const failedTextNotes: Note[] = [];
      const failedBinaryNotes: Note[] = [];
      let persistentFailures = 0;
      let lastSyncError: string | undefined;

      const syncedFilesBaseline: Record<string, SyncedFileBaselineEntry> = {
        ...pulledBaselineEntriesByRelLower,
      };
      for (const [relKey, mediaDriveId] of Object.entries(mediaSyncResult.uploadedMediaIdsByRelLower || {})) {
        const normKey = normalizeDrivePathKey(relKey);
        if (!syncedFilesBaseline[normKey]) {
          syncedFilesBaseline[normKey] = { driveFileId: mediaDriveId };
        }
      }
      const expectedFilePaths = new Set<string>();
      for (const pulled of pulledNotes) {
        if (pulled.fileName) {
          expectedFilePaths.add(getEffectiveNoteRelativePath(pulled.folderPath, pulled.fileName));
        }
      }
      for (const updated of remoteUpdatedNotesById.values()) {
        if (updated.fileName) {
          expectedFilePaths.add(getEffectiveNoteRelativePath(updated.folderPath, updated.fileName));
        }
      }
      for (const p of protectedRemoteFilePaths) {
        expectedFilePaths.add(p);
      }
      for (const p of mediaSyncResult.uploadedMediaFiles) {
        const norm = normalizeDriveRelativePath(p);
        if (norm) expectedFilePaths.add(norm);
      }
      for (const p of mediaSyncResult.allFiles) {
        const norm = normalizeDriveRelativePath(p);
        if (norm) expectedFilePaths.add(norm);
      }

      // 5. Process parallel chunks of text notes
      const CHUNK_SIZE = 4;
      for (let i = 0; i < textNotes.length; i += CHUNK_SIZE) {
        const chunk = textNotes.slice(i, i + CHUNK_SIZE);
        await Promise.all(
          chunk.map(async (note) => {
            try {
              const fileName = note.fileName || `${note.title.trim() || "Untitled"}.md`;
              const targetFolderPath = getFullDriveFolderPath(note);
              const targetDriveId = note.driveFileId || this.noteIdToDriveFileId.get(note.id);

              const contentToUpload = (note.isLocked && note.encryptedContent)
                ? note.encryptedContent
                : note.content;

              const uploaded = await uploadDriveNoteFile(
                accessToken,
                structure.projectId,
                fileName,
                contentToUpload,
                targetDriveId,
                targetFolderPath
              );

              const remoteTime = new Date(uploaded.modifiedTime).getTime();
              this.noteIdToDriveFileId.set(note.id, uploaded.id);
              const uploadedRelPath = getEffectiveNoteRelativePath(targetFolderPath, uploaded.name);
              expectedFilePaths.add(uploadedRelPath);
              syncedFilesBaseline[normalizeDrivePathKey(uploadedRelPath)] = {
                driveFileId: uploaded.id,
                remoteModifiedTime: remoteTime,
                localUpdatedAt: note.updatedAt || Date.now(),
                contentHash: hashTextContent(contentToUpload || ""),
              };
              if (targetFolderPath) addFolderChain(targetFolderPath);

              const updated = updatedNotesMap.get(note.id);
              if (updated) {
                updated.fileName = uploaded.name;
                updated.driveFileId = uploaded.id;
                updated.driveSyncedAt = remoteTime;
              }
            } catch (err) {
              console.warn(`Failed to sync note ${note.id}, will retry:`, err);
              failedTextNotes.push(note);
            }
          })
        );
        if (i + CHUNK_SIZE < textNotes.length) {
          await new Promise((r) => setTimeout(r, 200));
        }
      }

      // Retry any failed text notes sequentially
      for (const note of failedTextNotes) {
        try {
          const fileName = note.fileName || `${note.title.trim() || "Untitled"}.md`;
          const targetFolderPath = getFullDriveFolderPath(note);
          const targetDriveId = note.driveFileId || this.noteIdToDriveFileId.get(note.id);
          const retryContentToUpload = (note.isLocked && note.encryptedContent)
            ? note.encryptedContent
            : note.content;

          const uploaded = await uploadDriveNoteFile(
            accessToken,
            structure.projectId,
            fileName,
            retryContentToUpload,
            targetDriveId,
            targetFolderPath
          );

          const remoteTime = new Date(uploaded.modifiedTime).getTime();
          this.noteIdToDriveFileId.set(note.id, uploaded.id);
          const uploadedRelPath = getEffectiveNoteRelativePath(targetFolderPath, uploaded.name);
          expectedFilePaths.add(uploadedRelPath);
          syncedFilesBaseline[normalizeDrivePathKey(uploadedRelPath)] = {
            driveFileId: uploaded.id,
            remoteModifiedTime: remoteTime,
            localUpdatedAt: note.updatedAt || Date.now(),
            contentHash: hashTextContent(retryContentToUpload || ""),
          };
          if (targetFolderPath) addFolderChain(targetFolderPath);

          const updated = updatedNotesMap.get(note.id);
          if (updated) {
            updated.fileName = uploaded.name;
            updated.driveFileId = uploaded.id;
            updated.driveSyncedAt = remoteTime;
          }
        } catch (retryErr: any) {
          persistentFailures++;
          lastSyncError = retryErr?.message || lastSyncError;
          console.error(`Persistent failure syncing note ${note.id}:`, retryErr);
        }
      }

      // 6. Process remaining binary and image notes not already uploaded by disk scan
      const BINARY_CHUNK_SIZE = 3;
      for (let i = 0; i < binaryNotes.length; i += BINARY_CHUNK_SIZE) {
        const chunk = binaryNotes.slice(i, i + BINARY_CHUNK_SIZE);
        await Promise.all(
          chunk.map(async (note) => {
            try {
              if (!note.fileName) return;
              let targetFolderId = structure.projectId;
              const fp = normalizeDriveRelativePath(note.folderPath);
              const isInAttachments = fp.toLowerCase() === "attachments" || fp.toLowerCase().startsWith("attachments/");
              if (isInAttachments) {
                targetFolderId = structure.attachmentsId;
              } else if (fp) {
                targetFolderId = await ensureDriveFolderPath(accessToken, structure.projectId, fp);
              }

              let fileData: File | Blob | ArrayBuffer | Uint8Array | string = note.content;

              // 1. Electron Desktop: read on-demand if empty
              if ((!fileData || fileData === "") && this.electronWorkspacePath && electronAPI?.readFileBase64) {
                const exactPath = (note as any).fullPath || (fp
                  ? `${this.electronWorkspacePath}/${fp}/${note.fileName}`
                  : `${this.electronWorkspacePath}/${note.fileName}`);
                const b64 = await electronAPI.readFileBase64(exactPath);
                if (b64) {
                  fileData = b64;
                }
              }

              // 2. Web File System Access API: read on-demand if empty
              if ((!fileData || fileData === "") && this.rootDirHandle) {
                try {
                  let dirHandle = this.rootDirHandle;
                  if (fp) {
                    const parts = fp.split("/").filter(Boolean);
                    for (const p of parts) {
                      dirHandle = await dirHandle.getDirectoryHandle(p, { create: false });
                    }
                  }
                  const fileHandle = await dirHandle.getFileHandle(note.fileName, { create: false });
                  const file = await fileHandle.getFile();
                  fileData = file;
                } catch (readErr) {
                  console.warn(`Could not read Web FS binary ${note.fileName}:`, readErr);
                }
              }

              if (!fileData) {
                if (!isInAttachments) {
                  expectedFilePaths.add(getEffectiveNoteRelativePath(fp, note.fileName));
                }
                return;
              }

              const targetDriveId = note.driveFileId || this.noteIdToDriveFileId.get(note.id);
              const uploaded = await uploadDriveAttachmentFile(
                accessToken,
                targetFolderId,
                fileData,
                note.fileName,
                targetDriveId
              );

              const remoteTime = new Date(uploaded.modifiedTime).getTime();
              this.noteIdToDriveFileId.set(note.id, uploaded.id);
              if (!isInAttachments) {
                const uploadedRelPath = getEffectiveNoteRelativePath(fp, uploaded.name);
                expectedFilePaths.add(uploadedRelPath);
                syncedFilesBaseline[normalizeDrivePathKey(uploadedRelPath)] = {
                  driveFileId: uploaded.id,
                  remoteModifiedTime: remoteTime,
                  localUpdatedAt: note.updatedAt || Date.now(),
                };
                if (fp) addFolderChain(fp);
              }

              const updated = updatedNotesMap.get(note.id);
              if (updated) {
                updated.driveFileId = uploaded.id;
                updated.driveSyncedAt = remoteTime;
              }
            } catch (err) {
              console.warn(`Failed to sync binary file ${note.fileName}, will retry:`, err);
              failedBinaryNotes.push(note);
            }
          })
        );
        if (i + BINARY_CHUNK_SIZE < binaryNotes.length) {
          await new Promise((r) => setTimeout(r, 200));
        }
      }

      // Retry any failed binary notes sequentially
      for (const note of failedBinaryNotes) {
        try {
          if (!note.fileName) continue;
          let targetFolderId = structure.projectId;
          const fp = normalizeDriveRelativePath(note.folderPath);
          const isInAttachments = fp.toLowerCase() === "attachments" || fp.toLowerCase().startsWith("attachments/");
          if (isInAttachments) {
            targetFolderId = structure.attachmentsId;
          } else if (fp) {
            targetFolderId = await ensureDriveFolderPath(accessToken, structure.projectId, fp);
          }

          let fileData: File | Blob | ArrayBuffer | Uint8Array | string = note.content;
          if ((!fileData || fileData === "") && this.electronWorkspacePath && electronAPI?.readFileBase64) {
            const exactPath = (note as any).fullPath || (fp
              ? `${this.electronWorkspacePath}/${fp}/${note.fileName}`
              : `${this.electronWorkspacePath}/${note.fileName}`);
            const b64 = await electronAPI.readFileBase64(exactPath);
            if (b64) fileData = b64;
          }

          if (!fileData) {
            if (!isInAttachments) {
              expectedFilePaths.add(getEffectiveNoteRelativePath(fp, note.fileName));
            }
            continue;
          }

          const targetDriveId = note.driveFileId || this.noteIdToDriveFileId.get(note.id);
          const uploaded = await uploadDriveAttachmentFile(
            accessToken,
            targetFolderId,
            fileData,
            note.fileName,
            targetDriveId
          );

          const remoteTime = new Date(uploaded.modifiedTime).getTime();
          this.noteIdToDriveFileId.set(note.id, uploaded.id);
          if (!isInAttachments) {
            const uploadedRelPath = getEffectiveNoteRelativePath(fp, uploaded.name);
            expectedFilePaths.add(uploadedRelPath);
            syncedFilesBaseline[normalizeDrivePathKey(uploadedRelPath)] = {
              driveFileId: uploaded.id,
              remoteModifiedTime: remoteTime,
              localUpdatedAt: note.updatedAt || Date.now(),
            };
            if (fp) addFolderChain(fp);
          }

          const updated = updatedNotesMap.get(note.id);
          if (updated) {
            updated.driveFileId = uploaded.id;
            updated.driveSyncedAt = remoteTime;
          }
        } catch (retryErr: any) {
          persistentFailures++;
          lastSyncError = retryErr?.message || lastSyncError;
          console.error(`Persistent failure syncing binary file ${note.fileName}:`, retryErr);
        }
      }

      // 7. Reconcile remote Google Drive workspace folder to strictly mirror the local workspace
      // Safety guards: ONLY prune when all uploads/folder/pull ops succeeded and any disk scan was reliable
      const isDiskBacked = Boolean(this.electronWorkspacePath || this.rootDirHandle);
      const hasReliableDiskScan = !isDiskBacked || (!diskScanFailed && (diskTreeSucceeded || mediaSyncResult.scanned));
      const canPruneRemote =
        shouldPrune &&
        !pullHadErrors &&
        persistentFailures === 0 &&
        folderSyncFailures === 0 &&
        !mediaSyncResult.hadErrors &&
        hasReliableDiskScan &&
        (typeof navigator === "undefined" || navigator.onLine);

      if (canPruneRemote) {
        try {
          await reconcileDriveWorkspace(accessToken, structure.projectId, {
            folderPaths: allFolderPaths,
            filePaths: expectedFilePaths,
          });
        } catch (reconcileErr: any) {
          persistentFailures++;
          lastSyncError = reconcileErr?.message || lastSyncError;
          console.error("Failed reconciling Google Drive workspace mirror:", reconcileErr);
        }
      } else if (diskScanFailed || mediaSyncResult.hadErrors || folderSyncFailures > 0 || !attachmentsSyncOk) {
        if (diskScanFailed) {
          persistentFailures++;
          lastSyncError = lastSyncError || "Failed reading local workspace during sync";
        }
      }

      if (options?.onFoldersUpdated) {
        options.onFoldersUpdated(sortedFolderPaths);
      }

      const updatedList = Array.from(updatedNotesMap.values());
      if (onNotesUpdated) {
        onNotesUpdated(
          updatedList,
          remoteUpdatedNoteIds.size > 0 ? { remoteUpdatedNoteIds } : undefined
        );
      }

      // Persist baseline for all successfully synced files/folders (even if an unrelated item failed)
      // so already-synced items are never re-downloaded or re-uploaded on subsequent runs.
      if (!diskScanFailed) {
        const mergedBaselineFiles: Record<string, SyncedFileBaselineEntry | string> = {
          ...(previousBaseline?.files || {}),
          ...syncedFilesBaseline,
        };
        for (const n of updatedList) {
          if (n.fileName && n.driveFileId) {
            const relLower = normalizeDrivePathKey(getEffectiveNoteRelativePath(n.folderPath, n.fileName));
            if (!mergedBaselineFiles[relLower]) {
              mergedBaselineFiles[relLower] = {
                driveFileId: n.driveFileId,
                remoteModifiedTime: n.driveSyncedAt,
                localUpdatedAt: n.updatedAt,
                contentHash: !n.fileType ? hashTextContent(n.content || "") : undefined,
              };
            }
          }
        }
        // When a clean full reconcile succeeded, drop stale baseline entries no longer in workspace
        const finalBaselineFiles =
          persistentFailures === 0 && !pullHadErrors && folderSyncFailures === 0 && !mediaSyncResult.hadErrors
            ? syncedFilesBaseline
            : mergedBaselineFiles;
        const finalBaselineFolders =
          persistentFailures === 0 && !pullHadErrors && folderSyncFailures === 0 && !mediaSyncResult.hadErrors
            ? syncedFoldersBaseline
            : { ...(previousBaseline?.folders || {}), ...syncedFoldersBaseline };
        const finalBaselineAttachments =
          attachmentsSyncOk
            ? syncedAttachmentsBaseline
            : { ...(previousBaseline?.attachments || {}), ...syncedAttachmentsBaseline };
        if (
          Object.keys(finalBaselineFiles).length > 0 ||
          Object.keys(finalBaselineFolders).length > 0 ||
          Object.keys(finalBaselineAttachments).length > 0
        ) {
          this.saveSyncedBaseline({
            files: finalBaselineFiles,
            folders: finalBaselineFolders,
            attachments: finalBaselineAttachments,
            updatedAt: Date.now(),
          });
        }
      }

      if (persistentFailures > 0 || pullHadErrors) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          this.updateState({
            status: "offline",
            errorMessage: undefined,
          });
          return { status: "offline" };
        }
        const errorMessage = lastSyncError || "Failed to sync notes with Google Drive";
        this.updateState({
          status: "error",
          errorMessage,
        });
        return { status: "error", errorMessage };
      }

      const currentProfile = getStoredUserProfile();
      this.updateState({
        status: "synced",
        lastSyncedAt: Date.now(),
        conflict: null,
        errorMessage: undefined,
        userProfile: currentProfile || this.state.userProfile,
      });
      return { status: "synced" };
    } catch (err: any) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        this.updateState({
          status: "offline",
          errorMessage: undefined,
        });
        return { status: "offline" };
      }
      const errorMessage = err?.message || "Failed to sync notes to Google Drive";
      this.updateState({
        status: "error",
        errorMessage,
      });
      return { status: "error", errorMessage };
    } finally {
      this.isPullingRemote = false;
      this.isFullSyncing = false;
      if (this.pendingFollowUpWorkspaceSync) {
        this.pendingFollowUpWorkspaceSync = false;
        if (!this.isApplyingRemoteChanges()) {
          shouldTriggerFollowUp = true;
        }
      }
      if (shouldTriggerFollowUp) {
        const snapshot = this.workspaceSnapshotProvider?.();
        if (snapshot && snapshot.isWorkspaceReady !== false && snapshot.isAutoSyncEnabled !== false) {
          void this.syncAllNotes(snapshot.notes, snapshot.onNotesUpdated, snapshot.folderPaths, {
            pruneRemote: true,
            pullRemote: true,
            onFoldersUpdated: snapshot.onFoldersUpdated,
          });
        }
      }
    }
  }

  public triggerFullSync(
    notes?: Note[],
    onNotesUpdated?: OnNotesUpdatedCallback,
    folderPaths?: string[],
    options?: SyncAllNotesOptions
  ): Promise<SyncExecutionResult> {
    if (!isGoogleDriveConnected()) {
      return Promise.resolve({ status: "idle" });
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.updateState({ status: "offline", errorMessage: undefined });
      return Promise.resolve({ status: "offline" });
    }
    return this.syncAllNotes(notes || [], onNotesUpdated, folderPaths, options);
  }
}

export const syncEngine = new GoogleDriveSyncEngine();
