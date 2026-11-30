import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AppSettingsProvider, useAppSettings } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  formatDisplayFileName,
  getNoteDisplayName,
  getTitleOrFileDisplayName,
} from "@/lib/fileIconUtils";
import SettingsTabView from "./SettingsTabView";
import TabBar from "./TabBar";
import Breadcrumb from "./Breadcrumb";
import Sidebar from "./Sidebar";
import FavoritesTabView from "./FavoritesTabView";
import TagsTabView from "./TagsTabView";
import RightPanel from "./RightPanel";
import HomeView from "./HomeView";
import TrashView from "./TrashView";
import type { Note } from "@/hooks/useNotes";
import type { TrashedNote } from "@/hooks/useTrash";

function ExtensionToggleHarness({ children }: { children: React.ReactNode }) {
  const { settings, updateSetting } = useAppSettings();
  return (
    <div>
      <button
        type="button"
        data-testid="harness-toggle-ext"
        onClick={() => updateSetting("showFileExtensions", !settings.showFileExtensions)}
      >
        {String(settings.showFileExtensions)}
      </button>
      {children}
    </div>
  );
}

function renderWithSettings(ui: React.ReactNode) {
  return render(
    <AppSettingsProvider>
      <TooltipProvider>
        <ExtensionToggleHarness>{ui}</ExtensionToggleHarness>
      </TooltipProvider>
    </AppSettingsProvider>
  );
}

const now = 1_700_000_000_000;

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: overrides.id ?? "note-1",
    title: overrides.title ?? "test",
    fileName: overrides.fileName ?? "test.md",
    content: overrides.content ?? "# Hello",
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides,
  };
}

describe("showFileExtensions setting & formatting helpers", () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  describe("fileIconUtils formatting helpers", () => {
    it("keeps file extensions when showFileExtensions is true or omitted", () => {
      expect(formatDisplayFileName("test.md")).toBe("test.md");
      expect(formatDisplayFileName("test.md", true)).toBe("test.md");
      expect(formatDisplayFileName("archive.tar.gz", true)).toBe("archive.tar.gz");
      expect(formatDisplayFileName(".gitignore", true)).toBe(".gitignore");
    });

    it("strips only the last extension when showFileExtensions is false while preserving dotfiles and edge cases", () => {
      expect(formatDisplayFileName("test.md", false)).toBe("test");
      expect(formatDisplayFileName("diagram.excalidraw.json", false)).toBe("diagram.excalidraw");
      expect(formatDisplayFileName("README", false)).toBe("README");
      expect(formatDisplayFileName(".gitignore", false)).toBe(".gitignore");
      expect(formatDisplayFileName(".env", false)).toBe(".env");
      expect(formatDisplayFileName("trailing.", false)).toBe("trailing.");
      expect(formatDisplayFileName("  padded.txt  ", false)).toBe("padded");
      expect(formatDisplayFileName("", false)).toBe("");
      expect(formatDisplayFileName(null, false)).toBe("");
    });

    it("formats Note objects with getNoteDisplayName", () => {
      const note = makeNote({ fileName: "draft.md", title: "draft" });
      expect(getNoteDisplayName(note, true)).toBe("draft.md");
      expect(getNoteDisplayName(note, false)).toBe("draft");
      expect(getNoteDisplayName({ fileName: "", title: "Custom" }, true)).toBe("Custom");
      expect(getNoteDisplayName(null, false, "Untitled")).toBe("Untitled");
    });

    it("preserves distinct titles in getTitleOrFileDisplayName while formatting filename-based names", () => {
      const sameNameNote = makeNote({ fileName: "review-copy.md", title: "review-copy.md" });
      expect(getTitleOrFileDisplayName(sameNameNote, true)).toBe("review-copy.md");
      expect(getTitleOrFileDisplayName(sameNameNote, false)).toBe("review-copy");

      const versionTitleNote = makeNote({ fileName: "release.md", title: "v1.2" });
      expect(getTitleOrFileDisplayName(versionTitleNote, true)).toBe("v1.2");
      expect(getTitleOrFileDisplayName(versionTitleNote, false)).toBe("v1.2");

      const namedSprintNote = makeNote({
        fileName: "Sprint 2 - Planning.md",
        title: "Sprint 2 - Planning",
      });
      expect(getTitleOrFileDisplayName(namedSprintNote, true)).toBe("Sprint 2 - Planning");
      expect(getTitleOrFileDisplayName(namedSprintNote, false)).toBe("Sprint 2 - Planning");
    });
  });

  describe("Settings UI toggle", () => {
    it("defaults Show file extensions to enabled in Files & Trash and toggles cleanly", () => {
      render(
        <AppSettingsProvider>
          <SettingsTabView initialCategory="files" />
        </AppSettingsProvider>
      );

      const toggle = screen.getByTestId("show-file-extensions-switch");
      expect(toggle).toHaveAttribute("aria-checked", "true");

      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-checked", "false");

      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-checked", "true");
    });
  });

  describe("UI components respect showFileExtensions on/off", () => {
    it("updates Sidebar file rows when showFileExtensions toggles", () => {
      const notes: Note[] = [
        makeNote({ id: "s1", fileName: "test.md", title: "test" }),
        makeNote({ id: "s2", fileName: "cover.png", title: "cover", fileType: "image" }),
      ];

      renderWithSettings(
        <Sidebar
          notes={notes}
          activeNoteId="s1"
          openedFolderName="Workspace"
          onSelect={vi.fn()}
          onCreate={vi.fn()}
        />
      );

      expect(screen.getByText("test.md")).toBeInTheDocument();
      expect(screen.getByText("cover.png")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("harness-toggle-ext"));

      expect(screen.queryByText("test.md")).not.toBeInTheDocument();
      expect(screen.queryByText("cover.png")).not.toBeInTheDocument();
      expect(screen.getByText("test")).toBeInTheDocument();
      expect(screen.getByText("cover")).toBeInTheDocument();
    });

    it("updates TabBar labels for note tabs when showFileExtensions toggles", () => {
      const tabs: Note[] = [
        makeNote({ id: "tab1", fileName: "meeting.md", title: "meeting" }),
      ];

      renderWithSettings(
        <TabBar
          tabs={tabs}
          activeTabId="tab1"
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
        />
      );

      expect(screen.getByText("meeting.md")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("harness-toggle-ext"));

      expect(screen.queryByText("meeting.md")).not.toBeInTheDocument();
      expect(screen.getByText("meeting")).toBeInTheDocument();
    });

    it("updates Breadcrumb current file segment when showFileExtensions toggles", () => {
      const note = makeNote({
        id: "b1",
        fileName: "spec.md",
        title: "spec",
        folderPath: "docs",
      });

      renderWithSettings(
        <Breadcrumb
          note={note}
          rootFolderName="Workspace"
          notes={[note]}
          onSelectNote={vi.fn()}
        />
      );

      expect(screen.getAllByText("spec.md").length).toBeGreaterThanOrEqual(1);

      fireEvent.click(screen.getByTestId("harness-toggle-ext"));

      expect(screen.queryByText("spec.md")).not.toBeInTheDocument();
      expect(screen.getAllByText("spec").length).toBeGreaterThanOrEqual(1);
    });

    it("updates FavoritesTabView and TagsTabView items when showFileExtensions toggles", () => {
      const notes: Note[] = [
        makeNote({
          id: "f1",
          fileName: "roadmap.md",
          title: "roadmap",
          isFavorite: true,
          tags: ["planning"],
        }),
      ];

      renderWithSettings(
        <>
          <FavoritesTabView
            notes={notes}
            onOpenNote={vi.fn()}
            onToggleFavorite={vi.fn()}
          />
          <TagsTabView
            notes={notes}
            onOpenNote={vi.fn()}
            onToggleFavorite={vi.fn()}
          />
        </>
      );

      expect(screen.getAllByText("roadmap.md").length).toBeGreaterThanOrEqual(2);

      fireEvent.click(screen.getByTestId("harness-toggle-ext"));

      expect(screen.queryByText("roadmap.md")).not.toBeInTheDocument();
      expect(screen.getAllByText("roadmap").length).toBeGreaterThanOrEqual(2);
    });

    it("updates RightPanel file name and backlinks when showFileExtensions toggles", () => {
      const targetNote = makeNote({
        id: "rp1",
        fileName: "target.md",
        title: "target",
        content: "Main target",
      });
      const referencingNote = makeNote({
        id: "rp2",
        fileName: "source.md",
        title: "source",
        content: "Links to [[target]]",
      });

      renderWithSettings(
        <RightPanel
          isOpen
          onClose={vi.fn()}
          note={targetNote}
          notes={[targetNote, referencingNote]}
          onSelectNote={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: "Properties" }));
      expect(screen.getByText("target.md")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("harness-toggle-ext"));

      expect(screen.queryByText("target.md")).not.toBeInTheDocument();
      expect(screen.getByText("target")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Backlinks" }));
      expect(screen.queryByText("source.md")).not.toBeInTheDocument();
      expect(screen.getByText("source")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("harness-toggle-ext"));
      expect(screen.getByText("source.md")).toBeInTheDocument();
    });

    it("updates HomeView and TrashView when fileName is shown", () => {
      const homeNote = makeNote({
        id: "h1",
        fileName: "daily.md",
        title: "daily.md",
      });
      const trashedNote: TrashedNote = {
        ...makeNote({
          id: "t1",
          fileName: "old-draft.md",
          title: "old-draft.md",
        }),
        deletedAt: now,
        originalFileName: "old-draft.md",
      };

      renderWithSettings(
        <>
          <HomeView notes={[homeNote]} onOpenNote={vi.fn()} />
          <TrashView
            trashedNotes={[trashedNote]}
            onRestore={vi.fn()}
            onDeletePermanently={vi.fn()}
            onEmptyTrash={vi.fn()}
          />
        </>
      );

      expect(screen.getByText("daily.md")).toBeInTheDocument();
      expect(screen.getByText("old-draft.md")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("harness-toggle-ext"));

      expect(screen.queryByText("daily.md")).not.toBeInTheDocument();
      expect(screen.queryByText("old-draft.md")).not.toBeInTheDocument();
      expect(screen.getByText("daily")).toBeInTheDocument();
      expect(screen.getByText("old-draft")).toBeInTheDocument();
    });
  });
});
