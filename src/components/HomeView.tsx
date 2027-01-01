import React, { useState, useMemo, useRef, useEffect, useLayoutEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Plus,
  Calendar,
  ListTodo,
  Users,
  Briefcase,
  Lightbulb,
  FileText,
  FileCode,
  FileImage,
  File,
  Star,
  Sparkles,
  X,
  ArrowRight,
  Clock,
  LayoutTemplate,
  RotateCcw,
  Sun,
  Moon,
  CloudSun,
} from "@/components/shared/AppIcon";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppSettings } from "@/hooks/useAppSettings";
import { formatRelativeDateTime } from "@/lib/dateTimeFormatter";
import { parseFrontmatterAndTags, isMarkdownNote } from "@/lib/frontmatter";
import { getTagColorClass } from "@/lib/tagColors";
import { TIPS, getRandomTipIndex, getNextTipIndex } from "@/lib/tips";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { Note } from "@/hooks/useNotes";
import { renderCustomIcon, getToolbarIcon } from "@/lib/iconPacks";
import { NoteIcon as SharedNoteIcon } from "@/components/shared/NoteIcon";
import { NoteSharedIndicator } from "@/components/shared/NoteSharedIndicator";
import type { WorkspaceSharedState } from "@/lib/workspaceSharedItems";
import { NOTE_TEMPLATE_METADATA, getTemplateIcon, type NoteTemplateType } from "@/lib/templateMetadata";
import {
  TemplateMiniPreview,
  type TemplateMiniPreviewFormat,
} from "@/components/shared/TemplateMiniPreview";
import { isWorkspaceVisibleNote } from "@/lib/workspaceVisibility";
import {
  resolveVisibleRecentNotes,
  type WorkspaceRecentFileEntry,
} from "@/lib/workspaceRecentFiles";
import { getTitleOrFileDisplayName } from "@/lib/fileIconUtils";

interface HomeViewProps {
  notes: Note[];
  recentFiles?: WorkspaceRecentFileEntry[];
  onOpenNote: (noteId: string) => void;
  onCreateWithTemplate?: (
    templateType: NoteTemplateType,
    format?: "markdown" | "html" | "plain" | "canvas",
    templateIcon?: string,
    templateColor?: string
  ) => void;
  onCreateBlankNote?: () => void;
  onToggleFavorite?: (noteId: string) => void;
  onOpenSearch?: () => void;
  onViewAllNotes?: () => void;
  onViewAllFavorites?: () => void;
  onViewAllTemplates?: () => void;
  sharedState?: WorkspaceSharedState;
  rootFolderName?: string | null;
}

const DEFAULT_HOME_CARD_ITEMS = 6;

interface FitMeasurementState {
  items: unknown;
  width: number;
  height: number;
  depsKey: string;
  testedUpTo: number;
  overflowConfirmed: boolean;
}

/**
 * Dynamically calculates how many list items fit cleanly inside a card container
 * without overflowing or rendering the entire backing list.
 */
function useFitCardItemCount(
  listEl: HTMLDivElement | null,
  totalCount: number,
  itemsIdentity: readonly unknown[],
  enabled: boolean,
  depsKey: string
): number {
  const [visibleCount, setVisibleCount] = useState<number>(DEFAULT_HOME_CARD_ITEMS);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number; epoch: number }>({
    width: 0,
    height: 0,
    epoch: 0,
  });
  const wasHiddenRef = useRef(false);
  const probedRef = useRef<FitMeasurementState>({
    items: null,
    width: 0,
    height: 0,
    depsKey: "",
    testedUpTo: 0,
    overflowConfirmed: false,
  });

  useEffect(() => {
    if (!enabled || !listEl) {
      wasHiddenRef.current = false;
      return;
    }

    const syncSize = () => {
      const h = listEl.clientHeight;
      const w = Math.round(listEl.getBoundingClientRect().width);
      if (h <= 0 || w <= 0) {
        wasHiddenRef.current = true;
        return;
      }
      const wokeFromHidden = wasHiddenRef.current;
      wasHiddenRef.current = false;
      setContainerSize((prev) =>
        !wokeFromHidden && prev.width === w && prev.height === h
          ? prev
          : { width: w, height: h, epoch: prev.epoch + 1 }
      );
    };

    syncSize();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      syncSize();
    });
    observer.observe(listEl);
    return () => observer.disconnect();
  }, [enabled, listEl]);

  useLayoutEffect(() => {
    if (!enabled || !listEl || totalCount <= 0) return;

    const containerHeight = listEl.clientHeight;
    const containerRect = listEl.getBoundingClientRect();
    const containerWidth = Math.round(containerRect.width);
    if (containerHeight <= 0 || containerWidth <= 0 || containerRect.height <= 0) {
      return;
    }

    const children = Array.from(listEl.children) as HTMLElement[];
    if (children.length === 0) return;

    const styles = window.getComputedStyle(listEl);
    const paddingTop = parseFloat(styles.paddingTop) || 0;
    const paddingBottom = parseFloat(styles.paddingBottom) || 0;
    const visibleBottom = containerRect.top + containerHeight - paddingBottom;

    let fittingCount = 0;
    let firstTop: number | null = null;
    let lastFittingBottom: number | null = null;

    for (let i = 0; i < children.length; i++) {
      const rect = children[i].getBoundingClientRect();
      if (rect.height <= 0) {
        return;
      }
      if (firstTop === null) {
        firstTop = rect.top;
      }
      if (rect.bottom <= visibleBottom + 0.1) {
        fittingCount = i + 1;
        lastFittingBottom = rect.bottom;
      } else {
        break;
      }
    }

    const hasOverflow = fittingCount < children.length;
    const allRendered = children.length >= totalCount;
    const prev = probedRef.current;
    const measureMatches =
      prev.items === itemsIdentity &&
      prev.width === containerWidth &&
      prev.height === containerHeight &&
      prev.depsKey === depsKey;

    if (hasOverflow || allRendered) {
      const exactCount = Math.max(1, Math.min(totalCount, fittingCount));
      probedRef.current = {
        items: itemsIdentity,
        width: containerWidth,
        height: containerHeight,
        depsKey,
        testedUpTo: children.length,
        overflowConfirmed: hasOverflow,
      };
      if (exactCount !== visibleCount) {
        setVisibleCount(exactCount);
      }
      return;
    }

    if (measureMatches && prev.overflowConfirmed) {
      return;
    }

    const lastBottom = lastFittingBottom ?? containerRect.top + paddingTop;
    const remainingSpace = visibleBottom - lastBottom;
    const fontSize = parseFloat(styles.fontSize) || 12;
    const minPossibleItemHeight = Math.max(14, fontSize * 1.8);

    if (remainingSpace < minPossibleItemHeight) {
      probedRef.current = {
        items: itemsIdentity,
        width: containerWidth,
        height: containerHeight,
        depsKey,
        testedUpTo: children.length,
        overflowConfirmed: true,
      };
      return;
    }

    const usedSpan =
      firstTop !== null && lastFittingBottom !== null ? Math.max(1, lastFittingBottom - firstTop) : 0;
    const avgStep = usedSpan > 0 ? usedSpan / children.length : 38;
    const conservativeStep = Math.max(18, Math.min(avgStep * 0.8, 32));
    const extra = Math.max(2, Math.ceil(remainingSpace / conservativeStep) + 1);
    const nextProbeCount = Math.min(totalCount, children.length + extra);

    if (nextProbeCount > children.length && (!measureMatches || children.length > prev.testedUpTo)) {
      probedRef.current = {
        items: itemsIdentity,
        width: containerWidth,
        height: containerHeight,
        depsKey,
        testedUpTo: children.length,
        overflowConfirmed: false,
      };
      setVisibleCount(nextProbeCount);
    }
  }, [enabled, listEl, totalCount, itemsIdentity, visibleCount, containerSize, depsKey]);

  return visibleCount;
}

export default function HomeView({
  notes,
  recentFiles,
  onOpenNote,
  onCreateWithTemplate,
  onCreateBlankNote,
  onToggleFavorite,
  onOpenSearch,
  onViewAllNotes,
  onViewAllFavorites,
  onViewAllTemplates,
  sharedState,
  rootFolderName,
}: HomeViewProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const isTh = settings.language === "th";

  const [isTipDismissed, setIsTipDismissed] = useState(false);
  const [tipIndex, setTipIndex] = useState(() => getRandomTipIndex());
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const pack = settings?.iconPack || "lucide";
  const renderIcon = (key: string, cls = "h-4 w-4") => {
    const IconComp = getToolbarIcon(key, pack);
    return <IconComp className={cls} />;
  };

  const [osUsername, setOsUsername] = useState<string>("");

  useEffect(() => {
    const electronAPI = (window as unknown as { electronAPI?: { getOsUserInfo?: () => Promise<{ username?: string }> } }).electronAPI;
    if (electronAPI?.getOsUserInfo) {
      electronAPI
        .getOsUserInfo()
        .then((info) => {
          if (info?.username) {
            setOsUsername(info.username);
          }
        })
        .catch((err) => {
          console.warn("Failed to get OS user info:", err);
        });
    }
  }, []);

  // Time-based greeting with solid colored icons and customized/OS user name
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    const effectiveUsername = settings.userName?.trim() || osUsername;
    const nameSuffix = effectiveUsername ? `, ${effectiveUsername}` : "";
    if (hour >= 5 && hour < 12) {
      return {
        text: t("home.goodMorning", { nameSuffix }),
        icon: renderIcon("sun", "h-3.5 w-3.5 text-amber-500 fill-amber-500 shrink-0"),
      };
    }
    if (hour >= 12 && hour < 17) {
      return {
        text: t("home.goodAfternoon", { nameSuffix }),
        icon: renderIcon("sun", "h-3.5 w-3.5 text-amber-500 fill-amber-500 shrink-0"),
      };
    }
    return {
      text: t("home.goodEvening", { nameSuffix }),
      icon: renderIcon("moon", "h-3.5 w-3.5 text-amber-400 fill-amber-400 shrink-0"),
    };
  }, [isTh, pack, osUsername, settings.userName]);

  // Helper to get note tags
  const getNoteTags = (note: Note): string[] => {
    if (!isMarkdownNote(note) || note.fileType === "image" || note.fileType === "binary") {
      return [];
    }
    const tagsSet = new Set<string>(note.tags || []);
    if (note.content && typeof note.content === "string") {
      try {
        const parsed = parseFrontmatterAndTags(note.content);
        (parsed.allTags || []).forEach((t) => tagsSet.add(t));
      } catch { /* ignore */ }
    }
    return Array.from(tagsSet);
  };

  const normalizedQuery = query.toLowerCase().trim();
  const isSearching = normalizedQuery.length > 0;

  const visibleWorkspaceNotes = useMemo(() => {
    if (rootFolderName === null) return [];
    return notes.filter((n) => isWorkspaceVisibleNote(n));
  }, [notes, rootFolderName]);

  const resolvedRecentItems = useMemo(() => {
    if (recentFiles !== undefined) {
      return resolveVisibleRecentNotes(visibleWorkspaceNotes, recentFiles, { rootFolderName });
    }
    return [...visibleWorkspaceNotes]
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .map((note) => ({ note, openedAt: note.updatedAt || 0 }));
  }, [visibleWorkspaceNotes, recentFiles, rootFolderName]);

  const recentOpenedAtById = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of resolvedRecentItems) {
      map.set(item.note.id, item.openedAt);
    }
    return map;
  }, [resolvedRecentItems]);

  const sortedRecentNotes = useMemo(
    () => resolvedRecentItems.map((item) => item.note),
    [resolvedRecentItems]
  );

  const searchableWorkspaceNotes = useMemo(
    () =>
      [...visibleWorkspaceNotes].sort((a, b) => {
        const aRecent = recentOpenedAtById.get(a.id) || 0;
        const bRecent = recentOpenedAtById.get(b.id) || 0;
        if (aRecent !== bRecent) return bRecent - aRecent;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      }),
    [visibleWorkspaceNotes, recentOpenedAtById]
  );

  const sortedFavoriteNotes = useMemo(
    () =>
      visibleWorkspaceNotes
        .filter((n) => {
          if (n.isFavorite) return true;
          if (isMarkdownNote(n) && n.content) {
            const parsed = parseFrontmatterAndTags(n.content);
            if (parsed.frontmatterData?.favorite !== undefined) {
              return Boolean(parsed.frontmatterData.favorite);
            }
          }
          return false;
        })
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    [visibleWorkspaceNotes]
  );

  const [recentListEl, setRecentListEl] = useState<HTMLDivElement | null>(null);
  const [favoriteListEl, setFavoriteListEl] = useState<HTMLDivElement | null>(null);

  const fitDepsKey = `${settings.fontFamily || ""}|${settings.interfaceScale || 100}|${settings.showFileIcons}|${settings.showFileExtensions}|${settings.language}|${settings.dateFormat}|${settings.timeFormat}`;

  const recentVisibleCount = useFitCardItemCount(
    recentListEl,
    sortedRecentNotes.length,
    sortedRecentNotes,
    !isSearching && sortedRecentNotes.length > 0,
    fitDepsKey
  );

  const favoriteVisibleCount = useFitCardItemCount(
    favoriteListEl,
    sortedFavoriteNotes.length,
    sortedFavoriteNotes,
    !isSearching && sortedFavoriteNotes.length > 0,
    fitDepsKey
  );

  // Recent notes (fitted to card height when browsing, full matches when searching)
  const matchesHomeQuery = (n: Note) => {
    const titleMatch = (n.title || "").toLowerCase().includes(normalizedQuery);
    const fileMatch = (n.fileName || "").toLowerCase().includes(normalizedQuery);
    const contentMatch = (n.content || "").toLowerCase().includes(normalizedQuery);
    const tags = getNoteTags(n);
    const tagMatch = tags.some((tag) => tag.toLowerCase().includes(normalizedQuery));
    return titleMatch || fileMatch || contentMatch || tagMatch;
  };

  const recentNotes = useMemo(() => {
    if (!isSearching) {
      return sortedRecentNotes.slice(0, recentVisibleCount);
    }

    return searchableWorkspaceNotes.filter(matchesHomeQuery);
  }, [sortedRecentNotes, searchableWorkspaceNotes, isSearching, normalizedQuery, recentVisibleCount]);

  // Favorite notes (fitted to card height when browsing, full matches when searching)
  const favoriteNotes = useMemo(() => {
    if (!isSearching) {
      return sortedFavoriteNotes.slice(0, favoriteVisibleCount);
    }

    return sortedFavoriteNotes.filter(matchesHomeQuery);
  }, [sortedFavoriteNotes, isSearching, normalizedQuery, favoriteVisibleCount]);

  const getNoteIcon = (note: Note) => <SharedNoteIcon note={note} className="h-4 w-4" iconPack={pack} />;

  // Global Ctrl+F / Ctrl+K handler to focus search input when not typing in an editor or modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === "f" || e.key.toLowerCase() === "k" || e.code === "KeyF" || e.code === "KeyK" || e.key === "า" || e.key === "ด")
      ) {
        const target = e.target as HTMLElement | null;
        if (
          target !== searchInputRef.current &&
          (target?.isContentEditable ||
            target?.tagName === "INPUT" ||
            target?.tagName === "TEXTAREA" ||
            target?.closest?.('[role="dialog"], [role="alertdialog"], .ProseMirror, .cm-editor'))
        ) {
          return;
        }
        if (searchInputRef.current && searchInputRef.current.offsetParent !== null) {
          e.preventDefault();
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <TooltipProvider delayDuration={150}>
      <div data-home-view="true" className="@container flex-1 h-full overflow-hidden bg-background text-foreground select-none flex flex-col">
      <div className="max-w-5xl w-full mx-auto px-6 py-5 flex-1 flex flex-col gap-4 h-full min-h-0">
        {/* 1. Header Section */}
        <div className="flex flex-col @md:flex-row @md:items-center justify-between gap-3 shrink-0 pb-1">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <span>{greeting.text}</span>
              {greeting.icon}
            </div>
            <h1 className="text-xl @md:text-2xl font-bold tracking-tight text-foreground">
              {t("home.welcomeToLuno")}
            </h1>
            <p className="text-xs text-muted-foreground">
              {t("home.yourThoughtsPerfectlyOrganized")}
            </p>
          </div>

          {/* Functional Search Input Box */}
          <div data-search-box="true" className="flex h-9 items-center gap-2 rounded-xl bg-sidebar-accent/50 px-3.5 border border-sidebar-border/40 hover:border-primary/60 focus-within:border-primary w-full @md:w-64 transition-all shadow-none group">
            {renderIcon("search", "h-4 w-4 shrink-0 text-muted-foreground")}
            <input
              ref={searchInputRef}
              data-home-search="true"
              type="text"
              placeholder={t("sidebar.searchPlaceholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const topMatch = recentNotes[0] || favoriteNotes[0];
                  if (topMatch) {
                    onOpenNote(topMatch.id);
                  }
                } else if (e.key === "Escape") {
                  setQuery("");
                  searchInputRef.current?.blur();
                }
              }}
              className="w-full bg-transparent text-xs font-medium text-foreground placeholder:text-muted-foreground outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  searchInputRef.current?.focus();
                }}
                className="p-0.5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                aria-label={t("home.clearSearch")}
              >
                {renderIcon("x", "h-3 w-3")}
              </button>
            )}
          </div>
        </div>

        {/* 2. Start with a Template Section */}
        <div className="space-y-3 shrink-0 pt-1.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-foreground">
              {t("home.startWithATemplate")}
            </h2>
            {onViewAllTemplates && (
              <button
                type="button"
                onClick={onViewAllTemplates}
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                {t("home.viewAll")}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 @xs:grid-cols-2 @md:grid-cols-3 gap-2.5">
            {(() => {
              const ext = settings?.defaultExtension || "md";
              interface HomeTemplateItem {
                type: NoteTemplateType;
                title: string;
                description: string;
                icon: string;
                color?: string;
                isBlank?: boolean;
              }

              const htmlTemplates: HomeTemplateItem[] = [
                {
                  type: "basic-website",
                  title: "Basic Website",
                  description: t("home.generalWebsiteWithHeaderMain"),
                  icon: "lucide:Globe",
                  color: "#3b82f6",
                },
                {
                  type: "landing-page",
                  title: "Landing Page",
                  description: t("home.promoteProductsAppsOrServices"),
                  icon: "lucide:Rocket",
                  color: "#f43f5e",
                },
                {
                  type: "portfolio",
                  title: "Portfolio",
                  description: t("home.personalPortfolioAndShowcase"),
                  icon: "lucide:User",
                  color: "#10b981",
                },
                {
                  type: "blog",
                  title: "Blog",
                  description: t("home.articleAndBlogPostLayout"),
                  icon: "lucide:BookOpen",
                  color: "#8b5cf6",
                },
                {
                  type: "dashboard",
                  title: "Dashboard",
                  description: t("home.adminPanelAndDataManagement"),
                  icon: "lucide:LayoutDashboard",
                  color: "#06b6d4",
                },
                {
                  type: "blank",
                  title: t("home.newHtml"),
                  description: t("home.startFromBlank"),
                  icon: "lucide:Plus",
                  isBlank: true,
                },
              ];

              const txtTemplates: HomeTemplateItem[] = [
                {
                  type: "notes",
                  title: "Notes",
                  description: t("home.quickShortNotes"),
                  icon: "lucide:FileText",
                  color: "#64748b",
                },
                {
                  type: "todo",
                  title: isTh ? "To-Do List" : "To-Do List",
                  description: t("home.tasksChecklist"),
                  icon: "lucide:CheckSquare",
                  color: "#3b82f6",
                },
                {
                  type: "meeting",
                  title: isTh ? "Meeting Notes" : "Meeting Notes",
                  description: t("home.meetingMinutesAndAgenda"),
                  icon: "lucide:Users",
                  color: "#8b5cf6",
                },
                {
                  type: "journal",
                  title: "Journal",
                  description: t("home.dailyJournalAndThoughts"),
                  icon: "lucide:Calendar",
                  color: "#10b981",
                },
                {
                  type: "readme",
                  title: "README",
                  description: t("home.projectOverviewSetupUsage"),
                  icon: "lucide:BookOpen",
                  color: "#6366f1",
                },
                {
                  type: "blank",
                  title: t("home.newText"),
                  description: t("home.startFromBlank"),
                  icon: "lucide:Plus",
                  isBlank: true,
                },
              ];

              const mdTemplates: HomeTemplateItem[] = [
                {
                  type: "daily",
                  title: t("settings.optDailyNote"),
                  description: t("home.captureYourThoughtsAndReflect"),
                  icon: "lucide:Calendar",
                  color: "#10b981",
                },
                {
                  type: "todo",
                  title: t("settings.optTodoList"),
                  description: t("home.stayOrganizedAndGetThings"),
                  icon: "lucide:CheckSquare",
                  color: "#3b82f6",
                },
                {
                  type: "meeting",
                  title: t("settings.optMeetingNotes"),
                  description: t("home.structureYourMeetingsAndTake"),
                  icon: "lucide:Users",
                  color: "#8b5cf6",
                },
                {
                  type: "project",
                  title: t("settings.optProjectPlan"),
                  description: t("home.planProjectsAndTrackProgress"),
                  icon: "lucide:Briefcase",
                  color: "#f59e0b",
                },
                {
                  type: "study",
                  title: t("settings.optIdeaBrainstorm"),
                  description: t("home.captureAndDevelopYourIdeas"),
                  icon: "lucide:Lightbulb",
                  color: "#f43f5e",
                },
                {
                  type: "blank",
                  title: t("editor.newNote"),
                  description: t("home.startFromBlank"),
                  icon: "lucide:Plus",
                  isBlank: true,
                },
              ];

              const canvasTemplates: HomeTemplateItem[] = [
                {
                  type: "canvas-mindmap",
                  title: t("settings.optCanvasMindmap"),
                  description: t("home.captureAndDevelopYourIdeas"),
                  icon: "lucide:GitFork",
                  color: "#10b981",
                },
                {
                  type: "canvas-kanban",
                  title: t("settings.optCanvasKanban"),
                  description: t("home.planProjectsAndTrackProgress"),
                  icon: "lucide:LayoutDashboard",
                  color: "#0ea5e9",
                },
                {
                  type: "canvas-flowchart",
                  title: t("settings.optCanvasFlowchart"),
                  description: t("home.structureYourMeetingsAndTake"),
                  icon: "lucide:Workflow",
                  color: "#f59e0b",
                },
                {
                  type: "canvas-study",
                  title: t("settings.optCanvasStudy"),
                  description: t("home.captureYourThoughtsAndReflect"),
                  icon: "lucide:GraduationCap",
                  color: "#8b5cf6",
                },
                {
                  type: "canvas-weekly-planner",
                  title: t("settings.optCanvasWeeklyPlanner"),
                  description: t("home.stayOrganizedAndGetThings"),
                  icon: "lucide:CalendarCheck",
                  color: "#14b8a6",
                },
                {
                  type: "blank",
                  title: t("settings.optCanvasBlank"),
                  description: t("home.startFromBlank"),
                  icon: "lucide:Plus",
                  isBlank: true,
                },
              ];

              const currentFormat: TemplateMiniPreviewFormat =
                ext === "canvas"
                  ? "canvas"
                  : ext === "html"
                    ? "html"
                    : ext === "txt"
                      ? "plain"
                      : "markdown";

              const currentTemplates =
                ext === "canvas"
                  ? canvasTemplates
                  : ext === "html"
                    ? htmlTemplates
                    : ext === "txt"
                      ? txtTemplates
                      : mdTemplates;

              return currentTemplates.map((tmpl) => {
                const isBlank = tmpl.isBlank;
                const meta = NOTE_TEMPLATE_METADATA[tmpl.type];
                const iconStr = isBlank
                  ? (getTemplateIcon("blank", pack) || "lucide:Plus")
                  : (getTemplateIcon(tmpl.type, pack) || meta?.icon || tmpl.icon);
                const colorStr = isBlank ? undefined : (meta?.iconColor || tmpl.color);

                const handleClick = () => {
                  if (isBlank && onCreateBlankNote) {
                    onCreateBlankNote();
                  } else if (onCreateWithTemplate) {
                    onCreateWithTemplate(tmpl.type, (tmpl as any).format, iconStr, colorStr);
                  }
                };

                return (
                  <motion.div
                    key={`${tmpl.type}-${isBlank ? "blank" : "tmpl"}`}
                    whileTap={{ scale: 0.985 }}
                    onClick={handleClick}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleClick();
                      }
                    }}
                    data-home-card="true"
                    data-home-template-card="true"
                    className={`flex items-stretch text-left rounded-2xl bg-card border overflow-hidden min-h-[84px] ${
                      isBlank
                        ? "border-dashed border-border/70 hover:border-foreground/30 hover:bg-foreground/[0.02]"
                        : "border-border/60 hover:border-foreground/30 hover:bg-foreground/[0.02]"
                    } transition-all group cursor-pointer focus-visible:border-primary outline-none`}
                  >
                    {/* Left Metadata Content (Concept D Split-Peek) */}
                    <div className="w-[64%] min-w-0 p-3 flex flex-col justify-center">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {renderCustomIcon(
                          iconStr,
                          `h-4 w-4 shrink-0 transition-transform group-hover:scale-110 ${
                            isBlank ? "text-muted-foreground group-hover:text-primary" : ""
                          }`,
                          { color: colorStr }
                        )}
                        <span className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                          {tmpl.title}
                        </span>
                      </div>
                      <span className="text-[10.5px] text-muted-foreground leading-relaxed mt-1 line-clamp-2">
                        {tmpl.description}
                      </span>
                    </div>

                    {/* Right Peeking Miniature Preview */}
                    <div
                      data-template-preview-stage="true"
                      className="w-[36%] relative overflow-hidden border-l shrink-0"
                    >
                      <TemplateMiniPreview
                        type={tmpl.type}
                        format={currentFormat}
                        color={colorStr}
                        variant="peek"
                        isBlank={Boolean(isBlank)}
                      />
                    </div>
                  </motion.div>
                );
              });
            })()}
          </div>
        </div>

        {/* 3. Two-Column Section (Recent Notes & Favorite Notes) */}
        <div className="grid grid-cols-1 @md:grid-cols-2 gap-4 flex-1 min-h-0">
          {/* Recent Notes Card */}
          <div data-home-card="true" className="rounded-2xl border border-border/60 bg-card px-4 pt-4 pb-2.5 shadow-sm flex flex-col h-full min-h-0 overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-border/30 shrink-0">
              <h3 className="text-xs font-semibold text-foreground flex items-center gap-2">
                {query ? (
                  renderIcon("search", "h-3.5 w-3.5 text-muted-foreground")
                ) : (
                  renderIcon("clock", "h-3.5 w-3.5 text-muted-foreground")
                )}
                {query ? (t("home.searchResults")) : (t("home.recentFiles"))}
              </h3>
            </div>

            {recentNotes.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-4 text-center text-xs text-muted-foreground space-y-1.5 select-none">
                {query ? (
                  renderIcon("search", "h-6 w-6 mx-auto opacity-40 text-muted-foreground")
                ) : (
                  renderIcon("fileText", "h-6 w-6 mx-auto opacity-40 text-muted-foreground")
                )}
                <p>
                  {query
                    ? t("home.noFilesFoundMatching", { query })
                    : t("home.noRecentFilesYet")}
                </p>
              </div>
            ) : (
              <div
                ref={setRecentListEl}
                data-home-recent-list="true"
                className={`space-y-0.5 ${isSearching ? "overflow-y-auto" : "overflow-hidden"} pr-1 pt-1 flex-1 min-h-0`}
              >
                {recentNotes.map((note) => {
                  const tags = getNoteTags(note).slice(0, 2);
                  const displayTimestamp = recentOpenedAtById.get(note.id) ?? note.updatedAt ?? Date.now();
                  const formattedDate = formatRelativeDateTime(
                    displayTimestamp,
                    settings.dateFormat,
                    settings.timeFormat,
                    settings.language
                  );

                  return (
                    <div
                      key={note.id}
                      tabIndex={0}
                      onClick={() => onOpenNote(note.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onOpenNote(note.id);
                        }
                      }}
                      className="group flex items-center justify-between gap-3 px-2 py-1 rounded-xl border-[1.5px] border-transparent hover:border-border/60 hover:bg-muted/50 active:scale-[0.99] focus-visible:border-primary transition-all duration-150 cursor-pointer outline-none"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1 min-h-5">
                        {getNoteIcon(note)}
                        <span className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                          {getTitleOrFileDisplayName(note, settings?.showFileExtensions === true, t("editor.untitled"))}
                        </span>
                        <NoteSharedIndicator
                          note={note}
                          sharedState={sharedState}
                          rootFolderName={rootFolderName}
                          tooltipSide="top"
                          className="h-3.5 w-3.5"
                        />
                        {tags.map((tag) => (
                          <span
                            key={tag}
                            className={`text-[9.5px] leading-tight px-1.5 py-0.5 rounded font-medium border ${getTagColorClass(
                              tag,
                              settings.theme,
                              undefined,
                              settings.tagColorStyle
                            )}`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      <span className="text-[10px] text-muted-foreground shrink-0 font-medium">
                        {formattedDate}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Favorite Notes Card (User requested change from Pinned to Favorite) */}
          <div data-home-card="true" className="rounded-2xl border border-border/60 bg-card px-4 pt-4 pb-2.5 shadow-sm flex flex-col h-full min-h-0 overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-border/30 shrink-0">
              <h3 className="text-xs font-semibold text-foreground flex items-center gap-2">
                {renderIcon("star", "h-3.5 w-3.5 text-amber-500 shrink-0")}
                {t("home.favoriteFiles")}
              </h3>
              <button
                type="button"
                onClick={onViewAllFavorites}
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                {t("home.viewAll")}
              </button>
            </div>

            {favoriteNotes.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-4 text-center text-xs text-muted-foreground space-y-1.5 select-none">
                {query ? (
                  renderIcon("search", "h-6 w-6 mx-auto opacity-40 text-muted-foreground")
                ) : (
                  renderIcon("star", "h-6 w-6 mx-auto opacity-40 text-muted-foreground")
                )}
                <p>
                  {query
                    ? t("home.noFavoriteFilesFoundMatching", { query })
                    : t("home.noFavoriteFilesYet")}
                </p>
              </div>
            ) : (
              <div
                ref={setFavoriteListEl}
                data-home-favorite-list="true"
                className={`space-y-0.5 ${isSearching ? "overflow-y-auto" : "overflow-hidden"} pr-1 pt-1 flex-1 min-h-0`}
              >
                {favoriteNotes.map((note) => {
                  const tags = getNoteTags(note).slice(0, 2);

                  return (
                    <div
                      key={note.id}
                      tabIndex={0}
                      onClick={() => onOpenNote(note.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onOpenNote(note.id);
                        }
                      }}
                      className="group flex items-center justify-between gap-3 px-2 py-1 rounded-xl border-[1.5px] border-transparent hover:border-border/60 hover:bg-muted/50 active:scale-[0.99] focus-visible:border-primary transition-all duration-150 cursor-pointer outline-none"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1 min-h-5">
                        {getNoteIcon(note)}
                        <span className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                          {getTitleOrFileDisplayName(note, settings?.showFileExtensions === true, t("editor.untitled"))}
                        </span>
                        <NoteSharedIndicator
                          note={note}
                          sharedState={sharedState}
                          rootFolderName={rootFolderName}
                          tooltipSide="top"
                          className="h-3.5 w-3.5"
                        />
                        {tags.map((tag) => (
                          <span
                            key={tag}
                            className={`text-[9.5px] leading-tight px-1.5 py-0.5 rounded font-medium border ${getTagColorClass(
                              tag,
                              settings.theme,
                              undefined,
                              settings.tagColorStyle
                            )}`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite?.(note.id);
                        }}
                        className="-my-1 p-1 text-amber-500 hover:scale-110 transition-transform cursor-pointer shrink-0"
                        aria-label={t("home.unstarNote")}
                      >
                        {renderIcon("star", "h-3.5 w-3.5 fill-amber-500 text-amber-500")}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 4. Footer Banner: Tip of the day */}
        <AnimatePresence>
          {!isTipDismissed && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0, overflow: "hidden" }}
              data-home-banner="true"
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-primary/20 bg-primary/5 text-foreground shrink-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {renderIcon("lightbulb", "h-4 w-4 text-primary shrink-0")}
                <div className="space-y-0.5 min-w-0">
                  <h4 className="text-[11.5px] font-bold text-foreground">
                    {t("home.tipOfTheDay")}
                  </h4>
                  <p key={tipIndex} className="text-[11px] text-muted-foreground leading-relaxed truncate @sm:whitespace-normal luno-section-enter">
                    {isTh ? (TIPS[tipIndex] || TIPS[0]).th : (TIPS[tipIndex] || TIPS[0]).en}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setTipIndex((prev) => getNextTipIndex(prev))}
                      className="p-1 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer shrink-0"
                      aria-label={t("home.nextTip")}
                    >
                      {renderIcon("arrowRight", "h-3.5 w-3.5")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6}>
                    {t("home.nextTip")}
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setIsTipDismissed(true)}
                      className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors cursor-pointer shrink-0"
                      aria-label={t("home.dismiss")}
                    >
                      {renderIcon("x", "h-3.5 w-3.5")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6}>
                    {t("home.dismiss")}
                  </TooltipContent>
                </Tooltip>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
    </TooltipProvider>
  );
}
