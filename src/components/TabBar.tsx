import React, { useCallback, useEffect, useRef, useState, useMemo, memo } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import {
  X,
  FileText,
  FileCode,
  Plus,
  FileImage,
  File,
  FolderArchive,
  Settings,
  Globe,
  Home,
  RotateCw,
  Copy,
  ArrowRightToLine,
  Layers,
  Folder,
  Link as LinkIcon,
} from "@/components/shared/AppIcon";
import { SparklesIcon as Sparkles } from "@/components/icons/SparklesIcon";
import type { Note } from "@/hooks/useNotes";
import { Columns2Icon } from "@/components/icons/Columns2Icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getFaviconCandidates } from "@/lib/faviconUtils";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
} from "@/components/ui/context-menu";
import WindowControls from "@/components/WindowControls";
import { PanelRightCloseIcon } from "@/components/icons/PanelRightCloseIcon";
import { renderCustomIcon, getToolbarIcon } from "@/lib/iconPacks";
import { NoteIcon as SharedNoteIcon } from "@/components/shared/NoteIcon";
import { isSystemTab as checkIsSystemTab, isWebViewerTab } from "@/lib/systemTabs";
import { useAppSettings } from "@/hooks/useAppSettings";
import { toast } from "@/hooks/use-toast";
import { APP_VERSION } from "@/lib/appVersion";
import { copyToClipboard } from "@/lib/clipboardUtils";
import { getNoteDisplayName } from "@/lib/fileIconUtils";
import {
  type TabPaneId,
  LUNO_TAB_DRAG_MIME,
  clearActiveTabDrag,
  getActiveTabDrag,
  hasTabDragData,
  readTabDragPayload,
  serializeTabDragPayload,
  setActiveTabDrag,
  subscribeActiveTabDrag,
} from "@/lib/splitTabTransfer";

interface TabBarProps {
  tabs: Note[];
  activeTabId: string | null;
  paneId?: TabPaneId;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCloseOtherTabs?: (keepId: string) => void;
  onCloseAllTabs?: () => void;
  onCloseTabsToRight?: (targetId: string) => void;
  onDuplicateTab?: (note: Note) => void;
  onReloadTab?: (id: string) => void;
  onSplitTab?: (id: string) => void;
  onNewTab?: () => void;
  onReorderTabs?: (fromIndex: number, toIndex: number) => void;
  onMoveTabFromPane?: (tabId: string, sourcePane: TabPaneId, targetIndex?: number) => void;
  showWindowControls?: boolean;
  onCloseSplit?: () => void;
}

function WebFaviconIcon({ note, isActive }: { note: Note; isActive: boolean }) {
  const [candidateIndex, setCandidateIndex] = useState(0);
  const cls = `h-3.5 w-3.5 shrink-0 transition-colors ${isActive ? "text-primary" : "text-muted-foreground/70"}`;

  const url = note.url || (note.id.startsWith("web:") ? note.id.replace(/^web:/, "") : "");
  const candidates = useMemo(() => {
    return getFaviconCandidates(url, note.faviconUrl);
  }, [url, note.faviconUrl]);

  // Reset candidate index when note URL or explicit favicon changes
  useEffect(() => {
    setCandidateIndex(0);
  }, [note.id, url, note.faviconUrl]);

  const currentSrc = candidates[candidateIndex];

  if (currentSrc) {
    return (
      <img
        key={`${note.id}-${currentSrc}`}
        src={currentSrc}
        alt=""
        onError={() => setCandidateIndex((prev) => prev + 1)}
        onLoad={(e) => {
          const img = e.currentTarget;
          // Google S2 returns a 16x16 default blue globe image when no favicon is found.
          // Since sz=32 was requested, genuine favicons are 32x32. Reject the fallback 16x16 globe.
          if (currentSrc.includes("google.com/s2/favicons") && img.naturalWidth === 16 && img.naturalHeight === 16) {
            setCandidateIndex((prev) => prev + 1);
          }
        }}
        className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain"
      />
    );
  }

  return <Globe className={cls} />;
}

function NoteIcon({ note, isActive, pack }: { note: Note; isActive: boolean; pack: any; settings?: any }) {
  return (
    <SharedNoteIcon
      note={note}
      className="h-3.5 w-3.5 transition-colors"
      active={isActive}
      colorClassName={isActive ? "text-primary" : "text-muted-foreground/70"}
      iconPack={pack}
      webIcon={<WebFaviconIcon note={note} isActive={isActive} />}
    />
  );
}

interface TabItemProps {
  note: Note;
  index: number;
  totalTabs: number;
  isActive: boolean;
  pack: any;
  settings: any;
  label: string;
  isDragging: boolean;
  dropIndicatorSide: "left" | "right" | null;
  activeTabRef: React.RefObject<HTMLDivElement | null> | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCloseOtherTabs?: (keepId: string) => void;
  onCloseAllTabs?: () => void;
  onCloseTabsToRight?: (targetId: string) => void;
  onDuplicateTab?: (note: Note) => void;
  onReloadTab?: (id: string) => void;
  onNewTab?: () => void;
  onSplitTab?: (id: string) => void;
  onDragStart: (e: React.DragEvent, index: number, tabId: string) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
  onDragEnd: () => void;
  t: (key: string, ...args: any[]) => string;
}

const TabItem = React.memo(function TabItem({
  note,
  index,
  totalTabs,
  isActive,
  pack,
  settings,
  label,
  isDragging,
  dropIndicatorSide,
  activeTabRef,
  onSelectTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
  onCloseTabsToRight,
  onDuplicateTab,
  onReloadTab,
  onNewTab,
  onSplitTab,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  t,
}: TabItemProps) {
  const isWebViewer = isWebViewerTab(note);
  const isSystemTab = checkIsSystemTab(note);

  const handleReload = useCallback(() => {
    window.dispatchEvent(new CustomEvent("luno:reload-web-tab", { detail: { tabId: note.id } }));
    onReloadTab?.(note.id);
  }, [note.id, onReloadTab]);

  const handleCopyUrl = useCallback(() => {
    const url = note.url || (note.id.startsWith("web:") ? note.id.replace(/^web:/, "") : "");
    if (url) {
      void copyToClipboard(url);
      toast({
        title: t("common.copied"),
        description: url,
      });
    }
  }, [note, t]);

  const handleCopyRelativePath = useCallback(async () => {
    if (isSystemTab) return;
    const path = note.fileName ? (note.folderPath ? `${note.folderPath}/${note.fileName}` : note.fileName) : "";
    if (path) {
      await copyToClipboard(path);
      toast({
        title: t("editor.copiedRelativePath"),
        description: path,
      });
    }
  }, [isSystemTab, note, t]);

  const handleCopyAbsolutePath = useCallback(async () => {
    if (isSystemTab) return;
    const electronAPI = (window as unknown as { electronAPI?: Record<string, any> }).electronAPI;
    let ws = "";
    if (electronAPI?.getSavedWorkspace) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        ws = (saved?.folderPath || saved?.path || "") as string;
      } catch { /* ignore */ }
    }
    const rel = note.fileName ? (note.folderPath ? `${note.folderPath}/${note.fileName}` : note.fileName) : "";
    const cleanWs = ws.replace(/[\\/]+$/, "");
    const full = cleanWs ? (rel ? `${cleanWs}/${rel.replace(/^[\\/]+/, "")}` : cleanWs) : rel;
    if (full) {
      await copyToClipboard(full);
      toast({
        title: t("editor.copiedAbsolutePath"),
        description: full,
      });
    }
  }, [isSystemTab, note, t]);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={isActive ? activeTabRef : null}
          draggable
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
          onDragStart={(e) => onDragStart(e, index, note.id)}
          onDragOver={(e) => onDragOver(e, index)}
          onDrop={(e) => onDrop(e, index)}
          onDragEnd={onDragEnd}
          onAuxClick={(e) => {
            if (e.button === 1) {
              e.preventDefault();
              onCloseTab(note.id);
            }
          }}
          data-tab-item="true"
          data-tab-id={note.id}
          data-active={isActive ? "true" : "false"}
          data-drop-indicator={dropIndicatorSide ?? undefined}
          className={`relative group flex flex-1 min-w-[40px] max-w-[196px] cursor-pointer items-center gap-1.5 rounded-t-xl px-3 py-2 text-[12.5px] transition-all duration-150 luno-tab-enter ${
            isDragging ? "opacity-40 scale-[0.98] bg-muted/60" : ""
          } ${
            isActive
              ? "bg-background text-foreground font-semibold"
              : "text-muted-foreground/80 hover:text-foreground hover:bg-background/40 font-medium"
          }`}
          onClick={() => onSelectTab(note.id)}
        >
          {dropIndicatorSide === "left" && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-1.5 bottom-1.5 z-20 w-0.5 rounded-full bg-primary"
            />
          )}
          {dropIndicatorSide === "right" && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-1.5 bottom-1.5 z-20 w-0.5 rounded-full bg-primary"
            />
          )}
          <NoteIcon note={note} isActive={isActive} pack={pack} settings={settings} />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {isActive && (
            <>
              <span data-tab-corner="left" aria-hidden="true" />
              <span data-tab-corner="right" aria-hidden="true" />
            </>
          )}

          {/* Action buttons (Split + Close right next to each other) */}
          <div className="ml-auto flex items-center gap-0.5 shrink-0">
            {onSplitTab && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("editor.splitTab")}
                    className="rounded-md p-0.5 opacity-0 transition-opacity hover:bg-muted group-hover:opacity-70 group-focus-within:opacity-70 focus-visible:opacity-100 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-muted-foreground hover:text-foreground"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSplitTab(note.id);
                    }}
                  >
                    <Columns2Icon className="h-3 w-3" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("editor.splitTab")}</TooltipContent>
              </Tooltip>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t("editor.closeTab")}
                  className={`rounded-md p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isActive
                      ? "text-muted-foreground hover:text-foreground hover:bg-muted/80"
                      : "opacity-0 group-hover:opacity-70 group-focus-within:opacity-70 focus-visible:opacity-100 hover:opacity-100 text-muted-foreground hover:bg-muted"
                  }`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(note.id);
                  }}
                >
                  <X className="h-3 w-3" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("editor.closeTab")}</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="w-60 rounded-xl p-1.5 shadow-xl border border-border/80 bg-popover text-popover-foreground">
        {/* Section 1: New Tab / Reload / Duplicate / Split */}
        {onNewTab && (
          <ContextMenuItem
            className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
            onClick={() => onNewTab()}
          >
            <Plus className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">{t("editor.newTab")}</span>
            <ContextMenuShortcut>Ctrl+N</ContextMenuShortcut>
          </ContextMenuItem>
        )}

        {isWebViewer && (
          <ContextMenuItem
            className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
            onClick={handleReload}
          >
            <RotateCw className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">{t("editor.reloadTab")}</span>
            <ContextMenuShortcut>Ctrl+R</ContextMenuShortcut>
          </ContextMenuItem>
        )}

        {!isSystemTab && onDuplicateTab && (
          <ContextMenuItem
            className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
            onClick={() => onDuplicateTab(note)}
          >
            <Copy className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">{t("editor.duplicateTab")}</span>
          </ContextMenuItem>
        )}

        {onSplitTab && (
          <ContextMenuItem
            className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
            onClick={() => onSplitTab(note.id)}
          >
            <Columns2Icon className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">{t("editor.splitTab")}</span>
          </ContextMenuItem>
        )}

        {/* Section 2: Copy link / path */}
        {isWebViewer ? (
          <>
            <ContextMenuSeparator className="my-1 bg-border/60" />
            <ContextMenuItem
              className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
              onClick={handleCopyUrl}
            >
              <Globe className="h-4 w-4 text-muted-foreground" />
              <span className="flex-1">{t("editor.copyUrl")}</span>
            </ContextMenuItem>
          </>
        ) : (!isSystemTab && note.fileName) ? (
          <>
            <ContextMenuSeparator className="my-1 bg-border/60" />
            <ContextMenuSub>
              <ContextMenuSubTrigger className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer">
                <LinkIcon className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">{t("sidebar.copyPath")}</span>
              </ContextMenuSubTrigger>
              <ContextMenuSubContent className="w-48 rounded-xl">
                <ContextMenuItem
                  className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
                  onClick={handleCopyRelativePath}
                >
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1">{t("editor.copyRelativePath")}</span>
                </ContextMenuItem>
                <ContextMenuItem
                  className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
                  onClick={() => void handleCopyAbsolutePath()}
                >
                  <Folder className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1">{t("editor.copyAbsolutePath")}</span>
                </ContextMenuItem>
              </ContextMenuSubContent>
            </ContextMenuSub>
          </>
        ) : null}

        {/* Section 3: Close actions (Non-destructive neutral styling) */}
        <ContextMenuSeparator className="my-1 bg-border/60" />

        <ContextMenuItem
          className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
          onClick={() => onCloseTab(note.id)}
        >
          <X className="h-4 w-4 text-muted-foreground" />
          <span className="flex-1">{t("editor.closeTab")}</span>
          <ContextMenuShortcut>Ctrl+W</ContextMenuShortcut>
        </ContextMenuItem>

        {onCloseOtherTabs && (
          <ContextMenuItem
            disabled={totalTabs <= 1}
            className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
            onClick={() => onCloseOtherTabs(note.id)}
          >
            <Layers className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">{t("editor.closeOtherTabs")}</span>
          </ContextMenuItem>
        )}

        {onCloseTabsToRight && (
          <ContextMenuItem
            disabled={index >= totalTabs - 1}
            className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
            onClick={() => onCloseTabsToRight(note.id)}
          >
            <ArrowRightToLine className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">{t("editor.closeTabsToRight")}</span>
          </ContextMenuItem>
        )}

        {onCloseAllTabs && (
          <ContextMenuItem
            className="px-3 py-1.5 text-[13px] gap-2.5 rounded-lg cursor-pointer"
            onClick={() => onCloseAllTabs()}
          >
            <X className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">{t("editor.closeAllTabs")}</span>
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
});

function TabBarComponent({
  tabs,
  activeTabId,
  paneId = "main",
  onSelectTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
  onCloseTabsToRight,
  onDuplicateTab,
  onReloadTab,
  onSplitTab,
  onNewTab,
  onReorderTabs,
  onMoveTabFromPane,
  showWindowControls = true,
  onCloseSplit,
}: TabBarProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const pack = settings?.iconPack || "lucide";

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [crossDropIndex, setCrossDropIndex] = useState<number | null>(null);
  const [isAnyTabDragging, setIsAnyTabDragging] = useState<boolean>(() => getActiveTabDrag() !== null);
  const crossDropIndexRef = useRef<number | null>(null);
  crossDropIndexRef.current = crossDropIndex;

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const activeTabRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTabRef.current && scrollRef.current) {
      activeTabRef.current.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [activeTabId]);

  useEffect(() => {
    return subscribeActiveTabDrag((drag) => {
      setIsAnyTabDragging(Boolean(drag));
      if (!drag) {
        setDraggedIndex(null);
        setCrossDropIndex(null);
      }
    });
  }, []);

  const handleDragStart = useCallback(
    (e: React.DragEvent, index: number, tabId: string) => {
      const payload = { tabId, sourcePane: paneId, sourceIndex: index };
      setDraggedIndex(index);
      setCrossDropIndex(null);
      setActiveTabDrag(payload);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData(LUNO_TAB_DRAG_MIME, serializeTabDragPayload(payload));
      e.dataTransfer.setData("text/plain", String(index));
    },
    [paneId]
  );

  const computeInsertIndex = useCallback((e: React.DragEvent, index: number) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (rect.width > 0 && e.clientX < rect.left + rect.width / 2) {
      return index;
    }
    return index + 1;
  }, []);

  const handleItemDragOver = useCallback(
    (e: React.DragEvent, index: number) => {
      if (!hasTabDragData(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";

      const activeDrag = getActiveTabDrag();
      const isCrossPane =
        (activeDrag !== null && activeDrag.sourcePane !== paneId) ||
        (activeDrag === null && draggedIndex === null);

      if (isCrossPane) {
        if (!onMoveTabFromPane) return;
        const insertIdx = computeInsertIndex(e, index);
        setCrossDropIndex(insertIdx);
        return;
      }

      setCrossDropIndex(null);
      setDraggedIndex((prevDragged) => {
        if (prevDragged !== null && prevDragged !== index) {
          onReorderTabs?.(prevDragged, index);
          if (activeDrag && activeDrag.sourcePane === paneId) {
            setActiveTabDrag({ ...activeDrag, sourceIndex: index });
          }
          return index;
        }
        return prevDragged;
      });
    },
    [paneId, draggedIndex, onMoveTabFromPane, onReorderTabs, computeInsertIndex]
  );

  const handleBarDragOver = useCallback(
    (e: React.DragEvent) => {
      if (!hasTabDragData(e.dataTransfer)) return;
      const activeDrag = getActiveTabDrag();
      if (activeDrag && activeDrag.sourcePane === paneId) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        return;
      }
      if (!onMoveTabFromPane) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setCrossDropIndex(tabs.length);
    },
    [paneId, onMoveTabFromPane, tabs.length]
  );

  const handleBarDragLeave = useCallback((e: React.DragEvent) => {
    const nextTarget = e.relatedTarget as Node | null;
    if (nextTarget && e.currentTarget.contains(nextTarget)) {
      return;
    }
    setCrossDropIndex(null);
  }, []);

  const handleItemDrop = useCallback(
    (e: React.DragEvent, index: number) => {
      if (!hasTabDragData(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();

      const payload = readTabDragPayload(e.dataTransfer);
      const targetIdx = crossDropIndexRef.current ?? computeInsertIndex(e, index);
      setDraggedIndex(null);
      setCrossDropIndex(null);
      clearActiveTabDrag();

      if (payload && payload.sourcePane !== paneId && onMoveTabFromPane) {
        onMoveTabFromPane(payload.tabId, payload.sourcePane, targetIdx);
      }
    },
    [paneId, onMoveTabFromPane, computeInsertIndex]
  );

  const handleBarDrop = useCallback(
    (e: React.DragEvent) => {
      if (!hasTabDragData(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();

      const payload = readTabDragPayload(e.dataTransfer);
      const targetIdx = crossDropIndexRef.current ?? tabs.length;
      setDraggedIndex(null);
      setCrossDropIndex(null);
      clearActiveTabDrag();

      if (payload && payload.sourcePane !== paneId && onMoveTabFromPane) {
        onMoveTabFromPane(payload.tabId, payload.sourcePane, targetIdx);
      }
    },
    [paneId, onMoveTabFromPane, tabs.length]
  );

  const handleDragEnd = useCallback(() => {
    setDraggedIndex(null);
    setCrossDropIndex(null);
    clearActiveTabDrag();
  }, []);

  return (
      <div
        data-tabbar="true"
        data-tabbar-pane={paneId}
        data-tabbar-drop-active={crossDropIndex !== null ? "true" : undefined}
        onDragOver={handleBarDragOver}
        onDragLeave={handleBarDragLeave}
        onDrop={handleBarDrop}
        className={`relative flex items-center justify-between h-10 select-none shrink-0 transition-colors ${
          crossDropIndex !== null ? "bg-primary/[0.08]" : "bg-sidebar-accent/50"
        }`}
        style={{ WebkitAppRegion: isAnyTabDragging ? "no-drag" : "drag" } as React.CSSProperties}
      >
        <div
          ref={scrollRef}
          data-tabbar-scroll="true"
          className="no-scrollbar relative flex items-end gap-0.5 overflow-x-auto px-3.5 pt-1 self-stretch flex-1 min-w-0"
        >
          {tabs.length === 0 ? (
            <div
              data-tab-item="true"
              data-active="true"
              style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
              className="group flex flex-1 min-w-[40px] max-w-[196px] cursor-pointer items-center gap-2 rounded-t-xl px-3 py-2 text-[12.5px] transition-all duration-150 bg-background text-foreground font-semibold"
            >
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate">{t("editor.newTab")}</span>
              <span data-tab-corner="left" aria-hidden="true" />
              <span data-tab-corner="right" aria-hidden="true" />
            </div>
          ) : (
            tabs.map((note, index) => {
              const isActive = note.id === activeTabId;
              const isHome = note.id === "home" || note.id.startsWith("home:") || note.fileType === "home";
              const isTrash = note.id === "trash" || note.id.startsWith("trash:") || note.fileType === "trash";
              const isSettings = note.id === "settings" || note.id.startsWith("settings:") || note.fileType === "settings";
              const isHelp = note.id === "help" || note.id.startsWith("help:") || note.fileType === "help";
              const isLunoAi = note.id === "luno-ai" || note.id.startsWith("luno-ai:") || note.fileType === "luno-ai";
              const isTemplates = note.id === "templates" || note.id.startsWith("templates:") || note.fileType === "templates";
              const isRelations = note.id === "relations" || note.id.startsWith("relations:") || note.fileType === "relations";
              const isFavorites = note.id === "favorites" || note.id.startsWith("favorites:") || note.fileType === "favorites";
              const isTags = note.id === "tags" || note.id.startsWith("tags:") || note.fileType === "tags";
              const isWhatsNew = note.id === "whats-new" || note.id.startsWith("whats-new:") || note.fileType === "whats-new";
              const isWebViewer = note.fileType === "web-viewer" || note.id.startsWith("web:");
              const label = isHome
                ? (t("sidebar.home"))
                : isTrash
                ? (t("trash.title"))
                : isSettings
                ? (t("settings.title"))
                : isHelp
                ? (t("sidebar.help"))
                : isWhatsNew
                ? (note.title || note.fileName || `Luno Note v${APP_VERSION}`)
                : isLunoAi
                ? t("lunoAi.title")
                : isTemplates
                ? (t("sidebar.templates"))
                : isRelations
                ? (t("relations.title"))
                : isFavorites
                ? (t("sidebar.favorites"))
                : isTags
                ? (t("sidebar.tags"))
                : isWebViewer
                ? (note.title || note.fileName || t("webViewer.title"))
                : getNoteDisplayName(note, settings?.showFileExtensions === true, t("editor.untitled"));
              const isDragging = draggedIndex === index;
              const dropIndicatorSide: "left" | "right" | null =
                crossDropIndex === index
                  ? "left"
                  : crossDropIndex === index + 1 && index === tabs.length - 1
                  ? "right"
                  : null;

              return (
                <TabItem
                  key={note.id}
                  note={note}
                  index={index}
                  totalTabs={tabs.length}
                  isActive={isActive}
                  pack={pack}
                  settings={settings}
                  label={label}
                  isDragging={isDragging}
                  dropIndicatorSide={dropIndicatorSide}
                  activeTabRef={activeTabRef}
                  onSelectTab={onSelectTab}
                  onCloseTab={onCloseTab}
                  onCloseOtherTabs={onCloseOtherTabs}
                  onCloseAllTabs={onCloseAllTabs}
                  onCloseTabsToRight={onCloseTabsToRight}
                  onDuplicateTab={onDuplicateTab}
                  onReloadTab={onReloadTab}
                  onNewTab={onNewTab}
                  onSplitTab={onSplitTab}
                  onDragStart={handleDragStart}
                  onDragOver={handleItemDragOver}
                  onDrop={handleItemDrop}
                  onDragEnd={handleDragEnd}
                  t={t}
                />
              );
            })
          )}

          {onNewTab && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onNewTab}
                  aria-label={t("editor.newTab")}
                  style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground/80 hover:bg-background/60 hover:text-foreground transition-colors mb-1 ml-3"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("sidebar.newNote")}</TooltipContent>
            </Tooltip>
          )}
        </div>

        {/* Close Split & Custom Windows Controls (-, □, ✕) */}
        {(onCloseSplit || showWindowControls) && (
          <div className="flex items-center shrink-0">
            {onCloseSplit && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onCloseSplit}
                    aria-label={t("editor.closeSplit")}
                    style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-background/60 hover:text-foreground transition-colors mr-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <PanelRightCloseIcon className="h-3.5 w-3.5 pointer-events-none" />
                    <span className="sr-only">{t("editor.closeSplit")}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("editor.closeSplit")}</TooltipContent>
              </Tooltip>
            )}
            {showWindowControls && <WindowControls />}
          </div>
        )}
      </div>
  );
}

function areTabBarPropsEqual(prevProps: TabBarProps, nextProps: TabBarProps): boolean {
  if (prevProps.activeTabId !== nextProps.activeTabId) return false;
  if (prevProps.paneId !== nextProps.paneId) return false;
  if (prevProps.onSelectTab !== nextProps.onSelectTab) return false;
  if (prevProps.onCloseTab !== nextProps.onCloseTab) return false;
  if (prevProps.onCloseOtherTabs !== nextProps.onCloseOtherTabs) return false;
  if (prevProps.onCloseAllTabs !== nextProps.onCloseAllTabs) return false;
  if (prevProps.onCloseTabsToRight !== nextProps.onCloseTabsToRight) return false;
  if (prevProps.onSplitTab !== nextProps.onSplitTab) return false;
  if (prevProps.onNewTab !== nextProps.onNewTab) return false;
  if (prevProps.onReorderTabs !== nextProps.onReorderTabs) return false;
  if (prevProps.onMoveTabFromPane !== nextProps.onMoveTabFromPane) return false;
  if (prevProps.showWindowControls !== nextProps.showWindowControls) return false;
  if (prevProps.onCloseSplit !== nextProps.onCloseSplit) return false;

  const prevTabs = prevProps.tabs;
  const nextTabs = nextProps.tabs;
  if (prevTabs === nextTabs) return true;
  if (!prevTabs || !nextTabs || prevTabs.length !== nextTabs.length) return false;

  for (let i = 0; i < prevTabs.length; i++) {
    const p = prevTabs[i];
    const n = nextTabs[i];
    if (
      p.id !== n.id ||
      p.title !== n.title ||
      p.fileName !== n.fileName ||
      p.icon !== n.icon ||
      p.iconColor !== n.iconColor ||
      p.url !== n.url ||
      p.faviconUrl !== n.faviconUrl ||
      p.fileType !== n.fileType ||
      p.isLocked !== n.isLocked
    ) {
      return false;
    }
  }

  return true;
}

export default React.memo(TabBarComponent, areTabBarPropsEqual);
