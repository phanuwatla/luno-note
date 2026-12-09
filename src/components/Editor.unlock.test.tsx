import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { act, render, waitFor } from "@testing-library/react";
import Editor, { clearNoteEditorHistory, noteEditorStateMap } from "@/components/Editor";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import { encryptNoteContent } from "@/lib/noteCrypto";
import {
  clearCanvasHistorySession,
  createCanvasHistory,
  loadCanvasHistorySession,
  saveCanvasHistorySession,
} from "@/lib/canvas/canvasHistory";
import type { Note } from "@/hooks/useNotes";

const storageMap = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => storageMap.get(key) ?? null,
  setItem: (key: string, val: string) => {
    storageMap.set(key, String(val));
  },
  removeItem: (key: string) => {
    storageMap.delete(key);
  },
  clear: () => {
    storageMap.clear();
  },
  key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
  get length() {
    return storageMap.size;
  },
};
Object.defineProperty(globalThis, "localStorage", { value: localStorageMock, writable: true });
Object.defineProperty(window, "localStorage", { value: localStorageMock, writable: true });

describe("Editor PIN unlock immediate content rendering", () => {
  beforeEach(() => {
    storageMap.clear();
    noteEditorStateMap.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders decrypted note content immediately after unlocking without switching tabs, and handles relock -> unlock", async () => {
    const plainText = "# Secret Note\n\nUnlocked body paragraph for immediate display.";
    const encrypted = await encryptNoteContent(plainText, "123456");

    const lockedNote: Note = {
      id: "locked-note-1",
      title: "Secret Note",
      fileName: "Secret Note.md",
      content: encrypted,
      encryptedContent: encrypted,
      isLocked: true,
      isDecrypted: false,
      contentFormat: "markdown",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const makeTree = (note: Note) => (
      <AppSettingsProvider>
        <Editor
          note={note}
          notes={[note]}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onOpenSidebar={vi.fn()}
          isVisible={true}
        />
      </AppSettingsProvider>
    );

    const { container, rerender } = render(makeTree(lockedNote));

    // Initially locked: LockedNoteViewer is shown, no ProseMirror editor content
    expect(container.querySelector(".ProseMirror")).toBeNull();
    expect(container.querySelectorAll('input[inputmode="numeric"]').length).toBe(6);

    // Unlock in-place (same note.id, same isVisible)
    clearNoteEditorHistory(lockedNote.id);
    const unlockedNote: Note = {
      ...lockedNote,
      content: plainText,
      isLocked: true,
      isDecrypted: true,
    };

    await act(async () => {
      rerender(makeTree(unlockedNote));
    });

    await waitFor(() => {
      const proseMirror = container.querySelector(".ProseMirror");
      expect(proseMirror).not.toBeNull();
      expect(proseMirror?.textContent).toContain("Unlocked body paragraph for immediate display.");
    });

    // Relock in-place (without calling clearNoteEditorHistory to also test the Editor guard)
    const relockedNote: Note = {
      ...lockedNote,
      content: encrypted,
      isLocked: true,
      isDecrypted: false,
    };

    await act(async () => {
      rerender(makeTree(relockedNote));
    });

    await waitFor(() => {
      expect(container.querySelector(".ProseMirror")).toBeNull();
      expect(container.querySelectorAll('input[inputmode="numeric"]').length).toBe(6);
    });

    // Unlock again in-place -> must render decrypted content immediately
    await act(async () => {
      rerender(makeTree(unlockedNote));
    });

    await waitFor(() => {
      const proseMirror = container.querySelector(".ProseMirror");
      expect(proseMirror).not.toBeNull();
      expect(proseMirror?.textContent).toContain("Unlocked body paragraph for immediate display.");
    });
  });

  it("renders decrypted note content immediately after removing PIN lock", async () => {
    const plainText = "# Removed Lock\n\nVisible right after removing PIN.";
    const encrypted = await encryptNoteContent(plainText, "654321");

    const lockedNote: Note = {
      id: "locked-note-2",
      title: "Removed Lock",
      fileName: "Removed Lock.md",
      content: encrypted,
      encryptedContent: encrypted,
      isLocked: true,
      isDecrypted: false,
      contentFormat: "markdown",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const makeTree = (note: Note) => (
      <AppSettingsProvider>
        <Editor
          note={note}
          notes={[note]}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onOpenSidebar={vi.fn()}
          isVisible={true}
        />
      </AppSettingsProvider>
    );

    const { container, rerender } = render(makeTree(lockedNote));
    expect(container.querySelector(".ProseMirror")).toBeNull();

    clearNoteEditorHistory(lockedNote.id);
    const unpinnedNote: Note = {
      ...lockedNote,
      content: plainText,
      encryptedContent: undefined,
      isLocked: false,
      isDecrypted: true,
    };

    await act(async () => {
      rerender(makeTree(unpinnedNote));
    });

    await waitFor(() => {
      const proseMirror = container.querySelector(".ProseMirror");
      expect(proseMirror).not.toBeNull();
      expect(proseMirror?.textContent).toContain("Visible right after removing PIN.");
    });
  });

  it("keeps content visible immediately after removing PIN on an already-unlocked note", async () => {
    const plainText = "# Already Unlocked\n\nStill visible immediately after removing PIN.";
    const encrypted = await encryptNoteContent(plainText, "112233");

    const unlockedPinnedNote: Note = {
      id: "locked-note-3",
      title: "Already Unlocked",
      fileName: "Already Unlocked.md",
      content: plainText,
      encryptedContent: encrypted,
      isLocked: true,
      isDecrypted: true,
      contentFormat: "markdown",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const makeTree = (note: Note) => (
      <AppSettingsProvider>
        <Editor
          note={note}
          notes={[note]}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onOpenSidebar={vi.fn()}
          isVisible={true}
        />
      </AppSettingsProvider>
    );

    const { container, rerender } = render(makeTree(unlockedPinnedNote));

    await waitFor(() => {
      const proseMirror = container.querySelector(".ProseMirror");
      expect(proseMirror?.textContent).toContain("Still visible immediately after removing PIN.");
    });

    // Simulate handleConfirmRemovePin: dispatches luno:clear-note-editor-history then updates isLocked: false
    const unpinnedNote: Note = {
      ...unlockedPinnedNote,
      content: plainText,
      encryptedContent: undefined,
      isLocked: false,
      isDecrypted: true,
    };

    await act(async () => {
      clearNoteEditorHistory(unlockedPinnedNote.id);
      rerender(makeTree(unpinnedNote));
    });

    await waitFor(() => {
      const proseMirror = container.querySelector(".ProseMirror");
      expect(proseMirror).not.toBeNull();
      expect(proseMirror?.textContent).toContain("Still visible immediately after removing PIN.");
    });
  });

  it("gates locked .canvas files behind LockedNoteViewer, unlocks into CanvasEditorView, and clears canvas history on relock (LN-LOCK-01)", async () => {
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);

    const canvasPlain = JSON.stringify({
      nodes: [
        {
          id: "secret-card-1",
          type: "text",
          x: 40,
          y: 40,
          width: 260,
          height: 140,
          text: "Top Secret Canvas Card",
        },
      ],
      edges: [],
    });
    const encryptedCanvas = await encryptNoteContent(canvasPlain, "246810", 100_000);

    const lockedCanvasNote: Note = {
      id: "locked-canvas-1",
      title: "Secret Board",
      fileName: "Secret Board.canvas",
      content: encryptedCanvas,
      encryptedContent: encryptedCanvas,
      isLocked: true,
      isDecrypted: false,
      contentFormat: "canvas",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    clearCanvasHistorySession(lockedCanvasNote.id);

    const makeTree = (note: Note) => (
      <AppSettingsProvider>
        <TooltipProvider delayDuration={0}>
          <Editor
            note={note}
            notes={[note]}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
            isVisible={true}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const { container, rerender } = render(makeTree(lockedCanvasNote));

    // Locked state: shows 6-digit PIN entry, never renders CanvasEditorView or secret card text
    expect(container.querySelector('[data-canvas-view="true"]')).toBeNull();
    expect(container.querySelectorAll('input[inputmode="numeric"]').length).toBe(6);
    expect(container.textContent).not.toContain("Top Secret Canvas Card");

    // Pre-warm lazy CanvasEditorView module so Suspense resolves immediately in Vitest
    await import("@/components/canvas/CanvasEditorView");

    // Unlock in-place
    const unlockedCanvasNote: Note = {
      ...lockedCanvasNote,
      content: canvasPlain,
      isLocked: true,
      isDecrypted: true,
    };

    await act(async () => {
      clearNoteEditorHistory(lockedCanvasNote.id);
      rerender(makeTree(unlockedCanvasNote));
    });

    await waitFor(
      () => {
        expect(container.querySelector('[data-canvas-view="true"]')).not.toBeNull();
        expect(container.textContent).toContain("Top Secret Canvas Card");
      },
      { timeout: 10000 }
    );

    // Simulate active Canvas undo/redo cache created while editing unlocked board
    saveCanvasHistorySession(
      lockedCanvasNote.id,
      createCanvasHistory(JSON.parse(canvasPlain)),
      canvasPlain
    );
    expect(loadCanvasHistorySession(lockedCanvasNote.id, canvasPlain)).not.toBeNull();

    // Relock -> canvas history session MUST be cleared and LockedNoteViewer restored
    const relockedCanvasNote: Note = {
      ...lockedCanvasNote,
      content: encryptedCanvas,
      isLocked: true,
      isDecrypted: false,
    };

    await act(async () => {
      clearNoteEditorHistory(lockedCanvasNote.id);
      rerender(makeTree(relockedCanvasNote));
    });

    await waitFor(() => {
      expect(container.querySelector('[data-canvas-view="true"]')).toBeNull();
      expect(container.querySelectorAll('input[inputmode="numeric"]').length).toBe(6);
      expect(container.textContent).not.toContain("Top Secret Canvas Card");
    });
    expect(loadCanvasHistorySession(lockedCanvasNote.id, canvasPlain)).toBeNull();
  }, 15_000);
});
