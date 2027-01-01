import React, { useState, useMemo, useRef, useCallback, useEffect, useLayoutEffect, memo, lazy, Suspense } from "react";
import { Note } from "@/hooks/useNotes";
import { isEncryptedNote, isLockableTextFile } from "@/lib/noteCrypto";
import { getDefaultFileIconKey, getNoteDisplayName, getTitleOrFileDisplayName } from "@/lib/fileIconUtils";
import { NoteIcon as SharedNoteIcon } from "@/components/shared/NoteIcon";
import { NoteFormatIndicator } from "@/components/shared/NoteFormatIndicator";
import { NoteSharedIndicator } from "@/components/shared/NoteSharedIndicator";
import { isHiddenWorkspaceFolderPath, isWorkspaceVisibleNote } from "@/lib/workspaceVisibility";
import {
  Plus,
  Search,
  FileText,
  FileCode,
  FileImage,
  File,
  Folder,
  FolderOpen,
  FolderPlus,
  Copy,
  ClipboardList,
  Files,
  Pencil,
  Trash2,
  FolderArchive,
  Settings,
  Home,
  Compass,
  Star,
  Tag,
  HelpCircle,
  Sun,
  Moon,
  X,
  LogOut,
  Cloud,
  Loader2,
  ArrowUpDown,
  ArrowDownAZ,
  ArrowUpAZ,
  Clock,
  Calendar,
  Check,
  Globe,
  Lock,
  Unlock,
  Key,
  RotateCcw,
  History,
  Filter,
  MoreHorizontal,
  LayoutTemplate,
  Link as LinkIcon,
  ChevronRight,
} from "@/components/shared/AppIcon";
import { GoogleDriveIcon } from "@/components/icons/GoogleDriveIcon";
import { SparklesIcon as Sparkles } from "@/components/icons/SparklesIcon";
import { LunoLogoIcon } from "@/components/icons/LunoLogoIcon";
import { SidebarBrandPopover } from "@/components/SidebarBrandPopover";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger, ContextMenuSub, ContextMenuSubTrigger, ContextMenuSubContent } from "@/components/ui/context-menu";
import { toast } from "@/hooks/use-toast";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PanelRightCloseIcon } from "@/components/icons/PanelRightCloseIcon";
import { PanelRightOpenIcon } from "@/components/icons/PanelRightOpenIcon";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useAppSettings,
  DEFAULT_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  MAX_SIDEBAR_WIDTH,
  clampSidebarWidth,
} from "@/hooks/useAppSettings";
import SplitResizer from "@/components/SplitResizer";
import { useTrash, type TrashedNote } from "@/hooks/useTrash";
import { EditorCheckbox } from "@/components/shared/EditorCheckbox";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoader } from "@/components/shared/PageLoader";
import { formatRelativeDateTime } from "@/lib/dateTimeFormatter";
import { getTagColorClass } from "@/lib/tagColors";
import { isMarkdownNote } from "@/lib/frontmatter";
import { stripHtmlAndMarkdown } from "@/lib/snippetUtils";
import { extractCanvasSearchableText } from "@/lib/canvas/canvasSchema";
import type { CreateNoteOptions, OpenFolderPending } from "@/lib/fileHandles";
import { renderCustomIcon, getToolbarIcon, getAutoFolderIconAndColor } from "@/lib/iconPacks";
import type { LunoAiAttachmentPreviewPayload } from "@/lib/systemTabs";
const IconPickerDialog = lazy(() => import("@/components/IconPickerDialog"));
const LunoAiView = lazy(() => import("@/components/LunoAiView"));
import { TEMPLATE_DEFINITIONS, TEMPLATE_CATEGORIES, setPendingTemplatePreview } from "@/lib/templateDefinitions";
import { copyToClipboard } from "@/lib/clipboardUtils";
import { hasFileNameCollision, hasFolderNameCollision } from "@/lib/fileNameCollision";
import {
  areSharedStatesEqual,
  getFolderShareStatus,
  getNoteShareStatus,
  type EffectiveShareStatus,
  type WorkspaceSharedState,
} from "@/lib/workspaceSharedItems";
import {
  areStickyResultsEqual,
  computeStickyFolders,
  type ComputeStickyFoldersResult,
} from "@/lib/sidebarStickyTree";

interface SidebarProps {
  notes: Note[];
  folderPaths?: string[];
  activeNoteId: string | null;
  openedFolderName?: string | null;
  pendingReconnectFolder?: boolean;
  onReconnectFolder?: () => void;
  onSelect: (id: string) => void;
  onUpdateNote?: (id: string, patch: Partial<Note>) => void;
  onCreate: (folderPath?: string, options?: CreateNoteOptions) => any;
  onCreateFolder?: (folderPath?: string, folderName?: string) => void;
  onCopyFile?: (note: Note) => void;
  onCopyFiles?: (notes: Note[]) => void;
  onCopyFolder?: (folderPath: string) => void;
  onPasteToFolder?: (folderPath: string) => void;
  onDuplicateFile?: (note: Note) => void;
  onDuplicateFiles?: (notes: Note[]) => void;
  onDuplicateFolder?: (folderPath: string) => void;
  onRenameFile?: (note: Note, nextName: string) => void;
  onRenameFolder?: (folderPath: string, nextName: string) => void;
  onMoveFile?: (note: Note, targetFolderPath: string) => void;
  onMoveFiles?: (notes: Note[], targetFolderPath: string) => void;
  onMoveFolder?: (sourceFolderPath: string, targetFolderPath: string) => void;
  canPaste?: boolean;
  onDeleteFile?: (note: Note) => void;
  onDeleteFiles?: (notes: Note[]) => void;
  onDeleteFolder?: (folderPath: string) => void;
  onOpenFolder?: (pending?: OpenFolderPending) => void | Promise<void>;
  onCloseWorkspace?: () => void;
  confirmBeforeDelete?: boolean;
  sidebarWidth?: number;
  isMobile?: boolean;
  sidebarOpen?: boolean;
  onOpenSidebar?: () => void;
  onClose?: () => void;
  onOpenSettings?: () => void;
  onOpenHelp?: () => void;
  onRenameTagGlobally?: (oldTag: string, newTag: string) => void;
  onDeleteTagGlobally?: (tagToDelete: string) => void;
  onToggleFavorite?: (noteId: string) => void;
  onOpenPinModal?: (note: Note, mode: "set" | "remove" | "change") => void;
  isCloudWorkspace?: boolean;
  isLoadingWorkspace?: boolean;
  onOpenWebTab?: (url: string, initialTitle?: string) => void;
  onPreviewAiAttachment?: (payload: LunoAiAttachmentPreviewPayload) => void;
  trashCount?: number;
  onRestoreTrash?: (ids: string[]) => void;
  onDeleteTrashPermanently?: (ids: string[]) => void;
  onEmptyTrash?: () => void;
  trashedNotes?: TrashedNote[];
  sharedState?: WorkspaceSharedState;
  onShareFolder?: (folderPath: string) => void;
  onShareFile?: (note: Note) => void;
  sharingFolderPath?: string | null;
  sharingNoteId?: string | null;
}

interface FolderNode {
  name: string;
  path: string;
  children: FolderNode[];
  notes: Note[];
}

const OPEN_FOLDERS_STORAGE_PREFIX = "luno_open_folders_";
const LAST_WORKSPACE_STORAGE_KEY = "luno_last_workspace_name";

function getLocalStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore
  }
  return null;
}

function getInitialOpenFolders(openedFolderName?: string | null): Set<string> {
  if (!openedFolderName) return new Set(["__opened_root__"]);
  try {
    const storage = getLocalStorage();
    if (storage) {
      const raw = storage.getItem(OPEN_FOLDERS_STORAGE_PREFIX + openedFolderName);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length > 0) {
          return new Set(arr);
        }
      }
    }
  } catch { /* ignore */ }
  return new Set(["__opened_root__"]);
}

const OPEN_TEMPLATE_FOLDERS_STORAGE_KEY = "luno_open_template_folders";
const OPEN_TAGS_STORAGE_PREFIX = "luno_open_tags_";

function getInitialOpenTemplateFolders(): Set<string> {
  try {
    const storage = getLocalStorage();
    if (storage) {
      const raw = storage.getItem(OPEN_TEMPLATE_FOLDERS_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          return new Set(arr);
        }
      }
    }
  } catch { /* ignore */ }
  return new Set(["work", "daily", "study", "dev", "web"]);
}

function getInitialOpenTags(openedFolderName?: string | null): Set<string> {
  const wsKey = openedFolderName || "__global__";
  try {
    const storage = getLocalStorage();
    if (storage) {
      const raw = storage.getItem(OPEN_TAGS_STORAGE_PREFIX + wsKey);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          return new Set(arr);
        }
      }
    }
  } catch { /* ignore */ }
  return new Set();
}

export type WorkspaceSortBy =
  | "name-asc"
  | "name-desc"
  | "modified-desc"
  | "modified-asc"
  | "created-desc"
  | "created-asc";

const WORKSPACE_SORT_STORAGE_KEY = "luno_workspace_sort_by";
const FAVORITES_SORT_STORAGE_KEY = "notes-app-favorites-sort";
const TAGS_SORT_STORAGE_KEY = "notes-app-tags-sort";
const TRASH_SORT_STORAGE_KEY = "notes-app-trash-sort";
const SEARCH_SORT_STORAGE_KEY = "notes-app-search-sort";
const TEMPLATES_SORT_STORAGE_KEY = "notes-app-templates-sort";

function sortNotesList(list: Note[], sortBy: WorkspaceSortBy): Note[] {
  return [...list].sort((a, b) => {
    switch (sortBy) {
      case "name-desc":
        return (b.fileName || b.title || "").localeCompare(
          a.fileName || a.title || "",
          undefined,
          { numeric: true, sensitivity: "base" }
        );
      case "modified-desc":
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      case "modified-asc":
        return (a.updatedAt || 0) - (b.updatedAt || 0);
      case "created-desc":
        return (b.createdAt || 0) - (a.createdAt || 0);
      case "created-asc":
        return (a.createdAt || 0) - (b.createdAt || 0);
      case "name-asc":
      default:
        return (a.fileName || a.title || "").localeCompare(
          b.fileName || b.title || "",
          undefined,
          { numeric: true, sensitivity: "base" }
        );
    }
  });
}

function buildFolderTree(
  notes: Note[],
  folderPaths: string[] = [],
  openedFolderName?: string | null,
  sortBy: WorkspaceSortBy = "name-asc"
): FolderNode {
  const rootPath = openedFolderName ? "__opened_root__" : "";
  const rootName = openedFolderName || "";
  const root: FolderNode = { name: rootName, path: rootPath, children: [], notes: [] };
  const folderMap = new Map<string, FolderNode>();
  folderMap.set("", root);

  const getOrCreateFolder = (path: string): FolderNode => {
    if (!path) return root;
    if (folderMap.has(path)) return folderMap.get(path)!;
    const lastSlash = path.lastIndexOf("/");
    const name = lastSlash === -1 ? path : path.slice(lastSlash + 1);
    const parentPath = lastSlash === -1 ? "" : path.slice(0, lastSlash);
    const parent = getOrCreateFolder(parentPath);
    const node: FolderNode = { name, path, children: [], notes: [] };
    parent.children.push(node);
    folderMap.set(path, node);
    return node;
  };

  for (const note of notes) {
    if (!isWorkspaceVisibleNote(note)) continue;
    const path = note.folderPath || "";
    getOrCreateFolder(path).notes.push(note);
  }

  for (const path of folderPaths) {
    if (path && !isHiddenWorkspaceFolderPath(path)) getOrCreateFolder(path);
  }

  const sortNode = (node: FolderNode) => {
    node.children.sort((a, b) => {
      if (sortBy === "name-desc") {
        return b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: "base" });
      }
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    });
    node.notes = sortNotesList(node.notes, sortBy);
    node.children.forEach(sortNode);
  };

  sortNode(root);

  return root;
}

import { formatDate as formatAppDate, formatTime as formatAppTime, formatDateForFileName } from "@/lib/dateTimeFormatter";

function formatSidebarDate(ts: number, dateFormat?: string, timeFormat?: string, lang?: string) {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return formatAppTime(d, timeFormat || "24h", lang || "en");
  }
  return formatAppDate(d, dateFormat || "YYYY-MM-DD", lang || "en");
}

function decodeHtmlEntities(str: string): string {
  if (!str || !str.includes("&")) return str;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = str;
  return textarea.value;
}

function stripMarkdownAndFrontmatter(content: string): string {
  return stripHtmlAndMarkdown(content);
}

function getThemeHighlightStyles(theme: string): React.CSSProperties {
  switch (theme) {
    case "rose":
    case "ruby":
    case "crimson":
    case "coral":
      return {
        backgroundColor: "rgba(34, 211, 238, 0.35)", // Sky Cyan
        color: "inherit",
        padding: "0 2px",
        borderRadius: "2px",
        fontWeight: 500,
      };
    case "violet":
    case "lavender":
    case "fuchsia":
    case "indigo":
      return {
        backgroundColor: "rgba(163, 230, 53, 0.35)", // Lime Green
        color: "inherit",
        padding: "0 2px",
        borderRadius: "2px",
        fontWeight: 500,
      };
    case "orange":
    case "amber":
    case "gold":
      return {
        backgroundColor: "rgba(99, 102, 241, 0.30)", // Electric Indigo Blue
        color: "inherit",
        padding: "0 2px",
        borderRadius: "2px",
        fontWeight: 500,
      };
    case "emerald":
    case "teal":
    case "mint":
    case "lime":
    case "default":
      return {
        backgroundColor: "rgba(251, 191, 36, 0.35)", // Warm Golden Amber
        color: "inherit",
        padding: "0 2px",
        borderRadius: "2px",
        fontWeight: 500,
      };
    case "blue":
    case "sky":
    case "cyan":
      return {
        backgroundColor: "rgba(251, 146, 60, 0.35)", // Coral Orange
        color: "inherit",
        padding: "0 2px",
        borderRadius: "2px",
        fontWeight: 500,
      };
    case "slate":
    default:
      return {
        backgroundColor: "rgba(234, 179, 8, 0.35)", // Bright Gold
        color: "inherit",
        padding: "0 2px",
        borderRadius: "2px",
        fontWeight: 500,
      };
  }
}

function highlightMatchText(text: string, searchQuery: string, appTheme: string = "emerald"): React.ReactNode {
  if (!searchQuery.trim() || !text) return text;

  const escapedQuery = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escapedQuery})`, "gi");
  const parts = text.split(regex);
  const style = getThemeHighlightStyles(appTheme);

  return parts.map((part, i) =>
    regex.test(part) ? (
      <mark key={i} style={style}>
        {part}
      </mark>
    ) : (
      part
    )
  );
}

function getSearchPreviewSnippet(content: string, title: string, query: string, noContentLabel: string, isLocked?: boolean) {
  if (isLocked || isEncryptedNote(content)) {
    return "••••••";
  }
  const cleanText = stripMarkdownAndFrontmatter(content);
  if (!cleanText) return title.trim() || noContentLabel;

  const q = query.trim().toLowerCase();
  if (!q) {
    return cleanText.length > 85 ? cleanText.slice(0, 85) + "…" : cleanText;
  }

  const matchIndex = cleanText.toLowerCase().indexOf(q);
  if (matchIndex === -1) {
    return cleanText.length > 85 ? cleanText.slice(0, 85) + "…" : cleanText;
  }

  const start = Math.max(0, matchIndex - 20);
  const end = Math.min(cleanText.length, matchIndex + q.length + 55);
  let snippet = cleanText.slice(start, end);

  if (start > 0) snippet = "…" + snippet;
  if (end < cleanText.length) snippet = snippet + "…";

  return snippet;
}

function getPreview(content: string, title: string, noContentLabel: string, isLocked?: boolean) {
  if (isLocked || isEncryptedNote(content)) {
    return "••••••";
  }
  const cleanText = stripMarkdownAndFrontmatter(content);
  if (!cleanText) {
    const fallbackTitle = title.trim();
    return fallbackTitle || noContentLabel;
  }
  return cleanText.length > 85 ? cleanText.slice(0, 85) + "…" : cleanText;
}

function getFileType(note: Note): "txt" | "md" | "html" | "css" | "canvas" | "image" | "binary" | "zip" | "unknown" {
  if (note.fileType === "image") return "image";
  if (note.fileType === "binary") return "binary";
  const name = note.fileName?.toLowerCase() || "";
  if (name.endsWith(".canvas") || note.contentFormat === "canvas") return "canvas";
  if (name.endsWith(".txt")) return "txt";
  if (name.endsWith(".md") || name.endsWith(".markdown")) return "md";
  if (name.endsWith(".html") || name.endsWith(".htm")) return "html";
  if (name.endsWith(".css") || note.contentFormat === "css") return "css";
  if (name.endsWith(".zip")) return "zip";
  return "unknown";
}

function NoteIcon({ note, active }: { note: Note; active: boolean }) {
  return <SharedNoteIcon note={note} className="h-3.5 w-3.5" active={active} />;
}

function getNoteExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function SidebarComponent({
  notes,
  folderPaths = [],
  activeNoteId,
  openedFolderName,
  pendingReconnectFolder = false,
  onReconnectFolder,
  onSelect,
  onUpdateNote,
  onCreate,
  onCreateFolder,
  onCopyFile,
  onCopyFiles,
  onCopyFolder,
  onPasteToFolder,
  onDuplicateFile,
  onDuplicateFiles,
  onDuplicateFolder,
  onRenameFile,
  onRenameFolder,
  onMoveFile,
  onMoveFiles,
  onMoveFolder,
  canPaste = false,
  onDeleteFile,
  onDeleteFiles,
  onDeleteFolder,
  onOpenFolder,
  onCloseWorkspace,
  confirmBeforeDelete = false,
  sidebarWidth,
  isMobile = false,
  sidebarOpen = true,
  onOpenSidebar,
  onClose,
  onOpenSettings,
  onOpenHelp,
  onRenameTagGlobally,
  onDeleteTagGlobally,
  onToggleFavorite,
  onOpenPinModal,
  isCloudWorkspace = false,
  isLoadingWorkspace = false,
  onOpenWebTab,
  onPreviewAiAttachment,
  trashCount = 0,
  onRestoreTrash,
  onDeleteTrashPermanently,
  onEmptyTrash,
  trashedNotes,
  sharedState,
  onShareFolder,
  onShareFile,
  sharingFolderPath,
  sharingNoteId,
}: SidebarProps) {
  const { settings, updateSetting, setFolderIcon, removeFolderIcon, moveFolderIcons, setFileIcon, removeFileIcon } = useAppSettings();
  const [iconPickerTarget, setIconPickerTarget] = useState<{ type: "folder"; path: string } | { type: "note"; note: Note } | null>(null);
  const [resizingWidth, setResizingWidth] = useState<number | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const dragStartWidthRef = useRef<number>(DEFAULT_SIDEBAR_WIDTH);
  const resizingWidthRef = useRef<number | null>(null);

  const handleRemoveNoteIcon = useCallback(
    (targetNote: Note) => {
      const relPath = targetNote.fileName
        ? (targetNote.folderPath ? `${targetNote.folderPath}/${targetNote.fileName}` : targetNote.fileName)
        : "";
      if (relPath) {
        removeFileIcon(relPath);
      }
      onUpdateNote?.(targetNote.id, { icon: undefined, iconColor: undefined });
    },
    [removeFileIcon, onUpdateNote]
  );
  const [query, setQuery] = useState("");
  const [navFilter, setNavFilter] = useState<"all" | "explore" | "favorites" | "tags" | "trash">("all");
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<"workspace" | "search" | "templates" | "luno-ai" | "favorites" | "tags" | "trash">("workspace");
  const [hasMountedSidebarAi, setHasMountedSidebarAi] = useState(false);
  useEffect(() => {
    if (settings?.appLayout === "compact" && sidebarOpen && activeSection === "luno-ai" && !hasMountedSidebarAi) {
      setHasMountedSidebarAi(true);
    }
  }, [settings?.appLayout, sidebarOpen, activeSection, hasMountedSidebarAi]);
  const [openTemplateFolders, setOpenTemplateFolders] = useState<Set<string>>(
    () => getInitialOpenTemplateFolders()
  );
  const toggleTemplateFolder = (catId: string) => {
    setOpenTemplateFolders((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) {
        next.delete(catId);
      } else {
        next.add(catId);
      }
      try {
        const storage = getLocalStorage();
        storage?.setItem(OPEN_TEMPLATE_FOLDERS_STORAGE_KEY, JSON.stringify(Array.from(next)));
      } catch { /* ignore */ }
      return next;
    });
  };

  const [openTags, setOpenTags] = useState<Set<string>>(() =>
    getInitialOpenTags(openedFolderName)
  );

  // Sync openTags when workspace changes
  useEffect(() => {
    setOpenTags(getInitialOpenTags(openedFolderName));
  }, [openedFolderName]);

  const toggleTag = (tagKey: string) => {
    setOpenTags((prev) => {
      const next = new Set(prev);
      if (next.has(tagKey)) {
        next.delete(tagKey);
      } else {
        next.add(tagKey);
      }
      try {
        const storage = getLocalStorage();
        const wsKey = openedFolderName || "__global__";
        storage?.setItem(OPEN_TAGS_STORAGE_PREFIX + wsKey, JSON.stringify(Array.from(next)));
      } catch { /* ignore */ }
      return next;
    });
  };

  const [lunoAiHistoryOpen, setLunoAiHistoryOpen] = useState(false);
  useEffect(() => {
    const handleHistoryState = (e: Event) => {
      const custom = e as CustomEvent<{ isOpen?: boolean }>;
      if (typeof custom.detail?.isOpen === "boolean") {
        setLunoAiHistoryOpen(custom.detail.isOpen);
      }
    };
    window.addEventListener("luno-ai:history-state-changed", handleHistoryState);
    return () => {
      window.removeEventListener("luno-ai:history-state-changed", handleHistoryState);
    };
  }, []);

  useEffect(() => {
    const handleFocusSidebarSearch = () => {
      if (settings?.appLayout === "compact") {
        setActiveSection("search");
        if (!sidebarOpen) onOpenSidebar?.();
      } else {
        if (!sidebarOpen) onOpenSidebar?.();
      }
      setTimeout(() => {
        if (searchInputRef.current) {
          searchInputRef.current.focus();
          searchInputRef.current.select();
        } else {
          const input = document.querySelector<HTMLInputElement>('input[data-sidebar-search="true"]');
          input?.focus();
          input?.select();
        }
      }, 50);
    };

    window.addEventListener("luno:focus-sidebar-search", handleFocusSidebarSearch);
    return () => {
      window.removeEventListener("luno:focus-sidebar-search", handleFocusSidebarSearch);
    };
  }, [settings?.appLayout, sidebarOpen, onOpenSidebar]);

  useEffect(() => {
    const handleOpenSection = (e: Event) => {
      const custom = e as CustomEvent<"workspace" | "search" | "templates" | "luno-ai" | "favorites" | "tags" | "trash">;
      if (custom.detail) {
        setActiveSection(custom.detail);
        if (!sidebarOpen) onOpenSidebar?.();
      }
    };
    window.addEventListener("luno:open-sidebar-section", handleOpenSection);
    return () => {
      window.removeEventListener("luno:open-sidebar-section", handleOpenSection);
    };
  }, [sidebarOpen, onOpenSidebar]);

  const trashHook = useTrash();
  const currentTrashList = trashedNotes ?? trashHook.trashedNotes;
  const restoreFromTrash = onRestoreTrash ?? trashHook.restoreFromTrash;
  const deletePermanently = onDeleteTrashPermanently ?? trashHook.deletePermanently;
  const emptyTrash = onEmptyTrash ?? trashHook.emptyTrash;

  const [trashFilterType, setTrashFilterType] = useState<"all" | "md" | "txt" | "html" | "canvas" | "other">("all");
  const [trashSortBy, setTrashSortBy] = useState<WorkspaceSortBy>(() => {
    try {
      const storage = getLocalStorage();
      const saved = storage?.getItem(TRASH_SORT_STORAGE_KEY) as WorkspaceSortBy;
      if (
        saved &&
        [
          "name-asc",
          "name-desc",
          "modified-desc",
          "modified-asc",
          "created-desc",
          "created-asc",
        ].includes(saved)
      ) {
        return saved;
      }
    } catch {
      // fallback
    }
    return "name-asc";
  });

  const handleTrashSortChange = (newSort: WorkspaceSortBy) => {
    setTrashSortBy(newSort);
    try {
      const storage = getLocalStorage();
      storage?.setItem(TRASH_SORT_STORAGE_KEY, newSort);
    } catch {
      // ignore
    }
  };

  const [selectedTrashIds, setSelectedTrashIds] = useState<string[]>([]);
  const [emptyTrashDialogOpen, setEmptyTrashDialogOpen] = useState(false);
  const [deletePermanentDialogOpen, setDeletePermanentDialogOpen] = useState(false);
  const [pendingDeleteTrashIds, setPendingDeleteTrashIds] = useState<string[]>([]);

  const filteredTrashList = useMemo(() => {
    const filtered = currentTrashList.filter((note) => {
      if (trashFilterType !== "all") {
        const name = (note.fileName || "").toLowerCase();
        if (trashFilterType === "md" && !name.endsWith(".md") && !name.endsWith(".markdown")) return false;
        if (trashFilterType === "txt" && !name.endsWith(".txt")) return false;
        if (trashFilterType === "html" && !name.endsWith(".html") && !name.endsWith(".htm")) return false;
        if (trashFilterType === "canvas" && !name.endsWith(".canvas")) return false;
        if (trashFilterType === "other") {
          const isDoc = name.endsWith(".md") || name.endsWith(".markdown") || name.endsWith(".txt") || name.endsWith(".html") || name.endsWith(".htm") || name.endsWith(".canvas");
          if (isDoc) return false;
        }
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (trashSortBy === "name-asc") {
        const nameA = a.fileName || a.title || "";
        const nameB = b.fileName || b.title || "";
        return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: "base" });
      }
      if (trashSortBy === "name-desc") {
        const nameA = a.fileName || a.title || "";
        const nameB = b.fileName || b.title || "";
        return nameB.localeCompare(nameA, undefined, { numeric: true, sensitivity: "base" });
      }
      if (trashSortBy === "modified-desc") {
        const modA = a.updatedAt || (a as any).deletedAt || a.createdAt || 0;
        const modB = b.updatedAt || (b as any).deletedAt || b.createdAt || 0;
        return modB - modA;
      }
      if (trashSortBy === "modified-asc") {
        const modA = a.updatedAt || (a as any).deletedAt || a.createdAt || 0;
        const modB = b.updatedAt || (b as any).deletedAt || b.createdAt || 0;
        return modA - modB;
      }
      if (trashSortBy === "created-desc") {
        const creA = a.createdAt || (a as any).deletedAt || 0;
        const creB = b.createdAt || (b as any).deletedAt || 0;
        return creB - creA;
      }
      if (trashSortBy === "created-asc") {
        const creA = a.createdAt || (a as any).deletedAt || 0;
        const creB = b.createdAt || (b as any).deletedAt || 0;
        return creA - creB;
      }
      return 0;
    });
  }, [currentTrashList, trashFilterType, trashSortBy]);

  const [favoritesFilterType, setFavoritesFilterType] = useState<"all" | "md" | "txt" | "html" | "canvas" | "image">("all");
  const [favoritesSortBy, setFavoritesSortBy] = useState<WorkspaceSortBy>(() => {
    try {
      const storage = getLocalStorage();
      const saved = storage?.getItem(FAVORITES_SORT_STORAGE_KEY) as WorkspaceSortBy;
      if (
        saved &&
        [
          "name-asc",
          "name-desc",
          "modified-desc",
          "modified-asc",
          "created-desc",
          "created-asc",
        ].includes(saved)
      ) {
        return saved;
      }
    } catch {
      // fallback
    }
    return "name-asc";
  });

  const handleFavoritesSortChange = (newSort: WorkspaceSortBy) => {
    setFavoritesSortBy(newSort);
    try {
      const storage = getLocalStorage();
      storage?.setItem(FAVORITES_SORT_STORAGE_KEY, newSort);
    } catch {
      // ignore
    }
  };

  const [tagsFilterType, setTagsFilterType] = useState<"all" | "md" | "txt" | "html" | "canvas" | "image" | "other">("all");
  const [tagsSortBy, setTagsSortBy] = useState<WorkspaceSortBy>(() => {
    try {
      const storage = getLocalStorage();
      const saved = storage?.getItem(TAGS_SORT_STORAGE_KEY) as WorkspaceSortBy;
      if (
        saved &&
        [
          "name-asc",
          "name-desc",
          "modified-desc",
          "modified-asc",
          "created-desc",
          "created-asc",
        ].includes(saved)
      ) {
        return saved;
      }
    } catch {
      // fallback
    }
    return "name-asc";
  });

  const handleTagsSortChange = (newSort: WorkspaceSortBy) => {
    setTagsSortBy(newSort);
    try {
      const storage = getLocalStorage();
      storage?.setItem(TAGS_SORT_STORAGE_KEY, newSort);
    } catch {
      // ignore
    }
  };

  const [searchFilterType, setSearchFilterType] = useState<"all" | "md" | "txt" | "html" | "canvas" | "image" | "other">("all");
  const [searchSortBy, setSearchSortBy] = useState<WorkspaceSortBy>(() => {
    try {
      const storage = getLocalStorage();
      const saved = storage?.getItem(SEARCH_SORT_STORAGE_KEY) as WorkspaceSortBy;
      if (
        saved &&
        [
          "name-asc",
          "name-desc",
          "modified-desc",
          "modified-asc",
          "created-desc",
          "created-asc",
        ].includes(saved)
      ) {
        return saved;
      }
    } catch {
      // fallback
    }
    return "name-asc";
  });

  const handleSearchSortChange = (newSort: WorkspaceSortBy) => {
    setSearchSortBy(newSort);
    try {
      const storage = getLocalStorage();
      storage?.setItem(SEARCH_SORT_STORAGE_KEY, newSort);
    } catch {
      // ignore
    }
  };

  const [templatesFilterType, setTemplatesFilterType] = useState<"all" | "md" | "txt" | "html" | "canvas" | "image" | "other">("all");
  const [templatesSortBy, setTemplatesSortBy] = useState<WorkspaceSortBy>(() => {
    try {
      const storage = getLocalStorage();
      const saved = storage?.getItem(TEMPLATES_SORT_STORAGE_KEY) as WorkspaceSortBy;
      if (saved && ["name-asc", "name-desc"].includes(saved)) {
        return saved;
      }
    } catch {
      // fallback
    }
    return "name-asc";
  });

  const handleTemplatesSortChange = (newSort: WorkspaceSortBy) => {
    setTemplatesSortBy(newSort);
    try {
      const storage = getLocalStorage();
      storage?.setItem(TEMPLATES_SORT_STORAGE_KEY, newSort);
    } catch {
      // ignore
    }
  };

  const allFilteredTrashSelected = filteredTrashList.length > 0 && filteredTrashList.every((n) => selectedTrashIds.includes(n.id));
  const someFilteredTrashSelected = filteredTrashList.some((n) => selectedTrashIds.includes(n.id)) && !allFilteredTrashSelected;

  const handleToggleSelectAllTrash = () => {
    if (allFilteredTrashSelected) {
      const filteredIdSet = new Set(filteredTrashList.map((n) => n.id));
      setSelectedTrashIds((prev) => prev.filter((id) => !filteredIdSet.has(id)));
    } else {
      const filteredIdSet = new Set(filteredTrashList.map((n) => n.id));
      setSelectedTrashIds((prev) => Array.from(new Set([...prev, ...filteredIdSet])));
    }
  };

  const handleToggleSelectTrashRow = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedTrashIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleRestoreSelectedTrash = () => {
    if (selectedTrashIds.length === 0) return;
    restoreFromTrash(selectedTrashIds);
    setSelectedTrashIds([]);
  };

  const handleRestoreAllTrash = () => {
    if (currentTrashList.length === 0) return;
    restoreFromTrash(currentTrashList.map((n) => n.id));
    setSelectedTrashIds([]);
  };

  const handlePromptDeleteSelectedTrash = (ids?: string[]) => {
    const targetIds = ids ?? selectedTrashIds;
    if (targetIds.length === 0) return;
    setPendingDeleteTrashIds(targetIds);
    setDeletePermanentDialogOpen(true);
  };

  const handleConfirmPermanentDeleteTrash = () => {
    if (pendingDeleteTrashIds.length > 0) {
      deletePermanently(pendingDeleteTrashIds);
      setSelectedTrashIds((prev) => prev.filter((id) => !pendingDeleteTrashIds.includes(id)));
      setPendingDeleteTrashIds([]);
    }
    setDeletePermanentDialogOpen(false);
  };

  const renderTrashedNoteIcon = (note: TrashedNote, cls = "h-3.5 w-3.5 shrink-0") => {
    if (settings?.showFileIcons === false) return null;
    if (note.icon) {
      const custom = renderCustomIcon(note.icon, cls, { color: note.iconColor });
      if (custom) return custom;
    }
    const defaultKey = getDefaultFileIconKey(note.fileName, note.fileType);
    const IconComp = getToolbarIcon(defaultKey, settings?.iconPack || "lucide");
    return <IconComp className={`${cls} text-muted-foreground/80`} />;
  };

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleFilterEvent = (e: Event) => {
      const custom = e as CustomEvent<"all" | "explore" | "favorites" | "tags" | "trash">;
      if (custom.detail) {
        setNavFilter(custom.detail);
        setQuery("");
      }
    };
    const handleFocusSearch = () => {
      if (settings?.appLayout === "compact") {
        setActiveSection("search");
        if (!sidebarOpen) {
          onOpenSidebar?.();
        }
      }
      setTimeout(() => {
        if (searchInputRef.current) {
          searchInputRef.current.focus();
          searchInputRef.current.select();
        } else {
          const input = document.querySelector<HTMLInputElement>('input[data-sidebar-search="true"]');
          input?.focus();
          input?.select();
        }
      }, 50);
    };
    window.addEventListener("luno:filter-notes", handleFilterEvent);
    window.addEventListener("luno:focus-sidebar-search", handleFocusSearch);
    return () => {
      window.removeEventListener("luno:filter-notes", handleFilterEvent);
      window.removeEventListener("luno:focus-sidebar-search", handleFocusSearch);
    };
  }, [settings?.appLayout, sidebarOpen, onOpenSidebar]);

  const [renameTagModalOpen, setRenameTagModalOpen] = useState(false);
  const [renameTagOldName, setRenameTagOldName] = useState("");
  const [renameTagNewName, setRenameTagNewName] = useState("");
  const [deleteTagModalOpen, setDeleteTagModalOpen] = useState(false);
  const [deleteTagTarget, setDeleteTagTarget] = useState("");

  const [openFolders, setOpenFolders] = useState<Set<string>>(() =>
    getInitialOpenFolders(openedFolderName)
  );
  const prevWorkspaceRef = useRef<string | null | undefined>(openedFolderName);


  const [selectedFolderPath, setSelectedFolderPath] = useState<string>("");
  const [sortBy, setSortBy] = useState<WorkspaceSortBy>(() => {
    try {
      const storage = getLocalStorage();
      const saved = storage?.getItem(WORKSPACE_SORT_STORAGE_KEY) as WorkspaceSortBy;
      if (
        saved &&
        [
          "name-asc",
          "name-desc",
          "modified-desc",
          "modified-asc",
          "created-desc",
          "created-asc",
        ].includes(saved)
      ) {
        return saved;
      }
    } catch {
      // fallback
    }
    return "name-asc";
  });

  const handleSortChange = (newSort: WorkspaceSortBy) => {
    setSortBy(newSort);
    try {
      const storage = getLocalStorage();
      storage?.setItem(WORKSPACE_SORT_STORAGE_KEY, newSort);
    } catch {
      // ignore
    }
  };
  const [createFileDialogOpen, setCreateFileDialogOpen] = useState(false);
  const [createFolderDialogOpen, setCreateFolderDialogOpen] = useState(false);
  const [pendingCreate, setPendingCreate] = useState<null | { kind: "file" | "folder"; fileName?: string; contentFormat?: "plain" | "markdown" | "html" | "css" | "javascript" | "js" | "canvas"; folderName?: string }>(null);

  const openFolderBeforeCreation = () => {
    if (!openedFolderName && onOpenFolder) {
      onOpenFolder();
      return true;
    }
    return false;
  };

  const openCreateFileDialog = (targetFolder?: string | React.MouseEvent) => {
    if (typeof targetFolder === "string") {
      setSelectedFolderPath(targetFolder);
    } else {
      setSelectedFolderPath(currentFolderPath);
    }
    setNewFileExt(settings.defaultExtension);
    setCreateFileDialogOpen(true);
  };

  const openCreateFolderDialog = (targetFolder?: string | React.MouseEvent) => {
    if (typeof targetFolder === "string") {
      setSelectedFolderPath(targetFolder);
    } else {
      setSelectedFolderPath(currentFolderPath);
    }
    setCreateFolderDialogOpen(true);
  };
  const [renameFileDialogOpen, setRenameFileDialogOpen] = useState(false);
  const [renameFolderDialogOpen, setRenameFolderDialogOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newFileExt, setNewFileExt] = useState<"txt" | "md" | "html" | "css" | "js" | "canvas">(() => settings.defaultExtension);
  const [newFolderName, setNewFolderName] = useState("");
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(new Set());
  const [lastSelectedNoteId, setLastSelectedNoteId] = useState<string | null>(null);
  const [renameFileName, setRenameFileName] = useState("");
  const [renameFolderName, setRenameFolderName] = useState("");
  const [renameTargetNote, setRenameTargetNote] = useState<Note | null>(null);
  const [renameTargetFolderPath, setRenameTargetFolderPath] = useState<string>("");
  const [draggedItem, setDraggedItem] = useState<{ kind: "file" | "folder"; note?: Note; notes?: Note[]; folderPath?: string } | null>(null);
  const potentialDragNoteIdRef = useRef<string | null>(null);
  const [dropTargetFolderPath, setDropTargetFolderPath] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmTargets, setDeleteConfirmTargets] = useState<Note[]>([]);
  // State for folder delete confirmation
  const [deleteFolderConfirmOpen, setDeleteFolderConfirmOpen] = useState(false);
  const [deleteFolderTargetPath, setDeleteFolderTargetPath] = useState<string | null>(null);
    const handleDeleteFolderFromContext = (folderPath: string) => {
      if (confirmBeforeDelete) {
        setDeleteFolderTargetPath(folderPath);
        setDeleteFolderConfirmOpen(true);
      } else {
        onDeleteFolder?.(folderPath);
      }
    };

    const handleDeleteFolderConfirmed = () => {
      if (deleteFolderTargetPath) {
        onDeleteFolder?.(deleteFolderTargetPath);
      }
      setDeleteFolderConfirmOpen(false);
      setDeleteFolderTargetPath(null);
    };
  const dragExpandTimeoutRef = useRef<number | null>(null);
  const { t, language } = useTranslation();
  const isTh = language === "th";

  const handleFocusSearchFromCollapsed = () => {
    onOpenSidebar?.();
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent("luno:focus-sidebar-search"));
      if (searchInputRef.current) {
        searchInputRef.current.focus();
        searchInputRef.current.select();
      }
    }, 50);
  };
  const activeNote = useMemo(() => notes.find((n) => n.id === activeNoteId) ?? null, [notes, activeNoteId]);
  const currentFolderPath = activeNote?.folderPath || "";

  useEffect(() => {
    setSelectedFolderPath(currentFolderPath);
  }, [currentFolderPath]);

  // Complete pending creation when a folder gets opened
  useEffect(() => {
    if (!pendingCreate) return;
    if (!openedFolderName) return;

    if (pendingCreate.kind === "file") {
      const defaultExtStr = String(settings.defaultExtension || "md");
      const defaultFormat = defaultExtStr === "html" ? ("html" as const) : defaultExtStr === "css" ? ("css" as const) : (defaultExtStr === "js" || defaultExtStr === "javascript") ? ("javascript" as const) : defaultExtStr === "txt" ? ("plain" as const) : ("markdown" as const);
      const fileName = pendingCreate.fileName ?? `Untitled.${defaultExtStr}`;
      const contentFormat = pendingCreate.contentFormat ?? defaultFormat;
      onCreate(selectedFolderPath || currentFolderPath, { fileName, contentFormat });
    } else if (pendingCreate.kind === "folder") {
      if (onCreateFolder) onCreateFolder(selectedFolderPath || currentFolderPath, pendingCreate.folderName ?? "Untitled");
    }

    setPendingCreate(null);
  }, [openedFolderName, pendingCreate, onCreate, onCreateFolder, selectedFolderPath, currentFolderPath]);

  const hasTreeView = useMemo(
    () => Boolean(openedFolderName) || notes.some((n) => n.folderPath !== undefined) || folderPaths.length > 0,
    [openedFolderName, notes, folderPaths]
  );

  const effectiveNotes = useMemo(() => (openedFolderName ? notes : []), [openedFolderName, notes]);

  const filteredFavoriteNotes = useMemo(() => {
    const favs = effectiveNotes.filter((n) => n.isFavorite);
    const filtered = favs.filter((note) => {
      if (favoritesFilterType !== "all") {
        const name = (note.fileName || "").toLowerCase();
        const isMd = name.endsWith(".md") || name.endsWith(".markdown") || note.contentFormat === "markdown";
        const isHtml = name.endsWith(".html") || name.endsWith(".htm") || note.contentFormat === "html";
        const isTxt = name.endsWith(".txt") || note.contentFormat === "plain";
        const isImg = note.fileType === "image" || /\.(png|jpe?g|gif|webp|svg|ico)$/i.test(name);

        if (favoritesFilterType === "md" && !isMd) return false;
        if (favoritesFilterType === "txt" && !isTxt) return false;
        if (favoritesFilterType === "html" && !isHtml) return false;
        if (favoritesFilterType === "canvas" && !(name.endsWith(".canvas") || note.contentFormat === "canvas")) return false;
        if (favoritesFilterType === "image" && !isImg) return false;
      }
      return true;
    });
    return sortNotesList(filtered, favoritesSortBy);
  }, [effectiveNotes, favoritesFilterType, favoritesSortBy]);

  const vaultTagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of effectiveNotes) {
      if (isMarkdownNote(n) && n.tags) {
        for (const t of n.tags) {
          const norm = t.trim();
          if (norm) {
            const lower = norm.toLowerCase();
            map.set(lower, (map.get(lower) || 0) + 1);
          }
        }
      }
    }
    const result: Array<{ tag: string; lower: string; count: number }> = [];
    const seenLower = new Set<string>();
    for (const n of effectiveNotes) {
      if (isMarkdownNote(n) && n.tags) {
        for (const t of n.tags) {
          const norm = t.trim();
          const lower = norm.toLowerCase();
          if (norm && !seenLower.has(lower)) {
            seenLower.add(lower);
            result.push({ tag: norm, lower, count: map.get(lower) || 0 });
          }
        }
      }
    }
    return result.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [effectiveNotes]);

  const favoriteNotesCount = useMemo(
    () => effectiveNotes.filter((n) => n.isFavorite).length,
    [effectiveNotes]
  );

  const filtered = useMemo(
    () => {
      let list = effectiveNotes;

      if (navFilter === "favorites") {
        list = list.filter((n) => n.isFavorite);
      }

      if (selectedTagFilter) {
        const targetLower = selectedTagFilter.toLowerCase();
        list = list.filter((n) => n.tags?.some((t) => t.toLowerCase() === targetLower));
      }

      if (query) {
        const q = query.trim().toLowerCase();
        if (q.startsWith("#")) {
          const tagQ = q.slice(1);
          list = list.filter((n) => n.tags?.some((t) => t.toLowerCase().includes(tagQ)));
        } else {
          list = list.filter((n) => {
            const titleMatch = n.title?.toLowerCase().includes(q);
            const fileNameMatch = n.fileName?.toLowerCase().includes(q);
            const isNoteLocked = Boolean(n.isLocked || isEncryptedNote(n.content));
            const isCanvas = n.contentFormat === "canvas" || n.fileName?.toLowerCase().endsWith(".canvas");
            const contentMatch = isNoteLocked ? false : isCanvas ? extractCanvasSearchableText(n.content).toLowerCase().includes(q) : n.content?.toLowerCase().includes(q);
            const tagMatch = n.tags?.some((t) => t.toLowerCase().includes(q));
            return titleMatch || fileNameMatch || contentMatch || tagMatch;
          });
        }
      }

      return sortNotesList(list, sortBy);
    },
    [effectiveNotes, query, navFilter, selectedTagFilter, sortBy],
  );

  const searchFilteredNotes = useMemo(() => {
    let list = effectiveNotes;

    if (query) {
      const q = query.trim().toLowerCase();
      if (q.startsWith("#")) {
        const tagQ = q.slice(1);
        list = list.filter((n) => n.tags?.some((t) => t.toLowerCase().includes(tagQ)));
      } else {
        list = list.filter((n) => {
          const titleMatch = n.title?.toLowerCase().includes(q);
          const fileNameMatch = n.fileName?.toLowerCase().includes(q);
          const isNoteLocked = Boolean(n.isLocked || isEncryptedNote(n.content));
          const isCanvas = n.contentFormat === "canvas" || n.fileName?.toLowerCase().endsWith(".canvas");
          const contentMatch = isNoteLocked ? false : isCanvas ? extractCanvasSearchableText(n.content).toLowerCase().includes(q) : n.content?.toLowerCase().includes(q);
          const tagMatch = n.tags?.some((t) => t.toLowerCase().includes(q));
          return titleMatch || fileNameMatch || contentMatch || tagMatch;
        });
      }
    }

    if (searchFilterType !== "all") {
      list = list.filter((note) => {
        const name = (note.fileName || note.title || "").toLowerCase();
        const ext = getNoteExtension(name);
        const isMd = ext === "md" || ext === "markdown" || note.contentFormat === "markdown";
        const isTxt = ext === "txt" || note.contentFormat === "plain";
        const isHtml = ext === "html" || ext === "htm" || note.contentFormat === "html";
        const isCanvas = ext === "canvas" || note.contentFormat === "canvas";
        const isImg = note.fileType === "image" || /\.(png|jpe?g|gif|webp|svg|ico)$/i.test(name);

        if (searchFilterType === "md") return isMd;
        if (searchFilterType === "txt") return isTxt;
        if (searchFilterType === "html") return isHtml;
        if (searchFilterType === "canvas") return isCanvas;
        if (searchFilterType === "image") return isImg;
        if (searchFilterType === "other") return !isMd && !isTxt && !isHtml && !isCanvas && !isImg;
        return true;
      });
    }

    return sortNotesList(list, searchSortBy);
  }, [effectiveNotes, query, searchFilterType, searchSortBy]);

  const totalFilteredTemplates = useMemo(() => {
    return TEMPLATE_DEFINITIONS.filter((item) => {
      if (templatesFilterType === "all") return true;
      if (templatesFilterType === "md") return item.formatExt === "md";
      if (templatesFilterType === "txt") return item.formatExt === "txt";
      if (templatesFilterType === "html") return item.formatExt === "html";
      if (templatesFilterType === "canvas") return item.formatExt === "canvas";
      return false;
    }).length;
  }, [templatesFilterType]);

  const folderTree = useMemo(
    () => buildFolderTree(effectiveNotes, folderPaths, openedFolderName, sortBy),
    [effectiveNotes, folderPaths, openedFolderName, sortBy]
  );

  useEffect(() => {
    if (!openedFolderName) {
      prevWorkspaceRef.current = null;
      setOpenFolders(new Set(["__opened_root__"]));
      return;
    }

    if (prevWorkspaceRef.current !== openedFolderName) {
      prevWorkspaceRef.current = openedFolderName;
      try {
        const storage = getLocalStorage();
        if (storage) {
          storage.setItem(LAST_WORKSPACE_STORAGE_KEY, openedFolderName);
          const raw = storage.getItem(OPEN_FOLDERS_STORAGE_PREFIX + openedFolderName);
          if (raw) {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr) && arr.length > 0) {
              setOpenFolders(new Set(arr));
              return;
            }
          }
          const rootOnly = new Set(["__opened_root__"]);
          storage.setItem(OPEN_FOLDERS_STORAGE_PREFIX + openedFolderName, JSON.stringify(Array.from(rootOnly)));
          setOpenFolders(rootOnly);
        } else {
          setOpenFolders(new Set(["__opened_root__"]));
        }
      } catch {
        setOpenFolders(new Set(["__opened_root__"]));
      }
    }
  }, [openedFolderName]);

  // Persist openFolders whenever they change for the current workspace
  useEffect(() => {
    if (!openedFolderName) return;
    try {
      const storage = getLocalStorage();
      if (storage) {
        storage.setItem(LAST_WORKSPACE_STORAGE_KEY, openedFolderName);
        storage.setItem(
          OPEN_FOLDERS_STORAGE_PREFIX + openedFolderName,
          JSON.stringify(Array.from(openFolders))
        );
        window.dispatchEvent(
          new CustomEvent("luno:open-folders-changed", {
            detail: { workspace: openedFolderName, openFolders: Array.from(openFolders) },
          })
        );
      }
    } catch {
      // Ignore storage errors
    }
  }, [openFolders, openedFolderName]);

  // Sync openFolders if changed externally (e.g. from workspace dialogs)
  useEffect(() => {
    if (!openedFolderName) return;

    const handleFoldersChanged = (e: Event) => {
      const customEvent = e as CustomEvent<{ workspace?: string; openFolders?: string[] }>;
      if (customEvent.detail?.workspace === openedFolderName && Array.isArray(customEvent.detail?.openFolders)) {
        const nextArray = customEvent.detail.openFolders;
        setOpenFolders((prev) => {
          if (prev.size === nextArray.length && nextArray.every((p) => prev.has(p))) {
            return prev;
          }
          return new Set(nextArray);
        });
      }
    };

    window.addEventListener("luno:open-folders-changed", handleFoldersChanged);
    return () => {
      window.removeEventListener("luno:open-folders-changed", handleFoldersChanged);
    };
  }, [openedFolderName]);
  const getVisibleNotesInTree = (node: FolderNode, openFolderSet: Set<string>): Note[] => {
    const result: Note[] = [];
    const traverse = (n: FolderNode) => {
      const isRoot = (n.path === "" && !n.name) || n.path === "__opened_root__";
      const isOpen = isRoot || openFolderSet.has(n.path);
      if (!isOpen) return;

      result.push(...n.notes);
      for (const child of n.children) {
        traverse(child);
      }
    };
    traverse(node);
    return result;
  };

  const selectableNotes = useMemo(() => {
    if (hasTreeView && !query && !selectedTagFilter) {
      return getVisibleNotesInTree(folderTree, openFolders);
    }
    return query || selectedTagFilter || !hasTreeView ? filtered : effectiveNotes;
  }, [hasTreeView, query, selectedTagFilter, folderTree, openFolders, filtered, effectiveNotes]);

  const setSingleSelectedNote = (noteId: string) => {
    setSelectedNoteIds(new Set([noteId]));
    setLastSelectedNoteId(noteId);
  };

  const handleNoteSelection = (noteId: string, event: React.MouseEvent<HTMLButtonElement>) => {
    // Right click (button === 2)
    if (event.button === 2) {
      if (selectedNoteIds.has(noteId)) {
        // Right-clicking on an already-selected file preserves the multi-selection for context actions
        return;
      }
      setSingleSelectedNote(noteId);
      return;
    }

    // Ignore non-left click
    if (event.button !== 0) {
      return;
    }

    if (event.shiftKey && lastSelectedNoteId) {
      const ids = selectableNotes.map((n) => n.id);
      const start = ids.indexOf(lastSelectedNoteId);
      const end = ids.indexOf(noteId);
      if (start !== -1 && end !== -1) {
        const [from, to] = start < end ? [start, end] : [end, start];
        setSelectedNoteIds(new Set(ids.slice(from, to + 1)));
      } else {
        setSingleSelectedNote(noteId);
      }
    } else if (event.ctrlKey || event.metaKey) {
      setSelectedNoteIds((prev) => {
        const next = new Set(prev);
        if (next.has(noteId)) next.delete(noteId);
        else next.add(noteId);
        if (next.size === 0) next.add(noteId);
        return next;
      });
      setLastSelectedNoteId(noteId);
    } else {
      if (selectedNoteIds.has(noteId) && selectedNoteIds.size > 1) {
        // Multi-selection exists and user clicked down on one of the selected files:
        // Do NOT unselect immediately; keep multi-selection in case the user starts dragging.
        potentialDragNoteIdRef.current = noteId;
        return;
      }
      potentialDragNoteIdRef.current = null;
      setSingleSelectedNote(noteId);
    }
  };

  const getContextTargetNotes = (note: Note) => {
    const activeIds = selectedNoteIds.has(note.id) && selectedNoteIds.size > 0
      ? selectedNoteIds
      : new Set([note.id]);
    return notes.filter((n) => activeIds.has(n.id));
  };

  const handleCopyFromContext = (note: Note) => {
    const targets = getContextTargetNotes(note);
    if (targets.length > 1) onCopyFiles?.(targets);
    else onCopyFile?.(targets[0]);
  };

  const getWorkspacePath = useCallback(async () => {
    const electronAPI = (window as unknown as { electronAPI?: Record<string, any> }).electronAPI;
    if (electronAPI?.getSavedWorkspace) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        return (saved?.folderPath || saved?.path || "") as string;
      } catch {
        return "";
      }
    }
    return "";
  }, []);

  const handleCopyNoteRelativePath = useCallback(async (note: Note) => {
    const targets = getContextTargetNotes(note);
    if (!targets.length) return;
    const paths = targets.map((n) => {
      const fileName = n.fileName || n.title;
      return n.folderPath ? `${n.folderPath}/${fileName}` : fileName;
    });
    const text = paths.join("\n");
    await copyToClipboard(text);
    toast({
      title: t("sidebar.copiedRelativePath"),
      description: text,
    });
  }, [getContextTargetNotes, t]);

  const handleCopyNoteAbsolutePath = useCallback(async (note: Note) => {
    const targets = getContextTargetNotes(note);
    if (!targets.length) return;
    const ws = await getWorkspacePath();
    const paths = targets.map((n) => {
      const fileName = n.fileName || n.title;
      const rel = n.folderPath ? `${n.folderPath}/${fileName}` : fileName;
      if (!ws) return rel;
      const cleanWs = ws.replace(/[\\/]+$/, "");
      return `${cleanWs}/${rel.replace(/^[\\/]+/, "")}`;
    });
    const text = paths.join("\n");
    await copyToClipboard(text);
    toast({
      title: t("sidebar.copiedAbsolutePath"),
      description: text,
    });
  }, [getContextTargetNotes, getWorkspacePath, t]);

  const handleCopyFolderRelativePath = useCallback(async (folderPath: string) => {
    const rel = folderPath === "__opened_root__" ? "" : folderPath;
    await copyToClipboard(rel);
    toast({
      title: t("sidebar.copiedRelativePath"),
      description: rel,
    });
  }, [t]);

  const handleCopyFolderAbsolutePath = useCallback(async (folderPath: string) => {
    const ws = await getWorkspacePath();
    const rel = folderPath === "__opened_root__" ? "" : folderPath;
    const cleanWs = ws.replace(/[\\/]+$/, "");
    const full = cleanWs ? (rel ? `${cleanWs}/${rel.replace(/^[\\/]+/, "")}` : cleanWs) : rel;
    await copyToClipboard(full);
    toast({
      title: t("sidebar.copiedAbsolutePath"),
      description: full,
    });
  }, [getWorkspacePath, t]);

  const handleDuplicateFromContext = (note: Note) => {
    const targets = getContextTargetNotes(note);
    if (targets.length > 1) onDuplicateFiles?.(targets);
    else onDuplicateFile?.(targets[0]);
  };

  const handleDeleteFromContext = (note: Note) => {
    const targets = getContextTargetNotes(note);
    if (confirmBeforeDelete) {
      setDeleteConfirmTargets(targets);
      setDeleteConfirmOpen(true);
    } else if (targets.length > 1) {
      onDeleteFiles?.(targets);
    } else {
      onDeleteFile?.(targets[0]);
    }
  };

  const handleDeleteConfirmed = () => {
    if (deleteConfirmTargets.length > 1) onDeleteFiles?.(deleteConfirmTargets);
    else if (deleteConfirmTargets.length === 1) onDeleteFile?.(deleteConfirmTargets[0]);
    setDeleteConfirmOpen(false);
    setDeleteConfirmTargets([]);
  };

  const handleDropToFolder = (rawTargetFolderPath: string) => {
    if (!draggedItem) return;

    const targetFolderPath = rawTargetFolderPath === "__opened_root__" ? "" : rawTargetFolderPath;

    if (draggedItem.kind === "file") {
      const dragNotes = draggedItem.notes && draggedItem.notes.length > 0
        ? draggedItem.notes
        : draggedItem.note
        ? [draggedItem.note]
        : [];

      if (dragNotes.length > 1 && onMoveFiles) {
        onMoveFiles(dragNotes, targetFolderPath);
      } else if (dragNotes.length > 0) {
        for (const n of dragNotes) {
          onMoveFile?.(n, targetFolderPath);
        }
      }
    }

    if (draggedItem.kind === "folder" && draggedItem.folderPath) {
      const folderName = draggedItem.folderPath.split("/").filter(Boolean).pop() || draggedItem.folderPath;
      const newFolderPath = targetFolderPath ? `${targetFolderPath}/${folderName}` : folderName;
      moveFolderIcons(draggedItem.folderPath, newFolderPath);
      onMoveFolder?.(draggedItem.folderPath, targetFolderPath);
    }

    setDraggedItem(null);
    setDropTargetFolderPath(null);
    if (dragExpandTimeoutRef.current) {
      window.clearTimeout(dragExpandTimeoutRef.current);
      dragExpandTimeoutRef.current = null;
    }
  };

  const scheduleFolderExpandOnDrag = (folderPath: string, isOpen: boolean) => {
    if (isOpen) return;
    if (dragExpandTimeoutRef.current) {
      window.clearTimeout(dragExpandTimeoutRef.current);
    }

    dragExpandTimeoutRef.current = window.setTimeout(() => {
      setOpenFolders((prev) => {
        if (prev.has(folderPath)) return prev;
        const next = new Set(prev);
        next.add(folderPath);
        return next;
      });
      dragExpandTimeoutRef.current = null;
    }, 350);
  };

  const toggleFolder = useCallback((path: string) => {
    setOpenFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const hasNamedWorkspaceRoot = Boolean(folderTree.path === "__opened_root__" && folderTree.name);
  const workspaceScrollRef = useRef<HTMLDivElement | null>(null);
  const [workspaceScrollEl, setWorkspaceScrollEl] = useState<HTMLDivElement | null>(null);
  const folderSubtreeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const folderHeaderRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const subtreeRefCallbacks = useRef<Map<string, (el: HTMLDivElement | null) => void>>(new Map());
  const headerRefCallbacks = useRef<Map<string, (el: HTMLButtonElement | null) => void>>(new Map());
  const pendingCollapseScrollTopRef = useRef<number | null>(null);
  const [stickyFoldersState, setStickyFoldersState] = useState<ComputeStickyFoldersResult<FolderNode>>({
    entries: [],
    totalHeight: 0,
  });

  const setWorkspaceScrollContainerRef = useCallback((el: HTMLDivElement | null) => {
    workspaceScrollRef.current = el;
    setWorkspaceScrollEl(el);
  }, []);

  const getFolderSubtreeRef = useCallback((path: string) => {
    let cb = subtreeRefCallbacks.current.get(path);
    if (!cb) {
      cb = (el: HTMLDivElement | null) => {
        if (el) {
          folderSubtreeRefs.current.set(path, el);
        } else {
          folderSubtreeRefs.current.delete(path);
          subtreeRefCallbacks.current.delete(path);
        }
      };
      subtreeRefCallbacks.current.set(path, cb);
    }
    return cb;
  }, []);

  const getFolderHeaderRef = useCallback((path: string) => {
    let cb = headerRefCallbacks.current.get(path);
    if (!cb) {
      cb = (el: HTMLButtonElement | null) => {
        if (el) {
          folderHeaderRefs.current.set(path, el);
        } else {
          folderHeaderRefs.current.delete(path);
          headerRefCallbacks.current.delete(path);
        }
      };
      headerRefCallbacks.current.set(path, cb);
    }
    return cb;
  }, []);

  const recomputeStickyFolders = useCallback(() => {
    const container = workspaceScrollRef.current;
    if (!container) {
      setStickyFoldersState((prev) =>
        prev.entries.length === 0 && prev.totalHeight === 0 ? prev : { entries: [], totalHeight: 0 }
      );
      return;
    }

    const scrollTop = container.scrollTop;

    if (scrollTop <= 0 || (hasNamedWorkspaceRoot && !openFolders.has(folderTree.path))) {
      setStickyFoldersState((prev) =>
        prev.entries.length === 0 && prev.totalHeight === 0 ? prev : { entries: [], totalHeight: 0 }
      );
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const containerHeight = containerRect.height || container.clientHeight;

    const nextResult = computeStickyFolders<FolderNode>({
      rootChildren: folderTree.children,
      startDepth: hasNamedWorkspaceRoot ? 1 : 0,
      openFolders,
      scrollTop,
      containerHeight,
      measureNode: (path) => {
        const subtreeEl = folderSubtreeRefs.current.get(path);
        const headerEl = folderHeaderRefs.current.get(path);
        if (!subtreeEl || !headerEl) return null;
        const headerRect = headerEl.getBoundingClientRect();
        const subtreeRect = subtreeEl.getBoundingClientRect();
        return {
          headerTop: headerRect.top - containerRect.top,
          headerHeight: headerRect.height,
          subtreeBottom: subtreeRect.bottom - containerRect.top,
        };
      },
    });

    setStickyFoldersState((prev) =>
      areStickyResultsEqual(prev, nextResult) ? prev : nextResult
    );
  }, [folderTree, hasNamedWorkspaceRoot, openFolders]);

  useEffect(() => {
    if (workspaceScrollRef.current) {
      workspaceScrollRef.current.scrollTop = 0;
    }
    setStickyFoldersState({ entries: [], totalHeight: 0 });
  }, [openedFolderName]);

  useLayoutEffect(() => {
    const container = workspaceScrollRef.current;
    if (pendingCollapseScrollTopRef.current !== null && container) {
      container.scrollTop = pendingCollapseScrollTopRef.current;
      pendingCollapseScrollTopRef.current = null;
    }
    recomputeStickyFolders();
  }, [
    recomputeStickyFolders,
    workspaceScrollEl,
    settings.sidebarDensity,
    settings.appLayout,
    settings.showFileIcons,
    settings.fontFamily,
    settings.appearanceStyle,
    activeSection,
    sidebarOpen,
    hasTreeView,
    query,
  ]);

  useEffect(() => {
    if (!workspaceScrollEl || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      recomputeStickyFolders();
    });
    observer.observe(workspaceScrollEl);
    return () => {
      observer.disconnect();
    };
  }, [workspaceScrollEl, recomputeStickyFolders]);

  const handleStickyOverlayWheel = useCallback((event: React.WheelEvent<HTMLDivElement>) => {
    const container = workspaceScrollRef.current;
    if (!container) return;
    let deltaY = event.deltaY;
    if (event.deltaMode === 1) {
      deltaY *= 16;
    } else if (event.deltaMode === 2) {
      deltaY *= container.clientHeight || 300;
    }
    if (deltaY !== 0) {
      container.scrollTop += deltaY;
      recomputeStickyFolders();
    }
  }, [recomputeStickyFolders]);

  const handleStickyFolderClick = useCallback(
    (folderPath: string, stickyTop: number) => {
      const container = workspaceScrollRef.current;
      const headerEl = folderHeaderRefs.current.get(folderPath);
      if (container && headerEl) {
        const containerRect = container.getBoundingClientRect();
        const headerRect = headerEl.getBoundingClientRect();
        const headerOffsetInScroll = headerRect.top - containerRect.top + container.scrollTop;
        pendingCollapseScrollTopRef.current = Math.max(0, headerOffsetInScroll - stickyTop);
      }
      setSelectedFolderPath(folderPath);
      toggleFolder(folderPath);
    },
    [toggleFolder]
  );

  const handleCreateFromDialog = async () => {
    let base = newFileName.trim();
    let ext = newFileExt || settings.defaultExtension;
    const dotIdx = base.lastIndexOf(".");
    if (dotIdx > 0) {
      const typedExt = base.slice(dotIdx + 1).toLowerCase();
      if (["js", "mjs", "cjs", "css", "html", "htm", "md", "markdown", "txt", "canvas"].includes(typedExt)) {
        ext = (typedExt === "markdown" ? "md" : typedExt === "htm" ? "html" : typedExt) as "txt" | "md" | "html" | "css" | "js" | "canvas";
        base = base.slice(0, dotIdx);
      }
    }
    const contentFormat = ext === "md" ? "markdown" : ext === "html" ? "html" : ext === "css" ? "css" : ext === "js" ? "javascript" : ext === "canvas" ? "canvas" : "plain";

    const dateStr = formatDateForFileName(new Date(), settings.dateFormat);
    let defaultBaseName = "Untitled";
    if (settings.newFilePattern === "date") {
      defaultBaseName = `Note_${dateStr}`;
    } else if (settings.newFilePattern === "daily") {
      defaultBaseName = `Daily-${dateStr}`;
    }

    const fileName = base ? `${base}.${ext}` : `${defaultBaseName}.${ext}`;

    if (!openedFolderName && onOpenFolder) {
      setPendingCreate({ kind: "file", fileName, contentFormat });
      setCreateFileDialogOpen(false);
      setNewFileName("");
      setNewFileExt(settings.defaultExtension);
      onOpenFolder({ kind: "file", fileName, contentFormat });
      return;
    }

    const targetFolder = selectedFolderPath || currentFolderPath;
    if (targetFolder) {
      setOpenFolders((prev) => {
        const next = new Set(prev);
        next.add("__opened_root__");
        const parts = targetFolder.split("/");
        let current = "";
        for (const p of parts) {
          current = current ? `${current}/${p}` : p;
          next.add(current);
        }
        return next;
      });
    }

    const createdNote = await onCreate(targetFolder, { fileName, contentFormat });
    setCreateFileDialogOpen(false);
    setNewFileName("");
    setNewFileExt(settings.defaultExtension);
    if (createdNote?.id) {
      onSelect(createdNote.id);
    }
  };

  const handleCreateFolderFromDialog = () => {
    if (!onCreateFolder) return;
    const safeFolderName = newFolderName.trim().replace(/[\\/:*?"<>|]/g, "_");
    const folderName = safeFolderName || "Untitled";

    if (!openedFolderName && onOpenFolder) {
      setPendingCreate({ kind: "folder", folderName });
      setCreateFolderDialogOpen(false);
      setNewFolderName("");
      onOpenFolder({ kind: "folder", folderName });
      return;
    }

    const targetFolder = selectedFolderPath || currentFolderPath;
    if (targetFolder) {
      setOpenFolders((prev) => {
        const next = new Set(prev);
        next.add("__opened_root__");
        const parts = targetFolder.split("/");
        let current = "";
        for (const p of parts) {
          current = current ? `${current}/${p}` : p;
          next.add(current);
        }
        return next;
      });
    }

    const fullFolderPath = targetFolder ? `${targetFolder}/${folderName}` : folderName;
    const autoIcon = (settings.autoFolderIcons !== false)
      ? getAutoFolderIconAndColor(folderName, settings.iconPack || "lucide")
      : null;
    if (autoIcon) {
      setFolderIcon(fullFolderPath, autoIcon.icon, autoIcon.color);
    }

    onCreateFolder(targetFolder, folderName);
    setCreateFolderDialogOpen(false);
    setNewFolderName("");
  };

  const renameFileSafeCandidate = renameFileName.trim().replace(/[\\/:*?"<>|]/g, "_");
  const isRenameFileDuplicate = Boolean(
    renameTargetNote &&
      renameFileSafeCandidate &&
      hasFileNameCollision(
        renameTargetNote.folderPath || "",
        renameFileSafeCandidate,
        notes,
        renameTargetNote.id
      )
  );

  const renameFolderSafeCandidate = renameFolderName.trim().replace(/[\\/:*?"<>|]/g, "_");
  const isRenameFolderDuplicate = Boolean(
    renameTargetFolderPath &&
      renameFolderSafeCandidate &&
      hasFolderNameCollision(
        renameTargetFolderPath.split("/").filter(Boolean).slice(0, -1).join("/"),
        renameFolderSafeCandidate,
        folderPaths,
        renameTargetFolderPath
      )
  );

  const handleRenameFileFromDialog = () => {
    if (!renameTargetNote || !onRenameFile) return;
    const safeName = renameFileName.trim().replace(/[\\/:*?"<>|]/g, "_");
    if (!safeName) return;
    if (hasFileNameCollision(renameTargetNote.folderPath || "", safeName, notes, renameTargetNote.id)) {
      return;
    }
    onRenameFile(renameTargetNote, safeName);
    setRenameFileDialogOpen(false);
    setRenameTargetNote(null);
    setRenameFileName("");
  };

  const handleRenameFolderFromDialog = () => {
    if (!renameTargetFolderPath || !onRenameFolder) return;
    const safeName = renameFolderName.trim().replace(/[\\/:*?"<>|]/g, "_");
    if (!safeName) return;

    const segments = renameTargetFolderPath.split("/").filter(Boolean);
    const parentPath = segments.slice(0, -1).join("/");
    if (hasFolderNameCollision(parentPath, safeName, folderPaths, renameTargetFolderPath)) {
      return;
    }
    const newFolderPath = parentPath ? `${parentPath}/${safeName}` : safeName;

    if (settings.folderIcons?.[renameTargetFolderPath]) {
      moveFolderIcons(renameTargetFolderPath, newFolderPath);
    } else {
      const autoIcon = (settings.autoFolderIcons !== false)
        ? getAutoFolderIconAndColor(safeName, settings.iconPack || "lucide")
        : null;
      if (autoIcon) {
        setFolderIcon(newFolderPath, autoIcon.icon, autoIcon.color);
      }
    }

    onRenameFolder(renameTargetFolderPath, safeName);
    setRenameFolderDialogOpen(false);
    setRenameTargetFolderPath("");
    setRenameFolderName("");
  };

  const ShareToolbarIcon = getToolbarIcon("share", settings.iconPack);

  const renderSharedIndicator = (shareStatus: EffectiveShareStatus, isLoading = false) => (
    <NoteSharedIndicator
      status={shareStatus}
      rootFolderName={openedFolderName}
      isLoading={isLoading}
      tooltipSide="left"
      className="h-3 w-3"
    />
  );

  const renderNote = (note: Note, depth = 0, hasSpacer = true) => {
    const showFileExtensions = settings?.showFileExtensions === true;
    // In directory mode, show file name (respecting showFileExtensions) to match folder structure.
    const noteLabel = hasTreeView
      ? getNoteDisplayName(note, showFileExtensions, t("editor.untitled"))
      : getTitleOrFileDisplayName(note, showFileExtensions, t("editor.untitled"));

    const isMultiSelected = selectedNoteIds.has(note.id) && selectedNoteIds.size > 1;
    const targetNotes = isMultiSelected ? notes.filter((n) => selectedNoteIds.has(n.id)) : [note];
    const targetCount = targetNotes.length;
    const allFavorited = targetNotes.every((n) => n.isFavorite);
    const noteShareStatus = getNoteShareStatus(note, sharedState);
    const isNoteLockedForShare = Boolean((note.isLocked && !note.isDecrypted) || isEncryptedNote(note.content));

    if (hasTreeView && !query) {
      return (
        <ContextMenu key={note.id}>
          <ContextMenuTrigger asChild>
            <button
              onClick={(event) => {
                if (event.shiftKey || event.ctrlKey || event.metaKey) {
                  return;
                }
                if (potentialDragNoteIdRef.current === note.id) {
                  setSingleSelectedNote(note.id);
                  potentialDragNoteIdRef.current = null;
                }
                onSelect(note.id);
                if (isMobile) onClose?.();
              }}
              draggable
              onDragStart={(event) => {
                potentialDragNoteIdRef.current = null;
                const isMulti = selectedNoteIds.has(note.id) && selectedNoteIds.size > 1;
                const dragNotes = isMulti ? notes.filter((n) => selectedNoteIds.has(n.id)) : [note];
                setDraggedItem({ kind: "file", note, notes: dragNotes });
                if (event.dataTransfer) {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("application/x-luno-note-ids", JSON.stringify(dragNotes.map((n) => n.id)));
                  event.dataTransfer.setData("text/plain", dragNotes.map((n) => n.fileName || n.title).join("\n"));
                  if (dragNotes.length > 1) {
                    const badge = document.createElement("div");
                    badge.id = "luno-drag-ghost";
                    badge.style.position = "absolute";
                    badge.style.top = "-9999px";
                    badge.style.left = "-9999px";
                    badge.style.padding = "4px 10px";
                    badge.style.borderRadius = "9999px";
                    badge.style.background = "hsl(var(--primary))";
                    badge.style.color = "hsl(var(--primary-foreground))";
                    badge.style.fontSize = "12px";
                    badge.style.fontWeight = "600";
                    badge.style.boxShadow = "0 4px 12px rgba(0,0,0,0.25)";
                    badge.style.pointerEvents = "none";
                    badge.style.zIndex = "30";
                    badge.innerText = `📄 ${dragNotes.length} ${t("sidebar.files")}`;
                    document.body.appendChild(badge);
                    event.dataTransfer.setDragImage(badge, 20, 15);
                    requestAnimationFrame(() => {
                      badge.remove();
                    });
                  }
                }
              }}
              onDragEnd={() => {
                potentialDragNoteIdRef.current = null;
                setDraggedItem(null);
                setDropTargetFolderPath(null);
                const ghost = document.getElementById("luno-drag-ghost");
                if (ghost) ghost.remove();
              }}
              onMouseDown={(event) => handleNoteSelection(note.id, event)}
              onContextMenu={() => {
                if (!selectedNoteIds.has(note.id)) setSingleSelectedNote(note.id);
              }}
              className={`relative flex w-full items-center gap-1.5 px-3 ${settings.sidebarDensity === "compact" ? "py-1 text-xs" : "py-1.5 text-[13px]"} text-left transition-colors rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none ${
                activeNoteId === note.id || selectedNoteIds.has(note.id)
                  ? "bg-sidebar-accent text-foreground font-semibold"
                  : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
              }`}
              style={{ paddingLeft: `${12 + depth * 14}px` }}
            >
              {settings.showGuideLines && Array.from({ length: depth }).map((_, i) => (
                <span
                  key={i}
                  className="absolute top-0 bottom-0 w-[1px] bg-sidebar-border/40 group-hover/tree-item:bg-sidebar-border/80 transition-colors pointer-events-none z-10"
                  style={{ left: `${18 + i * 14}px` }}
                />
              ))}
              {hasSpacer && <span className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <NoteIcon note={note} active={activeNoteId === note.id} />
              <span className={`truncate ${activeNoteId === note.id ? "font-semibold text-primary" : "font-normal"}`}>{noteLabel}</span>
              <div className="ml-auto flex items-center gap-1.5 shrink-0">
                {renderSharedIndicator(noteShareStatus, sharingNoteId === note.id)}
                <NoteFormatIndicator note={note} active={activeNoteId === note.id} tooltipSide="left" />
                {note.isFavorite && <Star className="h-3 w-3 text-amber-500 fill-amber-500 shrink-0" />}
              </div>
            </button>
          </ContextMenuTrigger>
          <ContextMenuContent className="w-52 rounded-xl">
            {!isMultiSelected && settings?.showFileIcons !== false && (() => {
              const noteRelPath = note.fileName ? (note.folderPath ? `${note.folderPath}/${note.fileName}` : note.fileName) : "";
              const noteCustomIcon = note.icon || (noteRelPath && settings?.fileIcons?.[noteRelPath]?.icon);
              const noteCustomColor = note.iconColor || (noteRelPath && settings?.fileIcons?.[noteRelPath]?.color);
              return (
                <>
                  <ContextMenuItem onClick={() => setIconPickerTarget({ type: "note", note })} className="gap-2">
                    {noteCustomIcon ? (
                      renderCustomIcon(noteCustomIcon, "h-4 w-4 shrink-0", { color: noteCustomColor })
                    ) : (
                      <NoteIcon note={note} active={false} />
                    )}
                    <span>{t("sidebar.changeIcon")}</span>
                  </ContextMenuItem>
                  {Boolean(noteCustomIcon) && (
                    <ContextMenuItem onClick={() => handleRemoveNoteIcon(note)} className="gap-2 text-muted-foreground hover:text-foreground cursor-pointer">
                      <Trash2 className="h-4 w-4" />
                      <span>{t("sidebar.removeIcon")}</span>
                    </ContextMenuItem>
                  )}
                  <ContextMenuSeparator />
                </>
              );
            })()}
            <ContextMenuItem
              onClick={() => {
                if (isMultiSelected) {
                  targetNotes.forEach((n) => {
                    if (allFavorited ? n.isFavorite : !n.isFavorite) {
                      onToggleFavorite?.(n.id);
                    }
                  });
                } else {
                  onToggleFavorite?.(note.id);
                }
              }}
              className="gap-2"
            >
              <Star className={`h-4 w-4 ${allFavorited ? "!text-amber-500 fill-amber-500 stroke-amber-500" : ""}`} />
              <span>
                {isMultiSelected
                  ? allFavorited
                    ? `${t("sidebar.unfavorite")} (${targetCount})`
                    : `${t("sidebar.favorite")} (${targetCount})`
                  : note.isFavorite
                    ? (t("sidebar.unfavorite"))
                    : (t("sidebar.favorite"))}
              </span>
            </ContextMenuItem>
            {!isMultiSelected && onShareFile && (
              <ContextMenuItem
                disabled={isNoteLockedForShare}
                onClick={() => onShareFile(note)}
                className="gap-2"
              >
                <ShareToolbarIcon className="h-4 w-4" />
                <span>
                  {noteShareStatus.isDirect ? t("sidebar.manageShareAction") : t("sidebar.shareFileAction")}
                </span>
              </ContextMenuItem>
            )}
            <ContextMenuItem onClick={() => handleCopyFromContext(note)} className="gap-2">
              <Copy className="h-4 w-4" />
              <span>{isMultiSelected ? `${t("sidebar.copyAction")} (${targetCount})` : t("sidebar.copyAction")}</span>
            </ContextMenuItem>
            <ContextMenuSub>
              <ContextMenuSubTrigger className="gap-2">
                <LinkIcon className="h-4 w-4" />
                <span>{isMultiSelected ? `${t("sidebar.copyPath")} (${targetCount})` : t("sidebar.copyPath")}</span>
              </ContextMenuSubTrigger>
              <ContextMenuSubContent className="w-52 rounded-xl">
                <ContextMenuItem onClick={() => handleCopyNoteRelativePath(note)} className="gap-2.5 cursor-pointer">
                  <FileText className="h-4 w-4" />
                  <span>{t("sidebar.copyRelativePath")}</span>
                </ContextMenuItem>
                <ContextMenuItem onClick={() => void handleCopyNoteAbsolutePath(note)} className="gap-2.5 cursor-pointer">
                  <Folder className="h-4 w-4" />
                  <span>{t("sidebar.copyAbsolutePath")}</span>
                </ContextMenuItem>
              </ContextMenuSubContent>
            </ContextMenuSub>
            <ContextMenuItem onClick={() => onPasteToFolder?.(note.folderPath || "")} className="gap-2" disabled={!canPaste}>
              <ClipboardList className="h-4 w-4" />
              <span>{t("sidebar.pasteAction")}</span>
            </ContextMenuItem>
            <ContextMenuItem onClick={() => handleDuplicateFromContext(note)} className="gap-2">
              <Files className="h-4 w-4" />
              <span>{isMultiSelected ? `${t("sidebar.duplicateAction")} (${targetCount})` : t("sidebar.duplicateAction")}</span>
            </ContextMenuItem>
            {!isMultiSelected && (
              <ContextMenuItem
                onClick={() => {
                  const currentName = note.fileName || "untitled.txt";
                  setRenameTargetNote(note);
                  setRenameFileName(currentName);
                  setRenameFileDialogOpen(true);
                }}
                className="gap-2"
              >
                <Pencil className="h-4 w-4" />
                <span>{t("sidebar.renameAction")}</span>
              </ContextMenuItem>
            )}
            <ContextMenuItem variant="destructive" onClick={() => handleDeleteFromContext(note)} className="gap-2 text-destructive focus:text-destructive">
              <Trash2 className="h-4 w-4 text-destructive" />
              <span>{isMultiSelected ? `${t("sidebar.deleteFileAction")} (${targetCount})` : t("sidebar.deleteFileAction")}</span>
            </ContextMenuItem>
            {!isMultiSelected && (note.isLocked || isLockableTextFile(note.fileName, note.fileType, note.contentFormat)) && (
              <>
                <ContextMenuSeparator />
                {!note.isLocked ? (
                  <ContextMenuItem onClick={() => onOpenPinModal?.(note, "set")} className="gap-2">
                    <Lock className="h-4 w-4" />
                    <span>{t("sidebar.lockNote")}</span>
                  </ContextMenuItem>
                ) : (
                  <>
                    <ContextMenuItem onClick={() => onOpenPinModal?.(note, "remove")} className="gap-2">
                      <Unlock className="h-4 w-4" />
                      <span>{t("sidebar.unlockNote")}</span>
                    </ContextMenuItem>
                    <ContextMenuItem onClick={() => onOpenPinModal?.(note, "change")} className="gap-2">
                      <Key className="h-4 w-4" />
                      <span>{t("sidebar.changePin")}</span>
                    </ContextMenuItem>
                  </>
                )}
              </>
            )}
          </ContextMenuContent>
        </ContextMenu>
      );
    }

    return (
      <ContextMenu key={note.id}>
        <ContextMenuTrigger asChild>
          <button
            onClick={(event) => {
              if (event.shiftKey || event.ctrlKey || event.metaKey) {
                return;
              }
              if (potentialDragNoteIdRef.current === note.id) {
                setSingleSelectedNote(note.id);
                potentialDragNoteIdRef.current = null;
              }
              onSelect(note.id);
              if (isMobile) onClose?.();
            }}
            draggable
            onDragStart={(event) => {
              potentialDragNoteIdRef.current = null;
              const isMulti = selectedNoteIds.has(note.id) && selectedNoteIds.size > 1;
              const dragNotes = isMulti ? notes.filter((n) => selectedNoteIds.has(n.id)) : [note];
              setDraggedItem({ kind: "file", note, notes: dragNotes });
              if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("application/x-luno-note-ids", JSON.stringify(dragNotes.map((n) => n.id)));
                event.dataTransfer.setData("text/plain", dragNotes.map((n) => n.fileName || n.title).join("\n"));
                if (dragNotes.length > 1) {
                  const badge = document.createElement("div");
                  badge.id = "luno-drag-ghost";
                  badge.style.position = "absolute";
                  badge.style.top = "-9999px";
                  badge.style.left = "-9999px";
                  badge.style.padding = "4px 10px";
                  badge.style.borderRadius = "9999px";
                  badge.style.background = "hsl(var(--primary))";
                  badge.style.color = "hsl(var(--primary-foreground))";
                  badge.style.fontSize = "12px";
                  badge.style.fontWeight = "600";
                  badge.style.boxShadow = "0 4px 12px rgba(0,0,0,0.25)";
                  badge.style.pointerEvents = "none";
                  badge.style.zIndex = "30";
                  badge.innerText = `📄 ${dragNotes.length} ${t("sidebar.files")}`;
                  document.body.appendChild(badge);
                  event.dataTransfer.setDragImage(badge, 20, 15);
                  requestAnimationFrame(() => {
                    badge.remove();
                  });
                }
              }
            }}
            onDragEnd={() => {
              potentialDragNoteIdRef.current = null;
              setDraggedItem(null);
              setDropTargetFolderPath(null);
              const ghost = document.getElementById("luno-drag-ghost");
              if (ghost) ghost.remove();
            }}
            onMouseDown={(event) => handleNoteSelection(note.id, event)}
            onContextMenu={() => {
              if (!selectedNoteIds.has(note.id)) setSingleSelectedNote(note.id);
            }}
            className={`w-full flex flex-col gap-1 px-3 ${
              settings.sidebarDensity === "compact" ? "py-1.5 text-xs" : "py-2 text-[13px]"
            } text-left transition-colors rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none ${
              activeNoteId === note.id || selectedNoteIds.has(note.id)
                ? "bg-sidebar-accent font-semibold text-foreground"
                : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
            }`}
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <NoteIcon note={note} active={activeNoteId === note.id} />
                <span
                  className={`truncate text-xs ${
                    activeNoteId === note.id ? "font-semibold text-primary" : "font-medium text-foreground"
                  }`}
                >
                  {query ? highlightMatchText(noteLabel, query, settings.theme) : noteLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {renderSharedIndicator(noteShareStatus, sharingNoteId === note.id)}
                <NoteFormatIndicator note={note} active={activeNoteId === note.id} tooltipSide="left" />
                {note.isFavorite && <Star className="h-3 w-3 text-amber-500 fill-amber-500 shrink-0" />}
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {formatSidebarDate(note.updatedAt, settings.dateFormat, settings.timeFormat, settings.language)}
                </span>
              </div>
            </div>
            <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90 pl-5">
              {query
                ? highlightMatchText(getSearchPreviewSnippet(note.content, note.title, query, t("sidebar.noContent"), note.isLocked), query, settings.theme)
                : getPreview(note.content, note.title, t("sidebar.noContent"), note.isLocked)}
            </p>
          </button>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52 rounded-xl">
          {!isMultiSelected && settings?.showFileIcons !== false && (() => {
            const noteRelPath = note.fileName ? (note.folderPath ? `${note.folderPath}/${note.fileName}` : note.fileName) : "";
            const noteCustomIcon = note.icon || (noteRelPath && settings?.fileIcons?.[noteRelPath]?.icon);
            const noteCustomColor = note.iconColor || (noteRelPath && settings?.fileIcons?.[noteRelPath]?.color);
            return (
              <>
                <ContextMenuItem onClick={() => setIconPickerTarget({ type: "note", note })} className="gap-2">
                  {noteCustomIcon ? (
                    renderCustomIcon(noteCustomIcon, "h-4 w-4 shrink-0", { color: noteCustomColor })
                  ) : (
                    <NoteIcon note={note} active={false} />
                  )}
                  <span>{t("sidebar.changeIcon")}</span>
                </ContextMenuItem>
                {Boolean(noteCustomIcon) && (
                  <ContextMenuItem onClick={() => handleRemoveNoteIcon(note)} className="gap-2 text-muted-foreground hover:text-foreground cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                    <span>{t("sidebar.removeIcon")}</span>
                  </ContextMenuItem>
                )}
                <ContextMenuSeparator />
              </>
            );
          })()}
          <ContextMenuItem
            onClick={() => {
              if (isMultiSelected) {
                targetNotes.forEach((n) => {
                  if (allFavorited ? n.isFavorite : !n.isFavorite) {
                    onToggleFavorite?.(n.id);
                  }
                });
              } else {
                onToggleFavorite?.(note.id);
              }
            }}
            className="gap-2"
          >
            <Star className={`h-4 w-4 ${allFavorited ? "!text-amber-500 fill-amber-500 stroke-amber-500" : ""}`} />
            <span>
              {isMultiSelected
                ? allFavorited
                  ? `${t("sidebar.unfavorite")} (${targetCount})`
                  : `${t("sidebar.favorite")} (${targetCount})`
                : note.isFavorite
                  ? (t("sidebar.unfavorite"))
                  : (t("sidebar.favorite"))}
            </span>
          </ContextMenuItem>
          {!isMultiSelected && onShareFile && (
            <ContextMenuItem
              disabled={isNoteLockedForShare}
              onClick={() => onShareFile(note)}
              className="gap-2"
            >
              <ShareToolbarIcon className="h-4 w-4" />
              <span>
                {noteShareStatus.isDirect ? t("sidebar.manageShareAction") : t("sidebar.shareFileAction")}
              </span>
            </ContextMenuItem>
          )}
          <ContextMenuItem onClick={() => handleCopyFromContext(note)} className="gap-2">
            <Copy className="h-4 w-4" />
            <span>{isMultiSelected ? `${t("sidebar.copyAction")} (${targetCount})` : t("sidebar.copyAction")}</span>
          </ContextMenuItem>
          <ContextMenuSub>
            <ContextMenuSubTrigger className="gap-2">
              <LinkIcon className="h-4 w-4" />
              <span>{isMultiSelected ? `${t("sidebar.copyPath")} (${targetCount})` : t("sidebar.copyPath")}</span>
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-52 rounded-xl">
              <ContextMenuItem onClick={() => handleCopyNoteRelativePath(note)} className="gap-2.5 cursor-pointer">
                <FileText className="h-4 w-4" />
                <span>{t("sidebar.copyRelativePath")}</span>
              </ContextMenuItem>
              <ContextMenuItem onClick={() => void handleCopyNoteAbsolutePath(note)} className="gap-2.5 cursor-pointer">
                <Folder className="h-4 w-4" />
                <span>{t("sidebar.copyAbsolutePath")}</span>
              </ContextMenuItem>
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuItem onClick={() => onPasteToFolder?.(note.folderPath || "")} className="gap-2" disabled={!canPaste}>
            <ClipboardList className="h-4 w-4" />
            <span>{t("sidebar.pasteAction")}</span>
          </ContextMenuItem>
          <ContextMenuItem onClick={() => handleDuplicateFromContext(note)} className="gap-2">
            <Files className="h-4 w-4" />
            <span>{isMultiSelected ? `${t("sidebar.duplicateAction")} (${targetCount})` : t("sidebar.duplicateAction")}</span>
          </ContextMenuItem>
          {!isMultiSelected && (
            <ContextMenuItem
              onClick={() => {
                const currentName = note.fileName || "untitled.txt";
                setRenameTargetNote(note);
                setRenameFileName(currentName);
                setRenameFileDialogOpen(true);
              }}
              className="gap-2"
            >
              <Pencil className="h-4 w-4" />
              <span>{t("sidebar.renameAction")}</span>
            </ContextMenuItem>
          )}
          <ContextMenuItem variant="destructive" onClick={() => handleDeleteFromContext(note)} className="gap-2 text-destructive focus:text-destructive">
            <Trash2 className="h-4 w-4 text-destructive" />
            <span>{isMultiSelected ? `${t("sidebar.deleteFileAction")} (${targetCount})` : t("sidebar.deleteFileAction")}</span>
          </ContextMenuItem>
          {!isMultiSelected && (note.isLocked || isLockableTextFile(note.fileName, note.fileType, note.contentFormat)) && (
            <>
              <ContextMenuSeparator />
              {!note.isLocked ? (
                <ContextMenuItem onClick={() => onOpenPinModal?.(note, "set")} className="gap-2">
                  <Lock className="h-4 w-4" />
                  <span>{t("sidebar.lockNote")}</span>
                </ContextMenuItem>
              ) : (
                <>
                  <ContextMenuItem onClick={() => onOpenPinModal?.(note, "remove")} className="gap-2">
                    <Unlock className="h-4 w-4" />
                    <span>{t("sidebar.unlockNote")}</span>
                  </ContextMenuItem>
                  <ContextMenuItem onClick={() => onOpenPinModal?.(note, "change")} className="gap-2">
                    <Key className="h-4 w-4" />
                    <span>{t("sidebar.changePin")}</span>
                  </ContextMenuItem>
                </>
              )}
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>
    );
  };

  const renderFolderContextMenuContent = (node: FolderNode): React.ReactNode => {
    const folderShareStatus = getFolderShareStatus(node.path, sharedState);
    return (
      <ContextMenuContent className="w-52 rounded-xl">
        {settings?.showFileIcons !== false && (
          <>
            <ContextMenuItem onClick={() => setIconPickerTarget({ type: "folder", path: node.path })} className="gap-2">
              {settings.folderIcons?.[node.path] ? (
                renderCustomIcon(settings.folderIcons[node.path].icon, "h-4 w-4 shrink-0 text-primary", { color: settings.folderIcons[node.path].color })
              ) : (
                (() => {
                  const FolderIconComp = getToolbarIcon("folder", pack);
                  return <FolderIconComp className="h-4 w-4 shrink-0 text-primary" />;
                })()
              )}
              <span>{t("sidebar.changeIcon")}</span>
            </ContextMenuItem>
            {settings.folderIcons?.[node.path] && (
              <ContextMenuItem onClick={() => removeFolderIcon(node.path)} className="gap-2 text-muted-foreground hover:text-foreground">
                <Trash2 className="h-4 w-4" />
                <span>{t("sidebar.removeIcon")}</span>
              </ContextMenuItem>
            )}
            <ContextMenuSeparator />
          </>
        )}
        {onShareFolder && (
          <ContextMenuItem onClick={() => onShareFolder(node.path)} className="gap-2">
            <ShareToolbarIcon className="h-4 w-4" />
            <span>
              {folderShareStatus.isDirect ? t("sidebar.manageShareAction") : t("sidebar.shareFolderAction")}
            </span>
          </ContextMenuItem>
        )}
        {node.path !== "__opened_root__" && (
          <ContextMenuItem onClick={() => onCopyFolder?.(node.path)} className="gap-2">
            <Copy className="h-4 w-4" />
            <span>{t("sidebar.copyAction")}</span>
          </ContextMenuItem>
        )}
        {node.path !== "__opened_root__" && (
          <ContextMenuSub>
            <ContextMenuSubTrigger className="gap-2">
              <LinkIcon className="h-4 w-4" />
              <span>{t("sidebar.copyPath")}</span>
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-52 rounded-xl">
              <ContextMenuItem onClick={() => handleCopyFolderRelativePath(node.path)} className="gap-2.5 cursor-pointer">
                <FileText className="h-4 w-4" />
                <span>{t("sidebar.copyRelativePath")}</span>
              </ContextMenuItem>
              <ContextMenuItem onClick={() => void handleCopyFolderAbsolutePath(node.path)} className="gap-2.5 cursor-pointer">
                <Folder className="h-4 w-4" />
                <span>{t("sidebar.copyAbsolutePath")}</span>
              </ContextMenuItem>
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}
        {node.path === "__opened_root__" && (
          <ContextMenuItem onClick={() => void handleCopyFolderAbsolutePath(node.path)} className="gap-2 cursor-pointer">
            <Folder className="h-4 w-4" />
            <span>{t("sidebar.copyAbsolutePath")}</span>
          </ContextMenuItem>
        )}
        <ContextMenuItem onClick={() => onPasteToFolder?.(node.path)} className="gap-2" disabled={!canPaste}>
          <ClipboardList className="h-4 w-4" />
          <span>{t("sidebar.pasteAction")}</span>
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            setSelectedFolderPath(node.path);
            setCreateFileDialogOpen(true);
          }}
          className="gap-2"
        >
          <FileText className="h-4 w-4" />
          <span>{t("sidebar.createFileAction")}</span>
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            setSelectedFolderPath(node.path);
            setCreateFolderDialogOpen(true);
          }}
          className="gap-2"
        >
          <FolderPlus className="h-4 w-4" />
          <span>{t("sidebar.createFolderAction")}</span>
        </ContextMenuItem>
        {node.path !== "__opened_root__" && (
          <ContextMenuItem onClick={() => onDuplicateFolder?.(node.path)} className="gap-2">
            <Files className="h-4 w-4" />
            <span>{t("sidebar.duplicateAction")}</span>
          </ContextMenuItem>
        )}
        {node.path !== "__opened_root__" && (
          <ContextMenuItem
            onClick={() => {
              const segments = node.path.split("/").filter(Boolean);
              const currentName = segments[segments.length - 1] || "folder";
              setRenameTargetFolderPath(node.path);
              setRenameFolderName(currentName);
              setRenameFolderDialogOpen(true);
            }}
            className="gap-2"
          >
            <Pencil className="h-4 w-4" />
            <span>{t("sidebar.renameAction")}</span>
          </ContextMenuItem>
        )}
        {node.path !== "__opened_root__" && (
          <ContextMenuItem variant="destructive" onClick={() => handleDeleteFolderFromContext(node.path)} className="gap-2 text-destructive focus:text-destructive">
            <Trash2 className="h-4 w-4 text-destructive" />
            <span>{t("sidebar.deleteFolderAction")}</span>
          </ContextMenuItem>
        )}
        {node.path === "__opened_root__" && onCloseWorkspace && (
          <>
            <div className="h-[1px] bg-sidebar-border/60 my-1 -mx-1" />
            <ContextMenuItem onClick={onCloseWorkspace} className="gap-2">
              <LogOut className="h-4 w-4" />
              <span>{t("sidebar.closeWorkspace")}</span>
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    );
  };

  const renderFolderButton = (
    node: FolderNode,
    depth: number,
    options?: {
      isSticky?: boolean;
      stickyTop?: number;
      headerRef?: (el: HTMLButtonElement | null) => void;
    }
  ): React.ReactNode => {
    const isOpen = openFolders.has(node.path);
    const hasContent = node.notes.length > 0 || node.children.length > 0;
    const folderShareStatus = getFolderShareStatus(node.path, sharedState);
    const isFolderSharing = sharingFolderPath === node.path;
    const isSticky = options?.isSticky === true;

    return (
      <button
        ref={options?.headerRef}
        data-folder-header={isSticky ? undefined : node.path}
        data-sticky-folder-item={isSticky ? node.path : undefined}
        onClick={() => {
          if (isSticky) {
            handleStickyFolderClick(node.path, options?.stickyTop ?? 0);
          } else {
            setSelectedFolderPath(node.path);
            toggleFolder(node.path);
          }
        }}
        draggable
        onDragStart={() => setDraggedItem({ kind: "folder", folderPath: node.path })}
        onDragEnd={() => {
          setDraggedItem(null);
          setDropTargetFolderPath(null);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDropTargetFolderPath(node.path);
          scheduleFolderExpandOnDrag(node.path, isOpen);
        }}
        onDragLeave={() => {
          if (dropTargetFolderPath === node.path) {
            setDropTargetFolderPath(null);
          }
          if (dragExpandTimeoutRef.current) {
            window.clearTimeout(dragExpandTimeoutRef.current);
            dragExpandTimeoutRef.current = null;
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          handleDropToFolder(node.path);
        }}
        onContextMenu={() => setSelectedFolderPath(node.path)}
        className={`relative flex w-full items-center gap-1.5 px-3 ${settings.sidebarDensity === "compact" ? "py-1 text-xs" : "py-1.5 text-[13px]"} font-medium transition-colors rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none ${
          dropTargetFolderPath === node.path
            ? "bg-sidebar-accent/50 text-foreground"
            : "text-foreground font-semibold hover:text-foreground hover:bg-sidebar-accent/50"
        }`}
        style={{
          paddingLeft: `${12 + depth * 14}px`,
        }}
      >
        {settings.showGuideLines && Array.from({ length: depth }).map((_, i) => (
          <span
            key={i}
            className="absolute top-0 bottom-0 w-[1px] bg-sidebar-border/40 group-hover/tree-item:bg-sidebar-border/80 transition-colors pointer-events-none z-10"
            style={{ left: `${18 + i * 14}px` }}
          />
        ))}
        <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`} />
        {settings?.showFileIcons !== false && (
          node.path === "__opened_root__" && isCloudWorkspace ? (
            <GoogleDriveIcon className="h-3.5 w-3.5 shrink-0" />
          ) : settings.folderIcons?.[node.path] ? (
            renderCustomIcon(settings.folderIcons[node.path].icon, "h-3.5 w-3.5 shrink-0", { color: settings.folderIcons[node.path].color })
          ) : isOpen ? (
            React.createElement(getToolbarIcon("folderOpen", settings.iconPack), { className: "h-3.5 w-3.5 shrink-0 text-primary" })
          ) : (
            React.createElement(getToolbarIcon("folder", settings.iconPack), { className: "h-3.5 w-3.5 shrink-0 text-primary" })
          )
        )}
        <span className="truncate">{node.name}</span>
        {(folderShareStatus.isShared || isFolderSharing || (node.path === "__opened_root__" && isLoadingWorkspace) || hasContent) && (
          <div className="ml-auto flex items-center gap-1.5 shrink-0">
            {renderSharedIndicator(folderShareStatus, isFolderSharing)}
            {node.path === "__opened_root__" && isLoadingWorkspace ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground shrink-0" />
            ) : hasContent ? (
              <span className="shrink-0 text-[10px] font-medium text-muted-foreground">{node.notes.length + node.children.length}</span>
            ) : null}
          </div>
        )}
      </button>
    );
  };

  const renderFolderHeaderWithContextMenu = (
    node: FolderNode,
    depth: number,
    options?: {
      isSticky?: boolean;
      stickyTop?: number;
    }
  ): React.ReactNode => (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="group/tree-item relative w-full">
          {renderFolderButton(node, depth, options)}
        </div>
      </ContextMenuTrigger>
      {renderFolderContextMenuContent(node)}
    </ContextMenu>
  );

  const renderFolderNode = (node: FolderNode, depth = 0): React.ReactNode => {
    if (node.path === "" && !node.name) {
      return (
        <>
          {node.notes.map((note) => renderNote(note, depth))}
          {node.children.map((child) => renderFolderNode(child, depth))}
        </>
      );
    }

    const isOpen = openFolders.has(node.path);

    return (
      <ContextMenu key={node.path}>
        <ContextMenuTrigger asChild>
          <div
            data-folder-subtree={node.path}
            ref={getFolderSubtreeRef(node.path)}
            className="group/tree-item relative w-full"
          >
            {renderFolderButton(node, depth, {
              headerRef: getFolderHeaderRef(node.path),
            })}
            {isOpen && (
              <div className="relative w-full luno-tree-reveal">
                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDropTargetFolderPath(node.path);
                  }}
                  onDragLeave={() => {
                    if (dropTargetFolderPath === node.path) {
                      setDropTargetFolderPath(null);
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    handleDropToFolder(node.path);
                  }}
                  className={`w-full ${dropTargetFolderPath === node.path ? "rounded-md bg-sidebar-accent/30" : ""}`}
                >
                  {node.notes.map((note) => renderNote(note, depth + 1))}
                  {node.children.map((child) => renderFolderNode(child, depth + 1))}
                </div>
              </div>
            )}
          </div>
        </ContextMenuTrigger>
        {renderFolderContextMenuContent(node)}
      </ContextMenu>
    );
  };

  const stickyFolders = stickyFoldersState.entries;
  const stickyOverlayHeight = stickyFoldersState.totalHeight;

  const renderWorkspaceTree = (): React.ReactNode => (
    <div
      data-workspace-tree="true"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Fixed Workspace Root Folder */}
      {hasNamedWorkspaceRoot && (
        <div
          data-workspace-root-fixed="true"
          onWheel={handleStickyOverlayWheel}
          className="shrink-0 px-1.5"
        >
          {renderFolderHeaderWithContextMenu(folderTree, 0)}
        </div>
      )}

      {/* Scrollable Workspace Contents + Sticky Open Ancestor Folders */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {stickyFolders.length > 0 && (
          <div
            data-sticky-folders-overlay="true"
            onWheel={handleStickyOverlayWheel}
            className="absolute inset-x-0 top-0 z-20 overflow-hidden px-1.5"
            style={{ height: `${stickyOverlayHeight}px` }}
          >
            {stickyFolders.map((item) => {
              const slotHeight = Math.max(0, item.height + item.pushOffset);
              return (
                <div
                  key={item.node.path}
                  data-sticky-folder-slot={item.node.path}
                  className="overflow-hidden"
                  style={{ height: `${slotHeight}px` }}
                >
                  <div
                    style={
                      item.pushOffset !== 0
                        ? { transform: `translateY(${item.pushOffset}px)` }
                        : undefined
                    }
                  >
                    {renderFolderHeaderWithContextMenu(item.node, item.depth, {
                      isSticky: true,
                      stickyTop: item.stickyTop,
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div
          ref={setWorkspaceScrollContainerRef}
          data-workspace-scroll-container="true"
          onScroll={recomputeStickyFolders}
          onAnimationEnd={recomputeStickyFolders}
          className="no-scrollbar h-full overflow-y-auto px-1.5 pb-4"
          style={
            stickyOverlayHeight > 0
              ? {
                  clipPath: `inset(${stickyOverlayHeight}px 0 0 0)`,
                  scrollPaddingTop: `${stickyOverlayHeight}px`,
                }
              : undefined
          }
        >
          {hasNamedWorkspaceRoot ? (
            openFolders.has(folderTree.path) ? (
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <div
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDropTargetFolderPath(folderTree.path);
                    }}
                    onDragLeave={() => {
                      if (dropTargetFolderPath === folderTree.path) {
                        setDropTargetFolderPath(null);
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      handleDropToFolder(folderTree.path);
                    }}
                    className={`min-h-full w-full luno-tree-reveal ${
                      dropTargetFolderPath === folderTree.path ? "rounded-md bg-sidebar-accent/30" : ""
                    }`}
                  >
                    {folderTree.notes.map((note) => renderNote(note, 1))}
                    {folderTree.children.map((child) => renderFolderNode(child, 1))}
                  </div>
                </ContextMenuTrigger>
                {renderFolderContextMenuContent(folderTree)}
              </ContextMenu>
            ) : null
          ) : (
            renderFolderNode(folderTree, 0)
          )}
        </div>
      </div>
    </div>
  );

  const isCompactLayout = settings?.appLayout === "compact";
  const isCollapsed = !isCompactLayout && sidebarOpen === false && !isMobile;
  const getMaxSidebarWidth = useCallback(() => {
    if (typeof window === "undefined" || window.innerWidth <= 0) {
      return MAX_SIDEBAR_WIDTH;
    }
    const railOffset = isCompactLayout ? 48 : 0;
    const viewportCap = window.innerWidth - 320 - railOffset;
    return Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, viewportCap));
  }, [isCompactLayout]);
  const baseExplorerWidth = clampSidebarWidth(
    sidebarWidth ?? settings?.sidebarWidth ?? DEFAULT_SIDEBAR_WIDTH,
    getMaxSidebarWidth()
  );
  const explorerWidth = resizingWidth ?? baseExplorerWidth;
  const currentWidth = isMobile ? undefined : (isCompactLayout ? (sidebarOpen ? 48 + explorerWidth : 48) : (isCollapsed ? 48 : explorerWidth));
  const pack = settings?.iconPack || "lucide";
  const renderIcon = (toolId: string, className = "h-4 w-4") => {
    const IconComp = getToolbarIcon(toolId, pack);
    return <IconComp className={className} />;
  };

  const renderSortMenuContent = (
    activeSort: WorkspaceSortBy,
    onSortChange: (newSort: WorkspaceSortBy) => void,
    hideTimeSort = false
  ) => (
    <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5 shadow-md">
      <DropdownMenuItem
        onClick={() => onSortChange("name-asc")}
        className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
          activeSort === "name-asc" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : ""
        }`}
      >
        <div className="flex items-center gap-2.5">
          <ArrowDownAZ className="h-4 w-4" />
          <span>{t("sidebar.sortNameAsc")}</span>
        </div>
        {activeSort === "name-asc" && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
      </DropdownMenuItem>

      <DropdownMenuItem
        onClick={() => onSortChange("name-desc")}
        className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
          activeSort === "name-desc" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : ""
        }`}
      >
        <div className="flex items-center gap-2.5">
          <ArrowUpAZ className="h-4 w-4" />
          <span>{t("sidebar.sortNameDesc")}</span>
        </div>
        {activeSort === "name-desc" && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
      </DropdownMenuItem>

      {!hideTimeSort && (
        <>
          <DropdownMenuItem
            onClick={() => onSortChange("modified-desc")}
            className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
              activeSort === "modified-desc" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : ""
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4" />
              <span>{t("sidebar.sortModifiedDesc")}</span>
            </div>
            {activeSort === "modified-desc" && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => onSortChange("modified-asc")}
            className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
              activeSort === "modified-asc" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : ""
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 opacity-60" />
              <span>{t("sidebar.sortModifiedAsc")}</span>
            </div>
            {activeSort === "modified-asc" && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => onSortChange("created-desc")}
            className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
              activeSort === "created-desc" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : ""
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4" />
              <span>{t("sidebar.sortCreatedDesc")}</span>
            </div>
            {activeSort === "created-desc" && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => onSortChange("created-asc")}
            className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
              activeSort === "created-asc" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : ""
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 opacity-60" />
              <span>{t("sidebar.sortCreatedAsc")}</span>
            </div>
            {activeSort === "created-asc" && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
          </DropdownMenuItem>
        </>
      )}
    </DropdownMenuContent>
  );

  const sortDropdownMenuContent = renderSortMenuContent(sortBy, handleSortChange);

  const renderFilterMenuContent = (
    currentFilter: string,
    onFilterChange: (newFilter: any) => void
  ) => (
    <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5 shadow-md">
      <DropdownMenuItem
        onClick={() => onFilterChange("all")}
        className={`py-1.5 px-3 rounded-lg flex items-center gap-2.5 cursor-pointer text-[13px] ${
          currentFilter === "all" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : "text-foreground hover:bg-primary/[0.08] hover:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {currentFilter === "all" && <Check className="h-4 w-4 text-primary stroke-[2.5]" />}
        </span>
        <span>{t("trash.filterAll")}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => onFilterChange("md")}
        className={`py-1.5 px-3 rounded-lg flex items-center gap-2.5 cursor-pointer text-[13px] ${
          currentFilter === "md" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : "text-foreground hover:bg-primary/[0.08] hover:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {currentFilter === "md" && <Check className="h-4 w-4 text-primary stroke-[2.5]" />}
        </span>
        <span>{t("trash.filterMd")}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => onFilterChange("txt")}
        className={`py-1.5 px-3 rounded-lg flex items-center gap-2.5 cursor-pointer text-[13px] ${
          currentFilter === "txt" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : "text-foreground hover:bg-primary/[0.08] hover:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {currentFilter === "txt" && <Check className="h-4 w-4 text-primary stroke-[2.5]" />}
        </span>
        <span>{t("trash.filterTxt")}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => onFilterChange("html")}
        className={`py-1.5 px-3 rounded-lg flex items-center gap-2.5 cursor-pointer text-[13px] ${
          currentFilter === "html" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : "text-foreground hover:bg-primary/[0.08] hover:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {currentFilter === "html" && <Check className="h-4 w-4 text-primary stroke-[2.5]" />}
        </span>
        <span>{t("trash.filterHtml")}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => onFilterChange("canvas")}
        className={`py-1.5 px-3 rounded-lg flex items-center gap-2.5 cursor-pointer text-[13px] ${
          currentFilter === "canvas" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : "text-foreground hover:bg-primary/[0.08] hover:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {currentFilter === "canvas" && <Check className="h-4 w-4 text-primary stroke-[2.5]" />}
        </span>
        <span>{t("fileFormats.canvas")}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => onFilterChange("image")}
        className={`py-1.5 px-3 rounded-lg flex items-center gap-2.5 cursor-pointer text-[13px] ${
          currentFilter === "image" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : "text-foreground hover:bg-primary/[0.08] hover:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {currentFilter === "image" && <Check className="h-4 w-4 text-primary stroke-[2.5]" />}
        </span>
        <span>{t("favorites.images")}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => onFilterChange("other")}
        className={`py-1.5 px-3 rounded-lg flex items-center gap-2.5 cursor-pointer text-[13px] ${
          currentFilter === "other" ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]" : "text-foreground hover:bg-primary/[0.08] hover:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {currentFilter === "other" && <Check className="h-4 w-4 text-primary stroke-[2.5]" />}
        </span>
        <span>{t("trash.filterOther")}</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  return (
      <aside
        data-sidebar="sidebar"
        className={
          `flex ${isCompactLayout ? "flex-row" : "flex-col"} border-r border-sidebar-border bg-sidebar text-sidebar-foreground h-full shrink-0 select-none overflow-hidden ` +
          (isMobile ? 'fixed left-0 top-0 z-30 w-[90vw] max-w-[320px] shadow-2xl' : 'relative')
        }
        style={!isMobile ? {
          width: `${currentWidth}px`,
          transition: isResizing ? 'none' : 'width 240ms cubic-bezier(0.16, 1, 0.3, 1)',
          willChange: 'width',
        } : undefined}
      >
        {isCompactLayout ? (
          /* =========================================================================
             COMPACT / VS CODE ACTIVITY BAR LAYOUT
             - Left 52px Navigation Bar is ALWAYS visible
             - Document (Workspace) icon placed below Home
             - Open Folder & Plus (+) are hidden from nav rail
             - Workspace Explorer Panel is shown adjacent when sidebarOpen is true
             ========================================================================= */
          <>
            {/* 1. Permanent Left Icon Rail (48px) */}
            <div
              data-activity-bar="true"
              className="flex flex-col items-center h-full w-[48px] min-w-[48px] py-2.5 justify-between shrink-0 border-r border-sidebar-border/30 animate-in fade-in duration-150"
            >
              <div className="flex flex-col items-center gap-2 w-full px-1.5">
                {/* Top Logo */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl">
                      <LunoLogoIcon
                        data-sidebar-app-logo="true"
                        aria-label="Luno"
                        className="h-[18px] w-[18px] shrink-0 text-primary transition-colors duration-200"
                      />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    Luno
                  </TooltipContent>
                </Tooltip>

                {/* Top Divider */}
                <div className="w-5 h-[1px] bg-sidebar-border/60 my-0.5 shrink-0" />

                {/* Workspace Document Icon (Files) - First Item */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("sidebar.workspace")}
                      onClick={() => {
                        if (sidebarOpen && activeSection === "workspace") {
                          onClose?.();
                        } else {
                          setActiveSection("workspace");
                          if (!sidebarOpen) {
                            onOpenSidebar?.();
                          }
                        }
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                        sidebarOpen && activeSection === "workspace"
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      {renderIcon("files", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.workspace")}
                  </TooltipContent>
                </Tooltip>

                {/* Search */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("sidebar.searchShortPlaceholder")}
                      onClick={() => {
                        if (sidebarOpen && activeSection === "search") {
                          onClose?.();
                        } else {
                          setActiveSection("search");
                          if (!sidebarOpen) onOpenSidebar?.();
                          setTimeout(() => {
                            if (searchInputRef.current) {
                              searchInputRef.current.focus();
                              searchInputRef.current.select();
                            } else {
                              const input = document.querySelector<HTMLInputElement>('input[data-sidebar-search="true"]');
                              input?.focus();
                              input?.select();
                            }
                          }, 50);
                        }
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                        sidebarOpen && activeSection === "search"
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      {renderIcon("search", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.searchShortPlaceholder")}
                  </TooltipContent>
                </Tooltip>

                {/* Templates */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("sidebar.templates")}
                      onClick={() => {
                        if (sidebarOpen && activeSection === "templates") {
                          onClose?.();
                        } else {
                          setActiveSection("templates");
                          if (!sidebarOpen) onOpenSidebar?.();
                        }
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                        sidebarOpen && activeSection === "templates"
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      {renderIcon("templates", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.templates")}
                  </TooltipContent>
                </Tooltip>

                {/* Luno AI */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("sidebar.lunoAi")}
                      onClick={() => {
                        if (sidebarOpen && activeSection === "luno-ai") {
                          onClose?.();
                        } else {
                          setActiveSection("luno-ai");
                          if (!sidebarOpen) onOpenSidebar?.();
                        }
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                        sidebarOpen && activeSection === "luno-ai"
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      {renderIcon("ai", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.lunoAi")}
                  </TooltipContent>
                </Tooltip>

                {/* Favorites */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("sidebar.favorites")}
                      onClick={() => {
                        if (sidebarOpen && activeSection === "favorites") {
                          onClose?.();
                        } else {
                          setActiveSection("favorites");
                          if (!sidebarOpen) onOpenSidebar?.();
                        }
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                        sidebarOpen && activeSection === "favorites"
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      {renderIcon("star", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.favorites")}
                  </TooltipContent>
                </Tooltip>

                {/* Tags */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("sidebar.tags")}
                      onClick={() => {
                        if (sidebarOpen && activeSection === "tags") {
                          onClose?.();
                        } else {
                          setActiveSection("tags");
                          if (!sidebarOpen) onOpenSidebar?.();
                        }
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                        sidebarOpen && activeSection === "tags"
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      {renderIcon("tag", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.tags")}
                  </TooltipContent>
                </Tooltip>

                {/* Trash */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("sidebar.trash")}
                      onClick={() => {
                        if (sidebarOpen && activeSection === "trash") {
                          onClose?.();
                        } else {
                          setActiveSection("trash");
                          if (!sidebarOpen) onOpenSidebar?.();
                        }
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                        sidebarOpen && activeSection === "trash"
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      {renderIcon("trash", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.trash")}
                  </TooltipContent>
                </Tooltip>
              </div>

              {/* Bottom Nav Items: Help, Settings, Theme */}
              <div className="flex flex-col items-center w-full px-1.5 shrink-0 gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("sidebar.help")}
                      onClick={onOpenHelp}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                    >
                      {renderIcon("helpCircle", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.help")}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("settings.title")}
                      onClick={onOpenSettings}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                    >
                      {renderIcon("settings", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("settings.title")}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("sidebar.toggleTheme")}
                      onClick={() => updateSetting("colorScheme", settings.colorScheme === "dark" ? "light" : "dark")}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                    >
                      {settings.colorScheme === "dark" ? renderIcon("sun", "h-4 w-4") : renderIcon("moon", "h-4 w-4")}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.toggleTheme")}
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* 2. Workspace / Search / Favorites / Tags / Trash Panel (Rendered when sidebarOpen is true) */}
            {sidebarOpen && activeSection !== "luno-ai" && (
              <div
                key={activeSection}
                className="flex flex-col h-full overflow-hidden luno-section-enter"
                style={{ width: `${explorerWidth}px`, minWidth: `${explorerWidth}px` }}
              >
                {activeSection === "workspace" ? (
                  <>
                    {/* Workspace Header */}
                    <div
                      onDragOver={(event) => {
                        event.preventDefault();
                        setDropTargetFolderPath("__opened_root__");
                      }}
                      onDragLeave={() => {
                        if (dropTargetFolderPath === "__opened_root__") {
                          setDropTargetFolderPath(null);
                        }
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handleDropToFolder("__opened_root__");
                      }}
                      className={`flex items-center justify-between px-3.5 pt-3 pb-1.5 rounded-lg transition-colors ${
                        dropTargetFolderPath === "__opened_root__" ? "bg-sidebar-accent/50 text-foreground" : ""
                      }`}
                    >
                      <span className="text-[10px] font-semibold tracking-wider text-foreground uppercase truncate pr-1 leading-none flex items-center h-6 select-none">
                        {t("sidebar.workspace")}
                      </span>
                      <div className="flex items-center gap-1 shrink-0 h-6">
                        {/* Sort Dropdown */}
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("sidebar.sort")}
                                  className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                >
                                  <ArrowUpDown className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("sidebar.sort")}</TooltipContent>
                          </Tooltip>
                          {sortDropdownMenuContent}
                        </DropdownMenu>

                        {/* Open Folder */}
                        {onOpenFolder && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={t("sidebar.openFolder")}
                                className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                onClick={() => void onOpenFolder()}
                              >
                                {renderIcon("folder", "h-3.5 w-3.5")}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>{t("sidebar.openFolder")}</TooltipContent>
                          </Tooltip>
                        )}

                        {/* New Note / Folder Dropdown */}
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("sidebar.newNote")}
                                  className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                >
                                  {renderIcon("plus", "h-3.5 w-3.5")}
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("sidebar.newNote")}</TooltipContent>
                          </Tooltip>
                          <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuItem onClick={openCreateFileDialog}>
                              {renderIcon("fileText", "h-4 w-4")}
                              <span>{t("sidebar.createFileAction")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={async () => {
                                if (!openedFolderName && onOpenFolder) {
                                  const pending = { kind: "file" as const, fileName: "Untitled.canvas", contentFormat: "canvas" as const };
                                  setPendingCreate(pending);
                                  onOpenFolder(pending);
                                  if (isMobile) onClose?.();
                                  return;
                                }
                                const created = await onCreate(selectedFolderPath || currentFolderPath, { contentFormat: "canvas" });
                                if (created?.id) onSelect(created.id);
                                if (isMobile) onClose?.();
                              }}
                            >
                              {renderIcon("canvas", "h-4 w-4")}
                              <span>{t("sidebar.newCanvas")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={openCreateFolderDialog}>
                              {renderIcon("folderPlus", "h-4 w-4")}
                              <span>{t("sidebar.createFolderAction")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                if (onOpenWebTab) {
                                  onOpenWebTab("https://www.google.com", "Google");
                                }
                                if (isMobile) onClose?.();
                              }}
                            >
                              <Globe className="h-4 w-4" />
                              <span>{t("sidebar.newWebPage")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                onSelect("relations");
                                if (isMobile) onClose?.();
                              }}
                            >
                              {renderIcon("relations", "h-4 w-4")}
                              <span>{t("sidebar.newRelations")}</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Workspace File/Folder List */}
                    {effectiveNotes.length === 0 && !hasTreeView ? (
                      <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pb-4 flex flex-col">
                        <EmptyState
                          variant="compact"
                          icon={<Folder className="opacity-50 text-primary" />}
                          title={t("sidebar.noNotes")}
                        />
                      </div>
                    ) : hasTreeView ? (
                      renderWorkspaceTree()
                    ) : (
                      <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pb-4">
                        {effectiveNotes.map((note) => renderNote(note))}
                      </div>
                    )}
                  </>
                ) : activeSection === "search" ? (
                  <>
                    {/* Search Panel Header */}
                    <div className="flex items-center justify-between px-3.5 pt-3 pb-1.5 rounded-lg">
                      <span className="text-[10px] font-semibold tracking-wider text-foreground uppercase truncate pr-1 leading-none flex items-center h-6 select-none">
                        {t("sidebar.searchShortPlaceholder")} ({searchFilteredNotes.length})
                      </span>
                      <div className="flex items-center gap-1 h-6">
                        {/* Filter Dropdown */}
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className={`h-6 w-6 rounded-md shrink-0 transition-colors ${
                                    searchFilterType !== "all"
                                      ? "text-primary hover:text-primary hover:bg-sidebar-accent"
                                      : "text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                  }`}
                                >
                                  <Filter className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("trash.filterTooltip")}</TooltipContent>
                          </Tooltip>
                          {renderFilterMenuContent(searchFilterType, setSearchFilterType)}
                        </DropdownMenu>

                        {/* Sort Dropdown */}
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                >
                                  <ArrowUpDown className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("sidebar.sort")}</TooltipContent>
                          </Tooltip>
                          {renderSortMenuContent(searchSortBy, handleSearchSortChange)}
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Search Input Box */}
                    <div className="px-3 pt-2 pb-1">
                      <div data-search-box="true" className="flex h-9 items-center gap-2 rounded-xl bg-sidebar-accent/50 px-3 border border-sidebar-border/40 focus-within:border-primary shadow-none transition-all">
                        {renderIcon("search", "h-4 w-4 shrink-0 text-muted-foreground")}
                        <input
                          ref={searchInputRef}
                          data-sidebar-search="true"
                          type="text"
                          placeholder={isMobile ? t("sidebar.searchShortPlaceholder") : t("sidebar.searchPlaceholder")}
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          className="w-full bg-transparent text-[13px] font-medium text-foreground placeholder:text-muted-foreground outline-none"
                        />
                      </div>
                    </div>

                    {/* Search Results */}
                    <div className={`no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pb-4 ${searchFilteredNotes.length === 0 ? "flex flex-col" : ""}`}>
                      {searchFilteredNotes.length === 0 ? (
                        <EmptyState
                          variant="compact"
                          icon={query || searchFilterType !== "all" ? <Search /> : <FileText />}
                          title={query || searchFilterType !== "all" ? t("sidebar.noResults") : t("sidebar.noNotes")}
                        />
                      ) : (
                        searchFilteredNotes.map((note) => renderNote(note, 0, false))
                      )}
                    </div>
                  </>
                ) : activeSection === "templates" ? (
                  <>
                    {/* Templates Panel Header */}
                    <div className="flex items-center justify-between px-3.5 pt-3 pb-1.5 rounded-lg">
                      <span className="text-[10px] font-semibold tracking-wider text-foreground uppercase truncate pr-1 leading-none flex items-center h-6 select-none">
                        {t("sidebar.templates")} ({totalFilteredTemplates})
                      </span>
                      <div className="flex items-center gap-1 h-6">
                        {/* Filter Dropdown */}
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("trash.filterTooltip")}
                                  className={`h-6 w-6 rounded-md shrink-0 transition-colors ${
                                    templatesFilterType !== "all"
                                      ? "text-primary hover:text-primary hover:bg-sidebar-accent"
                                      : "text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                  }`}
                                >
                                  <Filter className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("trash.filterTooltip")}</TooltipContent>
                          </Tooltip>
                          {renderFilterMenuContent(templatesFilterType, setTemplatesFilterType)}
                        </DropdownMenu>

                        {/* Sort Dropdown */}
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("sidebar.sort")}
                                  className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                >
                                  <ArrowUpDown className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("sidebar.sort")}</TooltipContent>
                          </Tooltip>
                          {renderSortMenuContent(templatesSortBy, handleTemplatesSortChange, true)}
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Templates Category Folders & Items */}
                    <div className={`no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pb-4 ${totalFilteredTemplates === 0 ? "flex flex-col" : ""}`}>
                      {totalFilteredTemplates === 0 ? (
                        <EmptyState
                          variant="compact"
                          icon={<LayoutTemplate className="text-primary/70" />}
                          title={t("sidebar.noTemplatesMatchFilter")}
                        />
                      ) : (
                        <div className="space-y-0.5">
                          {TEMPLATE_CATEGORIES.map((cat) => {
                            const isOpen = openTemplateFolders.has(cat.id);
                            let catItems = TEMPLATE_DEFINITIONS.filter((item) => item.category === cat.id);
                            if (templatesFilterType !== "all") {
                              catItems = catItems.filter((item) => {
                                if (templatesFilterType === "md") return item.formatExt === "md";
                                if (templatesFilterType === "txt") return item.formatExt === "txt";
                                if (templatesFilterType === "html") return item.formatExt === "html";
                                if (templatesFilterType === "canvas") return item.formatExt === "canvas";
                                return false;
                              });
                            }
                            if (catItems.length === 0) return null;

                            catItems = [...catItems].sort((a, b) => {
                              const titleA = isTh ? a.titleTh : a.titleEn;
                              const titleB = isTh ? b.titleTh : b.titleEn;
                              if (templatesSortBy === "name-desc") {
                                return titleB.localeCompare(titleA, isTh ? "th" : "en", { numeric: true, sensitivity: "base" });
                              }
                              if (templatesSortBy === "name-asc") {
                                return titleA.localeCompare(titleB, isTh ? "th" : "en", { numeric: true, sensitivity: "base" });
                              }
                              return 0;
                            });

                            const label = isTh ? cat.labelTh : cat.labelEn;

                            return (
                              <div key={cat.id} className="group/tree-item relative w-full">
                                <button
                                  type="button"
                                  onClick={() => toggleTemplateFolder(cat.id)}
                                  className={`flex w-full items-center gap-1.5 px-3 ${
                                    settings.sidebarDensity === "compact" ? "py-1 text-xs" : "py-1.5 text-[13px]"
                                  } font-medium transition-colors rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none text-foreground font-semibold hover:text-foreground hover:bg-sidebar-accent/40`}
                                  style={{ paddingLeft: "12px" }}
                                >
                                  <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`} />
                                  <LayoutTemplate className="h-3.5 w-3.5 shrink-0 text-primary" />
                                  <span className="truncate">{label}</span>
                                  <span className="ml-auto shrink-0 text-[10px] font-medium text-muted-foreground">
                                    {catItems.length}
                                  </span>
                                </button>
                                {isOpen && (
                                  <div className="relative w-full space-y-0.5 mt-0.5 luno-tree-reveal">
                                    {catItems.map((template) => {
                                      const templateTitle = isTh ? template.titleTh : template.titleEn;
                                      const templateDesc = isTh ? template.descTh : template.descEn;
                                      return (
                                        <Tooltip key={`${template.type}-${template.formatExt}`}>
                                          <TooltipTrigger asChild>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setPendingTemplatePreview({
                                                  type: template.type,
                                                  format: template.format,
                                                  formatExt: template.formatExt,
                                                });
                                                onSelect("templates");
                                                window.dispatchEvent(
                                                  new CustomEvent("luno:open-template-preview", {
                                                    detail: {
                                                      type: template.type,
                                                      format: template.format,
                                                      formatExt: template.formatExt,
                                                    },
                                                  })
                                                );
                                                if (isMobile) onClose?.();
                                              }}
                                              className={`relative flex w-full items-center gap-1.5 px-3 ${
                                                settings.sidebarDensity === "compact" ? "py-1 text-xs" : "py-1.5 text-[13px]"
                                              } text-left transition-colors rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground`}
                                              style={{ paddingLeft: "30px" }}
                                            >
                                              {settings.showGuideLines && (
                                                <span
                                                  className="absolute top-0 bottom-0 w-[1px] bg-sidebar-border/40 group-hover/tree-item:bg-sidebar-border/80 transition-colors pointer-events-none z-10"
                                                  style={{ left: "18px" }}
                                                />
                                              )}
                                              <span className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                              {renderCustomIcon(template.icon, "h-3.5 w-3.5 shrink-0", { color: template.color })}
                                              <span className="truncate font-normal">{templateTitle}</span>
                                              <div className="ml-auto flex items-center gap-1 shrink-0">
                                                <span className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground/80 px-1 py-0.5 rounded bg-sidebar-accent/50">
                                                  .{template.formatExt}
                                                </span>
                                              </div>
                                            </button>
                                          </TooltipTrigger>
                                          <TooltipContent side="right" align="center" className="max-w-[200px] text-xs">
                                            <p className="font-semibold">{templateTitle}</p>
                                            <p className="text-muted-foreground text-[11px]">{templateDesc}</p>
                                          </TooltipContent>
                                        </Tooltip>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                ) : activeSection === "favorites" ? (
                  <>
                    {/* Favorites Panel Header */}
                    <div className="flex items-center justify-between px-3.5 pt-3 pb-1.5 rounded-lg">
                      <span className="text-[10px] font-semibold tracking-wider text-foreground uppercase truncate pr-1 leading-none flex items-center h-6 select-none">
                        {t("sidebar.favorites")} ({filteredFavoriteNotes.length})
                      </span>
                      <div className="flex items-center gap-1 h-6">
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("trash.filterTooltip")}
                                  className={`h-6 w-6 rounded-md shrink-0 transition-colors ${
                                    favoritesFilterType !== "all"
                                      ? "text-primary hover:text-primary hover:bg-sidebar-accent"
                                      : "text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                  }`}
                                >
                                  <Filter className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("trash.filterTooltip")}</TooltipContent>
                          </Tooltip>
                          {renderFilterMenuContent(favoritesFilterType, setFavoritesFilterType)}
                        </DropdownMenu>

                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("sidebar.sort")}
                                  className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                >
                                  <ArrowUpDown className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("sidebar.sort")}</TooltipContent>
                          </Tooltip>
                          {renderSortMenuContent(favoritesSortBy, handleFavoritesSortChange)}
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Favorites List */}
                    <div className={`no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pb-4 ${filteredFavoriteNotes.length === 0 ? "flex flex-col" : ""}`}>
                      {filteredFavoriteNotes.length === 0 ? (
                        <EmptyState
                          variant="compact"
                          icon={<Star className="text-amber-500/70" />}
                          title={t("sidebar.noFavorites")}
                        />
                      ) : (
                        filteredFavoriteNotes.map((note) => renderNote(note, 0, false))
                      )}
                    </div>
                  </>
                ) : activeSection === "tags" ? (
                  <>
                    {/* Tags Panel Header */}
                    <div className="flex items-center justify-between px-3.5 pt-3 pb-1.5 rounded-lg">
                      <span className="text-[10px] font-semibold tracking-wider text-foreground uppercase truncate pr-1 leading-none flex items-center h-6 select-none">
                        {t("sidebar.tags")} ({vaultTagCounts.length})
                      </span>
                      <div className="flex items-center gap-1 h-6">
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("trash.filterTooltip")}
                                  className={`h-6 w-6 rounded-md shrink-0 transition-colors ${
                                    tagsFilterType !== "all"
                                      ? "text-primary hover:text-primary hover:bg-sidebar-accent"
                                      : "text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                  }`}
                                >
                                  <Filter className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("trash.filterTooltip")}</TooltipContent>
                          </Tooltip>
                          {renderFilterMenuContent(tagsFilterType, setTagsFilterType)}
                        </DropdownMenu>

                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("sidebar.sort")}
                                  className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                >
                                  <ArrowUpDown className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("sidebar.sort")}</TooltipContent>
                          </Tooltip>
                          {renderSortMenuContent(tagsSortBy, handleTagsSortChange)}
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Tags List / Expandable Tree */}
                    <div className={`no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pb-4 ${vaultTagCounts.length === 0 ? "flex flex-col" : ""}`}>
                      {vaultTagCounts.length === 0 ? (
                        <EmptyState
                          variant="compact"
                          icon={<Tag className="text-primary/70" />}
                          title={t("sidebar.noTags")}
                        />
                      ) : (
                        <div className="space-y-0.5">
                          {vaultTagCounts.map(({ tag, count: _count, lower }) => {
                            const isOpen = openTags.has(lower);
                            const tagNotes = effectiveNotes.filter((n) =>
                              n.tags?.some((t) => t.toLowerCase() === lower)
                            );
                            const filteredTagNotes = tagNotes.filter((note) => {
                              if (tagsFilterType === "all") return true;
                              const ext = getNoteExtension(note.title);
                              if (tagsFilterType === "md") return ext === "md";
                              if (tagsFilterType === "txt") return ext === "txt";
                              if (tagsFilterType === "html") return ext === "html";
                              if (tagsFilterType === "canvas") return ext === "canvas" || note.contentFormat === "canvas";
                              if (tagsFilterType === "image") return ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext) || note.fileType === "image";
                              if (tagsFilterType === "other") return !["md", "txt", "html", "canvas", "png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext);
                              return true;
                            });
                            const sortedTagNotes = sortNotesList(filteredTagNotes, tagsSortBy);

                            return (
                              <div key={lower} className="group/tree-item relative w-full">
                                <button
                                  type="button"
                                  onClick={() => toggleTag(lower)}
                                  className={`flex w-full items-center gap-1.5 px-3 ${
                                    settings.sidebarDensity === "compact" ? "py-1 text-xs" : "py-1.5 text-[13px]"
                                  } font-medium transition-colors rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none text-foreground font-semibold hover:text-foreground hover:bg-sidebar-accent/40`}
                                  style={{ paddingLeft: "12px" }}
                                >
                                  <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`} />
                                  <Tag className="h-3.5 w-3.5 shrink-0 text-primary" />
                                  <span className="truncate">{tag}</span>
                                  <span className="ml-auto shrink-0 text-[10px] font-medium text-muted-foreground">
                                    {sortedTagNotes.length}
                                  </span>
                                </button>
                                {isOpen && (
                                  <div className="relative w-full luno-tree-reveal">
                                    {sortedTagNotes.length === 0 ? (
                                      <p className="text-[11px] text-muted-foreground py-1" style={{ paddingLeft: "40px" }}>
                                        {t("sidebar.noNotes")}
                                      </p>
                                    ) : (
                                      sortedTagNotes.map((note) => renderNote(note, 1))
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                ) : activeSection === "trash" ? (
                  <>
                    {/* Trash Panel Header */}
                    <div className="flex items-center justify-between px-3.5 pt-3 pb-1.5 rounded-lg">
                      <span className="text-[10px] font-semibold tracking-wider text-foreground uppercase truncate pr-1 leading-none flex items-center h-6 select-none">
                        {t("sidebar.trash")} ({filteredTrashList.length})
                      </span>
                      <div className="flex items-center gap-1 h-6">
                        {/* Filter Dropdown */}
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("trash.filterTooltip")}
                                  className={`h-6 w-6 rounded-md shrink-0 transition-colors ${
                                    trashFilterType !== "all"
                                      ? "text-primary hover:text-primary hover:bg-sidebar-accent"
                                      : "text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                  }`}
                                >
                                  <Filter className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("trash.filterTooltip")}</TooltipContent>
                          </Tooltip>
                          {renderFilterMenuContent(trashFilterType, setTrashFilterType)}
                        </DropdownMenu>

                        {/* Sort Dropdown */}
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("sidebar.sort")}
                                  className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                                >
                                  <ArrowUpDown className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("sidebar.sort")}</TooltipContent>
                          </Tooltip>
                          {renderSortMenuContent(trashSortBy, handleTrashSortChange)}
                        </DropdownMenu>

                        {/* 3-dots More Actions Menu */}
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t("trash.moreOptions")}
                                  className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent shrink-0 transition-colors"
                                >
                                  <MoreHorizontal className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("trash.moreOptions")}</TooltipContent>
                          </Tooltip>
                          <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5 shadow-md">
                            {filteredTrashList.length > 0 && (
                              <DropdownMenuItem
                                onClick={handleToggleSelectAllTrash}
                                className="gap-2.5 py-1.5 px-3 rounded-lg cursor-pointer text-[13px]"
                              >
                                <Check className="h-4 w-4" />
                                <span>
                                  {allFilteredTrashSelected
                                    ? (t("sidebar.deselectAll"))
                                    : (t("sidebar.selectAll"))}
                                </span>
                              </DropdownMenuItem>
                            )}
                            {selectedTrashIds.length > 0 && (
                              <>
                                <DropdownMenuItem
                                  onClick={handleRestoreSelectedTrash}
                                  className="gap-2.5 py-1.5 px-3 rounded-lg cursor-pointer text-[13px]"
                                >
                                  <RotateCcw className="h-4 w-4" />
                                  <span>{t("sidebar.restore", { v0: selectedTrashIds.length })}</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  variant="destructive"
                                  onClick={() => handlePromptDeleteSelectedTrash()}
                                  className="gap-2.5 py-1.5 px-3 rounded-lg text-destructive focus:text-destructive cursor-pointer text-[13px]"
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                  <span>{t("sidebar.delete", { v0: selectedTrashIds.length })}</span>
                                </DropdownMenuItem>
                                <ContextMenuSeparator className="my-1" />
                              </>
                            )}
                            <DropdownMenuItem
                              disabled={currentTrashList.length === 0}
                              onClick={handleRestoreAllTrash}
                              className="gap-2.5 py-1.5 px-3 rounded-lg cursor-pointer text-[13px]"
                            >
                              <RotateCcw className="h-4 w-4" />
                              <span>{t("trash.restoreAllFiles")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              disabled={currentTrashList.length === 0}
                              onClick={() => setEmptyTrashDialogOpen(true)}
                              className="gap-2.5 py-1.5 px-3 rounded-lg text-destructive focus:text-destructive cursor-pointer text-[13px]"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                              <span>{t("trash.emptyTrash")}</span>
                            </DropdownMenuItem>
                            {onOpenSettings && (
                              <>
                                <DropdownMenuSeparator className="my-1" />
                                <DropdownMenuItem
                                  onClick={onOpenSettings}
                                  className="gap-2.5 py-1.5 px-3 rounded-lg cursor-pointer text-[13px]"
                                >
                                  <Settings className="h-4 w-4 text-muted-foreground" />
                                  <span>{t("trash.settings")}</span>
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Trash List */}
                    <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pb-2 flex flex-col">
                      {filteredTrashList.length === 0 ? (
                        <EmptyState
                          variant="compact"
                          icon={<Trash2 />}
                          title={currentTrashList.length === 0 ? t("trash.emptyTrashEmpty") : t("sidebar.noFilesMatchFilter")}
                        />
                      ) : (
                        <div className="space-y-0.5 flex-1">
                          {filteredTrashList.map((item) => {
                            const isSelected = selectedTrashIds.includes(item.id);
                            const noteLabel = getNoteDisplayName(item, settings?.showFileExtensions === true, t("editor.untitled"));

                            return (
                              <ContextMenu key={item.id}>
                                <ContextMenuTrigger asChild>
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => handleToggleSelectTrashRow(item.id, e)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        handleToggleSelectTrashRow(item.id);
                                      }
                                    }}
                                    className={`group relative flex w-full items-center justify-between gap-1.5 px-3 ${
                                      settings.sidebarDensity === "compact" ? "py-1 text-xs" : "py-1.5 text-[13px]"
                                    } text-left transition-colors rounded-lg outline-none focus:outline-none select-none cursor-pointer ${
                                      isSelected
                                        ? "bg-sidebar-accent text-foreground font-semibold"
                                        : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
                                    }`}
                                    style={{ paddingLeft: "12px" }}
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                      <EditorCheckbox
                                        checked={isSelected}
                                        onChange={() => handleToggleSelectTrashRow(item.id)}
                                      />
                                      {renderTrashedNoteIcon(item)}
                                      <span className={`truncate text-xs ${isSelected ? "font-semibold text-primary" : "font-normal text-foreground"}`}>
                                        {noteLabel}
                                      </span>
                                      <NoteSharedIndicator
                                        note={item}
                                        sharedState={sharedState}
                                        rootFolderName={openedFolderName}
                                        tooltipSide="left"
                                        className="h-3 w-3"
                                      />
                                    </div>

                                    {/* 3-dots Dropdown Menu Button */}
                                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label={t("trash.moreOptions")}
                                            className="h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-sidebar-accent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity"
                                          >
                                            <MoreHorizontal className="h-3.5 w-3.5" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5 shadow-md">
                                          <DropdownMenuItem
                                            onClick={() => restoreFromTrash([item.id])}
                                            className="gap-2.5 py-1.5 px-3 rounded-lg cursor-pointer text-[13px]"
                                          >
                                            <RotateCcw className="h-4 w-4" />
                                            <span>{t("trash.restore")}</span>
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            variant="destructive"
                                            onClick={() => handlePromptDeleteSelectedTrash([item.id])}
                                            className="gap-2.5 py-1.5 px-3 rounded-lg text-destructive focus:text-destructive cursor-pointer text-[13px]"
                                          >
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                            <span>{t("trash.deletePermanently")}</span>
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                    </div>
                                  </div>
                                </ContextMenuTrigger>
                                <ContextMenuContent className="w-48 rounded-xl p-1.5 shadow-md">
                                  <ContextMenuItem
                                    onClick={() => restoreFromTrash([item.id])}
                                    className="gap-2.5 py-1.5 px-3 rounded-lg cursor-pointer text-[13px]"
                                  >
                                    <RotateCcw className="h-4 w-4" />
                                    <span>{t("trash.restore")}</span>
                                  </ContextMenuItem>
                                  <ContextMenuItem
                                    variant="destructive"
                                    onClick={() => handlePromptDeleteSelectedTrash([item.id])}
                                    className="gap-2.5 py-1.5 px-3 rounded-lg text-destructive focus:text-destructive cursor-pointer text-[13px]"
                                  >
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                    <span>{t("trash.deletePermanently")}</span>
                                  </ContextMenuItem>
                                </ContextMenuContent>
                              </ContextMenu>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Selected Items Quick Action Bar (Fixed at bottom, outside scroll area) */}
                    {selectedTrashIds.length > 0 && (
                      <div className="px-3 py-2 border-t border-sidebar-border/60 bg-sidebar/80 backdrop-blur-sm flex items-center justify-between gap-1.5 shrink-0 select-none">
                        <span className="text-[11px] font-medium text-muted-foreground truncate">
                          {t("trash.selected", { v0: selectedTrashIds.length })}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={handleRestoreSelectedTrash}
                            className="px-2 py-1 rounded-lg bg-transparent text-foreground hover:bg-sidebar-accent hover:text-foreground text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all shrink-0"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{t("versionHistoryPanel.restore")}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePromptDeleteSelectedTrash()}
                            className="px-2 py-1 rounded-lg bg-transparent text-destructive hover:bg-destructive/10 hover:text-destructive text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all shrink-0"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{t("sidebar.delete2")}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            )}

            {/* Keep Luno AI sidebar panel mounted once opened so background replies complete and notify even after switching sections or collapsing */}
            {(hasMountedSidebarAi || (sidebarOpen && activeSection === "luno-ai")) && (
              <div
                className={
                  sidebarOpen && activeSection === "luno-ai"
                    ? "flex flex-col h-full overflow-hidden luno-section-enter"
                    : "hidden"
                }
                style={{ width: `${explorerWidth}px`, minWidth: `${explorerWidth}px` }}
              >
                {/* Luno AI Panel Header */}
                <div className="flex items-center justify-between px-3.5 pt-3 pb-1.5 rounded-lg">
                  <span className="text-[10px] font-semibold tracking-wider text-foreground uppercase truncate pr-1 leading-none flex items-center h-6 select-none">
                    {lunoAiHistoryOpen
                      ? (t("lunoAi.chatHistory"))
                      : (t("sidebar.lunoAi"))}
                  </span>
                  <div className="flex items-center gap-1 shrink-0 h-6">
                    {lunoAiHistoryOpen ? (
                      <>
                        {/* Clear All History Button */}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t("lunoAi.clearAll")}
                              className="h-6 w-6 rounded-md text-foreground hover:text-destructive hover:bg-sidebar-accent cursor-pointer"
                              onClick={() => {
                                window.dispatchEvent(new CustomEvent("luno-ai:clear-history"));
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("lunoAi.clearAll")}</TooltipContent>
                        </Tooltip>

                        {/* Close History Button */}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t("lunoAi.closePanel")}
                              className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent cursor-pointer"
                              onClick={() => {
                                window.dispatchEvent(new CustomEvent("luno-ai:toggle-history"));
                              }}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("lunoAi.closePanel")}</TooltipContent>
                        </Tooltip>
                      </>
                    ) : (
                      <>
                        {/* New Chat Button */}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t("lunoAi.newChat")}
                              className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                              onClick={() => {
                                window.dispatchEvent(new CustomEvent("luno-ai:new-chat"));
                              }}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("lunoAi.newChat")}</TooltipContent>
                        </Tooltip>

                        {/* History Button */}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t("lunoAi.chatHistory")}
                              className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                              onClick={() => {
                                window.dispatchEvent(new CustomEvent("luno-ai:toggle-history"));
                              }}
                            >
                              <History className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("lunoAi.chatHistory")}</TooltipContent>
                        </Tooltip>
                      </>
                    )}
                  </div>
                </div>

                {/* Luno AI View Body */}
                <div className="flex-1 overflow-hidden min-h-0 flex flex-col">
                  <Suspense fallback={<PageLoader compact />}>
                    <LunoAiView
                      isSidebar={true}
                      isVisible={Boolean(sidebarOpen && activeSection === "luno-ai")}
                      onFocusAiView={() => {
                        setActiveSection("luno-ai");
                        if (!sidebarOpen) onOpenSidebar?.();
                      }}
                      notes={notes}
                      openedFolderName={openedFolderName}
                      activeNote={notes.find((n) => n.id === activeNoteId) ?? null}
                      onInsertToActiveNote={(text, imagePayload) => {
                        const targetNote = notes.find((n) => n.id === activeNoteId) ?? notes[0];
                        if (!targetNote) return;
                        let wasHandled = false;
                        window.dispatchEvent(
                          new CustomEvent("luno:insert-to-active-editor", {
                            detail: {
                              noteId: targetNote.id,
                              text,
                              images: imagePayload?.images,
                              captionText: imagePayload?.captionText,
                              onHandled: () => {
                                wasHandled = true;
                              },
                            },
                          })
                        );
                        if (!wasHandled && onUpdateNote) {
                          const isHtml =
                            targetNote.contentFormat === "html" ||
                            Boolean(targetNote.fileName?.toLowerCase().endsWith(".html"));
                          const contentToAppend = isHtml && imagePayload?.htmlContent ? imagePayload.htmlContent : text;
                          const existingContent = targetNote.content || "";
                          const updatedContent = existingContent.trim()
                            ? `${existingContent}\n\n${contentToAppend}`
                            : contentToAppend;
                          onUpdateNote(targetNote.id, { content: updatedContent });
                        }
                        toast({
                          title: t("lunoAi.insertSuccessTitle"),
                          description: t("lunoAi.insertToNoteSuccess", {
                            name: getNoteDisplayName(targetNote, settings?.showFileExtensions === true, t("editor.noteLabel")),
                          }),
                        });
                      }}
                      onInsertToSelectedNote={(targetNoteId, text, imagePayload) => {
                        const targetNote = notes.find((n) => n.id === targetNoteId);
                        if (!targetNote) return;
                        let wasHandled = false;
                        window.dispatchEvent(
                          new CustomEvent("luno:insert-to-active-editor", {
                            detail: {
                              noteId: targetNote.id,
                              text,
                              images: imagePayload?.images,
                              captionText: imagePayload?.captionText,
                              onHandled: () => {
                                wasHandled = true;
                              },
                            },
                          })
                        );
                        if (!wasHandled && onUpdateNote) {
                          const isHtml =
                            targetNote.contentFormat === "html" ||
                            Boolean(targetNote.fileName?.toLowerCase().endsWith(".html"));
                          const contentToAppend = isHtml && imagePayload?.htmlContent ? imagePayload.htmlContent : text;
                          const existingContent = targetNote.content || "";
                          const updatedContent = existingContent.trim()
                            ? `${existingContent}\n\n${contentToAppend}`
                            : contentToAppend;
                          onUpdateNote(targetNote.id, { content: updatedContent });
                        }
                        toast({
                          title: t("lunoAi.insertSuccessTitle"),
                          description: t("lunoAi.insertToNoteSuccess", {
                            name: getNoteDisplayName(targetNote, settings?.showFileExtensions === true, t("editor.noteLabel")),
                          }),
                        });
                      }}
                      onCreateNewNote={(fileName, content, folderPath) => {
                        void onCreate(folderPath, { initialName: fileName, initialContent: content });
                      }}
                      onOpenSettings={onOpenSettings}
                      onOpenWebTab={onOpenWebTab}
                      onPreviewAttachmentInSplit={onPreviewAiAttachment}
                    />
                  </Suspense>
                </div>
              </div>
            )}
          </>
        ) : isCollapsed ? (
          /* =========================================================================
             DEFAULT LAYOUT - COLLAPSED STATE (Existing)
             ========================================================================= */
          <div key="collapsed" className="flex flex-col items-center h-full w-[48px] min-w-[48px] py-2.5 justify-between animate-in fade-in duration-150">
            <div className="flex flex-col items-center gap-2 w-full px-1.5">
              {/* Top Logo / Open Sidebar Hover Button */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.openSidebar")}
                    onClick={onOpenSidebar}
                    className="group relative flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 hover:bg-primary/10 hover:text-primary"
                  >
                    {/* Normal state: Logo */}
                    <span className="transition-all duration-200 group-hover:scale-0 group-hover:opacity-0 flex items-center justify-center">
                      <LunoLogoIcon
                        data-sidebar-app-logo="true"
                        className="h-[18px] w-[18px] shrink-0 text-primary transition-colors duration-200"
                      />
                    </span>

                    {/* Hover state: Open Sidebar Button */}
                    <span className="absolute inset-0 flex items-center justify-center opacity-0 scale-75 transition-all duration-200 group-hover:opacity-100 group-hover:scale-100 text-primary">
                      {renderIcon("panelLeftClose", "h-4 w-4")}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.openSidebar")}
                </TooltipContent>
              </Tooltip>

              {/* Top Divider */}
              <div className="w-5 h-[1px] bg-sidebar-border/60 my-0.5 shrink-0" />

              {/* 1. Search */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.searchShortPlaceholder")}
                    onClick={handleFocusSearchFromCollapsed}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors shrink-0"
                  >
                    {renderIcon("search", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.searchShortPlaceholder")}
                </TooltipContent>
              </Tooltip>

              {/* 2. Home */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.home")}
                    onClick={() => {
                      onSelect("home");
                      if (isMobile) onClose?.();
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                      activeNoteId === "home"
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                    }`}
                  >
                    {renderIcon("home", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.home")}
                </TooltipContent>
              </Tooltip>

              {/* 3. Templates */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.templates")}
                    onClick={() => {
                      onSelect("templates");
                      if (isMobile) onClose?.();
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                      activeNoteId === "templates"
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                    }`}
                  >
                    {renderIcon("templates", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.templates")}
                </TooltipContent>
              </Tooltip>

              {/* 4. Luno AI */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.lunoAi")}
                    onClick={() => {
                      onSelect("luno-ai");
                      if (isMobile) onClose?.();
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                      activeNoteId === "luno-ai"
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                    }`}
                  >
                    {renderIcon("ai", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.lunoAi")}
                </TooltipContent>
              </Tooltip>

              {/* 5. Favorites */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.favorites")}
                    onClick={() => {
                      onSelect("favorites");
                      if (isMobile) onClose?.();
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                      activeNoteId === "favorites"
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                    }`}
                  >
                    {renderIcon("star", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.favorites")}
                </TooltipContent>
              </Tooltip>

              {/* 6. Tags */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.tags")}
                    onClick={() => {
                      onSelect("tags");
                      if (isMobile) onClose?.();
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                      activeNoteId === "tags"
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                    }`}
                  >
                    {renderIcon("tag", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.tags")}
                </TooltipContent>
              </Tooltip>

              {/* 7. Trash */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.trash")}
                    onClick={() => {
                      onSelect("trash");
                      if (isMobile) onClose?.();
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 shrink-0 ${
                      activeNoteId === "trash"
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                    }`}
                  >
                    {renderIcon("trash", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.trash")}
                </TooltipContent>
              </Tooltip>

              {/* Middle Divider */}
              <div className="w-5 h-[1px] bg-sidebar-border/60 my-0.5 shrink-0" />

              {/* 8. Open Workspace / Folder */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.openFolderAction")}
                    onClick={() => void onOpenFolder?.()}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors shrink-0"
                  >
                    {renderIcon("folder", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.openFolderAction")}
                </TooltipContent>
              </Tooltip>

              {/* 9. Plus (New Note / Folder / Web Page Dropdown) */}
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={t("sidebar.newNote")}
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {renderIcon("plus", "h-4 w-4")}
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {t("sidebar.newNote")}
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent side="right" align="start" sideOffset={8} className="w-52">
                  <DropdownMenuItem onClick={openCreateFileDialog}>
                    {renderIcon("fileText", "h-4 w-4")}
                    <span>{t("sidebar.createFileAction")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={openCreateFolderDialog}>
                    {renderIcon("folderPlus", "h-4 w-4")}
                    <span>{t("sidebar.createFolderAction")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      if (onOpenWebTab) {
                        onOpenWebTab("https://www.google.com", "Google");
                      }
                      if (isMobile) onClose?.();
                    }}
                  >
                    <Globe className="h-4 w-4" />
                    <span>{t("sidebar.newWebPage")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      onSelect("relations");
                      if (isMobile) onClose?.();
                    }}
                  >
                    {renderIcon("relations", "h-4 w-4")}
                    <span>{t("sidebar.newRelations")}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {/* Bottom Nav Items: Help & Settings */}
            <div className="flex flex-col items-center w-full px-1.5 shrink-0 gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("sidebar.help")}
                    onClick={onOpenHelp}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                  >
                    {renderIcon("helpCircle", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("sidebar.help")}
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("settings.title")}
                    onClick={onOpenSettings}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                  >
                    {renderIcon("settings", "h-4 w-4")}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {t("settings.title")}
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        ) : (
          /* =========================================================================
             DEFAULT LAYOUT - EXPANDED STATE (Existing)
             ========================================================================= */
          <div key="expanded" className="flex flex-col h-full w-full min-w-0 animate-in fade-in duration-150">
            {/* Brand Header */}
            <div className="flex h-10 shrink-0 items-center justify-between px-3.5 border-b border-sidebar-border/30">
              <SidebarBrandPopover
                onOpenWhatsNew={() => {
                  onSelect("whats-new");
                  if (isMobile) onClose?.();
                }}
              />

              <Button type="button" variant="ghost" size="icon" className="h-7 w-7 rounded-lg text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors" onClick={onClose}>
                {renderIcon("panelLeft", "h-4 w-4")}
                <span className="sr-only">{t("sidebar.hideSidebar")}</span>
              </Button>
            </div>

            {/* Search Input Box */}
            <div className="px-3 pt-2 pb-1">
              <div data-search-box="true" className="flex h-9 items-center gap-2 rounded-xl bg-sidebar-accent/50 px-3 border border-sidebar-border/40 focus-within:border-primary shadow-none transition-all">
                {renderIcon("search", "h-4 w-4 shrink-0 text-muted-foreground")}
                <input
                  ref={searchInputRef}
                  data-sidebar-search="true"
                  type="text"
                  placeholder={isMobile ? t("sidebar.searchShortPlaceholder") : t("sidebar.searchPlaceholder")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full bg-transparent text-[13px] font-medium text-foreground placeholder:text-muted-foreground outline-none"
                />
              </div>
            </div>

            {/* Quick Navigation Items */}
            <div className="px-3 py-2 space-y-0.5 border-b border-sidebar-border/40">
              <button
                type="button"
                onClick={() => {
                  onSelect("home");
                  if (isMobile) onClose?.();
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                  activeNoteId === "home"
                    ? "bg-sidebar-accent text-foreground font-semibold"
                    : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
                }`}
              >
                {renderIcon("home", `h-4 w-4 shrink-0 ${activeNoteId === "home" ? "text-primary" : "text-foreground"}`)}
                <span>{t("sidebar.home")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelect("templates");
                  if (isMobile) onClose?.();
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                  activeNoteId === "templates" ? "bg-sidebar-accent text-foreground font-semibold" : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
                }`}
              >
                {renderIcon("templates", `h-4 w-4 shrink-0 ${activeNoteId === "templates" ? "text-primary" : "text-foreground"}`)}
                <span>{t("sidebar.templates")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelect("luno-ai");
                  if (isMobile) onClose?.();
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                  activeNoteId === "luno-ai"
                    ? "bg-sidebar-accent text-foreground font-semibold"
                    : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
                }`}
              >
                {renderIcon("ai", `h-4 w-4 shrink-0 ${activeNoteId === "luno-ai" ? "text-primary" : "text-foreground"}`)}
                <span>{t("sidebar.lunoAi")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelect("favorites");
                  if (isMobile) onClose?.();
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  activeNoteId === "favorites" ? "bg-sidebar-accent text-foreground font-semibold" : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
                }`}
              >
                {renderIcon("star", `h-4 w-4 shrink-0 ${activeNoteId === "favorites" ? "text-primary" : "text-foreground"}`)}
                <span>{t("sidebar.favorites")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelect("tags");
                  if (isMobile) onClose?.();
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  activeNoteId === "tags" ? "bg-sidebar-accent text-foreground font-semibold" : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
                }`}
              >
                {renderIcon("tag", `h-4 w-4 shrink-0 ${activeNoteId === "tags" ? "text-primary" : "text-foreground"}`)}
                <span>{t("sidebar.tags")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelect("trash");
                  if (isMobile) onClose?.();
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  activeNoteId === "trash"
                    ? "bg-sidebar-accent text-foreground font-semibold"
                    : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
                }`}
              >
                {renderIcon("trash", `h-4 w-4 shrink-0 ${activeNoteId === "trash" ? "text-primary" : "text-foreground"}`)}
                <span>{t("sidebar.trash")}</span>
              </button>
            </div>

            {/* WORKSPACE Header */}
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDropTargetFolderPath("__opened_root__");
              }}
              onDragLeave={() => {
                if (dropTargetFolderPath === "__opened_root__") {
                  setDropTargetFolderPath(null);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handleDropToFolder("__opened_root__");
              }}
              className={`flex items-center justify-between px-3.5 pt-3 pb-1.5 rounded-lg transition-colors ${
                dropTargetFolderPath === "__opened_root__" ? "bg-sidebar-accent/50 text-foreground" : ""
              }`}
            >
              <span className="text-[10px] font-semibold tracking-wider text-foreground uppercase truncate pr-1 leading-none flex items-center h-6 select-none">
                {t("sidebar.workspace")}
              </span>
              <div className="flex items-center gap-1 h-6">
                {/* Sort Dropdown */}
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("sidebar.sort")}
                          className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                        >
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>{t("sidebar.sort")}</TooltipContent>
                  </Tooltip>
                  {sortDropdownMenuContent}
                </DropdownMenu>

                {onOpenFolder && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("sidebar.openFolder")}
                        className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                        onClick={() => void onOpenFolder()}
                      >
                        {renderIcon("folder", "h-3.5 w-3.5")}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t("sidebar.openFolder")}</TooltipContent>
                  </Tooltip>
                )}
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("sidebar.newNote")}
                          className="h-6 w-6 rounded-md text-foreground hover:text-foreground hover:bg-sidebar-accent"
                        >
                          {renderIcon("plus", "h-3.5 w-3.5")}
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>{t("sidebar.newNote")}</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onClick={openCreateFileDialog}>
                      {renderIcon("fileText", "h-4 w-4")}
                      <span>{t("sidebar.createFileAction")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={openCreateFolderDialog}>
                      {renderIcon("folderPlus", "h-4 w-4")}
                      <span>{t("sidebar.createFolderAction")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        if (onOpenWebTab) {
                          onOpenWebTab("https://www.google.com", "Google");
                        }
                        if (isMobile) onClose?.();
                      }}
                    >
                      <Globe className="h-4 w-4" />
                      <span>{t("sidebar.newWebPage")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        onSelect("relations");
                        if (isMobile) onClose?.();
                      }}
                    >
                      {renderIcon("relations", "h-4 w-4")}
                      <span>{t("sidebar.newRelations")}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            {/* Tree Content */}
            {filtered.length === 0 && (query || !hasTreeView) ? (
              <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pb-4 flex flex-col">
                <EmptyState
                  variant="compact"
                  icon={query ? <Search /> : <FileText />}
                  title={query ? t("sidebar.noResults") : t("sidebar.noNotes")}
                />
              </div>
            ) : hasTreeView && !query ? (
              renderWorkspaceTree()
            ) : (
              <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pb-4">
                {filtered.map((note) => renderNote(note))}
              </div>
            )}

            {/* Sidebar Footer */}
            <div className="border-t border-sidebar-border/60 px-3 py-2 flex items-center justify-between shrink-0 bg-sidebar/80 backdrop-blur-sm">
              <div className="flex items-center gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("common.settings")}
                      className="h-7 w-7 rounded-lg text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors"
                      onClick={onOpenSettings}
                    >
                      {renderIcon("settings", "h-4 w-4")}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("common.settings")}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("sidebar.help")}
                      className="h-7 w-7 rounded-lg text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                      onClick={onOpenHelp}
                    >
                      {renderIcon("helpCircle", "h-4 w-4")}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("sidebar.help")}</TooltipContent>
                </Tooltip>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("sidebar.toggleTheme")}
                    className="h-7 w-7 rounded-lg text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors"
                    onClick={() => updateSetting("colorScheme", settings.colorScheme === "dark" ? "light" : "dark")}
                  >
                    {settings.colorScheme === "dark" ? renderIcon("sun", "h-4 w-4") : renderIcon("moon", "h-4 w-4")}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("sidebar.toggleTheme")}</TooltipContent>
              </Tooltip>
            </div>
          </div>
        )}

      <Dialog open={createFileDialogOpen} onOpenChange={setCreateFileDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("sidebar.createFileTitle")}</DialogTitle>
            <DialogDescription>{t("sidebar.createFileDescription")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <label htmlFor="create-file-name" className="mb-1.5 block text-[13px] font-medium text-foreground">
                {t("sidebar.fileNameLabel")}
              </label>
              <input
                id="create-file-name"
                type="text"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value.replace(/[\\/:*?"<>|]/g, "_"))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCreateFromDialog();
                  }
                }}
                placeholder={
                  settings.newFilePattern === "date"
                    ? `Note_${formatDateForFileName(new Date(), settings.dateFormat)}`
                    : settings.newFilePattern === "daily"
                    ? `Daily-${formatDateForFileName(new Date(), settings.dateFormat)}`
                    : "Untitled"
                }
                className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="new-file-ext" className="mb-1.5 block text-[13px] font-medium text-foreground">
                {t("sidebar.fileTypeLabel")}
              </label>
              <Select value={newFileExt} onValueChange={(v) => setNewFileExt(v as "txt" | "md" | "html" | "css" | "js" | "canvas")}>
                <SelectTrigger id="new-file-ext" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="txt">{t("sidebar.fileTypeTxt")}</SelectItem>
                  <SelectItem value="md">{t("sidebar.fileTypeMd")}</SelectItem>
                  <SelectItem value="html">{t("sidebar.fileTypeHtml")}</SelectItem>
                  <SelectItem value="css">{t("sidebar.fileTypeCss")}</SelectItem>
                  <SelectItem value="js">{t("sidebar.fileTypeJs")}</SelectItem>
                  <SelectItem value="canvas">{t("sidebar.fileTypeCanvas")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateFileDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="button" onClick={handleCreateFromDialog}>
              {t("sidebar.createFileAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={createFolderDialogOpen} onOpenChange={setCreateFolderDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("sidebar.createFolderTitle")}</DialogTitle>
            <DialogDescription>{t("sidebar.createFolderDescription")}</DialogDescription>
          </DialogHeader>

          <div className="py-1">
            <label htmlFor="new-folder-name" className="mb-1.5 block text-[13px] font-medium text-foreground">
              {t("sidebar.folderNameLabel")}
            </label>
            <input
              id="new-folder-name"
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value.replace(/[\\/:*?"<>|]/g, "_"))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleCreateFolderFromDialog();
                }
              }}
              placeholder="Untitled"
              className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateFolderDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="button" onClick={handleCreateFolderFromDialog}>
              {t("sidebar.createFolderAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renameFileDialogOpen} onOpenChange={setRenameFileDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("sidebar.renameFileTitle")}</DialogTitle>
            <DialogDescription>{t("sidebar.renameFileDescription")}</DialogDescription>
          </DialogHeader>

          <div className="py-1">
            <label htmlFor="rename-file-name" className="mb-1.5 block text-[13px] font-medium text-foreground">
              {t("sidebar.fileNameLabel")}
            </label>
            <input
              id="rename-file-name"
              type="text"
              value={renameFileName}
              onChange={(e) => setRenameFileName(e.target.value.replace(/[\\/:*?"<>|]/g, "_"))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleRenameFileFromDialog();
                }
              }}
              className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
            />
            {isRenameFileDuplicate && (
              <p className="mt-1.5 text-xs text-destructive">
                {t("sidebar.fileNameExistsError", { name: renameFileSafeCandidate })}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRenameFileDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="button" onClick={handleRenameFileFromDialog} disabled={!renameFileSafeCandidate || isRenameFileDuplicate}>
              {t("sidebar.renameAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renameFolderDialogOpen} onOpenChange={setRenameFolderDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("sidebar.renameFolderTitle")}</DialogTitle>
            <DialogDescription>{t("sidebar.renameFolderDescription")}</DialogDescription>
          </DialogHeader>

          <div className="py-1">
            <label htmlFor="rename-folder-name" className="mb-1.5 block text-[13px] font-medium text-foreground">
              {t("sidebar.folderNameLabel")}
            </label>
            <input
              id="rename-folder-name"
              type="text"
              value={renameFolderName}
              onChange={(e) => setRenameFolderName(e.target.value.replace(/[\\/:*?"<>|]/g, "_"))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleRenameFolderFromDialog();
                }
              }}
              className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
            />
            {isRenameFolderDuplicate && (
              <p className="mt-1.5 text-xs text-destructive">
                {t("sidebar.folderNameExistsError", { name: renameFolderSafeCandidate })}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRenameFolderDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="button" onClick={handleRenameFolderFromDialog} disabled={!renameFolderSafeCandidate || isRenameFolderDuplicate}>
              {t("sidebar.renameAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    {/* Note delete confirmation dialog */}
    <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("sidebar.deleteFileAction")}</AlertDialogTitle>
          <AlertDialogDescription>
            {deleteConfirmTargets.length === 1
              ? t("editor.moveSingleFileToTrashConfirm", {
                  name: getNoteDisplayName(deleteConfirmTargets[0], settings?.showFileExtensions === true, t("editor.untitled")),
                })
              : (t("sidebar.areYouSureYouWant", { v0: deleteConfirmTargets.length }))}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={handleDeleteConfirmed}
          >
            {t("sidebar.deleteFileAction")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    {/* Folder delete confirmation dialog */}
    <AlertDialog open={deleteFolderConfirmOpen} onOpenChange={setDeleteFolderConfirmOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("sidebar.deleteFolderAction")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("sidebar.areYouSureYouWant2", { v0: deleteFolderTargetPath ? deleteFolderTargetPath.split("/").pop() : "" })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={handleDeleteFolderConfirmed}
          >
            {t("sidebar.deleteFolderAction")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    {/* Trash Empty confirmation dialog */}
    <AlertDialog open={emptyTrashDialogOpen} onOpenChange={setEmptyTrashDialogOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("trash.emptyTrashConfirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("trash.emptyTrashConfirmDesc", { count: currentTrashList.length })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => {
              emptyTrash();
              setEmptyTrashDialogOpen(false);
              setSelectedTrashIds([]);
            }}
          >
            {t("trash.emptyTrash")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    {/* Trash Delete Permanently confirmation dialog */}
    <AlertDialog open={deletePermanentDialogOpen} onOpenChange={setDeletePermanentDialogOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("trash.deleteConfirmTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {pendingDeleteTrashIds.length === 1
              ? (() => {
                  const note = currentTrashList.find((n) => n.id === pendingDeleteTrashIds[0]);
                  const name = getNoteDisplayName(note, settings?.showFileExtensions === true);
                  return name
                    ? (t("trash.deleteConfirmDesc", { file: name }))
                    : (t("trash.thisFileWillBePermanently"));
                })()
              : (t("trash.deleteBatchConfirmDesc", { count: pendingDeleteTrashIds.length }))}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={handleConfirmPermanentDeleteTrash}
          >
            {t("trash.deletePermanently")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    {/* Custom Icon Picker Dialog */}
    {iconPickerTarget && (
      <Suspense fallback={null}>
        <IconPickerDialog
          open={Boolean(iconPickerTarget)}
          onOpenChange={(open) => {
            if (!open) setIconPickerTarget(null);
          }}
          title={
            iconPickerTarget?.type === "folder"
              ? (t("sidebar.changeFolderIcon"))
              : (t("sidebar.changeNoteIcon"))
          }
          initialIcon={
            iconPickerTarget?.type === "folder"
              ? settings.folderIcons?.[iconPickerTarget.path]?.icon
              : iconPickerTarget?.type === "note"
              ? (iconPickerTarget.note.icon || (iconPickerTarget.note.fileName ? settings.fileIcons?.[iconPickerTarget.note.folderPath ? `${iconPickerTarget.note.folderPath}/${iconPickerTarget.note.fileName}` : iconPickerTarget.note.fileName]?.icon : undefined))
              : undefined
          }
          initialColor={
            iconPickerTarget?.type === "folder"
              ? settings.folderIcons?.[iconPickerTarget.path]?.color
              : iconPickerTarget?.type === "note"
              ? (iconPickerTarget.note.iconColor || (iconPickerTarget.note.fileName ? settings.fileIcons?.[iconPickerTarget.note.folderPath ? `${iconPickerTarget.note.folderPath}/${iconPickerTarget.note.fileName}` : iconPickerTarget.note.fileName]?.color : undefined))
              : undefined
          }
          onSelectIcon={(icon, color) => {
            if (!iconPickerTarget) return;
            if (iconPickerTarget.type === "folder") {
              setFolderIcon(iconPickerTarget.path, icon, color);
            } else if (iconPickerTarget.type === "note") {
              const note = iconPickerTarget.note;
              const relPath = note.fileName ? (note.folderPath ? `${note.folderPath}/${note.fileName}` : note.fileName) : "";
              if (relPath) {
                setFileIcon(relPath, icon, color);
              }
              onUpdateNote?.(note.id, { icon, iconColor: color });
            }
            setIconPickerTarget(null);
          }}
          onRemoveIcon={() => {
            if (!iconPickerTarget) return;
            if (iconPickerTarget.type === "folder") {
              removeFolderIcon(iconPickerTarget.path);
            } else if (iconPickerTarget.type === "note") {
              const note = iconPickerTarget.note;
              const relPath = note.fileName ? (note.folderPath ? `${note.folderPath}/${note.fileName}` : note.fileName) : "";
              if (relPath) {
                removeFileIcon(relPath);
              }
              onUpdateNote?.(note.id, { icon: undefined, iconColor: undefined });
            }
            setIconPickerTarget(null);
          }}
        />
      </Suspense>
    )}
      {!isMobile && sidebarOpen && (
        <SplitResizer
          align="right"
          width={6}
          className="group absolute inset-y-0 right-0 z-20 focus:outline-none"
          ariaLabel={t("sidebar.resizeSidebar")}
          ariaValueMin={MIN_SIDEBAR_WIDTH}
          ariaValueMax={getMaxSidebarWidth()}
          ariaValueNow={explorerWidth}
          onResizeStart={() => {
            dragStartWidthRef.current = explorerWidth;
            resizingWidthRef.current = explorerWidth;
            setResizingWidth(explorerWidth);
            setIsResizing(true);
          }}
          onResize={(_delta, totalDelta) => {
            const nextWidth = clampSidebarWidth(
              dragStartWidthRef.current + totalDelta,
              getMaxSidebarWidth()
            );
            resizingWidthRef.current = nextWidth;
            setResizingWidth(nextWidth);
          }}
          onResizeEnd={() => {
            const finalWidth = resizingWidthRef.current;
            setIsResizing(false);
            resizingWidthRef.current = null;
            setResizingWidth(null);
            if (finalWidth !== null && finalWidth !== dragStartWidthRef.current) {
              updateSetting("sidebarWidth", finalWidth);
            }
          }}
          onDoubleClick={() => {
            setIsResizing(false);
            resizingWidthRef.current = null;
            setResizingWidth(null);
            updateSetting("sidebarWidth", DEFAULT_SIDEBAR_WIDTH);
          }}
          onKeyResize={(delta) => {
            const nextWidth = clampSidebarWidth(explorerWidth + delta, getMaxSidebarWidth());
            if (nextWidth !== explorerWidth) {
              updateSetting("sidebarWidth", nextWidth);
            }
          }}
        />
      )}
      </aside>
  );
}

function areSidebarPropsEqual(prevProps: SidebarProps, nextProps: SidebarProps): boolean {
  if (prevProps.sidebarOpen !== nextProps.sidebarOpen) return false;
  if (prevProps.sidebarWidth !== nextProps.sidebarWidth) return false;
  if (prevProps.activeNoteId !== nextProps.activeNoteId) return false;
  if (prevProps.openedFolderName !== nextProps.openedFolderName) return false;
  if (prevProps.pendingReconnectFolder !== nextProps.pendingReconnectFolder) return false;
  if (prevProps.isMobile !== nextProps.isMobile) return false;
  if (prevProps.isCloudWorkspace !== nextProps.isCloudWorkspace) return false;
  if (prevProps.isLoadingWorkspace !== nextProps.isLoadingWorkspace) return false;
  if (prevProps.canPaste !== nextProps.canPaste) return false;
  if (prevProps.trashCount !== nextProps.trashCount) return false;
  if (prevProps.trashedNotes !== nextProps.trashedNotes) return false;
  if (prevProps.onSelect !== nextProps.onSelect) return false;
  if (prevProps.sharingFolderPath !== nextProps.sharingFolderPath) return false;
  if (prevProps.sharingNoteId !== nextProps.sharingNoteId) return false;
  if (prevProps.onShareFolder !== nextProps.onShareFolder) return false;
  if (prevProps.onShareFile !== nextProps.onShareFile) return false;
  if (!areSharedStatesEqual(prevProps.sharedState, nextProps.sharedState)) return false;

  const prevFp = prevProps.folderPaths;
  const nextFp = nextProps.folderPaths;
  if (prevFp !== nextFp) {
    if (!prevFp || !nextFp || prevFp.length !== nextFp.length) return false;
    for (let i = 0; i < prevFp.length; i++) {
      if (prevFp[i] !== nextFp[i]) return false;
    }
  }

  const prevNotes = prevProps.notes;
  const nextNotes = nextProps.notes;
  if (prevNotes === nextNotes) return true;
  if (!prevNotes || !nextNotes || prevNotes.length !== nextNotes.length) return false;

  for (let i = 0; i < prevNotes.length; i++) {
    const p = prevNotes[i];
    const n = nextNotes[i];
    if (
      p.id !== n.id ||
      p.fileName !== n.fileName ||
      p.title !== n.title ||
      p.folderPath !== n.folderPath ||
      p.fileType !== n.fileType ||
      p.isFavorite !== n.isFavorite ||
      p.isShared !== n.isShared ||
      p.driveShareLink !== n.driveShareLink ||
      p.isLocked !== n.isLocked ||
      p.isDecrypted !== n.isDecrypted ||
      p.icon !== n.icon ||
      p.iconColor !== n.iconColor ||
      p.fileSize !== n.fileSize ||
      p.updatedAt !== n.updatedAt ||
      (p.tags?.length || 0) !== (n.tags?.length || 0) ||
      (p.tags && n.tags && p.tags.some((t, idx) => t !== n.tags![idx]))
    ) {
      return false;
    }
  }

  return true;
}

export default React.memo(SidebarComponent, areSidebarPropsEqual);
