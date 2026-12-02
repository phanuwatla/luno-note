import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  NoteFormatIndicator,
  getNoteFormatIndicatorKind,
} from "./NoteFormatIndicator";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import Sidebar from "@/components/Sidebar";
import Breadcrumb from "@/components/Breadcrumb";
import { WorkspaceFolderTree } from "@/components/LunoAiView";
import type { Note } from "@/hooks/useNotes";

function makeNote(overrides: Partial<Note> = {}): Note {
  const now = 1_700_000_000_000;
  return {
    id: overrides.id ?? "note-1",
    title: overrides.title ?? "Untitled",
    fileName: overrides.fileName ?? "untitled.md",
    content: overrides.content ?? "",
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides,
  };
}

describe("NoteFormatIndicator", () => {
  beforeEach(() => {
    window.localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  describe("getNoteFormatIndicatorKind", () => {
    it("identifies canvas notes by extension or contentFormat", () => {
      expect(getNoteFormatIndicatorKind({ fileName: "board.canvas" })).toBe("canvas");
      expect(getNoteFormatIndicatorKind({ fileName: "BOARD.CANVAS" })).toBe("canvas");
      expect(getNoteFormatIndicatorKind({ fileName: "board", contentFormat: "canvas" })).toBe("canvas");
      expect(
        getNoteFormatIndicatorKind({ fileName: "legacy.canvas", contentFormat: "markdown" })
      ).toBe("canvas");
    });

    it("identifies markdown notes while excluding explicit non-markdown files", () => {
      expect(getNoteFormatIndicatorKind({ fileName: "notes.md" })).toBe("markdown");
      expect(getNoteFormatIndicatorKind({ fileName: "README.markdown" })).toBe("markdown");
      expect(getNoteFormatIndicatorKind({ fileName: "Note v1.2", contentFormat: "markdown" })).toBe("markdown");
      expect(getNoteFormatIndicatorKind({ fileName: "plain.txt", contentFormat: "markdown" })).toBeNull();
    });

    it("returns null for txt, html, image, binary, and web-viewer items", () => {
      expect(getNoteFormatIndicatorKind({ fileName: "plain.txt", contentFormat: "plain" })).toBeNull();
      expect(getNoteFormatIndicatorKind({ fileName: "index.html", contentFormat: "html" })).toBeNull();
      expect(getNoteFormatIndicatorKind({ fileName: "photo.png", fileType: "image" })).toBeNull();
      expect(getNoteFormatIndicatorKind({ fileName: "manual.pdf", fileType: "binary" })).toBeNull();
      expect(getNoteFormatIndicatorKind({ fileName: "docs", fileType: "web-viewer" })).toBeNull();
      expect(getNoteFormatIndicatorKind(null)).toBeNull();
    });
  });

  describe("component rendering", () => {
    it("renders compact Canvas and Markdown indicators with localized labels and active styling", () => {
      const { rerender } = render(
        <AppSettingsProvider>
          <TooltipProvider>
            <NoteFormatIndicator note={{ fileName: "roadmap.canvas", contentFormat: "canvas" }} />
            <NoteFormatIndicator note={{ fileName: "spec.md", contentFormat: "markdown" }} active />
            <NoteFormatIndicator note={{ fileName: "plain.txt", contentFormat: "plain" }} />
          </TooltipProvider>
        </AppSettingsProvider>
      );

      const canvasBadge = screen.getByLabelText("Canvas");
      expect(canvasBadge).toHaveAttribute("data-format-indicator", "canvas");
      expect(canvasBadge).toHaveTextContent("canvas");
      expect(canvasBadge.className).toContain("text-muted-foreground/70");

      const mdBadge = screen.getByLabelText("Markdown");
      expect(mdBadge).toHaveAttribute("data-format-indicator", "markdown");
      expect(mdBadge).toHaveTextContent("M");
      expect(mdBadge.className).toContain("text-primary");

      window.localStorage.setItem("notes-app-settings", JSON.stringify({ language: "th" }));
      rerender(
        <AppSettingsProvider>
          <TooltipProvider>
            <NoteFormatIndicator note={{ fileName: "roadmap.canvas", contentFormat: "canvas" }} showTooltip={false} />
          </TooltipProvider>
        </AppSettingsProvider>
      );
      expect(screen.getByLabelText(/Canvas|แคนวาส/)).toHaveAttribute("data-format-indicator", "canvas");
    });

    it("renders safely outside providers when showTooltip is false", () => {
      render(
        <NoteFormatIndicator
          note={{ fileName: "board.canvas", contentFormat: "canvas" }}
          showTooltip={false}
        />
      );
      expect(screen.getByLabelText("Canvas")).toHaveAttribute("data-format-indicator", "canvas");
    });
  });

  describe("integration across Sidebar, Breadcrumb, and LunoAiView", () => {
    it("renders both Canvas and Markdown indicators in Sidebar even when extensions are hidden", () => {
      window.localStorage.setItem("notes-app-settings", JSON.stringify({ showFileExtensions: false }));
      const notes: Note[] = [
        makeNote({ id: "md-1", fileName: "architecture.md", title: "architecture", contentFormat: "markdown" }),
        makeNote({ id: "cv-1", fileName: "system-map.canvas", title: "system-map", contentFormat: "canvas" }),
        makeNote({ id: "tx-1", fileName: "scratch.txt", title: "scratch", contentFormat: "plain" }),
      ];

      render(
        <AppSettingsProvider>
          <TooltipProvider>
            <Sidebar
              notes={notes}
              activeNoteId="cv-1"
              openedFolderName="Workspace"
              onSelect={vi.fn()}
              onCreate={vi.fn()}
            />
          </TooltipProvider>
        </AppSettingsProvider>
      );

      const canvasBadge = screen.getByLabelText("Canvas");
      expect(canvasBadge).toHaveAttribute("data-format-indicator", "canvas");
      expect(canvasBadge).toHaveTextContent("canvas");
      expect(canvasBadge.className).toContain("text-primary");
      expect(screen.getByLabelText("Markdown")).toHaveAttribute("data-format-indicator", "markdown");
      expect(screen.getAllByText(/^(canvas|M)$/)).toHaveLength(2);
    });

    it("renders Canvas and Markdown indicators inside Breadcrumb folder dropdown tree", async () => {
      const mdNote = makeNote({
        id: "md-b",
        fileName: "plan.md",
        title: "plan",
        folderPath: "Docs",
        contentFormat: "markdown",
      });
      const canvasNote = makeNote({
        id: "cv-b",
        fileName: "board.canvas",
        title: "board",
        folderPath: "Docs",
        contentFormat: "canvas",
      });

      render(
        <AppSettingsProvider>
          <TooltipProvider>
            <Breadcrumb
              note={canvasNote}
              rootFolderName="Workspace"
              notes={[mdNote, canvasNote]}
              onSelectNote={vi.fn()}
            />
          </TooltipProvider>
        </AppSettingsProvider>
      );

      const folderTrigger = screen.getByRole("button", { name: "Docs" });
      fireEvent.keyDown(folderTrigger, { key: "Enter", code: "Enter" });

      const canvasBadges = await screen.findAllByLabelText("Canvas");
      expect(canvasBadges.some((el) => el.getAttribute("data-format-indicator") === "canvas")).toBe(true);
      expect(screen.getByLabelText("Markdown")).toHaveAttribute("data-format-indicator", "markdown");
    });

    it("renders Canvas and Markdown indicators in LunoAiView WorkspaceFolderTree", () => {
      const notes: Note[] = [
        makeNote({ id: "ai-md", fileName: "notes.md", title: "notes", contentFormat: "markdown" }),
        makeNote({ id: "ai-cv", fileName: "diagram.canvas", title: "diagram", contentFormat: "canvas" }),
      ];

      render(
        <AppSettingsProvider>
          <TooltipProvider>
            <WorkspaceFolderTree
              notes={notes}
              actionType="attach"
              onSelectNote={vi.fn()}
            />
          </TooltipProvider>
        </AppSettingsProvider>
      );

      expect(screen.getByLabelText("Canvas")).toHaveAttribute("data-format-indicator", "canvas");
      expect(screen.getByLabelText("Markdown")).toHaveAttribute("data-format-indicator", "markdown");
    });
  });
});
