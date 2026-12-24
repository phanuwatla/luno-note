import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  clearFolderPathCache,
  uploadDriveNoteFile,
  reconcileDriveWorkspace,
  LunoFolderStructure,
} from "@/lib/googleDriveApi";
import { syncEngine } from "@/lib/googleDriveSync";
import {
  saveTokenInfo,
  saveUserProfile,
  clearTokenInfo,
  hasFullGoogleDriveScope,
  isLegacyDriveFileOnlyScope,
} from "@/lib/googleDriveAuth";
import type { Note } from "@/hooks/useNotes";

interface MockDriveItem {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  trashed: boolean;
  modifiedTime: string;
  content?: string;
}

const FOLDER_MIME = "application/vnd.google-apps.folder";

class MockGoogleDriveServer {
  public items = new Map<string, MockDriveItem>();
  private nextId = 1;
  public failUploadsForNames = new Set<string>();
  public trashCallIds: string[] = [];

  public addItem(params: {
    id?: string;
    name: string;
    mimeType?: string;
    parents?: string[];
    trashed?: boolean;
    modifiedTime?: string;
    content?: string;
  }): MockDriveItem {
    const id = params.id || `drv-${this.nextId++}`;
    const item: MockDriveItem = {
      id,
      name: params.name,
      mimeType: params.mimeType || "text/markdown",
      parents: params.parents ? [...params.parents] : [],
      trashed: Boolean(params.trashed),
      modifiedTime: params.modifiedTime || new Date(Date.now() + this.nextId * 1000).toISOString(),
      content: params.content,
    };
    this.items.set(id, item);
    return item;
  }

  public addFolder(name: string, parentId?: string, id?: string): MockDriveItem {
    return this.addItem({
      id,
      name,
      mimeType: FOLDER_MIME,
      parents: parentId ? [parentId] : [],
    });
  }

  public seedWorkspace(workspaceName: string): LunoFolderStructure {
    const root = this.addFolder("Luno", "root", "root-luno");
    const workspaces = this.addFolder("Workspaces", root.id, "root-workspaces");
    const project = this.addFolder(workspaceName, workspaces.id, "proj-ws");
    const attachments = this.addFolder("attachments", project.id, "proj-attachments");
    const lunoMeta = this.addFolder(".luno", project.id, "proj-luno");
    this.addItem({
      id: "meta-workspace-json",
      name: "workspace.json",
      mimeType: "application/json",
      parents: [lunoMeta.id],
      content: JSON.stringify({ id: "ws-1", name: workspaceName }),
    });
    return {
      rootId: root.id,
      workspacesId: workspaces.id,
      projectId: project.id,
      attachmentsId: attachments.id,
      lunoMetaId: lunoMeta.id,
    };
  }

  public getLiveRelativePaths(projectId: string): { folders: string[]; files: string[] } {
    const folders: string[] = [];
    const files: string[] = [];

    const walk = (parentId: string, prefix: string) => {
      for (const item of this.items.values()) {
        if (item.trashed || !item.parents.includes(parentId)) continue;
        if (!prefix && item.mimeType === FOLDER_MIME) {
          const lower = item.name.toLowerCase();
          if (lower === "attachments" || lower === ".luno") continue;
        }
        const rel = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.mimeType === FOLDER_MIME) {
          folders.push(rel);
          walk(item.id, rel);
        } else {
          files.push(rel);
        }
      }
    };

    walk(projectId, "");
    folders.sort();
    files.sort();
    return { folders, files };
  }

  public getLiveChildrenNames(parentId: string): string[] {
    return Array.from(this.items.values())
      .filter((item) => !item.trashed && item.parents.includes(parentId))
      .map((item) => item.name)
      .sort();
  }

  private parseMultipartBody(body: BodyInit | null | undefined): { metadata: Record<string, unknown>; content: string } {
    let raw = "";
    if (typeof body === "string") {
      raw = body;
    } else if (body instanceof Uint8Array) {
      raw = new TextDecoder().decode(body);
    }
    const boundary = "-------314159265358979323846";
    const parts = raw.split(`--${boundary}`);
    let metadata: Record<string, unknown> = {};
    let content = "";
    if (parts[1]) {
      const idx = parts[1].indexOf("\r\n\r\n");
      if (idx >= 0) {
        try {
          metadata = JSON.parse(parts[1].slice(idx + 4).trim()) as Record<string, unknown>;
        } catch {
          metadata = {};
        }
      }
    }
    if (parts[2]) {
      const idx = parts[2].indexOf("\r\n\r\n");
      if (idx >= 0) {
        content = parts[2].slice(idx + 4).replace(/\r\n$/, "");
      }
    }
    return { metadata, content };
  }

  private matchesQuery(item: MockDriveItem, q: string): boolean {
    if (q.includes("trashed = false") && item.trashed) return false;
    if (q.includes("trashed = true") && !item.trashed) return false;

    const parentMatch = q.match(/'([^']+)' in parents/);
    if (parentMatch && !item.parents.includes(parentMatch[1])) return false;

    if (q.includes(`mimeType = '${FOLDER_MIME}'`) && item.mimeType !== FOLDER_MIME) return false;
    if (q.includes(`mimeType != '${FOLDER_MIME}'`) && item.mimeType === FOLDER_MIME) return false;

    const nameMatch = q.match(/name = '((?:\\'|[^'])*)'/);
    if (nameMatch) {
      const targetName = nameMatch[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\");
      if (item.name !== targetName) return false;
    }

    return true;
  }

  public createFetchMock() {
    return vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const urlStr = typeof input === "string" ? input : input.toString();
      const url = new URL(urlStr);
      const method = (init?.method || "GET").toUpperCase();
      const pathname = url.pathname;

      const jsonResponse = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), {
          status,
          headers: { "Content-Type": "application/json" },
        });

      // Upload endpoints (/upload/drive/v3/files or /upload/drive/v3/files/:id)
      if (pathname.startsWith("/upload/drive/v3/files")) {
        const { metadata, content } = this.parseMultipartBody(init?.body);
        const name = typeof metadata?.name === "string" ? metadata.name : "";
        const mimeType = typeof metadata?.mimeType === "string" ? metadata.mimeType : "";
        const parents = Array.isArray(metadata?.parents)
          ? metadata.parents.filter((p): p is string => typeof p === "string")
          : [];
        if (this.failUploadsForNames.has(name)) {
          return jsonResponse({ error: { message: "Simulated Drive upload error" } }, 422);
        }

        const idMatch = pathname.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/);
        if (method === "PATCH" && idMatch) {
          const item = this.items.get(idMatch[1]);
          if (!item || item.trashed) {
            return jsonResponse({ error: "Not found" }, 404);
          }
          if (name) item.name = name;
          if (mimeType) item.mimeType = mimeType;
          const addParents = url.searchParams.get("addParents");
          const removeParents = url.searchParams.get("removeParents");
          if (removeParents) {
            const toRemove = new Set(removeParents.split(",").filter(Boolean));
            item.parents = item.parents.filter((p) => !toRemove.has(p));
          }
          if (addParents) {
            for (const p of addParents.split(",").filter(Boolean)) {
              if (!item.parents.includes(p)) item.parents.push(p);
            }
          }
          item.content = content;
          item.modifiedTime = new Date().toISOString();
          return jsonResponse(item);
        }

        if (method === "POST") {
          const created = this.addItem({
            name: name || "Untitled.md",
            mimeType: mimeType || "text/markdown",
            parents,
            content,
          });
          return jsonResponse(created);
        }
      }

      // Standard Drive v3 files list: GET /drive/v3/files
      if (pathname === "/drive/v3/files" && method === "GET") {
        const q = url.searchParams.get("q") || "";
        const matched = Array.from(this.items.values()).filter((item) => this.matchesQuery(item, q));
        return jsonResponse({ files: matched });
      }

      // Create metadata-only file/folder: POST /drive/v3/files
      if (pathname === "/drive/v3/files" && method === "POST") {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const created = this.addItem({
          name: body.name,
          mimeType: body.mimeType || FOLDER_MIME,
          parents: Array.isArray(body.parents) ? body.parents : [],
        });
        return jsonResponse(created);
      }

      // Export endpoint for Google Workspace native files: GET /drive/v3/files/:id/export
      const exportMatch = pathname.match(/^\/drive\/v3\/files\/([^/]+)\/export$/);
      if (exportMatch && method === "GET") {
        const item = this.items.get(exportMatch[1]);
        if (!item || item.trashed) {
          return jsonResponse({ error: "Not found" }, 404);
        }
        return new Response(item.content || "", { status: 200 });
      }

      // Single file ops: /drive/v3/files/:id
      const fileMatch = pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
      if (fileMatch) {
        const fileId = fileMatch[1];
        const item = this.items.get(fileId);
        if (!item) {
          return jsonResponse({ error: "Not found" }, 404);
        }

        if (method === "GET") {
          if (url.searchParams.get("alt") === "media") {
            return new Response(item.content || "", { status: 200 });
          }
          return jsonResponse(item);
        }

        if (method === "PATCH") {
          const body = init?.body ? JSON.parse(String(init.body)) : {};
          if (typeof body.trashed === "boolean") {
            item.trashed = body.trashed;
            if (body.trashed) {
              this.trashCallIds.push(item.id);
            }
          }
          if (typeof body.name === "string" && body.name.trim()) {
            item.name = body.name.trim();
          }
          const addParents = url.searchParams.get("addParents");
          const removeParents = url.searchParams.get("removeParents");
          if (removeParents) {
            const toRemove = new Set(removeParents.split(",").filter(Boolean));
            item.parents = item.parents.filter((p) => !toRemove.has(p));
          }
          if (addParents) {
            for (const p of addParents.split(",").filter(Boolean)) {
              if (!item.parents.includes(p)) item.parents.push(p);
            }
          }
          item.modifiedTime = new Date().toISOString();
          return jsonResponse(item);
        }
      }

      return jsonResponse({ error: `Unhandled route ${method} ${pathname}` }, 404);
    });
  }
}

function makeNote(partial: Partial<Note> & { id: string; fileName: string }): Note {
  return {
    title: partial.fileName.replace(/\.[^.]+$/, ""),
    content: "# Hello",
    createdAt: 1000,
    updatedAt: 2000,
    contentFormat: "markdown",
    ...partial,
  };
}

describe("Google Drive workspace mirror & live structural sync", () => {
  const storageMap = new Map<string, string>();
  const localStorageMock: Storage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageMap.set(key, String(value));
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
    clear: () => {
      storageMap.clear();
    },
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    get length() {
      return storageMap.size;
    },
  };

  let mockDrive: MockGoogleDriveServer;
  let structure: LunoFolderStructure;
  let originalElectronAPI: Window["electronAPI"];

  beforeEach(() => {
    vi.restoreAllMocks();
    storageMap.clear();
    Object.defineProperty(globalThis, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(window.navigator, "onLine", {
      value: true,
      writable: true,
      configurable: true,
    });

    originalElectronAPI = window.electronAPI;
    delete window.electronAPI;

    clearTokenInfo();
    clearFolderPathCache();
    syncEngine.disconnect();
    syncEngine.setWorkspaceSnapshotProvider(null);
    syncEngine.setElectronWorkspacePath(null);
    syncEngine.setRootDirHandle(null);
    syncEngine.setRootFolderName("MyVault");

    saveUserProfile({ email: "user@example.com", name: "User" });
    saveTokenInfo("valid-access-token", 3600, undefined, "valid-refresh-token");

    mockDrive = new MockGoogleDriveServer();
    structure = mockDrive.seedWorkspace("MyVault");
    vi.stubGlobal("fetch", mockDrive.createFetchMock());
  });

  afterEach(() => {
    syncEngine.disconnect();
    syncEngine.setWorkspaceSnapshotProvider(null);
    syncEngine.setElectronWorkspacePath(null);
    syncEngine.setRootDirHandle(null);
    if (originalElectronAPI !== undefined) {
      window.electronAPI = originalElectronAPI;
    } else {
      delete window.electronAPI;
    }
    vi.unstubAllGlobals();
  });

  it("mirrors workspace on manual sync by trashing deleted files, deleted folders, and old moved paths while protecting system folders", async () => {
    const oldFolder = mockDrive.addFolder("OldFolder", structure.projectId, "fld-old");
    const oldNested = mockDrive.addFolder("Sub", oldFolder.id, "fld-old-sub");
    const emptyDeletedFolder = mockDrive.addFolder("EmptyGone", structure.projectId, "fld-empty-gone");
    const activeFolder = mockDrive.addFolder("Active", structure.projectId, "fld-active");

    const keepFile = mockDrive.addItem({ id: "file-keep", name: "keep.md", parents: [structure.projectId] });
    const deletedFile = mockDrive.addItem({ id: "file-del", name: "Deleted.md", parents: [structure.projectId] });
    mockDrive.addItem({ id: "file-old-nested", name: "MovedNote.md", parents: [oldNested.id] });
    const stayFile = mockDrive.addItem({ id: "file-stay", name: "Stay.md", parents: [activeFolder.id] });
    const removedInActive = mockDrive.addItem({ id: "file-rem-active", name: "Removed.md", parents: [activeFolder.id] });

    // Local workspace now has Keep.md (case renamed), Active/Stay.md, and NewFolder/MovedNote.md (moved while auto-sync was OFF)
    const localNotes: Note[] = [
      makeNote({ id: "n1", fileName: "Keep.md", content: "# Keep" }),
      makeNote({ id: "n2", fileName: "Stay.md", folderPath: "Active", content: "# Stay" }),
      makeNote({ id: "n3", fileName: "MovedNote.md", folderPath: "NewFolder", content: "# Moved" }),
    ];

    const result = await syncEngine.triggerFullSync(localNotes, undefined, ["Active", "NewFolder", "EmptyKept"]);
    expect(result.status).toBe("synced");

    const tree = mockDrive.getLiveRelativePaths(structure.projectId);
    expect(tree.folders).toEqual(["Active", "EmptyKept", "NewFolder"]);
    expect(tree.files).toEqual(["Active/Stay.md", "Keep.md", "NewFolder/MovedNote.md"]);

    // Verify deleted items were moved to Drive Trash
    expect(mockDrive.items.get(deletedFile.id)?.trashed).toBe(true);
    expect(mockDrive.items.get(oldFolder.id)?.trashed).toBe(true);
    expect(mockDrive.items.get(emptyDeletedFolder.id)?.trashed).toBe(true);
    expect(mockDrive.items.get(removedInActive.id)?.trashed).toBe(true);

    // Verify case-only rename updated keep.md -> Keep.md in-place without trashing
    expect(mockDrive.items.get(keepFile.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(keepFile.id)?.name).toBe("Keep.md");
    expect(mockDrive.items.get(stayFile.id)?.trashed).toBe(false);

    // Verify protected system folders (.luno and attachments) and workspace.json were NEVER trashed
    expect(mockDrive.items.get(structure.attachmentsId)?.trashed).toBe(false);
    expect(mockDrive.items.get(structure.lunoMetaId)?.trashed).toBe(false);
    expect(mockDrive.items.get("meta-workspace-json")?.trashed).toBe(false);
  });

  it("moves an existing Drive file in-place (preserving file ID, zero orphan) when uploadDriveNoteFile receives a moved folderPath", async () => {
    const folderA = mockDrive.addFolder("FolderA", structure.projectId, "fld-a");
    const existing = mockDrive.addItem({
      id: "drv-moved-1",
      name: "Spec.md",
      parents: [folderA.id],
      content: "old",
    });

    const uploaded = await uploadDriveNoteFile(
      "valid-access-token",
      structure.projectId,
      "Spec.md",
      "updated content",
      existing.id,
      "FolderB"
    );

    expect(uploaded.id).toBe("drv-moved-1");
    const tree = mockDrive.getLiveRelativePaths(structure.projectId);
    expect(tree.files).toEqual(["FolderB/Spec.md"]);
    expect(mockDrive.getLiveChildrenNames(folderA.id)).toEqual([]);
  });

  it("auto-sync live trashNoteOnDrive finds file by folderPath/fileName even without driveFileId and cancels pending debounced edits", async () => {
    const chapter = mockDrive.addFolder("Chapter 1", structure.projectId, "fld-ch1");
    const driveDoc = mockDrive.addItem({
      id: "drv-no-id-note",
      name: "Draft.md",
      parents: [chapter.id],
      content: "old text",
    });

    const localNote = makeNote({
      id: "note-draft",
      fileName: "Draft.md",
      folderPath: "Chapter 1",
      content: "typed right before delete",
      // intentionally no driveFileId (e.g. fresh app launch before full sync)
    });

    // User types (queued with debounce), then deletes before debounce fires
    syncEngine.queueNoteSync(localNote, () => {}, 30);
    await syncEngine.trashNoteOnDrive({
      noteId: localNote.id,
      folderPath: localNote.folderPath,
      fileName: localNote.fileName,
    });

    // Wait longer than the debounce window to verify deleted note is NOT resurrected
    await new Promise((r) => setTimeout(r, 80));

    expect(mockDrive.items.get(driveDoc.id)?.trashed).toBe(true);
    expect(mockDrive.getLiveChildrenNames(chapter.id)).toEqual([]);
  });

  it("auto-sync live renameNoteOnDrive, moveNoteOnDrive, renameFolderOnDrive, moveFolderOnDrive, and trashFolderOnDrive mirror every change cleanly", async () => {
    const inbox = mockDrive.addFolder("Inbox", structure.projectId, "fld-inbox");
    const drafts = mockDrive.addFolder("Drafts", structure.projectId, "fld-drafts");
    const idea = mockDrive.addItem({ id: "drv-idea", name: "Idea.md", parents: [inbox.id], content: "# Idea" });
    const draftChild = mockDrive.addItem({ id: "drv-draft", name: "Post.md", parents: [drafts.id], content: "# Post" });

    // 1. Rename note WITHOUT driveFileId
    const ideaNote = makeNote({ id: "n-idea", fileName: "Idea.md", folderPath: "Inbox" });
    const renamedId = await syncEngine.renameNoteOnDrive(ideaNote, "BigIdea.md", "Idea.md");
    expect(renamedId).toBe(idea.id);
    expect(mockDrive.items.get(idea.id)?.name).toBe("BigIdea.md");

    // 2. Move note from Inbox -> Projects
    await syncEngine.moveNoteOnDrive({
      note: { ...ideaNote, fileName: "BigIdea.md", driveFileId: idea.id },
      oldFolderPath: "Inbox",
      oldFileName: "BigIdea.md",
      newFolderPath: "Projects",
      newFileName: "BigIdea.md",
    });
    expect(mockDrive.getLiveChildrenNames(inbox.id)).toEqual([]);
    expect(mockDrive.getLiveRelativePaths(structure.projectId).files).toContain("Projects/BigIdea.md");

    // 3. Rename folder Drafts -> Published (child Post.md moves with it automatically)
    await syncEngine.renameFolderOnDrive("Drafts", "Published");
    expect(mockDrive.items.get(drafts.id)?.name).toBe("Published");
    expect(mockDrive.items.get(draftChild.id)?.parents).toEqual([drafts.id]);

    // 4. Move folder Published -> Archive/Published
    await syncEngine.moveFolderOnDrive("Published", "Archive", "Published");
    let tree = mockDrive.getLiveRelativePaths(structure.projectId);
    expect(tree.folders).toContain("Archive/Published");
    expect(tree.folders).not.toContain("Published");
    expect(tree.files).toContain("Archive/Published/Post.md");

    // 5. Create empty folder and then trash Inbox folder
    await syncEngine.ensureFolderOnDrive("Scratch/Empty");
    await syncEngine.trashFolderOnDrive("Inbox", []);
    tree = mockDrive.getLiveRelativePaths(structure.projectId);
    expect(tree.folders).toContain("Scratch/Empty");
    expect(tree.folders).not.toContain("Inbox");
    expect(mockDrive.items.get(inbox.id)?.trashed).toBe(true);
  });

  it("reconciles Electron disk state including externally deleted files and deleted attachments during Sync Now", async () => {
    const staleDriveFile = mockDrive.addItem({
      id: "drv-ext-deleted",
      name: "DeletedInExplorer.md",
      parents: [structure.projectId],
    });
    const keepAttach = mockDrive.addItem({
      id: "att-keep",
      name: "keep.png",
      mimeType: "image/png",
      parents: [structure.attachmentsId],
    });
    const oldAttach = mockDrive.addItem({
      id: "att-old",
      name: "removed.png",
      mimeType: "image/png",
      parents: [structure.attachmentsId],
    });

    window.electronAPI = {
      fileExists: vi.fn(async () => true),
      readWorkspaceTree: vi.fn(async () => ({
        folderPaths: ["Notes"],
        entries: [
          {
            fileName: "Alive.md",
            folderPath: "Notes",
            relativePath: "Notes/Alive.md",
            fullPath: "/vault/Notes/Alive.md",
            content: "# Still here",
            contentFormat: "markdown",
          },
        ],
      })),
      readDirectoryFiles: vi.fn(async (dirPath: string) => {
        if (dirPath.endsWith("/attachments")) {
          return [{ name: "keep.png", fullPath: "/vault/attachments/keep.png", isDirectory: false }];
        }
        if (dirPath.endsWith("/.luno")) {
          return [];
        }
        if (dirPath === "/vault") {
          return [{ name: "Notes", fullPath: "/vault/Notes", isDirectory: true }];
        }
        if (dirPath === "/vault/Notes") {
          return [{ name: "Alive.md", fullPath: "/vault/Notes/Alive.md", isDirectory: false }];
        }
        return [];
      }),
      readFileBase64: vi.fn(async () => btoa("fake-png-bytes")),
      readFileContent: vi.fn(async () => ""),
    } as unknown as Window["electronAPI"];

    syncEngine.setElectronWorkspacePath("/vault");

    // Even if React state passed a stale note that was already deleted externally in File Explorer:
    const staleReactNotes: Note[] = [
      makeNote({ id: "alive", fileName: "Alive.md", folderPath: "Notes", content: "# Still here" }),
      makeNote({ id: "ghost", fileName: "DeletedInExplorer.md", content: "# Ghost" }),
    ];

    const res = await syncEngine.triggerFullSync(staleReactNotes, undefined, ["Notes", "GhostFolder"]);
    expect(res.status).toBe("synced");

    const tree = mockDrive.getLiveRelativePaths(structure.projectId);
    expect(tree.folders).toEqual(["Notes"]);
    expect(tree.files).toEqual(["Notes/Alive.md"]);
    expect(mockDrive.items.get(staleDriveFile.id)?.trashed).toBe(true);

    // Verify attachments reconciliation: removed.png trashed, keep.png kept
    expect(mockDrive.items.get(oldAttach.id)?.trashed).toBe(true);
    expect(mockDrive.items.get(keepAttach.id)?.trashed).toBe(false);
  });

  it("SAFETY GUARD: never trashes remote files if an upload fails or local disk scan fails", async () => {
    const existingRemote = mockDrive.addItem({
      id: "drv-precious",
      name: "Precious.md",
      parents: [structure.projectId],
    });

    // Case 1: Upload failure prevents pruning
    mockDrive.failUploadsForNames.add("Broken.md");
    const failRes = await syncEngine.triggerFullSync([
      makeNote({ id: "broken", fileName: "Broken.md", content: "fail me" }),
    ]);
    expect(failRes.status).toBe("error");
    expect(mockDrive.items.get(existingRemote.id)?.trashed).toBe(false);

    // Case 2: Disk read failure (e.g. unplugged drive) prevents pruning
    mockDrive.failUploadsForNames.clear();
    window.electronAPI = {
      fileExists: vi.fn(async () => false),
      readWorkspaceTree: vi.fn(async () => {
        throw new Error("ENOENT: drive disconnected");
      }),
      readDirectoryFiles: vi.fn(async () => []),
      readFileBase64: vi.fn(async () => ""),
    } as unknown as Window["electronAPI"];
    syncEngine.setElectronWorkspacePath("/disconnected-vault");

    const diskFailRes = await syncEngine.triggerFullSync([]);
    expect(diskFailRes.status).toBe("error");
    expect(mockDrive.items.get(existingRemote.id)?.trashed).toBe(false);
  });

  it("respects pruneRemote: false option without trashing other remote files", async () => {
    const otherRemote = mockDrive.addItem({
      id: "drv-other",
      name: "Other.md",
      parents: [structure.projectId],
    });

    const res = await syncEngine.syncAllNotes(
      [makeNote({ id: "single", fileName: "Single.md", content: "only one" })],
      undefined,
      undefined,
      { pruneRemote: false }
    );
    expect(res.status).toBe("synced");
    expect(mockDrive.items.get(otherRemote.id)?.trashed).toBe(false);
    expect(mockDrive.getLiveRelativePaths(structure.projectId).files).toEqual(["Other.md", "Single.md"]);
  });

  it("reconcileDriveWorkspace cleanly handles emptying an entire workspace while preserving .luno and attachments", async () => {
    const f1 = mockDrive.addItem({ id: "f1", name: "One.md", parents: [structure.projectId] });
    const d1 = mockDrive.addFolder("Docs", structure.projectId, "d1");
    mockDrive.addItem({ id: "f2", name: "Two.md", parents: [d1.id] });

    const summary = await reconcileDriveWorkspace("valid-access-token", structure.projectId, {
      folderPaths: [],
      filePaths: [],
    });

    expect(summary.trashedFiles).toBe(1);
    expect(summary.trashedFolders).toBe(1);
    expect(mockDrive.items.get(f1.id)?.trashed).toBe(true);
    expect(mockDrive.items.get(d1.id)?.trashed).toBe(true);
    expect(mockDrive.items.get(structure.attachmentsId)?.trashed).toBe(false);
    expect(mockDrive.items.get(structure.lunoMetaId)?.trashed).toBe(false);
  });

  it("does not trigger automatic sync on network reconnect when auto-sync is disabled, and uses fresh snapshot when enabled", async () => {
    const syncSpy = vi.spyOn(syncEngine, "triggerFullSync");
    let autoEnabled = false;
    const liveNotes = [makeNote({ id: "fresh", fileName: "Fresh.md", content: "# Fresh" })];

    syncEngine.setWorkspaceSnapshotProvider(() => ({
      notes: liveNotes,
      folderPaths: ["LiveFolder"],
      isAutoSyncEnabled: autoEnabled,
      isWorkspaceReady: true,
    }));

    // Auto-sync OFF -> reconnect should NOT auto-sync
    window.dispatchEvent(new Event("online"));
    expect(syncSpy).not.toHaveBeenCalled();

    // Auto-sync ON -> reconnect syncs fresh snapshot
    autoEnabled = true;
    window.dispatchEvent(new Event("online"));
    expect(syncSpy).toHaveBeenCalledTimes(1);
    expect(syncSpy).toHaveBeenCalledWith(liveNotes, undefined, ["LiveFolder"]);
    await syncSpy.mock.results[0]?.value;
  });

  it("downloads newly added text files, binary images, folders, and attachments from Google Drive to local Electron disk and app state when pullRemote is enabled", async () => {
    const remoteDir = mockDrive.addFolder("RemoteDir", structure.projectId, "fld-remote-dir");
    const emptyRemoteDir = mockDrive.addFolder("EmptyRemoteDir", structure.projectId, "fld-empty-remote");
    const driveRootNote = mockDrive.addItem({
      id: "drv-added-root",
      name: "FromDrive.md",
      mimeType: "text/markdown",
      parents: [structure.projectId],
      content: "# Added in Google Drive\nHello from browser!",
    });
    const driveSubNote = mockDrive.addItem({
      id: "drv-added-sub",
      name: "SubNote.md",
      mimeType: "text/markdown",
      parents: [remoteDir.id],
      content: "# Nested Drive Note",
    });
    const driveSubImage = mockDrive.addItem({
      id: "drv-added-img",
      name: "photo.png",
      mimeType: "image/png",
      parents: [remoteDir.id],
      content: "fake-png-binary",
    });
    const driveAttachment = mockDrive.addItem({
      id: "drv-added-att",
      name: "drive-att.png",
      mimeType: "image/png",
      parents: [structure.attachmentsId],
      content: "fake-att-binary",
    });

    const writtenTextFiles = new Map<string, string>();
    const writtenBase64Files = new Map<string, string>();
    const createdFolders: string[] = [];

    window.electronAPI = {
      fileExists: vi.fn(async () => true),
      readWorkspaceTree: vi.fn(async () => ({
        folderPaths: [],
        entries: [
          {
            fileName: "LocalNote.md",
            folderPath: "",
            relativePath: "LocalNote.md",
            fullPath: "/vault/LocalNote.md",
            content: "# Local Only",
            contentFormat: "markdown",
          },
        ],
      })),
      readDirectoryFiles: vi.fn(async (dirPath: string) => {
        if (dirPath.endsWith("/attachments")) {
          return Array.from(writtenBase64Files.keys())
            .filter((p) => p.startsWith("/vault/attachments/"))
            .map((fullPath) => ({
              name: fullPath.split("/").pop() || "",
              fullPath,
              isDirectory: false,
            }));
        }
        if (dirPath.endsWith("/.luno")) return [];
        if (dirPath === "/vault") {
          return [{ name: "LocalNote.md", fullPath: "/vault/LocalNote.md", isDirectory: false }];
        }
        return [];
      }),
      readFileBase64: vi.fn(async () => btoa("fake-png-binary")),
      readFileContent: vi.fn(async () => ""),
      writeFileContent: vi.fn(async (arg: string | { fullPath: string; content: string }, content?: string) => {
        const fullPath = typeof arg === "string" ? arg : arg.fullPath;
        const body = typeof arg === "string" ? (content || "") : arg.content;
        writtenTextFiles.set(fullPath, body);
        return true;
      }),
      writeFileBase64: vi.fn(async (data: { fullPath: string; base64?: string }) => {
        writtenBase64Files.set(data.fullPath, data.base64 || "");
        return true;
      }),
      createWorkspaceFolder: vi.fn(async (data: { folderPath?: string; folderName: string }) => {
        const rel = data.folderPath ? `${data.folderPath}/${data.folderName}` : data.folderName;
        createdFolders.push(rel);
        return true;
      }),
    } as unknown as Window["electronAPI"];

    syncEngine.setElectronWorkspacePath("/vault");

    let updatedNotesResult: Note[] = [];
    let updatedFoldersResult: string[] = [];

    const localNotes: Note[] = [
      makeNote({ id: "local-1", fileName: "LocalNote.md", content: "# Local Only" }),
    ];

    const res = await syncEngine.triggerFullSync(
      localNotes,
      (updated) => {
        updatedNotesResult = updated;
      },
      [],
      {
        pullRemote: true,
        onFoldersUpdated: (folders) => {
          updatedFoldersResult = folders;
        },
      }
    );

    expect(res.status).toBe("synced");

    // 1. Newly added remote text files were written to Electron disk
    expect(writtenTextFiles.get("/vault/FromDrive.md")).toBe("# Added in Google Drive\nHello from browser!");
    expect(writtenTextFiles.get("/vault/RemoteDir/SubNote.md")).toBe("# Nested Drive Note");

    // 2. Newly added remote binary image & attachment were written to Electron disk
    expect(writtenBase64Files.has("/vault/RemoteDir/photo.png")).toBe(true);
    expect(writtenBase64Files.has("/vault/attachments/drive-att.png")).toBe(true);

    // 3. Newly added remote folders (including empty folder) were created on Electron disk & reported to app
    expect(createdFolders).toContain("RemoteDir");
    expect(createdFolders).toContain("EmptyRemoteDir");
    expect(updatedFoldersResult).toEqual(["EmptyRemoteDir", "RemoteDir"]);

    // 4. App state received both local and pulled remote notes with Drive IDs & fullPath
    const pulledRoot = updatedNotesResult.find((n) => n.fileName === "FromDrive.md");
    const pulledSub = updatedNotesResult.find((n) => n.fileName === "SubNote.md" && n.folderPath === "RemoteDir");
    const pulledImg = updatedNotesResult.find((n) => n.fileName === "photo.png" && n.folderPath === "RemoteDir");
    const keptLocal = updatedNotesResult.find((n) => n.fileName === "LocalNote.md");

    expect(pulledRoot?.content).toBe("# Added in Google Drive\nHello from browser!");
    expect(pulledRoot?.driveFileId).toBe(driveRootNote.id);
    expect((pulledRoot as any)?.fullPath).toBe("/vault/FromDrive.md");

    expect(pulledSub?.content).toBe("# Nested Drive Note");
    expect(pulledSub?.driveFileId).toBe(driveSubNote.id);

    expect(pulledImg?.fileType).toBe("image");
    expect(pulledImg?.driveFileId).toBe(driveSubImage.id);
    expect((pulledImg as any)?.fullPath).toBe("/vault/RemoteDir/photo.png");

    expect(keptLocal?.driveFileId).toBeTruthy();

    // 5. Nothing newly added on Google Drive was trashed, and LocalNote.md was uploaded to Drive
    expect(mockDrive.items.get(driveRootNote.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(driveSubNote.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(driveSubImage.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(emptyRemoteDir.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(driveAttachment.id)?.trashed).toBe(false);

    const driveTree = mockDrive.getLiveRelativePaths(structure.projectId);
    expect(driveTree.files).toEqual([
      "FromDrive.md",
      "LocalNote.md",
      "RemoteDir/SubNote.md",
      "RemoteDir/photo.png",
    ]);
    expect(driveTree.folders).toEqual(["EmptyRemoteDir", "RemoteDir"]);
  });

  it("distinguishes newly added Google Drive files from locally deleted files using the synced baseline", async () => {
    const keepNote = makeNote({ id: "n-keep", fileName: "Keep.md", content: "# Keep" });
    const toDeleteNote = makeNote({ id: "n-del", fileName: "ToDelete.md", content: "# Delete me locally" });

    // Sync #1: establish baseline with Keep.md and ToDelete.md
    let syncedFirst: Note[] = [];
    const firstRes = await syncEngine.triggerFullSync(
      [keepNote, toDeleteNote],
      (updated) => {
        syncedFirst = updated;
      },
      [],
      { pullRemote: true }
    );
    expect(firstRes.status).toBe("synced");
    const toDeleteDriveId = syncedFirst.find((n) => n.fileName === "ToDelete.md")?.driveFileId;
    expect(toDeleteDriveId).toBeTruthy();

    // Between sessions: user deletes ToDelete.md locally AND adds NewFromDrive.md directly in Google Drive
    const addedInDrive = mockDrive.addItem({
      id: "drv-brand-new",
      name: "NewFromDrive.md",
      mimeType: "text/markdown",
      parents: [structure.projectId],
      content: "# Created on Drive while app closed",
    });

    // Sync #2: app reopens with only Keep.md locally
    let syncedSecond: Note[] = [];
    const secondRes = await syncEngine.triggerFullSync(
      [syncedFirst.find((n) => n.fileName === "Keep.md")!],
      (updated) => {
        syncedSecond = updated;
      },
      [],
      { pullRemote: true }
    );
    expect(secondRes.status).toBe("synced");

    // NewFromDrive.md MUST be downloaded into the app and kept on Drive
    expect(syncedSecond.map((n) => n.fileName).sort()).toEqual(["Keep.md", "NewFromDrive.md"]);
    expect(syncedSecond.find((n) => n.fileName === "NewFromDrive.md")?.content).toBe(
      "# Created on Drive while app closed"
    );
    expect(mockDrive.items.get(addedInDrive.id)?.trashed).toBe(false);

    // ToDelete.md WAS previously synced with the same ID and deleted locally -> trashed on Drive, NOT resurrected
    expect(mockDrive.items.get(toDeleteDriveId!)?.trashed).toBe(true);

    // Sync #3: user later uploads a brand-new ToDelete.md on Google Drive (new Drive ID) -> MUST be downloaded!
    const readdedInDrive = mockDrive.addItem({
      id: "drv-reborn",
      name: "ToDelete.md",
      mimeType: "text/markdown",
      parents: [structure.projectId],
      content: "# Re-created on Drive",
    });

    let syncedThird: Note[] = [];
    const thirdRes = await syncEngine.triggerFullSync(
      syncedSecond,
      (updated) => {
        syncedThird = updated;
      },
      [],
      { pullRemote: true }
    );
    expect(thirdRes.status).toBe("synced");
    expect(syncedThird.find((n) => n.fileName === "ToDelete.md")?.content).toBe("# Re-created on Drive");
    expect(mockDrive.items.get(readdedInDrive.id)?.trashed).toBe(false);
  });

  it("exports Google Docs copied into nested Thai workspace folders to Markdown and skips non-exportable Google Forms without trashing either", async () => {
    const parentThai = mockDrive.addFolder(
      "บทบรรยายประวัติจิตวิทยาฉบับปรับปรุง (PSYC-Explore)",
      structure.projectId,
      "fld-thai-parent"
    );
    const subThai = mockDrive.addFolder("บทบรรยายก่อนปรับปรุง", parentThai.id, "fld-thai-sub");
    const googleDoc = mockDrive.addItem({
      id: "drv-gdoc-1",
      name: "บทที่ 1 รากฐานปรัชญาโบราณ",
      mimeType: "application/vnd.google-apps.document",
      parents: [subThai.id],
      content: "# บทที่ 1 รากฐานปรัชญาโบราณ\nเนื้อหาที่คัดลอกมาจาก Google Drive",
    });
    const googleForm = mockDrive.addItem({
      id: "drv-gform-1",
      name: "แบบประเมิน",
      mimeType: "application/vnd.google-apps.form",
      parents: [subThai.id],
    });
    const copiedPdf = mockDrive.addItem({
      id: "drv-copied-pdf",
      name: "สไลด์ประกอบ.pdf",
      mimeType: "application/pdf",
      parents: [subThai.id],
      content: "%PDF-1.4 mock",
    });

    const writtenTextFiles = new Map<string, string>();
    const writtenBase64Files = new Map<string, string>();
    const createdFolders: string[] = [];

    window.electronAPI = {
      fileExists: vi.fn(async () => true),
      readWorkspaceTree: vi.fn(async () => ({
        folderPaths: [
          "บทบรรยายประวัติจิตวิทยาฉบับปรับปรุง (PSYC-Explore)",
          "บทบรรยายประวัติจิตวิทยาฉบับปรับปรุง (PSYC-Explore)/บทบรรยายก่อนปรับปรุง",
        ],
        entries: [],
      })),
      readDirectoryFiles: vi.fn(async () => []),
      readFileBase64: vi.fn(async () => btoa("%PDF-1.4 mock")),
      writeFileContent: vi.fn(async (arg: string | { fullPath: string; content: string }, content?: string) => {
        const fullPath = typeof arg === "string" ? arg : arg.fullPath;
        const body = typeof arg === "string" ? (content || "") : arg.content;
        writtenTextFiles.set(fullPath, body);
        return true;
      }),
      writeFileBase64: vi.fn(async (data: { fullPath: string; base64?: string }) => {
        writtenBase64Files.set(data.fullPath, data.base64 || "");
        return true;
      }),
      createWorkspaceFolder: vi.fn(async (data: { folderPath?: string; folderName: string }) => {
        const rel = data.folderPath ? `${data.folderPath}/${data.folderName}` : data.folderName;
        createdFolders.push(rel);
        return true;
      }),
    } as unknown as Window["electronAPI"];

    syncEngine.setElectronWorkspacePath("/vault");

    let updatedNotes: Note[] = [];
    const res = await syncEngine.triggerFullSync(
      [],
      (updated) => {
        updatedNotes = updated;
      },
      [
        "บทบรรยายประวัติจิตวิทยาฉบับปรับปรุง (PSYC-Explore)",
        "บทบรรยายประวัติจิตวิทยาฉบับปรับปรุง (PSYC-Explore)/บทบรรยายก่อนปรับปรุง",
      ],
      { pullRemote: true }
    );

    expect(res.status).toBe("synced");
    expect(updatedNotes.map((n) => n.fileName).sort()).toEqual([
      "บทที่ 1 รากฐานปรัชญาโบราณ.md",
      "สไลด์ประกอบ.pdf",
    ]);
    expect(
      writtenTextFiles.get(
        "/vault/บทบรรยายประวัติจิตวิทยาฉบับปรับปรุง (PSYC-Explore)/บทบรรยายก่อนปรับปรุง/บทที่ 1 รากฐานปรัชญาโบราณ.md"
      )
    ).toBe("# บทที่ 1 รากฐานปรัชญาโบราณ\nเนื้อหาที่คัดลอกมาจาก Google Drive");
    expect(
      writtenBase64Files.has(
        "/vault/บทบรรยายประวัติจิตวิทยาฉบับปรับปรุง (PSYC-Explore)/บทบรรยายก่อนปรับปรุง/สไลด์ประกอบ.pdf"
      )
    ).toBe(true);
    expect(mockDrive.items.get(googleDoc.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(googleForm.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(copiedPdf.id)?.trashed).toBe(false);
  });

  it("updates an existing local note IN PLACE (zero duplicate file) when edited directly on Google Drive or via Google Docs / extensionless copy", async () => {
    const writtenTextFiles = new Map<string, string>();
    const diskContent = new Map<string, { content: string; updatedAt: number }>([
      ["Chapter1.md", { content: "# Original Content", updatedAt: 10000 }],
    ]);

    window.electronAPI = {
      fileExists: vi.fn(async () => true),
      readWorkspaceTree: vi.fn(async () => ({
        folderPaths: [],
        entries: [
          {
            fileName: "Chapter1.md",
            folderPath: "",
            relativePath: "Chapter1.md",
            fullPath: "/vault/Chapter1.md",
            content: diskContent.get("Chapter1.md")!.content,
            contentFormat: "markdown",
            updatedAt: diskContent.get("Chapter1.md")!.updatedAt,
          },
        ],
      })),
      readDirectoryFiles: vi.fn(async (dirPath: string) => {
        if (dirPath === "/vault") {
          return [{ name: "Chapter1.md", fullPath: "/vault/Chapter1.md", isDirectory: false }];
        }
        return [];
      }),
      readFileBase64: vi.fn(async () => ""),
      writeFileContent: vi.fn(async (arg: string | { fullPath: string; content: string }, content?: string) => {
        const fullPath = typeof arg === "string" ? arg : arg.fullPath;
        const body = typeof arg === "string" ? (content || "") : arg.content;
        writtenTextFiles.set(fullPath, body);
        if (fullPath === "/vault/Chapter1.md") {
          diskContent.set("Chapter1.md", { content: body, updatedAt: Date.now() });
        }
        return true;
      }),
      writeFileBase64: vi.fn(async () => true),
      createWorkspaceFolder: vi.fn(async () => true),
    } as unknown as Window["electronAPI"];

    syncEngine.setElectronWorkspacePath("/vault");

    // 1. Initial sync to establish baseline
    const initialLocal = makeNote({
      id: "note-ch1",
      fileName: "Chapter1.md",
      content: "# Original Content",
      updatedAt: 10000,
    });
    let afterFirst: Note[] = [];
    const firstRes = await syncEngine.triggerFullSync(
      [initialLocal],
      (updated) => {
        afterFirst = updated;
      },
      [],
      { pullRemote: true }
    );
    expect(firstRes.status).toBe("synced");
    expect(afterFirst).toHaveLength(1);
    const driveId = afterFirst[0].driveFileId!;
    expect(driveId).toBeTruthy();

    // 2. Simulate editing Chapter1.md directly on Google Drive (newer modifiedTime & content)
    const driveItem = mockDrive.items.get(driveId)!;
    driveItem.content = "# Edited on Google Drive v2";
    driveItem.modifiedTime = new Date(Date.now() + 60000).toISOString();

    let afterSecond: Note[] = [];
    let secondRemoteUpdatedIds: Set<string> | undefined;
    const secondRes = await syncEngine.triggerFullSync(
      afterFirst,
      (updated, meta) => {
        afterSecond = updated;
        secondRemoteUpdatedIds = meta?.remoteUpdatedNoteIds;
      },
      [],
      { pullRemote: true }
    );

    expect(secondRes.status).toBe("synced");
    expect(afterSecond).toHaveLength(1); // MUST remain 1 file (no duplicate!)
    expect(afterSecond[0].id).toBe("note-ch1"); // Exact same note ID updated in-place!
    expect(afterSecond[0].fileName).toBe("Chapter1.md");
    expect(afterSecond[0].content).toBe("# Edited on Google Drive v2");
    expect(secondRemoteUpdatedIds?.has("note-ch1")).toBe(true);
    expect(writtenTextFiles.get("/vault/Chapter1.md")).toBe("# Edited on Google Drive v2");
    expect(mockDrive.items.get(driveId)?.content).toBe("# Edited on Google Drive v2");

    // 3. Simulate opening Chapter1.md in Google Docs on Drive -> creates a newer sibling Google Doc "Chapter1"
    const editedGoogleDoc = mockDrive.addItem({
      id: "drv-gdoc-edited",
      name: "Chapter1",
      mimeType: "application/vnd.google-apps.document",
      parents: [structure.projectId],
      content: "# Edited via Google Docs v3",
      modifiedTime: new Date(Date.now() + 120000).toISOString(),
    });

    let afterThird: Note[] = [];
    let thirdRemoteUpdatedIds: Set<string> | undefined;
    const thirdRes = await syncEngine.triggerFullSync(
      afterSecond,
      (updated, meta) => {
        afterThird = updated;
        thirdRemoteUpdatedIds = meta?.remoteUpdatedNoteIds;
      },
      [],
      { pullRemote: true }
    );

    expect(thirdRes.status).toBe("synced");
    expect(afterThird).toHaveLength(1); // STILL 1 file — merged into Chapter1.md, zero duplicate!
    expect(afterThird[0].id).toBe("note-ch1");
    expect(afterThird[0].fileName).toBe("Chapter1.md");
    expect(afterThird[0].content).toBe("# Edited via Google Docs v3");
    expect(thirdRemoteUpdatedIds?.has("note-ch1")).toBe(true);
    expect(writtenTextFiles.get("/vault/Chapter1.md")).toBe("# Edited via Google Docs v3");
    expect(mockDrive.items.get(editedGoogleDoc.id)?.trashed).toBe(false);
    // And the .md companion on Drive was also updated with the Google Docs edit!
    expect(mockDrive.items.get(driveId)?.content).toBe("# Edited via Google Docs v3");
  });

  it("correctly detects legacy drive.file-only OAuth scope vs full drive scope", () => {
    saveTokenInfo(
      "tok-legacy",
      3600,
      "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email",
      "ref-1"
    );
    expect(hasFullGoogleDriveScope()).toBe(false);
    expect(isLegacyDriveFileOnlyScope()).toBe(true);

    saveTokenInfo(
      "tok-full",
      3600,
      "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.email",
      "ref-2"
    );
    expect(hasFullGoogleDriveScope()).toBe(true);
    expect(isLegacyDriveFileOnlyScope()).toBe(false);
  });

  it("never re-downloads existing local binary/text files on first sync just because Drive upload modifiedTime is later than disk mtime, ignores cache/ folders, uses zero-copy writeFileBuffer, and never loops via scheduleWorkspaceSync", async () => {
    const audioDir = mockDrive.addFolder("Audio", structure.projectId, "fld-audio");
    const cacheDir = mockDrive.addFolder("cache", structure.projectId, "fld-cache");
    const existingWav = mockDrive.addItem({
      id: "drv-wav-1",
      name: "narration.wav",
      mimeType: "audio/wav",
      parents: [audioDir.id],
      content: "fake-wav-bytes",
      modifiedTime: new Date("2026-10-15T10:00:00.000Z").toISOString(),
    });
    const remoteCacheHexWav = mockDrive.addItem({
      id: "drv-cache-hex",
      name: "5291fe8848ee32ab.wav",
      mimeType: "audio/wav",
      parents: [cacheDir.id],
      content: "heavy-cache-bytes",
      modifiedTime: new Date("2026-12-24T09:00:00.000Z").toISOString(),
    });
    const existingMd = mockDrive.addItem({
      id: "drv-md-1",
      name: "ExistingNote.md",
      mimeType: "text/markdown",
      parents: [structure.projectId],
      content: "# Local Existing",
      modifiedTime: new Date("2026-10-15T10:00:00.000Z").toISOString(),
    });
    const brandNewFromDrive = mockDrive.addItem({
      id: "drv-new-1",
      name: "BrandNew.md",
      mimeType: "text/markdown",
      parents: [structure.projectId],
      content: "# Brand New From Drive",
      modifiedTime: new Date("2026-12-24T09:00:00.000Z").toISOString(),
    });
    const brandNewImgFromDrive = mockDrive.addItem({
      id: "drv-new-img",
      name: "diagram.png",
      mimeType: "image/png",
      parents: [structure.projectId],
      content: "png-raw",
      modifiedTime: new Date("2026-12-24T09:00:00.000Z").toISOString(),
    });

    const writeTextSpy = vi.fn(async () => true);
    const writeBase64Spy = vi.fn(async () => true);
    const writeBufferSpy = vi.fn(async () => true);

    window.electronAPI = {
      fileExists: vi.fn(async () => true),
      readWorkspaceTree: vi.fn(async () => ({
        folderPaths: ["Audio", "cache"],
        entries: [
          {
            fileName: "narration.wav",
            folderPath: "Audio",
            relativePath: "Audio/narration.wav",
            fullPath: "/vault/Audio/narration.wav",
            content: "",
            fileType: "binary",
            fileSize: 14,
            // Disk mtime is older than Drive upload modifiedTime (normal for previously uploaded files!)
            updatedAt: new Date("2026-08-01T10:00:00.000Z").getTime(),
          },
          {
            fileName: "local-temp.peaks",
            folderPath: "cache",
            relativePath: "cache/local-temp.peaks",
            fullPath: "/vault/cache/local-temp.peaks",
            content: "",
            fileType: "binary",
            fileSize: 999,
            updatedAt: new Date("2026-08-01T10:00:00.000Z").getTime(),
          },
          {
            fileName: "ExistingNote.md",
            folderPath: "",
            relativePath: "ExistingNote.md",
            fullPath: "/vault/ExistingNote.md",
            content: "# Local Existing",
            contentFormat: "markdown",
            updatedAt: new Date("2026-08-01T10:00:00.000Z").getTime(),
          },
        ],
      })),
      readDirectoryFiles: vi.fn(async (dirPath: string) => {
        if (dirPath === "/vault") {
          return [
            { name: "Audio", fullPath: "/vault/Audio", isDirectory: true },
            { name: "cache", fullPath: "/vault/cache", isDirectory: true },
            { name: "ExistingNote.md", fullPath: "/vault/ExistingNote.md", isDirectory: false },
          ];
        }
        if (dirPath === "/vault/Audio") {
          return [{ name: "narration.wav", fullPath: "/vault/Audio/narration.wav", isDirectory: false }];
        }
        if (dirPath === "/vault/cache") {
          return [{ name: "local-temp.peaks", fullPath: "/vault/cache/local-temp.peaks", isDirectory: false }];
        }
        return [];
      }),
      readFileBase64: vi.fn(async () => btoa("fake-wav-bytes")),
      writeFileContent: writeTextSpy,
      writeFileBase64: writeBase64Spy,
      writeFileBuffer: writeBufferSpy,
      createWorkspaceFolder: vi.fn(async () => true),
    } as unknown as Window["electronAPI"];

    syncEngine.setElectronWorkspacePath("/vault");

    const localNotes: Note[] = [
      makeNote({
        id: "n-wav",
        fileName: "narration.wav",
        folderPath: "Audio",
        content: "",
        fileType: "binary",
        updatedAt: new Date("2026-08-01T10:00:00.000Z").getTime(),
      }),
      makeNote({
        id: "n-md",
        fileName: "ExistingNote.md",
        content: "# Local Existing",
        updatedAt: new Date("2026-08-01T10:00:00.000Z").getTime(),
      }),
    ];

    // Simulate Electron watcher calling scheduleWorkspaceSync when BrandNew.md is written to disk
    const syncSpy = vi.spyOn(syncEngine, "syncAllNotes");
    writeTextSpy.mockImplementation(async () => {
      syncEngine.scheduleWorkspaceSync(10);
      return true;
    });

    syncEngine.setWorkspaceSnapshotProvider(() => ({
      notes: localNotes,
      folderPaths: ["Audio", "cache"],
      isAutoSyncEnabled: true,
      isWorkspaceReady: true,
    }));

    let resultNotes: Note[] = [];
    const res = await syncEngine.triggerFullSync(
      localNotes,
      (updated) => {
        resultNotes = updated;
      },
      ["Audio", "cache"],
      { pullRemote: true }
    );

    expect(res.status).toBe("synced");

    // 1. Existing Audio/narration.wav and ExistingNote.md MUST NOT have been re-downloaded/overwritten
    // 2. Heavy cache/5291fe8848ee32ab.wav MUST NOT be downloaded, and cache/ MUST NOT be trashed on Drive
    expect(writeBase64Spy).not.toHaveBeenCalled();
    expect(writeBufferSpy).toHaveBeenCalledTimes(1); // Only the new diagram.png via zero-copy buffer!
    expect(writeBufferSpy).toHaveBeenCalledWith(
      expect.objectContaining({ fullPath: "/vault/diagram.png" })
    );
    expect(writeTextSpy).toHaveBeenCalledTimes(1);
    expect(writeTextSpy).toHaveBeenCalledWith({
      fullPath: "/vault/BrandNew.md",
      content: "# Brand New From Drive",
    });

    // Only BrandNew.md and diagram.png were pulled; cache files were completely ignored
    expect(resultNotes.map((n) => n.fileName).sort()).toEqual([
      "BrandNew.md",
      "ExistingNote.md",
      "diagram.png",
      "narration.wav",
    ]);
    expect(mockDrive.items.get(existingWav.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(existingMd.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(brandNewFromDrive.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(brandNewImgFromDrive.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(cacheDir.id)?.trashed).toBe(false);
    expect(mockDrive.items.get(remoteCacheHexWav.id)?.trashed).toBe(false);

    // Wait longer than scheduleWorkspaceSync delay -> MUST NOT have looped into a second syncAllNotes!
    await new Promise((r) => setTimeout(r, 60));
    expect(syncSpy).toHaveBeenCalledTimes(1);
  });

  it("PRIVACY: confines Luno root lookup strictly to My Drive root ('root' in parents) and never touches unrelated folders named Luno elsewhere", async () => {
    const unrelatedParent = mockDrive.addFolder("PrivatePersonalDocs", "root", "fld-personal");
    const decoysLuno = mockDrive.addFolder("Luno", unrelatedParent.id, "fld-decoy-luno");
    mockDrive.addItem({
      id: "drv-private-secret",
      name: "SecretTaxReturn.pdf",
      mimeType: "application/pdf",
      parents: [decoysLuno.id],
    });

    clearFolderPathCache();
    localStorage.clear();
    saveUserProfile({ email: "user@example.com", name: "User" });
    saveTokenInfo("valid-access-token", 3600, "https://www.googleapis.com/auth/drive", "valid-refresh-token");

    const resolved = await syncEngine.initializeSync();
    expect(resolved?.rootId).toBe("root-luno");
    expect(resolved?.rootId).not.toBe(decoysLuno.id);
    expect(mockDrive.items.get("drv-private-secret")?.trashed).toBe(false);
  });

  it("importDriveNotes persists downloaded text notes and nested folders to local Electron disk", async () => {
    const notesDir = mockDrive.addFolder("ImportedFolder", structure.projectId, "fld-imp");
    mockDrive.addItem({
      id: "drv-imp-md",
      name: "WelcomeRemote.md",
      mimeType: "text/markdown",
      parents: [notesDir.id],
      content: "# Imported from Drive",
    });

    const writtenTextFiles = new Map<string, string>();
    const createdFolders: string[] = [];
    window.electronAPI = {
      writeFileContent: vi.fn(async (arg: string | { fullPath: string; content: string }, content?: string) => {
        const fullPath = typeof arg === "string" ? arg : arg.fullPath;
        const body = typeof arg === "string" ? (content || "") : arg.content;
        writtenTextFiles.set(fullPath, body);
        return true;
      }),
      createWorkspaceFolder: vi.fn(async (data: { folderPath?: string; folderName: string }) => {
        const rel = data.folderPath ? `${data.folderPath}/${data.folderName}` : data.folderName;
        createdFolders.push(rel);
        return true;
      }),
      readDirectoryFiles: vi.fn(async () => []),
      writeFileBase64: vi.fn(async () => true),
    } as unknown as Window["electronAPI"];

    syncEngine.setElectronWorkspacePath("/vault");

    let importedNotes: Note[] = [];
    let importedFolders: string[] = [];
    await syncEngine.importDriveNotes([], (notes, folderPaths) => {
      importedNotes = notes;
      importedFolders = folderPaths || [];
    });

    expect(createdFolders).toContain("ImportedFolder");
    expect(writtenTextFiles.get("/vault/ImportedFolder/WelcomeRemote.md")).toBe("# Imported from Drive");
    expect(importedFolders).toEqual(["ImportedFolder"]);
    expect(importedNotes).toHaveLength(1);
    expect(importedNotes[0].fileName).toBe("WelcomeRemote.md");
    expect(importedNotes[0].content).toBe("# Imported from Drive");
  });
});
