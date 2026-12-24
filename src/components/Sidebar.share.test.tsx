import { describe, expect, it, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import Sidebar from "./Sidebar";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Note } from "@/hooks/useNotes";
import {
  createEmptySharedState,
  setSharedFileEntry,
  setSharedFolderEntry,
  type WorkspaceSharedState,
} from "@/lib/workspaceSharedItems";

describe("Sidebar folder sharing context menu and shared indicators", () => {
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

  beforeEach(() => {
    storageMap.clear();
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    if (typeof global.DOMRect === "undefined" || !global.DOMRect.fromRect) {
      global.DOMRect = class DOMRect {
        x = 0;
        y = 0;
        width = 0;
        height = 0;
        top = 0;
        right = 0;
        bottom = 0;
        left = 0;
        constructor(x = 0, y = 0, width = 0, height = 0) {
          this.x = x;
          this.y = y;
          this.width = width;
          this.height = height;
          this.top = y;
          this.right = x + width;
          this.bottom = y + height;
          this.left = x;
        }
        static fromRect(other?: DOMRectInit) {
          return new DOMRect(other?.x, other?.y, other?.width, other?.height);
        }
        toJSON() {
          return JSON.stringify(this);
        }
      } as unknown as typeof DOMRect;
      window.DOMRect = global.DOMRect;
    }
  });

  function renderSidebar({
    notes,
    folderPaths = [],
    sharedState,
    onShareFolder,
    onShareFile,
  }: {
    notes: Note[];
    folderPaths?: string[];
    sharedState?: WorkspaceSharedState;
    onShareFolder?: (folderPath: string) => void;
    onShareFile?: (note: Note) => void;
  }) {
    return render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes}
            folderPaths={folderPaths}
            activeNoteId={null}
            openedFolderName="My Workspace"
            onSelect={vi.fn()}
            onCreate={vi.fn()}
            sharedState={sharedState}
            onShareFolder={onShareFolder}
            onShareFile={onShareFile}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );
  }

  it("adds Share folder to the folder right-click context menu and invokes onShareFolder", () => {
    const onShareFolder = vi.fn();
    renderSidebar({
      notes: [],
      folderPaths: ["Projects"],
      onShareFolder,
    });

    const folderBtn = screen.getByText("Projects").closest("button")!;
    fireEvent.contextMenu(folderBtn);

    const shareFolderMenuItem = screen.getByText(/Share folder|แชร์โฟลเดอร์/i);
    expect(shareFolderMenuItem).toBeInTheDocument();

    fireEvent.click(shareFolderMenuItem);
    expect(onShareFolder).toHaveBeenCalledWith("Projects");
  });

  it("shows shared indicator icons on directly shared files, shared folders, and files inside shared folders", () => {
    window.localStorage.setItem("luno_last_workspace_name", "My Workspace");
    window.localStorage.setItem("luno_open_folders_My Workspace", JSON.stringify(["__opened_root__", "Projects"]));

    const notes: Note[] = [
      {
        id: "n-direct",
        title: "Public Spec",
        fileName: "Public Spec.md",
        content: "hello",
        createdAt: 1000,
        updatedAt: 1000,
        isShared: true,
        driveFileId: "drv-direct",
      },
      {
        id: "n-private",
        title: "Private Draft",
        fileName: "Private Draft.md",
        content: "draft",
        createdAt: 1000,
        updatedAt: 1000,
      },
      {
        id: "n-inherited",
        title: "Roadmap",
        fileName: "Roadmap.md",
        folderPath: "Projects",
        content: "roadmap",
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];

    let sharedState = createEmptySharedState();
    sharedState = setSharedFileEntry(sharedState, "Public Spec.md", {
      driveId: "drv-direct",
      shareLink: "https://drive.google.com/file/d/drv-direct/view?usp=sharing",
      sharedAt: 1000,
    });
    sharedState = setSharedFolderEntry(sharedState, "Projects", {
      driveId: "drv-projects",
      shareLink: "https://drive.google.com/drive/folders/drv-projects?usp=sharing",
      sharedAt: 2000,
    });

    const onShareFolder = vi.fn();
    const { rerender } = renderSidebar({
      notes,
      folderPaths: ["Projects"],
      sharedState,
      onShareFolder,
    });

    const directFileBtn = screen.getByText("Public Spec").closest("button")!;
    const directFileBadge = directFileBtn.querySelector('[data-shared-indicator="direct"]');
    expect(directFileBadge).not.toBeNull();
    expect(directFileBadge?.querySelector("svg")).not.toBeNull();

    const privateFileBtn = screen.getByText("Private Draft").closest("button")!;
    expect(privateFileBtn.querySelector("[data-shared-indicator]")).toBeNull();

    const sharedFolderBtn = screen.getByText("Projects").closest("button")!;
    const sharedFolderBadge = sharedFolderBtn.querySelector('[data-shared-indicator="direct"]');
    expect(sharedFolderBadge).not.toBeNull();
    expect(sharedFolderBadge?.querySelector("svg")).not.toBeNull();

    const inheritedFileBtn = screen.getByText("Roadmap").closest("button")!;
    const inheritedFileBadge = inheritedFileBtn.querySelector('[data-shared-indicator="inherited"]');
    expect(inheritedFileBadge).not.toBeNull();
    expect(inheritedFileBadge?.querySelector("svg")).not.toBeNull();

    // Right-clicking an already shared folder shows Manage sharing
    fireEvent.contextMenu(sharedFolderBtn);
    expect(screen.getByText(/Manage sharing|จัดการการแชร์/i)).toBeInTheDocument();

    // Revoking share immediately clears shared icons via memoized Sidebar props update
    rerender(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={notes.map((n) => ({ ...n, isShared: false, driveShareLink: undefined }))}
            folderPaths={["Projects"]}
            activeNoteId={null}
            openedFolderName="My Workspace"
            onSelect={vi.fn()}
            onCreate={vi.fn()}
            sharedState={createEmptySharedState()}
            onShareFolder={onShareFolder}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(screen.getByText("Public Spec").closest("button")!.querySelector("[data-shared-indicator]")).toBeNull();
    expect(screen.getByText("Projects").closest("button")!.querySelector("[data-shared-indicator]")).toBeNull();
    expect(screen.getByText("Roadmap").closest("button")!.querySelector("[data-shared-indicator]")).toBeNull();
  });

  it("supports file right-click sharing and disables sharing for locked notes", () => {
    const onShareFile = vi.fn();
    const unlockedNote: Note = {
      id: "n-open",
      title: "Open Note",
      fileName: "Open Note.md",
      content: "hello",
      createdAt: 1000,
      updatedAt: 1000,
    };
    const lockedNote: Note = {
      id: "n-locked",
      title: "Locked Note",
      fileName: "Locked Note.md",
      content: "encrypted",
      createdAt: 1000,
      updatedAt: 1000,
      isLocked: true,
      isDecrypted: false,
    };

    renderSidebar({
      notes: [unlockedNote, lockedNote],
      onShareFile,
    });

    const openBtn = screen.getByText("Open Note").closest("button")!;
    fireEvent.contextMenu(openBtn);
    const shareItem = screen.getByText(/^(Share|แชร์)$/i);
    fireEvent.click(shareItem);
    expect(onShareFile).toHaveBeenCalledWith(unlockedNote);

    const lockedBtn = screen.getByText("Locked Note").closest("button")!;
    fireEvent.contextMenu(lockedBtn);
    const lockedShareItem = screen.getByText(/^(Share|แชร์)$/i).closest('[role="menuitem"]');
    expect(lockedShareItem).toHaveAttribute("data-disabled");
  });
});
