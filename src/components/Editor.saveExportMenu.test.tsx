import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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

const markdownNote: Note = {
  id: "note-md-save-menu",
  title: "Save Menu Test",
  fileName: "save-menu.md",
  content: "# Hello",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  contentFormat: "markdown",
};

const pdfNote: Note = {
  id: "note-pdf-save-menu",
  title: "Document",
  fileName: "document.pdf",
  fileType: "binary",
  content: "",
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

describe("Editor Save Dropdown includes Export items consistently", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("includes Export as PDF and Export as Word in Markdown Save dropdown", async () => {
    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <div id="breadcrumb-save-status-main" />
          <div id="breadcrumb-editor-actions-main" />
          <Editor
            note={markdownNote}
            notes={[markdownNote]}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const saveTrigger = await screen.findByRole("button", { name: /^(Save file|บันทึกไฟล์)$/i });

    const statusPortal = document.getElementById("breadcrumb-save-status-main");
    expect(statusPortal?.innerHTML).toContain("text-primary");
    expect(statusPortal?.innerHTML).toContain("fill-primary");
    expect(statusPortal?.innerHTML).not.toContain("emerald-");

    fireEvent.keyDown(saveTrigger, { key: "Enter", code: "Enter" });

    await waitFor(() => {
      expect(screen.getByRole("menuitem", { name: /^(Save|บันทึก)$/i })).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: /^(Save As|บันทึกเป็น)$/i })).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: /^(Export as PDF|ส่งออกเป็น PDF)$/i })).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: /^(Export as Word \(\.doc\)|ส่งออกเป็น Word \(\.doc\))$/i })).toBeInTheDocument();
    });
  });

  it("includes Flattened PDF and Form Data PDF in PDF Save dropdown", async () => {
    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <div id="breadcrumb-save-status-main" />
          <div id="breadcrumb-editor-actions-main" />
          <Editor
            note={pdfNote}
            notes={[pdfNote]}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const saveTrigger = await screen.findByRole("button", { name: /^(Save file|บันทึกไฟล์)$/i });

    const statusPortal = document.getElementById("breadcrumb-save-status-main");
    expect(statusPortal?.innerHTML).toContain("text-primary");
    expect(statusPortal?.innerHTML).toContain("fill-primary");
    expect(statusPortal?.innerHTML).not.toContain("emerald-");

    fireEvent.keyDown(saveTrigger, { key: "Enter", code: "Enter" });

    await waitFor(() => {
      expect(screen.getByRole("menuitem", { name: /^(Save|บันทึก)$/i })).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: /^(Save As|บันทึกเป็น)$/i })).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: /Flattened PDF|PDF รวมคำอธิบาย/i })).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: /Form Data PDF|PDF ข้อมูลแบบฟอร์ม/i })).toBeInTheDocument();
    });
  });
});
