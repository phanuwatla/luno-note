import React, { useEffect, useMemo, useRef, useState } from "react";
import { Frown, Globe, RotateCw, ExternalLink, Pencil } from "@/components/shared/AppIcon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CanvasCardZoomButton } from "./CanvasCardZoomButton";
import { getFaviconCandidates } from "@/lib/faviconUtils";
import { sanitizeCanvasLinkUrl } from "@/lib/canvas/canvasSchema";
import { isSensitiveWebUrl, openExternalUrl } from "@/lib/urlUtils";
import { computeResponsiveWebScale } from "@/lib/canvas/canvasGeometry";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon } from "@/lib/iconPacks";

interface ElectronWebviewElement extends HTMLElement {
  src: string;
  loadURL?: (url: string) => Promise<void> | void;
  reload?: () => void;
  stop?: () => void;
  setZoomFactor?: (factor: number) => void;
}

interface CanvasWebPreviewProps {
  url: string;
  title?: string;
  zoom: number;
  cardWidth?: number;
  cardHeight?: number;
  shapeRadiusClass?: string;
  isSelected: boolean;
  disablePointerEvents?: boolean;
  onHeaderPointerDown?: (e: React.PointerEvent) => void;
  onZoomToNode?: () => void;
  onEditLink?: () => void;
  onOpenWebUrl?: (url: string, title?: string) => void;
}

function WebFavicon({ url }: { url: string }) {
  const [idx, setIdx] = useState(0);
  const candidates = useMemo(() => getFaviconCandidates(url), [url]);
  const src = candidates[idx];

  useEffect(() => {
    setIdx(0);
  }, [url]);

  if (!src) {
    return <Globe className="h-4 w-4 shrink-0 text-primary" />;
  }

  return (
    <img
      src={src}
      alt=""
      draggable={false}
      onError={() => setIdx((p) => p + 1)}
      className="h-4 w-4 shrink-0 rounded-sm object-contain"
    />
  );
}

/**
 * Embedded live web preview for Canvas link cards.
 * Uses Electron `<webview partition="persist:luno_webviewer">` inside desktop runtime
 * and a sandboxed `<iframe>` fallback in browser environments, scaling responsively
 * to the card dimensions as it is resized with floating header controls matching other cards.
 */
export const CanvasWebPreview = React.memo(function CanvasWebPreview({
  url,
  title,
  zoom,
  cardWidth,
  cardHeight,
  shapeRadiusClass = "rounded-xl",
  isSelected,
  disablePointerEvents = false,
  onHeaderPointerDown,
  onZoomToNode,
  onEditLink,
  onOpenWebUrl,
}: CanvasWebPreviewProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const pack = settings.iconPack || "lucide";
  const ExtLinkIcon = getToolbarIcon("externalLink", pack, ExternalLink);
  const PencilIcon = getToolbarIcon("pencil", pack, Pencil);

  const safeUrl = useMemo(() => sanitizeCanvasLinkUrl(url), [url]);
  const isHttpPreviewUrl = useMemo(() => /^https?:\/\//i.test(safeUrl), [safeUrl]);
  const isElectron = Boolean(typeof window !== "undefined" && window.electronAPI?.isElectron);
  const isSensitive = useMemo(() => (safeUrl ? isSensitiveWebUrl(safeUrl) : false), [safeUrl]);

  const webviewRef = useRef<ElectronWebviewElement | null>(null);
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const [liveTitle, setLiveTitle] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [measuredSize, setMeasuredSize] = useState<{ width: number; height: number }>(() => ({
    width: cardWidth && cardWidth > 0 ? cardWidth : 0,
    height: cardHeight && cardHeight > 0 ? cardHeight : 0,
  }));

  useEffect(() => {
    const el = viewportContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const updateSize = (w: number, h: number) => {
      if (w > 0 || h > 0) {
        setMeasuredSize((prev) =>
          Math.abs(prev.width - w) < 1 && Math.abs(prev.height - h) < 1
            ? prev
            : { width: w, height: h }
        );
      }
    };

    const rect = el.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      updateSize(el.clientWidth || rect.width, el.clientHeight || rect.height);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      updateSize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [zoom, safeUrl, isSensitive, loadError]);

  const effectiveWidth =
    cardWidth && cardWidth > 0 ? cardWidth : measuredSize.width;
  const effectiveHeight =
    cardHeight && cardHeight > 0 ? cardHeight : measuredSize.height;
  const responsiveScale = useMemo(
    () => computeResponsiveWebScale(effectiveWidth, effectiveHeight),
    [effectiveWidth, effectiveHeight]
  );
  const responsiveScaleRef = useRef<number>(responsiveScale);
  responsiveScaleRef.current = responsiveScale;

  useEffect(() => {
    setLiveTitle("");
    setLoadError(null);
  }, [safeUrl]);

  const syncWebviewLayoutAndZoom = (
    webview: ElectronWebviewElement | null,
    scale: number
  ) => {
    if (!webview) return;
    try {
      webview.setZoomFactor?.(scale);
    } catch {
      /* ignore webview not attached yet */
    }
    try {
      const shadowIframe = (webview as unknown as { shadowRoot?: ShadowRoot | null })
        .shadowRoot?.querySelector("iframe");
      if (shadowIframe) {
        shadowIframe.style.width = "100%";
        shadowIframe.style.height = "100%";
      }
    } catch {
      /* ignore if shadow root is unavailable */
    }
  };

  // Apply updated responsive zoom smoothly when the card is resized without rebinding listeners
  useEffect(() => {
    const webview = webviewRef.current;
    if (!isElectron || !webview || !safeUrl || isSensitive || zoom < 0.25) return;
    syncWebviewLayoutAndZoom(webview, responsiveScale);
  }, [responsiveScale, isElectron, safeUrl, isSensitive, zoom]);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!isElectron || !webview || !safeUrl || isSensitive || zoom < 0.25) return;

    const applyZoom = () => {
      syncWebviewLayoutAndZoom(webview, responsiveScaleRef.current);
    };

    const onStartLoading = () => {
      setIsLoading(true);
      setLoadError(null);
      applyZoom();
    };

    const onStopLoading = () => {
      setIsLoading(false);
      applyZoom();
    };

    const onDomReady = () => {
      applyZoom();
    };

    const onPageTitleUpdated = (e: Event) => {
      const nextTitle = (e as CustomEvent & { title?: string }).title;
      if (nextTitle) setLiveTitle(nextTitle);
    };

    const onFailLoad = (e: Event) => {
      const failEvent = e as Event & { errorCode?: number; errorDescription?: string };
      if (failEvent.errorCode !== -3) {
        setLoadError(failEvent.errorDescription || t("webViewer.siteCantBeReached"));
        setIsLoading(false);
      }
    };

    const onWillNavigate = (e: Event) => {
      const navUrl = (e as Event & { url?: string }).url;
      if (navUrl && isSensitiveWebUrl(navUrl)) {
        try {
          webview.stop?.();
        } catch {
          /* ignore */
        }
        openExternalUrl(navUrl);
      }
    };

    const onNewWindow = (e: Event) => {
      const targetUrl = (e as Event & { url?: string }).url;
      if (!targetUrl) return;
      if (isSensitiveWebUrl(targetUrl)) {
        openExternalUrl(targetUrl);
      } else if (onOpenWebUrl) {
        onOpenWebUrl(targetUrl);
      }
    };

    webview.addEventListener("did-attach", onDomReady);
    webview.addEventListener("did-start-loading", onStartLoading);
    webview.addEventListener("did-stop-loading", onStopLoading);
    webview.addEventListener("dom-ready", onDomReady);
    webview.addEventListener("did-finish-load", onDomReady);
    webview.addEventListener("did-navigate", onDomReady);
    webview.addEventListener("did-navigate-in-page", onDomReady);
    webview.addEventListener("did-frame-finish-load", onDomReady);
    webview.addEventListener("page-title-updated", onPageTitleUpdated);
    webview.addEventListener("did-fail-load", onFailLoad);
    webview.addEventListener("will-navigate", onWillNavigate);
    webview.addEventListener("new-window", onNewWindow);

    return () => {
      webview.removeEventListener("did-attach", onDomReady);
      webview.removeEventListener("did-start-loading", onStartLoading);
      webview.removeEventListener("did-stop-loading", onStopLoading);
      webview.removeEventListener("dom-ready", onDomReady);
      webview.removeEventListener("did-finish-load", onDomReady);
      webview.removeEventListener("did-navigate", onDomReady);
      webview.removeEventListener("did-navigate-in-page", onDomReady);
      webview.removeEventListener("did-frame-finish-load", onDomReady);
      webview.removeEventListener("page-title-updated", onPageTitleUpdated);
      webview.removeEventListener("did-fail-load", onFailLoad);
      webview.removeEventListener("will-navigate", onWillNavigate);
      webview.removeEventListener("new-window", onNewWindow);
    };
  }, [isElectron, safeUrl, isSensitive, zoom, reloadNonce, onOpenWebUrl, t]);

  const handleReload = (e: React.MouseEvent) => {
    e.stopPropagation();
    setLoadError(null);
    if (isElectron && webviewRef.current) {
      try {
        webviewRef.current.reload?.();
        return;
      } catch {
        /* fallback to remount */
      }
    }
    setReloadNonce((n) => n + 1);
  };

  const displayTitle = title || liveTitle || url;
  const showQuickActions =
    Boolean(onZoomToNode) ||
    Boolean(onEditLink) ||
    (safeUrl && isHttpPreviewUrl && !isSensitive && zoom >= 0.25) ||
    Boolean(onOpenWebUrl);

  return (
    <div
      style={{ fontFamily: "var(--app-font-family, inherit)" }}
      className="relative h-full w-full"
    >
      {/* Floating webpage label above top-left border (matches other Canvas cards) */}
      {zoom >= 0.25 && (
        <div
          onPointerDown={(e) => {
            onHeaderPointerDown?.(e);
          }}
          onDoubleClick={(e) => {
            if (!onEditLink) return;
            e.stopPropagation();
            onEditLink();
          }}
          className="absolute bottom-full left-0 z-[4] mb-1.5 flex max-w-[calc(100%-7.5rem)] items-center gap-1.5 select-none cursor-grab active:cursor-grabbing"
        >
          <WebFavicon url={url} />
          <span className="truncate text-sm font-medium text-muted-foreground/85 transition-colors group-hover/card:text-foreground">
            {displayTitle}
          </span>
        </div>
      )}

      {/* Hover / selected quick actions floating above top-right border */}
      {zoom >= 0.25 && showQuickActions && (
        <div
          className={`absolute bottom-full right-0 z-[7] flex items-center gap-0.5 pb-1.5 transition-opacity duration-150 ${
            isSelected
              ? "opacity-100"
              : "opacity-0 pointer-events-none group-hover/card:opacity-100 group-hover/card:pointer-events-auto"
          }`}
        >
          <div
            data-canvas-card-actions="true"
            className="flex items-center gap-0.5 rounded-lg border border-border/70 bg-card/95 p-0.5 shadow-sm backdrop-blur-sm"
          >
            {onZoomToNode && (
              <CanvasCardZoomButton label={t("canvas.zoomToSelection")} onClick={onZoomToNode} />
            )}

            {onEditLink && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditLink();
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label={t("canvas.editLinkTitle")}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    <PencilIcon className="h-3 w-3" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>{t("canvas.editLinkTitle")}</TooltipContent>
              </Tooltip>
            )}

            {safeUrl && isHttpPreviewUrl && !isSensitive && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handleReload}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label={t("webViewer.reload")}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    <RotateCw className={`h-3 w-3 ${isLoading ? "animate-spin" : ""}`} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>{t("webViewer.reload")}</TooltipContent>
              </Tooltip>
            )}

            {onOpenWebUrl && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenWebUrl(url, displayTitle);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label={t("canvas.openWebLink")}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    <ExtLinkIcon className="h-3 w-3" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>{t("canvas.openWebLink")}</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      )}

      {/* Edge-to-edge clipped webpage viewport inside card frame */}
      <div className={`relative flex h-full w-full flex-col overflow-hidden ${shapeRadiusClass}`}>
        {isLoading && (
          <div className="pointer-events-none absolute left-0 right-0 top-0 z-10 h-[2px] overflow-hidden bg-muted/30">
            <div className="h-full w-1/2 animate-pulse bg-primary" />
          </div>
        )}

      {/* Embedded Web Viewport */}
      {zoom < 0.25 || !safeUrl || !isHttpPreviewUrl || isSensitive ? (
        <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-2 p-4 text-center">
          <WebFavicon url={url} />
          <span className="max-w-full truncate text-[11px] text-muted-foreground">{url}</span>
          {(isSensitive || !isHttpPreviewUrl) && safeUrl && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openExternalUrl(safeUrl);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-muted/50 px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <ExtLinkIcon className="h-3 w-3" />
              <span>{t("webViewer.openInExternalBrowserBtn")}</span>
            </button>
          )}
        </div>
      ) : loadError ? (
        <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-2 p-4 text-center">
          <Frown className="h-6 w-6 text-muted-foreground/75" />
          <p className="text-xs font-medium text-foreground">{t("webViewer.siteCantBeReached")}</p>
          <p className="max-w-full truncate text-[11px] text-muted-foreground">{loadError}</p>
          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={handleReload}
              onPointerDown={(e) => e.stopPropagation()}
              className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer"
            >
              {t("webViewer.retry")}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openExternalUrl(safeUrl);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="rounded-lg border border-border/70 px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              {t("webViewer.openInExternalBrowserBtn")}
            </button>
          </div>
        </div>
      ) : (() => {
        const blockPreviewPointerEvents = !isSelected || disablePointerEvents;
        return (
          <div
            ref={viewportContainerRef}
            data-responsive-scale={responsiveScale.toFixed(3)}
            onPointerDown={(e) => {
              if (!blockPreviewPointerEvents) e.stopPropagation();
            }}
            className={`relative flex flex-1 min-h-0 h-full w-full flex-col overflow-hidden bg-white ${
              blockPreviewPointerEvents ? "pointer-events-none" : ""
            }`}
          >
            {isElectron ? (
              <webview
                key={`${safeUrl}:${reloadNonce}`}
                ref={webviewRef}
                src={safeUrl}
                partition="persist:luno_webviewer"
                allowpopups={true}
                webpreferences="contextIsolation=yes,lunoCanvasPreview=1"
                className={`w-full h-full flex-1 border-0 bg-white ${
                  blockPreviewPointerEvents ? "pointer-events-none" : ""
                }`}
                style={{
                  display: "flex",
                  width: "100%",
                  height: "100%",
                  pointerEvents: blockPreviewPointerEvents ? "none" : undefined,
                }}
              />
            ) : (
              <div
                className={`h-full w-full overflow-hidden bg-white ${
                  blockPreviewPointerEvents ? "pointer-events-none" : ""
                }`}
                style={
                  responsiveScale < 0.999
                    ? {
                        width: `${(100 / responsiveScale).toFixed(4)}%`,
                        height: `${(100 / responsiveScale).toFixed(4)}%`,
                        transform: `scale(${responsiveScale})`,
                        transformOrigin: "top left",
                      }
                    : undefined
                }
              >
                <iframe
                  key={`${safeUrl}:${reloadNonce}`}
                  src={safeUrl}
                  title={displayTitle}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
                  referrerPolicy="no-referrer"
                  className={`block h-full w-full border-0 bg-white ${
                    blockPreviewPointerEvents ? "pointer-events-none" : ""
                  }`}
                />
              </div>
            )}
          </div>
        );
      })()}
      </div>
    </div>
  );
});
