import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CanvasEditorView } from "./CanvasEditorView";
import { sanitizeCanvasFilePath } from "@/lib/canvas/canvasSchema";
import { resolveFileMediaSrc, resolveFilePreviewMeta } from "@/lib/canvas/canvasMediaResolver";
import type { Note } from "@/hooks/useNotes";

describe("Canvas Editor-style Image Insertion", () => {
  it("preserves safe http/https URLs in sanitizeCanvasFilePath while blocking traversal and unsafe protocols", () => {
    expect(sanitizeCanvasFilePath("https://images.example.com/photo?w=800")).toBe(
      "https://images.example.com/photo?w=800"
    );
    expect(sanitizeCanvasFilePath("attachments/pic.png")).toBe("attachments/pic.png");
    expect(sanitizeCanvasFilePath("../secret.png")).toBe("");
    expect(sanitizeCanvasFilePath("javascript:alert(1)")).toBe("");
    expect(sanitizeCanvasFilePath("file:///etc/passwd")).toBe("");
  });

  it("classifies and resolves external image URLs with #image subpath", async () => {
    const url = "https://images.unsplash.com/photo-12345?w=800";
    expect(resolveFilePreviewMeta(url, undefined, "#image")).toEqual({ kind: "image" });
    const res = await resolveFileMediaSrc({
      mediaKind: "image",
      nodeFile: url,
    });
    expect(res.src).toBe(url);
    expect(res.detectedKind).toBe("image");
  });

  it("renders Editor-style Image dropdown in CanvasToolbar and inserts image by URL", async () => {
    const onContentChange = vi.fn();
    const canvasNote: Note = {
      id: "canvas-img-test",
      title: "Board",
      fileName: "board.canvas",
      content: JSON.stringify({ nodes: [], edges: [] }),
      contentFormat: "canvas",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <CanvasEditorView
            note={canvasNote}
            notes={[canvasNote]}
            paneId="main"
            isVisible={true}
            saveStatus="saved"
            lastEditedTime={Date.now()}
            onContentChange={onContentChange}
            onRequestSave={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const imageBtn = screen.getByRole("button", { name: /^Image$|^รูปภาพ$/i });
    expect(imageBtn).toBeInTheDocument();

    // Open Radix DropdownMenu via keyboard (Enter)
    imageBtn.focus();
    fireEvent.keyDown(imageBtn, { key: "Enter" });

    const byUrlItem = await screen.findByText(/Insert Image by URL|แทรกรูปจาก URL/i);
    expect(byUrlItem).toBeInTheDocument();
    expect(screen.getByText(/Select from Workspace|เลือกจาก Workspace/i)).toBeInTheDocument();
    expect(screen.getByText(/Upload Image|อัปโหลดรูปภาพ/i)).toBeInTheDocument();

    // Click "Insert Image by URL"
    fireEvent.click(byUrlItem);

    const urlInput = await screen.findByPlaceholderText(/https:\/\//i);
    fireEvent.change(urlInput, { target: { value: "https://example.com/sample-image.png" } });
    fireEvent.keyDown(urlInput, { key: "Enter" });

    await waitFor(() => {
      expect(onContentChange).toHaveBeenCalled();
      const lastCall = onContentChange.mock.calls[onContentChange.mock.calls.length - 1];
      const parsed = JSON.parse(lastCall[1]);
      expect(parsed.nodes).toHaveLength(1);
      expect(parsed.nodes[0]).toMatchObject({
        type: "file",
        file: "https://example.com/sample-image.png",
        subpath: "#image",
      });
    });
  });
});
