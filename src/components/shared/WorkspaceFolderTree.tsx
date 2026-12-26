import React, { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, FileText, Plus, Search, X } from "@/components/shared/AppIcon";
import { EmptyState } from "@/components/shared/EmptyState";
import { NoteFormatIndicator } from "@/components/shared/NoteFormatIndicator";
import { NoteIcon as SharedNoteIcon } from "@/components/shared/NoteIcon";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import type { Note } from "@/hooks/useNotes";
import { formatDisplayFileName } from "@/lib/fileIconUtils";
import { getToolbarIcon, renderCustomIcon } from "@/lib/iconPacks";
import { isVirtualTab } from "@/lib/systemTabs";
import { isWorkspaceVisibleNote } from "@/lib/workspaceVisibility";

const OPEN_FOLDERS_STORAGE_PREFIX = "luno_open_folders_";
const LAST_WORKSPACE_STORAGE_KEY = "luno_last_workspace_name";

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
}

export function getInitialOpenFolders(openedFolderName?: string | null): Set<string> {
  const storage = getSafeLocalStorage();
  const currentWs =
    openedFolderName ||
    storage?.getItem(LAST_WORKSPACE_STORAGE_KEY) ||
    "default";
  try {
    if (storage) {
      const raw = storage.getItem(OPEN_FOLDERS_STORAGE_PREFIX + currentWs);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length > 0) {
          return new Set(arr);
        }
      }
    }
  } catch {
    // Ignore malformed JSON
  }
  return new Set(["__opened_root__"]);
}

export function useWorkspaceOpenFolders(openedFolderName?: string | null) {
  const [openFolders, setOpenFolders] = useState<Set<string>>(() =>
    getInitialOpenFolders(openedFolderName)
  );

  useEffect(() => {
    setOpenFolders(getInitialOpenFolders(openedFolderName));
  }, [openedFolderName]);

  useEffect(() => {
    const currentWs =
      openedFolderName ||
      getSafeLocalStorage()?.getItem(LAST_WORKSPACE_STORAGE_KEY) ||
      "default";

    const handleFoldersChanged = (e: Event) => {
      const customEvent = e as CustomEvent<{ workspace?: string; openFolders?: string[] }>;
      if (customEvent.detail?.workspace === currentWs && Array.isArray(customEvent.detail?.openFolders)) {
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

  const toggleFolder = (path: string) => {
    setOpenFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);

      try {
        const storage = getSafeLocalStorage();
        if (storage) {
          const currentWs =
            openedFolderName ||
            storage.getItem(LAST_WORKSPACE_STORAGE_KEY) ||
            "default";
          const serialized = JSON.stringify(Array.from(next));
          storage.setItem(OPEN_FOLDERS_STORAGE_PREFIX + currentWs, serialized);
          window.dispatchEvent(
            new CustomEvent("luno:open-folders-changed", {
              detail: { workspace: currentWs, openFolders: Array.from(next) },
            })
          );
        }
      } catch {
        // Ignore storage write errors
      }

      return next;
    });
  };

  return { openFolders, toggleFolder };
}

export interface GenericWorkspaceFolderNode<T> {
  name: string;
  path: string;
  children: GenericWorkspaceFolderNode<T>[];
  items: T[];
}

export function buildGenericFolderTree<T>(
  items: T[],
  getFolderPath: (item: T) => string
): GenericWorkspaceFolderNode<T> {
  const root: GenericWorkspaceFolderNode<T> = { name: "", path: "", children: [], items: [] };
  const folderMap = new Map<string, GenericWorkspaceFolderNode<T>>();
  folderMap.set("", root);

  const getOrCreateFolder = (rawPath: string): GenericWorkspaceFolderNode<T> => {
    const normalized = rawPath.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    if (!normalized) return root;
    if (folderMap.has(normalized)) return folderMap.get(normalized)!;
    const lastSlash = normalized.lastIndexOf("/");
    const name = lastSlash === -1 ? normalized : normalized.slice(lastSlash + 1);
    const parentPath = lastSlash === -1 ? "" : normalized.slice(0, lastSlash);
    const parent = getOrCreateFolder(parentPath);
    const node: GenericWorkspaceFolderNode<T> = { name, path: normalized, children: [], items: [] };
    parent.children.push(node);
    folderMap.set(normalized, node);
    return node;
  };

  for (const item of items) {
    getOrCreateFolder(getFolderPath(item)).items.push(item);
  }

  return root;
}

export function WorkspaceNoteIcon({
  note,
  className = "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors",
}: {
  note: Note;
  className?: string;
}) {
  return <SharedNoteIcon note={note} className={className} colorClassName="" />;
}

export function WorkspaceFolderIcon({
  path,
  isOpen,
  className = "h-3.5 w-3.5 text-primary shrink-0",
}: {
  path: string;
  isOpen: boolean;
  className?: string;
}) {
  const appSettings = useAppSettingsSafe();
  const settings = appSettings?.settings;
  if (settings?.showFileIcons === false) {
    return null;
  }
  const customFolderIcon = settings?.folderIcons?.[path];

  if (customFolderIcon) {
    const custom = renderCustomIcon(customFolderIcon.icon, className, { color: customFolderIcon.color });
    if (custom) return <span className="inline-flex items-center justify-center shrink-0">{custom}</span>;
  }

  const FolderOpenIcon = getToolbarIcon("folderOpen", settings?.iconPack);
  const FolderIcon = getToolbarIcon("folder", settings?.iconPack);
  return isOpen ? <FolderOpenIcon className={className} /> : <FolderIcon className={className} />;
}

export interface WorkspacePickerSearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  className?: string;
}

/**
 * Unified Luno AI-style search box for workspace file/note attachment pickers.
 */
export function WorkspacePickerSearchBox({
  value,
  onChange,
  placeholder,
  autoFocus,
  onKeyDown,
  className = "",
}: WorkspacePickerSearchBoxProps) {
  const { t } = useTranslation();

  return (
    <div
      data-search-box="true"
      className={`flex h-9 items-center gap-2 rounded-xl bg-muted/50 px-3 border border-border/50 focus-within:border-primary focus-within:ring-0 shadow-none transition-all min-w-0 ${className}`}
    >
      <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="w-full min-w-0 bg-transparent text-[13px] font-medium text-foreground placeholder:text-muted-foreground outline-none"
      />
      {value && (
        <button
          type="button"
          aria-label={t("webViewer.clear")}
          onClick={() => onChange("")}
          className="shrink-0 text-muted-foreground hover:text-foreground transition-colors p-0.5 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export interface WorkspaceFolderTreeProps {
  notes: Note[];
  searchQuery?: string;
  activeNoteId?: string | null;
  selectedNoteId?: string | null;
  attachedFileNames?: string[];
  excludeNoteIds?: string[];
  onSelectNote: (note: Note) => void;
  actionType: "insert" | "attach" | "select";
  openedFolderName?: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
}

/**
 * Shared Luno AI-style workspace folder tree for attaching, inserting, or selecting workspace files.
 */
export function WorkspaceFolderTree({
  notes,
  searchQuery = "",
  selectedNoteId,
  attachedFileNames = [],
  excludeNoteIds,
  onSelectNote,
  actionType,
  openedFolderName,
  emptyTitle,
  emptyDescription,
}: WorkspaceFolderTreeProps) {
  const { t } = useTranslation();
  const appSettings = useAppSettingsSafe();
  const settings = appSettings?.settings;

  const excludedIdSet = useMemo(
    () => (excludeNoteIds && excludeNoteIds.length > 0 ? new Set(excludeNoteIds) : null),
    [excludeNoteIds]
  );

  const workspaceNotes = useMemo(
    () =>
      notes.filter((n) => {
        if (n.id === "luno-ai" || n.id === "settings" || isVirtualTab(n)) return false;
        if (!isWorkspaceVisibleNote(n)) return false;
        if (excludedIdSet?.has(n.id)) return false;
        return Boolean(n.fileName || n.title);
      }),
    [notes, excludedIdSet]
  );

  const tree = useMemo(
    () => buildGenericFolderTree(workspaceNotes, (n) => n.folderPath || ""),
    [workspaceNotes]
  );

  const { openFolders, toggleFolder } = useWorkspaceOpenFolders(openedFolderName);

  const resolvedEmptyTitle = emptyTitle || t("lunoAi.noWorkspaceNotes");

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    const filteredNotes = workspaceNotes.filter((n) => {
      const name = (n.fileName || n.title || "").toLowerCase();
      const path = (n.folderPath || "").toLowerCase();
      return name.includes(q) || path.includes(q);
    });

    if (filteredNotes.length === 0) {
      return (
        <EmptyState
          variant="compact"
          icon={<FileText />}
          title={resolvedEmptyTitle}
          description={emptyDescription}
          className="min-h-[120px]"
        />
      );
    }

    return (
      <div className="space-y-0.5 luno-section-enter">
        {filteredNotes.map((note) => {
          const fileName = note.fileName || note.title || "Untitled.md";
          const displayFileName = formatDisplayFileName(fileName, settings?.showFileExtensions === true);
          const isAttached = attachedFileNames.includes(fileName);
          const isSelected = actionType === "select" && selectedNoteId === note.id;

          return (
            <button
              key={note.id}
              type="button"
              disabled={actionType === "attach" && isAttached}
              onClick={() => onSelectNote(note)}
              className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors rounded-lg group my-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                actionType === "attach" && isAttached
                  ? "bg-muted/50 opacity-60 cursor-not-allowed"
                  : isSelected
                    ? "bg-primary/10 text-primary font-semibold cursor-pointer"
                    : "text-foreground/80 hover:bg-muted/70 hover:text-foreground cursor-pointer"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <WorkspaceNoteIcon note={note} className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors" />
                <div className="flex flex-col min-w-0 flex-1">
                  <span className={`truncate text-xs font-medium ${isSelected ? "text-primary" : "text-foreground"}`}>
                    {displayFileName}
                  </span>
                  {note.folderPath && (
                    <span className="text-[10px] text-muted-foreground truncate">{note.folderPath}</span>
                  )}
                </div>
                <NoteFormatIndicator note={note} showTooltip={false} />
              </div>
              {actionType === "attach" && (
                isAttached ? (
                  <span className="text-[10px] text-primary font-medium shrink-0">Attached</span>
                ) : (
                  <Plus className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                )
              )}
              {actionType === "select" && isSelected && (
                <Check className="h-3.5 w-3.5 text-primary shrink-0 luno-check-pop" />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  const renderFile = (note: Note, depth: number) => {
    const fileName = note.fileName || note.title || "Untitled.md";
    const displayFileName = formatDisplayFileName(fileName, settings?.showFileExtensions === true);
    const isAttached = attachedFileNames.includes(fileName);
    const isSelected = actionType === "select" && selectedNoteId === note.id;

    return (
      <button
        key={note.id}
        type="button"
        disabled={actionType === "attach" && isAttached}
        onClick={() => onSelectNote(note)}
        className={`w-full flex items-center justify-between px-3 py-1.5 text-left text-xs transition-colors rounded-lg group my-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          actionType === "attach" && isAttached
            ? "bg-muted/50 opacity-60 cursor-not-allowed"
            : isSelected
              ? "bg-primary/10 text-primary font-semibold cursor-pointer"
              : "text-foreground/80 hover:bg-muted/70 hover:text-foreground cursor-pointer"
        }`}
        style={{ paddingLeft: `${12 + depth * 14}px` }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <WorkspaceNoteIcon note={note} className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors" />
          <span className={`truncate text-xs font-medium ${isSelected ? "text-primary" : "text-foreground"}`}>
            {displayFileName}
          </span>
          <NoteFormatIndicator note={note} showTooltip={false} />
        </div>
        {actionType === "attach" && (
          isAttached ? (
            <span className="text-[10px] text-primary font-medium shrink-0">Attached</span>
          ) : (
            <Plus className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
          )
        )}
        {actionType === "select" && isSelected && (
          <Check className="h-3.5 w-3.5 text-primary shrink-0 luno-check-pop" />
        )}
      </button>
    );
  };

  const renderNode = (node: GenericWorkspaceFolderNode<Note>, depth = 0): React.ReactNode => {
    if (node.path === "" && !node.name) {
      return (
        <div key="root-node" className="space-y-0.5">
          {node.items.map((note) => renderFile(note, depth))}
          {node.children.map((child) => renderNode(child, depth))}
        </div>
      );
    }

    const isOpen = openFolders.has(node.path);

    return (
      <div key={node.path} className="space-y-0.5">
        <button
          type="button"
          onClick={() => toggleFolder(node.path)}
          className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-xs font-semibold text-foreground hover:bg-sidebar-accent/40 rounded-lg transition-colors cursor-pointer group my-0.5"
          style={{ paddingLeft: `${12 + depth * 14}px` }}
        >
          <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ${isOpen ? "rotate-90 text-foreground" : ""}`} />
          <WorkspaceFolderIcon path={node.path} isOpen={isOpen} />
          <span className="truncate flex-1 font-semibold text-xs text-foreground">{node.name}</span>
          <span className="text-[10px] text-muted-foreground/70 shrink-0 font-normal">
            {node.items.length + node.children.length}
          </span>
        </button>

        {isOpen && (
          <div className="relative space-y-0.5 luno-tree-reveal">
            {settings?.showGuideLines && (
              <div
                className="absolute top-0 bottom-0 border-l border-border/50 dark:border-border/40 pointer-events-none z-10"
                style={{ left: `${18 + depth * 14}px` }}
              />
            )}
            {node.items.map((note) => renderFile(note, depth + 1))}
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  if (workspaceNotes.length === 0) {
    return (
      <EmptyState
        variant="compact"
        icon={<FileText />}
        title={resolvedEmptyTitle}
        description={emptyDescription}
        className="min-h-[120px]"
      />
    );
  }

  return <div className="space-y-0.5">{renderNode(tree)}</div>;
}
