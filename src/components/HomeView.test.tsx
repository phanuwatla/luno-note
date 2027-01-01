import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import HomeView from "./HomeView";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import type { Note } from "@/hooks/useNotes";

// Polyfill localStorage for Node/JSDOM
const storageMap = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => storageMap.get(key) ?? null,
  setItem: (key: string, val: string) => { storageMap.set(key, String(val)); },
  removeItem: (key: string) => { storageMap.delete(key); },
  clear: () => { storageMap.clear(); },
  key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
  get length() { return storageMap.size; },
};
Object.defineProperty(globalThis, "localStorage", {
  value: localStorageMock,
  writable: true,
});
Object.defineProperty(window, "localStorage", {
  value: localStorageMock,
  writable: true,
});

describe("HomeView Component", () => {
  const mockNotes: Note[] = [
    {
      id: "note-1",
      title: "Sprint 2 - Planning",
      fileName: "Sprint 2 - Planning.md",
      content: "---\ntags: [Work]\n---\nPlanning details",
      createdAt: Date.now() - 10000,
      updatedAt: Date.now() - 5000,
      isFavorite: false,
    },
    {
      id: "note-2",
      title: "Project Roadmap",
      fileName: "Project Roadmap.md",
      content: "---\ntags: [Work, Roadmap]\n---\nProject milestones",
      createdAt: Date.now() - 20000,
      updatedAt: Date.now() - 1000,
      isFavorite: true,
    },
  ];

  it("renders welcome header and template cards", () => {
    const { container } = render(
      <AppSettingsProvider>
        <HomeView
          notes={mockNotes}
          onOpenNote={vi.fn()}
          onCreateWithTemplate={vi.fn()}
        />
      </AppSettingsProvider>
    );

    expect(screen.getAllByText(/Welcome to Luno|ยินดีต้อนรับสู่ Luno/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Daily Note|บันทึกประจำวัน/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("button", { name: /New Canvas|สร้างแคนวาสใหม่/i })).toBeNull();
    expect(screen.getAllByText(/To-Do List|รายการสิ่งที่ต้องทำ/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Meeting Notes|บันทึกการประชุม/i).length).toBeGreaterThanOrEqual(1);
    // Split-Peek miniature previews render for all 6 Home starter cards (5 templates + blank)
    expect(container.querySelectorAll('[data-template-mini-preview="true"]').length).toBe(6);
  });

  it("renders recent notes and favorite notes separately", () => {
    render(
      <AppSettingsProvider>
        <HomeView
          notes={mockNotes}
          onOpenNote={vi.fn()}
        />
      </AppSettingsProvider>
    );

    expect(screen.getByText("Sprint 2 - Planning")).toBeInTheDocument();
    expect(screen.getAllByText("Project Roadmap").length).toBeGreaterThanOrEqual(1);
  });

  it("triggers template creation callback when clicking a template card", () => {
    const handleCreateWithTemplate = vi.fn();
    render(
      <AppSettingsProvider>
        <HomeView
          notes={mockNotes}
          onOpenNote={vi.fn()}
          onCreateWithTemplate={handleCreateWithTemplate}
        />
      </AppSettingsProvider>
    );

    const dailyNoteCard = screen.getByText(/Daily Note|บันทึกประจำวัน/i).closest("div");
    if (dailyNoteCard) {
      fireEvent.click(dailyNoteCard);
      expect(handleCreateWithTemplate).toHaveBeenCalledWith("daily", undefined, "lucide:Calendar", "#10b981");
    }
  });

  it("triggers note open when clicking a note item", () => {
    const handleOpenNote = vi.fn();
    render(
      <AppSettingsProvider>
        <HomeView
          notes={mockNotes}
          onOpenNote={handleOpenNote}
        />
      </AppSettingsProvider>
    );

    const noteElement = screen.getByText("Sprint 2 - Planning");
    fireEvent.click(noteElement);
    expect(handleOpenNote).toHaveBeenCalledWith("note-1");
  });

  it("triggers toggle favorite when clicking the star icon", () => {
    const handleToggleFavorite = vi.fn();
    render(
      <AppSettingsProvider>
        <HomeView
          notes={mockNotes}
          onOpenNote={vi.fn()}
          onToggleFavorite={handleToggleFavorite}
        />
      </AppSettingsProvider>
    );

    const starButtons = screen.getAllByRole("button", { name: /Unstar note|ยกเลิกติดดาว/i });
    expect(starButtons.length).toBeGreaterThan(0);
    fireEvent.click(starButtons[0]);
    expect(handleToggleFavorite).toHaveBeenCalledWith("note-2");
  });

  it("filters notes in real time when typing in search box", () => {
    render(
      <AppSettingsProvider>
        <HomeView
          notes={mockNotes}
          onOpenNote={vi.fn()}
        />
      </AppSettingsProvider>
    );

    const searchInput = screen.getByPlaceholderText(/Search notes|ค้นหาโน้ต/i);
    expect(searchInput).toBeInTheDocument();

    // Type "Sprint"
    fireEvent.change(searchInput, { target: { value: "Sprint" } });
    expect(screen.getByText("Sprint 2 - Planning")).toBeInTheDocument();

    // Type non-existent query
    fireEvent.change(searchInput, { target: { value: "Nonexistent" } });
    expect(screen.queryByText("Sprint 2 - Planning")).not.toBeInTheDocument();
  });

  it("displays OS user account username in greeting when available", async () => {
    const winWithElectron = window as unknown as {
      electronAPI?: { getOsUserInfo?: () => Promise<{ username: string }> };
    };
    winWithElectron.electronAPI = {
      getOsUserInfo: vi.fn().mockResolvedValue({ username: "LENOVO" }),
    };

    render(
      <AppSettingsProvider>
        <HomeView
          notes={mockNotes}
          onOpenNote={vi.fn()}
        />
      </AppSettingsProvider>
    );

    expect(await screen.findByText(/LENOVO/)).toBeInTheDocument();
    delete winWithElectron.electronAPI;
  });

  it("prioritizes custom userName from settings over OS username", async () => {
    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({ userName: "MyCustomName" })
    );

    const winWithElectron = window as unknown as {
      electronAPI?: { getOsUserInfo?: () => Promise<{ username: string }> };
    };
    winWithElectron.electronAPI = {
      getOsUserInfo: vi.fn().mockResolvedValue({ username: "LENOVO" }),
    };

    render(
      <AppSettingsProvider>
        <HomeView
          notes={mockNotes}
          onOpenNote={vi.fn()}
        />
      </AppSettingsProvider>
    );

    expect(await screen.findByText(/MyCustomName/)).toBeInTheDocument();
    expect(screen.queryByText(/LENOVO/)).not.toBeInTheDocument();

    localStorage.removeItem("notes-app-settings");
    delete winWithElectron.electronAPI;
  });
});

describe("HomeView dynamic fit-to-card item count", () => {
  const OriginalResizeObserver = globalThis.ResizeObserver;
  const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
  const originalClientHeightDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "clientHeight"
  );

  const makeManyNotes = (count: number): Note[] => {
    const base = 1_700_000_000_000;
    return Array.from({ length: count }, (_, i) => ({
      id: `note-${i + 1}`,
      title: `Note ${String(i + 1).padStart(2, "0")}`,
      fileName: `Note ${String(i + 1).padStart(2, "0")}.md`,
      content: `Content ${i + 1}`,
      createdAt: base - i * 1000,
      updatedAt: base - i * 1000,
      isFavorite: true,
    }));
  };

  const setupLayoutMock = (options: {
    getListHeight: (kind: "recent" | "favorite") => number;
    getRowHeight?: (index: number, kind: "recent" | "favorite") => number;
  }) => {
    const callbacks: ResizeObserverCallback[] = [];
    const observedElements = new Set<Element>();

    globalThis.ResizeObserver = class MockResizeObserver {
      private cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
        callbacks.push(cb);
      }
      observe(target: Element) {
        observedElements.add(target);
      }
      unobserve(target: Element) {
        observedElements.delete(target);
      }
      disconnect() {
        observedElements.clear();
      }
    } as unknown as typeof ResizeObserver;

    const getKind = (el: Element | null): "recent" | "favorite" | null => {
      if (!el) return null;
      if (el.hasAttribute("data-home-recent-list")) return "recent";
      if (el.hasAttribute("data-home-favorite-list")) return "favorite";
      return null;
    };

    const getRowHeight = options.getRowHeight ?? (() => 38);

    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get() {
        const kind = getKind(this);
        if (kind) return options.getListHeight(kind);
        return originalClientHeightDescriptor?.get ? originalClientHeightDescriptor.get.call(this) : 0;
      },
    });

    HTMLElement.prototype.getBoundingClientRect = function () {
      const kind = getKind(this);
      if (kind) {
        const height = options.getListHeight(kind);
        const width = height > 0 ? 420 : 0;
        return {
          top: 0,
          left: 0,
          width,
          height,
          right: width,
          bottom: height,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }

      const parentKind = getKind(this.parentElement);
      if (parentKind && this.parentElement) {
        const listHeight = options.getListHeight(parentKind);
        if (listHeight <= 0) {
          return {
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            right: 0,
            bottom: 0,
            x: 0,
            y: 0,
            toJSON: () => ({}),
          } as DOMRect;
        }
        const index = Array.prototype.indexOf.call(this.parentElement.children, this);
        let top = 4;
        for (let i = 0; i < index; i++) {
          top += getRowHeight(i, parentKind) + 2;
        }
        const rowHeight = getRowHeight(index, parentKind);
        const bottom = top + rowHeight;
        return {
          top,
          left: 0,
          width: 400,
          height: rowHeight,
          right: 400,
          bottom,
          x: 0,
          y: top,
          toJSON: () => ({}),
        } as DOMRect;
      }

      return originalGetBoundingClientRect.call(this);
    };

    return {
      triggerResize: () => {
        act(() => {
          callbacks.forEach((cb) => cb([], {} as ResizeObserver));
        });
      },
    };
  };

  afterEach(() => {
    globalThis.ResizeObserver = OriginalResizeObserver;
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
    if (originalClientHeightDescriptor) {
      Object.defineProperty(HTMLElement.prototype, "clientHeight", originalClientHeightDescriptor);
    }
  });

  it("renders more than 6 items to fill a tall card without rendering all items", () => {
    setupLayoutMock({ getListHeight: () => 404 }); // 4 + 9*40 + 38 = 402 <= 404 (10 items fit)
    const notes = makeManyNotes(15);

    const { container } = render(
      <AppSettingsProvider>
        <HomeView notes={notes} onOpenNote={vi.fn()} />
      </AppSettingsProvider>
    );

    const recentList = container.querySelector('[data-home-recent-list="true"]')!;
    const favoriteList = container.querySelector('[data-home-favorite-list="true"]')!;

    expect(recentList.children.length).toBe(10);
    expect(favoriteList.children.length).toBe(10);
    expect(recentList.className).toContain("overflow-hidden");
    expect(favoriteList.className).toContain("overflow-hidden");
  });

  it("reduces visible items below 6 when card height is short", () => {
    setupLayoutMock({ getListHeight: () => 130 }); // 4 + 2*40 + 38 = 122 <= 130 (3 items fit)
    const notes = makeManyNotes(15);

    const { container } = render(
      <AppSettingsProvider>
        <HomeView notes={notes} onOpenNote={vi.fn()} />
      </AppSettingsProvider>
    );

    const recentList = container.querySelector('[data-home-recent-list="true"]')!;
    const favoriteList = container.querySelector('[data-home-favorite-list="true"]')!;

    expect(recentList.children.length).toBe(3);
    expect(favoriteList.children.length).toBe(3);
  });

  it("dynamically updates fitted items on resize and preserves count while hidden", () => {
    let listHeight = 204; // 5 items (4 + 4*40 + 38 = 202)
    const { triggerResize } = setupLayoutMock({ getListHeight: () => listHeight });
    const notes = makeManyNotes(15);

    const { container } = render(
      <AppSettingsProvider>
        <HomeView notes={notes} onOpenNote={vi.fn()} />
      </AppSettingsProvider>
    );

    const recentList = container.querySelector('[data-home-recent-list="true"]')!;
    const favoriteList = container.querySelector('[data-home-favorite-list="true"]')!;

    expect(recentList.children.length).toBe(5);
    expect(favoriteList.children.length).toBe(5);

    // Grow container to fit 10 items
    listHeight = 404;
    triggerResize();
    expect(recentList.children.length).toBe(10);
    expect(favoriteList.children.length).toBe(10);

    // Simulate switching tab away (display: none -> 0x0): should preserve 10 items
    listHeight = 0;
    triggerResize();
    expect(recentList.children.length).toBe(10);
    expect(favoriteList.children.length).toBe(10);

    // Restore visibility at smaller height (6 items: 4 + 5*40 + 38 = 242 <= 244)
    listHeight = 244;
    triggerResize();
    expect(recentList.children.length).toBe(6);
    expect(favoriteList.children.length).toBe(6);
  });

  it("measures mixed row heights accurately (e.g. tagged vs untagged items)", () => {
    // Rows 0..3 are 44px tall, remaining rows are 34px tall.
    // Total for 7 items: 4 + (44+2)*4 + (34+2)*2 + 34 = 4 + 184 + 72 + 34 = 294px
    // 8th item bottom: 294 + 2 + 34 = 330px > 300px
    setupLayoutMock({
      getListHeight: () => 300,
      getRowHeight: (index) => (index < 4 ? 44 : 34),
    });
    const notes = makeManyNotes(15);

    const { container } = render(
      <AppSettingsProvider>
        <HomeView notes={notes} onOpenNote={vi.fn()} />
      </AppSettingsProvider>
    );

    const recentList = container.querySelector('[data-home-recent-list="true"]')!;
    expect(recentList.children.length).toBe(7);
  });

  it("keeps full scrollable results when searching and restores fitted count on clear", () => {
    setupLayoutMock({ getListHeight: () => 130 }); // fits 3 items
    const notes = makeManyNotes(15);

    const { container } = render(
      <AppSettingsProvider>
        <HomeView notes={notes} onOpenNote={vi.fn()} />
      </AppSettingsProvider>
    );

    const recentList = container.querySelector('[data-home-recent-list="true"]')!;
    expect(recentList.children.length).toBe(3);

    const searchInput = screen.getByPlaceholderText(/Search notes|ค้นหาโน้ต/i);
    fireEvent.change(searchInput, { target: { value: "Note" } });

    expect(recentList.children.length).toBe(15);
    expect(recentList.className).toContain("overflow-y-auto");

    fireEvent.change(searchInput, { target: { value: "" } });
    expect(recentList.children.length).toBe(3);
    expect(recentList.className).toContain("overflow-hidden");
  });
});

describe("HomeView Luno-opened Recent Files & Workspace Visibility", () => {
  const workspaceNotes: Note[] = [
    {
      id: "ext-wav-1",
      title: "eee76991ca69a915",
      fileName: "eee76991ca69a915.wav",
      folderPath: "PSYC-Explore/Chapter 2/Video/Edited/chapter2_part1/cache/audio",
      fileType: "binary",
      content: "",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_900_000_000_000, // Modified externally much more recently
    },
    {
      id: "note-luno-1",
      title: "gino_poster",
      fileName: "gino_poster.jpeg",
      folderPath: "",
      fileType: "image",
      content: "",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_001_000,
    },
    {
      id: "note-luno-2",
      title: "Progress Term 2",
      fileName: "Progress Term 2.md",
      folderPath: "",
      content: "# Progress",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_005_000,
    },
    {
      id: "hidden-attachment",
      title: "secret-image",
      fileName: "secret-image.png",
      folderPath: "attachments",
      fileType: "image",
      content: "",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_950_000_000_000,
    },
    {
      id: "hidden-singular-attachment",
      title: "clip",
      fileName: "clip.png",
      folderPath: "attachment",
      fileType: "image",
      content: "",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_960_000_000_000,
    },
    {
      id: "hidden-dotfile",
      title: ".gitignore",
      fileName: ".gitignore",
      folderPath: "",
      content: "",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_970_000_000_000,
    },
    {
      id: "img:in-memory-attachment",
      title: "inline-preview",
      fileName: "inline-preview.png",
      folderPath: "",
      fileType: "image",
      content: "",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_980_000_000_000,
    },
  ];

  it("shows ONLY files opened from Luno (ordered by openedAt) and ignores externally modified files", () => {
    const { container } = render(
      <AppSettingsProvider>
        <HomeView
          notes={workspaceNotes}
          recentFiles={[
            { path: "gino_poster.jpeg", openedAt: 1_800_000_020_000 },
            { path: "Progress Term 2.md", openedAt: 1_800_000_010_000 },
            { path: "attachments/secret-image.png", openedAt: 1_800_000_090_000 },
            { path: "attachment/clip.png", openedAt: 1_800_000_095_000 },
            { path: ".gitignore", openedAt: 1_800_000_096_000 },
            { path: "deleted-note.md", openedAt: 1_800_000_099_000 },
          ]}
          rootFolderName="phanuwatla's workspace"
          onOpenNote={vi.fn()}
        />
      </AppSettingsProvider>
    );

    const recentList = container.querySelector('[data-home-recent-list="true"]')!;
    expect(recentList.children.length).toBe(2);
    expect(recentList.children[0].textContent).toContain("gino_poster");
    expect(recentList.children[1].textContent).toContain("Progress Term 2");

    expect(screen.queryByText("eee76991ca69a915")).toBeNull();
    expect(screen.queryByText("secret-image")).toBeNull();
    expect(screen.queryByText("clip")).toBeNull();
    expect(screen.queryByText(".gitignore")).toBeNull();
    expect(screen.queryByText("inline-preview")).toBeNull();
  });

  it("shows empty state when no files have been opened from Luno yet even if external disk files exist", () => {
    const { container } = render(
      <AppSettingsProvider>
        <HomeView
          notes={workspaceNotes}
          recentFiles={[]}
          rootFolderName="phanuwatla's workspace"
          onOpenNote={vi.fn()}
        />
      </AppSettingsProvider>
    );

    expect(container.querySelector('[data-home-recent-list="true"]')).toBeNull();
    expect(screen.queryByText("eee76991ca69a915")).toBeNull();
    expect(screen.getByText(/No recent files yet|ยังไม่มีไฟล์ล่าสุด/i)).toBeInTheDocument();
  });

  it("hides all recent files when no workspace is open (rootFolderName is null)", () => {
    const { container } = render(
      <AppSettingsProvider>
        <HomeView
          notes={workspaceNotes}
          recentFiles={[{ path: "Progress Term 2.md", openedAt: 1_800_000_010_000 }]}
          rootFolderName={null}
          onOpenNote={vi.fn()}
        />
      </AppSettingsProvider>
    );

    expect(container.querySelector('[data-home-recent-list="true"]')).toBeNull();
    expect(screen.queryByText("Progress Term 2")).toBeNull();
  });

  it("excludes hidden and non-workspace files even during Home search while allowing search of visible workspace notes", () => {
    render(
      <AppSettingsProvider>
        <HomeView
          notes={workspaceNotes}
          recentFiles={[]}
          rootFolderName="phanuwatla's workspace"
          onOpenNote={vi.fn()}
        />
      </AppSettingsProvider>
    );

    const searchInput = screen.getByPlaceholderText(/Search notes|ค้นหาโน้ต/i);

    fireEvent.change(searchInput, { target: { value: "Progress" } });
    expect(screen.getByText("Progress Term 2")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "secret-image" } });
    expect(screen.queryByText("secret-image")).toBeNull();

    fireEvent.change(searchInput, { target: { value: "inline-preview" } });
    expect(screen.queryByText("inline-preview")).toBeNull();
  });
});
