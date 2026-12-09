import React, { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  X,
  Search,
  Trash2,
  Globe,
  Clock,
  Star,
  Copy,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  FileCode,
  Check,
  RotateCcw,
  RotateCw,
  Cookie,
  Database,
  RefreshCw,
  FilePlus2,
  Lock,
} from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppSettings } from "@/hooks/useAppSettings";
import { getToolbarIcon } from "@/lib/iconPacks";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusZoomControl } from "@/components/shared/StatusZoomControl";
import { AppTabs } from "@/components/shared/AppTabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { copyToClipboard } from "@/lib/clipboardUtils";
import { formatTime } from "@/lib/dateTimeFormatter";
import { getFaviconCandidates } from "@/lib/faviconUtils";
import {
  BrowserHistoryItem,
  BrowserBookmarkItem,
  getBrowserHistory,
  removeBrowserHistoryItem,
  clearBrowserHistory,
  getBrowserBookmarks,
  toggleBrowserBookmark,
  removeBrowserBookmark,
  isBookmarked,
} from "@/lib/browserStorage";

interface BrowserRightPanelProps {
  isOpen: boolean;
  onClose: () => void;
  currentUrl: string;
  pageTitle?: string;
  favicon?: string;
  onNavigate: (url: string) => void;
  onReload?: () => void;
  onHardReload?: () => void;
  zoomFactor?: number;
  onZoomChange?: (zoom: number) => void;
  webviewRef?: React.RefObject<any>;
  onOpenExternal?: () => void;
  onInsertToNote?: () => void;
  hasActiveNotes?: boolean;
}

function getHostName(url: string): string {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("blob:") || url.includes("luno-preview")) {
    return "Local Preview";
  }
  try {
    const formatted = url.startsWith("http") ? url : `https://${url}`;
    const parsed = new URL(formatted);
    return parsed.hostname || url;
  } catch {
    return url;
  }
}

export default function BrowserRightPanel({
  isOpen,
  onClose,
  currentUrl,
  pageTitle,
  favicon,
  onNavigate,
  onReload,
  onHardReload,
  zoomFactor = 0.9,
  onZoomChange,
  webviewRef,
  onOpenExternal,
  onInsertToNote,
  hasActiveNotes = false,
}: BrowserRightPanelProps) {
  const { t, language } = useTranslation();
  const { settings } = useAppSettings();
  const pack = settings?.iconPack || "lucide";

  const [activeTab, setActiveTab] = useState<"history" | "bookmarks" | "privacy">("history");
  const [historyItems, setHistoryItems] = useState<BrowserHistoryItem[]>(() => getBrowserHistory());
  const [bookmarks, setBookmarks] = useState<BrowserBookmarkItem[]>(() => getBrowserBookmarks());
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearHistoryDialogOpen, setClearHistoryDialogOpen] = useState(false);
  const [clearCookiesDialogOpen, setClearCookiesDialogOpen] = useState(false);
  const [clearAllDataDialogOpen, setClearAllDataDialogOpen] = useState(false);

  // Sync history and bookmarks when storage events occur
  useEffect(() => {
    const syncHistory = () => setHistoryItems(getBrowserHistory());
    const syncBookmarks = () => setBookmarks(getBrowserBookmarks());

    window.addEventListener("luno:browser-history-updated", syncHistory);
    window.addEventListener("luno:browser-bookmarks-updated", syncBookmarks);
    return () => {
      window.removeEventListener("luno:browser-history-updated", syncHistory);
      window.removeEventListener("luno:browser-bookmarks-updated", syncBookmarks);
    };
  }, []);

  // Check if current page is bookmarked
  const isCurrentBookmarked = useMemo(() => {
    return isBookmarked(currentUrl);
  }, [currentUrl, bookmarks]);

  const handleToggleCurrentBookmark = () => {
    if (!currentUrl || currentUrl === "about:blank") return;
    const res = toggleBrowserBookmark({
      url: currentUrl,
      title: pageTitle || getHostName(currentUrl),
      favicon,
    });
    setBookmarks(res.bookmarks);
    toast({
      title: res.bookmarked
        ? t("webViewer.bookmarkAdded")
        : t("webViewer.bookmarkRemoved"),
      description: currentUrl,
    });
  };

  const handleDeleteBookmark = (url: string) => {
    const updated = removeBrowserBookmark(url);
    setBookmarks(updated);
    toast({
      title: t("webViewer.bookmarkRemoved"),
      description: url,
    });
  };

  const handleDeleteHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = removeBrowserHistoryItem(id);
    setHistoryItems(updated);
  };

  const handleConfirmClearHistory = () => {
    clearBrowserHistory();
    setHistoryItems([]);
    setClearHistoryDialogOpen(false);
    toast({
      title: t("webViewer.clearHistory"),
      description: t("webViewer.historyCleared"),
    });
  };

  const handleClearCookies = async () => {
    setClearCookiesDialogOpen(false);
    setIsClearing(true);
    try {
      const electronAPI = (window as unknown as { electronAPI?: { clearBrowserData?: (o: any) => Promise<{ success: boolean }> } })?.electronAPI;
      if (electronAPI?.clearBrowserData) {
        await electronAPI.clearBrowserData({ cookies: true });
      }
      toast({
        title: t("webViewer.clearCookies"),
        description: t("webViewer.cookiesCleared"),
      });
    } catch (err) {
      console.warn("Failed clearing cookies:", err);
    } finally {
      setIsClearing(false);
    }
  };

  const handleClearCache = async () => {
    setIsClearing(true);
    try {
      const electronAPI = (window as unknown as { electronAPI?: { clearBrowserData?: (o: any) => Promise<{ success: boolean }> } })?.electronAPI;
      if (electronAPI?.clearBrowserData) {
        await electronAPI.clearBrowserData({ cache: true });
      }
      toast({
        title: t("webViewer.clearCache"),
        description: t("webViewer.cacheCleared"),
      });
    } catch (err) {
      console.warn("Failed clearing cache:", err);
    } finally {
      setIsClearing(false);
    }
  };

  const handleConfirmClearAllData = async () => {
    setIsClearing(true);
    setClearAllDataDialogOpen(false);
    try {
      clearBrowserHistory();
      setHistoryItems([]);

      const electronAPI = (window as unknown as { electronAPI?: { clearBrowserData?: (o: any) => Promise<{ success: boolean }> } })?.electronAPI;
      if (electronAPI?.clearBrowserData) {
        await electronAPI.clearBrowserData({ cookies: true, cache: true, storage: true, auth: true });
      }
      if (webviewRef?.current?.clearHistory) {
        try {
          webviewRef.current.clearHistory();
        } catch { /* ignore */ }
      }
      toast({
        title: t("webViewer.clearAllData"),
        description: t("webViewer.allDataCleared"),
      });
    } catch (err) {
      console.warn("Failed clearing all data:", err);
    } finally {
      setIsClearing(false);
    }
  };

  const handleCopy = async (url: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await copyToClipboard(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 2000);
      toast({
        title: t("webViewer.copyUrl"),
        description: t("webViewer.urlCopied"),
      });
    } catch {
      /* ignore */
    }
  };

  const handleCopyMarkdown = async () => {
    const md = `[${pageTitle || getHostName(currentUrl)}](${currentUrl})`;
    try {
      await copyToClipboard(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
      toast({
        title: t("webViewer.copyMarkdownLink"),
        description: t("webViewer.markdownLinkCopied"),
      });
    } catch {
      /* ignore */
    }
  };

  const filteredHistory = useMemo(() => {
    if (!searchQuery.trim()) return historyItems;
    const q = searchQuery.toLowerCase();
    return historyItems.filter(
      (h) => h.title?.toLowerCase().includes(q) || h.url?.toLowerCase().includes(q)
    );
  }, [historyItems, searchQuery]);

  const groupedHistory = useMemo(() => {
    const today: BrowserHistoryItem[] = [];
    const yesterday: BrowserHistoryItem[] = [];
    const earlier: BrowserHistoryItem[] = [];

    const now = new Date();
    const todayStr = now.toDateString();
    const yestDate = new Date(now);
    yestDate.setDate(now.getDate() - 1);
    const yestStr = yestDate.toDateString();

    for (const item of filteredHistory) {
      const d = new Date(item.timestamp);
      const dStr = d.toDateString();
      if (dStr === todayStr) {
        today.push(item);
      } else if (dStr === yestStr) {
        yesterday.push(item);
      } else {
        earlier.push(item);
      }
    }

    return { today, yesterday, earlier };
  }, [filteredHistory]);

  const renderToolbarIcon = (key: string, cls = "h-4 w-4") => {
    const IconComp = getToolbarIcon(key, pack);
    return <IconComp className={cls} />;
  };

  const isHttps = currentUrl.startsWith("https://");
  const isLocal = currentUrl.startsWith("data:") || currentUrl.startsWith("blob:") || currentUrl.startsWith("file:") || currentUrl.includes("luno-preview");

  if (!isOpen) return null;

  return (
    <motion.aside
      data-browser-right-panel="true"
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 268, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.2, ease: "easeInOut" }}
      className="h-full w-[268px] shrink-0 border-l border-border bg-background flex flex-col select-none overflow-hidden z-10"
    >
      {/* Header Tabs: History / Bookmarks / Privacy & Settings */}
      <div
        data-browser-panel-header="true"
        className="flex h-10 items-center justify-between border-b border-border/50 px-3.5 shrink-0"
      >
        <AppTabs
          variant="underline"
          size="md"
          fit="content"
          showBorder={false}
          ariaLabel={t("webViewer.history")}
          value={activeTab}
          onValueChange={setActiveTab}
          layoutId="browserRightPanelTab"
          items={[
            { id: "history", label: t("webViewer.history") },
            { id: "bookmarks", label: t("webViewer.bookmarks") },
            { id: "privacy", label: t("webViewer.privacy") },
          ]}
        />

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("rightPanel.closePanel")}
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            >
              {renderToolbarIcon("x", "h-4 w-4")}
            </button>
          </TooltipTrigger>
          <TooltipContent>{t("rightPanel.closePanel")}</TooltipContent>
        </Tooltip>
      </div>

      {/* Scrollable Content Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 text-xs no-scrollbar flex flex-col">
        {/* TAB 1: HISTORY */}
        {activeTab === "history" && (
          <div className="flex-1 flex flex-col space-y-4 luno-section-enter">
            {/* Search History Filter & Action Bar */}
            <div className="space-y-2">
              <div data-search-box="true" className="flex h-9 items-center gap-2 rounded-xl bg-muted/50 px-3 border border-border/50 focus-within:border-primary focus-within:ring-0 shadow-none transition-all">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("webViewer.searchHistory")}
                  className="w-full bg-transparent text-[13px] font-medium text-foreground placeholder:text-muted-foreground outline-none"
                />
                {searchQuery && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="shrink-0 text-muted-foreground hover:text-foreground transition-colors p-0.5 cursor-pointer"
                        aria-label={t("webViewer.clear")}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{t("webViewer.clear")}</TooltipContent>
                  </Tooltip>
                )}
              </div>

              {historyItems.length > 0 && (
                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5 px-0.5">
                  <span className="font-semibold uppercase tracking-wider text-[10px]">
                    {t("webViewer.history")} ({filteredHistory.length})
                  </span>
                </div>
              )}
            </div>

            {/* History List or Empty State */}
            {filteredHistory.length === 0 ? (
              <EmptyState
                icon={<Clock />}
                title={searchQuery ? t("webViewer.noMatchingHistory") : t("webViewer.noHistory")}
                variant="compact"
              />
            ) : (
              <div className="space-y-4">
                {/* Group: Today */}
                {groupedHistory.today.length > 0 && (
                  <div className="space-y-1.5">
                    <h5 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 px-1">
                      {t("webViewer.today")}
                    </h5>
                    <div className="space-y-1">
                      {groupedHistory.today.map((item) => (
                        <HistoryRow
                          key={item.id}
                          item={item}
                          copiedUrl={copiedUrl}
                          onNavigate={onNavigate}
                          onCopy={handleCopy}
                          onDelete={handleDeleteHistoryItem}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Group: Yesterday */}
                {groupedHistory.yesterday.length > 0 && (
                  <div className="space-y-1.5">
                    <h5 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 px-1">
                      {t("webViewer.yesterday")}
                    </h5>
                    <div className="space-y-1">
                      {groupedHistory.yesterday.map((item) => (
                        <HistoryRow
                          key={item.id}
                          item={item}
                          copiedUrl={copiedUrl}
                          onNavigate={onNavigate}
                          onCopy={handleCopy}
                          onDelete={handleDeleteHistoryItem}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Group: Earlier */}
                {groupedHistory.earlier.length > 0 && (
                  <div className="space-y-1.5">
                    <h5 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 px-1">
                      {t("webViewer.earlier")}
                    </h5>
                    <div className="space-y-1">
                      {groupedHistory.earlier.map((item) => (
                        <HistoryRow
                          key={item.id}
                          item={item}
                          copiedUrl={copiedUrl}
                          onNavigate={onNavigate}
                          onCopy={handleCopy}
                          onDelete={handleDeleteHistoryItem}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BOOKMARKS */}
        {activeTab === "bookmarks" && (
          <div className="flex-1 flex flex-col space-y-4 luno-section-enter">
            {/* Quick Bookmark Current Page Button */}
            <button
              type="button"
              onClick={handleToggleCurrentBookmark}
              className={`flex w-full items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer ${
                isCurrentBookmarked
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                  : "border-border/70 hover:bg-muted/60 text-foreground"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Star
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isCurrentBookmarked ? "fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" : "text-muted-foreground"
                  }`}
                />
                <div className="text-left min-w-0">
                  <div className="font-semibold text-xs truncate">
                    {isCurrentBookmarked
                      ? t("webViewer.removeBookmark")
                      : t("webViewer.addBookmark")}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate max-w-[180px]">
                    {getHostName(currentUrl)}
                  </div>
                </div>
              </div>
            </button>

            {/* Bookmarks List or Empty State */}
            {bookmarks.length === 0 ? (
              <EmptyState
                icon={<Star />}
                title={t("webViewer.noBookmarks")}
                description={t("webViewer.noBookmarksDesc")}
                variant="compact"
              />
            ) : (
              <div className="space-y-1.5">
                <h5 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 px-1">
                  {t("webViewer.bookmarks")} ({bookmarks.length})
                </h5>
                <div className="space-y-1">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onNavigate(bm.url);
                        }
                      }}
                      onClick={() => onNavigate(bm.url)}
                      className="group flex items-center justify-between p-2 rounded-lg hover:bg-muted/70 border border-transparent hover:border-border/50 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-0 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
                        <BrowserItemFavicon url={bm.url} favicon={bm.favicon} />
                        <div className="min-w-0 flex-1 text-left">
                          <div className="font-medium text-foreground truncate group-hover:text-primary transition-colors">
                            {bm.title || getHostName(bm.url)}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {getHostName(bm.url)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={(e) => handleCopy(bm.url, e)}
                              className="p-1 rounded-md hover:bg-background text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                              aria-label={t("webViewer.copyUrl")}
                            >
                              {copiedUrl === bm.url ? (
                                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>{t("webViewer.copyUrl")}</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteBookmark(bm.url);
                              }}
                              className="p-1 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                              aria-label={t("webViewer.removeBookmark")}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>{t("webViewer.removeBookmark")}</TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PRIVACY & DATA */}
        {activeTab === "privacy" && (
          <div className="space-y-5 luno-section-enter">
            {/* SECTION 1: CLEAR BROWSING DATA */}
            <div className="space-y-3">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {t("webViewer.privacy")}
              </h4>

              <div className="space-y-2">
                {/* Clear Cookies */}
                <div className="p-2.5 rounded-xl border border-border/60 bg-muted/20 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <Cookie className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-foreground">
                        {t("webViewer.clearCookies")}
                      </div>
                      <div className="text-[11px] text-muted-foreground leading-relaxed">
                        {t("webViewer.clearCookiesDesc")}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isClearing}
                    onClick={() => setClearCookiesDialogOpen(true)}
                    className="w-full py-1.5 px-3 text-xs font-medium rounded-xl border border-border/70 hover:bg-muted text-foreground transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    {t("webViewer.clearCookies")}
                  </button>
                </div>

                {/* Clear Cache */}
                <div className="p-2.5 rounded-xl border border-border/60 bg-muted/20 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <Database className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-foreground">
                        {t("webViewer.clearCache")}
                      </div>
                      <div className="text-[11px] text-muted-foreground leading-relaxed">
                        {t("webViewer.clearCacheDesc")}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isClearing}
                    onClick={handleClearCache}
                    className="w-full py-1.5 px-3 text-xs font-medium rounded-xl border border-border/70 hover:bg-muted text-foreground transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    {t("webViewer.clearCache")}
                  </button>
                </div>

                {/* Clear All Browsing Data */}
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={isClearing}
                    onClick={() => setClearAllDataDialogOpen(true)}
                    className="flex h-9 w-full items-center justify-center gap-2 px-3 text-[12.5px] font-medium rounded-xl border border-border/70 bg-muted/30 text-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t("webViewer.clearAllData")}</span>
                  </button>
                </div>
              </div>
            </div>

            <hr className="border-border/60" />

            {/* SECTION 2: ZOOM & DISPLAY */}
            <div className="space-y-3">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {t("webViewer.zoom")}
              </h4>

              <div className="flex items-center justify-between p-2 rounded-xl border border-border/60 bg-muted/20">
                <span className="text-muted-foreground font-medium pl-1">
                  {t("webViewer.zoom")}
                </span>
                {(() => {
                  const webZoomPct = Math.round((zoomFactor / 0.9) * 100);
                  return (
                    <StatusZoomControl
                      displayLabel={`${webZoomPct}%`}
                      activePercent={webZoomPct}
                      onZoomOut={() => {
                        const currentScale = Math.round((zoomFactor / 0.9) * 10) / 10;
                        const newScale = Math.max(0.5, Math.round((currentScale - 0.1) * 10) / 10);
                        onZoomChange?.(Math.round(newScale * 0.9 * 100) / 100);
                      }}
                      onZoomIn={() => {
                        const currentScale = Math.round((zoomFactor / 0.9) * 10) / 10;
                        const newScale = Math.min(2.0, Math.round((currentScale + 0.1) * 10) / 10);
                        onZoomChange?.(Math.round(newScale * 0.9 * 100) / 100);
                      }}
                      onSelectPreset={(pct) =>
                        onZoomChange?.(Math.round((pct / 100) * 0.9 * 100) / 100)
                      }
                      topAction={{
                        label: t("webViewer.zoomReset"),
                        onSelect: () => onZoomChange?.(0.9),
                      }}
                      iconPack={pack}
                      zoomOutLabel={t("webViewer.zoomOut")}
                      zoomInLabel={t("webViewer.zoomIn")}
                      zoomOutTooltip={t("webViewer.zoomOut")}
                      zoomInTooltip={t("webViewer.zoomIn")}
                      optionsTooltip={t("editor.zoomOptions")}
                      menuSide="bottom"
                      menuWidthClassName="w-44"
                    />
                  );
                })()}
              </div>

              {onHardReload && (
                <button
                  type="button"
                  onClick={onHardReload}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span>{t("webViewer.hardReload")}</span>
                </button>
              )}
            </div>

            <hr className="border-border/60" />

            {/* SECTION 3: PAGE INFO & SECURITY */}
            <div className="space-y-3">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {t("webViewer.pageInfo")}
              </h4>

              <div className="space-y-2 text-xs">
                {/* Security status */}
                <div className="flex items-center justify-between py-0.5">
                  <span className="text-muted-foreground">{t("browser.security")}</span>
                  <div className="flex items-center gap-1.5 font-medium">
                    {isLocal ? (
                      <span className="flex items-center gap-1 text-blue-500">
                        <FileCode className="h-3.5 w-3.5" />
                        <span>{t("webViewer.localPreview")}</span>
                      </span>
                    ) : isHttps ? (
                      <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <Lock className="h-3.5 w-3.5" />
                        <span>{t("webViewer.secure")}</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-destructive">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>{t("webViewer.notSecure")}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Host */}
                <div className="flex items-center justify-between py-0.5">
                  <span className="text-muted-foreground">{t("browser.host")}</span>
                  <span className="font-medium text-foreground truncate max-w-[170px]">
                    {getHostName(currentUrl)}
                  </span>
                </div>

                {/* URL with quick copy */}
                <div className="flex flex-col gap-1 py-1">
                  <span className="text-muted-foreground">{t("browser.fullAddress")}</span>
                  <div className="flex items-center gap-1.5 p-2 rounded-xl bg-muted/40 border border-border/50 text-[11px] text-foreground break-all">
                    <span className="truncate flex-1 select-all">{currentUrl}</span>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => handleCopy(currentUrl)}
                          className="p-1 rounded-md hover:bg-background text-muted-foreground hover:text-foreground shrink-0 transition-colors cursor-pointer"
                          aria-label={t("webViewer.copyUrl")}
                        >
                          {copiedUrl === currentUrl ? (
                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{t("webViewer.copyUrl")}</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              </div>
            </div>

            <hr className="border-border/60" />

            {/* SECTION 4: ACTIONS */}
            <div className="space-y-1 pb-2">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                {t("rightPanel.actionsSection")}
              </h4>

              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                {copiedMd ? (
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span>{t("webViewer.copyMarkdownLink")}</span>
              </button>

              {onInsertToNote && hasActiveNotes && (
                <button
                  type="button"
                  onClick={onInsertToNote}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <FilePlus2 className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span>{t("webViewer.insertToNote")}</span>
                </button>
              )}

              {onOpenExternal && (
                <button
                  type="button"
                  onClick={onOpenExternal}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <ExternalLink className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span>{t("webViewer.openExternal")}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Fixed Bottom Footer: Clear Browser History */}
      {activeTab === "history" && historyItems.length > 0 && (
        <div data-browser-panel-footer="true" className="p-3 border-t border-border/50 bg-transparent backdrop-blur shrink-0">
          <button
            type="button"
            disabled={isClearing}
            onClick={() => setClearHistoryDialogOpen(true)}
            className="flex h-9 w-full items-center justify-center gap-2 px-3 text-[12.5px] font-medium rounded-xl border border-border/70 bg-muted/30 text-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive transition-all cursor-pointer active:scale-95 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t("webViewer.clearHistory")}</span>
          </button>
        </div>
      )}

      {/* Confirmation Dialog: Clear History */}
      <AlertDialog open={clearHistoryDialogOpen} onOpenChange={setClearHistoryDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("webViewer.clearHistory")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("webViewer.clearHistoryConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmClearHistory}
            >
              {t("webViewer.clearHistory")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmation Dialog: Clear Cookies */}
      <AlertDialog open={clearCookiesDialogOpen} onOpenChange={setClearCookiesDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("webViewer.clearCookies")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("webViewer.clearCookiesConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleClearCookies}
            >
              {t("webViewer.clearCookies")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmation Dialog: Clear All Data */}
      <AlertDialog open={clearAllDataDialogOpen} onOpenChange={setClearAllDataDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("webViewer.clearAllData")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("webViewer.clearAllDataConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmClearAllData}
            >
              {t("webViewer.clearAllData")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.aside>
  );
}

interface HistoryRowProps {
  item: BrowserHistoryItem;
  copiedUrl: string | null;
  onNavigate: (url: string) => void;
  onCopy: (url: string, e: React.MouseEvent) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
}

function BrowserItemFavicon({ url, favicon }: { url: string; favicon?: string }) {
  const [candidateIndex, setCandidateIndex] = useState(0);
  const isLocal = url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("file:");
  const candidates = useMemo(() => getFaviconCandidates(url, favicon), [url, favicon]);

  useEffect(() => {
    setCandidateIndex(0);
  }, [url, favicon]);

  if (isLocal) {
    return <FileCode className="h-4 w-4 text-blue-500 shrink-0" />;
  }

  const currentSrc = candidates[candidateIndex];
  if (currentSrc) {
    return (
      <img
        key={`${url}-${currentSrc}`}
        src={currentSrc}
        alt=""
        onError={() => setCandidateIndex((prev) => prev + 1)}
        onLoad={(e) => {
          const img = e.currentTarget;
          if (currentSrc.includes("google.com/s2/favicons") && img.naturalWidth === 16 && img.naturalHeight === 16) {
            setCandidateIndex((prev) => prev + 1);
          }
        }}
        className="h-4 w-4 rounded shrink-0 object-contain"
      />
    );
  }

  return <Globe className="h-4 w-4 text-muted-foreground shrink-0" />;
}

function HistoryRow({ item, copiedUrl, onNavigate, onCopy, onDelete }: HistoryRowProps) {
  const { t, language } = useTranslation();
  const { settings } = useAppSettings();

  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onNavigate(item.url);
        }
      }}
      onClick={() => onNavigate(item.url)}
      className="group flex items-center justify-between p-2 rounded-lg hover:bg-muted/70 border border-transparent hover:border-border/50 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-0 transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
        <BrowserItemFavicon url={item.url} favicon={item.favicon} />
        <div className="min-w-0 flex-1 text-left">
          <div className="font-medium text-foreground truncate group-hover:text-primary transition-colors">
            {item.title || getHostName(item.url)}
          </div>
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="truncate">{getHostName(item.url)}</span>
            <span className="shrink-0 opacity-70">
              {formatTime(item.timestamp, settings.timeFormat, language)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={(e) => onCopy(item.url, e)}
              className="p-1 rounded-md hover:bg-background text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              aria-label={t("webViewer.copyUrl")}
            >
              {copiedUrl === item.url ? (
                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent>{t("webViewer.copyUrl")}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={(e) => onDelete(item.id, e)}
              className="p-1 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
              aria-label={t("webViewer.deleteHistoryItem")}
            >
              <X className="h-3 w-3" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{t("webViewer.deleteHistoryItem")}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
