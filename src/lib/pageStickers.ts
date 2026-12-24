/**
 * Free-placement page stickers for Markdown notes.
 * Persisted cleanly inside a hidden CommonMark HTML comment (`<!--luno:stickers [...]-->`)
 * at the end of `.md` files so stickers can stick anywhere freely over the note page
 * without disrupting inline text flow, while remaining 100% compatible with external Markdown tools,
 * Google Drive Sync, Version History, and 6-digit PIN encryption.
 */

export interface PageStickerItem {
  id: string;
  /** Canonical HTTPS sticker CDN URL or workspace-relative attachment path */
  src: string;
  /** Accessible alt label */
  alt: string;
  /** Horizontal center position as percentage of editor prose width (-20..120, legacy/fallback) */
  x: number;
  /** Pixel-anchored horizontal center offset from prose content left edge (-120..2400) for zero drift on resize/panel toggle */
  xPx?: number;
  /** Vertical top position in pixels from the top of the prose content area (-64..100000) */
  y: number;
  /** Rendered sticker width in pixels (32..360) */
  width: number;
  /** Optional rotation angle in degrees (-180..180) */
  rotation?: number;
  /** Optional stacking order among page stickers */
  z?: number;
}

export const MIN_PAGE_STICKER_WIDTH = 32;
export const MAX_PAGE_STICKER_WIDTH = 360;
export const DEFAULT_PAGE_STICKER_WIDTH = 96;
export const MIN_PAGE_STICKER_X_PX = -2400;
export const MAX_PAGE_STICKER_X_PX = 4000;
export const MIN_PAGE_STICKER_Y = -400;

const STICKERS_COMMENT_RE = /\n*<!--luno:stickers\s+([\s\S]*?)-->\s*$/i;
const STICKERS_COMMENT_GLOBAL_RE = /\n*<!--luno:stickers\s+[\s\S]*?-->/gi;

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeStickerSrc(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.replace(/\0/g, "").trim();
  if (!trimmed) return "";
  if (/^(javascript|vbscript|file|data):/i.test(trimmed)) {
    return "";
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.href;
      }
    } catch {
      return "";
    }
    return "";
  }
  const normalized = trimmed.replace(/\\/g, "/");
  const segments = normalized.split("/").filter((seg) => seg !== "" && seg !== ".");
  if (segments.some((seg) => seg === "..")) {
    return "";
  }
  return segments.join("/");
}

export function sanitizePageStickerItem(raw: unknown, index = 0): PageStickerItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const src = sanitizeStickerSrc(obj.src);
  if (!src) return null;

  const id =
    typeof obj.id === "string" && obj.id.trim()
      ? obj.id.trim().slice(0, 64)
      : `st-${index + 1}`;
  const alt =
    typeof obj.alt === "string" && obj.alt.trim()
      ? obj.alt.trim().slice(0, 80)
      : "Sticker";
  const x = Math.round(clamp(obj.x, -200, 300, 75) * 100) / 100;
  const xPx =
    obj.xPx !== undefined && obj.xPx !== null && Number.isFinite(Number(obj.xPx))
      ? Math.round(clamp(obj.xPx, MIN_PAGE_STICKER_X_PX, MAX_PAGE_STICKER_X_PX, 240))
      : undefined;
  const y = Math.round(clamp(obj.y, MIN_PAGE_STICKER_Y, 100000, 32));
  const width = Math.round(
    clamp(obj.width, MIN_PAGE_STICKER_WIDTH, MAX_PAGE_STICKER_WIDTH, DEFAULT_PAGE_STICKER_WIDTH)
  );
  const rotation =
    obj.rotation !== undefined
      ? Math.round(clamp(obj.rotation, -180, 180, 0) * 10) / 10
      : undefined;
  const z =
    obj.z !== undefined
      ? Math.round(clamp(obj.z, 0, 10000, index + 1))
      : undefined;

  return {
    id,
    src,
    alt,
    x,
    ...(xPx !== undefined ? { xPx } : {}),
    y,
    width,
    ...(rotation !== undefined && Math.abs(rotation) > 0.05 ? { rotation } : {}),
    ...(z !== undefined ? { z } : {}),
  };
}

/**
 * Extracts free-placement stickers from a Markdown document and returns the clean
 * Markdown body without the `<!--luno:stickers ...-->` metadata comment.
 */
export function parsePageStickersFromMarkdown(markdown?: string | null): {
  stickers: PageStickerItem[];
  bodyWithoutStickers: string;
} {
  if (!markdown || typeof markdown !== "string") {
    return { stickers: [], bodyWithoutStickers: "" };
  }

  const match = STICKERS_COMMENT_RE.exec(markdown);
  if (!match) {
    // Also clean any stray mid-document luno:stickers comment if present
    if (!markdown.includes("<!--luno:stickers")) {
      return { stickers: [], bodyWithoutStickers: markdown };
    }
    const allMatches = Array.from(markdown.matchAll(/<!--luno:stickers\s+([\s\S]*?)-->/gi));
    const parsedList: PageStickerItem[] = [];
    const seenIds = new Set<string>();
    for (const m of allMatches) {
      try {
        const unescaped = m[1].replace(/\\u002d\\u002d/gi, "--");
        const arr = JSON.parse(unescaped);
        if (Array.isArray(arr)) {
          arr.forEach((item, idx) => {
            const clean = sanitizePageStickerItem(item, parsedList.length + idx);
            if (clean && !seenIds.has(clean.id)) {
              seenIds.add(clean.id);
              parsedList.push(clean);
            }
          });
        }
      } catch {
        /* ignore malformed comment */
      }
    }
    return {
      stickers: parsedList,
      bodyWithoutStickers: markdown.replace(STICKERS_COMMENT_GLOBAL_RE, ""),
    };
  }

  const stickers: PageStickerItem[] = [];
  const seenIds = new Set<string>();
  try {
    const unescaped = match[1].replace(/\\u002d\\u002d/gi, "--");
    const parsed = JSON.parse(unescaped);
    if (Array.isArray(parsed)) {
      parsed.forEach((item, idx) => {
        const clean = sanitizePageStickerItem(item, idx);
        if (clean && !seenIds.has(clean.id)) {
          seenIds.add(clean.id);
          stickers.push(clean);
        }
      });
    }
  } catch {
    /* ignore malformed JSON */
  }

  const bodyWithoutStickers = markdown.replace(STICKERS_COMMENT_GLOBAL_RE, "");
  return { stickers, bodyWithoutStickers };
}

/**
 * Strips any `<!--luno:stickers ...-->` metadata comment from raw Markdown text.
 */
export function stripPageStickersComment(markdown?: string | null): string {
  if (!markdown || typeof markdown !== "string") return "";
  if (!markdown.includes("<!--luno:stickers")) return markdown;
  return markdown.replace(STICKERS_COMMENT_GLOBAL_RE, "");
}

/**
 * Attaches sanitized free-placement stickers as a compact trailing HTML comment on Markdown.
 * If `stickers` is empty, strips any existing sticker comment so clean notes have zero overhead.
 */
export function attachPageStickersToMarkdown(
  markdown: string,
  stickers: PageStickerItem[]
): string {
  const cleanBody = stripPageStickersComment(markdown);
  const validStickers = stickers
    .map((item, idx) => sanitizePageStickerItem(item, idx))
    .filter((item): item is PageStickerItem => item !== null);

  if (validStickers.length === 0) {
    return cleanBody;
  }

  // Prevent any literal "--" or ">" inside JSON from terminating the HTML comment or splitting tag regexes
  const safeJson = JSON.stringify(validStickers)
    .replace(/--/g, "\\u002d\\u002d")
    .replace(/>/g, "\\u003e");
  const separator = cleanBody.endsWith("\n\n")
    ? ""
    : cleanBody.endsWith("\n")
    ? "\n"
    : cleanBody.length > 0
    ? "\n\n"
    : "";

  return `${cleanBody}${separator}<!--luno:stickers ${safeJson}-->`;
}

export interface StickerHistoryEntry {
  /** ProseMirror undoDepth at the exact moment this sticker change was committed */
  pmUndoDepth: number;
  before: PageStickerItem[];
  after: PageStickerItem[];
}

export interface PageStickerHistoryState {
  past: StickerHistoryEntry[];
  future: StickerHistoryEntry[];
}

const MAX_STICKER_HISTORY_ENTRIES = 100;

export function createEmptyStickerHistory(): PageStickerHistoryState {
  return { past: [], future: [] };
}

export function clonePageStickers(items: PageStickerItem[]): PageStickerItem[] {
  return items.map((item) => ({ ...item }));
}

export function pushStickerHistoryEntry(
  state: PageStickerHistoryState,
  before: PageStickerItem[],
  after: PageStickerItem[],
  pmUndoDepth: number,
  maxEntries = MAX_STICKER_HISTORY_ENTRIES
): PageStickerHistoryState {
  const safeDepth = Math.max(0, Math.floor(pmUndoDepth));
  const entry: StickerHistoryEntry = {
    pmUndoDepth: safeDepth,
    before: clonePageStickers(before),
    after: clonePageStickers(after),
  };
  const nextPast =
    state.past.length >= maxEntries
      ? [...state.past.slice(state.past.length - (maxEntries - 1)), entry]
      : [...state.past, entry];
  return {
    past: nextPast,
    future: [],
  };
}

export function clearStickerRedoStack(state: PageStickerHistoryState): PageStickerHistoryState {
  if (state.future.length === 0) return state;
  return {
    past: state.past,
    future: [],
  };
}

/**
 * Returns true when the top chronological undo step in the unified Markdown Editor
 * timeline belongs to a page sticker edit rather than a newer ProseMirror text edit.
 */
export function shouldUndoStickerNext(
  state: PageStickerHistoryState | undefined,
  currentPmUndoDepth: number
): boolean {
  if (!state || state.past.length === 0) return false;
  const top = state.past[state.past.length - 1];
  return currentPmUndoDepth <= top.pmUndoDepth;
}

/**
 * Returns true when the top chronological redo step in the unified Markdown Editor
 * timeline belongs to a page sticker edit rather than an earlier ProseMirror text edit.
 */
export function shouldRedoStickerNext(
  state: PageStickerHistoryState | undefined,
  currentPmUndoDepth: number
): boolean {
  if (!state || state.future.length === 0) return false;
  const top = state.future[state.future.length - 1];
  return currentPmUndoDepth >= top.pmUndoDepth;
}

export function popStickerUndo(
  state: PageStickerHistoryState,
  currentPmUndoDepth: number
): { nextState: PageStickerHistoryState; restoredStickers: PageStickerItem[] } | null {
  if (!shouldUndoStickerNext(state, currentPmUndoDepth)) return null;
  const entry = state.past[state.past.length - 1];
  return {
    nextState: {
      past: state.past.slice(0, -1),
      future: [...state.future, entry],
    },
    restoredStickers: clonePageStickers(entry.before),
  };
}

export function popStickerRedo(
  state: PageStickerHistoryState,
  currentPmUndoDepth: number
): { nextState: PageStickerHistoryState; restoredStickers: PageStickerItem[] } | null {
  if (!shouldRedoStickerNext(state, currentPmUndoDepth)) return null;
  const entry = state.future[state.future.length - 1];
  return {
    nextState: {
      past: [...state.past, entry],
      future: state.future.slice(0, -1),
    },
    restoredStickers: clonePageStickers(entry.after),
  };
}
