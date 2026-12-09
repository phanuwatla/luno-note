import { Note } from "@/hooks/useNotes";
import { isEncryptedNote } from "./noteCrypto";
import { parseFrontmatterAndTags } from "./frontmatter";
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
  uploadDriveNoteFile,
  renameDriveItemExact,
  moveDriveItem,
  trashDriveFile,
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
  BINARY_IMAGE_EXT_SET,
  LunoFolderStructure,
  DriveFileItem,
  ensureDriveFolderPath,
  uploadDriveAttachmentFile,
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
  const cleanFile = fileName.trim();
  return cleanFolder ? `${cleanFolder}/${cleanFile}` : cleanFile;
}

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
  onNotesUpdated?: (updatedNotes: Note[]) => void;
  isAutoSyncEnabled?: boolean;
  isWorkspaceReady?: boolean;
}

export interface SyncAllNotesOptions {
  pruneRemote?: boolean;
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
        void syncDriveAttachmentsToLocal(
          accessToken,
          structure.attachmentsId,
          this.rootDirHandle,
          this.electronWorkspacePath
        );
      }

      const driveTree = await listDriveWorkspaceTree(accessToken, structure.projectId);
      const rawDriveFiles = driveTree.files;
      const importedFolderPaths = Array.from(
        new Set(driveTree.folders.map((f) => normalizeDriveRelativePath(f.folderPath)).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b));

      // Deduplicate drive files by folderPath and fileName (keep newest, trash older duplicates on Drive)
      const driveFilesByPathName = new Map<string, (DriveFileItem & { folderPath?: string })[]>();
      for (const file of rawDriveFiles) {
        const pathKey = `${(file.folderPath || "").toLowerCase()}/${file.name.toLowerCase()}`;
        if (!driveFilesByPathName.has(pathKey)) {
          driveFilesByPathName.set(pathKey, []);
        }
        driveFilesByPathName.get(pathKey)!.push(file);
      }

      const driveFiles: (DriveFileItem & { folderPath?: string })[] = [];
      for (const [, group] of driveFilesByPathName) {
        if (group.length > 1) {
          group.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
          driveFiles.push(group[0]);
          for (let i = 1; i < group.length; i++) {
            void trashDriveFile(accessToken, group[i].id);
          }
        } else {
          driveFiles.push(group[0]);
        }
      }

      const localByDriveId = new Map<string, Note>();
      const localByFileName = new Map<string, Note>();

      existingLocalNotes.forEach((n) => {
        if (n.driveFileId) {
          localByDriveId.set(n.driveFileId, n);
          this.noteIdToDriveFileId.set(n.id, n.driveFileId);
        }
        if (n.fileName) {
          const key = `${(n.folderPath || "").toLowerCase()}/${n.fileName.toLowerCase()}`;
          localByFileName.set(key, n);
        }
      });

      const newOrUpdatedNotes: Note[] = [...existingLocalNotes];
      let hasChanges = false;
      const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico", ".tiff", ".avif"]);
      const BINARY_EXTS = new Set([".mp4", ".webm", ".mp3", ".wav", ".pdf", ".zip", ".tar", ".gz", ".docx", ".xlsx", ".pptx"]);
      const electronAPI = window.electronAPI;

      for (const file of driveFiles) {
        const fileKey = `${(file.folderPath || "").toLowerCase()}/${file.name.toLowerCase()}`;
        const matchingByDriveId = localByDriveId.get(file.id);
        const matchingByName = localByFileName.get(fileKey);
        const matchingNote = matchingByDriveId || matchingByName;

        const remoteTime = new Date(file.modifiedTime).getTime();
        const dotIdx = file.name.lastIndexOf(".");
        const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : "";
        const isImage = IMAGE_EXTS.has(ext);
        const isBinary = BINARY_EXTS.has(ext);

        if (!matchingNote) {
          let content = "";
          let format: "markdown" | "html" | "plain" | "css" | "javascript" | "canvas" = "markdown";

          if (isImage || isBinary) {
            format = "plain";
            content = "";
            // Download binary content to local workspace if available
            try {
              const resMedia = await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`, {
                headers: { Authorization: `Bearer ${accessToken}` },
              });
              if (resMedia.ok) {
                const arrayBuffer = await resMedia.arrayBuffer();
                const bytes = new Uint8Array(arrayBuffer);

                // 1. Electron Desktop
                if (this.electronWorkspacePath && electronAPI?.writeFileBase64) {
                  let binaryStr = "";
                  const CHUNK = 8192;
                  for (let i = 0; i < bytes.length; i += CHUNK) {
                    binaryStr += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
                  }
                  const b64 = btoa(binaryStr);
                  const fullPath = file.folderPath
                    ? `${this.electronWorkspacePath}/${file.folderPath}/${file.name}`
                    : `${this.electronWorkspacePath}/${file.name}`;
                  await electronAPI.writeFileBase64({ fullPath, base64: b64 });
                }

                // 2. Web File System Access
                if (this.rootDirHandle) {
                  let dirHandle = this.rootDirHandle;
                  if (file.folderPath) {
                    const parts = file.folderPath.replace(/\\/g, "/").split("/").filter(Boolean);
                    for (const p of parts) {
                      dirHandle = await dirHandle.getDirectoryHandle(p, { create: true });
                    }
                  }
                  const fileHandle = await dirHandle.getFileHandle(file.name, { create: true });
                  const writable = await fileHandle.createWritable();
                  await writable.write(new Blob([bytes]));
                  await writable.close();
                }
              }
            } catch (dlErr) {
              console.warn(`Failed downloading binary file ${file.name}:`, dlErr);
            }
          } else {
            // Download text/markdown/canvas file
            content = await fetchDriveFileContent(accessToken, file.id);
            format = file.name.endsWith(".canvas") ? "canvas" : file.name.endsWith(".html") || file.name.endsWith(".htm") ? "html" : file.name.endsWith(".css") ? "css" : (file.name.endsWith(".js") || file.name.endsWith(".mjs") || file.name.endsWith(".cjs")) ? "javascript" : file.name.endsWith(".txt") ? "plain" : "markdown";
          }

          const baseName = file.name.replace(/\.(md|txt|html|css|js|mjs|cjs|canvas|png|jpg|jpeg|gif|webp|svg|bmp|ico|pdf|mp4|mp3|zip)$/i, "");
          const newId = crypto.randomUUID();
          this.noteIdToDriveFileId.set(newId, file.id);

          const locked = !isImage && !isBinary && isEncryptedNote(content);
          const parsedMeta = !locked && format === "markdown" && content
            ? parseFrontmatterAndTags(content)
            : null;

          const newNote: Note = {
            id: newId,
            title: baseName,
            content,
            fileName: file.name,
            fileType: isImage ? "image" : isBinary ? "binary" : undefined,
            createdAt: remoteTime,
            updatedAt: remoteTime,
            driveFileId: file.id,
            driveSyncedAt: remoteTime,
            contentFormat: format,
            folderPath: file.folderPath,
            ...(locked ? { isLocked: true, isDecrypted: false, encryptedContent: content } : {}),
            ...(parsedMeta && parsedMeta.allTags.length > 0 ? { tags: parsedMeta.allTags } : {}),
            ...(parsedMeta?.frontmatterData?.icon ? { icon: String(parsedMeta.frontmatterData.icon) } : {}),
            ...(parsedMeta?.frontmatterData?.iconColor ? { iconColor: String(parsedMeta.frontmatterData.iconColor) } : {}),
            ...(parsedMeta?.frontmatterData?.favorite !== undefined ? { isFavorite: Boolean(parsedMeta.frontmatterData.favorite) } : {}),
          };

          newOrUpdatedNotes.push(newNote);
          localByDriveId.set(file.id, newNote);
          localByFileName.set(fileKey, newNote);
          hasChanges = true;
        } else if (!matchingNote.driveFileId || matchingNote.driveFileId !== file.id) {
          // Link local note with Drive file ID without mutating input array element in place
          const updatedNote: Note = {
            ...matchingNote,
            driveFileId: file.id,
            driveSyncedAt: remoteTime,
          };
          const idx = newOrUpdatedNotes.findIndex((n) => n.id === matchingNote.id);
          if (idx >= 0) {
            newOrUpdatedNotes[idx] = updatedNote;
          }
          this.noteIdToDriveFileId.set(matchingNote.id, file.id);
          localByDriveId.set(file.id, updatedNote);
          localByFileName.set(fileKey, updatedNote);
          hasChanges = true;
        }
      }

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

        this.noteIdToDriveFileId.set(targetNote.id, uploaded.id);

        const remoteTime = new Date(uploaded.modifiedTime).getTime();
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
      await ensureDriveFolderPath(accessToken, structure.projectId, cleanPath);
      this.updateState({ status: "synced", lastSyncedAt: Date.now() });
    }, undefined);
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
    onNotesUpdated?: (updatedNotes: Note[]) => void,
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

      await cleanDriveDuplicates(accessToken, structure.projectId);
      clearFolderPathCache();

      // 1. Collect live disk tree (Electron) so manual sync always reflects current disk truth
      const allFolderPaths = new Set<string>();
      const addFolderChain = (rawPath?: string) => {
        const clean = normalizeDriveRelativePath(rawPath);
        if (!clean) return;
        const firstLower = clean.split("/")[0]?.toLowerCase() || "";
        if (firstLower === ".luno" || firstLower === "attachments") return;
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
          .map((n) => getEffectiveNoteRelativePath(n.folderPath, n.fileName!).toLowerCase())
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
              const relPath = getEffectiveNoteRelativePath(cleanFp, entry.fileName);
              const lowerKey = relPath.toLowerCase();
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

      // 2. Sync & reconcile local attachments/ folder with Drive attachments/ (awaited!)
      let attachmentsSyncOk = true;
      if (structure.attachmentsId) {
        const attachRes = await syncLocalAttachmentsToDrive(
          accessToken,
          structure.attachmentsId,
          this.rootDirHandle,
          this.electronWorkspacePath,
          { pruneRemote: shouldPrune }
        );
        attachmentsSyncOk = attachRes.success;
      }

      // 3. Sync all local workspace subfolders and media files directly from disk to Google Drive
      const mediaSyncResult = await syncWorkspaceMediaAndFoldersToDrive(
        accessToken,
        structure.projectId,
        this.electronWorkspacePath,
        this.rootDirHandle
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

      let folderSyncFailures = 0;
      for (const fp of sortedFolderPaths) {
        try {
          await ensureDriveFolderPath(accessToken, structure.projectId, fp);
          await new Promise((r) => setTimeout(r, 60));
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
              ...mediaSyncResult.allFiles.map((p) => normalizeDriveRelativePath(p).toLowerCase()),
            ])
          : null;

      const survivingNotes = notes.filter((n) => {
        if (isVirtualOrSystemNote(n)) return false;
        if (liveDiskFilesLower && n.fileName) {
          const relLower = getEffectiveNoteRelativePath(n.folderPath, n.fileName).toLowerCase();
          return liveDiskFilesLower.has(relLower);
        }
        return true;
      });

      const updatedNotesMap = new Map<string, Note>();
      survivingNotes.forEach((n) => updatedNotesMap.set(n.id, { ...n }));

      // Separate text notes vs binary/image files
      const textNotes = [
        ...survivingNotes.filter((n) => {
          if (isVirtualOrSystemNote(n) || isBinaryOrMediaNote(n)) return false;
          const fp = normalizeDriveRelativePath(n.folderPath).toLowerCase();
          if (fp === "attachments" || fp.startsWith("attachments/") || fp === ".luno" || fp.startsWith(".luno/")) {
            return false;
          }
          return true;
        }),
        ...diskDiscoveredTextNotes,
      ];

      // Avoid double-uploading workspace disk binaries that were already uploaded in step 3 above,
      // while still uploading any non-text binary files whose extension wasn't covered by mediaSyncResult.
      const uploadedMediaLowerSet = new Set(
        mediaSyncResult.uploadedMediaFiles.map((p) => normalizeDriveRelativePath(p).toLowerCase())
      );
      const binaryNotes = [
        ...survivingNotes.filter((n) => {
          if (isVirtualOrSystemNote(n)) return false;
          const fp = normalizeDriveRelativePath(n.folderPath).toLowerCase();
          if (fp === "attachments" || fp.startsWith("attachments/")) {
            return !(this.electronWorkspacePath || this.rootDirHandle);
          }
          if (!isBinaryOrMediaNote(n)) return false;
          if (!n.fileName) return false;
          const relLower = getEffectiveNoteRelativePath(n.folderPath, n.fileName).toLowerCase();
          return !uploadedMediaLowerSet.has(relLower);
        }),
        ...diskDiscoveredBinaryNotes.filter((n) => {
          if (!n.fileName) return false;
          const relLower = getEffectiveNoteRelativePath(n.folderPath, n.fileName).toLowerCase();
          return !uploadedMediaLowerSet.has(relLower);
        }),
      ];

      const failedTextNotes: Note[] = [];
      const failedBinaryNotes: Note[] = [];
      let persistentFailures = 0;
      let lastSyncError: string | undefined;

      const expectedFilePaths = new Set<string>();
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

              this.noteIdToDriveFileId.set(note.id, uploaded.id);
              expectedFilePaths.add(getEffectiveNoteRelativePath(targetFolderPath, uploaded.name));
              if (targetFolderPath) addFolderChain(targetFolderPath);

              const remoteTime = new Date(uploaded.modifiedTime).getTime();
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

          this.noteIdToDriveFileId.set(note.id, uploaded.id);
          expectedFilePaths.add(getEffectiveNoteRelativePath(targetFolderPath, uploaded.name));
          if (targetFolderPath) addFolderChain(targetFolderPath);

          const remoteTime = new Date(uploaded.modifiedTime).getTime();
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

              this.noteIdToDriveFileId.set(note.id, uploaded.id);
              if (!isInAttachments) {
                expectedFilePaths.add(getEffectiveNoteRelativePath(fp, uploaded.name));
                if (fp) addFolderChain(fp);
              }

              const remoteTime = new Date(uploaded.modifiedTime).getTime();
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

          this.noteIdToDriveFileId.set(note.id, uploaded.id);
          if (!isInAttachments) {
            expectedFilePaths.add(getEffectiveNoteRelativePath(fp, uploaded.name));
            if (fp) addFolderChain(fp);
          }

          const remoteTime = new Date(uploaded.modifiedTime).getTime();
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
      // Safety guards: ONLY prune when all uploads/folder ops succeeded and any disk scan was reliable
      const isDiskBacked = Boolean(this.electronWorkspacePath || this.rootDirHandle);
      const hasReliableDiskScan = !isDiskBacked || (!diskScanFailed && (diskTreeSucceeded || mediaSyncResult.scanned));
      const canPruneRemote =
        shouldPrune &&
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

      const updatedList = Array.from(updatedNotesMap.values());
      if (onNotesUpdated) {
        onNotesUpdated(updatedList);
      }

      if (persistentFailures > 0) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          this.updateState({
            status: "offline",
            errorMessage: undefined,
          });
          return { status: "offline" };
        }
        const errorMessage = lastSyncError || "Failed to sync notes to Google Drive";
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
      this.isFullSyncing = false;
      if (this.pendingFollowUpWorkspaceSync) {
        this.pendingFollowUpWorkspaceSync = false;
        shouldTriggerFollowUp = true;
      }
      if (shouldTriggerFollowUp) {
        const snapshot = this.workspaceSnapshotProvider?.();
        if (snapshot && snapshot.isWorkspaceReady !== false && snapshot.isAutoSyncEnabled !== false) {
          void this.syncAllNotes(snapshot.notes, snapshot.onNotesUpdated, snapshot.folderPaths, {
            pruneRemote: true,
          });
        }
      }
    }
  }

  public triggerFullSync(
    notes?: Note[],
    onNotesUpdated?: (updatedNotes: Note[]) => void,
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
