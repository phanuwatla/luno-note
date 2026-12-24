import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import { WorkspaceFolderTree } from "@/components/shared/WorkspaceFolderTree";
import { CanvasFilePickerDialog } from "@/components/canvas/CanvasFilePickerDialog";
import { WorkspaceMediaPickerShell } from "@/components/editor/WorkspaceMediaPickerShell";
import type { Note } from "@/hooks/useNotes";

function wrap(ui: React.ReactElement) {
  return (
    <AppSettingsProvider>
      <TooltipProvider>{ui}</TooltipProvider>
    </AppSettingsProvider>
  );
}

describe("Shared Luno AI-style Workspace File Pickers", () => {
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
  });

  const sampleNotes: Note[] = [
    {
      id: "n-root",
      title: "review",
      fileName: "review.md",
      content: "",
      contentFormat: "markdown",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      id: "n-canvas",
      title: "board",
      fileName: "board.canvas",
      content: "",
      contentFormat: "canvas",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      id: "n-nested",
      title: "spec",
      fileName: "spec.md",
      folderPath: "Projects",
      content: "",
      contentFormat: "markdown",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      id: "home",
      title: "Home",
      content: "",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];

  it("renders CanvasFilePickerDialog with Luno AI folder tree, excludes current & virtual notes, and attaches on click", () => {
    const onSelectFile = vi.fn();
    const onOpenChange = vi.fn();

    render(
      wrap(
        <CanvasFilePickerDialog
          open={true}
          onOpenChange={onOpenChange}
          notes={sampleNotes}
          currentNoteId="n-canvas"
          onSelectFile={onSelectFile}
        />
      )
    );

    // Root note visible, current canvas note & virtual 'home' excluded
    expect(screen.getByText("review")).toBeInTheDocument();
    expect(screen.queryByText("board")).not.toBeInTheDocument();
    expect(screen.queryByText("Home")).not.toBeInTheDocument();

    // Folder collapsed initially; nested note hidden until expanded
    expect(screen.getByText("Projects")).toBeInTheDocument();
    expect(screen.queryByText("spec")).not.toBeInTheDocument();

    // Expand folder and click nested note
    fireEvent.click(screen.getByText("Projects"));
    expect(screen.getByText("spec")).toBeInTheDocument();

    fireEvent.click(screen.getByText("spec"));
    expect(onSelectFile).toHaveBeenCalledWith(expect.objectContaining({ id: "n-nested" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("supports select mode in WorkspaceFolderTree for Editor Link Dialog", () => {
    const onSelectNote = vi.fn();

    render(
      wrap(
        <WorkspaceFolderTree
          notes={sampleNotes}
          selectedNoteId="n-root"
          actionType="select"
          onSelectNote={onSelectNote}
        />
      )
    );

    const reviewBtn = screen.getByText("review").closest("button");
    expect(reviewBtn?.className).toContain("bg-primary/10");

    fireEvent.click(screen.getByText("board"));
    expect(onSelectNote).toHaveBeenCalledWith(expect.objectContaining({ id: "n-canvas" }));
  });

  it("renders Luno AI folder tree in WorkspaceMediaPickerShell list mode with quick-attach action", () => {
    const onSelectItem = vi.fn();
    const onConfirmItem = vi.fn();

    const items = [
      { id: "img-root", fileName: "cover.png", folderPath: "" },
      { id: "img-sub", fileName: "diagram.png", folderPath: "Assets" },
    ];

    render(
      wrap(
        <WorkspaceMediaPickerShell
          isOpen={true}
          onClose={vi.fn()}
          title="Workspace Images"
          description="Pick an image"
          searchPlaceholder="Search images..."
          searchQuery=""
          onSearchChange={vi.fn()}
          viewMode="list"
          onToggleViewMode={vi.fn()}
          activeTab="all"
          onChangeTab={vi.fn()}
          attachmentsCount={0}
          workspaceCount={2}
          allTabIcon={<span>img</span>}
          allTabLabel="All Workspace Images"
          isLoading={false}
          hasAnyScanned={true}
          displayedItems={items}
          selectedItemId={null}
          onSelectItem={onSelectItem}
          onConfirmItem={onConfirmItem}
          emptyIcon={<span>empty</span>}
          emptyAttachmentsLabel="No attachments"
          emptyWorkspaceLabel="No images"
          confirmLabel="Insert Image"
          getFolderDisplay={(p) => (p ? p : "Root")}
          renderThumbnail={(item) => <span>thumb-{item.fileName}</span>}
        />
      )
    );

    expect(screen.getByText("cover")).toBeInTheDocument();
    expect(screen.getByText("Assets")).toBeInTheDocument();
    expect(screen.queryByText("diagram")).not.toBeInTheDocument();

    // Expand Assets folder
    fireEvent.click(screen.getByText("Assets"));
    expect(screen.getByText("diagram")).toBeInTheDocument();

    // Click quick-attach button on diagram
    const attachButtons = screen.getAllByRole("button", { name: "Insert Image" });
    fireEvent.click(attachButtons[1]);
    expect(onConfirmItem).toHaveBeenCalledWith(expect.objectContaining({ id: "img-sub" }));
  });
});
