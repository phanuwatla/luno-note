import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react";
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

const baseNote: Note = {
  id: "test-note-plain-paste",
  title: "Plain Paste Note",
  content: "",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  fileName: "plain-paste.md",
  contentFormat: "markdown",
};

describe("Editor Paste Plain Text (Ctrl+Shift+V)", () => {
  const originalClipboard = navigator.clipboard;
  const originalElectronAPI = window.electronAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: originalClipboard,
      configurable: true,
    });
    if (originalElectronAPI !== undefined) {
      window.electronAPI = originalElectronAPI;
    } else {
      delete window.electronAPI;
    }
  });

  it("pastes multi-line text literally without HTML formatting on Ctrl+Shift+V even when clipboard also has an image", async () => {
    const readClipboardText = vi.fn().mockResolvedValue("<b>Bold Text</b>\r\nSecond Line");
    const readClipboardImageSync = vi.fn().mockReturnValue({
      hasImage: true,
      dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      fileName: "should-not-paste.png",
    });

    window.electronAPI = {
      readClipboardText,
      readClipboardImageSync,
    };

    Object.defineProperty(navigator, "clipboard", {
      value: {
        readText: vi.fn().mockRejectedValue(new DOMException("Read permission denied", "NotAllowedError")),
      },
      configurable: true,
    });

    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Editor note={baseNote} onUpdate={vi.fn()} onDelete={vi.fn()} onOpenSidebar={vi.fn()} />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const proseMirror = await waitFor(() => {
      const el = container.querySelector(".ProseMirror") as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });

    fireEvent.keyDown(proseMirror, {
      key: "V",
      code: "KeyV",
      ctrlKey: true,
      shiftKey: true,
    });

    await waitFor(() => {
      expect(readClipboardText).toHaveBeenCalledTimes(1);
      expect(proseMirror.textContent).toContain("<b>Bold Text</b>");
      expect(proseMirror.textContent).toContain("Second Line");
    });

    // Must not parse <b> as bold formatting or paste the image
    expect(proseMirror.querySelector("strong, b")).toBeNull();
    expect(proseMirror.querySelector("img")).toBeNull();
    expect(readClipboardImageSync).not.toHaveBeenCalled();
  });

  it("supports Ctrl+Shift+V with Thai keyboard layout (code=KeyV, key=ฮ)", async () => {
    const readClipboardText = vi.fn().mockResolvedValue("ข้อความธรรมดา");
    window.electronAPI = { readClipboardText };

    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Editor note={baseNote} onUpdate={vi.fn()} onDelete={vi.fn()} onOpenSidebar={vi.fn()} />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const proseMirror = await waitFor(() => {
      const el = container.querySelector(".ProseMirror") as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });

    fireEvent.keyDown(proseMirror, {
      key: "ฮ",
      code: "KeyV",
      ctrlKey: true,
      shiftKey: true,
    });

    await waitFor(() => {
      expect(readClipboardText).toHaveBeenCalledTimes(1);
      expect(proseMirror.textContent).toContain("ข้อความธรรมดา");
    });
  });

  it("preserves rich HTML formatting when clicking the context menu Paste button (matching Ctrl+V)", async () => {
    const origElementFromPoint = document.elementFromPoint;
    const origDOMRect = globalThis.DOMRect;
    document.elementFromPoint = vi.fn().mockReturnValue(null);
    if (!globalThis.DOMRect || typeof globalThis.DOMRect.fromRect !== "function") {
      globalThis.DOMRect = {
        fromRect: (r?: DOMRectInit) =>
          ({
            x: r?.x ?? 0,
            y: r?.y ?? 0,
            width: r?.width ?? 0,
            height: r?.height ?? 0,
            top: r?.y ?? 0,
            left: r?.x ?? 0,
            bottom: (r?.y ?? 0) + (r?.height ?? 0),
            right: (r?.x ?? 0) + (r?.width ?? 0),
            toJSON: () => ({}),
          }) as DOMRect,
      } as typeof DOMRect;
    }

    try {
      const readClipboardHtml = vi.fn().mockResolvedValue("<p><strong>Bold Heading</strong> and <em>italic</em></p>");
      const readClipboardText = vi.fn().mockResolvedValue("Bold Heading and italic");
      window.electronAPI = {
        readClipboardHtml,
        readClipboardText,
      };

      const { container, findByText } = render(
        <AppSettingsProvider>
          <TooltipProvider>
            <Editor note={baseNote} onUpdate={vi.fn()} onDelete={vi.fn()} onOpenSidebar={vi.fn()} />
          </TooltipProvider>
        </AppSettingsProvider>
      );

      const proseMirror = await waitFor(() => {
        const el = container.querySelector(".ProseMirror") as HTMLElement | null;
        expect(el).not.toBeNull();
        return el!;
      });

      fireEvent.contextMenu(proseMirror);
      const pasteItem = await findByText(/^Paste$/i);
      fireEvent.click(pasteItem);

      await waitFor(() => {
        expect(readClipboardHtml).toHaveBeenCalledTimes(1);
        expect(proseMirror.querySelector("strong")?.textContent).toBe("Bold Heading");
        expect(proseMirror.querySelector("em")?.textContent).toBe("italic");
      });
    } finally {
      document.elementFromPoint = origElementFromPoint;
      globalThis.DOMRect = origDOMRect;
    }
  });
});
