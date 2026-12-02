import type { CanvasDocument } from "./canvasTypes";

export interface CanvasHistoryState {
  past: CanvasDocument[];
  present: CanvasDocument;
  future: CanvasDocument[];
  lastCoalesceKey?: string;
  lastCoalesceAt?: number;
}

const MAX_HISTORY_ENTRIES = 60;
const COALESCE_WINDOW_MS = 450;
const MAX_CACHED_CANVAS_SESSIONS = 24;

interface CachedCanvasHistoryEntry {
  history: CanvasHistoryState;
  serializedPresent: string;
}

const sessionHistoryCache = new Map<string, CachedCanvasHistoryEntry>();

function normalizeSerialized(content: string): string {
  return (content || "").replace(/\r\n/g, "\n");
}

/**
 * Persists a Canvas note's Undo/Redo stack in memory across tab switches / unmounts.
 * Bounded LRU (24 boards) and strictly in-memory (never written to localStorage).
 */
export function saveCanvasHistorySession(
  noteId: string,
  history: CanvasHistoryState,
  serializedPresent: string
): void {
  if (!noteId) return;
  if (sessionHistoryCache.has(noteId)) {
    sessionHistoryCache.delete(noteId);
  }
  sessionHistoryCache.set(noteId, {
    history,
    serializedPresent: normalizeSerialized(serializedPresent),
  });
  if (sessionHistoryCache.size > MAX_CACHED_CANVAS_SESSIONS) {
    const oldestKey = sessionHistoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      sessionHistoryCache.delete(oldestKey);
    }
  }
}

/**
 * Restores a cached Undo/Redo stack for `noteId` only if its present snapshot still matches
 * the incoming serialized content (avoiding stale history after external restores/reloads).
 */
export function loadCanvasHistorySession(
  noteId: string,
  incomingSerialized: string
): CanvasHistoryState | null {
  if (!noteId) return null;
  const entry = sessionHistoryCache.get(noteId);
  if (!entry) return null;
  if (entry.serializedPresent !== normalizeSerialized(incomingSerialized)) {
    return null;
  }
  // Refresh LRU order
  sessionHistoryCache.delete(noteId);
  sessionHistoryCache.set(noteId, entry);
  return entry.history;
}

export function clearCanvasHistorySession(noteId?: string): void {
  if (noteId) {
    sessionHistoryCache.delete(noteId);
  } else {
    sessionHistoryCache.clear();
  }
}

export function createCanvasHistory(initialDoc: CanvasDocument): CanvasHistoryState {
  return {
    past: [],
    present: initialDoc,
    future: [],
  };
}

/**
 * Commits a new CanvasDocument state onto the undo stack.
 * Supports coalescing high-frequency operations (drag/resize/typing) under the same key.
 */
export function pushCanvasHistory(
  state: CanvasHistoryState,
  nextDoc: CanvasDocument,
  coalesceKey?: string,
  now = Date.now()
): CanvasHistoryState {
  if (state.present === nextDoc) return state;

  const canCoalesce = Boolean(
    coalesceKey &&
      state.lastCoalesceKey === coalesceKey &&
      state.lastCoalesceAt !== undefined &&
      now - state.lastCoalesceAt <= COALESCE_WINDOW_MS &&
      state.past.length > 0
  );

  if (canCoalesce) {
    return {
      past: state.past,
      present: nextDoc,
      future: [],
      lastCoalesceKey: coalesceKey,
      lastCoalesceAt: now,
    };
  }

  const nextPast = [...state.past, state.present];
  if (nextPast.length > MAX_HISTORY_ENTRIES) {
    nextPast.shift();
  }

  return {
    past: nextPast,
    present: nextDoc,
    future: [],
    lastCoalesceKey: coalesceKey,
    lastCoalesceAt: coalesceKey ? now : undefined,
  };
}

export function canUndoCanvas(state: CanvasHistoryState): boolean {
  return state.past.length > 0;
}

export function canRedoCanvas(state: CanvasHistoryState): boolean {
  return state.future.length > 0;
}

export function undoCanvasHistory(state: CanvasHistoryState): CanvasHistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future].slice(0, MAX_HISTORY_ENTRIES),
  };
}

export function redoCanvasHistory(state: CanvasHistoryState): CanvasHistoryState {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  return {
    past: [...state.past, state.present].slice(-MAX_HISTORY_ENTRIES),
    present: next,
    future: state.future.slice(1),
  };
}
