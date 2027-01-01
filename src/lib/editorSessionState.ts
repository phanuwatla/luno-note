import type { EditorState } from "@tiptap/pm/state";
import { clearPdfEditorDraft } from "@/lib/pdfSessionState";
import { clearCanvasHistorySession } from "@/lib/canvas/canvasHistory";
import { clearNoteRecoveryBackup } from "@/lib/storageUtils";

/** Preserves full ProseMirror undo/redo history and document state per note across tab switching */
export const noteEditorStateMap = new Map<string, EditorState>();

/** Preserves in-memory content for HTML & CSS code editors across tab switching and preview modes */
export const codeEditorContentMap = new Map<string, string>();

/** Set of note IDs that have been explicitly closed and should not be resurrected by transition saves */
export const closedNoteIds = new Set<string>();

/** Preserves scroll position (scrollTop) per note across tab switching while tab is open */
export const noteScrollPositionMap = new Map<string, number>();

export function getNoteScrollPosition(noteId: string): number {
  if (!noteId || closedNoteIds.has(noteId)) return 0;
  if (noteScrollPositionMap.has(noteId)) {
    return noteScrollPositionMap.get(noteId) ?? 0;
  }
  try {
    const saved = sessionStorage.getItem(`luno_scroll_${noteId}`);
    if (saved) {
      const parsed = parseFloat(saved);
      if (!isNaN(parsed) && parsed >= 0) {
        noteScrollPositionMap.set(noteId, parsed);
        return parsed;
      }
    }
  } catch {
    /* ignore */
  }
  return 0;
}

export function setNoteScrollPosition(noteId: string, top: number) {
  if (!noteId || closedNoteIds.has(noteId)) return;
  const cleanTop = Math.max(0, Math.round(top || 0));
  noteScrollPositionMap.set(noteId, cleanTop);
  try {
    sessionStorage.setItem(`luno_scroll_${noteId}`, String(cleanTop));
  } catch {
    /* ignore */
  }
}

export function clearNoteEditorHistory(noteId: string) {
  if (!noteId) return;
  closedNoteIds.add(noteId);
  noteEditorStateMap.delete(noteId);
  codeEditorContentMap.delete(noteId);
  noteScrollPositionMap.delete(noteId);
  clearPdfEditorDraft(noteId);
  clearCanvasHistorySession(noteId);
  try {
    sessionStorage.removeItem(`luno_scroll_${noteId}`);
    clearNoteRecoveryBackup(noteId);
  } catch {
    /* ignore */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("luno:clear-note-editor-history", { detail: { noteId } }));
  }
}

export const clearNoteEditorState = clearNoteEditorHistory;
