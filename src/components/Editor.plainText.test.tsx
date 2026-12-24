import "@testing-library/jest-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Editor, { clearNoteEditorHistory, renderMarkdownToEditorHtml } from "./Editor";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import type { Note } from "@/hooks/useNotes";

vi.mock("@/hooks/use-toast", () => ({
  toast: vi.fn(),
  useToast: () => ({
    toast: vi.fn(),
    toasts: [],
    dismiss: vi.fn(),
  }),
}));

vi.mock("@/components/PdfEditorView", () => ({
  PdfEditorView: React.forwardRef(() => <div data-testid="mock-pdf-editor" />),
  clearPdfEditorDraft: vi.fn(),
  pdfDraftBookmarksMap: new Map(),
  pdfSessionCleanBase64Map: new Map(),
}));

const plainNote: Note = {
  id: "note-plain-studio-test",
  title: "scratchpad",
  fileName: "scratchpad.txt",
  content: "First apple line\nSecond apple line\nThird banana line",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  contentFormat: "plain",
};

const markdownNote: Note = {
  id: "note-md-studio-test",
  title: "Doc",
  fileName: "doc.md",
  content: "# Doc\n\nParagraph text",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  contentFormat: "markdown",
};

function renderEditor(
  note: Note,
  overrides: Partial<React.ComponentProps<typeof Editor>> = {}
) {
  const onUpdate = overrides.onUpdate ?? vi.fn();
  const onRenameFile = overrides.onRenameFile ?? vi.fn();
  const rendered = render(
    <AppSettingsProvider>
      <TooltipProvider>
        <div id="breadcrumb-save-status-main" />
        <div id="breadcrumb-editor-actions-main" />
        <Editor
          note={note}
          notes={[note]}
          paneId="main"
          onUpdate={onUpdate}
          onDelete={vi.fn()}
          onRenameFile={onRenameFile}
          onOpenSidebar={vi.fn()}
          onOpenSettings={vi.fn()}
          {...overrides}
        />
      </TooltipProvider>
    </AppSettingsProvider>
  );
  return { ...rendered, onUpdate, onRenameFile };
}

describe("Plain Text (.txt) Editor enhancements", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("renders dedicated Plain-Text Toolbar tools and line count for .txt notes, but not for .md notes", async () => {
    const { unmount } = renderEditor(plainNote);

    expect(await screen.findByTestId("plain-toolbar-transform")).toBeInTheDocument();
    expect(screen.getByTestId("plain-toolbar-insert")).toBeInTheDocument();
    expect(screen.getByTestId("plain-toolbar-line-numbers")).toBeInTheDocument();
    expect(screen.getByTestId("plain-toolbar-monospace")).toBeInTheDocument();
    expect(screen.getByTestId("plain-toolbar-copy-all")).toBeInTheDocument();
    expect(screen.getByTestId("plain-toolbar-convert-md")).toBeInTheDocument();
    expect(screen.queryByTestId("plain-toolbar-find-replace")).toBeNull();
    expect(screen.queryByTestId("plain-toolbar-word-wrap")).toBeNull();
    expect(screen.getByTestId("editor-line-count")).toHaveTextContent(/3/);

    unmount();

    renderEditor(markdownNote);
    await waitFor(() => {
      expect(screen.queryByTestId("plain-toolbar-transform")).toBeNull();
      expect(screen.queryByTestId("plain-toolbar-convert-md")).toBeNull();
      expect(screen.queryByTestId("editor-line-count")).toBeNull();
    });
  });

  it("toggles Line Numbers and Monospace classes on the plain-text editor", async () => {
    const { container } = renderEditor(plainNote);

    const editorHost = await waitFor(() => {
      const el = container.querySelector('[data-plain-text-editor="true"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    expect(editorHost.className).not.toContain("plain-text-line-numbers");
    expect(editorHost.className).not.toContain("plain-text-monospace");

    fireEvent.click(screen.getByTestId("plain-toolbar-line-numbers"));
    fireEvent.click(screen.getByTestId("plain-toolbar-monospace"));

    await waitFor(() => {
      expect(editorHost.className).toContain("plain-text-line-numbers");
      expect(editorHost.className).toContain("plain-text-monospace");
    });
  });

  it("supports Find & Replace (Replace All) from the search popover with bare active styles", async () => {
    const { container } = renderEditor(plainNote);

    fireEvent.click(await screen.findByTestId("editor-search-button"));
    const toggleReplaceBtn = await screen.findByTestId("editor-search-toggle-replace");
    fireEvent.click(toggleReplaceBtn);

    expect(toggleReplaceBtn.className).not.toContain("bg-primary");

    const findInput = await screen.findByTestId("editor-search-input");
    const replaceInput = await screen.findByTestId("editor-replace-input");

    fireEvent.change(findInput, { target: { value: "apple" } });
    await waitFor(() => {
      expect(screen.getByTestId("editor-search-count").textContent).toMatch(/2/);
    });

    fireEvent.change(replaceInput, { target: { value: "orange" } });
    fireEvent.click(screen.getByTestId("editor-replace-all"));

    await waitFor(() => {
      const proseMirror = container.querySelector(".ProseMirror");
      expect(proseMirror?.textContent).toContain("First orange line");
      expect(proseMirror?.textContent).toContain("Second orange line");
      expect(proseMirror?.textContent).not.toContain("apple");
    });
  });

  it("converts .txt note to Markdown (.md) after confirmation", async () => {
    const { onUpdate, onRenameFile } = renderEditor(plainNote);

    fireEvent.click(await screen.findByTestId("plain-toolbar-convert-md"));
    const confirmBtn = await screen.findByTestId("confirm-convert-to-markdown");
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(onUpdate).toHaveBeenCalledWith(
        plainNote.id,
        expect.objectContaining({ contentFormat: "markdown", title: "scratchpad" })
      );
      expect(onRenameFile).toHaveBeenCalledWith(plainNote, "scratchpad.md");
    });
  });

  it("opens Go to Line popover from status bar and navigates to the target line", async () => {
    renderEditor(plainNote);

    const statusLineCol = await screen.findByTestId("editor-status-line-col");
    fireEvent.click(statusLineCol);

    const input = await screen.findByTestId("editor-goto-line-input");
    fireEvent.change(input, { target: { value: "3" } });
    fireEvent.click(screen.getByTestId("editor-goto-line-submit"));

    await waitFor(() => {
      expect(screen.queryByTestId("editor-goto-line-input")).toBeNull();
      expect(screen.getByTestId("editor-status-line-col").textContent).toMatch(/3/);
    });
  });

  it("copies full plain text via Copy All toolbar button", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    renderEditor(plainNote);

    fireEvent.click(await screen.findByTestId("plain-toolbar-copy-all"));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        "First apple line\nSecond apple line\nThird banana line"
      );
    });
  });

  it("applies Match Case and Whole Word filters inside Find & Replace", async () => {
    const caseNote: Note = {
      ...plainNote,
      id: "note-plain-case-test",
      content: "Cat cat catalog CAT",
    };
    renderEditor(caseNote);

    fireEvent.click(await screen.findByTestId("editor-search-button"));
    const findInput = await screen.findByTestId("editor-search-input");
    fireEvent.change(findInput, { target: { value: "cat" } });

    await waitFor(() => {
      expect(screen.getByTestId("editor-search-count").textContent).toMatch(/4/);
    });

    const matchCaseBtn = screen.getByTestId("editor-search-match-case");
    fireEvent.click(matchCaseBtn);
    await waitFor(() => {
      expect(screen.getByTestId("editor-search-count").textContent).toMatch(/2/);
      expect(matchCaseBtn.className).toContain("text-primary");
      expect(matchCaseBtn.className).not.toContain("bg-primary");
    });

    const wholeWordBtn = screen.getByTestId("editor-search-whole-word");
    fireEvent.click(wholeWordBtn);
    await waitFor(() => {
      expect(screen.getByTestId("editor-search-count").textContent).toMatch(/1/);
      expect(wholeWordBtn.className).toContain("text-primary");
      expect(wholeWordBtn.className).not.toContain("bg-primary");
    });
  });

  it("preserves exact blank lines across repeated open, serialize, close, and reopen cycles for .txt files", async () => {
    const originalWithBlankLines = [
      "Header line",
      "",
      "Section 1",
      "",
      "",
      "Section 2",
    ].join("\n");

    // 1. Plain-text HTML conversion emits empty <p></p> (not <p><br></p>) for TipTap and normalizes CRLF
    expect(
      renderMarkdownToEditorHtml("Header line\r\n\r\nSection 1", { contentFormat: "plain" })
    ).toBe("<p>Header line</p><p></p><p>Section 1</p>");
    expect(
      renderMarkdownToEditorHtml("Header line\n\nSection 1", {
        contentFormat: "plain",
        forStaticHtmlPreview: true,
      })
    ).toBe("<p>Header line</p><p><br></p><p>Section 1</p>");

    // 2. Repeated open -> serialize (Copy All) -> close -> reopen must never multiply blank lines
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    let currentContent = originalWithBlankLines;
    const noteId = "note-plain-blank-line-roundtrip";

    for (let cycle = 0; cycle < 3; cycle++) {
      writeText.mockClear();
      const cycleNote: Note = {
        ...plainNote,
        id: noteId,
        fileName: "roundtrip.txt",
        content: currentContent,
        contentFormat: "plain",
      };

      const { container, unmount } = renderEditor(cycleNote);

      await waitFor(() => {
        expect(screen.getByTestId("editor-line-count")).toHaveTextContent(/6/);
      });

      // Empty paragraphs must not contain stray hardBreak <br> nodes (only ProseMirror's trailingBreak)
      const nonTrailingBrs = container.querySelectorAll(".ProseMirror br:not(.ProseMirror-trailingBreak)");
      expect(nonTrailingBrs.length).toBe(0);

      fireEvent.click(await screen.findByTestId("plain-toolbar-copy-all"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });

      currentContent = writeText.mock.calls[0][0];
      expect(currentContent).toBe(originalWithBlankLines);

      clearNoteEditorHistory(noteId);
      unmount();
    }
  });
});
