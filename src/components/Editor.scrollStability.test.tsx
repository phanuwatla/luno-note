import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { Editor as CoreEditor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import Editor, {
  CustomParagraph,
  CustomTaskItem,
  LivePreview,
  isAttributeOnlyTransaction,
  livePreviewPluginKey,
  noteScrollPositionMap,
  setNoteScrollPosition,
} from "@/components/Editor";
import { livePreviewUndo, livePreviewRedo } from "@/components/editor/extensions/livePreview";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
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

function findFirstTaskItemPos(editor: CoreEditor): number {
  let foundPos = -1;
  editor.state.doc.descendants((node, pos) => {
    if (foundPos === -1 && node.type.name === "taskItem") {
      foundPos = pos;
      return false;
    }
    return true;
  });
  return foundPos;
}

describe("Editor scroll stability on checkbox click, undo, and mode switches", () => {
  const editorsToCleanup: CoreEditor[] = [];

  beforeEach(() => {
    storageMap.clear();
    noteScrollPositionMap.clear();
  });

  afterEach(() => {
    while (editorsToCleanup.length > 0) {
      editorsToCleanup.pop()?.destroy();
    }
    vi.restoreAllMocks();
  });

  it("CustomTaskItem prevents mousedown focus steal on label & input and dispatches non-scrolling transaction", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);

    try {
      const livePreviewEnabled = false;
      const editor = new CoreEditor({
        element: host,
        extensions: [
          StarterKit.configure({ paragraph: false, undoRedo: false }),
          CustomParagraph,
          TaskList,
          CustomTaskItem.configure({ nested: true }),
          LivePreview.configure({ enabled: () => livePreviewEnabled }),
        ],
        content:
          '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>Top Task</p></li></ul><p>Line 1</p><p>Bottom line</p>',
      });
      editorsToCleanup.push(editor);

      // Put cursor at the bottom of the document (off-screen scenario)
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
      const bottomSelPos = editor.state.selection.from;

      const label = host.querySelector('ul[data-type="taskList"] li > label') as HTMLLabelElement;
      const checkbox = host.querySelector('ul[data-type="taskList"] input[type="checkbox"]') as HTMLInputElement;
      expect(label).not.toBeNull();
      expect(checkbox).not.toBeNull();

      // Clicking label padding OR checkbox must call preventDefault() on mousedown
      const labelMouseDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      label.dispatchEvent(labelMouseDown);
      expect(labelMouseDown.defaultPrevented).toBe(true);

      const inputMouseDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      checkbox.dispatchEvent(inputMouseDown);
      expect(inputMouseDown.defaultPrevented).toBe(true);

      // Capture transactions emitted when toggling checkbox
      const dispatchedTxs: Array<{ tr: Transaction }> = [];
      editor.on("transaction", ({ transaction }) => {
        dispatchedTxs.push({ tr: transaction });
      });

      checkbox.checked = true;
      fireEvent.change(checkbox, { target: { checked: true } });

      expect(dispatchedTxs.length).toBeGreaterThan(0);
      const toggleTr = dispatchedTxs[0].tr;
      expect(toggleTr.getMeta("isTaskToggle")).toBe(true);
      expect(toggleTr.getMeta("skipCursorScroll")).toBe(true);
      expect(toggleTr.scrolledIntoView).toBe(false);
      expect(isAttributeOnlyTransaction(toggleTr)).toBe(true);

      // Cursor remains untouched at the bottom, and taskItem checked attr updated
      const taskPos = findFirstTaskItemPos(editor);
      expect(editor.state.doc.nodeAt(taskPos)?.attrs.checked).toBe(true);
      expect(editor.state.selection.from).toBe(bottomSelPos);
    } finally {
      host.remove();
    }
  });

  it("preserves scroll (no scrolledIntoView) when undoing/redoing a checkbox toggle with LivePreview OFF", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);

    try {
      const editor = new CoreEditor({
        element: host,
        extensions: [
          StarterKit.configure({ paragraph: false }),
          CustomParagraph,
          TaskList,
          CustomTaskItem.configure({ nested: true }),
          LivePreview.configure({ enabled: () => false }),
        ],
        content:
          '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>Top Task</p></li></ul><p>Bottom line</p>',
      });
      editorsToCleanup.push(editor);

      editor.commands.setTextSelection(editor.state.doc.content.size - 1);

      const checkbox = host.querySelector('ul[data-type="taskList"] input[type="checkbox"]') as HTMLInputElement;
      checkbox.checked = true;
      fireEvent.change(checkbox, { target: { checked: true } });

      const taskPos = findFirstTaskItemPos(editor);
      expect(editor.state.doc.nodeAt(taskPos)?.attrs.checked).toBe(true);

      const undoTxs: Transaction[] = [];
      const handler = ({ transaction }: { transaction: Transaction }) => {
        undoTxs.push(transaction);
      };
      editor.on("transaction", handler);

      // Undo checkbox click -> must revert without scrolledIntoView
      expect(editor.commands.undo()).toBe(true);
      expect(editor.state.doc.nodeAt(taskPos)?.attrs.checked).toBe(false);
      expect(undoTxs.length).toBe(1);
      expect(undoTxs[0].scrolledIntoView).toBe(false);
      expect(undoTxs[0].getMeta("skipCursorScroll")).toBe(true);

      // Redo checkbox click -> must reapply without scrolledIntoView
      undoTxs.length = 0;
      expect(editor.commands.redo()).toBe(true);
      expect(editor.state.doc.nodeAt(taskPos)?.attrs.checked).toBe(true);
      expect(undoTxs.length).toBe(1);
      expect(undoTxs[0].scrolledIntoView).toBe(false);
      expect(undoTxs[0].getMeta("skipCursorScroll")).toBe(true);
    } finally {
      host.remove();
    }
  });

  it("preserves scroll and active LivePreview block when undoing/redoing a checkbox toggle with LivePreview ON", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);

    try {
      const editor = new CoreEditor({
        element: host,
        extensions: [
          StarterKit.configure({ paragraph: false }),
          CustomParagraph,
          TaskList,
          CustomTaskItem.configure({ nested: true }),
          LivePreview.configure({ enabled: () => true }),
        ],
        content:
          '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>Top Task</p></li></ul><p>Middle</p><h2>Bottom Heading</h2>',
      });
      editorsToCleanup.push(editor);

      // Simulate focused bottom heading with typing so liveHistoryActive becomes true
      const bottomEnd = editor.state.doc.content.size - 1;
      editor.view.dispatch(
        editor.state.tr
          .setSelection(TextSelection.create(editor.state.doc, bottomEnd))
          .insertText(" Extra", bottomEnd)
      );

      const checkbox = host.querySelector('ul[data-type="taskList"] input[type="checkbox"]') as HTMLInputElement;
      checkbox.checked = true;
      fireEvent.change(checkbox, { target: { checked: true } });

      const taskPos = findFirstTaskItemPos(editor);
      expect(editor.state.doc.nodeAt(taskPos)?.attrs.checked).toBe(true);

      const lpState = livePreviewPluginKey.getState(editor.state);
      const lastEntry = lpState?.undoStack[lpState.undoStack.length - 1];
      expect(lastEntry?.skipScroll).toBe(true);

      const txs: Transaction[] = [];
      editor.on("transaction", ({ transaction }) => {
        txs.push(transaction);
      });

      // Undo #1 -> reverts checkbox without scrolling to bottom
      expect(
        livePreviewUndo(editor.state, editor.view.dispatch, { isEnabled: true })
      ).toBe(true);
      expect(editor.state.doc.nodeAt(taskPos)?.attrs.checked).toBe(false);
      expect(txs.some((t) => t.scrolledIntoView)).toBe(false);
      expect(txs.some((t) => t.getMeta("skipCursorScroll") === true)).toBe(true);

      // Redo #1 -> re-checks checkbox without scrolling to bottom
      txs.length = 0;
      expect(
        livePreviewRedo(editor.state, editor.view.dispatch, { isEnabled: true })
      ).toBe(true);
      expect(editor.state.doc.nodeAt(taskPos)?.attrs.checked).toBe(true);
      expect(txs.some((t) => t.scrolledIntoView)).toBe(false);
      expect(txs.some((t) => t.getMeta("skipCursorScroll") === true)).toBe(true);
    } finally {
      host.remove();
    }
  });

  it("does not jump editor scrollTop to bottom when toggling checkbox or cancelling scroll restoration via user wheel", async () => {
    const checklistNote: Note = {
      id: "scroll-stability-note",
      title: "Scroll Stability Note",
      content: [
        "- [ ] Task 1",
        "- [ ] Task 2",
        "",
        ...Array.from({ length: 20 }, (_, i) => `Bottom paragraph ${i + 1}`),
      ].join("\n"),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      fileName: "scroll-stability-note.md",
      contentFormat: "markdown",
    };

    const { container } = render(
      <AppSettingsProvider>
        <>
          <div id="breadcrumb-editor-actions-main" />
          <Editor
            note={checklistNote}
            notes={[checklistNote]}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
          />
        </>
      </AppSettingsProvider>
    );

    const scrollContainer = container.querySelector(".overflow-y-auto.overflow-x-hidden") as HTMLDivElement;
    expect(scrollContainer).not.toBeNull();

    // Wait for editor instance mount and checkbox DOM rendering
    await waitFor(() => {
      expect(container.querySelector('ul[data-type="taskList"] input[type="checkbox"]')).not.toBeNull();
    });

    // Simulate viewport rect at [0..400] while scrollTop is at 180 and any offscreen cursor is far below
    Object.defineProperty(scrollContainer, "scrollTop", {
      value: 180,
      writable: true,
      configurable: true,
    });
    vi.spyOn(scrollContainer, "getBoundingClientRect").mockReturnValue({
      top: 0,
      bottom: 400,
      left: 0,
      right: 800,
      width: 800,
      height: 400,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const checkbox = container.querySelector('ul[data-type="taskList"] input[type="checkbox"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.mouseDown(checkbox);
      checkbox.checked = true;
      fireEvent.change(checkbox, { target: { checked: true } });
      await new Promise((r) => setTimeout(r, 40));
    });

    // Scroll position must remain untouched at 180
    expect(scrollContainer.scrollTop).toBe(180);

    // Click toolbar Undo button while scrolled away
    const undoButton = Array.from(container.querySelectorAll("button")).find((btn) =>
      /เลิกทำ|undo/i.test(btn.textContent || "")
    );
    expect(undoButton).toBeDefined();
    await waitFor(() => {
      expect(undoButton).not.toBeDisabled();
    });
    await act(async () => {
      fireEvent.click(undoButton!);
      await new Promise((r) => setTimeout(r, 40));
    });
    expect(scrollContainer.scrollTop).toBe(180);
    expect(checkbox.checked).toBe(false);

    // Toggle Reading Mode ON and OFF -> scroll position must not jump to bottom
    await waitFor(() => {
      const btn = Array.from(container.querySelectorAll("#breadcrumb-editor-actions-main button")).find((b) =>
        /โหมดอ่าน|reading mode/i.test(b.textContent || "")
      );
      expect(btn).toBeDefined();
    });
    const readingModeButton = Array.from(container.querySelectorAll("#breadcrumb-editor-actions-main button")).find(
      (btn) => /โหมดอ่าน|reading mode/i.test(btn.textContent || "")
    );
    expect(readingModeButton).toBeDefined();
    await act(async () => {
      fireEvent.click(readingModeButton!);
      await new Promise((r) => setTimeout(r, 80));
    });
    expect(scrollContainer.scrollTop).toBe(180);

    const editModeButton = Array.from(container.querySelectorAll("#breadcrumb-editor-actions-main button")).find(
      (btn) => /โหมดแก้ไข|edit mode/i.test(btn.textContent || "")
    );
    expect(editModeButton).toBeDefined();
    await act(async () => {
      fireEvent.click(editModeButton!);
      await new Promise((r) => setTimeout(r, 80));
    });
    expect(scrollContainer.scrollTop).toBe(180);
  });

  it("cancels pending restoreScrollPosition timers when user scrolls manually", async () => {
    const longNote: Note = {
      id: "restore-cancel-note",
      title: "Restore Cancel Note",
      content: Array.from({ length: 15 }, (_, i) => `Paragraph ${i + 1}`).join("\n\n"),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      fileName: "restore-cancel-note.md",
      contentFormat: "markdown",
    };

    setNoteScrollPosition(longNote.id, 500);

    const makeTree = (visible: boolean) => (
      <AppSettingsProvider>
        <Editor
          note={longNote}
          notes={[longNote]}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onOpenSidebar={vi.fn()}
          isVisible={visible}
        />
      </AppSettingsProvider>
    );

    const { container, rerender } = render(makeTree(false));
    const scrollContainer = container.querySelector(".overflow-y-auto.overflow-x-hidden") as HTMLDivElement;
    expect(scrollContainer).not.toBeNull();

    Object.defineProperty(scrollContainer, "scrollTop", {
      value: 0,
      writable: true,
      configurable: true,
    });

    await act(async () => {
      rerender(makeTree(true));
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(scrollContainer.scrollTop).toBe(500);

    // User manually scrolls to 120 -> pending restore timeouts (20/50/100/200/350/500ms) must cancel!
    await act(async () => {
      fireEvent.wheel(scrollContainer);
      scrollContainer.scrollTop = 120;
      await new Promise((r) => setTimeout(r, 260));
    });
    expect(scrollContainer.scrollTop).toBe(120);
  });
});
