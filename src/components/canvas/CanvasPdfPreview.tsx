import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "@/components/shared/AppIcon";
import type { Note } from "@/hooks/useNotes";
import { NoteIcon } from "@/components/shared/NoteIcon";
import { formatFileSize } from "@/lib/fileIconUtils";
import { getPdfJsAssetConfig, loadPdfJsModule, type PdfJsDocumentProxy } from "@/lib/pdfJsLoader";
import { useTranslation } from "@/hooks/useTranslation";

interface CanvasPdfPreviewProps {
  data: Uint8Array | null;
  fileName: string;
  fileSize?: number | null;
  formatLabel: string;
  note?: Note;
  isLoading?: boolean;
  /** Compact inline card preview vs full-size reader inside Lightbox */
  compact?: boolean;
}

interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  aspectRatio: number;
}

export const CanvasPdfPreview: React.FC<CanvasPdfPreviewProps> = ({
  data,
  fileName,
  fileSize,
  formatLabel,
  note,
  isLoading = false,
  compact = true,
}) => {
  const { t } = useTranslation();
  const [pages, setPages] = useState<RenderedPdfPage[]>([]);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [pageLimit, setPageLimit] = useState<number>(compact ? 4 : 12);
  const [renderFailed, setRenderFailed] = useState<boolean>(false);
  const [renderingPages, setRenderingPages] = useState<boolean>(false);
  const pdfDocRef = useRef<PdfJsDocumentProxy | null>(null);

  useEffect(() => {
    setPageLimit(compact ? 4 : 12);
  }, [compact, data]);

  useEffect(() => {
    setRenderFailed(false);
    setPages([]);
    setTotalPages(0);

    if (!data || data.byteLength === 0) return;

    let cancelled = false;
    setRenderingPages(true);

    const loadAndRender = async () => {
      try {
        const pdfjs = await loadPdfJsModule();
        if (!pdfjs) {
          if (!cancelled) {
            setRenderFailed(true);
            setRenderingPages(false);
          }
          return;
        }

        const { cMapUrl, standardFontDataUrl } = getPdfJsAssetConfig();
        const loadingTask = pdfjs.getDocument({
          data: data.slice(),
          cMapUrl,
          cMapPacked: true,
          standardFontDataUrl,
          verbosity: pdfjs.VerbosityLevel?.ERRORS ?? 0,
        });

        const doc = await loadingTask.promise;
        if (cancelled) {
          void doc.destroy?.();
          return;
        }

        if (pdfDocRef.current && pdfDocRef.current !== doc) {
          void pdfDocRef.current.destroy?.();
        }
        pdfDocRef.current = doc;
        setTotalPages(doc.numPages);

        const targetCount = Math.min(doc.numPages, pageLimit);
        const renderScale = compact ? 1.25 : 1.75;
        const rendered: RenderedPdfPage[] = [];

        for (let p = 1; p <= targetCount; p++) {
          if (cancelled) break;
          const page = await doc.getPage(p);
          const viewport = page.getViewport({ scale: renderScale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            if (!cancelled) setRenderFailed(true);
            return;
          }
          await page.render({ canvasContext: ctx, viewport }).promise;
          if (cancelled) break;
          rendered.push({
            pageNumber: p,
            dataUrl: canvas.toDataURL("image/png"),
            aspectRatio: viewport.width / Math.max(1, viewport.height),
          });
        }

        if (!cancelled) {
          if (rendered.length === 0 && doc.numPages > 0) {
            setRenderFailed(true);
          } else {
            setPages(rendered);
          }
          setRenderingPages(false);
        }
      } catch {
        if (!cancelled) {
          setRenderFailed(true);
          setRenderingPages(false);
        }
      }
    };

    void loadAndRender();

    return () => {
      cancelled = true;
    };
  }, [data, pageLimit, compact]);

  useEffect(() => {
    return () => {
      if (pdfDocRef.current) {
        void pdfDocRef.current.destroy?.();
        pdfDocRef.current = null;
      }
    };
  }, []);

  const formattedSize = useMemo(
    () => (fileSize != null ? formatFileSize(fileSize) : ""),
    [fileSize]
  );

  // Loading state while fetching PDF bytes
  if (isLoading || (renderingPages && pages.length === 0 && !renderFailed)) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-xl bg-muted/25 px-3 text-center text-muted-foreground">
        {note && <NoteIcon note={note} className="h-7 w-7 opacity-75 animate-pulse" alwaysShow />}
        <span className="max-w-full truncate text-[11px] font-medium">{fileName}</span>
        <span className="text-[10px] opacity-75">{formatLabel}</span>
      </div>
    );
  }

  // Fallback card matching Editor's binary/PDF identity when PDF canvas cannot render
  if (renderFailed || !data || pages.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-xl bg-muted/25 px-3 text-center text-muted-foreground">
        {note && <NoteIcon note={note} className="h-9 w-9 opacity-80" alwaysShow />}
        <span className="max-w-full truncate text-xs font-semibold text-foreground">{fileName}</span>
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span>{formatLabel}</span>
          {formattedSize && (
            <>
              <span>•</span>
              <span>{formattedSize}</span>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-xl bg-muted/30">
      <div
        data-canvas-scrollable="true"
        className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden ${
          compact ? "p-1.5 space-y-2" : "p-3 sm:p-4 space-y-3"
        }`}
      >
        {pages.map((p) => (
          <div
            key={p.pageNumber}
            className="mx-auto w-full overflow-hidden rounded-md border border-border/50 bg-white shadow-sm"
            style={{ maxWidth: compact ? "100%" : "820px" }}
          >
            <img
              src={p.dataUrl}
              alt={`${fileName} - ${p.pageNumber}`}
              className="block w-full h-auto select-none"
              draggable={false}
            />
          </div>
        ))}

        {totalPages > pages.length && (
          <div className="flex justify-center pb-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPageLimit((prev) => Math.min(totalPages, prev + (compact ? 4 : 8)));
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-card px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm hover:bg-muted transition-colors cursor-pointer"
            >
              <ChevronDown className="h-3 w-3" />
              <span>{t("canvas.loadMorePages", { loaded: pages.length, total: totalPages })}</span>
            </button>
          </div>
        )}
      </div>

      {totalPages > 0 && (
        <div className="pointer-events-none absolute bottom-1.5 right-2 rounded-full border border-border/60 bg-background/85 px-2 py-0.5 text-[10px] font-medium text-muted-foreground shadow-sm backdrop-blur-sm tabular-nums">
          {t("canvas.pdfPagesCount", { shown: pages.length, total: totalPages })}
        </div>
      )}
    </div>
  );
};
