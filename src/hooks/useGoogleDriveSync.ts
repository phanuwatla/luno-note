import { useState, useEffect, useCallback } from "react";
import {
  syncEngine,
  GoogleDriveSyncState,
  DriveTrashTarget,
  DriveMoveNoteParams,
  WorkspaceSyncSnapshot,
  SyncAllNotesOptions,
  OnNotesUpdatedCallback,
} from "@/lib/googleDriveSync";
import { Note } from "@/hooks/useNotes";

export function useGoogleDriveSync() {
  const [syncState, setSyncState] = useState<GoogleDriveSyncState>(syncEngine.getState());

  useEffect(() => {
    const unsubscribe = syncEngine.subscribe((state) => {
      setSyncState(state);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const queueSync = useCallback((note: Note, onUpdated: (n: Note) => void, delayMs?: number) => {
    syncEngine.queueNoteSync(note, onUpdated, delayMs);
  }, []);

  const syncNow = useCallback((note: Note, onUpdated: (n: Note) => void) => {
    syncEngine.executeNoteSync(note, onUpdated);
  }, []);

  const importDriveNotes = useCallback(
    (localNotes: Note[], onComplete: (notes: Note[], folderPaths?: string[]) => void) => {
      return syncEngine.importDriveNotes(localNotes, onComplete);
    },
    []
  );

  const createDriveFolder = useCallback((folderPath: string) => {
    return syncEngine.ensureFolderOnDrive(folderPath);
  }, []);

  const resolveDriveFolderId = useCallback(
    (folderPath: string, options?: { createIfMissing?: boolean }) => {
      return syncEngine.resolveDriveFolderId(folderPath, options);
    },
    []
  );

  const fetchDriveShareStatus = useCallback(() => {
    return syncEngine.fetchDriveShareStatus();
  }, []);

  const untrashDriveItem = useCallback((driveFileId: string) => {
    return syncEngine.untrashDriveItem(driveFileId);
  }, []);

  const renameDriveNote = useCallback((note: Note, newFileName: string, oldFileName?: string) => {
    return syncEngine.renameNoteOnDrive(note, newFileName, oldFileName);
  }, []);

  const renameDriveFolder = useCallback((oldFolderPath: string, newFolderName: string) => {
    return syncEngine.renameFolderOnDrive(oldFolderPath, newFolderName);
  }, []);

  const moveDriveNote = useCallback((params: DriveMoveNoteParams) => {
    return syncEngine.moveNoteOnDrive(params);
  }, []);

  const moveDriveNotes = useCallback((items: DriveMoveNoteParams[]) => {
    return syncEngine.moveNotesOnDrive(items);
  }, []);

  const moveDriveFolder = useCallback(
    (sourceFolderPath: string, targetParentFolderPath: string, targetFolderName?: string) => {
      return syncEngine.moveFolderOnDrive(sourceFolderPath, targetParentFolderPath, targetFolderName);
    },
    []
  );

  const trashDriveNote = useCallback((target: string | DriveTrashTarget) => {
    return syncEngine.trashNoteOnDrive(target);
  }, []);

  const trashDriveNotes = useCallback((targets: DriveTrashTarget[]) => {
    return syncEngine.trashNotesOnDrive(targets);
  }, []);

  const trashDriveFolder = useCallback((folderPath: string, noteIdsInFolder?: string[]) => {
    return syncEngine.trashFolderOnDrive(folderPath, noteIdsInFolder);
  }, []);

  const unmarkDeletedNotes = useCallback((noteIds: string[]) => {
    syncEngine.unmarkDeletedNotes(noteIds);
  }, []);

  const scheduleWorkspaceSync = useCallback((delayMs?: number) => {
    syncEngine.scheduleWorkspaceSync(delayMs);
  }, []);

  const setWorkspaceSnapshotProvider = useCallback(
    (provider: (() => WorkspaceSyncSnapshot | null) | null) => {
      syncEngine.setWorkspaceSnapshotProvider(provider);
    },
    []
  );

  const resolveConflict = useCallback((choice: "local" | "remote", onResolve: (content: string) => void) => {
    syncEngine.resolveConflict(choice, onResolve);
  }, []);

  const setRootFolderName = useCallback((name: string | null) => {
    syncEngine.setRootFolderName(name);
  }, []);

  const triggerSync = useCallback(
    (
      notes?: Note[],
      onNotesUpdated?: OnNotesUpdatedCallback,
      folderPaths?: string[],
      options?: SyncAllNotesOptions
    ) => {
      return syncEngine.triggerFullSync(notes, onNotesUpdated, folderPaths, options);
    },
    []
  );

  const setRootDirHandle = useCallback((handle: FileSystemDirectoryHandle | null) => {
    syncEngine.setRootDirHandle(handle);
  }, []);

  const setElectronWorkspacePath = useCallback((path: string | null) => {
    syncEngine.setElectronWorkspacePath(path);
  }, []);

  return {
    status: syncState.status,
    lastSyncedAt: syncState.lastSyncedAt,
    conflict: syncState.conflict,
    folderStructure: syncState.folderStructure,
    userProfile: syncState.userProfile,
    errorMessage: syncState.errorMessage,
    queueSync,
    syncNow,
    importDriveNotes,
    createDriveFolder,
    resolveDriveFolderId,
    fetchDriveShareStatus,
    untrashDriveItem,
    renameDriveNote,
    renameDriveFolder,
    moveDriveNote,
    moveDriveNotes,
    moveDriveFolder,
    trashDriveNote,
    trashDriveNotes,
    trashDriveFolder,
    unmarkDeletedNotes,
    scheduleWorkspaceSync,
    setWorkspaceSnapshotProvider,
    resolveConflict,
    triggerSync,
    setRootFolderName,
    setRootDirHandle,
    setElectronWorkspacePath,
  };
}
