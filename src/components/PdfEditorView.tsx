import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { toast } from '@/hooks/use-toast';
import { ExternalLink, FileText, Loader2 } from "@/components/shared/AppIcon";
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/shared/PageLoader';
import { DEFAULT_SETTINGS, useAppSettingsSafe } from '@/hooks/useAppSettings';
import { formatDisplayFileName } from '@/lib/fileIconUtils';
import { translate } from '@/translation/translate';
import { getToolbarIcon } from '@/lib/iconPacks';
import { saveVersionSnapshot } from '@/lib/versionHistoryStorage';
import {
  clearPdfAnnotationSidecar,
  extractLunoThemeConfig,
  finalizePdfAnnotationSidecarOnClose,
  getElectronCleanBasePdfPath,
  getInkoMessages,
  InkoInstance,
  InkoTool,
  InkoUserCanvasItem,
  InkoViewerCommand,
  InkoViewerLiveState,
  loadPdfAnnotationSidecar,
  mountInkoViewer,
  PdfPageBookmark,
  savePdfAnnotationSidecar,
} from '@/lib/inkoPdfBridge';

export const pdfDraftCanvasDataMap = new Map<string, string>();
export const pdfDraftUndoRedoMap = new Map<string, any>();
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
const finalizedClosedNotesSet = new Set<string>();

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

export interface PdfEditorViewHandle {
  saveAnnotations: () => Promise<boolean>;
  saveFlattenedToOriginal: () => Promise<boolean>;
  exportFlattenedPdfAs: () => Promise<boolean>;
  exportFormPdfAs: () => Promise<boolean>;
  printPdf: () => Promise<void>;
  undo: () => boolean;
  redo: () => boolean;
  deleteSelected?: () => void;
  clearSelection?: () => void;
  sendCommand: (
    command: InkoViewerCommand,
    payload?: {
      scale?: number;
      page?: number;
      open?: boolean;
      tool?: InkoTool;
      color?: string | null;
      opacity?: number;
      width?: number;
      fontSize?: number;
      query?: string;
    }
  ) => void;
  setSearchQuery: (query: string) => void;
  searchNext: () => void;
  searchPrev: () => void;
  closeSearch: () => void;
  setTool: (tool: InkoTool) => void;
  highlightSelection: () => boolean;
  setBrushColor: (color: string) => void;
  setShapeStrokeColor: (color: string | null) => void;
  setShapeFillColor: (color: string | null) => void;
  setShapeFillOpacity: (opacity: number) => void;
  setHighlightColor: (color: string) => void;
  setHighlightWidth: (width: number) => void;
  setEraserWidth: (width: number) => void;
  setBrushWidth: (width: number) => void;
  setFontSize: (fontSize: number) => void;
  setFontFamily: (fontFamily: string) => void;
  clearCurrentPageAnnotations: () => void;
  getBookmarks: () => PdfPageBookmark[];
  addBookmark: (page: number, title?: string) => PdfPageBookmark[];
  removeBookmark: (bookmarkId: string) => PdfPageBookmark[];
  togglePageBookmark: (page: number, title?: string) => PdfPageBookmark[];
}

export interface PdfEditorViewProps {
  noteId: string;
  fileName: string;
  filePath?: string;
  folderPath?: string | null;
  fileSize?: number | null;
  pdfBase64?: string | null;
  pdfUrl?: string | null;
  isLoadingSource?: boolean;
  sourceError?: string | null;
  readOnly: boolean;
  language: string;
  isVisible?: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
  onSavingChange?: (isSaving: boolean) => void;
  onSaved?: (savedAt: Date) => void;
  onViewerStateChange?: (state: InkoViewerLiveState) => void;
  onBookmarksChange?: (bookmarks: PdfPageBookmark[]) => void;
  onReplacePdfBase64?: (newBase64: string, newByteLength: number) => void;
  onUpdatePdfFileSize?: (newByteLength: number) => void;
  onRequestSave?: () => void;
  onRequestFind?: () => void;
  onRequestPrint?: () => void;
  onOpenExternal?: () => void;
  onPdfLoaded?: () => void;
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || isNaN(bytes) || bytes < 0) return '';
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 1 ? 1 : 0)} ${units[i]}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return window.btoa(binary);
}

function triggerBrowserPdfDownload(buffer: ArrayBuffer, suggestedName: string) {
  const blob = new Blob([buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName.endsWith('.pdf') ? suggestedName : `${suggestedName}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function isEmptyPageLayerJson(pageJson: unknown): boolean {
  if (!pageJson) return true;
  if (typeof pageJson === 'string') {
    const trimmed = pageJson.trim();
    if (!trimmed || trimmed === '[]' || trimmed === '{}') return true;
    try {
      return isEmptyPageLayerJson(JSON.parse(trimmed));
    } catch {
      return false;
    }
  }
  if (Array.isArray(pageJson)) {
    if (pageJson.length === 0) return true;
    if (pageJson[0] === 'Layer' && pageJson[1] && typeof pageJson[1] === 'object') {
      const children = (pageJson[1] as { children?: unknown[] }).children;
      return !Array.isArray(children) || children.length === 0;
    }
    return false;
  }
  if (typeof pageJson === 'object') {
    const children = (pageJson as { children?: unknown[] }).children;
    if ('children' in (pageJson as object)) {
      return !Array.isArray(children) || children.length === 0;
    }
  }
  return false;
}

export function normalizePdfCanvasData(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '{}' || trimmed === '[]') return '';
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object') return '';
    if (Array.isArray(parsed)) {
      return isEmptyPageLayerJson(parsed) ? '' : trimmed;
    }
    const nonEmptyEntries = Object.entries(parsed as Record<string, unknown>)
      .filter(([, val]) => !isEmptyPageLayerJson(val))
      .sort(([a], [b]) => Number(a) - Number(b));
    if (nonEmptyEntries.length === 0) return '';
    return JSON.stringify(Object.fromEntries(nonEmptyEntries));
  } catch {
    return trimmed;
  }
}

interface InkoStyleSurfaceSpec {
  background: string;
  pageCanvasBg: string;
  card: string;
  popover: string;
  thumbnail: string;
  border: string;
  radius?: string;
}

function getInkoStyleSurfaceSpec(
  appStyle: string,
  isDark: boolean,
  primary: string
): InkoStyleSurfaceSpec | null {
  switch (appStyle) {
    case 'glass':
      return {
        background: 'transparent',
        pageCanvasBg: 'transparent',
        card: isDark ? 'rgba(15, 23, 42, 0.44)' : 'rgba(255, 255, 255, 0.46)',
        popover: isDark ? 'rgba(15, 23, 42, 0.68)' : 'rgba(255, 255, 255, 0.68)',
        thumbnail: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.44)',
        border: isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.85)',
        radius: '1.25rem',
      };
    case 'midnight':
      return isDark
        ? {
            background: '#000000',
            pageCanvasBg: '#000000',
            card: '#050505',
            popover: '#09090b',
            thumbnail: '#0a0a0a',
            border: '#1f1f1f',
            radius: '0.25rem',
          }
        : {
            background: '#ffffff',
            pageCanvasBg: '#f5f5f5',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#fafafa',
            border: '#e0e0e0',
            radius: '0.25rem',
          };
    case 'paper':
      return isDark
        ? {
            background: '#1b1713',
            pageCanvasBg: '#13100d',
            card: '#231e19',
            popover: '#231e19',
            thumbnail: '#28221c',
            border: 'rgba(180, 83, 9, 0.28)',
            radius: '0.375rem',
          }
        : {
            background: '#fbf7ee',
            pageCanvasBg: '#f3ebd8',
            card: '#fdfbf6',
            popover: '#fdfbf6',
            thumbnail: '#f6efe1',
            border: 'rgba(180, 83, 9, 0.22)',
            radius: '0.375rem',
          };
    case 'nord':
      return isDark
        ? {
            background: '#242933',
            pageCanvasBg: '#1e222a',
            card: '#2e3440',
            popover: '#2e3440',
            thumbnail: '#3b4252',
            border: '#434c5e',
            radius: '0.75rem',
          }
        : {
            background: '#f2f4f8',
            pageCanvasBg: '#e5e9f0',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#e5e9f0',
            border: '#d8dee9',
            radius: '0.75rem',
          };
    case 'cyberpunk':
      return isDark
        ? {
            background: '#06020a',
            pageCanvasBg: '#06020a',
            card: '#0b0514',
            popover: '#0b0514',
            thumbnail: '#120822',
            border: `color-mix(in srgb, ${primary} 55%, #1e0b36)`,
            radius: '0.1875rem',
          }
        : {
            background: '#fdf4ff',
            pageCanvasBg: '#fae8ff',
            card: '#ffffff',
            popover: '#fdf4ff',
            thumbnail: '#fae8ff',
            border: `color-mix(in srgb, ${primary} 45%, #e9d5ff)`,
            radius: '0.1875rem',
          };
    case 'catppuccin':
      return isDark
        ? {
            background: '#1e1e2e',
            pageCanvasBg: '#181825',
            card: '#313244',
            popover: '#313244',
            thumbnail: '#28293a',
            border: '#45475a',
            radius: '0.875rem',
          }
        : {
            background: '#eff1f5',
            pageCanvasBg: '#e6e9ef',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#e6e9ef',
            border: '#ccd0da',
            radius: '0.875rem',
          };
    case 'neumorphism':
      return isDark
        ? {
            background: '#242831',
            pageCanvasBg: '#1e222a',
            card: '#242831',
            popover: '#242831',
            thumbnail: '#282d37',
            border: 'rgba(255, 255, 255, 0.08)',
            radius: '0.875rem',
          }
        : {
            background: '#e5e9ef',
            pageCanvasBg: '#dce1e8',
            card: '#e5e9ef',
            popover: '#e5e9ef',
            thumbnail: '#e5e9ef',
            border: 'rgba(163, 170, 181, 0.45)',
            radius: '0.875rem',
          };
    case 'matcha':
      return isDark
        ? {
            background: '#141b16',
            pageCanvasBg: '#101612',
            card: '#1b241d',
            popover: '#1b241d',
            thumbnail: '#161f18',
            border: '#2a382d',
            radius: '0.75rem',
          }
        : {
            background: '#f6f8f4',
            pageCanvasBg: '#edf2e9',
            card: '#fcfdf9',
            popover: '#fcfdf9',
            thumbnail: '#edf2e9',
            border: '#d6e0cf',
            radius: '0.75rem',
          };
    case 'blueprint':
      return isDark
        ? {
            background: '#0b192c',
            pageCanvasBg: '#081424',
            card: '#10233d',
            popover: '#10233d',
            thumbnail: '#0d1d33',
            border: '#1f4168',
            radius: '0.375rem',
          }
        : {
            background: '#f2f6fc',
            pageCanvasBg: '#e8effa',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#e8effa',
            border: '#c5d5eb',
            radius: '0.375rem',
          };
    case 'sakura':
      return isDark
        ? {
            background: '#1d141b',
            pageCanvasBg: '#160f15',
            card: '#281c25',
            popover: '#281c25',
            thumbnail: '#221720',
            border: '#432e3e',
            radius: '0.875rem',
          }
        : {
            background: '#fff7f9',
            pageCanvasBg: '#fceef2',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#fceef2',
            border: '#f1d2dc',
            radius: '0.875rem',
          };
    case 'eink':
      return isDark
        ? {
            background: '#161616',
            pageCanvasBg: '#111111',
            card: '#1c1c1c',
            popover: '#1c1c1c',
            thumbnail: '#181818',
            border: '#383836',
            radius: '0.25rem',
          }
        : {
            background: '#f8f8f6',
            pageCanvasBg: '#f0f0ec',
            card: '#fcfcfa',
            popover: '#fcfcfa',
            thumbnail: '#f0f0ec',
            border: '#d4d4d0',
            radius: '0.25rem',
          };
    case 'solarized':
      return isDark
        ? {
            background: '#002b36',
            pageCanvasBg: '#00212b',
            card: '#073642',
            popover: '#073642',
            thumbnail: '#042e39',
            border: '#154e5d',
            radius: '0.5rem',
          }
        : {
            background: '#fdf6e3',
            pageCanvasBg: '#eee8d5',
            card: '#fdf9ee',
            popover: '#fdf9ee',
            thumbnail: '#eee8d5',
            border: '#d8d0ba',
            radius: '0.5rem',
          };
    case 'terminal':
      return isDark
        ? {
            background: '#040a06',
            pageCanvasBg: '#020604',
            card: '#08140c',
            popover: '#08140c',
            thumbnail: '#06100a',
            border: `color-mix(in srgb, ${primary} 48%, #0a1f12)`,
            radius: '0.125rem',
          }
        : {
            background: '#ecebe4',
            pageCanvasBg: '#e2e0d6',
            card: '#f4f3ed',
            popover: '#f4f3ed',
            thumbnail: '#e2e0d6',
            border: '#b8b6aa',
            radius: '0.125rem',
          };
    case 'brutalism':
      return isDark
        ? {
            background: '#141413',
            pageCanvasBg: '#10100f',
            card: '#1f1f1d',
            popover: '#1f1f1d',
            thumbnail: '#181816',
            border: '#fef3c7',
            radius: '0.375rem',
          }
        : {
            background: '#fef9ef',
            pageCanvasBg: '#fde68a',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#fef3c7',
            border: '#111111',
            radius: '0.375rem',
          };
    case 'clay':
      return isDark
        ? {
            background: '#1e2235',
            pageCanvasBg: '#181b2b',
            card: '#272c43',
            popover: '#272c43',
            thumbnail: '#22263b',
            border: '#343b59',
            radius: '1.25rem',
          }
        : {
            background: '#eef2ff',
            pageCanvasBg: '#e4e9fc',
            card: '#f5f7ff',
            popover: '#f5f7ff',
            thumbnail: '#e4e9fc',
            border: '#d6defc',
            radius: '1.25rem',
          };
    case 'journal':
      return isDark
        ? {
            background: '#1c1b18',
            pageCanvasBg: '#161512',
            card: '#22211d',
            popover: '#22211d',
            thumbnail: '#191815',
            border: '#444038',
            radius: '0.5rem',
          }
        : {
            background: '#faf8f3',
            pageCanvasBg: '#f2efe6',
            card: '#fdfcf8',
            popover: '#fdfcf8',
            thumbnail: '#f2efe6',
            border: '#d6d0c0',
            radius: '0.5rem',
          };
    case 'editorial':
      return isDark
        ? {
            background: '#141413',
            pageCanvasBg: '#0f0f0e',
            card: '#1c1c1a',
            popover: '#1c1c1a',
            thumbnail: '#171715',
            border: '#32322f',
            radius: '0px',
          }
        : {
            background: '#f6f4ef',
            pageCanvasBg: '#ece9e1',
            card: '#fbfaf6',
            popover: '#fbfaf6',
            thumbnail: '#ece9e1',
            border: '#d2cec2',
            radius: '0px',
          };
    case 'holo':
      return isDark
        ? {
            background: '#0d0f14',
            pageCanvasBg: '#090b0f',
            card: '#14171f',
            popover: '#14171f',
            thumbnail: '#10121a',
            border: '#2e3446',
            radius: '0.625rem',
          }
        : {
            background: '#f4f5f8',
            pageCanvasBg: '#eceef4',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#eceef4',
            border: '#d5d9e4',
            radius: '0.625rem',
          };
    case 'pixel':
      return isDark
        ? {
            background: '#17142b',
            pageCanvasBg: '#120f24',
            card: '#221e3e',
            popover: '#221e3e',
            thumbnail: '#1a1630',
            border: '#4f4884',
            radius: '0px',
          }
        : {
            background: '#e4e4e7',
            pageCanvasBg: '#d4d4d8',
            card: '#f4f4f5',
            popover: '#f4f4f5',
            thumbnail: '#d4d4d8',
            border: '#27272a',
            radius: '0px',
          };
    case 'mecha':
      return isDark
        ? {
            background: '#111520',
            pageCanvasBg: '#0d111a',
            card: '#171d2c',
            popover: '#171d2c',
            thumbnail: '#141926',
            border: '#2b354b',
            radius: '0.1875rem',
          }
        : {
            background: '#f3f6fb',
            pageCanvasBg: '#e2eaf6',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#e8eef7',
            border: '#cbd5e1',
            radius: '0.1875rem',
          };
    case 'sunset':
      return isDark
        ? {
            background: '#160d18',
            pageCanvasBg: '#120a14',
            card: '#211424',
            popover: '#211424',
            thumbnail: '#1b101e',
            border: '#4b2a4f',
            radius: '0.625rem',
          }
        : {
            background: '#fffaf4',
            pageCanvasBg: '#fef1e6',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#fdf0e6',
            border: '#f3c5b2',
            radius: '0.625rem',
          };
    case 'watercolor':
      return isDark
        ? {
            background: '#13111c',
            pageCanvasBg: '#100e18',
            card: '#1b1828',
            popover: '#1b1828',
            thumbnail: '#161321',
            border: '#322d48',
            radius: '0.75rem',
          }
        : {
            background: '#fcfbf9',
            pageCanvasBg: '#f5f4f8',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#f4f2f7',
            border: '#e5e1ee',
            radius: '0.75rem',
          };
    case 'aurora':
      return isDark
        ? {
            background: '#060f14',
            pageCanvasBg: '#050c10',
            card: '#0b1920',
            popover: '#0b1920',
            thumbnail: '#08151b',
            border: '#1f4b54',
            radius: '0.75rem',
          }
        : {
            background: '#f0fdf8',
            pageCanvasBg: '#e4f6f1',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#e6f5f0',
            border: '#bfe5da',
            radius: '0.75rem',
          };
    case 'artdeco':
      return isDark
        ? {
            background: '#0f0e0c',
            pageCanvasBg: '#0a0908',
            card: '#161411',
            popover: '#161411',
            thumbnail: '#12100d',
            border: '#d4a853',
            radius: '0.125rem',
          }
        : {
            background: '#f8f4eb',
            pageCanvasBg: '#efe8d8',
            card: '#fbf8f1',
            popover: '#fbf8f1',
            thumbnail: '#f3ecdd',
            border: '#b47d19',
            radius: '0.125rem',
          };
    case 'chalkboard':
      return isDark
        ? {
            background: '#15221c',
            pageCanvasBg: '#101b16',
            card: '#1c2c24',
            popover: '#1c2c24',
            thumbnail: '#18261f',
            border: '#445c50',
            radius: '0.5rem',
          }
        : {
            background: '#f0f3f0',
            pageCanvasBg: '#e4eae5',
            card: '#f7f9f7',
            popover: '#f7f9f7',
            thumbnail: '#e9efea',
            border: '#94a398',
            radius: '0.5rem',
          };
    case 'terracotta':
      return isDark
        ? {
            background: '#1b1310',
            pageCanvasBg: '#150f0c',
            card: '#251a15',
            popover: '#251a15',
            thumbnail: '#1f1612',
            border: '#4a3228',
            radius: '0.625rem',
          }
        : {
            background: '#f6ede3',
            pageCanvasBg: '#ece0d3',
            card: '#fbf7f2',
            popover: '#fbf7f2',
            thumbnail: '#efe3d6',
            border: '#dfc6b0',
            radius: '0.625rem',
          };
    case 'tape':
      return isDark
        ? {
            background: '#17181c',
            pageCanvasBg: '#121317',
            card: '#1e2026',
            popover: '#1e2026',
            thumbnail: '#191b20',
            border: '#323642',
            radius: '0.25rem',
          }
        : {
            background: '#ebe6dc',
            pageCanvasBg: '#dfd8cc',
            card: '#f4efe6',
            popover: '#f4efe6',
            thumbnail: '#e6dfd3',
            border: '#a8a092',
            radius: '0.25rem',
          };
    case 'stained':
      return isDark
        ? {
            background: '#100f16',
            pageCanvasBg: '#0c0b11',
            card: '#181523',
            popover: '#181523',
            thumbnail: '#14121d',
            border: '#2e2940',
            radius: '0.375rem',
          }
        : {
            background: '#f4f3f7',
            pageCanvasBg: '#eae8f0',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#eceaf2',
            border: '#474159',
            radius: '0.375rem',
          };
    case 'velvet':
      return isDark
        ? {
            background: '#140e10',
            pageCanvasBg: '#0f0a0c',
            card: '#201418',
            popover: '#201418',
            thumbnail: '#191013',
            border: '#44262f',
            radius: '0.75rem',
          }
        : {
            background: '#faf4ee',
            pageCanvasBg: '#f2e7de',
            card: '#fffdfb',
            popover: '#fffdfb',
            thumbnail: '#f5ece4',
            border: '#e2cfc4',
            radius: '0.75rem',
          };
    case 'lavalamp':
      return isDark
        ? {
            background: '#110c1e',
            pageCanvasBg: '#0d0917',
            card: '#1a132c',
            popover: '#1a132c',
            thumbnail: '#150f24',
            border: '#443066',
            radius: '1rem',
          }
        : {
            background: '#fbf7ff',
            pageCanvasBg: '#f3ecf9',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#f5effc',
            border: '#dfcff5',
            radius: '1rem',
          };
    case 'monoprint':
      return isDark
        ? {
            background: '#13161f',
            pageCanvasBg: '#0e1118',
            card: '#1b202e',
            popover: '#1b202e',
            thumbnail: '#161b26',
            border: '#60a5fa',
            radius: '0.25rem',
          }
        : {
            background: '#f7f4ec',
            pageCanvasBg: '#eee9dc',
            card: '#fcfaf4',
            popover: '#fcfaf4',
            thumbnail: '#f0ebe0',
            border: '#1d4ed8',
            radius: '0.25rem',
          };
    case 'manga':
      return isDark
        ? {
            background: '#0c0d12',
            pageCanvasBg: '#08090c',
            card: '#14161e',
            popover: '#14161e',
            thumbnail: '#101218',
            border: '#e2e8f0',
            radius: '0.125rem',
          }
        : {
            background: '#fafaf9',
            pageCanvasBg: '#f1f0ee',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#f4f4f3',
            border: '#111827',
            radius: '0.125rem',
          };
    case 'tactical':
      return isDark
        ? {
            background: '#090e14',
            pageCanvasBg: '#060a0f',
            card: '#0f1722',
            popover: '#0f1722',
            thumbnail: '#0c121b',
            border: '#d97706',
            radius: '0px',
          }
        : {
            background: '#eef2f6',
            pageCanvasBg: '#e3e9f0',
            card: '#f8fafc',
            popover: '#f8fafc',
            thumbnail: '#e6ecf3',
            border: '#d97706',
            radius: '0px',
          };
    case 'washi':
      return isDark
        ? {
            background: '#151914',
            pageCanvasBg: '#10140f',
            card: '#1c221a',
            popover: '#1c221a',
            thumbnail: '#171c15',
            border: '#6b8760',
            radius: '0.5rem',
          }
        : {
            background: '#faf7ef',
            pageCanvasBg: '#f1ece0',
            card: '#fcfaf4',
            popover: '#fcfaf4',
            thumbnail: '#f2ede1',
            border: '#c8bfa8',
            radius: '0.5rem',
          };
    case 'engraved':
      return isDark
        ? {
            background: '#161c26',
            pageCanvasBg: '#121721',
            card: '#11161f',
            popover: '#1a2230',
            thumbnail: '#141a24',
            border: '#313d52',
            radius: '0.5rem',
          }
        : {
            background: '#f1f5f9',
            pageCanvasBg: '#ebf0f7',
            card: '#eaeff6',
            popover: '#f8fafc',
            thumbnail: '#e2e8f0',
            border: '#cbd5e1',
            radius: '0.5rem',
          };
    case 'ruled':
      return isDark
        ? {
            background: '#131722',
            pageCanvasBg: '#0e121b',
            card: '#171d2b',
            popover: '#171d2b',
            thumbnail: '#121622',
            border: '#334155',
            radius: '0.375rem',
          }
        : {
            background: '#fdfcf8',
            pageCanvasBg: '#e8edf6',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#edf1f9',
            border: '#cbd8ee',
            radius: '0.375rem',
          };
    case 'vellum':
      return isDark
        ? {
            background: '#14110f',
            pageCanvasBg: '#100d0b',
            card: '#1a1513',
            popover: '#1a1513',
            thumbnail: '#161210',
            border: '#7c4d35',
            radius: '0.625rem',
          }
        : {
            background: '#f8f5ef',
            pageCanvasBg: '#efe9df',
            card: '#fffcf6',
            popover: '#fffcf6',
            thumbnail: '#f3ede3',
            border: '#d9b8a3',
            radius: '0.625rem',
          };
    case 'kinetic':
      return isDark
        ? {
            background: '#08101c',
            pageCanvasBg: '#050b14',
            card: '#0c1522',
            popover: '#0c1522',
            thumbnail: '#09121e',
            border: '#2dd4bf',
            radius: '0.75rem',
          }
        : {
            background: '#f2f9fc',
            pageCanvasBg: '#e6f4f8',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#ebf6fa',
            border: '#06b6d4',
            radius: '0.75rem',
          };
    case 'honeybee':
      return isDark
        ? {
            background: '#1e160d',
            pageCanvasBg: '#161009',
            card: '#291e12',
            popover: '#291e12',
            thumbnail: '#22180e',
            border: '#d97706',
            radius: '1.25rem',
          }
        : {
            background: '#fffbeb',
            pageCanvasBg: '#fef3c7',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#fef9e3',
            border: '#fcd34d',
            radius: '1.25rem',
          };
    case 'milkshake':
      return isDark
        ? {
            background: '#1f1218',
            pageCanvasBg: '#170c11',
            card: '#2a1820',
            popover: '#2a1820',
            thumbnail: '#23141b',
            border: '#f472b6',
            radius: '1.375rem',
          }
        : {
            background: '#fff8fa',
            pageCanvasBg: '#ffeaf1',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#fff1f5',
            border: '#fbcfe8',
            radius: '1.375rem',
          };
    case 'citrus':
      return isDark
        ? {
            background: '#11160c',
            pageCanvasBg: '#0c1008',
            card: '#192112',
            popover: '#192112',
            thumbnail: '#141b0e',
            border: '#a3e635',
            radius: '0.25rem 1.25rem 0.25rem 1.25rem',
          }
        : {
            background: '#f8feea',
            pageCanvasBg: '#eefad2',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#f3fcd9',
            border: '#84cc16',
            radius: '0.25rem 1.25rem 0.25rem 1.25rem',
          };
    case 'filetabs':
      return isDark
        ? {
            background: '#151921',
            pageCanvasBg: '#0f131a',
            card: '#1d232e',
            popover: '#1d232e',
            thumbnail: '#181d27',
            border: '#38bdf8',
            radius: '0.5rem',
          }
        : {
            background: '#f4f1ea',
            pageCanvasBg: '#eae5da',
            card: '#fdfbf7',
            popover: '#fdfbf7',
            thumbnail: '#f7f4ed',
            border: '#0284c7',
            radius: '0.5rem',
          };
    case 'reef':
      return isDark
        ? {
            background: '#08182b',
            pageCanvasBg: '#051120',
            card: '#0c233d',
            popover: '#0c233d',
            thumbnail: '#091b30',
            border: '#fb7185',
            radius: '0.875rem',
          }
        : {
            background: '#effbfc',
            pageCanvasBg: '#dff5f7',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#e7f8fa',
            border: '#0ea5e9',
            radius: '0.875rem',
          };
    case 'arcade':
      return isDark
        ? {
            background: '#100a24',
            pageCanvasBg: '#090517',
            card: '#191036',
            popover: '#191036',
            thumbnail: '#130c2b',
            border: '#38bdf8',
            radius: '1rem',
          }
        : {
            background: '#f7f3ff',
            pageCanvasBg: '#ede4ff',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#f2ebff',
            border: '#a855f7',
            radius: '1rem',
          };
    case 'twotone':
      return isDark
        ? {
            background: '#141122',
            pageCanvasBg: '#0e0b1a',
            card: '#1d1930',
            popover: '#1d1930',
            thumbnail: '#171428',
            border: '#a78bfa',
            radius: '0.75rem',
          }
        : {
            background: '#ecfdf5',
            pageCanvasBg: '#dcfce7',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#f3e8ff',
            border: '#8b5cf6',
            radius: '0.75rem',
          };
    case 'jungle':
      return isDark
        ? {
            background: '#071c15',
            pageCanvasBg: '#04120d',
            card: '#0c281e',
            popover: '#0c281e',
            thumbnail: '#092018',
            border: '#34d399',
            radius: '1.125rem 0.25rem 1.125rem 0.25rem',
          }
        : {
            background: '#f1fbf5',
            pageCanvasBg: '#e1f7ea',
            card: '#ffffff',
            popover: '#ffffff',
            thumbnail: '#e9f9f0',
            border: '#10b981',
            radius: '1.125rem 0.25rem 1.125rem 0.25rem',
          };
    case 'honeyglass':
      return {
        background: 'transparent',
        pageCanvasBg: 'transparent',
        card: isDark ? 'rgba(34, 22, 10, 0.46)' : 'rgba(255, 251, 235, 0.50)',
        popover: isDark ? 'rgba(34, 22, 10, 0.72)' : 'rgba(255, 252, 242, 0.72)',
        thumbnail: isDark ? 'rgba(253, 224, 138, 0.10)' : 'rgba(255, 250, 235, 0.48)',
        border: isDark ? 'rgba(253, 224, 138, 0.28)' : 'rgba(255, 250, 235, 0.88)',
        radius: '1.25rem',
      };
    default:
      return null;
  }
}

function buildSyncedInkoThemeConfig() {
  const config = extractLunoThemeConfig();
  if (typeof document === 'undefined' || !config.cssVars) return config;

  const root = document.documentElement;
  const appStyle = root.getAttribute('data-app-style') || 'default';
  const isDark = root.classList.contains('dark');
  const vars = { ...config.cssVars };
  const primary = vars['--luno-primary'] || config.primaryColor || '#3b82f6';
  const spec = getInkoStyleSurfaceSpec(appStyle, isDark, primary);

  if (spec) {
    vars['--luno-background'] = spec.background;
    vars['--luno-page-canvas-bg'] = spec.pageCanvasBg;
    vars['--luno-card'] = spec.card;
    vars['--luno-popover'] = spec.popover;
    vars['--luno-border'] = spec.border;
    if (spec.radius) {
      vars['--luno-radius'] = spec.radius;
    }
    vars['--color-surface-app'] = spec.background;
    vars['--color-surface-page-bg'] = spec.pageCanvasBg;
    vars['--color-surface'] = spec.popover;
    vars['--color-surface-subtle'] = spec.card;
    vars['--color-surface-thumbnail'] = spec.thumbnail;
    vars['--color-border'] = spec.border;
    vars['--color-border-light'] = spec.border;
    vars['--color-border-muted'] = spec.border;
    vars['--color-border-subtle'] = spec.border;
    vars['--color-border-strong'] = spec.border;
    vars['--color-border-divider'] = spec.border;
  }

  return {
    ...config,
    cssVars: vars,
  };
}

export const PdfEditorView = forwardRef<PdfEditorViewHandle, PdfEditorViewProps>(
  function PdfEditorView(
    {
      noteId,
      fileName,
      filePath,
      folderPath,
      fileSize,
      pdfBase64,
      pdfUrl,
      isLoadingSource = false,
      sourceError = null,
      readOnly,
      language,
      isVisible = true,
      onDirtyChange,
      onSavingChange,
      onSaved,
      onViewerStateChange,
      onBookmarksChange,
      onReplacePdfBase64,
      onUpdatePdfFileSize,
      onRequestSave,
      onRequestFind,
      onRequestPrint,
      onOpenExternal,
      onPdfLoaded: onPdfLoadedProp,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<InkoInstance | null>(null);
    const latestCanvasDataRef = useRef<string>('');
    const savedCanvasDataRef = useRef<string>('');
    const historyEntriesRef = useRef<InkoUserCanvasItem[]>([]);
    const bookmarksRef = useRef<PdfPageBookmark[]>([]);
    const isRestoringViewportRef = useRef<boolean>(false);
    const wasVisibleRef = useRef<boolean>(isVisible);
    const onBookmarksChangeRef = useRef(onBookmarksChange);
    onBookmarksChangeRef.current = onBookmarksChange;
    const pendingSaveResolverRef = useRef<((ok: boolean) => void) | null>(null);
    const cleanBase64Ref = useRef<{ noteId: string; base64: string } | null>(null);
    const hasStartedMountRef = useRef<boolean>(false);
    const didMountViewerRef = useRef<boolean>(false);
    const isPdfLoadedRef = useRef<boolean>(false);
    const mountSafetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mountCancelledRef = useRef<boolean>(false);
    const onRequestSaveRef = useRef(onRequestSave);
    const onRequestFindRef = useRef(onRequestFind);
    const onRequestPrintRef = useRef(onRequestPrint);
    onRequestSaveRef.current = onRequestSave;
    onRequestFindRef.current = onRequestFind;
    onRequestPrintRef.current = onRequestPrint;

    if (pdfBase64 && cleanBase64Ref.current?.noteId !== noteId) {
      const cleanB64 = pdfSessionCleanBase64Map.get(noteId) || pdfBase64;
      cleanBase64Ref.current = { noteId, base64: cleanB64 };
      if (!pdfSessionCleanBase64Map.has(noteId)) {
        pdfSessionCleanBase64Map.set(noteId, cleanB64);
      }
    }

    useEffect(() => {
      pdfSessionFileMetaMap.set(noteId, {
        fileName,
        filePath,
        folderPath,
      });
    }, [noteId, fileName, filePath, folderPath]);

    const hasPdfSource = Boolean(pdfBase64 || pdfUrl);

    const [isViewerReady, setIsViewerReady] = useState(false);
    const [isPdfLoaded, setIsPdfLoaded] = useState(false);
    const [viewerError, setViewerError] = useState<string | null>(null);

    const isThai = language === 'th';
    const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(language || 'en', key, vars), [language]);
    const appSettings = useAppSettingsSafe();
    const settings = appSettings?.settings ?? DEFAULT_SETTINGS;
    const displayFileName = formatDisplayFileName(fileName, settings.showFileExtensions === true);
    const iconPack = settings.iconPack;
    const FileTextIcon = getToolbarIcon('fileText', iconPack, FileText);
    const ExternalLinkIcon = getToolbarIcon('externalLink', iconPack, ExternalLink);

    const resolveNativeFullPath = useCallback(async (): Promise<string | null> => {
      if (filePath && (filePath.includes(':') || filePath.startsWith('/'))) {
        return filePath;
      }
      const electronAPI = window.electronAPI;
      if (electronAPI?.getSavedWorkspace && fileName) {
        try {
          const saved = await electronAPI.getSavedWorkspace();
          const wsFolder = typeof saved === 'string' ? saved : saved?.folderPath;
          if (wsFolder && typeof wsFolder === 'string') {
            const relPath = folderPath ? `${folderPath}/${fileName}` : fileName;
            return `${wsFolder.replace(/[\\/]+$/, '')}/${relPath}`.replace(/\\/g, '/');
          }
        } catch (err) {
          console.warn('Failed to get workspace path:', err);
        }
      }
      return filePath || null;
    }, [filePath, folderPath, fileName]);

    const persistBookmarksSilently = useCallback(
      (nextBookmarks: PdfPageBookmark[]) => {
        bookmarksRef.current = nextBookmarks;
        pdfDraftBookmarksMap.set(noteId, nextBookmarks);
        onBookmarksChangeRef.current?.(nextBookmarks);
        void (async () => {
          const resolvedPath = (await resolveNativeFullPath()) || filePath;
          await savePdfAnnotationSidecar({
            noteId,
            fileName,
            filePath: resolvedPath,
            folderPath,
            canvasData: latestCanvasDataRef.current || savedCanvasDataRef.current || '',
            existingHistory: historyEntriesRef.current,
            bookmarks: nextBookmarks,
            addHistoryVersion: false,
            userName: t("pdfEditor.lunoUser"),
          });
        })();
      },
      [noteId, fileName, filePath, folderPath, isThai, resolveNativeFullPath]
    );

    const getBookmarks = useCallback((): PdfPageBookmark[] => {
      return [...bookmarksRef.current];
    }, []);

    const addBookmark = useCallback(
      (page: number, title?: string): PdfPageBookmark[] => {
        const defaultTitle = t("pdfEditor.page", { page });
        const newBm: PdfPageBookmark = {
          id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          page,
          title: (title || '').trim() || defaultTitle,
          createdAt: new Date().toISOString(),
        };
        const next = [...bookmarksRef.current.filter((b) => b.page !== page), newBm].sort(
          (a, b) => a.page - b.page
        );
        persistBookmarksSilently(next);
        return next;
      },
      [isThai, persistBookmarksSilently]
    );

    const removeBookmark = useCallback(
      (bookmarkId: string): PdfPageBookmark[] => {
        const next = bookmarksRef.current.filter((b) => b.id !== bookmarkId);
        persistBookmarksSilently(next);
        return next;
      },
      [persistBookmarksSilently]
    );

    const togglePageBookmark = useCallback(
      (page: number, title?: string): PdfPageBookmark[] => {
        const exists = bookmarksRef.current.some((b) => b.page === page);
        if (exists) {
          const next = bookmarksRef.current.filter((b) => b.page !== page);
          persistBookmarksSilently(next);
          return next;
        } else {
          return addBookmark(page, title);
        }
      },
      [addBookmark, persistBookmarksSilently]
    );

    const restoreViewportState = useCallback(
      (targetInstance: InkoInstance | null) => {
        if (!targetInstance) return;
        const savedScale = pdfZoomScaleMap.get(noteId);
        const savedScroll = pdfScrollPositionMap.get(noteId);
        const savedScrollLeft = pdfScrollLeftMap.get(noteId);
        const savedPage = pdfDraftPageMap.get(noteId);

        isRestoringViewportRef.current = true;
        // 100% zoom default to 1.25 (comfortable reading scale)
        const targetScale = typeof savedScale === 'number' && savedScale > 0 ? savedScale : 1.25;
        targetInstance.sendCommand('setZoomDirect', { scale: targetScale });
        if (typeof savedPage === 'number' && savedPage > 1) {
          targetInstance.sendCommand('goToPage', { page: savedPage });
        }

        setTimeout(() => {
          try {
            const iframe = containerRef.current?.querySelector('iframe');
            const scrollEl = iframe?.contentDocument?.querySelector('.scroll-viewer');
            if (scrollEl) {
              if (typeof savedScroll === 'number') scrollEl.scrollTop = savedScroll;
              if (typeof savedScrollLeft === 'number') scrollEl.scrollLeft = savedScrollLeft;
            }
          } catch { /* ignore */ }
          setTimeout(() => {
            isRestoringViewportRef.current = false;
          }, 120);
        }, 60);
      },
      [noteId]
    );

    useEffect(() => {
      if (isVisible && !wasVisibleRef.current && instanceRef.current) {
        restoreViewportState(instanceRef.current);
      }
      wasVisibleRef.current = isVisible;
    }, [isVisible, restoreViewportState]);

    const persistCanvasData = useCallback(
      async (canvasData: string, addHistoryVersion = true): Promise<boolean> => {
        try {
          onSavingChange?.(true);
          const resolvedPath = (await resolveNativeFullPath()) || filePath;
          if (resolvedPath) {
            pdfSessionFileMetaMap.set(noteId, {
              fileName,
              filePath: resolvedPath,
              folderPath,
            });
          }
          const sidecar = await savePdfAnnotationSidecar({
            noteId,
            fileName,
            filePath: resolvedPath,
            folderPath,
            canvasData,
            existingHistory: historyEntriesRef.current,
            bookmarks: bookmarksRef.current,
            addHistoryVersion,
            userName: t("pdfEditor.lunoUser"),
          });
          savedCanvasDataRef.current = canvasData;
          latestCanvasDataRef.current = canvasData;
          historyEntriesRef.current = sidecar.history;
          // Keep live editable vector canvas data in session maps until the tab or app is closed!
          pdfSessionSavedCanvasDataMap.set(noteId, canvasData);
          pdfDraftCanvasDataMap.set(noteId, canvasData);
          pdfDraftHistoryMap.set(noteId, sidecar.history);
          pdfSessionDirtyMap.set(noteId, false);
          onDirtyChange?.(false);
          onSaved?.(new Date());
          return true;
        } catch (err) {
          console.error('[PdfEditorView] Failed to save PDF annotations:', err);
          toast({
            title: t("pdfEditor.failedToSave"),
            description: t("pdfEditor.failedToSavePdfAnnotations"),
            variant: 'destructive',
          });
          return false;
        } finally {
          onSavingChange?.(false);
        }
      },
      [noteId, fileName, filePath, folderPath, isThai, onDirtyChange, onSavingChange, onSaved, resolveNativeFullPath]
    );

    // Mount Inko Viewer once per note source load (never tear down on save or fileSize/filePath updates!)
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;
      if (hasStartedMountRef.current || instanceRef.current) {
        return;
      }
      if (isLoadingSource || sourceError || (!pdfBase64 && !pdfUrl)) {
        return;
      }

      hasStartedMountRef.current = true;
      mountCancelledRef.current = false;
      didMountViewerRef.current = false;
      isPdfLoadedRef.current = false;
      finalizedClosedNotesSet.delete(noteId);

      latestCanvasDataRef.current = '';
      savedCanvasDataRef.current = '';
      historyEntriesRef.current = [];
      isRestoringViewportRef.current = true;
      setIsViewerReady(false);
      setIsPdfLoaded(false);
      setViewerError(null);

      (async () => {
        const resolvedPath = (await resolveNativeFullPath()) || filePath;
        if (resolvedPath) {
          pdfSessionFileMetaMap.set(noteId, {
            fileName,
            filePath: resolvedPath,
            folderPath,
          });
        }
        const sidecar = await loadPdfAnnotationSidecar({
          noteId,
          fileName,
          filePath: resolvedPath,
          folderPath,
        });
        if (mountCancelledRef.current || !containerRef.current) return;

        const savedCanvasData = pdfSessionSavedCanvasDataMap.has(noteId)
          ? pdfSessionSavedCanvasDataMap.get(noteId) || ''
          : sidecar?.canvasData || '';
        savedCanvasDataRef.current = savedCanvasData;
        if (savedCanvasData && !pdfSessionSavedCanvasDataMap.has(noteId)) {
          pdfSessionSavedCanvasDataMap.set(noteId, savedCanvasData);
        }

        // Restore in-memory vector annotations across tab switches while tab remains open
        const hasDraft = pdfDraftCanvasDataMap.has(noteId);
        const initialCanvasData = hasDraft
          ? pdfDraftCanvasDataMap.get(noteId) || ''
          : savedCanvasData;

        const initialUndoRedo = pdfDraftUndoRedoMap.get(noteId) || undefined;

        const initialHistory = pdfDraftHistoryMap.has(noteId)
          ? pdfDraftHistoryMap.get(noteId) || []
          : (sidecar?.history || []);

        const savedBookmarks = sidecar?.bookmarks || [];
        const hasDraftBookmarks = pdfDraftBookmarksMap.has(noteId);
        const draftBookmarks = pdfDraftBookmarksMap.get(noteId) || [];
        const initialBookmarks =
          hasDraftBookmarks && draftBookmarks.length > 0 ? draftBookmarks : savedBookmarks;
        bookmarksRef.current = initialBookmarks;
        if (initialBookmarks.length > 0) {
          pdfDraftBookmarksMap.set(noteId, initialBookmarks);
        }
        onBookmarksChangeRef.current?.(initialBookmarks);

        latestCanvasDataRef.current = initialCanvasData;
        historyEntriesRef.current = initialHistory;
        const isDirty =
          normalizePdfCanvasData(initialCanvasData) !== normalizePdfCanvasData(savedCanvasData);
        pdfSessionDirtyMap.set(noteId, isDirty);
        onDirtyChange?.(isDirty);

        containerRef.current.innerHTML = '';

        mountSafetyTimerRef.current = setTimeout(() => {
          if (!mountCancelledRef.current) {
            setIsPdfLoaded(true);
            onPdfLoadedProp?.();
          }
        }, 2200);

        didMountViewerRef.current = true;
        const sourceBase64ToMount =
          pdfSessionCleanBase64Map.get(noteId) || pdfBase64 || undefined;
        const instance = mountInkoViewer(containerRef.current, {
          pdfBase64: sourceBase64ToMount,
          pdfUrl: !sourceBase64ToMount && pdfUrl ? pdfUrl : undefined,
          fileName,
          readOnly,
          initialCanvasData: initialCanvasData || undefined,
          initialHistoryState: initialUndoRedo,
          theme: buildSyncedInkoThemeConfig(),
          locale: language === 'th' ? 'en' : language,
          messages: getInkoMessages(language),
          tools: {
            defaultTool: 'select',
            defaultColor: '#000000',
            features: {
              thumbnails: true,
              bookmarks: true,
              pageNavigation: false,
              pageNav: false,
              undoRedo: true,
              zoom: false, // Redundant: Bottom status bar already provides zoom controls
              orientation: false, // Redundant on capsule toolbar
              search: true, // Keep search engine active for breadcrumb button & Ctrl+F
              history: true,
              save: false, // Redundant: Breadcrumb action bar already handles saving
              deleteSelection: true,
            },
          },
          onReady: () => {
            if (mountCancelledRef.current) return;
            setIsViewerReady(true);
          },
          onPdfLoaded: () => {
            if (mountCancelledRef.current) return;
            if (mountSafetyTimerRef.current) {
              clearTimeout(mountSafetyTimerRef.current);
              mountSafetyTimerRef.current = null;
            }
            isPdfLoadedRef.current = true;
            setIsPdfLoaded(true);
            onPdfLoadedProp?.();
            try {
              instance.sendCommand('setTool', { tool: 'select' });
            } catch { /* ignore */ }
            const attachScrollListener = (iframe: HTMLIFrameElement | null | undefined) => {
              try {
                const scrollEl = iframe?.contentDocument?.querySelector('.scroll-viewer');
                scrollEl?.addEventListener(
                  'scroll',
                  () => {
                    if (!isRestoringViewportRef.current) {
                      pdfScrollPositionMap.set(noteId, scrollEl.scrollTop);
                      pdfScrollLeftMap.set(noteId, scrollEl.scrollLeft);
                    }
                  },
                  { passive: true }
                );
              } catch { /* ignore */ }
            };
            setTimeout(() => {
              restoreViewportState(instance);
              attachScrollListener(containerRef.current?.querySelector('iframe'));
            }, 60);
          },
          onChange: (canvasData) => {
            if (mountCancelledRef.current) return;
            latestCanvasDataRef.current = canvasData;
            pdfDraftCanvasDataMap.set(noteId, canvasData);
            const isDirty =
              normalizePdfCanvasData(canvasData) !==
              normalizePdfCanvasData(savedCanvasDataRef.current);
            pdfSessionDirtyMap.set(noteId, isDirty);
            onDirtyChange?.(isDirty);
          },
          onSave: async (canvasData, success, message) => {
            if (mountCancelledRef.current) return;
            if (!success) {
              toast({
                title: t("pdfEditor.failedToSave"),
                description: message ||
                  (t("pdfEditor.failedToSavePdfAnnotations")),
                variant: 'destructive',
              });
              pendingSaveResolverRef.current?.(false);
              pendingSaveResolverRef.current = null;
              return;
            }
            const ok = await persistCanvasData(canvasData, true);
            if (ok) {
              toast({
                title: t("editor.saveToastTitle"),
                description: fileName,
              });
            }
            pendingSaveResolverRef.current?.(ok);
            pendingSaveResolverRef.current = null;
          },
          onViewerStateChange: (state) => {
            if (mountCancelledRef.current) return;
            if (!isRestoringViewportRef.current && state?.currentPage) {
              pdfDraftPageMap.set(noteId, state.currentPage);
            }
            if (!isRestoringViewportRef.current && typeof state?.scale === 'number' && state.scale > 0) {
              pdfZoomScaleMap.set(noteId, state.scale);
            }
            if (
              isPdfLoadedRef.current &&
              didMountViewerRef.current &&
              !finalizedClosedNotesSet.has(noteId)
            ) {
              try {
                const liveHistory = instanceRef.current?.getHistoryState();
                if (liveHistory) {
                  pdfDraftUndoRedoMap.set(noteId, liveHistory);
                }
              } catch { /* ignore */ }
            }
            onViewerStateChange?.(state);
          },
          onHostShortcut: (shortcut) => {
            if (mountCancelledRef.current) return;
            if (shortcut === 'save') onRequestSaveRef.current?.();
            else if (shortcut === 'find') onRequestFindRef.current?.();
            else if (shortcut === 'print') onRequestPrintRef.current?.();
          },
          onError: (err) => {
            if (mountCancelledRef.current) return;
            console.error('[PdfEditorView] Inko Viewer Error:', err);
            const msg = err instanceof Error ? err.message : String(err);
            setViewerError(msg);
          },
        });

        instanceRef.current = instance;
      })();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [noteId, hasPdfSource, isLoadingSource, sourceError]);

    // Unmount cleanup (useLayoutEffect runs BEFORE React detaches the iframe from DOM so contentWindow is still live)
    useLayoutEffect(() => {
      return () => {
        mountCancelledRef.current = true;
        hasStartedMountRef.current = false;
        if (mountSafetyTimerRef.current) {
          clearTimeout(mountSafetyTimerRef.current);
          mountSafetyTimerRef.current = null;
        }
        const wasClosedAndFinalized = finalizedClosedNotesSet.has(noteId);
        if (didMountViewerRef.current && isPdfLoadedRef.current && !wasClosedAndFinalized) {
          try {
            const liveJson = instanceRef.current?.getCanvasJson();
            if (liveJson) {
              latestCanvasDataRef.current = liveJson;
              pdfDraftCanvasDataMap.set(noteId, liveJson);
            }
            const liveHistory = instanceRef.current?.getHistoryState();
            if (liveHistory) {
              pdfDraftUndoRedoMap.set(noteId, liveHistory);
            }
            const iframe = containerRef.current?.querySelector('iframe');
            const scrollEl = iframe?.contentDocument?.querySelector('.scroll-viewer');
            if (scrollEl) {
              pdfScrollPositionMap.set(noteId, scrollEl.scrollTop);
              pdfScrollLeftMap.set(noteId, scrollEl.scrollLeft);
            }
          } catch { /* ignore */ }
          if (latestCanvasDataRef.current) {
            pdfDraftCanvasDataMap.set(noteId, latestCanvasDataRef.current);
          }
          if (historyEntriesRef.current?.length) {
            pdfDraftHistoryMap.set(noteId, historyEntriesRef.current);
          }
        }
        isPdfLoadedRef.current = false;
        if (wasClosedAndFinalized) {
          finalizedClosedNotesSet.delete(noteId);
        }
        if (instanceRef.current) {
          instanceRef.current.destroy();
          instanceRef.current = null;
        }
      };
    }, [noteId]);

    // Sync readOnly (Reading Mode vs Editing Mode) without reloading the PDF
    useEffect(() => {
      if (!instanceRef.current || !isViewerReady) return;
      instanceRef.current.setReadOnly(readOnly);
    }, [readOnly, isViewerReady]);

    // Sync language messages dynamically when Luno language switches between th and en
    useEffect(() => {
      if (!instanceRef.current || !isViewerReady) return;
      instanceRef.current.applyConfig({
        locale: language === 'th' ? 'en' : language,
        messages: getInkoMessages(language),
      });
    }, [language, isViewerReady]);

    // Live Luno Theme & Appearance Synchronizer (MutationObserver on <html>)
    useEffect(() => {
      if (!isViewerReady) return;

      const syncTheme = () => {
        if (!instanceRef.current) return;
        instanceRef.current.applyConfig({
          theme: buildSyncedInkoThemeConfig(),
        });
      };

      syncTheme();

      const observer = new MutationObserver(() => {
        requestAnimationFrame(syncTheme);
      });

      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: [
          'class',
          'style',
          'data-app-theme',
          'data-app-style',
          'data-app-font',
          'data-theme',
          'data-appearance',
          'data-editor-bg',
        ],
      });

      window.addEventListener('storage', syncTheme);
      return () => {
        observer.disconnect();
        window.removeEventListener('storage', syncTheme);
      };
    }, [isViewerReady]);

    const saveAnnotations = useCallback(async (): Promise<boolean> => {
      if (!instanceRef.current) return false;
      onSavingChange?.(true);
      try {
        try {
          const cw = instanceRef.current.iframe?.contentWindow as any;
          cw?.__commitActiveTextOverlay?.();
        } catch { /* ignore */ }

        // 1. Persist editable vector annotation sidecar (syncing live JSON first)
        const liveJson = instanceRef.current.getCanvasJson();
        const canvasData = liveJson != null ? liveJson : latestCanvasDataRef.current;
        await persistCanvasData(canvasData, true);

        // 2. Export flattened PDF for external viewers while preserving clean unburned .base.pdf for Luno editing
        const targetFullPath = await resolveNativeFullPath();
        const electronAPI = window.electronAPI;
        if (targetFullPath && electronAPI) {
          try {
            // Backup pristine un-annotated base PDF once BEFORE overwriting targetFullPath with flattened pixels
            const cleanB64 = pdfSessionCleanBase64Map.get(noteId) || cleanBase64Ref.current?.base64;
            const basePdfPath = getElectronCleanBasePdfPath(targetFullPath, folderPath);
            if (basePdfPath && cleanB64 && electronAPI.writeFileBase64) {
              let hasBaseBackup = false;
              if (electronAPI.readFileBase64) {
                try {
                  const existingBase = await electronAPI.readFileBase64(basePdfPath);
                  hasBaseBackup = Boolean(existingBase && existingBase.length > 0);
                } catch {
                  hasBaseBackup = false;
                }
              }
              if (!hasBaseBackup) {
                await electronAPI.writeFileBase64({
                  fullPath: basePdfPath,
                  base64: cleanB64,
                });
              }
            }

            const { pdfBytes } = await instanceRef.current.exportFlattenedPdf();
            if (pdfBytes && pdfBytes.byteLength > 0) {
              if (electronAPI.writeFileBuffer) {
                const res = await electronAPI.writeFileBuffer({
                  fullPath: targetFullPath,
                  buffer: pdfBytes,
                });
                if (!res) {
                  console.warn('writeFileBuffer warning: failed writing PDF buffer');
                }
              } else if (electronAPI.writeFileBase64) {
                const b64 = arrayBufferToBase64(pdfBytes);
                const res = await electronAPI.writeFileBase64({
                  fullPath: targetFullPath,
                  base64: b64,
                });
                if (!res) {
                  console.warn('writeFileBase64 warning: failed writing PDF base64');
                }
              }
              // Update displayed file size WITHOUT replacing live pdfBase64 (prevents remount & double-burn!)
              onUpdatePdfFileSize?.(pdfBytes.byteLength);
            }
          } catch (writeErr) {
            console.warn('[PdfEditorView] Auto-flatten write to disk failed:', writeErr);
          }
        }

        // 3. Save a version history snapshot matching other editors
        try {
          saveVersionSnapshot({
            id: noteId,
            title: fileName.replace(/\.pdf$/i, ''),
            fileName,
            folderPath: folderPath || undefined,
            content: canvasData || `[PDF Document: ${fileName}]`,
          } as any);
        } catch {
          /* ignore */
        }

        pdfSessionDirtyMap.set(noteId, false);
        onDirtyChange?.(false);
        onSaved?.(new Date());

        toast({
          title: t("editor.saveToastTitle"),
          description: fileName,
        });
        return true;
      } catch (err) {
        console.error('[PdfEditorView] saveAnnotations failed:', err);
        toast({
          title: t("pdfEditor.failedToSave"),
          description: t("pdfEditor.failedToSavePdfDocument"),
          variant: 'destructive',
        });
        return false;
      } finally {
        onSavingChange?.(false);
      }
    }, [
      persistCanvasData,
      resolveNativeFullPath,
      noteId,
      fileName,
      folderPath,
      isThai,
      onDirtyChange,
      onSaved,
      onSavingChange,
      onUpdatePdfFileSize,
    ]);

    useEffect(() => {
      pdfActiveSaveHandlerMap.set(noteId, saveAnnotations);
      return () => {
        if (pdfActiveSaveHandlerMap.get(noteId) === saveAnnotations) {
          pdfActiveSaveHandlerMap.delete(noteId);
        }
      };
    }, [noteId, saveAnnotations]);

    const saveFlattenedToOriginal = useCallback(async (): Promise<boolean> => {
      if (!instanceRef.current) return false;
      try {
        onSavingChange?.(true);
        const { pdfBytes, report } = await instanceRef.current.exportFlattenedPdf();
        if (report?.hasFailures) {
          console.warn('[PdfEditorView] Flatten report issues:', report.issues);
        }

        const targetFullPath = await resolveNativeFullPath();
        const electronAPI = window.electronAPI;

        if (targetFullPath && electronAPI?.writeFileBuffer) {
          const res = await electronAPI.writeFileBuffer({
            fullPath: targetFullPath,
            buffer: pdfBytes,
          });
          if (!res) {
            throw new Error('Failed to write flattened PDF file');
          }
        } else if (targetFullPath && electronAPI?.writeFileBase64) {
          const b64 = arrayBufferToBase64(pdfBytes);
          const res = await electronAPI.writeFileBase64({
            fullPath: targetFullPath,
            base64: b64,
          });
          if (!res) {
            throw new Error('Failed to write flattened PDF file');
          }
        } else {
          triggerBrowserPdfDownload(pdfBytes, fileName);
        }

        const newBase64 = arrayBufferToBase64(pdfBytes);
        cleanBase64Ref.current = { noteId, base64: newBase64 };
        pdfSessionCleanBase64Map.set(noteId, newBase64);
        pdfSessionSavedCanvasDataMap.set(noteId, '');
        pdfSessionDirtyMap.set(noteId, false);
        await clearPdfAnnotationSidecar({ noteId, fileName, filePath, folderPath });
        clearPdfEditorDraft(noteId);
        latestCanvasDataRef.current = '';
        savedCanvasDataRef.current = '';
        historyEntriesRef.current = [];
        instanceRef.current?.loadPdfBase64(newBase64, fileName, '', readOnly);
        onDirtyChange?.(false);
        onSaved?.(new Date());
        onReplacePdfBase64?.(newBase64, pdfBytes.byteLength);

        toast({
          title: t("editor.saveToastTitle"),
          description: fileName,
        });
        return true;
      } catch (err) {
        console.error('[PdfEditorView] Failed to flatten & save PDF:', err);
        toast({
          title: t("pdfEditor.failedToSave"),
          description: t("pdfEditor.failedToFlattenAndSave"),
          variant: 'destructive',
        });
        return false;
      } finally {
        onSavingChange?.(false);
      }
    }, [
      resolveNativeFullPath,
      filePath,
      fileName,
      noteId,
      folderPath,
      isThai,
      onDirtyChange,
      onSavingChange,
      onSaved,
      onReplacePdfBase64,
    ]);

    const exportFlattenedPdfAs = useCallback(async (): Promise<boolean> => {
      if (!instanceRef.current) return false;
      try {
        onSavingChange?.(true);
        const { pdfBytes, report } = await instanceRef.current.exportFlattenedPdf();
        if (report?.hasFailures) {
          console.warn('[PdfEditorView] Flatten report issues:', report.issues);
        }

        const baseName = fileName.replace(/\.pdf$/i, '');
        const defaultExportName = `${baseName}-annotated.pdf`;
        const electronAPI = window.electronAPI;

        if (electronAPI?.showSaveDialog && electronAPI?.writeFileBuffer) {
          const dialogRes = await electronAPI.showSaveDialog({
            title: t("pdfEditor.exportFlattenedPdf"),
            defaultPath: defaultExportName,
            filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
          });
          const targetPath = typeof dialogRes === 'string' ? dialogRes : (dialogRes as any)?.filePath;
          if (!targetPath || (typeof dialogRes === 'object' && (dialogRes as any)?.canceled)) {
            return false;
          }
          const writeRes = await electronAPI.writeFileBuffer({
            fullPath: targetPath,
            buffer: pdfBytes,
          });
          if (!writeRes || (typeof writeRes === 'object' && (writeRes as any).success === false)) {
            throw new Error((writeRes as any)?.error || 'Failed to write exported PDF');
          }
          toast({
            title: t("pdfEditor.fileExported"),
            description: targetPath.split(/[/\\]/).pop() || defaultExportName,
          });
          return true;
        }

        triggerBrowserPdfDownload(pdfBytes, defaultExportName);
        toast({
          title: t("pdfEditor.fileDownloaded"),
          description: defaultExportName,
        });
        return true;
      } catch (err) {
        console.error('[PdfEditorView] Failed to export flattened PDF:', err);
        toast({
          title: t("pdfEditor.exportError"),
          description: t("pdfEditor.failedToExportPdf"),
          variant: 'destructive',
        });
        return false;
      } finally {
        onSavingChange?.(false);
      }
    }, [fileName, isThai, onSavingChange]);

    const exportFormPdfAs = useCallback(async (): Promise<boolean> => {
      if (!instanceRef.current) return false;
      try {
        onSavingChange?.(true);
        const pdfBytes = await instanceRef.current.exportPdf();
        const baseName = fileName.replace(/\.pdf$/i, '');
        const defaultExportName = `${baseName}-form.pdf`;

        const electronAPI = window.electronAPI;
        if (electronAPI?.showSaveDialog && electronAPI?.writeFileBuffer) {
          const dialogRes = await electronAPI.showSaveDialog({
            title: t("pdfEditor.exportFormPdf"),
            defaultPath: defaultExportName,
            filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
          });
          const targetPath = typeof dialogRes === 'string' ? dialogRes : (dialogRes as any)?.filePath;
          if (!targetPath || (typeof dialogRes === 'object' && (dialogRes as any)?.canceled)) {
            return false;
          }
          const writeRes = await electronAPI.writeFileBuffer({
            fullPath: targetPath,
            buffer: pdfBytes,
          });
          if (!writeRes || (typeof writeRes === 'object' && (writeRes as any).success === false)) {
            throw new Error((writeRes as any)?.error || 'Failed to write exported PDF');
          }
          toast({
            title: t("pdfEditor.fileExported"),
            description: targetPath.split(/[/\\]/).pop() || defaultExportName,
          });
          return true;
        }

        triggerBrowserPdfDownload(pdfBytes, defaultExportName);
        toast({
          title: t("pdfEditor.fileDownloaded"),
          description: defaultExportName,
        });
        return true;
      } catch (err) {
        console.error('[PdfEditorView] Failed to export form PDF:', err);
        toast({
          title: t("pdfEditor.exportError"),
          description: t("pdfEditor.failedToExportPdf2"),
          variant: 'destructive',
        });
        return false;
      } finally {
        onSavingChange?.(false);
      }
    }, [fileName, isThai, onSavingChange]);

    const printPdf = useCallback(async (): Promise<void> => {
      if (!instanceRef.current) return;
      try {
        // Export flattened PDF and open print dialog via hidden iframe or viewer window
        const { pdfBytes } = await instanceRef.current.exportFlattenedPdf();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const printFrame = document.createElement('iframe');
        printFrame.style.position = 'fixed';
        printFrame.style.right = '0';
        printFrame.style.bottom = '0';
        printFrame.style.width = '0';
        printFrame.style.height = '0';
        printFrame.style.border = '0';
        printFrame.src = url;
        document.body.appendChild(printFrame);
        printFrame.onload = () => {
          setTimeout(() => {
            try {
              printFrame.contentWindow?.focus();
              printFrame.contentWindow?.print();
            } catch {
              instanceRef.current?.sendCommand('print');
            }
            setTimeout(() => {
              if (printFrame.parentNode) {
                printFrame.parentNode.removeChild(printFrame);
              }
              URL.revokeObjectURL(url);
            }, 60000);
          }, 250);
        };
      } catch {
        instanceRef.current.sendCommand('print');
      }
    }, []);

    const sendCommand = useCallback(
      (
        command: InkoViewerCommand,
        payload?: {
          scale?: number;
          page?: number;
          open?: boolean;
          tool?: InkoTool;
          color?: string | null;
          opacity?: number;
          width?: number;
          fontSize?: number;
          query?: string;
        }
      ) => {
        if (
          command === 'zoomIn' ||
          command === 'zoomOut' ||
          command === 'zoomReset' ||
          command === 'setZoom' ||
          command === 'setZoomDirect' ||
          command === 'fitWidth'
        ) {
          if (payload?.scale != null) {
            pdfZoomScaleMap.set(noteId, payload.scale);
          }
        }
        if (command === 'goToPage' && payload?.page) {
          pdfDraftPageMap.set(noteId, payload.page);
        }
        try {
          const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
            instanceRef.current?.iframe?.contentWindow) as any;
          if (command === 'undo' && typeof cw?.__inkoUndo === 'function') {
            cw.__inkoUndo();
            return;
          }
          if (command === 'redo' && typeof cw?.__inkoRedo === 'function') {
            cw.__inkoRedo();
            return;
          }
          if (command === 'deleteSelected') {
            if (typeof cw?.__inkoDeleteSelected === 'function') {
              cw.__inkoDeleteSelected();
              return;
            }
            if (typeof cw?.__inkoScrollViewer?.deleteSelected === 'function') {
              cw.__inkoScrollViewer.deleteSelected();
              return;
            }
          }
          if (command === 'clearSelection' && typeof cw?.__inkoClearSelection === 'function') {
            cw.__inkoClearSelection();
            return;
          }
          if (
            (command === 'setZoomDirect' || command === 'setZoom') &&
            typeof payload?.scale === 'number' &&
            typeof cw?.__inkoSetScaleDirect === 'function'
          ) {
            cw.__inkoSetScaleDirect(payload.scale);
            return;
          }
          if (command === 'zoomIn' && typeof cw?.__inkoZoomIn === 'function') {
            cw.__inkoZoomIn();
            return;
          }
          if (command === 'zoomOut' && typeof cw?.__inkoZoomOut === 'function') {
            cw.__inkoZoomOut();
            return;
          }
          if (command === 'zoomReset' && typeof cw?.__inkoZoomReset === 'function') {
            cw.__inkoZoomReset();
            return;
          }
          if (command === 'fitWidth' && typeof cw?.__inkoFitWidth === 'function') {
            cw.__inkoFitWidth();
            return;
          }
          if (
            command === 'goToPage' &&
            typeof payload?.page === 'number' &&
            typeof cw?.__inkoGoToPage === 'function'
          ) {
            cw.__inkoGoToPage(payload.page);
            return;
          }
          if (command === 'prevPage' && typeof cw?.__inkoPrevPage === 'function') {
            cw.__inkoPrevPage();
            return;
          }
          if (command === 'nextPage' && typeof cw?.__inkoNextPage === 'function') {
            cw.__inkoNextPage();
            return;
          }
        } catch { /* ignore */ }
        instanceRef.current?.sendCommand(command, payload as any);
      },
      [noteId]
    );

    const setSearchQuery = useCallback((query: string) => {
      instanceRef.current?.sendCommand('setSearchQuery', { query });
    }, []);

    const searchNext = useCallback(() => {
      instanceRef.current?.sendCommand('searchNext');
    }, []);

    const searchPrev = useCallback(() => {
      instanceRef.current?.sendCommand('searchPrev');
    }, []);

    const closeSearch = useCallback(() => {
      instanceRef.current?.sendCommand('closeSearch');
    }, []);

    const highlightSelection = useCallback((): boolean => {
      try {
        const cw = instanceRef.current?.iframe?.contentWindow as any;
        if (cw && typeof cw.__highlightTextSelection === 'function') {
          return Boolean(cw.__highlightTextSelection());
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('highlightSelection' as InkoViewerCommand);
      return false;
    }, []);

    const setTool = useCallback((tool: InkoTool) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (tool === 'highlighter' && typeof cw?.__highlightTextSelection === 'function') {
          cw.__highlightTextSelection();
        }
        if (typeof cw?.__setInkoTool === 'function') {
          cw.__setInkoTool(tool);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setTool', { tool });
    }, []);

    const setBrushColor = useCallback((color: string) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetBrushColor === 'function') {
          cw.__inkoSetBrushColor(color);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setColor', { color });
    }, []);

    const setShapeStrokeColor = useCallback((color: string | null) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetShapeStrokeColor === 'function') {
          cw.__inkoSetShapeStrokeColor(color);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setShapeStrokeColor', { color: color || 'transparent' });
    }, []);

    const setShapeFillColor = useCallback((color: string | null) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetShapeFillColor === 'function') {
          cw.__inkoSetShapeFillColor(color);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setShapeFillColor', { color: color || 'transparent' });
    }, []);

    const setShapeFillOpacity = useCallback((opacity: number) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetShapeFillOpacity === 'function') {
          cw.__inkoSetShapeFillOpacity(opacity);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setShapeFillOpacity', { opacity });
    }, []);

    const setHighlightColor = useCallback((color: string) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetHighlightColor === 'function') {
          cw.__inkoSetHighlightColor(color);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setHighlightColor', { color });
    }, []);

    const setHighlightWidth = useCallback((width: number) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetHighlightWidth === 'function') {
          cw.__inkoSetHighlightWidth(width);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setHighlightWidth', { width });
    }, []);

    const setEraserWidth = useCallback((width: number) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetEraserWidth === 'function') {
          cw.__inkoSetEraserWidth(width);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setEraserWidth', { width });
    }, []);

    const setBrushWidth = useCallback((width: number) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetBrushWidth === 'function') {
          cw.__inkoSetBrushWidth(width);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setWidth', { width });
    }, []);

    const setFontSize = useCallback((fontSize: number) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetFontSize === 'function') {
          cw.__inkoSetFontSize(fontSize);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setFontSize', { fontSize });
    }, []);

    const setFontFamily = useCallback((fontFamily: string) => {
      try {
        const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
          instanceRef.current?.iframe?.contentWindow) as any;
        if (typeof cw?.__inkoSetFontFamily === 'function') {
          cw.__inkoSetFontFamily(fontFamily);
          return;
        }
      } catch { /* ignore */ }
      instanceRef.current?.sendCommand('setFontFamily', { fontFamily });
    }, []);

    const clearCurrentPageAnnotations = useCallback(() => {
      instanceRef.current?.clearCurrentCanvas();
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        saveAnnotations,
        saveFlattenedToOriginal,
        exportFlattenedPdfAs,
        exportFormPdfAs,
        printPdf,
        undo: () => {
          try {
            const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
              instanceRef.current?.iframe?.contentWindow) as any;
            if (typeof cw?.__inkoUndo === 'function') {
              cw.__inkoUndo();
              return true;
            }
            if (typeof cw?.__inkoScrollViewer?.undo === 'function') {
              return Boolean(cw.__inkoScrollViewer.undo());
            }
            const sv = instanceRef.current?.getScrollViewer();
            if (sv?.undo) return Boolean(sv.undo());
          } catch { /* ignore */ }
          sendCommand('undo');
          return true;
        },
        redo: () => {
          try {
            const cw = (containerRef.current?.querySelector('iframe')?.contentWindow ||
              instanceRef.current?.iframe?.contentWindow) as any;
            if (typeof cw?.__inkoRedo === 'function') {
              cw.__inkoRedo();
              return true;
            }
            if (typeof cw?.__inkoScrollViewer?.redo === 'function') {
              return Boolean(cw.__inkoScrollViewer.redo());
            }
            const sv = instanceRef.current?.getScrollViewer();
            if (sv?.redo) return Boolean(sv.redo());
          } catch { /* ignore */ }
          sendCommand('redo');
          return true;
        },
        deleteSelected: () => {
          sendCommand('deleteSelected');
        },
        clearSelection: () => {
          sendCommand('clearSelection');
        },
        sendCommand,
        setSearchQuery,
        searchNext,
        searchPrev,
        closeSearch,
        setTool,
        highlightSelection,
        setBrushColor,
        setShapeStrokeColor,
        setShapeFillColor,
        setShapeFillOpacity,
        setHighlightColor,
        setHighlightWidth,
        setEraserWidth,
        setBrushWidth,
        setFontSize,
        setFontFamily,
        clearCurrentPageAnnotations,
        getBookmarks,
        addBookmark,
        removeBookmark,
        togglePageBookmark,
      }),
      [
        saveAnnotations,
        saveFlattenedToOriginal,
        exportFlattenedPdfAs,
        exportFormPdfAs,
        printPdf,
        sendCommand,
        setSearchQuery,
        searchNext,
        searchPrev,
        closeSearch,
        setTool,
        highlightSelection,
        setBrushColor,
        setShapeStrokeColor,
        setShapeFillColor,
        setShapeFillOpacity,
        setHighlightColor,
        setHighlightWidth,
        setEraserWidth,
        setBrushWidth,
        setFontSize,
        setFontFamily,
        clearCurrentPageAnnotations,
        getBookmarks,
        addBookmark,
        removeBookmark,
        togglePageBookmark,
      ]
    );

    const displayError = sourceError || viewerError;

    return (
      <div
        data-pdf-editor="true"
        className="relative flex-1 w-full h-full flex flex-col overflow-hidden bg-transparent"
      >
        {/* Inko PDF Viewer Mount Container */}
        <div
          ref={containerRef}
          data-pdf-viewport="true"
          className="flex-1 w-full h-full overflow-hidden"
        />

        {/* File-preview styled Loading Overlay (Matches startup loader style) */}
        {(isLoadingSource || (!isPdfLoaded && !displayError)) && (
          <PageLoader
            className="absolute inset-0 z-10"
            title={displayFileName}
            description={[
              t("pdfEditor.pdfDocument"),
              fileSize != null ? formatBytes(fileSize) : null,
              t("common.loading"),
            ]
              .filter(Boolean)
              .join(" • ")}
          />
        )}

        {/* Luno-styled Error Fallback */}
        {displayError && (
          <div
            data-pdf-error-overlay="true"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-background/80 backdrop-blur-md p-6 select-none"
          >
            <div
              data-pdf-error-card="true"
              className="max-w-md w-full rounded-2xl border border-border bg-card p-5 text-center space-y-3.5 shadow-sm"
            >
              <div className="mx-auto h-11 w-11 rounded-xl bg-destructive/10 border border-destructive/20 flex items-center justify-center">
                <FileTextIcon className="h-6 w-6 text-destructive" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-foreground">{displayFileName}</h3>
                <p className="text-xs text-muted-foreground break-words">{displayError}</p>
              </div>
              {onOpenExternal && filePath && (
                <div className="pt-1 flex justify-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onOpenExternal}
                    className="gap-1.5 rounded-lg text-xs"
                  >
                    <ExternalLinkIcon className="h-3.5 w-3.5" />
                    {t("pdfEditor.openInExternalApp")}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
);
