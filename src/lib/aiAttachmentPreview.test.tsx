import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import Editor from "@/components/Editor";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  AI_PREVIEW_TAB_PREFIX,
  buildAiAttachmentPreviewNote,
  buildAiAttachmentPreviewTabId,
  isAttachmentPreviewTabId,
  isVirtualTabId,
} from "@/lib/systemTabs";
import { saveNoteRecoveryBackup } from "@/lib/storageUtils";

const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("Luno AI Split Preview via Standard Editor Tab UI", () => {
  const originalElectronAPI = window.electronAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({ language: "en", showFileExtensions: false })
    );
  });

  afterEach(() => {
    if (originalElectronAPI !== undefined) {
      window.electronAPI = originalElectronAPI;
    } else {
      delete window.electronAPI;
    }
  });

  it("builds deterministic virtual ai-preview tab IDs and notes with inferred formats and safe image validation", () => {
    const imgId1 = buildAiAttachmentPreviewTabId({
      name: "Pasted image 1.png",
      dataUrl: SAMPLE_PNG_DATA_URL,
    });
    const imgId2 = buildAiAttachmentPreviewTabId({
      name: "Pasted image 1.png",
      dataUrl: SAMPLE_PNG_DATA_URL,
    });
    expect(imgId1.startsWith(AI_PREVIEW_TAB_PREFIX)).toBe(true);
    expect(imgId1).toBe(imgId2);
    expect(isAttachmentPreviewTabId(imgId1)).toBe(true);
    expect(isVirtualTabId(imgId1)).toBe(true);

    const imgNote = buildAiAttachmentPreviewNote({
      id: imgId1,
      name: "Pasted image 1.png",
      kind: "image",
      dataUrl: SAMPLE_PNG_DATA_URL,
      createdAt: 1000,
    });
    expect(imgNote.fileType).toBe("image");
    expect(imgNote.content).toBe(SAMPLE_PNG_DATA_URL);
    expect(imgNote.fileSize).toBeGreaterThan(0);

    const unsafeImgNote = buildAiAttachmentPreviewNote({
      id: "ai-preview:unsafe",
      name: "bad.png",
      kind: "image",
      dataUrl: "javascript:alert(1)",
      createdAt: 1000,
    });
    expect(unsafeImgNote.content).toBe("");

    expect(
      buildAiAttachmentPreviewNote({
        id: "ai-preview:md",
        name: "guide.md",
        kind: "text",
        content: "# Title",
        createdAt: 1000,
      }).contentFormat
    ).toBe("markdown");

    expect(
      buildAiAttachmentPreviewNote({
        id: "ai-preview:js",
        name: "app.js",
        kind: "text",
        content: "const x = 1;",
        createdAt: 1000,
      }).contentFormat
    ).toBe("javascript");

    expect(
      buildAiAttachmentPreviewNote({
        id: "ai-preview:json",
        name: "config.json",
        kind: "text",
        content: '{"ok":true}',
        createdAt: 1000,
      }).contentFormat
    ).toBe("plain");
  });

  it("never writes localStorage recovery backups for ephemeral ai-preview virtual notes", () => {
    const saved = saveNoteRecoveryBackup(
      { id: "ai-preview:temp1", fileName: "notes.md", isLocked: false },
      "Temporary uploaded text"
    );
    expect(saved).toBe(false);
    expect(window.localStorage.getItem("luno_backup_ai-preview:temp1")).toBeNull();
    expect(window.localStorage.getItem("luno_backup_fn_notes.md")).toBeNull();
  });

  it("renders pasted image attachments using the existing standard Editor image tab UI without touching workspace disk APIs", async () => {
    const readImageDataUrl = vi.fn();
    const writeFileContent = vi.fn();
    window.electronAPI = {
      getSavedWorkspace: vi.fn().mockResolvedValue({ folderPath: "C:/workspace" }),
      readImageDataUrl,
      writeFileContent,
    };

    const previewNote = buildAiAttachmentPreviewNote({
      id: "ai-preview:img-tab",
      name: "Pasted image 1.png",
      kind: "image",
      dataUrl: SAMPLE_PNG_DATA_URL,
      createdAt: Date.now(),
    });

    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Editor
            note={previewNote}
            notes={[]}
            paneId="right"
            isVisible={true}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    await waitFor(() => {
      const img = container.querySelector("img") as HTMLImageElement | null;
      expect(img).not.toBeNull();
      expect(img?.getAttribute("src")).toBe(SAMPLE_PNG_DATA_URL);
    });

    // Uses Editor's existing StatusZoomControl on the standard image status bar
    expect(container.querySelector('[data-status-zoom="true"]')).not.toBeNull();
    expect(readImageDataUrl).not.toHaveBeenCalled();
    expect(writeFileContent).not.toHaveBeenCalled();
  });

  it("renders uploaded text attachments in standard Editor read-only preview mode without disk writes", async () => {
    const writeFileContent = vi.fn();
    window.electronAPI = {
      getSavedWorkspace: vi.fn().mockResolvedValue({ folderPath: "C:/workspace" }),
      writeFileContent,
    };

    const previewNote = buildAiAttachmentPreviewNote({
      id: "ai-preview:txt-tab",
      name: "summary.txt",
      kind: "text",
      content: "Uploaded attachment preview line",
      createdAt: Date.now(),
    });

    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Editor
            note={previewNote}
            notes={[]}
            paneId="right"
            isVisible={true}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Uploaded attachment preview line/i)).toBeInTheDocument();
    });

    const proseMirror = container.querySelector(".ProseMirror");
    expect(proseMirror?.getAttribute("contenteditable")).toBe("false");
    expect(writeFileContent).not.toHaveBeenCalled();
  });
});
