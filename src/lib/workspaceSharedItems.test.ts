import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  ROOT_SHARED_FOLDER_KEY,
  areSharedStatesEqual,
  createEmptySharedState,
  getFolderShareStatus,
  getNoteShareStatus,
  getNoteSharedRelativePath,
  loadWorkspaceSharedState,
  normalizeSharedPath,
  removeSharedFilePath,
  removeSharedFolderPath,
  renameSharedFilePath,
  renameSharedFolderPath,
  saveWorkspaceSharedState,
  setSharedFileEntry,
  setSharedFolderEntry,
} from "./workspaceSharedItems";

describe("workspaceSharedItems", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete window.electronAPI;
  });

  afterEach(() => {
    delete window.electronAPI;
  });

  it("normalizes relative paths and preserves root folder key", () => {
    expect(normalizeSharedPath("  \\Projects//Q1/  ")).toBe("Projects/Q1");
    expect(normalizeSharedPath(ROOT_SHARED_FOLDER_KEY)).toBe(ROOT_SHARED_FOLDER_KEY);
    expect(getNoteSharedRelativePath({ folderPath: "Docs/Specs", fileName: "api.md", title: "api" })).toBe(
      "Docs/Specs/api.md"
    );
    expect(getNoteSharedRelativePath({ folderPath: "", fileName: "readme.md", title: "readme" })).toBe("readme.md");
  });

  it("resolves direct file share status and inherited parent folder share status", () => {
    let state = createEmptySharedState();
    state = setSharedFileEntry(state, "notes/direct.md", {
      driveId: "drv-file-1",
      shareLink: "https://drive.google.com/file/d/drv-file-1/view?usp=sharing",
      sharedAt: 1000,
    });
    state = setSharedFolderEntry(state, "Projects", {
      driveId: "drv-folder-1",
      shareLink: "https://drive.google.com/drive/folders/drv-folder-1?usp=sharing",
      sharedAt: 2000,
    });

    // Directly shared file (case-insensitive match)
    const directNoteStatus = getNoteShareStatus(
      { folderPath: "Notes", fileName: "direct.md", title: "direct" },
      state
    );
    expect(directNoteStatus).toEqual({
      isShared: true,
      isDirect: true,
      driveId: "drv-file-1",
      shareLink: "https://drive.google.com/file/d/drv-file-1/view?usp=sharing",
    });

    // Inherited file inside shared folder (including nested subfolder)
    const nestedFileStatus = getNoteShareStatus(
      { folderPath: "Projects/2026", fileName: "plan.md", title: "plan" },
      state
    );
    expect(nestedFileStatus).toEqual({
      isShared: true,
      isDirect: false,
      driveId: "drv-folder-1",
      shareLink: "https://drive.google.com/drive/folders/drv-folder-1?usp=sharing",
      inheritedFrom: "Projects",
    });

    // Directly shared folder and nested inherited subfolder
    expect(getFolderShareStatus("Projects", state)).toMatchObject({
      isShared: true,
      isDirect: true,
      driveId: "drv-folder-1",
    });
    expect(getFolderShareStatus("Projects/2026", state)).toMatchObject({
      isShared: true,
      isDirect: false,
      inheritedFrom: "Projects",
    });

    // Unshared sibling
    expect(getNoteShareStatus({ folderPath: "Private", fileName: "secret.md", title: "secret" }, state)).toEqual({
      isShared: false,
      isDirect: false,
    });
  });

  it("propagates root workspace folder sharing to root files and subfolders", () => {
    const state = setSharedFolderEntry(createEmptySharedState(), ROOT_SHARED_FOLDER_KEY, {
      driveId: "drv-root",
      shareLink: "https://drive.google.com/drive/folders/drv-root?usp=sharing",
      sharedAt: 3000,
    });

    expect(getFolderShareStatus(ROOT_SHARED_FOLDER_KEY, state)).toMatchObject({
      isShared: true,
      isDirect: true,
      driveId: "drv-root",
    });
    expect(getFolderShareStatus("Docs", state)).toMatchObject({
      isShared: true,
      isDirect: false,
      inheritedFrom: ROOT_SHARED_FOLDER_KEY,
    });
    expect(getNoteShareStatus({ folderPath: "", fileName: "Welcome.md", title: "Welcome" }, state)).toMatchObject({
      isShared: true,
      isDirect: false,
      inheritedFrom: ROOT_SHARED_FOLDER_KEY,
    });
  });

  it("updates shared paths on file rename/delete and folder rename/revoke/delete", () => {
    let state = createEmptySharedState();
    state = setSharedFolderEntry(state, "Work", { driveId: "f-work", sharedAt: 1 });
    state = setSharedFolderEntry(state, "Work/Sub", { driveId: "f-sub", sharedAt: 2 });
    state = setSharedFileEntry(state, "Work/Sub/spec.md", { driveId: "n-spec", sharedAt: 3 });

    // Rename file
    state = renameSharedFilePath(state, "Work/Sub/spec.md", "Work/Sub/spec-v2.md");
    expect(state.files["Work/Sub/spec.md"]).toBeUndefined();
    expect(state.files["Work/Sub/spec-v2.md"]?.driveId).toBe("n-spec");

    // Rename parent folder cascades to child folder and child file
    state = renameSharedFolderPath(state, "Work", "Archive");
    expect(state.folders["Archive"]?.driveId).toBe("f-work");
    expect(state.folders["Archive/Sub"]?.driveId).toBe("f-sub");
    expect(state.files["Archive/Sub/spec-v2.md"]?.driveId).toBe("n-spec");
    expect(state.folders["Work"]).toBeUndefined();

    // Revoking parent folder (cascadeChildren: false) preserves directly shared child items
    const afterRevokeParent = removeSharedFolderPath(state, "Archive", { cascadeChildren: false });
    expect(afterRevokeParent.folders["Archive"]).toBeUndefined();
    expect(afterRevokeParent.folders["Archive/Sub"]?.driveId).toBe("f-sub");
    expect(afterRevokeParent.files["Archive/Sub/spec-v2.md"]?.driveId).toBe("n-spec");

    // Deleting parent folder (cascadeChildren: true) removes nested shared entries
    const afterDeleteParent = removeSharedFolderPath(state, "Archive", { cascadeChildren: true });
    expect(afterDeleteParent.folders["Archive"]).toBeUndefined();
    expect(afterDeleteParent.folders["Archive/Sub"]).toBeUndefined();
    expect(afterDeleteParent.files["Archive/Sub/spec-v2.md"]).toBeUndefined();

    // Removing a file path
    const afterRemoveFile = removeSharedFilePath(state, "Archive/Sub/spec-v2.md");
    expect(afterRemoveFile.files["Archive/Sub/spec-v2.md"]).toBeUndefined();
  });

  it("saves and loads .luno/shared.json in Electron and falls back to localStorage", async () => {
    let savedPath = "";
    let savedContent = "";

    window.electronAPI = {
      getSavedWorkspace: vi.fn().mockResolvedValue({ folderPath: "E:/my-workspace", folderName: "my-workspace" }),
      writeFileContent: vi.fn().mockImplementation(async ({ fullPath, content }: { fullPath: string; content: string }) => {
        savedPath = fullPath;
        savedContent = content;
        return true;
      }),
      readFileContent: vi.fn().mockImplementation(async (fullPath: string) => {
        return fullPath === savedPath ? savedContent : null;
      }),
    };

    let state = setSharedFolderEntry(createEmptySharedState(), "Docs", {
      driveId: "drv-docs",
      shareLink: "https://drive.google.com/drive/folders/drv-docs?usp=sharing",
      sharedAt: 5000,
    });
    state = setSharedFileEntry(state, "Docs/guide.md", {
      driveId: "drv-guide",
      shareLink: "https://drive.google.com/file/d/drv-guide/view?usp=sharing",
      sharedAt: 5001,
    });

    await saveWorkspaceSharedState(null, state, "E:/my-workspace");
    expect(savedPath).toBe("E:/my-workspace/.luno/shared.json");

    const loaded = await loadWorkspaceSharedState(null, "E:/my-workspace");
    expect(areSharedStatesEqual(loaded, state)).toBe(true);

    // Without Electron API, loads from workspace-scoped localStorage cache
    delete window.electronAPI;
    const loadedFallback = await loadWorkspaceSharedState(null, "E:/my-workspace");
    expect(areSharedStatesEqual(loadedFallback, state)).toBe(true);
  });
});
