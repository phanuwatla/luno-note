import type { InkoUserCanvasItem, PdfPageBookmark } from "@/lib/inkoPdfBridge";

export const pdfDraftCanvasDataMap = new Map<string, string>();
export const pdfDraftUndoRedoMap = new Map<string, unknown>();
export const pdfDraftHistoryMap = new Map<string, InkoUserCanvasItem[]>();
export const pdfScrollPositionMap = new Map<string, number>();
export const pdfScrollLeftMap = new Map<string, number>();
export const pdfDraftPageMap = new Map<string, number>();
export const pdfZoomScaleMap = new Map<string, number>();
export const pdfDraftBookmarksMap = new Map<string, PdfPageBookmark[]>();
export const pdfSessionCleanBase64Map = new Map<string, string>();
export const pdfSessionSavedCanvasDataMap = new Map<string, string>();
export const pdfSessionDirtyMap = new Map<string, boolean>();
export const pdfSessionFileMetaMap = new Map<
  string,
  { fileName: string; filePath?: string; folderPath?: string | null }
>();
export const pdfActiveSaveHandlerMap = new Map<string, () => Promise<boolean>>();
export const finalizedClosedNotesSet = new Set<string>();

export function clearPdfEditorDraft(noteId: string) {
  pdfDraftCanvasDataMap.delete(noteId);
  pdfDraftUndoRedoMap.delete(noteId);
  pdfDraftHistoryMap.delete(noteId);
  pdfScrollPositionMap.delete(noteId);
  pdfScrollLeftMap.delete(noteId);
  pdfDraftPageMap.delete(noteId);
  pdfZoomScaleMap.delete(noteId);
}

export function isPdfTabDirty(noteId: string): boolean {
  return Boolean(pdfSessionDirtyMap.get(noteId));
}

export function getUnsavedPdfNoteIds(tabIds?: string[]): string[] {
  if (Array.isArray(tabIds)) {
    return tabIds.filter((id) => Boolean(pdfSessionDirtyMap.get(id)));
  }
  const dirtyIds: string[] = [];
  pdfSessionDirtyMap.forEach((isDirty, id) => {
    if (isDirty) dirtyIds.push(id);
  });
  return dirtyIds;
}

export async function savePdfTabAnnotations(noteId: string): Promise<boolean> {
  const handler = pdfActiveSaveHandlerMap.get(noteId);
  if (handler) {
    return await handler();
  }
  return false;
}

export async function finalizePdfTabSession(
  noteId: string,
  _options?: { discardUnsaved?: boolean }
): Promise<void> {
  finalizedClosedNotesSet.add(noteId);
  const meta = pdfSessionFileMetaMap.get(noteId);
  const bookmarks = pdfDraftBookmarksMap.get(noteId);
  clearPdfEditorDraft(noteId);
  pdfSessionCleanBase64Map.delete(noteId);
  pdfSessionSavedCanvasDataMap.delete(noteId);
  pdfSessionDirtyMap.delete(noteId);
  pdfSessionFileMetaMap.delete(noteId);
  pdfActiveSaveHandlerMap.delete(noteId);

  if (meta) {
    try {
      const { finalizePdfAnnotationSidecarOnClose } = await import("@/lib/inkoPdfBridge");
      await finalizePdfAnnotationSidecarOnClose({
        noteId,
        fileName: meta.fileName,
        filePath: meta.filePath,
        folderPath: meta.folderPath,
        bookmarks,
      });
    } catch {
      // Ignore cleanup errors
    }
  }
}

export async function finalizeAllOpenPdfSessions(): Promise<void> {
  const ids = new Set<string>([
    ...pdfSessionFileMetaMap.keys(),
    ...pdfDraftCanvasDataMap.keys(),
    ...pdfSessionCleanBase64Map.keys(),
    ...pdfSessionSavedCanvasDataMap.keys(),
    ...pdfSessionDirtyMap.keys(),
  ]);
  for (const id of ids) {
    await finalizePdfTabSession(id);
  }
}
