import React, { useState } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { GlobalTextContextMenu } from "./GlobalTextContextMenu";
import {
  TEXT_CONTEXT_MENU_PASTE_IMAGE_EVENT,
  attachTextContextMenuToIframe,
  computeClampedMenuPosition,
  resolveTextContextMenuTarget,
  type TextContextPasteImageEventDetail,
} from "@/lib/textContextMenuUtils";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const clipboardMocks = vi.hoisted(() => ({
  copyToClipboard: vi.fn(async (_text: string) => true),
  readTextFromClipboard: vi.fn(async () => "pasted text"),
  readImageFromClipboard: vi.fn(async () => null as { dataUrl: string; fileName?: string; mimeType?: string } | null),
}));

vi.mock("@/lib/clipboardUtils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/clipboardUtils")>();
  return {
    ...actual,
    copyToClipboard: clipboardMocks.copyToClipboard,
    readTextFromClipboard: clipboardMocks.readTextFromClipboard,
    readImageFromClipboard: clipboardMocks.readImageFromClipboard,
  };
});

function ControlledTextFields() {
  const [inputVal, setInputVal] = useState("hello world");
  const [textareaVal, setTextareaVal] = useState("line one\nline two");
  const [blurred, setBlurred] = useState(false);

  return (
    <div>
      <GlobalTextContextMenu />
      <input
        aria-label="main-input"
        type="text"
        value={inputVal}
        onChange={(e) => setInputVal(e.target.value)}
      />
      <textarea
        aria-label="main-textarea"
        value={textareaVal}
        onChange={(e) => setTextareaVal(e.target.value)}
        onBlur={() => setBlurred(true)}
      />
      <input aria-label="readonly-input" type="text" readOnly value="https://example.com" />
      <input aria-label="password-input" type="password" defaultValue="secret-key" />
      <input aria-label="disabled-input" type="text" disabled defaultValue="disabled" />
      <input aria-label="checkbox-input" type="checkbox" />
      <div className="ProseMirror" contentEditable suppressContentEditableWarning>
        <p data-testid="prosemirror-prose">TipTap prose</p>
        <input aria-label="toggle-title-input" type="text" defaultValue="Toggle heading" />
      </div>
      <div className="cm-editor">
        <div className="cm-content" contentEditable suppressContentEditableWarning data-testid="cm-prose">
          const x = 1;
        </div>
      </div>
      <div
        data-testid="generic-editable"
        contentEditable
        suppressContentEditableWarning
      >
        Editable note
      </div>
      <div data-testid="blur-flag">{blurred ? "blurred" : "focused"}</div>
    </div>
  );
}

describe("GlobalTextContextMenu", () => {
  beforeEach(() => {
    clipboardMocks.copyToClipboard.mockReset();
    clipboardMocks.copyToClipboard.mockResolvedValue(true);
    clipboardMocks.readTextFromClipboard.mockReset();
    clipboardMocks.readTextFromClipboard.mockResolvedValue("pasted text");
    clipboardMocks.readImageFromClipboard.mockReset();
    clipboardMocks.readImageFromClipboard.mockResolvedValue(null);
    localStorage.removeItem("notes-app-settings");
    document.documentElement.lang = "en";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens on text <input> with essential actions only (no Undo, Redo, or Delete) and supports Copy, Cut, Paste, and Select All", async () => {
    render(<ControlledTextFields />);
    const input = screen.getByLabelText("main-input") as HTMLInputElement;

    // 1. Copy selected range & verify Undo/Redo/Delete are omitted
    input.focus();
    input.setSelectionRange(0, 5);
    fireEvent.contextMenu(input, { clientX: 120, clientY: 80 });

    const menu = screen.getByRole("menu");
    expect(menu).toBeInTheDocument();
    expect(menu.className).toContain("z-[60]");
    expect(screen.queryByRole("menuitem", { name: /Undo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Redo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Delete/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitem", { name: /Copy/i }));
    await waitFor(() => {
      expect(clipboardMocks.copyToClipboard).toHaveBeenCalledWith("hello");
    });
    expect(input.value).toBe("hello world");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    // 2. Cut selected range
    input.setSelectionRange(0, 6);
    fireEvent.contextMenu(input, { clientX: 120, clientY: 80 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Cut/i }));
    await waitFor(() => {
      expect(clipboardMocks.copyToClipboard).toHaveBeenCalledWith("hello ");
      expect(input.value).toBe("world");
    });

    // 3. Paste multiline text into single-line <input> strips line breaks cleanly
    clipboardMocks.readTextFromClipboard.mockResolvedValueOnce("Luno\nNote\r\n");
    input.setSelectionRange(5, 5);
    fireEvent.contextMenu(input, { clientX: 120, clientY: 80 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Paste/i }));
    await waitFor(() => {
      expect(input.value).toBe("worldLunoNote");
    });

    // 4. Select All
    fireEvent.contextMenu(input, { clientX: 120, clientY: 80 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Select All/i }));
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("worldLunoNote".length);
  });

  it("preserves newlines on <textarea> paste and does not blur inline editors on menu interaction", async () => {
    render(<ControlledTextFields />);
    const textarea = screen.getByLabelText("main-textarea") as HTMLTextAreaElement;

    textarea.focus();
    textarea.setSelectionRange(0, 8);
    fireEvent.contextMenu(textarea, { clientX: 100, clientY: 100 });

    const pasteItem = screen.getByRole("menuitem", { name: /Paste/i });
    const mouseDownEvent = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    pasteItem.dispatchEvent(mouseDownEvent);
    expect(mouseDownEvent.defaultPrevented).toBe(true);
    expect(screen.getByTestId("blur-flag").textContent).toBe("focused");

    clipboardMocks.readTextFromClipboard.mockResolvedValueOnce("first\nsecond");
    fireEvent.click(pasteItem);
    await waitFor(() => {
      expect(textarea.value).toBe("first\nsecond\nline two");
    });
  });

  it("supports Fix Language and Translate Selection when text is selected", () => {
    const translatorSpy = vi.fn();
    window.addEventListener("app:toggle-translator", translatorSpy);

    try {
      render(<ControlledTextFields />);
      const input = screen.getByLabelText("main-input") as HTMLInputElement;
      fireEvent.change(input, { target: { value: "l;ylfu" } });
      input.focus();
      input.setSelectionRange(0, 6);

      fireEvent.contextMenu(input, { clientX: 90, clientY: 90 });
      fireEvent.click(screen.getByRole("menuitem", { name: /Translate Selection/i }));
      expect(translatorSpy).toHaveBeenCalledTimes(1);
      expect((translatorSpy.mock.calls[0][0] as CustomEvent).detail).toMatchObject({
        initialText: "l;ylfu",
        forceOpen: true,
      });

      fireEvent.contextMenu(input, { clientX: 90, clientY: 90 });
      fireEvent.click(screen.getByRole("menuitem", { name: /Fix language/i }));
      expect(input.value).toBe("สวัสดี");
      expect(input.selectionStart).toBe(0);
      expect(input.selectionEnd).toBe("สวัสดี".length);
    } finally {
      window.removeEventListener("app:toggle-translator", translatorSpy);
    }
  });

  it("protects password fields (disables Cut/Copy, hides Translate/Fix Language, allows Paste)", async () => {
    render(<ControlledTextFields />);
    const passwordInput = screen.getByLabelText("password-input") as HTMLInputElement;
    passwordInput.focus();
    passwordInput.setSelectionRange(0, 6);

    fireEvent.contextMenu(passwordInput, { clientX: 100, clientY: 100 });

    expect(screen.getByRole("menuitem", { name: /Cut/i })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: /Copy/i })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: /Paste/i })).not.toBeDisabled();
    expect(screen.queryByRole("menuitem", { name: /Translate Selection/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Fix language/i })).not.toBeInTheDocument();
  });

  it("shows compact Copy/Select All menu on readOnly inputs without editing actions", async () => {
    render(<ControlledTextFields />);
    const readOnlyInput = screen.getByLabelText("readonly-input") as HTMLInputElement;
    readOnlyInput.focus();
    readOnlyInput.setSelectionRange(0, 19);

    fireEvent.contextMenu(readOnlyInput, { clientX: 100, clientY: 100 });

    expect(screen.getByRole("menuitem", { name: /Copy/i })).not.toBeDisabled();
    expect(screen.getByRole("menuitem", { name: /Select All/i })).not.toBeDisabled();
    expect(screen.queryByRole("menuitem", { name: /Cut/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Paste/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Undo/i })).not.toBeInTheDocument();
  });

  it("handles nested <input> inside .ProseMirror while deferring .ProseMirror prose and .cm-editor", () => {
    const outerContextMenuSpy = vi.fn();
    render(
      <div onContextMenu={outerContextMenuSpy}>
        <ControlledTextFields />
      </div>,
    );

    // 1. ProseMirror prose defers to Editor's own ContextMenu
    const prose = screen.getByTestId("prosemirror-prose");
    fireEvent.contextMenu(prose);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(outerContextMenuSpy).toHaveBeenCalledTimes(1);

    // 2. CodeMirror content defers to HtmlCodeEditor's own ContextMenu
    const cmProse = screen.getByTestId("cm-prose");
    fireEvent.contextMenu(cmProse);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(outerContextMenuSpy).toHaveBeenCalledTimes(2);

    // 3. Nested Toggle title <input> inside .ProseMirror IS handled & stops bubbling
    const toggleInput = screen.getByLabelText("toggle-title-input");
    fireEvent.contextMenu(toggleInput, { clientX: 60, clientY: 60 });
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(outerContextMenuSpy).toHaveBeenCalledTimes(2);

    // 4. Disabled and non-text inputs do not open the menu
    fireEvent.contextMenu(screen.getByLabelText("disabled-input"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    fireEvent.contextMenu(screen.getByLabelText("checkbox-input"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("works inside a Radix Dialog without dismissing the dialog on click or Escape", async () => {
    function DialogHarness() {
      const [open, setOpen] = useState(true);
      const [val, setVal] = useState("abc");
      return (
        <>
          <GlobalTextContextMenu />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent aria-describedby={undefined}>
              <DialogTitle>Rename</DialogTitle>
              <input
                aria-label="dialog-input"
                value={val}
                onChange={(e) => setVal(e.target.value)}
              />
            </DialogContent>
          </Dialog>
        </>
      );
    }

    render(<DialogHarness />);
    const dialogInput = screen.getByLabelText("dialog-input") as HTMLInputElement;
    dialogInput.focus();
    dialogInput.setSelectionRange(0, 3);

    // Right-click inside Dialog -> Escape closes ONLY context menu, Dialog stays open
    fireEvent.contextMenu(dialogInput, { clientX: 150, clientY: 150 });
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByLabelText("dialog-input")).toBeInTheDocument();

    // Right-click again -> click Paste -> updates input and keeps Dialog open
    clipboardMocks.readTextFromClipboard.mockResolvedValueOnce("renamed-file");
    fireEvent.contextMenu(dialogInput, { clientX: 150, clientY: 150 });
    const pasteItem = screen.getByRole("menuitem", { name: /Paste/i });
    fireEvent.pointerDown(pasteItem);
    fireEvent.click(pasteItem);

    await waitFor(() => {
      expect(dialogInput.value).toBe("renamed-file");
    });
    expect(screen.getByLabelText("dialog-input")).toBeInTheDocument();
  });

  it("supports keyboard navigation (ArrowDown + Enter) and Thai localization", async () => {
    localStorage.setItem("notes-app-settings", JSON.stringify({ language: "th" }));
    document.documentElement.lang = "th";
    render(<ControlledTextFields />);
    const input = screen.getByLabelText("main-input") as HTMLInputElement;
    input.focus();
    input.setSelectionRange(0, 0);

    fireEvent.contextMenu(input, { clientX: 100, clientY: 100 });
    expect(screen.getByRole("menu", { name: "เมนูจัดการข้อความ" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /วาง/ })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /เลือกทั้งหมด/ })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /เลิกทำ/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /ทำซ้ำ/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /^ลบ/ })).not.toBeInTheDocument();

    // Navigate to first enabled item (Paste, since Cut & Copy are disabled with empty selection) and trigger with Enter
    clipboardMocks.readTextFromClipboard.mockResolvedValueOnce("Hi ");
    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "Enter" });
    await waitFor(() => {
      expect(input.value).toBe("Hi hello world");
    });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("supports generic contentEditable elements and same-origin iframe bridging", () => {
    render(<ControlledTextFields />);

    // Generic contentEditable resolves cleanly
    const editable = screen.getByTestId("generic-editable");
    expect(resolveTextContextMenuTarget(editable)?.kind).toBe("contenteditable");
    fireEvent.contextMenu(editable, { clientX: 80, clientY: 80 });
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });

    // Same-origin iframe bridge translates coordinates and opens host menu
    const iframe = document.createElement("iframe");
    document.body.appendChild(iframe);
    const iframeDoc = iframe.contentDocument!;
    const iframeInput = iframeDoc.createElement("input");
    iframeInput.type = "text";
    iframeInput.value = "pdf search";
    iframeDoc.body.appendChild(iframeInput);

    vi.spyOn(iframe, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 50,
      right: 500,
      bottom: 450,
      width: 400,
      height: 400,
      x: 100,
      y: 50,
      toJSON: () => ({}),
    });

    const detach = attachTextContextMenuToIframe(iframe);
    const ctxEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 40,
      clientY: 30,
    });
    act(() => {
      iframeInput.dispatchEvent(ctxEvent);
    });
    expect(ctxEvent.defaultPrevented).toBe(true);

    const menu = screen.getByRole("menu");
    expect(menu).toBeInTheDocument();

    detach();
    document.body.removeChild(iframe);
  });

  it("clamps menu position inside viewport boundaries", () => {
    expect(computeClampedMenuPosition(1200, 680, 220, 260, 1280, 720)).toEqual({
      left: 980,
      top: 420,
    });
    expect(computeClampedMenuPosition(2, 2, 220, 260, 1280, 720)).toEqual({
      left: 8,
      top: 8,
    });
  });

  it("dispatches paste-image event on opt-in textarea when clicking Paste with an image in clipboard", async () => {
    const sampleDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    clipboardMocks.readTextFromClipboard.mockResolvedValueOnce("");
    clipboardMocks.readImageFromClipboard.mockResolvedValueOnce({
      dataUrl: sampleDataUrl,
      fileName: "clip-shot.png",
      mimeType: "image/png",
    });

    const received: TextContextPasteImageEventDetail[] = [];

    function ImagePasteTextareaHarness() {
      const [val, setVal] = useState("");
      return (
        <div>
          <GlobalTextContextMenu />
          <textarea
            aria-label="ai-paste-textarea"
            data-luno-accept-image-paste="true"
            value={val}
            onChange={(e) => setVal(e.target.value)}
          />
        </div>
      );
    }

    render(<ImagePasteTextareaHarness />);
    const textarea = screen.getByLabelText("ai-paste-textarea") as HTMLTextAreaElement;
    const onPasteImg = (event: Event) => {
      event.preventDefault();
      received.push((event as CustomEvent<TextContextPasteImageEventDetail>).detail);
    };
    textarea.addEventListener(TEXT_CONTEXT_MENU_PASTE_IMAGE_EVENT, onPasteImg);

    try {
      textarea.focus();
      fireEvent.contextMenu(textarea, { clientX: 80, clientY: 80 });
      fireEvent.click(screen.getByRole("menuitem", { name: /Paste/i }));

      await waitFor(() => {
        expect(received).toHaveLength(1);
      });
      expect(received[0]).toMatchObject({
        dataUrl: sampleDataUrl,
        fileName: "clip-shot.png",
        mimeType: "image/png",
      });
      expect(textarea.value).toBe("");
    } finally {
      textarea.removeEventListener(TEXT_CONTEXT_MENU_PASTE_IMAGE_EVENT, onPasteImg);
    }
  });
});
