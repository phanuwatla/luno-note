import { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  X,
  Lock,
  Globe,
  ExternalLink,
  Copy,
  Check,
  Home,
  FilePlus2,
  Frown,
  OctagonX,
  FileCode,
  MoreVertical,
  Info,
} from "@/components/shared/AppIcon";
import { AnimatePresence } from "framer-motion";
import BrowserRightPanel from "@/components/BrowserRightPanel";
import { addBrowserHistory } from "@/lib/browserStorage";
import { registerBrowserView } from "@/lib/lunoBrowserBridge";
import { resolveFaviconUrl, getFaviconCandidates } from "@/lib/faviconUtils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/useTranslation";
import { copyToClipboard } from "@/lib/clipboardUtils";
import type { Note } from "@/hooks/useNotes";
import { NoteIcon as SharedNoteIcon } from "@/components/shared/NoteIcon";
import { renderCustomIcon, getToolbarIcon } from "@/lib/iconPacks";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { getNoteDisplayName } from "@/lib/fileIconUtils";
import {
  isGoogleUnsupportedBrowserUrl,
  isSensitiveWebUrl,
  openExternalUrl,
} from "@/lib/urlUtils";

function NoteFileIcon({ note, className = "h-4 w-4" }: { note: Note; className?: string }) {
  return <SharedNoteIcon note={note} className={className} alwaysShow />;
}

export function getFriendlyDisplayUrl(rawUrl: string, title?: string, customDisplayUrl?: string): string {
  if (!rawUrl) return "";
  if (customDisplayUrl && (rawUrl.startsWith("data:") || rawUrl.startsWith("blob:") || rawUrl.startsWith("file:"))) {
    if (customDisplayUrl.startsWith("file:///") || customDisplayUrl.startsWith("http://") || customDisplayUrl.startsWith("https://")) {
      return customDisplayUrl;
    }
    const clean = customDisplayUrl.replace(/^[/\\]+/, "").replace(/\\/g, "/");
    return `file:///${clean}`;
  }
  if (rawUrl.startsWith("file:")) {
    return rawUrl;
  }
  if (rawUrl.startsWith("data:text/html") || rawUrl.startsWith("data:")) {
    const safeTitle = (title || "index.html").trim();
    const fileName = safeTitle.endsWith(".html") || safeTitle.endsWith(".htm") ? safeTitle : `${safeTitle}.html`;
    const clean = fileName.replace(/^[/\\]+/, "").replace(/\\/g, "/");
    return customDisplayUrl || `file:///${clean}`;
  }
  if (rawUrl.startsWith("blob:")) {
    const safeTitle = (title || "preview.html").trim();
    const clean = safeTitle.replace(/^[/\\]+/, "").replace(/\\/g, "/");
    return customDisplayUrl || `file:///${clean}`;
  }
  if (rawUrl.includes("luno-preview")) {
    const safeTitle = (title || "preview.html").trim();
    const clean = safeTitle.replace(/^[/\\]+/, "").replace(/\\/g, "/");
    return customDisplayUrl || `file:///${clean}`;
  }
  return rawUrl;
}

function getHostFromUrl(url: string, title?: string): string {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("blob:") || url.includes("luno-preview")) {
    return title ? `${title}.html` : "Local Preview";
  }
  try {
    const formatted = url.startsWith("http") ? url : `https://${url}`;
    const parsed = new URL(formatted);
    return parsed.hostname || url;
  } catch {
    return url;
  }
}



interface WebViewerViewProps {
  tabId?: string;
  initialUrl: string;
  title?: string;
  displayUrl?: string;
  filePath?: string;
  onUrlChange?: (url: string) => void;
  onTitleChange?: (title: string) => void;
  onFaviconChange?: (faviconUrl: string) => void;
  onInsertToActiveNote?: (url: string, title?: string, targetNoteId?: string) => void;
  activeNotes?: Note[];
  onClose?: () => void;
  onSplit?: () => void;
  isSplit?: boolean;
}

export default function WebViewerView({
  tabId,
  initialUrl,
  title,
  displayUrl,
  filePath,
  onUrlChange,
  onTitleChange,
  onFaviconChange,
  onInsertToActiveNote,
  activeNotes = [],
  onClose,
  onSplit,
  isSplit = false,
}: WebViewerViewProps) {
  const { t } = useTranslation();
  const appSettings = useAppSettingsSafe();
  const settings = appSettings?.settings;
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(initialUrl || "https://www.google.com");
  const [inputUrl, setInputUrl] = useState(() => getFriendlyDisplayUrl(initialUrl || "https://www.google.com", title, displayUrl));
  const [pageTitle, setPageTitle] = useState(title || "");
  const [isLoading, setIsLoading] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [hasCopied, setHasCopied] = useState(false);
  const [hasInserted, setHasInserted] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState(0);
  const [showProgress, setShowProgress] = useState(false);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(false);
  const [zoomFactor, setZoomFactor] = useState(0.9);
  const [pageFavicon, setPageFavicon] = useState<string | undefined>(undefined);

  const isElectron = Boolean(window.electronAPI?.isElectron);
  const webviewRef = useRef<any>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const initialSrcRef = useRef(initialUrl || "https://www.google.com");
  const currentUrlRef = useRef(initialUrl || "https://www.google.com");
  const zoomFactorRef = useRef(zoomFactor);
  zoomFactorRef.current = zoomFactor;

  // Run progress once from left to right on page load
  useEffect(() => {
    let timer1: NodeJS.Timeout;
    let timer2: NodeJS.Timeout;
    let timer3: NodeJS.Timeout;
    let timer4: NodeJS.Timeout;
    let hideTimer: NodeJS.Timeout;

    if (isLoading) {
      setShowProgress(true);
      setProgressPercent(15);

      timer1 = setTimeout(() => setProgressPercent(45), 100);
      timer2 = setTimeout(() => setProgressPercent(75), 350);
      timer3 = setTimeout(() => setProgressPercent(88), 700);
      timer4 = setTimeout(() => setProgressPercent(96), 1400);
    } else {
      setProgressPercent(100);
      hideTimer = setTimeout(() => {
        setShowProgress(false);
        setProgressPercent(0);
      }, 250);
    }

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(timer4);
      clearTimeout(hideTimer);
    };
  }, [isLoading]);

  // Sync initial URL if it changes from external props
  useEffect(() => {
    if (initialUrl && initialUrl !== currentUrlRef.current) {
      currentUrlRef.current = initialUrl;
      setCurrentUrl(initialUrl);
      setInputUrl(getFriendlyDisplayUrl(initialUrl, title, displayUrl));
      setLoadError(null);
      if (isElectron && webviewRef.current) {
        try {
          webviewRef.current.loadURL(initialUrl);
        } catch (err) {
          console.warn("Failed loading URL in webview:", err);
        }
      }
    }
  }, [initialUrl, title, displayUrl, isElectron]);

  const isLocalPreview =
    currentUrl.startsWith("data:") ||
    currentUrl.startsWith("blob:") ||
    currentUrl.startsWith("file:") ||
    currentUrl.includes("luno-preview") ||
    Boolean(filePath) ||
    Boolean(displayUrl && (displayUrl.startsWith("file:") || displayUrl.includes("luno-preview") || displayUrl.endsWith(".html") || displayUrl.endsWith(".htm")));

  // Keep inputUrl in sync if title or displayUrl updates for local preview
  useEffect(() => {
    if (isLocalPreview && document.activeElement !== inputRef.current) {
      setInputUrl(getFriendlyDisplayUrl(currentUrl, title || pageTitle, displayUrl));
    }
  }, [title, displayUrl, isLocalPreview, currentUrl, pageTitle]);

  const normalizeUrl = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return "https://www.google.com";

    // Block script schemes
    if (/^(javascript|vbscript):/i.test(trimmed)) {
      return "about:blank";
    }

    // Allow http(s), or data:/blob:/file: only for local preview tabs
    if (/^https?:/i.test(trimmed)) {
      return trimmed;
    }
    if (/^(data|blob|file):/i.test(trimmed) && isLocalPreview) {
      return trimmed;
    }

    // If it looks like a domain name (e.g. github.com, docs.google.com, localhost:3000)
    if (/^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/i.test(trimmed) || /^localhost(:\d+)?(\/.*)?$/i.test(trimmed)) {
      return `https://${trimmed}`;
    }

    // Otherwise, treat as a Google search query
    return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
  };

  const handleNavigate = (targetUrl: string) => {
    const validUrl = normalizeUrl(targetUrl);
    if (isSensitiveWebUrl(validUrl)) {
      openExternalUrl(validUrl);
      toast({
        title: t("webViewer.openedInExternalBrowser"),
        description: t("webViewer.thisServiceRequiresSystemLevel"),
      });
      return;
    }
    currentUrlRef.current = validUrl;
    setCurrentUrl(validUrl);
    setInputUrl(getFriendlyDisplayUrl(validUrl, title || pageTitle, displayUrl));
    setLoadError(null);
    onUrlChange?.(validUrl);

    if (isElectron && webviewRef.current) {
      try {
        webviewRef.current.loadURL(validUrl);
      } catch (err) {
        console.warn("Failed loading URL in webview:", err);
      }
    }
  };

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputUrl.trim();
    if (
      trimmed.startsWith("preview://") ||
      trimmed === "preview:" ||
      (displayUrl && trimmed === displayUrl) ||
      (isLocalPreview && trimmed === displayUrl) ||
      (isLocalPreview &&
        (trimmed.endsWith(".html") || trimmed.endsWith(".htm")) &&
        !trimmed.startsWith("http://") &&
        !trimmed.startsWith("https://") &&
        trimmed.replace(/^file:\/\/\/?/, "") === (displayUrl || "").replace(/^file:\/\/\/?/, ""))
    ) {
      handleReloadOrStop();
      return;
    }
    handleNavigate(trimmed);
  };

  const handleReloadOrStop = () => {
    if (isElectron && webviewRef.current) {
      try {
        if (isLoading) {
          webviewRef.current.stop();
        } else {
          webviewRef.current.reload();
        }
      } catch (err) {
        console.warn("Error controlling webview reload/stop:", err);
      }
    } else if (iframeRef.current) {
      try {
        iframeRef.current.src = currentUrl;
      } catch {
        /* ignore */
      }
    }
  };

  useEffect(() => {
    const handleReloadEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId?: string }>;
      const targetId = customEvent.detail?.tabId;
      if (!targetId || targetId === tabId) {
        handleReloadOrStop();
      }
    };
    window.addEventListener("luno:reload-web-tab", handleReloadEvent);
    return () => {
      window.removeEventListener("luno:reload-web-tab", handleReloadEvent);
    };
  }, [tabId, isLoading, currentUrl]);

  const handleHardReload = () => {
    if (isElectron && webviewRef.current) {
      try {
        if (typeof webviewRef.current.reloadIgnoringCache === "function") {
          webviewRef.current.reloadIgnoringCache();
        } else {
          webviewRef.current.reload();
        }
      } catch (err) {
        console.warn("Error hard reloading webview:", err);
      }
    } else if (iframeRef.current) {
      iframeRef.current.src = currentUrl;
    }
  };

  const handleSetZoom = (factor: number) => {
    setZoomFactor(factor);
    if (isElectron && webviewRef.current) {
      try {
        webviewRef.current.setZoomFactor(factor);
      } catch { /* ignore */ }
    } else if (iframeRef.current) {
      iframeRef.current.style.zoom = String(factor);
    }
  };

  const handleGoBack = () => {
    if (isElectron && webviewRef.current) {
      try {
        if (webviewRef.current.canGoBack()) {
          webviewRef.current.goBack();
        }
      } catch (err) {
        console.warn("Error navigating back in webview:", err);
      }
    }
  };

  const handleGoForward = () => {
    if (isElectron && webviewRef.current) {
      try {
        if (webviewRef.current.canGoForward()) {
          webviewRef.current.goForward();
        }
      } catch (err) {
        console.warn("Error navigating forward in webview:", err);
      }
    }
  };

  const handleGoHome = () => {
    handleNavigate("https://www.google.com");
  };

  const handleClearInput = () => {
    setInputUrl("");
    inputRef.current?.focus();
  };

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    const urlToCopy = isLocalPreview
      ? getFriendlyDisplayUrl(currentUrl, title || pageTitle, displayUrl)
      : currentUrl;
    try {
      await copyToClipboard(urlToCopy);
      setHasCopied(true);
      setTimeout(() => setHasCopied(false), 2000);
      toast({
        title: t("webViewer.copyUrl"),
        description: t("webViewer.urlCopied"),
      });
    } catch (err) {
      console.warn("Failed to copy URL:", err);
      toast({
        title: t("webViewer.copyUrl"),
        description: urlToCopy,
      });
    }
  };

  const handleOpenExternal = async () => {
    if (!currentUrl) return;
    let target = filePath
      ? filePath.trim()
      : currentUrl.startsWith("data:")
      ? currentUrl.trim()
      : (displayUrl && (displayUrl.startsWith("file:") || /^[a-zA-Z]:[/\\]/.test(displayUrl)))
      ? displayUrl.trim()
      : currentUrl.trim();
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target) && !/^[a-zA-Z]:[/\\]/.test(target)) {
      target = "https://" + target;
    }
    const electronAPI = (window as unknown as { electronAPI?: { openExternal?: (u: string) => Promise<boolean> } })?.electronAPI;
    if (electronAPI?.openExternal) {
      await electronAPI.openExternal(target);
    } else {
      const webTarget = /^[a-zA-Z]:[/\\]/.test(target)
        ? `file:///${target.replace(/\\/g, "/")}`
        : target;
      window.open(webTarget, "_blank", "noopener,noreferrer");
    }
    toast({
      title: t("webViewer.openExternal"),
      description: t("webViewer.openedInBrowser"),
    });
  };

  const hasMultipleNotes = (activeNotes?.length ?? 0) > 1;
  const hasSingleNote = (activeNotes?.length ?? 0) === 1;
  const hasNoNotes = (activeNotes?.length ?? 0) === 0;

  const handleInsertToNote = (targetNoteId?: string) => {
    if (hasNoNotes) {
      toast({
        title: t("webViewer.insertToNote"),
        description: t("webViewer.noActiveNotes"),
        variant: "destructive",
      });
      return;
    }

    if (onInsertToActiveNote) {
      const linkUrl = isLocalPreview
        ? getFriendlyDisplayUrl(currentUrl, title || pageTitle, displayUrl)
        : currentUrl;
      const targetId = targetNoteId || (hasSingleNote ? activeNotes[0]?.id : undefined);
      onInsertToActiveNote(linkUrl, pageTitle || title || undefined, targetId);
      setHasInserted(true);
      setTimeout(() => setHasInserted(false), 2000);
    }
  };

  const onUrlChangeRef = useRef(onUrlChange);
  onUrlChangeRef.current = onUrlChange;
  const onTitleChangeRef = useRef(onTitleChange);
  onTitleChangeRef.current = onTitleChange;
  const onFaviconChangeRef = useRef(onFaviconChange);
  onFaviconChangeRef.current = onFaviconChange;
  const titleRef = useRef(title);
  titleRef.current = title;
  const pageTitleRef = useRef(pageTitle);
  pageTitleRef.current = pageTitle;
  const displayUrlRef = useRef(displayUrl);
  displayUrlRef.current = displayUrl;
  const navigateRef = useRef(handleNavigate);
  navigateRef.current = handleNavigate;
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = tabId || `web-mounted-${initialSrcRef.current}`;
    return registerBrowserView({
      tabId: id,
      scope: isSplit ? "split" : "main",
      isElectron,
      getWebview: () => webviewRef.current,
      getContainer: () => containerRef.current,
      getUrl: () => currentUrlRef.current,
      getTitle: () => pageTitleRef.current || titleRef.current || "",
      navigate: (targetUrl: string) => navigateRef.current(targetUrl),
    });
  }, [tabId, isSplit, isElectron]);

  // Electron <webview> event binding
  useEffect(() => {
    const webview = webviewRef.current;
    if (!isElectron || !webview) return;

    let timer1: NodeJS.Timeout | null = null;
    let timer2: NodeJS.Timeout | null = null;

    const applyZoom = () => {
      try {
        if (typeof webview.setZoomFactor === "function") {
          webview.setZoomFactor(zoomFactorRef.current);
        }
      } catch {
        /* ignore */
      }
    };

    const checkDomFavicon = async () => {
      try {
        if (typeof webview.executeJavaScript === "function") {
          const icon = await webview.executeJavaScript(`(() => {
            const selectors = [
              'link[rel="icon"][sizes="32x32"]',
              'link[rel="icon"][sizes="16x16"]',
              'link[rel="icon"]',
              'link[rel="shortcut icon"]',
              'link[rel*="icon"]',
              'link[rel="apple-touch-icon"]',
              'link[rel="apple-touch-icon-precomposed"]'
            ];
            for (const s of selectors) {
              const el = document.querySelector(s);
              if (el && el.href) return el.href;
            }
            return '';
          })()`);
          if (icon && typeof icon === "string" && icon.trim()) {
            const resolved = resolveFaviconUrl(icon, currentUrlRef.current) || icon;
            setPageFavicon(resolved);
            onFaviconChangeRef.current?.(resolved);
          }
        }
      } catch {
        /* ignore */
      }
    };

    const scheduleDomCheck = () => {
      void checkDomFavicon();
      if (timer1) clearTimeout(timer1);
      if (timer2) clearTimeout(timer2);
      timer1 = setTimeout(() => void checkDomFavicon(), 300);
      timer2 = setTimeout(() => void checkDomFavicon(), 1000);
    };

    const onStartLoading = () => {
      setIsLoading(true);
      setLoadError(null);
      applyZoom();
    };

    const onStopLoading = () => {
      setIsLoading(false);
      try {
        setCanGoBack(Boolean(webview.canGoBack?.()));
        setCanGoForward(Boolean(webview.canGoForward?.()));
      } catch {
        /* ignore */
      }
      applyZoom();
      scheduleDomCheck();
    };

    const onDidNavigate = (e: any) => {
      if (e.url) {
        currentUrlRef.current = e.url;
        setCurrentUrl(e.url);
        setInputUrl(getFriendlyDisplayUrl(e.url, titleRef.current || pageTitleRef.current, displayUrlRef.current));
        onUrlChangeRef.current?.(e.url);
        applyZoom();
        scheduleDomCheck();
      }
    };

    const onDidNavigateInPage = (e: any) => {
      if (e.url) {
        currentUrlRef.current = e.url;
        setCurrentUrl(e.url);
        setInputUrl(getFriendlyDisplayUrl(e.url, titleRef.current || pageTitleRef.current, displayUrlRef.current));
        onUrlChangeRef.current?.(e.url);
        scheduleDomCheck();
      }
    };

    const onPageTitleUpdated = (e: any) => {
      if (e.title) {
        setPageTitle(e.title);
        onTitleChangeRef.current?.(e.title);
        scheduleDomCheck();
      }
    };

    const onFailLoad = (e: any) => {
      if (e.errorCode !== -3) {
        // -3 is aborted (normal on redirect or rapid navigation)
        setLoadError(e.errorDescription || "Failed to load page");
        setIsLoading(false);
      }
    };

    const onNewWindow = (e: any) => {
      if (e.url) {
        if (isSensitiveWebUrl(e.url)) {
          openExternalUrl(e.url);
          return;
        }
        handleNavigate(e.url);
      }
    };

    const onWillNavigate = (e: any) => {
      if (e.url && isSensitiveWebUrl(e.url)) {
        try {
          webview.stop();
        } catch { /* ignore */ }
        openExternalUrl(e.url);
        toast({
          title: t("webViewer.openedInExternalBrowser"),
          description: t("webViewer.thisServiceRequiresSystemLevel"),
        });
      }
    };

    const onPageFaviconUpdated = (e: any) => {
      if (e.favicons && e.favicons.length > 0) {
        const rawIcon = e.favicons[0];
        if (rawIcon) {
          const resolved = resolveFaviconUrl(rawIcon, currentUrlRef.current) || rawIcon;
          setPageFavicon(resolved);
          onFaviconChangeRef.current?.(resolved);
        }
      }
    };

    const onDomReady = () => {
      applyZoom();
      scheduleDomCheck();
    };

    applyZoom();

    webview.addEventListener("did-start-loading", onStartLoading);
    webview.addEventListener("did-stop-loading", onStopLoading);
    webview.addEventListener("did-navigate", onDidNavigate);
    webview.addEventListener("did-navigate-in-page", onDidNavigateInPage);
    webview.addEventListener("will-navigate", onWillNavigate);
    webview.addEventListener("page-title-updated", onPageTitleUpdated);
    webview.addEventListener("page-favicon-updated", onPageFaviconUpdated);
    webview.addEventListener("did-fail-load", onFailLoad);
    webview.addEventListener("new-window", onNewWindow);
    webview.addEventListener("load-commit", applyZoom);
    webview.addEventListener("dom-ready", onDomReady);
    webview.addEventListener("did-finish-load", onDomReady);

    // Initial check in case webview is already ready
    scheduleDomCheck();

    return () => {
      if (timer1) clearTimeout(timer1);
      if (timer2) clearTimeout(timer2);
      webview.removeEventListener("did-start-loading", onStartLoading);
      webview.removeEventListener("did-stop-loading", onStopLoading);
      webview.removeEventListener("did-navigate", onDidNavigate);
      webview.removeEventListener("did-navigate-in-page", onDidNavigateInPage);
      webview.removeEventListener("will-navigate", onWillNavigate);
      webview.removeEventListener("page-title-updated", onPageTitleUpdated);
      webview.removeEventListener("page-favicon-updated", onPageFaviconUpdated);
      webview.removeEventListener("did-fail-load", onFailLoad);
      webview.removeEventListener("new-window", onNewWindow);
      webview.removeEventListener("load-commit", applyZoom);
      webview.removeEventListener("dom-ready", onDomReady);
      webview.removeEventListener("did-finish-load", onDomReady);
    };
  }, [isElectron]);

  useEffect(() => {
    if (currentUrl && !currentUrl.startsWith("data:") && !currentUrl.startsWith("blob:") && !currentUrl.startsWith("file:")) {
      try {
        const currHost = new URL(currentUrl.startsWith("http") ? currentUrl : `https://${currentUrl}`).hostname;
        setPageFavicon((prev) => {
          if (prev) {
            try {
              const prevHost = new URL(prev.startsWith("http") ? prev : `https://${prev}`).hostname;
              if (prevHost !== currHost && !prev.includes(currHost)) {
                onFaviconChangeRef.current?.("");
                return undefined;
              }
            } catch { /* ignore */ }
          }
          return prev;
        });
      } catch { /* ignore */ }
    }
  }, [currentUrl]);

  // Auto-record visited pages into browser history
  useEffect(() => {
    if (
      currentUrl &&
      currentUrl !== "about:blank" &&
      !currentUrl.startsWith("javascript:") &&
      !loadError
    ) {
      addBrowserHistory({
        url: currentUrl,
        title: pageTitle || title || getHostFromUrl(currentUrl),
        favicon: pageFavicon,
      });
    }
  }, [currentUrl, pageTitle, title, pageFavicon, loadError]);

  const isHttps = currentUrl.startsWith("https://");

  return (
    <div
      ref={containerRef}
      data-web-viewer="true"
      className="flex flex-col h-full w-full bg-background select-none overflow-hidden"
    >
      {/* Browser Top Navigation Bar */}
      <div
        data-web-viewer-nav="true"
        className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] bg-background border-b border-border/40 shrink-0"
      >
        {/* Navigation controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleGoBack}
                disabled={!canGoBack && isElectron}
                aria-label={t("webViewer.back")}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted-foreground disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t("webViewer.back")}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleGoForward}
                disabled={!canGoForward && isElectron}
                aria-label={t("webViewer.forward")}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted-foreground disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t("webViewer.forward")}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleReloadOrStop}
                aria-label={isLoading ? t("webViewer.stop") : t("webViewer.reload")}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                {isLoading ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <RotateCw className="h-3.5 w-3.5" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {isLoading ? (t("webViewer.stop")) : (t("webViewer.reload"))}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleGoHome}
                aria-label={t("webViewer.home")}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t("webViewer.home")}</TooltipContent>
          </Tooltip>
        </div>

          {/* Omnibox / Address Bar */}
          <form
            data-web-viewer-omnibox="true"
            onSubmit={handleSubmitUrl}
            className="flex-1 flex items-center bg-background/70 hover:bg-background focus-within:bg-background border border-border/60 focus-within:border-primary rounded-full px-3 py-1 text-xs transition-colors min-w-0 shadow-none focus-within:ring-0"
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center mr-1.5 shrink-0 cursor-default">
                  {isLocalPreview ? (
                    <FileCode className="h-3.5 w-3.5 text-blue-500" />
                  ) : isHttps ? (
                    <Lock className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <OctagonX className="h-3.5 w-3.5 text-destructive" />
                  )}
                </div>
              </TooltipTrigger>
              <TooltipContent>
                {isLocalPreview
                  ? (t("webViewer.localPreview"))
                  : isHttps
                  ? (t("webViewer.secure"))
                  : (t("webViewer.notSecure"))}
              </TooltipContent>
            </Tooltip>

            <input
              ref={inputRef}
              type="text"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              onFocus={(e) => e.target.select()}
              onBlur={() => {
                if (isLocalPreview) {
                  setInputUrl(getFriendlyDisplayUrl(currentUrl, title || pageTitle, displayUrl));
                }
              }}
              placeholder={t("webViewer.searchOrUrl")}
              className="flex-1 min-w-0 bg-transparent border-0 outline-none text-foreground text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-0"
            />

            {inputUrl && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handleClearInput}
                    className="p-0.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground shrink-0 ml-1 transition-colors cursor-pointer"
                    aria-label={t("webViewer.clear")}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("webViewer.clear")}</TooltipContent>
              </Tooltip>
            )}
          </form>

          {/* Browser Action Toolbar */}
          <div className="flex items-center gap-0.5 shrink-0">
            {onInsertToActiveNote && (
              hasMultipleNotes ? (
                <DropdownMenu open={dropdownOpen} onOpenChange={setDropdownOpen}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                          aria-label={t("webViewer.insertToNote")}
                        >
                          {hasInserted ? (
                            <Check className="h-3.5 w-3.5 text-primary animate-in fade-in zoom-in-75 duration-150" />
                          ) : (
                            <FilePlus2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>{t("webViewer.insertToNote")}</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent
                    align="end"
                    side="bottom"
                    sideOffset={6}
                    className="w-56 max-h-72 overflow-y-auto no-scrollbar"
                  >
                    {activeNotes.map((note) => {
                      const displayName = getNoteDisplayName(note, settings?.showFileExtensions === true, t("editor.untitled"));
                      return (
                        <DropdownMenuItem
                          key={note.id}
                          onClick={() => handleInsertToNote(note.id)}
                          className="flex items-center gap-2.5 px-3 py-1.5 cursor-pointer rounded-lg text-[13px]"
                        >
                          <NoteFileIcon note={note} className="h-4 w-4 shrink-0" />
                          <span className="truncate flex-1 min-w-0">
                            {displayName}
                          </span>
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => handleInsertToNote()}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                      aria-label={t("webViewer.insertToNote")}
                    >
                      {hasInserted ? (
                        <Check className="h-3.5 w-3.5 text-primary animate-in fade-in zoom-in-75 duration-150" />
                      ) : (
                        <FilePlus2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{t("webViewer.insertToNote")}</TooltipContent>
                </Tooltip>
              )
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                  aria-label={t("webViewer.copyUrl")}
                >
                  {hasCopied ? (
                    <Check className="h-3.5 w-3.5 text-primary animate-in fade-in zoom-in-75 duration-150" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("webViewer.copyUrl")}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleOpenExternal}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                  aria-label={t("webViewer.openExternal")}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("webViewer.openExternal")}</TooltipContent>
            </Tooltip>

            {/* Browser Right Panel Toggle (Three dots button) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setIsRightPanelOpen((prev) => !prev)}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    isRightPanelOpen
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                  aria-label={t("rightPanel.togglePanel")}
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("rightPanel.togglePanel")}</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Loading Progress Bar - Runs once smoothly from 0 to 100% */}
        {showProgress && (
          <div className="w-full h-[1.5px] bg-muted/20 overflow-hidden shrink-0 relative">
            <div
              className="absolute inset-y-0 left-0 bg-primary transition-all duration-300 ease-out"
              style={{
                width: `${progressPercent}%`,
                opacity: progressPercent === 100 ? 0.8 : 1,
              }}
            />
          </div>
        )}

        {/* Contextual Notice when Google rejects embedded-browser sign-in (e.g. personal @gmail.com) */}
        {!loadError && isGoogleUnsupportedBrowserUrl(currentUrl) && (
          <div
            role="status"
            className="w-full px-3 py-2 bg-card border-b border-border/60 flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div className="min-w-0 text-xs leading-snug">
                <p className="font-medium text-foreground">
                  {t("webViewer.googleEmbeddedLoginBlockedTitle")}
                </p>
                <p className="text-muted-foreground mt-0.5">
                  {t("webViewer.googleEmbeddedLoginBlockedDesc")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleOpenExternal}
              className="h-7 px-3 text-xs font-medium rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t("webViewer.openInExternalBrowserBtn")}</span>
            </button>
          </div>
        )}

        {/* Web View Main Area */}
        <div className="flex-1 w-full h-full bg-background overflow-hidden flex flex-row">
          <div className="@container flex-1 relative w-full h-full bg-background overflow-hidden flex flex-col min-w-0">
            {loadError ? (
              <div className="flex-1 w-full h-full bg-background overflow-y-auto p-6 @sm:p-8 flex flex-col items-center justify-center">
                <div className="max-w-md w-full flex flex-col items-start text-left space-y-3.5 animate-in fade-in-50 duration-200">
                  {/* Lucide Frown Icon */}
                  <div className="text-muted-foreground/80 select-none pb-0.5">
                    <Frown className="h-9 w-9 stroke-[1.75]" />
                  </div>

                  {/* Title */}
                  <h1 className="text-lg font-semibold tracking-tight text-foreground">
                    {t("webViewer.siteCantBeReached")}
                  </h1>

                  {/* Suggestions / Typo in URL */}
                  <div className="space-y-1.5 text-xs text-muted-foreground leading-relaxed">
                    <p>
                      {t("webViewer.checkTypoInUrl", { host: getHostFromUrl(currentUrl) })}
                    </p>
                    <p>
                      {t("webViewer.checkConnectionSuggestion")}
                    </p>
                  </div>

                  {/* Error code badge */}
                  <div className="text-[11px] text-muted-foreground/60 uppercase tracking-wide pt-0.5">
                    {loadError}
                  </div>

                  {/* Action Buttons - Slightly more rounded system style */}
                  <div className="flex flex-wrap items-center gap-2 pt-1.5">
                    <button
                      type="button"
                      onClick={() => handleNavigate(currentUrl)}
                      className="h-9 px-4 text-[13px] font-medium rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm active:scale-95 cursor-pointer flex items-center"
                    >
                      {t("webViewer.retry")}
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenExternal}
                      className="h-9 px-3.5 text-[13px] font-medium rounded-xl border border-border/70 hover:bg-muted text-foreground transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>{t("webViewer.openInExternalBrowserBtn")}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : isElectron ? (
              // Native Electron Webview with isolated partition
              <webview
                ref={webviewRef}
                src={initialSrcRef.current}
                partition="persist:luno_webviewer"
                allowpopups={true}
                webpreferences="contextIsolation=yes"
                className="w-full h-full flex-1 border-0 bg-white"
                style={{ width: "100%", height: "100%" }}
              />
            ) : (
              // Standard Web Fallback Iframe (omit allow-same-origin for data:/blob:/file: to prevent sandbox escape)
              <iframe
                ref={iframeRef}
                src={currentUrl}
                title={pageTitle || "Web Viewer"}
                sandbox={
                  /^(data|blob|file):/i.test(currentUrl)
                    ? "allow-scripts allow-forms allow-popups allow-downloads"
                    : "allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
                }
                referrerPolicy="no-referrer"
                className="w-full h-full flex-1 border-0 bg-white"
                style={{ width: "100%", height: "100%", zoom: zoomFactor }}
              />
            )}
          </div>

          {/* Docked Browser Right Panel (Clone of editor's RightPanel UI) */}
          <AnimatePresence>
            {isRightPanelOpen && (
              <BrowserRightPanel
                isOpen={isRightPanelOpen}
                onClose={() => setIsRightPanelOpen(false)}
                currentUrl={currentUrl}
                pageTitle={pageTitle || title}
                favicon={pageFavicon}
                onNavigate={handleNavigate}
                onReload={handleReloadOrStop}
                onHardReload={handleHardReload}
                zoomFactor={zoomFactor}
                onZoomChange={handleSetZoom}
                webviewRef={webviewRef}
                onOpenExternal={handleOpenExternal}
                onInsertToNote={() => handleInsertToNote()}
                hasActiveNotes={(activeNotes?.length ?? 0) > 0}
              />
            )}
          </AnimatePresence>
        </div>
      </div>
  );
}
