import { describe, expect, it, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import Sidebar from "./Sidebar";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";

describe("Sidebar workspace folder rendering when empty", () => {
  const storageMap = new Map<string, string>();
  const localStorageMock: Storage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => { storageMap.set(key, String(value)); },
    removeItem: (key: string) => { storageMap.delete(key); },
    clear: () => { storageMap.clear(); },
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    get length() { return storageMap.size; },
  };

  beforeEach(() => {
    storageMap.clear();
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    if (typeof global.DOMRect === "undefined" || !global.DOMRect.fromRect) {
      global.DOMRect = class DOMRect {
        x = 0; y = 0; width = 0; height = 0; top = 0; right = 0; bottom = 0; left = 0;
        constructor(x = 0, y = 0, width = 0, height = 0) {
          this.x = x; this.y = y; this.width = width; this.height = height;
          this.top = y; this.right = x + width; this.bottom = y + height; this.left = x;
        }
        static fromRect(other?: any) {
          return new DOMRect(other?.x, other?.y, other?.width, other?.height);
        }
        toJSON() { return JSON.stringify(this); }
      } as any;
      window.DOMRect = global.DOMRect;
    }
  });
  it("renders workspace folder name when openedFolderName is provided and notes are empty", () => {
    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={[]}
            folderPaths={[]}
            activeNoteId={null}
            openedFolderName="My Test Workspace"
            onSelect={() => {}}
            onCreate={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // The root folder name "My Test Workspace" should be visible in the workspace tree
    expect(screen.getByText("My Test Workspace")).toBeDefined();
  });

  it("does not auto-expand subfolders when opening a workspace with subfolder paths", () => {
    const notes = [
      {
        id: "note-1",
        title: "Child Note",
        fileName: "Child Note.md",
        content: "Hello",
        folderPath: "subfolder",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes}
            folderPaths={["subfolder"]}
            activeNoteId={null}
            openedFolderName="My Workspace"
            onSelect={() => {}}
            onCreate={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // Root workspace should be visible
    expect(screen.getByText("My Workspace")).toBeDefined();
    // Subfolder should be visible in the tree
    expect(screen.getByText("subfolder")).toBeDefined();
    // Child note inside collapsed subfolder should NOT be visible
    expect(screen.queryByText("Child Note")).toBeNull();
  });

  it("restores expanded subfolders when reopening an existing workspace with saved open folders", () => {
    window.localStorage.setItem("luno_last_workspace_name", "Persisted Workspace");
    window.localStorage.setItem("luno_open_folders_Persisted Workspace", JSON.stringify(["__opened_root__", "subfolder"]));

    const notes = [
      {
        id: "note-1",
        title: "Child Note",
        fileName: "Child Note.md",
        content: "Hello",
        folderPath: "subfolder",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes}
            folderPaths={["subfolder"]}
            activeNoteId={null}
            openedFolderName="Persisted Workspace"
            onSelect={() => {}}
            onCreate={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // Root folder and subfolder are open, child note inside expanded subfolder IS visible
    expect(screen.getByText("Persisted Workspace")).toBeDefined();
    expect(screen.getByText("subfolder")).toBeDefined();
    expect(screen.getByText("Child Note")).toBeDefined();
  });

  it("opens with subfolders collapsed when opening a brand new workspace without saved open folders", () => {
    // No saved open folders for New Workspace
    const notes = [
      {
        id: "note-1",
        title: "Child Note",
        fileName: "Child Note.md",
        content: "Hello",
        folderPath: "subfolder",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes}
            folderPaths={["subfolder"]}
            activeNoteId={null}
            openedFolderName="New Workspace"
            onSelect={() => {}}
            onCreate={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(screen.getByText("New Workspace")).toBeDefined();
    expect(screen.getByText("subfolder")).toBeDefined();
    expect(screen.queryByText("Child Note")).toBeNull();
  });

  it("handles Shift and Ctrl multi-selection and right-click actions", () => {
    const onSelect = vi.fn();
    const notes = [
      { id: "note-1", title: "Note 1", fileName: "note-1.md", content: "1", createdAt: 1000, updatedAt: 1000 },
      { id: "note-2", title: "Note 2", fileName: "note-2.md", content: "2", createdAt: 2000, updatedAt: 2000 },
      { id: "note-3", title: "Note 3", fileName: "note-3.md", content: "3", createdAt: 3000, updatedAt: 3000 },
    ];

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes}
            folderPaths={[]}
            activeNoteId={null}
            openedFolderName="My Workspace"
            onSelect={onSelect}
            onCreate={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const btn1 = screen.getByText("note-1").closest("button")!;
    const btn2 = screen.getByText("note-2").closest("button")!;
    const btn3 = screen.getByText("note-3").closest("button")!;

    // 1. Normal click note-1 -> onSelect called
    fireEvent.mouseDown(btn1, { button: 0 });
    fireEvent.click(btn1);
    expect(onSelect).toHaveBeenCalledWith("note-1");

    // 2. Ctrl+click note-3 -> toggles selection without opening note
    onSelect.mockClear();
    fireEvent.mouseDown(btn3, { button: 0, ctrlKey: true });
    fireEvent.click(btn3, { ctrlKey: true });
    expect(onSelect).not.toHaveBeenCalled();

    // 3. Shift+click note-2 -> selects range from note-3 to note-2
    onSelect.mockClear();
    fireEvent.mouseDown(btn2, { button: 0, shiftKey: true });
    fireEvent.click(btn2, { shiftKey: true });
    expect(onSelect).not.toHaveBeenCalled();

    // 4. Right-clicking note-2 (part of multi-selection) preserves multi-selection
    fireEvent.mouseDown(btn2, { button: 2 });
    fireEvent.contextMenu(btn2);
    expect(screen.getByText(/Copy \(2\)|คัดลอก \(2\)/)).toBeDefined();
  });

  it("renders folder items with the same transparent default background as file items", () => {
    const notes = [
      {
        id: "note-1",
        title: "Root Note",
        fileName: "Root Note.md",
        content: "Hello",
        folderPath: "",
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes}
            folderPaths={["Projects"]}
            activeNoteId={null}
            openedFolderName="My Workspace"
            onSelect={() => {}}
            onCreate={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const rootBtn = screen.getByText("My Workspace").closest("button")!;
    const folderBtn = screen.getByText("Projects").closest("button")!;
    const noteBtn = screen.getByText("Root Note").closest("button")!;

    for (const btn of [rootBtn, folderBtn, noteBtn]) {
      expect(btn.className).not.toMatch(/(?:^|\s)bg-sidebar(?:\/\d+)?(?:\s|$)/);
      expect(btn.parentElement?.className ?? "").not.toMatch(/(?:^|\s)bg-sidebar(?:\/\d+)?(?:\s|$)/);
      expect(btn.parentElement?.className ?? "").not.toContain("backdrop-blur");
      expect(btn.parentElement?.className ?? "").not.toContain("sticky");
    }
  });

  it("pins the workspace root folder outside the scroll container and keeps toggle & context menu working", () => {
    const onCloseWorkspace = vi.fn();
    const notes = [
      {
        id: "note-1",
        title: "Root Note",
        fileName: "Root Note.md",
        content: "Hello",
        folderPath: "",
        createdAt: 1000,
        updatedAt: 1000,
      },
      {
        id: "note-2",
        title: "Sub Note",
        fileName: "Sub Note.md",
        content: "Sub",
        folderPath: "FolderA",
        createdAt: 2000,
        updatedAt: 2000,
      },
    ];

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes}
            folderPaths={["FolderA"]}
            activeNoteId={null}
            openedFolderName="Pinned Workspace"
            onSelect={() => {}}
            onCreate={() => {}}
            onCloseWorkspace={onCloseWorkspace}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const fixedRoot = container.querySelector('[data-workspace-root-fixed="true"]') as HTMLElement;
    const scrollContainer = container.querySelector('[data-workspace-scroll-container="true"]') as HTMLElement;
    expect(fixedRoot).not.toBeNull();
    expect(scrollContainer).not.toBeNull();

    const rootBtn = screen.getByText("Pinned Workspace").closest("button")!;
    const rootNoteBtn = screen.getByText("Root Note").closest("button")!;
    const folderABtn = screen.getByText("FolderA").closest("button")!;

    // Root folder is pinned outside the scroll container; children live inside the scroll container
    expect(fixedRoot.contains(rootBtn)).toBe(true);
    expect(scrollContainer.contains(rootBtn)).toBe(false);
    expect(scrollContainer.contains(rootNoteBtn)).toBe(true);
    expect(scrollContainer.contains(folderABtn)).toBe(true);

    // Clicking the fixed root folder collapses and re-expands its contents
    fireEvent.click(rootBtn);
    expect(screen.queryByText("Root Note")).toBeNull();
    expect(screen.queryByText("FolderA")).toBeNull();
    expect(screen.getByText("Pinned Workspace")).toBeDefined();

    fireEvent.click(rootBtn);
    expect(screen.getByText("Root Note")).toBeDefined();
    expect(screen.getByText("FolderA")).toBeDefined();

    // Right-clicking the fixed root folder still opens the workspace root context menu
    fireEvent.contextMenu(rootBtn);
    const closeItem = screen.getByText(/Close Workspace|ปิดพื้นที่ทำงาน/i);
    fireEvent.click(closeItem);
    expect(onCloseWorkspace).toHaveBeenCalledTimes(1);
  });

  it("sticks open folders on scroll, stacks nested open folders, pushes them smoothly, forwards wheel, and aligns scroll on collapse", () => {
    window.localStorage.setItem("luno_last_workspace_name", "Scrollable Workspace");
    window.localStorage.setItem(
      "luno_open_folders_Scrollable Workspace",
      JSON.stringify(["__opened_root__", "FolderA", "FolderA/SubA1", "FolderB"])
    );

    const notes = [
      { id: "r1", title: "Root 1", fileName: "Root 1.md", content: "", folderPath: "", createdAt: 1, updatedAt: 1 },
      { id: "a1", title: "A1", fileName: "A1.md", content: "", folderPath: "FolderA", createdAt: 2, updatedAt: 2 },
      { id: "a2", title: "A2", fileName: "A2.md", content: "", folderPath: "FolderA", createdAt: 3, updatedAt: 3 },
      { id: "d1", title: "D1", fileName: "D1.md", content: "", folderPath: "FolderA/SubA1", createdAt: 4, updatedAt: 4 },
      { id: "d2", title: "D2", fileName: "D2.md", content: "", folderPath: "FolderA/SubA1", createdAt: 5, updatedAt: 5 },
      { id: "c1", title: "C1", fileName: "C1.md", content: "", folderPath: "CollapsedFolder", createdAt: 6, updatedAt: 6 },
      { id: "b1", title: "B1", fileName: "B1.md", content: "", folderPath: "FolderB", createdAt: 7, updatedAt: 7 },
    ];

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes}
            folderPaths={["FolderA", "FolderA/SubA1", "CollapsedFolder", "FolderB"]}
            activeNoteId={null}
            openedFolderName="Scrollable Workspace"
            onSelect={() => {}}
            onCreate={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const scrollContainer = container.querySelector('[data-workspace-scroll-container="true"]') as HTMLDivElement;
    expect(scrollContainer).not.toBeNull();

    // Document-space vertical positions (row height = 30px)
    const layout: Record<string, { top: number; height: number; subtreeBottom: number }> = {
      FolderA: { top: 30, height: 30, subtreeBottom: 300 },
      "FolderA/SubA1": { top: 120, height: 30, subtreeBottom: 300 },
      CollapsedFolder: { top: 300, height: 30, subtreeBottom: 330 },
      FolderB: { top: 330, height: 30, subtreeBottom: 510 },
    };

    const CONTAINER_TOP = 100;
    const CONTAINER_HEIGHT = 400;
    scrollContainer.getBoundingClientRect = () =>
      new DOMRect(0, CONTAINER_TOP, 260, CONTAINER_HEIGHT);

    for (const [path, box] of Object.entries(layout)) {
      const subtreeEl = scrollContainer.querySelector(`[data-folder-subtree="${path}"]`) as HTMLElement | null;
      const headerEl = scrollContainer.querySelector(`[data-folder-header="${path}"]`) as HTMLElement | null;
      if (subtreeEl) {
        subtreeEl.getBoundingClientRect = () =>
          new DOMRect(
            0,
            CONTAINER_TOP + box.top - scrollContainer.scrollTop,
            260,
            box.subtreeBottom - box.top
          );
      }
      if (headerEl) {
        headerEl.getBoundingClientRect = () =>
          new DOMRect(
            0,
            CONTAINER_TOP + box.top - scrollContainer.scrollTop,
            260,
            box.height
          );
      }
    }

    const scrollTo = (top: number) => {
      scrollContainer.scrollTop = top;
      fireEvent.scroll(scrollContainer);
    };

    // 1. At scrollTop = 0: no sticky overlay and no clip-path
    expect(container.querySelector('[data-sticky-folders-overlay="true"]')).toBeNull();
    expect(scrollContainer.style.clipPath).toBe("");

    // 2. Scroll into FolderA (scrollTop = 50): FolderA bumps into the top and sticks
    scrollTo(50);
    let overlay = container.querySelector('[data-sticky-folders-overlay="true"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.style.height).toBe("30px");
    expect(overlay.querySelector('[data-sticky-folder-item="FolderA"]')).not.toBeNull();
    expect(overlay.querySelector('[data-sticky-folder-item="FolderA/SubA1"]')).toBeNull();
    expect(scrollContainer.style.clipPath).toBe("inset(30px 0 0 0)");
    expect(scrollContainer.style.scrollPaddingTop).toBe("30px");
    // Transparent default styling and no drop shadow on fixed root or sticky overlay
    const fixedRootEl = container.querySelector('[data-workspace-root-fixed="true"]') as HTMLElement;
    expect(fixedRootEl.className).not.toContain("shadow");
    expect(overlay.className).not.toContain("shadow");
    const stickyFolderABtn = overlay.querySelector('[data-sticky-folder-item="FolderA"]') as HTMLElement;
    expect(stickyFolderABtn.className).not.toMatch(/(?:^|\s)bg-sidebar(?:\/\d+)?(?:\s|$)/);

    // 3. Scroll into nested SubA1 (scrollTop = 100): SubA1 stacks beneath FolderA
    scrollTo(100);
    overlay = container.querySelector('[data-sticky-folders-overlay="true"]') as HTMLElement;
    expect(overlay.style.height).toBe("60px");
    expect(overlay.querySelector('[data-sticky-folder-item="FolderA"]')).not.toBeNull();
    expect(overlay.querySelector('[data-sticky-folder-item="FolderA/SubA1"]')).not.toBeNull();
    expect(scrollContainer.style.clipPath).toBe("inset(60px 0 0 0)");

    // 4. Wheel over sticky overlay scrolls the tree container
    fireEvent.wheel(overlay, { deltaY: 25 });
    expect(scrollContainer.scrollTop).toBe(125);

    // 5. Push-out transition (scrollTop = 255): SubA1 slides smoothly up by -15px
    scrollTo(255);
    overlay = container.querySelector('[data-sticky-folders-overlay="true"]') as HTMLElement;
    expect(overlay.style.height).toBe("45px");
    const subSlot = overlay.querySelector('[data-sticky-folder-slot="FolderA/SubA1"]') as HTMLElement;
    expect(subSlot.style.height).toBe("15px");
    expect((subSlot.firstElementChild as HTMLElement).style.transform).toBe("translateY(-15px)");
    expect(scrollContainer.style.clipPath).toBe("inset(45px 0 0 0)");

    // 6. Scrolling past a collapsed folder never sticks it
    scrollTo(310);
    expect(container.querySelector('[data-sticky-folders-overlay="true"]')).toBeNull();

    // 7. Scrolling into FolderB sticks FolderB at the top
    scrollTo(350);
    overlay = container.querySelector('[data-sticky-folders-overlay="true"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.style.height).toBe("30px");
    expect(overlay.querySelector('[data-sticky-folder-item="FolderB"]')).not.toBeNull();

    // 8. Clicking a sticky nested folder collapses it and aligns scrollTop right beneath its parent
    scrollTo(150);
    overlay = container.querySelector('[data-sticky-folders-overlay="true"]') as HTMLElement;
    const stickySubBtn = overlay.querySelector('[data-sticky-folder-item="FolderA/SubA1"]') as HTMLElement;
    expect(stickySubBtn).not.toBeNull();
    fireEvent.click(stickySubBtn);

    // SubA1 is now collapsed (child D1 hidden), and scrollTop aligned to SubA1.top (120) - stickyTop (30) = 90
    expect(screen.queryByText("D1")).toBeNull();
    expect(scrollContainer.scrollTop).toBe(90);
    overlay = container.querySelector('[data-sticky-folders-overlay="true"]') as HTMLElement;
    expect(overlay.querySelector('[data-sticky-folder-item="FolderA"]')).not.toBeNull();
    expect(overlay.querySelector('[data-sticky-folder-item="FolderA/SubA1"]')).toBeNull();
  });

  it("pins workspace root and sticks open folders in compact layout mode as well", () => {
    window.localStorage.setItem("notes-app-settings", JSON.stringify({ appLayout: "compact" }));
    window.localStorage.setItem("luno_last_workspace_name", "Compact Workspace");
    window.localStorage.setItem(
      "luno_open_folders_Compact Workspace",
      JSON.stringify(["__opened_root__", "Docs"])
    );

    const notes = [
      { id: "d1", title: "Spec", fileName: "Spec.md", content: "", folderPath: "Docs", createdAt: 1, updatedAt: 1 },
      { id: "d2", title: "Plan", fileName: "Plan.md", content: "", folderPath: "Docs", createdAt: 2, updatedAt: 2 },
    ];

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes}
            folderPaths={["Docs"]}
            activeNoteId={null}
            sidebarOpen={true}
            openedFolderName="Compact Workspace"
            onSelect={() => {}}
            onCreate={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const fixedRoot = container.querySelector('[data-workspace-root-fixed="true"]') as HTMLElement;
    const scrollContainer = container.querySelector('[data-workspace-scroll-container="true"]') as HTMLDivElement;
    expect(fixedRoot).not.toBeNull();
    expect(scrollContainer).not.toBeNull();
    expect(fixedRoot.contains(screen.getByText("Compact Workspace"))).toBe(true);

    const docsSubtree = scrollContainer.querySelector('[data-folder-subtree="Docs"]') as HTMLElement;
    const docsHeader = scrollContainer.querySelector('[data-folder-header="Docs"]') as HTMLElement;
    scrollContainer.getBoundingClientRect = () => new DOMRect(0, 80, 260, 300);
    docsSubtree.getBoundingClientRect = () => new DOMRect(0, 80 - scrollContainer.scrollTop, 260, 120);
    docsHeader.getBoundingClientRect = () => new DOMRect(0, 80 - scrollContainer.scrollTop, 260, 30);

    scrollContainer.scrollTop = 20;
    fireEvent.scroll(scrollContainer);

    const overlay = container.querySelector('[data-sticky-folders-overlay="true"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.querySelector('[data-sticky-folder-item="Docs"]')).not.toBeNull();
  });
});

