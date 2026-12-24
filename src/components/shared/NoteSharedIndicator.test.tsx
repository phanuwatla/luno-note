import { describe, expect, it, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import HomeView from "@/components/HomeView";
import FavoritesTabView from "@/components/FavoritesTabView";
import TagsTabView from "@/components/TagsTabView";
import Breadcrumb from "@/components/Breadcrumb";
import TrashView from "@/components/TrashView";
import type { Note } from "@/hooks/useNotes";
import type { TrashedNote } from "@/hooks/useTrash";
import {
  createEmptySharedState,
  setSharedFileEntry,
  setSharedFolderEntry,
} from "@/lib/workspaceSharedItems";

const directNote: Note = {
  id: "n-direct",
  title: "Shared Spec",
  fileName: "Shared Spec.md",
  content: "# Shared Spec\n#review",
  tags: ["review"],
  isFavorite: true,
  isShared: true,
  driveFileId: "drv-1",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_010_000,
};

const inheritedNote: Note = {
  id: "n-inherited",
  title: "Folder Plan",
  fileName: "Folder Plan.md",
  folderPath: "Projects",
  content: "# Plan\n#review",
  tags: ["review"],
  isFavorite: true,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_020_000,
};

const privateNote: Note = {
  id: "n-private",
  title: "Private Note",
  fileName: "Private Note.md",
  content: "# Private\n#review",
  tags: ["review"],
  isFavorite: true,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_005_000,
};

function makeSharedState() {
  let state = createEmptySharedState();
  state = setSharedFileEntry(state, "Shared Spec.md", {
    driveId: "drv-1",
    shareLink: "https://drive.google.com/file/d/drv-1/view?usp=sharing",
    sharedAt: 1000,
  });
  state = setSharedFolderEntry(state, "Projects", {
    driveId: "drv-folder",
    shareLink: "https://drive.google.com/drive/folders/drv-folder?usp=sharing",
    sharedAt: 2000,
  });
  return state;
}

function wrap(ui: React.ReactNode) {
  return (
    <AppSettingsProvider>
      <TooltipProvider>{ui}</TooltipProvider>
    </AppSettingsProvider>
  );
}

describe("NoteSharedIndicator across Home, Favorites, Tags, and Breadcrumb", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders direct and inherited shared icons in HomeView Recent Files and Favorite Files", () => {
    const sharedState = makeSharedState();
    const { container } = render(
      wrap(
        <HomeView
          notes={[directNote, inheritedNote, privateNote]}
          onOpenNote={vi.fn()}
          sharedState={sharedState}
          rootFolderName="Workspace"
        />
      )
    );

    const recentList = container.querySelector('[data-home-recent-list="true"]')!;
    const favList = container.querySelector('[data-home-favorite-list="true"]')!;

    expect(recentList.querySelectorAll('[data-shared-indicator="direct"]')).toHaveLength(1);
    expect(recentList.querySelectorAll('[data-shared-indicator="inherited"]')).toHaveLength(1);
    expect(favList.querySelectorAll('[data-shared-indicator="direct"]')).toHaveLength(1);
    expect(favList.querySelectorAll('[data-shared-indicator="inherited"]')).toHaveLength(1);
  });

  it("renders shared icons in FavoritesTabView in both list and grid modes", () => {
    const sharedState = makeSharedState();

    // List mode (default)
    const { container, unmount } = render(
      wrap(
        <FavoritesTabView
          notes={[directNote, inheritedNote, privateNote]}
          onOpenNote={vi.fn()}
          onToggleFavorite={vi.fn()}
          sharedState={sharedState}
          rootFolderName="Workspace"
        />
      )
    );
    expect(container.querySelectorAll('[data-shared-indicator="direct"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-shared-indicator="inherited"]')).toHaveLength(1);
    unmount();

    // Grid mode
    window.localStorage.setItem("notes-app-favorites-view-mode", "grid");
    const gridRender = render(
      wrap(
        <FavoritesTabView
          notes={[directNote, inheritedNote, privateNote]}
          onOpenNote={vi.fn()}
          onToggleFavorite={vi.fn()}
          sharedState={sharedState}
          rootFolderName="Workspace"
        />
      )
    );
    expect(gridRender.container.querySelectorAll('[data-shared-indicator="direct"]')).toHaveLength(1);
    expect(gridRender.container.querySelectorAll('[data-shared-indicator="inherited"]')).toHaveLength(1);
  });

  it("renders shared icons in TagsTabView in both list and grid modes", () => {
    const sharedState = makeSharedState();

    // List mode (default)
    const { container, unmount } = render(
      wrap(
        <TagsTabView
          notes={[directNote, inheritedNote, privateNote]}
          onOpenNote={vi.fn()}
          onToggleFavorite={vi.fn()}
          sharedState={sharedState}
          rootFolderName="Workspace"
        />
      )
    );
    expect(container.querySelectorAll('[data-shared-indicator="direct"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-shared-indicator="inherited"]')).toHaveLength(1);
    unmount();

    // Grid mode
    window.localStorage.setItem("notes-app-tags-view-mode", "grid");
    const gridRender = render(
      wrap(
        <TagsTabView
          notes={[directNote, inheritedNote, privateNote]}
          onOpenNote={vi.fn()}
          onToggleFavorite={vi.fn()}
          sharedState={sharedState}
          rootFolderName="Workspace"
        />
      )
    );
    expect(gridRender.container.querySelectorAll('[data-shared-indicator="direct"]')).toHaveLength(1);
    expect(gridRender.container.querySelectorAll('[data-shared-indicator="inherited"]')).toHaveLength(1);
  });

  it("renders shared icon on Breadcrumb active file and directly shared parent folder segment", () => {
    const sharedState = makeSharedState();
    const { container } = render(
      wrap(
        <Breadcrumb
          note={inheritedNote}
          rootFolderName="Workspace"
          notes={[directNote, inheritedNote, privateNote]}
          onSelectNote={vi.fn()}
          sharedState={sharedState}
        />
      )
    );

    expect(screen.getAllByText("Projects").length).toBeGreaterThanOrEqual(1);
    // Parent folder "Projects" is directly shared, active file "Folder Plan" is inherited-shared
    expect(container.querySelectorAll('[data-shared-indicator="direct"]').length).toBeGreaterThanOrEqual(1);
    expect(container.querySelectorAll('[data-shared-indicator="inherited"]').length).toBeGreaterThanOrEqual(1);
  });

  it("renders direct and folder-inherited shared icons in TrashView", () => {
    const trashedNotes: TrashedNote[] = [
      {
        ...directNote,
        deletedAt: 1_700_000_050_000,
        originalFileName: directNote.fileName,
      },
      {
        ...inheritedNote,
        deletedAt: 1_700_000_060_000,
        originalFolderPath: "Projects",
        originalFileName: inheritedNote.fileName,
        sharedViaFolder: "Projects",
      },
      {
        ...privateNote,
        deletedAt: 1_700_000_070_000,
        originalFileName: privateNote.fileName,
      },
    ];

    const { container } = render(
      wrap(
        <TrashView
          trashedNotes={trashedNotes}
          onRestore={vi.fn()}
          onDeletePermanently={vi.fn()}
          onEmptyTrash={vi.fn()}
          sharedState={createEmptySharedState()}
          rootFolderName="Workspace"
        />
      )
    );

    expect(container.querySelectorAll('[data-shared-indicator="direct"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-shared-indicator="inherited"]')).toHaveLength(1);
  });
});
