import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Note } from "@/hooks/useNotes";
import {
  getNoteWorkspaceRelativePath,
  isAiEligibleWorkspaceNote,
  isCacheOrGeneratedWorkspaceFileName,
  isCacheOrGeneratedWorkspaceFolderPath,
  isHiddenWorkspaceFileName,
  isHiddenWorkspaceFolderPath,
  isHiddenWorkspaceRelativePath,
  isWorkspaceVisibleNote,
  normalizeWorkspaceRelativePath,
} from "./workspaceVisibility";
import {
  MAX_RECENT_FILES,
  buildRecentFilesFromSession,
  createEmptyRecentFilesState,
  loadWorkspaceRecentFiles,
  mergeRecentFilesStates,
  recordRecentFileOpen,
  removeRecentFilePath,
  removeRecentFolderPath,
  renameRecentFilePath,
  renameRecentFolderPath,
  resolveVisibleRecentNotes,
  saveWorkspaceRecentFiles,
} from "./workspaceRecentFiles";

function makeNote(overrides: Partial<Note> & { id: string }): Note {
  return {
    title: overrides.title ?? overrides.fileName ?? "Untitled",
    content: "",
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  };
}

describe("workspaceVisibility", () => {
  it("normalizes relative paths and rejects traversal segments", () => {
    expect(normalizeWorkspaceRelativePath("Docs\\Sub//note.md")).toBe("Docs/Sub/note.md");
    expect(normalizeWorkspaceRelativePath("./Docs/note.md")).toBe("Docs/note.md");
    expect(normalizeWorkspaceRelativePath("/Docs/note.md/")).toBe("Docs/note.md");
    expect(normalizeWorkspaceRelativePath("../secret.md")).toBe("");
    expect(normalizeWorkspaceRelativePath("Docs/../secret.md")).toBe("");
    expect(normalizeWorkspaceRelativePath("   ")).toBe("");
  });

  it("identifies hidden workspace folders matching Sidebar rules", () => {
    expect(isHiddenWorkspaceFolderPath("attachments")).toBe(true);
    expect(isHiddenWorkspaceFolderPath("Docs/attachments/images")).toBe(true);
    expect(isHiddenWorkspaceFolderPath("attachment")).toBe(true);
    expect(isHiddenWorkspaceFolderPath(".attachments")).toBe(true);
    expect(isHiddenWorkspaceFolderPath(".attachment")).toBe(true);
    expect(isHiddenWorkspaceFolderPath("assets")).toBe(true);
    expect(isHiddenWorkspaceFolderPath(".luno")).toBe(true);
    expect(isHiddenWorkspaceFolderPath(".obsidian/plugins")).toBe(true);
    expect(isHiddenWorkspaceFolderPath("node_modules/pkg")).toBe(true);
    expect(isHiddenWorkspaceFolderPath("dist-desktop")).toBe(true);

    expect(isHiddenWorkspaceFolderPath("")).toBe(false);
    expect(isHiddenWorkspaceFolderPath("Docs/Meetings")).toBe(false);
    expect(isHiddenWorkspaceFolderPath("PSYC-Explore/Chapter 2")).toBe(false);
  });

  it("identifies hidden, OS, and temp file names", () => {
    expect(isHiddenWorkspaceFileName(".gitignore")).toBe(true);
    expect(isHiddenWorkspaceFileName(".DS_Store")).toBe(true);
    expect(isHiddenWorkspaceFileName("~$Report.docx")).toBe(true);
    expect(isHiddenWorkspaceFileName("draft.tmp")).toBe(true);
    expect(isHiddenWorkspaceFileName("notes.swp")).toBe(true);
    expect(isHiddenWorkspaceFileName("file.crdownload")).toBe(true);
    expect(isHiddenWorkspaceFileName("file.crswap")).toBe(true);
    expect(isHiddenWorkspaceFileName("Thumbs.db")).toBe(true);
    expect(isHiddenWorkspaceFileName("desktop.ini")).toBe(true);

    expect(isHiddenWorkspaceFileName("โปรเกสเทอม 2.md")).toBe(false);
    expect(isHiddenWorkspaceFileName("gino_poster.jpeg")).toBe(false);
    expect(isHiddenWorkspaceFileName(undefined)).toBe(false);
  });

  it("filters non-workspace notes consistently via isWorkspaceVisibleNote", () => {
    expect(isWorkspaceVisibleNote(makeNote({ id: "n1", fileName: "Note.md" }))).toBe(true);
    expect(
      isWorkspaceVisibleNote(makeNote({ id: "n2", fileName: "Secret.md", isLocked: true }))
    ).toBe(true);
    expect(
      isWorkspaceVisibleNote(makeNote({ id: "home", fileName: "Home", fileType: "home" }))
    ).toBe(false);
    expect(
      isWorkspaceVisibleNote(makeNote({ id: "web:https://example.com", fileType: "web-viewer" }))
    ).toBe(false);
    expect(
      isWorkspaceVisibleNote(makeNote({ id: "img:abc", fileName: "photo.png", fileType: "image" }))
    ).toBe(false);
    expect(
      isWorkspaceVisibleNote(
        makeNote({ id: "att-1", fileName: "clip.png", folderPath: "attachments", fileType: "image" })
      )
    ).toBe(false);
    expect(
      isWorkspaceVisibleNote(
        makeNote({ id: "att-2", fileName: "clip.png", folderPath: "attachment", fileType: "image" })
      )
    ).toBe(false);
    expect(
      isWorkspaceVisibleNote(
        makeNote({ id: "dot-1", fileName: ".env", folderPath: "" })
      )
    ).toBe(false);
    expect(isHiddenWorkspaceRelativePath("attachments/photo.png")).toBe(true);
    expect(isHiddenWorkspaceRelativePath("Docs/plan.md")).toBe(false);
    expect(getNoteWorkspaceRelativePath(makeNote({ id: "n3", folderPath: "Docs", fileName: "a.md" }))).toBe(
      "Docs/a.md"
    );
  });

  it("excludes cache, temp, build, and generated folders/files for Luno AI via isAiEligibleWorkspaceNote", () => {
    expect(isCacheOrGeneratedWorkspaceFolderPath("Chapter 1/Video/Edited/chapter1_part1/cache/audio")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFolderPath("Video/render-cache")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFolderPath("Project/media_cache/thumbs")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFolderPath("app/__pycache__")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFolderPath("tmp/exports")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFolderPath("attachments")).toBe(true);

    // Legitimate user folders containing "Cache" as a normal topic word remain eligible
    expect(isCacheOrGeneratedWorkspaceFolderPath("Engineering/Redis Cache")).toBe(false);
    expect(isCacheOrGeneratedWorkspaceFolderPath("Notes/cache_notes")).toBe(false);
    expect(isCacheOrGeneratedWorkspaceFolderPath("Chapter 1/Script")).toBe(false);

    expect(isCacheOrGeneratedWorkspaceFileName("532c692d.peaks")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFileName("index.cache")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFileName("CACHEDIR.TAG")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFileName("module.pyc")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFileName("tsconfig.tsbuildinfo")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFileName("bundle.js.map")).toBe(true);
    expect(isCacheOrGeneratedWorkspaceFileName("Meta Prompt Guide.md")).toBe(false);

    expect(
      isAiEligibleWorkspaceNote(
        makeNote({
          id: "cache-audio",
          fileName: "eee76991ca69a915.wav",
          folderPath: "Chapter 2/Video/Edited/chapter2_part1/cache/audio",
          fileType: "binary",
        })
      )
    ).toBe(false);
    expect(
      isAiEligibleWorkspaceNote(
        makeNote({ id: "peaks-1", fileName: "clip.peaks", folderPath: "Audio", fileType: "binary" })
      )
    ).toBe(false);
    expect(
      isAiEligibleWorkspaceNote(
        makeNote({ id: "real-note", fileName: "Overview.md", folderPath: "Engineering/Redis Cache" })
      )
    ).toBe(true);
    expect(
      isAiEligibleWorkspaceNote(
        makeNote({ id: "locked-real", fileName: "Secret.md", folderPath: "Private", isLocked: true })
      )
    ).toBe(true);
  });
});

describe("workspaceRecentFiles", () => {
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

  let originalElectronAPI: typeof window.electronAPI;

  beforeEach(() => {
    storageMap.clear();
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    originalElectronAPI = window.electronAPI;
    delete window.electronAPI;
  });

  afterEach(() => {
    if (originalElectronAPI !== undefined) {
      window.electronAPI = originalElectronAPI;
    } else {
      delete window.electronAPI;
    }
  });

  it("records visible Luno-opened files newest-first and rejects hidden/virtual/traversal paths", () => {
    let state = createEmptyRecentFilesState();
    state = recordRecentFileOpen(state, "Docs/a.md", 1000);
    state = recordRecentFileOpen(state, "b.md", 2000);
    // Re-opening a.md moves it to top with updated timestamp (case-insensitive dedupe)
    state = recordRecentFileOpen(state, "docs/a.md", 3000);
    // Hidden/virtual/traversal paths must be ignored
    state = recordRecentFileOpen(state, "attachments/pic.png", 4000);
    state = recordRecentFileOpen(state, "attachment/audio.wav", 4100);
    state = recordRecentFileOpen(state, ".luno/settings.json", 4200);
    state = recordRecentFileOpen(state, ".hidden.md", 4300);
    state = recordRecentFileOpen(state, "home", 4400);
    state = recordRecentFileOpen(state, "web:https://example.com", 4500);
    state = recordRecentFileOpen(state, "../outside.md", 4600);
    state = recordRecentFileOpen(state, "img:inline", 4700);

    expect(state.items).toEqual([
      { path: "docs/a.md", openedAt: 3000 },
      { path: "b.md", openedAt: 2000 },
    ]);
  });

  it("caps recent files at MAX_RECENT_FILES", () => {
    let state = createEmptyRecentFilesState();
    for (let i = 0; i < MAX_RECENT_FILES + 20; i++) {
      state = recordRecentFileOpen(state, `note-${i}.md`, 1000 + i);
    }
    expect(state.items).toHaveLength(MAX_RECENT_FILES);
    expect(state.items[0].path).toBe(`note-${MAX_RECENT_FILES + 19}.md`);
  });

  it("updates paths on rename/move and removes entries deleted or moved into hidden folders", () => {
    let state = createEmptyRecentFilesState();
    state = recordRecentFileOpen(state, "Docs/spec.md", 1000);
    state = recordRecentFileOpen(state, "Docs/Sub/plan.md", 2000);
    state = recordRecentFileOpen(state, "root.md", 3000);

    state = renameRecentFilePath(state, "Docs/spec.md", "Docs/spec-v2.md");
    expect(state.items.map((i) => i.path)).toEqual(["root.md", "Docs/Sub/plan.md", "Docs/spec-v2.md"]);

    // Moving into a hidden folder removes it from recent files
    state = renameRecentFilePath(state, "Docs/spec-v2.md", "attachments/spec-v2.md");
    expect(state.items.map((i) => i.path)).toEqual(["root.md", "Docs/Sub/plan.md"]);

    // Folder rename updates nested entries
    state = renameRecentFolderPath(state, "Docs", "Archive/Docs");
    expect(state.items.map((i) => i.path)).toEqual(["root.md", "Archive/Docs/Sub/plan.md"]);

    // Folder delete removes nested entries
    state = removeRecentFolderPath(state, "Archive");
    expect(state.items.map((i) => i.path)).toEqual(["root.md"]);

    // File delete removes matching entry
    state = removeRecentFilePath(state, "root.md");
    expect(state.items).toEqual([]);
  });

  it("resolves ONLY Luno-opened visible workspace notes and excludes externally modified or hidden files", () => {
    const notes: Note[] = [
      makeNote({
        id: "external-wav-1",
        fileName: "eee76991ca69a915.wav",
        folderPath: "PSYC-Explore/Chapter 2/Video/Edited/chapter2_part1/cache/audio",
        fileType: "binary",
        updatedAt: 9_999_999_999_999, // Modified externally much more recently!
      }),
      makeNote({
        id: "opened-older-disk",
        fileName: "gino_poster.jpeg",
        folderPath: "",
        fileType: "image",
        updatedAt: 1_000_000, // Old disk mtime, but opened most recently in Luno
      }),
      makeNote({
        id: "opened-progress",
        fileName: "โปรเกสเทอม 2.md",
        folderPath: "",
        updatedAt: 5_000_000,
      }),
      makeNote({
        id: "hidden-att",
        fileName: "cover.png",
        folderPath: "attachments",
        fileType: "image",
        updatedAt: 8_000_000,
      }),
      makeNote({
        id: "img-mem",
        fileName: "inline.png",
        folderPath: "",
        fileType: "image",
        updatedAt: 8_500_000,
      }),
      makeNote({
        id: "img:attached-tab",
        fileName: "preview.png",
        folderPath: "",
        fileType: "image",
        updatedAt: 9_000_000,
      }),
    ];

    const recentFiles = [
      { path: "gino_poster.jpeg", openedAt: 20_000 },
      { path: "โปรเกสเทอม 2.md", openedAt: 10_000 },
      { path: "deleted-note.md", openedAt: 30_000 },
      { path: "attachments/cover.png", openedAt: 40_000 },
      { path: "img:attached-tab", openedAt: 50_000 },
    ];

    const resolved = resolveVisibleRecentNotes(notes, recentFiles, { rootFolderName: "MyWorkspace" });

    expect(resolved.map((r) => ({ id: r.note.id, openedAt: r.openedAt }))).toEqual([
      { id: "opened-older-disk", openedAt: 20_000 },
      { id: "opened-progress", openedAt: 10_000 },
    ]);

    // When no workspace is open (rootFolderName === null), nothing is shown
    expect(resolveVisibleRecentNotes(notes, recentFiles, { rootFolderName: null })).toEqual([]);
  });

  it("bootstraps from legacy session.json openTabs (only visible Luno tabs, never virtual/hidden)", () => {
    const bootstrapped = buildRecentFilesFromSession({
      openTabs: ["home", "settings", "attachments/pic.png", "review.md", "gino_poster.jpeg"],
      activeTab: "gino_poster.jpeg",
      updatedAt: 1_798_132_095_199,
    });

    expect(bootstrapped.items.map((i) => i.path)).toEqual(["gino_poster.jpeg", "review.md"]);
    expect(bootstrapped.items[0].openedAt).toBeGreaterThan(bootstrapped.items[1].openedAt);
  });

  it("persists and loads .luno/recent-files.json in Electron with workspace isolation", async () => {
    const files = new Map<string, string>();
    window.electronAPI = {
      getSavedWorkspace: vi.fn(async () => ({ folderPath: "E:/ws-a", folderName: "ws-a" })),
      writeFileContent: vi.fn(async ({ fullPath, content }: { fullPath: string; content: string }) => {
        files.set(fullPath, content);
        return true;
      }),
      readFileContent: vi.fn(async (fullPath: string) => files.get(fullPath) ?? ""),
    } as unknown as typeof window.electronAPI;

    let state = createEmptyRecentFilesState();
    state = recordRecentFileOpen(state, "Notes/welcome.md", 5000);
    await saveWorkspaceRecentFiles(null, state, "E:/ws-a");

    expect(files.has("E:/ws-a/.luno/recent-files.json")).toBe(true);

    const loadedA = await loadWorkspaceRecentFiles(null, "E:/ws-a");
    expect(loadedA.items).toEqual([{ path: "Notes/welcome.md", openedAt: 5000 }]);

    // Workspace B must NOT inherit Workspace A's recent files
    const loadedB = await loadWorkspaceRecentFiles(null, "E:/ws-b");
    expect(loadedB.items).toEqual([]);
  });

  it("bootstraps once from .luno/session.json when .luno/recent-files.json does not exist yet", async () => {
    const files = new Map<string, string>([
      [
        "E:/ws-legacy/.luno/session.json",
        JSON.stringify({
          openTabs: ["home", "settings", "luno-ai", "gino_poster.jpeg"],
          activeTab: "gino_poster.jpeg",
          updatedAt: 1_798_132_095_199,
        }),
      ],
    ]);

    window.electronAPI = {
      getSavedWorkspace: vi.fn(async () => ({ folderPath: "E:/ws-legacy", folderName: "ws-legacy" })),
      readFileContent: vi.fn(async (fullPath: string) => files.get(fullPath) ?? ""),
    } as unknown as typeof window.electronAPI;

    const loaded = await loadWorkspaceRecentFiles(null, "E:/ws-legacy");
    expect(loaded.items).toEqual([{ path: "gino_poster.jpeg", openedAt: 1_798_132_095_199 }]);
  });

  it("merges in-memory and disk recent files keeping the newest timestamp per path", () => {
    const inMemory = recordRecentFileOpen(createEmptyRecentFilesState(), "a.md", 5000);
    const fromDisk = recordRecentFileOpen(
      recordRecentFileOpen(createEmptyRecentFilesState(), "a.md", 2000),
      "b.md",
      4000
    );
    const merged = mergeRecentFilesStates(inMemory, fromDisk);
    expect(merged.items).toEqual([
      { path: "a.md", openedAt: 5000 },
      { path: "b.md", openedAt: 4000 },
    ]);
  });
});
