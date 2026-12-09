import { TH_TO_EN_MAP } from "@/lib/thaiKeyboardMapper";

export type ShortcutScope =
  | "system-global"
  | "global"
  | "editor"
  | "canvas"
  | "canvas-tool"
  | "pdf-tool";

export type ShortcutActionId =
  // General & Navigation
  | "newNote"
  | "openFolder"
  | "save"
  | "closeTab"
  | "toggleSidebar"
  | "openSettings"
  | "search"
  // Formatting
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "highlight"
  | "superscript"
  | "subscript"
  | "inlineCode"
  | "insertLink"
  | "clearFormatting"
  // Lists & Blocks
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "blockquote"
  | "codeBlock"
  // Tools & Utilities
  | "fixLanguage"
  | "openAi"
  | "toggleCalculator"
  | "toggleClock"
  // Infinite Canvas & PDF Tools
  | "canvasSelect"
  | "canvasHand"
  | "canvasTextCard"
  | "canvasSticky"
  | "canvasGroup"
  | "canvasPen"
  | "canvasHighlighter"
  | "canvasEraser"
  | "pdfRectangle"
  | "pdfCircle"
  | "pdfLine"
  | "pdfArrow"
  | "canvasFitToScreen"
  | "canvasDuplicate";

export type CustomShortcutsMap = Partial<Record<ShortcutActionId, string>>;

export interface ShortcutDefinition {
  id: ShortcutActionId;
  labelKey: string;
  groupKey: string;
  defaultBinding: string;
  defaultSecondaryDisplay?: string;
  scope: ShortcutScope;
  allowSingleKey?: boolean;
}

export interface ParsedShortcut {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  key: string;
}

export type ShortcutValidationError =
  | "invalid"
  | "needsModifier"
  | "reservedSystem"
  | "reservedFixLanguage";

export const SHORTCUT_DEFINITIONS: readonly ShortcutDefinition[] = [
  // General & Navigation
  {
    id: "newNote",
    labelKey: "settings.kbNewNote",
    groupKey: "settings.kbGroupGeneral",
    defaultBinding: "Ctrl+N",
    scope: "global",
  },
  {
    id: "openFolder",
    labelKey: "settings.kbOpenFolder",
    groupKey: "settings.kbGroupGeneral",
    defaultBinding: "Ctrl+O",
    scope: "global",
  },
  {
    id: "save",
    labelKey: "settings.kbSave",
    groupKey: "settings.kbGroupGeneral",
    defaultBinding: "Ctrl+S",
    scope: "global",
  },
  {
    id: "closeTab",
    labelKey: "settings.kbCloseTab",
    groupKey: "settings.kbGroupGeneral",
    defaultBinding: "Ctrl+W",
    scope: "global",
  },
  {
    id: "toggleSidebar",
    labelKey: "settings.kbToggleSidebar",
    groupKey: "settings.kbGroupGeneral",
    defaultBinding: "Ctrl+\\",
    scope: "global",
  },
  {
    id: "openSettings",
    labelKey: "settings.kbOpenSettings",
    groupKey: "settings.kbGroupGeneral",
    defaultBinding: "Ctrl+,",
    scope: "global",
  },
  {
    id: "search",
    labelKey: "settings.kbSearch",
    groupKey: "settings.kbGroupGeneral",
    defaultBinding: "Ctrl+K",
    defaultSecondaryDisplay: "Ctrl + K / Ctrl + F",
    scope: "global",
  },

  // Text Formatting
  {
    id: "bold",
    labelKey: "settings.kbBold",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+B",
    scope: "editor",
  },
  {
    id: "italic",
    labelKey: "settings.kbItalic",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+I",
    scope: "editor",
  },
  {
    id: "underline",
    labelKey: "settings.kbUnderline",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+U",
    scope: "editor",
  },
  {
    id: "strike",
    labelKey: "settings.kbStrike",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+Shift+X",
    scope: "editor",
  },
  {
    id: "highlight",
    labelKey: "settings.kbHighlight",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+Shift+H",
    scope: "editor",
  },
  {
    id: "superscript",
    labelKey: "settings.kbSuperscript",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+.",
    scope: "editor",
  },
  {
    id: "subscript",
    labelKey: "settings.kbSubscript",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+Shift+,",
    scope: "editor",
  },
  {
    id: "inlineCode",
    labelKey: "settings.kbInlineCode",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+Shift+E",
    defaultSecondaryDisplay: "Ctrl + Shift + E / Ctrl + `",
    scope: "editor",
  },
  {
    id: "insertLink",
    labelKey: "settings.kbInsertLink",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+K",
    scope: "editor",
  },
  {
    id: "clearFormatting",
    labelKey: "settings.kbClearFormatting",
    groupKey: "settings.kbGroupFormatting",
    defaultBinding: "Ctrl+Shift+N",
    scope: "editor",
  },

  // Lists & Blocks
  {
    id: "bulletList",
    labelKey: "settings.kbBulletList",
    groupKey: "settings.kbGroupListsAndBlocks",
    defaultBinding: "Ctrl+Shift+8",
    scope: "editor",
  },
  {
    id: "orderedList",
    labelKey: "settings.kbOrderedList",
    groupKey: "settings.kbGroupListsAndBlocks",
    defaultBinding: "Ctrl+Shift+7",
    scope: "editor",
  },
  {
    id: "taskList",
    labelKey: "settings.kbTaskList",
    groupKey: "settings.kbGroupListsAndBlocks",
    defaultBinding: "Ctrl+Shift+9",
    scope: "editor",
  },
  {
    id: "blockquote",
    labelKey: "settings.kbBlockquote",
    groupKey: "settings.kbGroupListsAndBlocks",
    defaultBinding: "Ctrl+Shift+Q",
    scope: "editor",
  },
  {
    id: "codeBlock",
    labelKey: "settings.kbCodeBlock",
    groupKey: "settings.kbGroupListsAndBlocks",
    defaultBinding: "Ctrl+Alt+C",
    scope: "editor",
  },

  // Tools & Utilities
  {
    id: "fixLanguage",
    labelKey: "settings.kbFixLang",
    groupKey: "settings.kbGroupTools",
    defaultBinding: "Ctrl+Shift+L",
    scope: "system-global",
  },
  {
    id: "openAi",
    labelKey: "settings.kbOpenAi",
    groupKey: "settings.kbGroupTools",
    defaultBinding: "Ctrl+Shift+A",
    scope: "global",
  },
  {
    id: "toggleCalculator",
    labelKey: "settings.kbToggleCalc",
    groupKey: "settings.kbGroupTools",
    defaultBinding: "Ctrl+Shift+C",
    scope: "global",
  },
  {
    id: "toggleClock",
    labelKey: "settings.kbToggleClock",
    groupKey: "settings.kbGroupTools",
    defaultBinding: "Ctrl+Shift+T",
    scope: "global",
  },

  // Infinite Canvas & PDF Tools
  {
    id: "canvasSelect",
    labelKey: "canvas.toolSelect",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "V",
    scope: "canvas-tool",
    allowSingleKey: true,
  },
  {
    id: "canvasHand",
    labelKey: "canvas.toolHand",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "H",
    scope: "canvas-tool",
    allowSingleKey: true,
  },
  {
    id: "canvasTextCard",
    labelKey: "canvas.toolTextCard",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "T",
    scope: "canvas-tool",
    allowSingleKey: true,
  },
  {
    id: "canvasSticky",
    labelKey: "canvas.toolSticky",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "S",
    scope: "canvas-tool",
    allowSingleKey: true,
  },
  {
    id: "canvasGroup",
    labelKey: "canvas.toolGroup",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "G",
    scope: "canvas-tool",
    allowSingleKey: true,
  },
  {
    id: "canvasPen",
    labelKey: "canvas.toolPen",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "P",
    scope: "canvas-tool",
    allowSingleKey: true,
  },
  {
    id: "canvasHighlighter",
    labelKey: "canvas.toolHighlighter",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "M",
    scope: "canvas-tool",
    allowSingleKey: true,
  },
  {
    id: "canvasEraser",
    labelKey: "canvas.toolEraser",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "E",
    scope: "canvas-tool",
    allowSingleKey: true,
  },
  {
    id: "pdfRectangle",
    labelKey: "editor.rectangle",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "R",
    scope: "pdf-tool",
    allowSingleKey: true,
  },
  {
    id: "pdfCircle",
    labelKey: "editor.circleEllipse",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "O",
    scope: "pdf-tool",
    allowSingleKey: true,
  },
  {
    id: "pdfLine",
    labelKey: "editor.line",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "L",
    scope: "pdf-tool",
    allowSingleKey: true,
  },
  {
    id: "pdfArrow",
    labelKey: "editor.arrow",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "A",
    scope: "pdf-tool",
    allowSingleKey: true,
  },
  {
    id: "canvasFitToScreen",
    labelKey: "canvas.fitToScreen",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "Ctrl+0",
    scope: "canvas",
  },
  {
    id: "canvasDuplicate",
    labelKey: "canvas.duplicate",
    groupKey: "settings.kbGroupCanvas",
    defaultBinding: "Ctrl+D",
    scope: "canvas",
  },
] as const;

export const SHORTCUT_DEFINITION_MAP: Record<ShortcutActionId, ShortcutDefinition> =
  SHORTCUT_DEFINITIONS.reduce(
    (acc, def) => {
      acc[def.id] = def;
      return acc;
    },
    {} as Record<ShortcutActionId, ShortcutDefinition>
  );

const VALID_ACTION_ID_SET = new Set<string>(SHORTCUT_DEFINITIONS.map((d) => d.id));

const MODIFIER_ONLY_KEYS = new Set([
  "Control",
  "Shift",
  "Alt",
  "Meta",
  "OS",
  "AltGraph",
  "CapsLock",
  "NumLock",
  "ScrollLock",
  "Dead",
  "Process",
  "Unidentified",
]);

const CODE_TO_KEY: Record<string, string> = {
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Space: "Space",
  Tab: "Tab",
  Enter: "Enter",
  NumpadEnter: "Enter",
  Backspace: "Backspace",
  Delete: "Delete",
  Insert: "Insert",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  NumpadAdd: "=",
  NumpadSubtract: "-",
};

const SHIFTED_SYMBOL_TO_BASE: Record<string, string> = {
  "!": "1",
  "@": "2",
  "#": "3",
  "$": "4",
  "%": "5",
  "^": "6",
  "&": "7",
  "*": "8",
  "(": "9",
  ")": "0",
  _: "-",
  "+": "=",
  "{": "[",
  "}": "]",
  "|": "\\",
  ":": ";",
  '"': "'",
  "<": ",",
  ">": ".",
  "?": "/",
  "~": "`",
};

const NAMED_KEY_ALIASES: Record<string, string> = {
  space: "Space",
  spacebar: "Space",
  " ": "Space",
  tab: "Tab",
  enter: "Enter",
  return: "Enter",
  backspace: "Backspace",
  delete: "Delete",
  del: "Delete",
  insert: "Insert",
  ins: "Insert",
  home: "Home",
  end: "End",
  pageup: "PageUp",
  pgup: "PageUp",
  pagedown: "PageDown",
  pgdn: "PageDown",
  up: "Up",
  arrowup: "Up",
  down: "Down",
  arrowdown: "Down",
  left: "Left",
  arrowleft: "Left",
  right: "Right",
  arrowright: "Right",
  plus: "=",
  minus: "-",
  backslash: "\\",
  comma: ",",
  period: ".",
  slash: "/",
  semicolon: ";",
  quote: "'",
  backquote: "`",
};

const ALLOWED_PUNCTUATION = new Set(["`", "-", "=", "[", "]", "\\", ";", "'", ",", ".", "/"]);
const FUNCTION_KEY_RE = /^F([1-9]|1[0-2])$/i;

const RESERVED_SYSTEM_BINDINGS = new Set(["Alt+Tab", "Alt+F4", "Ctrl+Alt+Delete"]);
const RESERVED_FIX_LANGUAGE_BINDINGS = new Set([
  "Ctrl+C",
  "Ctrl+V",
  "Ctrl+X",
  "Ctrl+A",
  "Ctrl+Z",
  "Ctrl+Y",
]);

let activeCustomShortcuts: CustomShortcutsMap = {};
let shortcutRecordingActive = false;

export function setActiveCustomShortcuts(map?: CustomShortcutsMap | null): void {
  activeCustomShortcuts = normalizeCustomShortcuts(map);
}

export function getActiveCustomShortcuts(): CustomShortcutsMap {
  return activeCustomShortcuts;
}

export function setShortcutRecordingActive(active: boolean): void {
  shortcutRecordingActive = Boolean(active);
}

export function isShortcutRecordingActive(): boolean {
  return shortcutRecordingActive;
}

export function isShortcutActionId(value: unknown): value is ShortcutActionId {
  return typeof value === "string" && VALID_ACTION_ID_SET.has(value);
}

export function isFunctionKey(key: string): boolean {
  return FUNCTION_KEY_RE.test(key);
}

export function normalizeCanonicalKey(rawKey: string): string | null {
  if (!rawKey) return null;
  const trimmed = rawKey.trim();
  if (!trimmed) return null;

  if (trimmed.length === 1) {
    // Map Thai Kedmanee char back to QWERTY physical char
    const mapped = TH_TO_EN_MAP[trimmed] || trimmed;
    const base = SHIFTED_SYMBOL_TO_BASE[mapped] || mapped;
    if (/^[a-zA-Z]$/.test(base)) return base.toUpperCase();
    if (/^[0-9]$/.test(base)) return base;
    if (ALLOWED_PUNCTUATION.has(base)) return base;
    if (base === " ") return "Space";
    return null;
  }

  if (FUNCTION_KEY_RE.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  const lower = trimmed.toLowerCase();
  if (NAMED_KEY_ALIASES[lower]) {
    return NAMED_KEY_ALIASES[lower];
  }

  return null;
}

export function parseShortcutBinding(raw: string | null | undefined): ParsedShortcut | null {
  if (!raw || typeof raw !== "string") return null;

  // Split by "+" while preserving literal "+" if someone wrote "Ctrl++"
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const tokens = trimmed
    .split("+")
    .map((part) => part.trim())
    .filter((part, idx, arr) => part.length > 0 || (idx === arr.length - 1 && trimmed.endsWith("++")));

  if (tokens.length === 0) return null;

  let ctrl = false;
  let alt = false;
  let shift = false;
  let mainKey: string | null = null;

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (
      lower === "ctrl" ||
      lower === "control" ||
      lower === "cmd" ||
      lower === "command" ||
      lower === "mod" ||
      lower === "commandorcontrol" ||
      lower === "cmdorctrl"
    ) {
      ctrl = true;
      continue;
    }
    if (lower === "alt" || lower === "option" || lower === "opt") {
      alt = true;
      continue;
    }
    if (lower === "shift") {
      shift = true;
      continue;
    }
    const normalized = normalizeCanonicalKey(token === "" ? "+" : token);
    if (!normalized || mainKey !== null) {
      return null;
    }
    mainKey = normalized;
  }

  if (!mainKey) return null;
  return { ctrl, alt, shift, key: mainKey };
}

export function serializeShortcutBinding(parsed: ParsedShortcut): string {
  const parts: string[] = [];
  if (parsed.ctrl) parts.push("Ctrl");
  if (parsed.alt) parts.push("Alt");
  if (parsed.shift) parts.push("Shift");
  parts.push(parsed.key);
  return parts.join("+");
}

export function normalizeShortcutBinding(raw: string | null | undefined): string | null {
  const parsed = parseShortcutBinding(raw);
  return parsed ? serializeShortcutBinding(parsed) : null;
}

export function formatShortcutDisplay(binding: string | null | undefined): string {
  const parsed = parseShortcutBinding(binding);
  if (!parsed) return binding || "";
  const parts: string[] = [];
  if (parsed.ctrl) parts.push("Ctrl");
  if (parsed.alt) parts.push("Alt");
  if (parsed.shift) parts.push("Shift");
  parts.push(parsed.key);
  return parts.join(" + ");
}

export function formatShortcutCompact(binding: string | null | undefined): string {
  const normalized = normalizeShortcutBinding(binding);
  return normalized || binding || "";
}

export function toElectronAccelerator(binding: string | null | undefined): string {
  const parsed = parseShortcutBinding(binding);
  if (!parsed) return "CommandOrControl+Shift+L";
  const parts: string[] = [];
  if (parsed.ctrl) parts.push("CommandOrControl");
  if (parsed.alt) parts.push("Alt");
  if (parsed.shift) parts.push("Shift");
  const key = parsed.key === "Enter" ? "Return" : parsed.key;
  parts.push(key);
  return parts.join("+");
}

export function resolveCanonicalKeyFromEvent(event: KeyboardEvent): string | null {
  const code = event.code || "";
  if (code) {
    if (/^Key[A-Z]$/.test(code)) {
      return code.slice(3);
    }
    if (/^Digit[0-9]$/.test(code)) {
      return code.slice(5);
    }
    if (/^Numpad[0-9]$/.test(code)) {
      return code.slice(6);
    }
    if (FUNCTION_KEY_RE.test(code)) {
      return code.toUpperCase();
    }
    if (CODE_TO_KEY[code]) {
      return CODE_TO_KEY[code];
    }
  }

  const key = event.key || "";
  if (key && !MODIFIER_ONLY_KEYS.has(key)) {
    const normalized = normalizeCanonicalKey(key);
    if (normalized) return normalized;
  }

  const keyCode = event.keyCode || (event as unknown as { which?: number }).which || 0;
  if (keyCode >= 65 && keyCode <= 90) {
    return String.fromCharCode(keyCode);
  }
  if (keyCode >= 48 && keyCode <= 57) {
    return String.fromCharCode(keyCode);
  }
  if (keyCode >= 112 && keyCode <= 123) {
    return `F${keyCode - 111}`;
  }

  return null;
}

export function keyboardEventToShortcut(event: KeyboardEvent): string | null {
  if (MODIFIER_ONLY_KEYS.has(event.key)) return null;
  if (event.key === "Escape" || event.code === "Escape") return null;

  const key = resolveCanonicalKeyFromEvent(event);
  if (!key) return null;

  return serializeShortcutBinding({
    ctrl: Boolean(event.ctrlKey || event.metaKey),
    alt: Boolean(event.altKey),
    shift: Boolean(event.shiftKey),
    key,
  });
}

export function matchesShortcutEvent(
  event: KeyboardEvent,
  binding: string | null | undefined
): boolean {
  const parsed = parseShortcutBinding(binding);
  if (!parsed) return false;

  const hasCtrl = Boolean(event.ctrlKey || event.metaKey);
  if (hasCtrl !== parsed.ctrl) return false;
  if (Boolean(event.altKey) !== parsed.alt) return false;
  if (Boolean(event.shiftKey) !== parsed.shift) return false;

  const eventKey = resolveCanonicalKeyFromEvent(event);
  return eventKey === parsed.key;
}

export function validateShortcutBinding(
  actionId: ShortcutActionId,
  rawBinding: string
): { valid: true; normalized: string } | { valid: false; error: ShortcutValidationError } {
  const def = SHORTCUT_DEFINITION_MAP[actionId];
  if (!def) return { valid: false, error: "invalid" };

  const parsed = parseShortcutBinding(rawBinding);
  if (!parsed) return { valid: false, error: "invalid" };

  const normalized = serializeShortcutBinding(parsed);

  if (RESERVED_SYSTEM_BINDINGS.has(normalized)) {
    return { valid: false, error: "reservedSystem" };
  }

  const hasCtrlOrAlt = parsed.ctrl || parsed.alt;
  const isFn = isFunctionKey(parsed.key);

  if (actionId === "fixLanguage") {
    if (!hasCtrlOrAlt && !isFn) {
      return { valid: false, error: "needsModifier" };
    }
    if (RESERVED_FIX_LANGUAGE_BINDINGS.has(normalized)) {
      return { valid: false, error: "reservedFixLanguage" };
    }
    return { valid: true, normalized };
  }

  if (def.allowSingleKey) {
    // Allow single key (A-Z / 0-9 / F1-F12) OR any Ctrl/Alt combo, but not bare Shift+Key
    const isPlainSingle = !parsed.ctrl && !parsed.alt && !parsed.shift && (/^[A-Z0-9]$/.test(parsed.key) || isFn);
    if (!isPlainSingle && !hasCtrlOrAlt && !isFn) {
      return { valid: false, error: "needsModifier" };
    }
    return { valid: true, normalized };
  }

  if (!hasCtrlOrAlt && !isFn) {
    return { valid: false, error: "needsModifier" };
  }

  return { valid: true, normalized };
}

export function normalizeCustomShortcuts(raw: unknown): CustomShortcutsMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }

  const result: CustomShortcutsMap = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!isShortcutActionId(key) || typeof val !== "string") continue;
    const validation = validateShortcutBinding(key, val);
    if (!validation.valid) continue;
    const def = SHORTCUT_DEFINITION_MAP[key];
    if (validation.normalized === def.defaultBinding) continue;
    result[key] = validation.normalized;
  }
  return result;
}

export function getEffectiveShortcut(
  actionId: ShortcutActionId,
  customShortcuts?: CustomShortcutsMap | null
): string {
  const def = SHORTCUT_DEFINITION_MAP[actionId];
  const source = customShortcuts !== undefined ? customShortcuts : activeCustomShortcuts;
  const override = source?.[actionId];
  if (override) {
    const normalized = normalizeShortcutBinding(override);
    if (normalized) return normalized;
  }
  return def.defaultBinding;
}

export function isShortcutCustomized(
  actionId: ShortcutActionId,
  customShortcuts?: CustomShortcutsMap | null
): boolean {
  const def = SHORTCUT_DEFINITION_MAP[actionId];
  return getEffectiveShortcut(actionId, customShortcuts) !== def.defaultBinding;
}

export function getShortcutDisplay(
  actionId: ShortcutActionId,
  customShortcuts?: CustomShortcutsMap | null
): string {
  const def = SHORTCUT_DEFINITION_MAP[actionId];
  const effective = getEffectiveShortcut(actionId, customShortcuts);
  if (effective === def.defaultBinding && def.defaultSecondaryDisplay) {
    return def.defaultSecondaryDisplay;
  }
  return formatShortcutDisplay(effective);
}

export function matchesActionShortcut(
  event: KeyboardEvent,
  actionId: ShortcutActionId,
  customShortcuts?: CustomShortcutsMap | null
): boolean {
  return matchesShortcutEvent(event, getEffectiveShortcut(actionId, customShortcuts));
}

function scopesConflict(a: ShortcutScope, b: ShortcutScope): boolean {
  if (a === "system-global" || b === "system-global") return true;
  if (a === "global" || b === "global") return true;
  if (a === b) return true;
  if ((a === "canvas" && b === "canvas-tool") || (a === "canvas-tool" && b === "canvas")) {
    return true;
  }
  return false;
}

export function findShortcutConflict(
  actionId: ShortcutActionId,
  candidateBinding: string,
  customShortcuts?: CustomShortcutsMap | null
): ShortcutDefinition | null {
  const normalizedCandidate = normalizeShortcutBinding(candidateBinding);
  if (!normalizedCandidate) return null;

  const targetDef = SHORTCUT_DEFINITION_MAP[actionId];
  if (!targetDef) return null;

  for (const other of SHORTCUT_DEFINITIONS) {
    if (other.id === actionId) continue;
    if (!scopesConflict(targetDef.scope, other.scope)) continue;

    // Allow intentional default pairing: Quick Search (outside ProseMirror) & Insert Link (inside ProseMirror) on Ctrl+K
    if (
      normalizedCandidate === "Ctrl+K" &&
      ((actionId === "search" && other.id === "insertLink") ||
        (actionId === "insertLink" && other.id === "search"))
    ) {
      continue;
    }

    const otherBinding = getEffectiveShortcut(other.id, customShortcuts);
    if (otherBinding === normalizedCandidate) {
      return other;
    }
  }

  return null;
}
