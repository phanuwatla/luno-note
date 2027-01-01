import {
  copyToClipboard,
  isStandaloneLocalImagePath,
  readImageFromClipboard,
  readTextFromClipboard,
  type ClipboardImagePayload,
} from "@/lib/clipboardUtils";
import { applyKeyboardSwitchAfterFix } from "@/lib/fixLanguageSystem";
import { swapKeyboardLayout } from "@/lib/thaiKeyboardMapper";

export const TEXT_CONTEXT_MENU_IFRAME_OPEN_EVENT = "luno:open-text-context-menu";
export const TEXT_CONTEXT_MENU_DISMISS_EVENT = "luno:dismiss-text-context-menu";
export const TEXT_CONTEXT_MENU_PASTE_IMAGE_EVENT = "luno:text-context-paste-image";

export type TextContextPasteImageEventDetail = ClipboardImagePayload;

export interface IframeTextContextMenuEventDetail {
  target: EventTarget | null;
  clientX: number;
  clientY: number;
}

export type RealmWindow = Window & typeof globalThis;

export type TextContextTargetKind = "input" | "textarea" | "contenteditable";

export interface TextContextTarget {
  kind: TextContextTargetKind;
  element: HTMLInputElement | HTMLTextAreaElement | HTMLElement;
  doc: Document;
  win: RealmWindow;
  readOnly: boolean;
  isPassword: boolean;
  supportsSelectionRange: boolean;
  insideTranslator: boolean;
}

export interface TextContextSnapshot extends TextContextTarget {
  selectedText: string;
  hasSelection: boolean;
  hasValue: boolean;
  selectionStart: number | null;
  selectionEnd: number | null;
  savedRange: Range | null;
}

const TEXT_INPUT_TYPES = new Set([
  "",
  "text",
  "search",
  "url",
  "email",
  "tel",
  "password",
  "number",
]);

const NON_SELECTABLE_RANGE_INPUT_TYPES = new Set(["email", "number"]);

const CONTENT_EDITABLE_SELECTOR =
  '[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]';

function getElementFromEventTarget(rawTarget: EventTarget | null): HTMLElement | null {
  if (!rawTarget || typeof rawTarget !== "object") return null;
  const maybeNode = rawTarget as Node;
  if (maybeNode.nodeType === 1) {
    return rawTarget as HTMLElement;
  }
  if (maybeNode.nodeType === 3) {
    return maybeNode.parentElement;
  }
  return null;
}

function isElementContentEditable(el: HTMLElement | null): boolean {
  if (!el) return false;
  const attr = el.getAttribute("contenteditable");
  if (attr === "false") return false;
  if (attr === "true" || attr === "" || attr === "plaintext-only") return true;
  return Boolean(el.isContentEditable);
}

function resolveContentEditableHost(startEl: HTMLElement): HTMLElement | null {
  let candidate: HTMLElement | null = isElementContentEditable(startEl)
    ? startEl
    : (startEl.closest(CONTENT_EDITABLE_SELECTOR) as HTMLElement | null);

  if (!candidate) return null;

  // Respect explicit contenteditable="false" islands inside an editable container
  let cursor: HTMLElement | null = startEl;
  while (cursor && cursor !== candidate) {
    if (cursor.getAttribute("contenteditable") === "false") {
      return null;
    }
    cursor = cursor.parentElement;
  }

  // Walk up to the outermost contiguous contentEditable host
  while (candidate.parentElement && isElementContentEditable(candidate.parentElement)) {
    candidate = candidate.parentElement;
  }

  return candidate;
}

/**
 * Resolves whether a right-click event target is an editable/selectable text box
 * eligible for the universal Luno Note text context menu.
 *
 * - Always supports `<input>` (text-like types) and `<textarea>`, including nested
 *   inputs inside editors or canvas cards (such as Toggle titles and Canvas cards).
 * - Defers `.ProseMirror` (TipTap) and `.cm-editor` (CodeMirror) to their own
 *   dedicated context menus.
 */
export function resolveTextContextMenuTarget(rawTarget: EventTarget | null): TextContextTarget | null {
  const el = getElementFromEventTarget(rawTarget);
  if (!el) return null;

  if (el.closest('[data-luno-text-context-menu="off"]')) {
    return null;
  }

  const doc = el.ownerDocument || document;
  const win = (doc.defaultView || window) as RealmWindow;
  const insideTranslator = Boolean(el.closest('[data-translator-input-wrap="true"]'));

  const textarea = (el.tagName === "TEXTAREA" ? el : el.closest("textarea")) as HTMLTextAreaElement | null;
  if (textarea) {
    if (textarea.disabled) return null;
    return {
      kind: "textarea",
      element: textarea,
      doc,
      win,
      readOnly: Boolean(textarea.readOnly),
      isPassword: false,
      supportsSelectionRange: true,
      insideTranslator,
    };
  }

  const input = (el.tagName === "INPUT" ? el : el.closest("input")) as HTMLInputElement | null;
  if (input) {
    if (input.disabled) return null;
    const rawAttrType = (input.getAttribute("type") || "").trim().toLowerCase();
    const resolvedType = (input.type || rawAttrType || "text").toLowerCase();
    if (!TEXT_INPUT_TYPES.has(resolvedType)) {
      return null;
    }
    return {
      kind: "input",
      element: input,
      doc,
      win,
      readOnly: Boolean(input.readOnly),
      isPassword: resolvedType === "password",
      supportsSelectionRange: !NON_SELECTABLE_RANGE_INPUT_TYPES.has(resolvedType),
      insideTranslator,
    };
  }

  // Dedicated rich/code editors manage their own specialized context menus
  if (el.closest(".ProseMirror") || el.closest(".cm-editor")) {
    return null;
  }

  const editableHost = resolveContentEditableHost(el);
  if (editableHost) {
    if (editableHost.closest(".ProseMirror") || editableHost.closest(".cm-editor")) {
      return null;
    }
    return {
      kind: "contenteditable",
      element: editableHost,
      doc,
      win,
      readOnly: editableHost.getAttribute("aria-readonly") === "true",
      isPassword: false,
      supportsSelectionRange: false,
      insideTranslator,
    };
  }

  return null;
}

/**
 * Captures the target's live value, selection bounds, and Range at contextmenu time
 * so asynchronous clipboard operations act on the exact selection.
 */
export function captureTextContextSnapshot(target: TextContextTarget): TextContextSnapshot {
  if (target.kind === "input" || target.kind === "textarea") {
    const field = target.element as HTMLInputElement | HTMLTextAreaElement;
    const value = field.value ?? "";
    const hasValue = value.length > 0;

    let selectionStart: number | null = null;
    let selectionEnd: number | null = null;
    let selectedText = "";

    if (target.supportsSelectionRange) {
      try {
        const start = field.selectionStart;
        const end = field.selectionEnd;
        if (typeof start === "number" && typeof end === "number") {
          selectionStart = start;
          selectionEnd = end;
          if (end > start) {
            selectedText = value.slice(start, end);
          }
        }
      } catch {
        selectionStart = null;
        selectionEnd = null;
      }
    }

    if (!selectedText && selectionStart === null) {
      try {
        const winSel = target.win.getSelection?.();
        const selStr = winSel ? winSel.toString() : "";
        if (selStr && value.includes(selStr)) {
          selectedText = selStr;
        }
      } catch {
        // ignore selection inspection failures
      }
    }

    return {
      ...target,
      selectedText,
      hasSelection: selectedText.length > 0,
      hasValue,
      selectionStart,
      selectionEnd,
      savedRange: null,
    };
  }

  const host = target.element;
  const hasValue = (host.textContent || "").length > 0;
  let selectedText = "";
  let savedRange: Range | null = null;

  try {
    const sel = target.win.getSelection?.();
    if (
      sel &&
      sel.rangeCount > 0 &&
      sel.anchorNode &&
      sel.focusNode &&
      host.contains(sel.anchorNode) &&
      host.contains(sel.focusNode)
    ) {
      savedRange = sel.getRangeAt(0).cloneRange();
      selectedText = sel.isCollapsed ? "" : sel.toString();
    }
  } catch {
    savedRange = null;
    selectedText = "";
  }

  return {
    ...target,
    selectedText,
    hasSelection: selectedText.length > 0,
    hasValue,
    selectionStart: null,
    selectionEnd: null,
    savedRange,
  };
}

/**
 * Replaces a range inside an `<input>` or `<textarea>`, preferring `execCommand`
 * to keep native undo/redo history intact and falling back to the cross-realm
 * native value setter + `input` event so React controlled inputs always update.
 */
export function replaceInputOrTextareaRange(
  field: HTMLInputElement | HTMLTextAreaElement,
  start: number | null,
  end: number | null,
  replacementText: string,
  doc: Document,
  win: RealmWindow,
  options?: { selectInserted?: boolean },
): boolean {
  if (!field.isConnected || field.disabled || field.readOnly) {
    return false;
  }

  const isSingleLineInput = field.tagName === "INPUT";
  const sanitized = isSingleLineInput
    ? replacementText.replace(/[\r\n]+/g, "")
    : replacementText;

  let resolvedStart = start;
  let resolvedEnd = end;
  if (resolvedStart === null || resolvedEnd === null) {
    try {
      if (typeof field.selectionStart === "number" && typeof field.selectionEnd === "number") {
        resolvedStart = field.selectionStart;
        resolvedEnd = field.selectionEnd;
      }
    } catch {
      // Non-selectable input type (e.g., number/email)
    }
  }

  let textToInsert = sanitized;
  let expectedValue: string | null = null;

  if (resolvedStart !== null && resolvedEnd !== null) {
    const clampedStart = Math.max(0, Math.min(resolvedStart, field.value.length));
    const clampedEnd = Math.max(clampedStart, Math.min(resolvedEnd, field.value.length));
    resolvedStart = clampedStart;
    resolvedEnd = clampedEnd;

    const before = field.value.slice(0, clampedStart);
    const after = field.value.slice(clampedEnd);
    if (field.hasAttribute("maxlength") && typeof field.maxLength === "number" && field.maxLength >= 0) {
      const remaining = Math.max(0, field.maxLength - (before.length + after.length));
      textToInsert = textToInsert.slice(0, remaining);
    }
    expectedValue = before + textToInsert + after;
  }

  let replacedViaExecCommand = false;

  try {
    field.focus({ preventScroll: true });
    if (resolvedStart !== null && resolvedEnd !== null) {
      try {
        field.setSelectionRange(resolvedStart, resolvedEnd);
      } catch {
        // Ignore on input types without selection range support
      }
    }

    if (typeof doc.execCommand === "function") {
      if (textToInsert.length === 0) {
        const deleted = Boolean(doc.execCommand("delete"));
        if (expectedValue !== null) {
          replacedViaExecCommand = field.value === expectedValue;
        } else {
          replacedViaExecCommand = deleted;
        }
      } else {
        const inserted = Boolean(doc.execCommand("insertText", false, textToInsert));
        if (expectedValue !== null) {
          replacedViaExecCommand = field.value === expectedValue;
        } else {
          replacedViaExecCommand = inserted;
        }
      }
    }
  } catch {
    replacedViaExecCommand = false;
  }

  if (!replacedViaExecCommand) {
    const nextValue = expectedValue !== null ? expectedValue : textToInsert;
    const proto =
      field.tagName === "TEXTAREA"
        ? win.HTMLTextAreaElement.prototype
        : win.HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (nativeSetter) {
      nativeSetter.call(field, nextValue);
    } else {
      field.value = nextValue;
    }
    field.dispatchEvent(new win.Event("input", { bubbles: true }));
  }

  if (resolvedStart !== null) {
    try {
      if (options?.selectInserted) {
        field.setSelectionRange(resolvedStart, resolvedStart + textToInsert.length);
      } else {
        const caret = resolvedStart + textToInsert.length;
        field.setSelectionRange(caret, caret);
      }
    } catch {
      // Ignore selection range errors on unsupported input types
    }
  }

  return true;
}

/**
 * Replaces the active/saved selection inside a generic `contentEditable` element.
 */
export function replaceContentEditableRange(
  host: HTMLElement,
  savedRange: Range | null,
  replacementText: string,
  doc: Document,
  win: RealmWindow,
  options?: { selectInserted?: boolean },
): boolean {
  if (!host.isConnected) return false;

  try {
    host.focus({ preventScroll: true });
  } catch {
    // ignore focus failures
  }

  const sel = win.getSelection?.();
  if (sel && savedRange) {
    try {
      sel.removeAllRanges();
      sel.addRange(savedRange.cloneRange());
    } catch {
      // ignore stale range restoration errors
    }
  }

  let replacedViaExecCommand = false;
  try {
    if (typeof doc.execCommand === "function") {
      if (replacementText.length === 0) {
        replacedViaExecCommand = Boolean(doc.execCommand("delete"));
      } else {
        replacedViaExecCommand = Boolean(doc.execCommand("insertText", false, replacementText));
      }
    }
  } catch {
    replacedViaExecCommand = false;
  }

  if (replacedViaExecCommand) {
    if (options?.selectInserted && sel && replacementText.length > 0) {
      try {
        if (
          sel.anchorNode &&
          sel.anchorNode.nodeType === 3 &&
          sel.anchorOffset >= replacementText.length
        ) {
          const range = doc.createRange();
          range.setStart(sel.anchorNode, sel.anchorOffset - replacementText.length);
          range.setEnd(sel.anchorNode, sel.anchorOffset);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch {
        // ignore selection restoration errors
      }
    }
    return true;
  }

  if (!sel) return false;

  try {
    let range: Range;
    if (sel.rangeCount > 0) {
      range = sel.getRangeAt(0);
    } else {
      range = doc.createRange();
      range.selectNodeContents(host);
      range.collapse(false);
    }

    range.deleteContents();
    if (replacementText.length > 0) {
      const textNode = doc.createTextNode(replacementText);
      range.insertNode(textNode);
      const nextRange = doc.createRange();
      if (options?.selectInserted) {
        nextRange.selectNodeContents(textNode);
      } else {
        nextRange.setStartAfter(textNode);
        nextRange.collapse(true);
      }
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
    host.dispatchEvent(new win.Event("input", { bubbles: true }));
    return true;
  } catch {
    return false;
  }
}

export async function executeTextCopy(snapshot: TextContextSnapshot): Promise<boolean> {
  if (snapshot.isPassword || !snapshot.hasSelection) return false;
  return await copyToClipboard(snapshot.selectedText);
}

export async function executeTextCut(snapshot: TextContextSnapshot): Promise<boolean> {
  if (snapshot.readOnly || snapshot.isPassword || !snapshot.hasSelection) return false;
  await copyToClipboard(snapshot.selectedText);
  if (!snapshot.element.isConnected) return false;

  if (snapshot.kind === "input" || snapshot.kind === "textarea") {
    return replaceInputOrTextareaRange(
      snapshot.element as HTMLInputElement | HTMLTextAreaElement,
      snapshot.selectionStart,
      snapshot.selectionEnd,
      "",
      snapshot.doc,
      snapshot.win,
    );
  }

  return replaceContentEditableRange(
    snapshot.element,
    snapshot.savedRange,
    "",
    snapshot.doc,
    snapshot.win,
  );
}

export async function executeTextPaste(snapshot: TextContextSnapshot): Promise<boolean> {
  if (snapshot.readOnly || !snapshot.element.isConnected) return false;
  const acceptsImagePaste = snapshot.element.getAttribute("data-luno-accept-image-paste") === "true";
  const text = await readTextFromClipboard();

  if (acceptsImagePaste && (!text.trim() || isStandaloneLocalImagePath(text))) {
    const clipImage = await readImageFromClipboard();
    if (clipImage?.dataUrl && snapshot.element.isConnected) {
      const pasteImgEvent = new snapshot.win.CustomEvent<TextContextPasteImageEventDetail>(
        TEXT_CONTEXT_MENU_PASTE_IMAGE_EVENT,
        {
          bubbles: true,
          cancelable: true,
          detail: clipImage,
        },
      );
      snapshot.element.dispatchEvent(pasteImgEvent);
      if (pasteImgEvent.defaultPrevented) {
        return true;
      }
    }
  }

  if (!text || !snapshot.element.isConnected) return false;

  if (snapshot.kind === "input" || snapshot.kind === "textarea") {
    return replaceInputOrTextareaRange(
      snapshot.element as HTMLInputElement | HTMLTextAreaElement,
      snapshot.selectionStart,
      snapshot.selectionEnd,
      text,
      snapshot.doc,
      snapshot.win,
    );
  }

  return replaceContentEditableRange(
    snapshot.element,
    snapshot.savedRange,
    text,
    snapshot.doc,
    snapshot.win,
  );
}

export function executeTextSelectAll(snapshot: TextContextSnapshot): boolean {
  if (!snapshot.element.isConnected) return false;

  if (snapshot.kind === "input" || snapshot.kind === "textarea") {
    const field = snapshot.element as HTMLInputElement | HTMLTextAreaElement;
    try {
      field.focus({ preventScroll: true });
      field.select();
      return true;
    } catch {
      return false;
    }
  }

  try {
    snapshot.element.focus({ preventScroll: true });
    const sel = snapshot.win.getSelection?.();
    if (!sel) return false;
    const range = snapshot.doc.createRange();
    range.selectNodeContents(snapshot.element);
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  } catch {
    return false;
  }
}

export function executeTextFixLanguage(snapshot: TextContextSnapshot): boolean {
  if (snapshot.readOnly || snapshot.isPassword || !snapshot.selectedText.trim()) {
    return false;
  }
  if (!snapshot.element.isConnected) return false;

  const convertedText = swapKeyboardLayout(snapshot.selectedText);
  if (convertedText === snapshot.selectedText) {
    return false;
  }

  const applied =
    snapshot.kind === "input" || snapshot.kind === "textarea"
      ? replaceInputOrTextareaRange(
          snapshot.element as HTMLInputElement | HTMLTextAreaElement,
          snapshot.selectionStart,
          snapshot.selectionEnd,
          convertedText,
          snapshot.doc,
          snapshot.win,
          { selectInserted: true },
        )
      : replaceContentEditableRange(
          snapshot.element,
          snapshot.savedRange,
          convertedText,
          snapshot.doc,
          snapshot.win,
          { selectInserted: true },
        );

  if (applied) {
    void applyKeyboardSwitchAfterFix(snapshot.selectedText, convertedText);
  }
  return applied;
}

export function executeTextTranslateSelection(snapshot: TextContextSnapshot): boolean {
  if (snapshot.isPassword || !snapshot.selectedText.trim()) return false;
  window.dispatchEvent(
    new CustomEvent("app:toggle-translator", {
      detail: { initialText: snapshot.selectedText.trim(), forceOpen: true },
    }),
  );
  return true;
}

/**
 * Clamps context menu coordinates inside the viewport with flip-before-clamp behavior.
 */
export function computeClampedMenuPosition(
  anchorX: number,
  anchorY: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  padding = 8,
): { left: number; top: number } {
  let left = anchorX;
  let top = anchorY;

  if (left + menuWidth > viewportWidth - padding) {
    const flippedLeft = anchorX - menuWidth;
    left = flippedLeft >= padding ? flippedLeft : viewportWidth - menuWidth - padding;
  }

  if (top + menuHeight > viewportHeight - padding) {
    const flippedTop = anchorY - menuHeight;
    top = flippedTop >= padding ? flippedTop : viewportHeight - menuHeight - padding;
  }

  return {
    left: Math.max(padding, Math.round(left)),
    top: Math.max(padding, Math.round(top)),
  };
}

/**
 * Attaches capture-phase listeners to a same-origin iframe's document so right-clicking
 * any text box inside the iframe opens the host's `GlobalTextContextMenu` cleanly.
 */
export function attachTextContextMenuToIframe(iframe: HTMLIFrameElement): () => void {
  let iframeDoc: Document | null = null;
  try {
    iframeDoc = iframe.contentDocument;
  } catch {
    return () => {};
  }

  if (!iframeDoc) {
    return () => {};
  }

  const handleContextMenu = (event: MouseEvent) => {
    const target = resolveTextContextMenuTarget(event.target);
    if (!target) {
      window.dispatchEvent(new CustomEvent(TEXT_CONTEXT_MENU_DISMISS_EVENT));
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const rect = iframe.getBoundingClientRect();
    let hostX = rect.left + event.clientX;
    let hostY = rect.top + event.clientY;
    if (event.clientX === 0 && event.clientY === 0) {
      const targetRect = target.element.getBoundingClientRect();
      hostX = rect.left + targetRect.left + Math.min(24, targetRect.width / 2);
      hostY = rect.top + targetRect.bottom + 4;
    }

    window.dispatchEvent(
      new CustomEvent<IframeTextContextMenuEventDetail>(TEXT_CONTEXT_MENU_IFRAME_OPEN_EVENT, {
        detail: {
          target: event.target,
          clientX: hostX,
          clientY: hostY,
        },
      }),
    );
  };

  const handlePointerDown = () => {
    window.dispatchEvent(new CustomEvent(TEXT_CONTEXT_MENU_DISMISS_EVENT));
  };

  iframeDoc.addEventListener("contextmenu", handleContextMenu, true);
  iframeDoc.addEventListener("pointerdown", handlePointerDown, true);

  return () => {
    try {
      iframeDoc?.removeEventListener("contextmenu", handleContextMenu, true);
      iframeDoc?.removeEventListener("pointerdown", handlePointerDown, true);
    } catch {
      // ignore detached iframe cleanup errors
    }
  };
}
