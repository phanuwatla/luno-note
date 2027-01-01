export interface PdfJsPageViewport {
  width: number;
  height: number;
}

export interface PdfJsRenderTask {
  promise: Promise<void>;
  cancel: () => void;
}

export interface PdfJsTextItem {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

export interface PdfJsTextContent {
  items: PdfJsTextItem[];
}

export interface PdfJsOutlineItem {
  title?: string;
  items?: PdfJsOutlineItem[];
}

export interface PdfJsPageProxy {
  pageNumber: number;
  getViewport: (params: { scale: number; rotation?: number }) => PdfJsPageViewport;
  render: (params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfJsPageViewport;
  }) => PdfJsRenderTask;
  getTextContent?: () => Promise<PdfJsTextContent>;
}

export interface PdfJsDocumentProxy {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfJsPageProxy>;
  getMetadata?: () => Promise<{ info?: Record<string, unknown> } | null>;
  getOutline?: () => Promise<PdfJsOutlineItem[] | null>;
  destroy?: () => Promise<void>;
}

export interface PdfJsModule {
  GlobalWorkerOptions?: { workerSrc: string };
  getDocument: (src: {
    data?: Uint8Array | ArrayBuffer;
    url?: string;
    cMapUrl?: string;
    cMapPacked?: boolean;
    standardFontDataUrl?: string;
    verbosity?: number;
  }) => {
    promise: Promise<PdfJsDocumentProxy>;
    destroy?: () => Promise<void>;
  };
  VerbosityLevel?: { ERRORS?: number };
}

let pdfJsLoadPromise: Promise<PdfJsModule | null> | null = null;

function resolveInkoAssetUrl(relPath: string): string {
  if (typeof window === "undefined") return relPath;
  try {
    return new URL(relPath, window.location.href).href;
  } catch {
    return relPath;
  }
}

export function getPdfJsAssetConfig() {
  return {
    moduleUrl: resolveInkoAssetUrl("./inko-viewer/assets/pdfjs-Cr7MAVOZ.js"),
    workerUrl: resolveInkoAssetUrl("./inko-viewer/pdf.worker.mjs"),
    cMapUrl: resolveInkoAssetUrl("./inko-viewer/cmaps/"),
    standardFontDataUrl: resolveInkoAssetUrl("./inko-viewer/standard_fonts/"),
  };
}

/**
 * Lazily loads the bundled PDF.js runtime from `public/inko-viewer/` without
 * adding PDF.js bytes to the main bundle. Returns null cleanly when unavailable
 * (e.g. non-browser test runtimes).
 */
export async function loadPdfJsModule(): Promise<PdfJsModule | null> {
  if (typeof window === "undefined") return null;
  if (pdfJsLoadPromise) return pdfJsLoadPromise;

  pdfJsLoadPromise = (async () => {
    try {
      const { moduleUrl, workerUrl } = getPdfJsAssetConfig();
      const mod = (await import(/* @vite-ignore */ moduleUrl)) as PdfJsModule;
      if (!mod || typeof mod.getDocument !== "function") {
        pdfJsLoadPromise = null;
        return null;
      }
      if (mod.GlobalWorkerOptions && !mod.GlobalWorkerOptions.workerSrc) {
        mod.GlobalWorkerOptions.workerSrc = workerUrl;
      }
      return mod;
    } catch {
      pdfJsLoadPromise = null;
      return null;
    }
  })();

  return pdfJsLoadPromise;
}
