import { Extension, Mark, mergeAttributes, markInputRule, markPasteRule, type Editor } from "@tiptap/core";
import type { Mark as PMMark } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { ANNOTATION_TOOL_DEFAULTS } from "@/lib/annotationPresets";
import { hexToRgb, parseColorToHex } from "@/lib/colorUtils";

export const DEFAULT_HIGHLIGHT_COLOR = ANNOTATION_TOOL_DEFAULTS.highlightColor.toLowerCase();
export const HIGHLIGHT_BG_ALPHA = ANNOTATION_TOOL_DEFAULTS.highlightOpacity;

const TRANSPARENT_BG_VALUES = new Set(["transparent", "inherit", "initial", "unset", "none"]);
const ZERO_ALPHA_RGBA_RE = /^rgba?\(\s*\d{1,3}\s*[, ]\s*\d{1,3}\s*[, ]\s*\d{1,3}\s*[,/]\s*0(?:\.0+)?\s*\)$/i;

/**
 * Validates and normalizes a highlight color string into lowercase `#rrggbb`.
 * Returns `null` when the color is empty, invalid, transparent, or matches the
 * canonical default yellow (`#facc15`) so default highlights keep clean `==text==` Markdown.
 */
export function normalizeHighlightColor(color: string | null | undefined): string | null {
  if (!color || typeof color !== "string") return null;
  const trimmed = color.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (TRANSPARENT_BG_VALUES.has(lower) || ZERO_ALPHA_RGBA_RE.test(lower)) return null;
  const hex = parseColorToHex(trimmed);
  if (!hex) return null;
  const normalized = hex.toLowerCase();
  if (normalized === DEFAULT_HIGHLIGHT_COLOR) return null;
  return normalized;
}

/**
 * Formats a normalized custom highlight color (`#rrggbb`) into a translucent
 * `rgba(r, g, b, alpha)` CSS background value matching PDF Editor & Canvas highlight opacity.
 */
export function formatHighlightBackgroundCss(color: string | null | undefined): string | null {
  const normalized = normalizeHighlightColor(color);
  if (!normalized) return null;
  const rgb = hexToRgb(normalized);
  if (!rgb) return null;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${HIGHLIGHT_BG_ALPHA})`;
}

export function isNonTransparentBgValue(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const lower = raw.trim().toLowerCase();
  if (!lower || TRANSPARENT_BG_VALUES.has(lower) || ZERO_ALPHA_RGBA_RE.test(lower)) {
    return false;
  }
  return true;
}

/**
 * Extracts a normalized custom highlight color from a `<mark>` or `<span>` DOM element.
 * Returns `null` for uncolored or default-yellow highlights.
 */
export function extractHighlightColorFromElement(element: HTMLElement): string | null {
  const dataColor = element.getAttribute("data-color");
  if (dataColor) {
    return normalizeHighlightColor(dataColor);
  }
  const styleBg = element.style?.backgroundColor;
  if (isNonTransparentBgValue(styleBg)) {
    return normalizeHighlightColor(styleBg);
  }
  const styleAttr = element.getAttribute("style");
  if (styleAttr) {
    const bgMatch = styleAttr.match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i);
    if (bgMatch && isNonTransparentBgValue(bgMatch[1])) {
      return normalizeHighlightColor(bgMatch[1]);
    }
  }
  return null;
}

/**
 * Extracts a normalized custom highlight color from a raw HTML attribute string
 * (e.g. `style="background-color: rgba(74, 222, 128, 0.4)"` or `data-color="#4ade80"`).
 */
export function extractHighlightColorFromAttrsString(attrsStr: string): string | null {
  if (!attrsStr) return null;
  const dataColorMatch = attrsStr.match(/data-color\s*=\s*["']([^"']+)["']/i);
  if (dataColorMatch) {
    return normalizeHighlightColor(dataColorMatch[1]);
  }
  const styleMatch = attrsStr.match(/style\s*=\s*["']([^"']+)["']/i);
  if (styleMatch) {
    const bgMatch = styleMatch[1].match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i);
    if (bgMatch && isNonTransparentBgValue(bgMatch[1])) {
      return normalizeHighlightColor(bgMatch[1]);
    }
  }
  return null;
}

function getEnclosingHighlightRange(editor: Editor): { from: number; to: number } | null {
  const { state } = editor;
  const markType = state.schema.marks.highlight;
  if (!markType || !state.selection.empty) return null;
  const { $from } = state.selection;
  const before = $from.nodeBefore;
  const after = $from.nodeAfter;
  const beforeMark = before?.isText ? markType.isInSet(before.marks) : null;
  const afterMark = after?.isText ? markType.isInSet(after.marks) : null;
  if (!beforeMark || !afterMark) return null;

  const parentStart = $from.start();
  const parent = $from.parent;
  const cursorOff = $from.parentOffset;
  const runs: Array<{ from: number; to: number; mark: PMMark }> = [];
  let offset = 0;

  for (let i = 0; i < parent.childCount; i++) {
    const child = parent.child(i);
    const childFrom = offset;
    const childTo = offset + child.nodeSize;
    const m = child.isText ? markType.isInSet(child.marks) : null;
    if (m) {
      const prev = runs[runs.length - 1];
      if (prev && prev.to === childFrom && prev.mark.eq(m)) {
        prev.to = childTo;
      } else {
        runs.push({ from: childFrom, to: childTo, mark: m });
      }
    }
    offset = childTo;
  }

  const match = runs.find((r) => cursorOff > r.from && cursorOff < r.to);
  if (!match) return null;
  return { from: parentStart + match.from, to: parentStart + match.to };
}

/**
 * Applies a highlight color to the active editor selection.
 * When the cursor is collapsed strictly inside an existing highlight mark,
 * updates that enclosing highlight span atomically while preserving the cursor position.
 */
export function applyEditorHighlightColor(editor: Editor | null | undefined, color: string): boolean {
  if (!editor || editor.isDestroyed) return false;
  const markType = editor.state.schema.marks.highlight;
  if (!markType) return false;

  const normalized = normalizeHighlightColor(color);
  const enclosing = getEnclosingHighlightRange(editor);
  if (enclosing) {
    const cursorPos = editor.state.selection.from;
    const newMark = markType.create({ color: normalized });
    const tr = editor.state.tr
      .removeMark(enclosing.from, enclosing.to, markType)
      .addMark(enclosing.from, enclosing.to, newMark);
    tr.setSelection(TextSelection.create(tr.doc, cursorPos));
    const baseStored = editor.state.storedMarks ?? editor.state.selection.$from.marks();
    tr.setStoredMarks(newMark.addToSet(baseStored));
    editor.view.dispatch(tr);
    editor.commands.focus(undefined, { scrollIntoView: false });
    return true;
  }

  return editor
    .chain()
    .focus(undefined, { scrollIntoView: false })
    .setHighlight({ color: normalized })
    .run();
}

/**
 * Removes the highlight mark from the active editor selection.
 * When the cursor is collapsed strictly inside an existing highlight mark,
 * removes that enclosing highlight span atomically while preserving the cursor position.
 */
export function removeEditorHighlight(editor: Editor | null | undefined): boolean {
  if (!editor || editor.isDestroyed) return false;
  const markType = editor.state.schema.marks.highlight;
  if (!markType) return false;

  const enclosing = getEnclosingHighlightRange(editor);
  if (enclosing) {
    const cursorPos = editor.state.selection.from;
    const tr = editor.state.tr.removeMark(enclosing.from, enclosing.to, markType);
    tr.setSelection(TextSelection.create(tr.doc, cursorPos));
    const baseStored = editor.state.storedMarks ?? editor.state.selection.$from.marks();
    tr.setStoredMarks(markType.removeFromSet(baseStored));
    editor.view.dispatch(tr);
    editor.commands.focus(undefined, { scrollIntoView: false });
    return true;
  }

  return editor.chain().focus(undefined, { scrollIntoView: false }).unsetHighlight().run();
}

/**
 * Toggles highlight on the active editor selection:
 * removes highlight when active, otherwise applies `activeColor`.
 */
export function toggleEditorHighlight(editor: Editor | null | undefined, activeColor: string): boolean {
  if (!editor || editor.isDestroyed) return false;
  if (editor.isActive("highlight")) {
    return removeEditorHighlight(editor);
  }
  return applyEditorHighlightColor(editor, activeColor);
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    underline: {
      setUnderline: () => ReturnType;
      toggleUnderline: () => ReturnType;
      unsetUnderline: () => ReturnType;
    };
    highlight: {
      setHighlight: (attributes?: { color?: string | null }) => ReturnType;
      toggleHighlight: (attributes?: { color?: string | null }) => ReturnType;
      unsetHighlight: () => ReturnType;
    };
    superscript: {
      setSuperscript: () => ReturnType;
      toggleSuperscript: () => ReturnType;
      unsetSuperscript: () => ReturnType;
    };
    subscript: {
      setSubscript: () => ReturnType;
      toggleSubscript: () => ReturnType;
      unsetSubscript: () => ReturnType;
    };
    textColor: {
      setColor: (color: string) => ReturnType;
      unsetColor: () => ReturnType;
    };
    fontFamily: {
      setFontFamily: (fontFamily: string) => ReturnType;
      unsetFontFamily: () => ReturnType;
    };
    fontSize: {
      setFontSize: (fontSize: string) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
    textAlign: {
      setTextAlign: (alignment: string) => ReturnType;
      unsetTextAlign: () => ReturnType;
    };
  }
}


export const Underline = Mark.create({
  name: "underline",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  parseHTML() {
    return [
      { tag: "u" },
      {
        style: "text-decoration",
        getAttrs: (value) => (typeof value === "string" && value.includes("underline") ? {} : false),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["u", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setUnderline: () => ({ commands }) => commands.setMark(this.name),
      toggleUnderline: () => ({ commands }) => commands.toggleMark(this.name),
      unsetUnderline: () => ({ commands }) => commands.unsetMark(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-u": () => this.editor.commands.toggleUnderline(),
      "Mod-U": () => this.editor.commands.toggleUnderline(),
    };
  },
});

export const Highlight = Mark.create({
  name: "highlight",

  addOptions() {
    return {
      HTMLAttributes: {
        class: "luno-highlight",
      },
    };
  },

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) => extractHighlightColorFromElement(element as HTMLElement),
        renderHTML: (attributes) => {
          const normalized = normalizeHighlightColor(attributes.color);
          if (!normalized) return {};
          const bgCss = formatHighlightBackgroundCss(normalized);
          if (!bgCss) return {};
          return {
            "data-color": normalized,
            style: `background-color: ${bgCss}`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      { tag: "mark" },
      {
        tag: "span",
        getAttrs: (element) => {
          const el = element as HTMLElement;
          if (el.classList?.contains("luno-highlight")) {
            return { color: extractHighlightColorFromElement(el) };
          }
          if (isNonTransparentBgValue(el.style?.backgroundColor)) {
            return { color: extractHighlightColorFromElement(el) };
          }
          return false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["mark", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setHighlight:
        (attributes?: { color?: string | null }) =>
        ({ commands }) => {
          const normalized = normalizeHighlightColor(attributes?.color);
          return commands.setMark(this.name, { color: normalized });
        },
      toggleHighlight:
        (attributes?: { color?: string | null }) =>
        ({ editor, commands }) => {
          if (attributes === undefined) {
            if (editor.isActive(this.name)) {
              return commands.unsetMark(this.name);
            }
            return commands.setMark(this.name, { color: null });
          }
          const normalized = normalizeHighlightColor(attributes.color);
          if (editor.isActive(this.name)) {
            const currentColor = normalizeHighlightColor(editor.getAttributes(this.name)?.color);
            if (currentColor === normalized) {
              return commands.unsetMark(this.name);
            }
          }
          return commands.setMark(this.name, { color: normalized });
        },
      unsetHighlight:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-h": () => this.editor.commands.toggleHighlight(),
      "Mod-Shift-H": () => this.editor.commands.toggleHighlight(),
    };
  },

  addInputRules() {
    return [
      markInputRule({
        find: /(?:^|[^=])(==(?!\s+)([^=\r\n]+)(?<!\s)==)$/,
        type: this.type,
      }),
    ];
  },

  addPasteRules() {
    return [
      markPasteRule({
        find: /(?:^|[^=])(==(?!\s+)([^=\r\n]+)(?<!\s)==)/g,
        type: this.type,
      }),
    ];
  },
});

export const Superscript = Mark.create({
  name: "superscript",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  parseHTML() {
    return [{ tag: "sup" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["sup", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setSuperscript: () => ({ commands }) => commands.setMark(this.name),
      toggleSuperscript: () => ({ commands }) => commands.toggleMark(this.name),
      unsetSuperscript: () => ({ commands }) => commands.unsetMark(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-.": () => this.editor.commands.toggleSuperscript(),
      "Mod-Shift-.": () => this.editor.commands.toggleSuperscript(),
    };
  },
});

export const Subscript = Mark.create({
  name: "subscript",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  parseHTML() {
    return [{ tag: "sub" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["sub", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setSubscript: () => ({ commands }) => commands.setMark(this.name),
      toggleSubscript: () => ({ commands }) => commands.toggleMark(this.name),
      unsetSubscript: () => ({ commands }) => commands.unsetMark(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-,": () => this.editor.commands.toggleSubscript(),
    };
  },
});

export const Kbd = Mark.create({
  name: "kbd",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  parseHTML() {
    return [{ tag: "kbd" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["kbd", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },
});

export const TextColor = Mark.create({
  name: "textColor",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) => element.style?.color || element.getAttribute("data-color") || null,
        renderHTML: (attributes) => {
          if (!attributes.color) return {};
          return {
            style: `color: ${attributes.color}`,
            "data-color": attributes.color,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        style: "color",
        getAttrs: (value) => (typeof value === "string" && value ? { color: value } : false),
      },
      {
        tag: "span[data-color]",
        getAttrs: (element) => {
          const el = element as HTMLElement;
          const color = el.getAttribute("data-color") || el.style?.color;
          return color ? { color } : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setColor:
        (color: string) =>
        ({ commands }) =>
          commands.setMark(this.name, { color }),
      unsetColor:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

const CSS_FONT_SIZE_RE = /^(\d+(?:\.\d+)?)\s*(px|pt|rem|em|%)$/i;
const INVALID_CSS_KEYWORD_RE = /^(?:inherit|initial|unset|revert|revert-layer|normal|auto)$/i;
const CSS_FUNCTION_RE = /\b(?:var|env|calc|clamp|min|max)\s*\(/i;

/**
 * Validates and normalizes an inline CSS font-family value.
 * Rejects CSS custom properties (`var(--...)`), CSS functions, and inheritance keywords
 * commonly pasted from external web pages.
 */
export function normalizeFontFamily(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.replace(/\s*!important\s*$/i, "").replace(/"/g, "'").trim();
  if (!cleaned) return null;
  if (INVALID_CSS_KEYWORD_RE.test(cleaned) || CSS_FUNCTION_RE.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Validates and normalizes an inline CSS font-size value.
 * Rejects undefined CSS variables (`var(--...)`), CSS functions (`calc(...)`, `clamp(...)`),
 * and inheritance/keyword values commonly pasted from external web pages.
 */
export function normalizeFontSize(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.replace(/\s*!important\s*$/i, "").trim();
  if (!cleaned) return null;
  const match = cleaned.match(CSS_FONT_SIZE_RE);
  if (!match) return null;
  const numeric = Number.parseFloat(match[1]);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const unit = match[2].toLowerCase();
  return `${match[1]}${unit}`;
}

/**
 * Formats a CSS font-size mark value into a compact numeric label for the toolbar trigger
 * and a canonical `Npx` string for preset matching, falling back safely to `baseSizePx`.
 */
export function formatFontSizeForDisplay(
  raw: string | null | undefined,
  baseSizePx: number
): { display: string; currentPx: string } {
  const safeBase = Number.isFinite(baseSizePx) && baseSizePx > 0 ? Math.round(baseSizePx) : 15;
  const normalized = normalizeFontSize(raw);
  if (!normalized) {
    return { display: String(safeBase), currentPx: `${safeBase}px` };
  }
  const match = normalized.match(CSS_FONT_SIZE_RE);
  if (!match) {
    return { display: String(safeBase), currentPx: `${safeBase}px` };
  }
  const value = Number.parseFloat(match[1]);
  const unit = match[2].toLowerCase();
  let pxValue: number;
  switch (unit) {
    case "px":
      pxValue = value;
      break;
    case "pt":
      pxValue = value * (4 / 3);
      break;
    case "rem":
      pxValue = value * 16;
      break;
    case "em":
      pxValue = value * safeBase;
      break;
    case "%":
      pxValue = (value / 100) * safeBase;
      break;
    default:
      pxValue = safeBase;
  }
  const rounded = Math.max(1, Math.round(pxValue));
  return { display: String(rounded), currentPx: `${rounded}px` };
}

export const FontFamily = Mark.create({
  name: "fontFamily",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  addAttributes() {
    return {
      fontFamily: {
        default: null,
        parseHTML: (element) =>
          normalizeFontFamily(element.style?.fontFamily || element.getAttribute("data-font-family")),
        renderHTML: (attributes) => {
          const cleanFont = normalizeFontFamily(attributes.fontFamily);
          if (!cleanFont) return {};
          return {
            style: `font-family: ${cleanFont}`,
            "data-font-family": cleanFont,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        style: "font-family",
        getAttrs: (value) => {
          const normalized = typeof value === "string" ? normalizeFontFamily(value) : null;
          return normalized ? { fontFamily: normalized } : false;
        },
      },
      {
        tag: "span[data-font-family]",
        getAttrs: (element) => {
          const el = element as HTMLElement;
          const normalized = normalizeFontFamily(
            el.getAttribute("data-font-family") || el.style?.fontFamily
          );
          return normalized ? { fontFamily: normalized } : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setFontFamily:
        (fontFamily: string) =>
        ({ commands }) => {
          const normalized = normalizeFontFamily(fontFamily);
          if (!normalized) return commands.unsetMark(this.name);
          return commands.setMark(this.name, { fontFamily: normalized });
        },
      unsetFontFamily:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

export const FontSize = Mark.create({
  name: "fontSize",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  addAttributes() {
    return {
      fontSize: {
        default: null,
        parseHTML: (element) =>
          normalizeFontSize(element.style?.fontSize || element.getAttribute("data-font-size")),
        renderHTML: (attributes) => {
          const normalized = normalizeFontSize(attributes.fontSize);
          if (!normalized) return {};
          return {
            style: `font-size: ${normalized}`,
            "data-font-size": normalized,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        style: "font-size",
        getAttrs: (value) => {
          const normalized = typeof value === "string" ? normalizeFontSize(value) : null;
          return normalized ? { fontSize: normalized } : false;
        },
      },
      {
        tag: "span[data-font-size]",
        getAttrs: (element) => {
          const el = element as HTMLElement;
          const normalized = normalizeFontSize(
            el.getAttribute("data-font-size") || el.style?.fontSize
          );
          return normalized ? { fontSize: normalized } : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setFontSize:
        (fontSize: string) =>
        ({ commands }) => {
          const normalized = normalizeFontSize(fontSize);
          if (!normalized) return commands.unsetMark(this.name);
          return commands.setMark(this.name, { fontSize: normalized });
        },
      unsetFontSize:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

export interface TextAlignOptions {
  types: string[];
  alignments: string[];
  defaultAlignment: string;
}

export const TextAlign = Extension.create<TextAlignOptions>({
  name: "textAlign",

  addOptions() {
    return {
      types: ["heading", "paragraph"],
      alignments: ["left", "center", "right", "justify"],
      defaultAlignment: "left",
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          textAlign: {
            default: this.options.defaultAlignment,
            parseHTML: (element) => {
              const align = (element.style?.textAlign || element.getAttribute("align") || "").toLowerCase();
              return this.options.alignments.includes(align) ? align : this.options.defaultAlignment;
            },
            renderHTML: (attributes) => {
              if (!attributes.textAlign || attributes.textAlign === this.options.defaultAlignment) {
                return {};
              }
              return {
                style: `text-align: ${attributes.textAlign}`,
              };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setTextAlign:
        (alignment: string) =>
        ({ commands }) => {
          if (!this.options.alignments.includes(alignment)) {
            return false;
          }
          return this.options.types.some((type) =>
            commands.updateAttributes(type, { textAlign: alignment })
          );
        },
      unsetTextAlign:
        () =>
        ({ commands }) => {
          return this.options.types.some((type) =>
            commands.resetAttributes(type, "textAlign")
          );
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-e": () => this.editor.commands.setTextAlign("center"),
      "Mod-Shift-E": () => this.editor.commands.setTextAlign("center"),
      "Mod-Shift-r": () => this.editor.commands.setTextAlign("right"),
      "Mod-Shift-R": () => this.editor.commands.setTextAlign("right"),
      "Mod-Shift-j": () => this.editor.commands.setTextAlign("justify"),
      "Mod-Shift-J": () => this.editor.commands.setTextAlign("justify"),
    };
  },
});


