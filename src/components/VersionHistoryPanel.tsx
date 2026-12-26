import React, { useState, useEffect, useMemo, memo } from "react";
import { motion } from "framer-motion";
import {
  History,
  X,
  Plus,
  Clock,
  RotateCcw,
  Copy,
  Trash2,
  Columns2,
  Check,
  Pin,
  PinOff,
  MoreHorizontal,
} from "@/components/shared/AppIcon";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/shared/EmptyState";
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
import { useTranslation } from "@/hooks/useTranslation";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useToast } from "@/hooks/use-toast";
import {
  type Note,
  isSystemGeneratedUntitledName,
  extractBaseTitleFromFileName,
} from "@/hooks/useNotes";
import {
  getNoteVersionHistory,
  saveVersionSnapshot,
  toggleVersionSnapshotPin,
  deleteVersionSnapshot,
  groupVersionSnapshots,
  loadWorkspaceHistoryFromDisk,
  deleteWorkspaceHistoryFromDisk,
  getNoteRelativePath,
  getStorageKey,
  getPathStorageKey,
  type NoteVersionSnapshot,
} from "@/lib/versionHistoryStorage";
import { countWords } from "@/lib/wordCount";
import { formatRelativeDateTime, formatTime } from "@/lib/dateTimeFormatter";

interface VersionHistoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  note: Note | null;
  activeVersionId?: string | null;
  currentWordCount?: number;
  currentCharCount?: number;
  onManualSnapshot?: () => NoteVersionSnapshot | null;
  onRestoreVersion: (version: NoteVersionSnapshot) => void;
  onCompareVersion: (version: NoteVersionSnapshot) => void;
}

function VersionHistoryPanelComponent({
  isOpen,
  onClose,
  note,
  activeVersionId = null,
  currentWordCount,
  currentCharCount,
  onManualSnapshot,
  onRestoreVersion,
  onCompareVersion,
}: VersionHistoryPanelProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const { toast } = useToast();

  const [history, setHistory] = useState<NoteVersionSnapshot[]>([]);
  const [confirmRestoreVersion, setConfirmRestoreVersion] = useState<NoteVersionSnapshot | null>(null);
  const [confirmDeleteVersion, setConfirmDeleteVersion] = useState<NoteVersionSnapshot | null>(null);
  const [copiedVersionId, setCopiedVersionId] = useState<string | null>(null);

  const isTh = settings.language === "th";

  // Reload version history whenever note changes or panel opens
  useEffect(() => {
    if (isOpen && note) {
      const currentList = getNoteVersionHistory(note);
      if (currentList.length > 0) {
        setHistory(currentList);
      } else {
        setHistory([]);
        const relPath = getNoteRelativePath(note);
        if (relPath) {
          void loadWorkspaceHistoryFromDisk(null, relPath).then((diskList) => {
            if (diskList && diskList.length > 0) {
              const rawFileName = note.fileName || relPath.split("/").pop() || "";
              const baseName = extractBaseTitleFromFileName(rawFileName);
              const isUntitled = isSystemGeneratedUntitledName(baseName);
              const validList = diskList.filter((s) => {
                if (isUntitled) {
                  if (note.id && s.noteId && s.noteId !== note.id) return false;
                  if (note.createdAt && s.timestamp < note.createdAt - 2000) return false;
                } else if (note.createdAt && s.timestamp < note.createdAt - 5000 && note.id && s.noteId && s.noteId !== note.id) {
                  return false;
                }
                return true;
              });

              if (validList.length > 0) {
                try {
                  const storage = typeof localStorage !== "undefined" ? localStorage : null;
                  if (storage) {
                    if (note.id) storage.setItem(getStorageKey(note.id), JSON.stringify(validList));
                    storage.setItem(getPathStorageKey(relPath), JSON.stringify(validList));
                  }
                } catch { /* ignore */ }
                setHistory(validList);
              } else if (isUntitled && diskList.length > 0) {
                void deleteWorkspaceHistoryFromDisk(null, relPath);
              }
            }
          });
        }
      }
    }
  }, [isOpen, note?.id, note?.updatedAt, note?.fileName, note?.folderPath]);

  // Listen for real-time version snapshot updates (e.g. auto snapshots saved in background)
  useEffect(() => {
    if (!isOpen || !note) return;
    const handleSnapshotSaved = (e: Event) => {
      const customEvent = e as CustomEvent<{ noteId?: string }>;
      if (!customEvent.detail?.noteId || customEvent.detail.noteId === note.id) {
        setHistory(getNoteVersionHistory(note));
      }
    };
    window.addEventListener("luno:version-snapshot-saved", handleSnapshotSaved);
    return () => {
      window.removeEventListener("luno:version-snapshot-saved", handleSnapshotSaved);
    };
  }, [isOpen, note]);

  const handleManualSnapshot = () => {
    if (!note) return;
    const snap = onManualSnapshot
      ? onManualSnapshot()
      : saveVersionSnapshot(note, "manual", undefined, true, currentWordCount, currentCharCount);

    if (snap) {
      setHistory(getNoteVersionHistory(note));
      const timeLabel = formatSnapshotTime(snap.timestamp);
      toast({
        title: t("versionHistoryPanel.snapshotSaved"),
        description: `${t("versionHistoryPanel.manualSnapshot")} • ${timeLabel}`,
      });
    } else {
      toast({
        title: t("versionHistoryPanel.snapshotSaved"),
        description: t("saveStatus.saved"),
      });
    }
  };

  const handleConfirmRestore = () => {
    if (!confirmRestoreVersion || !note) return;
    onRestoreVersion(confirmRestoreVersion);
    setConfirmRestoreVersion(null);
    setHistory(getNoteVersionHistory(note));
  };

  const handleConfirmDelete = () => {
    if (!confirmDeleteVersion || !note) return;
    const target = confirmDeleteVersion;
    deleteVersionSnapshot(note, target.id);
    setHistory(getNoteVersionHistory(note));
    setConfirmDeleteVersion(null);

    const timeLabel = formatSnapshotTime(target.timestamp);
    const triggerLabel =
      target.label ||
      (target.trigger === "manual"
        ? t("versionHistoryPanel.manualSnapshot")
        : target.trigger === "pre-restore"
        ? t("versionHistoryPanel.preRestoreBackup")
        : t("versionHistoryPanel.autoSnapshot"));

    toast({
      title: t("versionHistoryPanel.deleteSuccess"),
      description: `${triggerLabel} • ${timeLabel}`,
    });
  };

  const handleTogglePin = (ver: NoteVersionSnapshot) => {
    if (!note) return;
    toggleVersionSnapshotPin(note, ver.id);
    setHistory(getNoteVersionHistory(note));
  };

  const handleCopy = async (ver: NoteVersionSnapshot, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await navigator.clipboard.writeText(ver.content || "");
      setCopiedVersionId(ver.id);
      const timeLabel = formatSnapshotTime(ver.timestamp);
      const triggerLabel =
        ver.label ||
        (ver.trigger === "manual"
          ? t("versionHistoryPanel.manualSnapshot")
          : ver.trigger === "pre-restore"
          ? t("versionHistoryPanel.preRestoreBackup")
          : t("versionHistoryPanel.autoSnapshot"));
      toast({
        title: t("versionHistoryPanel.contentCopied"),
        description: `${triggerLabel} • ${timeLabel}`,
      });
      setTimeout(() => setCopiedVersionId(null), 2000);
    } catch {
      /* ignore */
    }
  };

  const pinnedHistory = useMemo(() => {
    return history
      .filter((v) => Boolean(v.isPinned))
      .sort((a, b) => (b.pinnedAt ?? 0) - (a.pinnedAt ?? 0) || b.timestamp - a.timestamp);
  }, [history]);

  const unpinnedHistory = useMemo(() => {
    return history.filter((v) => !v.isPinned);
  }, [history]);

  const groupedHistory = useMemo(() => {
    return groupVersionSnapshots(
      unpinnedHistory,
      settings.dateFormat,
      settings.language,
      {
        today: t("versionHistoryPanel.today"),
        yesterday: t("versionHistoryPanel.yesterday"),
        lastWeek: t("versionHistoryPanel.lastWeek"),
        lastMonth: t("versionHistoryPanel.lastMonth"),
        older: t("versionHistoryPanel.older"),
      }
    );
  }, [unpinnedHistory, settings.dateFormat, settings.language, isTh, t]);

  const hasAnySnapshots = pinnedHistory.length > 0 || groupedHistory.length > 0;

  const formatSnapshotTime = (ts: number) => {
    return formatRelativeDateTime(ts, settings.dateFormat, settings.timeFormat, settings.language);
  };

  const renderVersionItem = (ver: NoteVersionSnapshot, isSingleDay: boolean) => {
    const isCopied = copiedVersionId === ver.id;
    const isPinned = Boolean(ver.isPinned);
    const isActive = activeVersionId === ver.id;
    const triggerLabel =
      ver.trigger === "manual"
        ? t("versionHistoryPanel.manualSnapshot")
        : ver.trigger === "pre-restore"
        ? t("versionHistoryPanel.preRestoreBackup")
        : t("versionHistoryPanel.autoSnapshot");

    const timeLabel = isSingleDay
      ? formatTime(ver.timestamp, settings.timeFormat, settings.language)
      : formatRelativeDateTime(ver.timestamp, settings.dateFormat, settings.timeFormat, settings.language);
    const pinLabel = isPinned ? t("versionHistoryPanel.unpinVersion") : t("versionHistoryPanel.pinVersion");

    return (
      <ContextMenu key={ver.id}>
        <ContextMenuTrigger asChild>
          <div
            data-version-card="true"
            data-version-pinned={isPinned ? "true" : "false"}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onCompareVersion(ver);
              }
            }}
            onClick={() => onCompareVersion(ver)}
            className={`group relative flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isActive
                ? "bg-sidebar-accent text-foreground font-semibold"
                : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
            }`}
          >
            <div className="min-w-0 flex-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className={`truncate text-[13px] leading-snug ${
                      isActive ? "font-semibold text-primary" : "font-normal"
                    }`}
                  >
                    {timeLabel}
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  {formatSnapshotTime(ver.timestamp)}
                </TooltipContent>
              </Tooltip>
              <div className="mt-0.5 truncate text-[10.5px] font-normal leading-tight text-muted-foreground/80">
                {ver.label || triggerLabel} · {ver.wordCount || 0} {t("versionHistory.words")}
              </div>
            </div>

            <div
              className="shrink-0"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("versionHistoryPanel.moreOptions")}
                        data-version-history-menu-btn="true"
                        onClick={(e) => e.stopPropagation()}
                        className="h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent data-[state=open]:text-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 transition-opacity cursor-pointer [&_svg]:size-3.5"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={4}>
                    {t("versionHistoryPanel.moreOptions")}
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent
                  align="end"
                  className="w-48"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <DropdownMenuItem
                    onSelect={() => handleTogglePin(ver)}
                    className="gap-2"
                  >
                    {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                    <span>{pinLabel}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => onCompareVersion(ver)}
                    className="gap-2"
                  >
                    <Columns2 className="h-4 w-4" />
                    <span>{t("versionHistoryPanel.compare")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      void handleCopy(ver);
                    }}
                    className="gap-2"
                  >
                    {isCopied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
                    <span>{t("versionHistoryPanel.copyContent")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setConfirmRestoreVersion(ver)}
                    className="gap-2"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{t("versionHistoryPanel.restore")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setConfirmDeleteVersion(ver)}
                    className="gap-2 text-destructive focus:text-destructive"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                    <span>{t("versionHistoryPanel.deleteVersion")}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-48">
          <ContextMenuItem
            onSelect={() => handleTogglePin(ver)}
            className="gap-2"
          >
            {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            <span>{pinLabel}</span>
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() => onCompareVersion(ver)}
            className="gap-2"
          >
            <Columns2 className="h-4 w-4" />
            <span>{t("versionHistoryPanel.compare")}</span>
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() => {
              void handleCopy(ver);
            }}
            className="gap-2"
          >
            {isCopied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
            <span>{t("versionHistoryPanel.copyContent")}</span>
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() => setConfirmRestoreVersion(ver)}
            className="gap-2"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{t("versionHistoryPanel.restore")}</span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            variant="destructive"
            onSelect={() => setConfirmDeleteVersion(ver)}
            className="gap-2 text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4 text-destructive" />
            <span>{t("versionHistoryPanel.deleteVersion")}</span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    );
  };

  if (!note || !isOpen) return null;

  return (
    <motion.aside
      data-version-history-panel="true"
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 268, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="h-full w-[268px] shrink-0 border-l border-border bg-background flex flex-col select-none overflow-hidden"
    >
      {/* Header Bar */}
      <div
        data-version-history-header="true"
        className="flex h-10 items-center justify-between border-b border-border/40 px-3.5 shrink-0"
      >
        <div className="flex items-center gap-2 text-[13px] font-bold text-foreground">
          <History className="h-4 w-4 text-primary" />
          <span>{t("versionHistoryPanel.title")}</span>
        </div>

        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleManualSnapshot}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4"
                aria-label={t("versionHistoryPanel.saveSnapshot")}
              >
                <Plus className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={4}>{t("versionHistoryPanel.saveSnapshot")}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4"
                aria-label={t("common.close")}
              >
                <X className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={4}>{t("common.close")}</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Snapshot List */}
      <div className={`flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 ${!hasAnySnapshots ? "flex flex-col" : ""}`}>
        {/* Current State Card */}
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-2 space-y-0.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold text-primary">
              <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
              {t("versionHistoryPanel.currentVersion")}
            </span>
            <span className="text-[10px] text-muted-foreground font-medium">
              {currentWordCount !== undefined ? currentWordCount : countWords(note.content || "")} {t("versionHistory.words")}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {formatSnapshotTime(note.updatedAt || Date.now())}
          </p>
        </div>

        {/* History Items Grouped by Pinned & Date Subheadings */}
        {hasAnySnapshots ? (
          <div className="space-y-3 pt-0.5">
            <div className="px-2.5 text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
              <span>{t("versionHistoryPanel.savedVersions")}</span>
              <span className="text-[10px] text-muted-foreground/85 font-medium">
                {history.length} {t(history.length === 1 ? "versionHistory.versionSingular" : "versionHistory.versionPlural")}
              </span>
            </div>

            {pinnedHistory.length > 0 && (
              <div className="space-y-1 luno-section-enter" data-version-history-section="pinned">
                <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground shrink-0 select-none">
                  {t("versionHistoryPanel.pinnedVersions")}
                </div>
                <div className="space-y-0.5">
                  {pinnedHistory.map((ver) => renderVersionItem(ver, false))}
                </div>
              </div>
            )}

            {groupedHistory.map((group) => {
              const isSingleDay =
                group.id === "today" || group.id === "yesterday" || group.id.startsWith("date_");

              return (
                <div key={group.id} className="space-y-1" data-version-history-section={group.id}>
                  <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground shrink-0 select-none">
                    {group.title}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((ver) => renderVersionItem(ver, isSingleDay))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Clock />}
            title={t("versionHistoryPanel.noVersions")}
            description={t("versionHistoryPanel.noVersionsDesc")}
            variant="compact"
          />
        )}
      </div>

      {/* Restore Confirmation Dialog */}
      <AlertDialog open={Boolean(confirmRestoreVersion)} onOpenChange={(open) => !open && setConfirmRestoreVersion(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("versionHistoryPanel.confirmRestoreTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("versionHistoryPanel.confirmRestoreDesc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRestore} className="bg-primary text-primary-foreground">
              {t("versionHistoryPanel.restore")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={Boolean(confirmDeleteVersion)} onOpenChange={(open) => !open && setConfirmDeleteVersion(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("versionHistoryPanel.confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>{t("common.deleteConfirm")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.aside>
  );
}

export default memo(VersionHistoryPanelComponent);
