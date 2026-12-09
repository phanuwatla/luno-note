import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  clearFolderPathCache,
  uploadDriveNoteFile,
  reconcileDriveWorkspace,
  LunoFolderStructure,
} from "@/lib/googleDriveApi";
import { syncEngine } from "@/lib/googleDriveSync";
import { saveTokenInfo, saveUserProfile, clearTokenInfo } from "@/lib/googleDriveAuth";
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
    const root = this.addFolder("Luno", undefined, "root-luno");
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
  });
});
