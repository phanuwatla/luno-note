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
