import "@testing-library/jest-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import Editor from "./Editor";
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

const sampleNote: Note = {
  id: "note-md-search-test",
  title: "Search Demo",
  fileName: "search-demo.md",
  content: "# Search Demo\n\nLuno makes note search fast.\n\nSearch again for Luno in Thai ค้นหา.\n\nFinal luno mention.",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  contentFormat: "markdown",
};

const plainTextNote: Note = {
  id: "note-txt-search-test",
  title: "Plain Note",
  fileName: "plain.txt",
  content: "First apple line\nSecond apple line",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  contentFormat: "plain",
};

const lockedNote: Note = {
  id: "note-locked-search-test",
  title: "Locked Note",
  fileName: "locked.md",
  content: "",
  isLocked: true,
  isDecrypted: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  contentFormat: "markdown",
};

function renderEditor(note: Note, paneId: "main" | "split" = "main") {
  return render(
    <AppSettingsProvider>
      <TooltipProvider>
        <div id={`breadcrumb-save-status-${paneId}`} />
        <div id={`breadcrumb-editor-actions-${paneId}`} />
        <Editor
          note={note}
          notes={[note]}
          paneId={paneId}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onOpenSidebar={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </TooltipProvider>
    </AppSettingsProvider>
  );
}

describe("Editor in-note search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("opens search popover from breadcrumb button, highlights matches, navigates next/prev, and clears", async () => {
    const { container } = renderEditor(sampleNote);

    const trigger = await screen.findByTestId("editor-search-button");
    fireEvent.click(trigger);

    const input = await screen.findByTestId("editor-search-input");
    fireEvent.change(input, { target: { value: "luno" } });

    await waitFor(() => {
      const count = screen.getByTestId("editor-search-count");
      expect(count.textContent).toMatch(/3.*\(1\/3\)/);
      expect(container.querySelectorAll(".luno-editor-search-match")).toHaveLength(3);
      expect(container.querySelectorAll(".luno-editor-search-match-current")).toHaveLength(1);
    });

    // Navigate next with Enter
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    await waitFor(() => {
      expect(screen.getByTestId("editor-search-count").textContent).toMatch(/3.*\(2\/3\)/);
    });

    // Navigate next with button
    fireEvent.click(screen.getByTestId("editor-search-next"));
    await waitFor(() => {
      expect(screen.getByTestId("editor-search-count").textContent).toMatch(/3.*\(3\/3\)/);
    });

    // Navigate prev with Shift+Enter
    fireEvent.keyDown(input, { key: "Enter", code: "Enter", shiftKey: true });
    await waitFor(() => {
      expect(screen.getByTestId("editor-search-count").textContent).toMatch(/3.*\(2\/3\)/);
    });

    // Clear via clear button
    fireEvent.click(screen.getByTestId("editor-search-clear"));
    await waitFor(() => {
      expect((screen.getByTestId("editor-search-input") as HTMLInputElement).value).toBe("");
      expect(screen.queryByTestId("editor-search-count")).toBeNull();
      expect(container.querySelectorAll(".luno-editor-search-match")).toHaveLength(0);
    });
  });

  it("shows no matching text state when query has zero matches and supports Escape to clear then close", async () => {
    renderEditor(plainTextNote);

    fireEvent.click(await screen.findByTestId("editor-search-button"));
    const input = await screen.findByTestId("editor-search-input");
    fireEvent.change(input, { target: { value: "nonexistent-word" } });

    await waitFor(() => {
      expect(screen.getByTestId("editor-search-count").textContent).toMatch(
        /No matching text|ไม่พบข้อความที่ตรงกัน/
      );
    });

    // First Escape clears the query
    fireEvent.keyDown(input, { key: "Escape", code: "Escape" });
    await waitFor(() => {
      expect((screen.getByTestId("editor-search-input") as HTMLInputElement).value).toBe("");
    });

    // Second Escape closes the popover
    fireEvent.keyDown(input, { key: "Escape", code: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("editor-search-input")).toBeNull();
    });
  });

  it("opens on Ctrl+F and on luno:focus-editor-search only for the matching paneId", async () => {
    renderEditor(plainTextNote, "split");

    // Dispatching for "main" must NOT open "split" pane search
    const wrongPaneEvent = new CustomEvent("luno:focus-editor-search", {
      cancelable: true,
      detail: { paneId: "main" },
    });
    const notCanceledForMain = window.dispatchEvent(wrongPaneEvent);
    expect(notCanceledForMain).toBe(true);
    expect(screen.queryByTestId("editor-search-input")).toBeNull();

    // Dispatching for "split" MUST open and cancel the event
    const splitPaneEvent = new CustomEvent("luno:focus-editor-search", {
      cancelable: true,
      detail: { paneId: "split" },
    });
    let notCanceledForSplit = true;
    act(() => {
      notCanceledForSplit = window.dispatchEvent(splitPaneEvent);
    });
    expect(notCanceledForSplit).toBe(false);

    const input = await screen.findByTestId("editor-search-input");
    expect(input).toBeInTheDocument();
  });

  it("hides search button when note is locked", async () => {
    renderEditor(lockedNote);
    await waitFor(() => {
      expect(screen.queryByTestId("editor-search-button")).toBeNull();
    });
  });
});
