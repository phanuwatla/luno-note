import React, { useState, useMemo, useEffect } from "react";
import { ChevronRight, ChevronDown, Home, Folder, FolderOpen, FileText, FileImage, FileCode, File, FolderArchive, CheckCircle2, Share2, Bell, History, MoreHorizontal, MoreVertical, Cloud, Globe, Star } from "@/components/shared/AppIcon";
import { GoogleDriveIcon } from "@/components/icons/GoogleDriveIcon";
import type { Note } from "@/hooks/useNotes";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon, renderCustomIcon, IconPack } from "@/lib/iconPacks";
import { getDefaultFileIconKey, getNoteDisplayName } from "@/lib/fileIconUtils";
import { NoteIcon as SharedNoteIcon } from "@/components/shared/NoteIcon";
import { NoteFormatIndicator } from "@/components/shared/NoteFormatIndicator";
import { NoteSharedIndicator } from "@/components/shared/NoteSharedIndicator";
import { ROOT_SHARED_FOLDER_KEY, areSharedStatesEqual, type WorkspaceSharedState } from "@/lib/workspaceSharedItems";
import { LunoLogoIcon } from "@/components/icons/LunoLogoIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";

interface BreadcrumbProps {
  note: Note | null;
  rootFolderName: string | null;
  notes?: Note[];
  onSelectNote?: (id: string) => void;
  onOpenRightPanel?: () => void;
  paneId?: string;
  isCloudWorkspace?: boolean;
  sharedState?: WorkspaceSharedState;
}

interface SegmentItem {
  label: string;
  path: string;
}

interface TreeNode {
  name: string;
  path: string;
  notes: Note[];
  children: TreeNode[];
}

function NoteIcon({ note, active = false }: { note: Note; active?: boolean }) {
  return <SharedNoteIcon note={note} className="h-3.5 w-3.5" active={active} />;
}

function getFileIcon(fileName?: string, fileType?: Note["fileType"], active = false, pack: IconPack = "lucide") {
  const cls = `h-3.5 w-3.5 shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`;
  if (fileType === "web-viewer") return <Globe className={cls} iconPack={pack} />;
  if (fileType === "whats-new") {
    return <LunoLogoIcon aria-label="Luno" className="h-3.5 w-3.5 select-none shrink-0" />;
  }
  const defaultKey = getDefaultFileIconKey(fileName, fileType);
  const IconComp = getToolbarIcon(defaultKey, pack);
  return <IconComp className={cls} />;
}

function buildTreeFromNotes(notes: Note[], baseFolderPath: string): TreeNode {
  const normBase = baseFolderPath.trim();

  const relevantNotes = notes.filter((n) => {
    const p = (n.folderPath || "").trim();
    if (normBase === "") return true;
    return p === normBase || p.startsWith(normBase + "/");
  });

  const rootNode: TreeNode = {
    name: normBase ? normBase.split("/").pop() || "" : "",
    path: normBase,
    notes: [],
    children: [],
  };

  const folderMap = new Map<string, TreeNode>();
  folderMap.set(normBase, rootNode);

  relevantNotes.forEach((note) => {
    const nPath = (note.folderPath || "").trim();
    let relPath = nPath;
    if (normBase !== "") {
      if (nPath === normBase) relPath = "";
      else if (nPath.startsWith(normBase + "/")) relPath = nPath.slice(normBase.length + 1);
      else return;
    }

    if (!relPath) {
      rootNode.notes.push(note);
    } else {
      const parts = relPath.split("/").filter(Boolean);
      let currentPath = normBase;
      let parentNode = rootNode;

      for (let i = 0; i < parts.length; i++) {
        const seg = parts[i];
        currentPath = currentPath ? `${currentPath}/${seg}` : seg;
        let folderNode = folderMap.get(currentPath);
        if (!folderNode) {
          folderNode = { name: seg, path: currentPath, notes: [], children: [] };
          folderMap.set(currentPath, folderNode);
          parentNode.children.push(folderNode);
        }
        parentNode = folderNode;
      }
      parentNode.notes.push(note);
    }
  });

  const sortTree = (node: TreeNode) => {
    node.children.sort((a, b) => a.name.localeCompare(b.name));
    node.notes.sort((a, b) => (a.fileName || a.title || "").localeCompare(b.fileName || b.title || ""));
    node.children.forEach(sortTree);
  };
  sortTree(rootNode);

  return rootNode;
}

function BreadcrumbTreeView({
  notes,
  baseFolderPath,
  activeNoteId,
  onSelectNote,
  sharedState,
  rootFolderName,
}: {
  notes: Note[];
  baseFolderPath: string;
  activeNoteId?: string | null;
  onSelectNote?: (id: string) => void;
  sharedState?: WorkspaceSharedState;
  rootFolderName?: string | null;
}) {
  const { settings } = useAppSettings();
  const { t } = useTranslation();
  const tree = useMemo(() => buildTreeFromNotes(notes, baseFolderPath), [notes, baseFolderPath]);

  // Subfolders start collapsed by default
  const [openFolders, setOpenFolders] = useState<Set<string>>(() => new Set());

  const toggleFolder = (path: string) => {
    setOpenFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const renderNoteItem = (note: Note, depth: number) => {
    const fileName = getNoteDisplayName(note, settings.showFileExtensions === true, t("editor.untitled"));
    const isActive = activeNoteId === note.id;

    return (
      <button
        key={note.id}
        type="button"
        onClick={() => {
          onSelectNote?.(note.id);
        }}
        className={`relative flex w-full items-center gap-1.5 px-3 ${
          settings.sidebarDensity === "compact" ? "py-1 text-xs" : "py-1.5 text-[13px]"
        } text-left transition-colors rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none cursor-pointer ${
          isActive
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
        <span className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <NoteIcon note={note} active={isActive} />
        <span className={`truncate flex-1 ${isActive ? "font-semibold text-primary" : "font-normal"}`}>{fileName}</span>
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <NoteSharedIndicator
            note={note}
            sharedState={sharedState}
            rootFolderName={rootFolderName}
            tooltipSide="bottom"
            className="h-3 w-3"
          />
          <NoteFormatIndicator note={note} active={isActive} tooltipSide="bottom" />
          {note.isFavorite && <Star className="h-3 w-3 text-amber-500 fill-amber-500 shrink-0" />}
        </div>
      </button>
    );
  };

  const renderFolderItem = (node: TreeNode, depth: number): React.ReactNode => {
    const isOpen = openFolders.has(node.path);
    const hasContent = node.notes.length > 0 || node.children.length > 0;
    const totalCount = node.notes.length + node.children.length;
    const pack = settings.iconPack;
    const ChevDown = getToolbarIcon("chevronDown", pack);
    const ChevRight = getToolbarIcon("chevronRight", pack);
    const FolderOpenIcon = getToolbarIcon("folderOpen", pack);
    const FolderIcon = getToolbarIcon("folder", pack);
    const customFolderIcon = settings.folderIcons?.[node.path];

    return (
      <div key={node.path} className="group/tree-item relative w-full">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFolder(node.path);
          }}
          className={`relative flex w-full items-center gap-1.5 px-3 ${
            settings.sidebarDensity === "compact" ? "py-1 text-xs" : "py-1.5 text-[13px]"
          } font-medium text-left transition-colors rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none cursor-pointer text-foreground font-semibold hover:text-foreground hover:bg-sidebar-accent/40`}
          style={{ paddingLeft: `${12 + depth * 14}px` }}
        >
          {settings.showGuideLines && Array.from({ length: depth }).map((_, i) => (
            <span
              key={i}
              className="absolute top-0 bottom-0 w-[1px] bg-sidebar-border/40 group-hover/tree-item:bg-sidebar-border/80 transition-colors pointer-events-none z-10"
              style={{ left: `${18 + i * 14}px` }}
            />
          ))}
          <ChevRight className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`} />
          {settings.showFileIcons !== false && (
            customFolderIcon ? (
              renderCustomIcon(customFolderIcon.icon, "h-3.5 w-3.5 shrink-0", { color: customFolderIcon.color })
            ) : isOpen ? (
              <FolderOpenIcon className="h-3.5 w-3.5 shrink-0 text-primary/80" />
            ) : (
              <FolderIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )
          )}
          <span className="truncate flex-1 text-left font-semibold text-foreground/90">{node.name}</span>
          <div className="ml-auto flex items-center gap-1.5 shrink-0">
            <NoteSharedIndicator
              folderPath={node.path}
              sharedState={sharedState}
              rootFolderName={rootFolderName}
              tooltipSide="bottom"
              className="h-3 w-3"
            />
            {hasContent && (
              <span className="shrink-0 text-[10px] opacity-75">{totalCount}</span>
            )}
          </div>
        </button>
        {isOpen && (
          <div className="relative w-full luno-tree-reveal">
            <div className="w-full">
              {node.notes.map((n) => renderNoteItem(n, depth + 1))}
              {node.children.map((child) => renderFolderItem(child, depth + 1))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const isEmpty = tree.notes.length === 0 && tree.children.length === 0;

  if (isEmpty) {
    return (
      <div className="flex items-center justify-center px-3 py-4 text-center text-xs text-muted-foreground opacity-85 select-none">
        {t("sidebar.noNotes")}
      </div>
    );
  }

  return (
    <div className="w-full py-0.5 space-y-0.5">
      {tree.notes.map((n) => renderNoteItem(n, 0))}
      {tree.children.map((child) => renderFolderItem(child, 0))}
    </div>
  );
}

function BreadcrumbComponent({ note, rootFolderName, notes = [], onSelectNote, onOpenRightPanel, paneId = "main", isCloudWorkspace = false, sharedState }: BreadcrumbProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("luno:breadcrumb-mounted", { detail: { paneId } }));
    return () => {
      window.dispatchEvent(new CustomEvent("luno:breadcrumb-unmounted", { detail: { paneId } }));
    };
  }, [paneId, note?.id]);

  if (!note) return null;

  const segmentItems: SegmentItem[] = [];
  const parts = note.folderPath ? note.folderPath.split("/").filter(Boolean) : [];

  let cumulativePath = "";
  parts.forEach((part) => {
    cumulativePath = cumulativePath ? `${cumulativePath}/${part}` : part;
    segmentItems.push({ label: part, path: cumulativePath });
  });

  const fileName = getNoteDisplayName(note, settings.showFileExtensions === true, t("editor.untitled"));

  const isSplitPane = paneId !== "main";

  return (
    <div
      data-breadcrumb="true"
      className="@container flex items-center justify-between bg-background px-3.5 h-9 text-[12.5px] leading-tight text-muted-foreground select-none min-w-0 w-full gap-2 border-b border-border/40"
    >
      <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden py-0.5">
        {isSplitPane ? (
          <span className="font-semibold text-foreground truncate min-w-0 px-0.5 leading-none flex items-center gap-1.5">
            <NoteIcon note={note} active={false} />
            <span className="truncate">{fileName}</span>
            <NoteSharedIndicator note={note} sharedState={sharedState} rootFolderName={rootFolderName} tooltipSide="bottom" className="h-3 w-3" />
          </span>
        ) : (
          <>
            {/* Mobile / Small Screen: Show only file name */}
            <span className="font-semibold text-foreground truncate min-w-0 px-0.5 leading-none @sm:hidden flex items-center gap-1.5">
              <NoteIcon note={note} active={false} />
              <span className="truncate">{fileName}</span>
              <NoteSharedIndicator note={note} sharedState={sharedState} rootFolderName={rootFolderName} tooltipSide="bottom" className="h-3 w-3" />
            </span>

            {/* Desktop / Large Screen: Show full breadcrumb path */}
            <div className="hidden @sm:flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={rootFolderName || t("rightPanel.root")}
                        className="flex items-center gap-1 rounded px-1 py-0.5 hover:bg-muted hover:text-foreground cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
                      >
                        {settings.showFileIcons !== false && (
                          isCloudWorkspace || rootFolderName === "Google Drive" ? (
                            <GoogleDriveIcon className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            (() => {
                              const HomeIcon = getToolbarIcon("home", settings.iconPack);
                              return <HomeIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/80" />;
                            })()
                          )
                        )}
                        {rootFolderName && <span className="text-muted-foreground/90 font-normal truncate max-w-[100px]">{rootFolderName}</span>}
                        <NoteSharedIndicator
                          folderPath={ROOT_SHARED_FOLDER_KEY}
                          sharedState={sharedState}
                          rootFolderName={rootFolderName}
                          directOnly
                          showTooltip={false}
                          className="h-3 w-3"
                        />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{rootFolderName || t("rightPanel.root")}</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="start" className="w-64 rounded-xl p-1.5 shadow-xl max-h-[28rem] overflow-y-auto z-[60] bg-sidebar text-sidebar-foreground border border-sidebar-border">
                  <BreadcrumbTreeView notes={notes} baseFolderPath="" activeNoteId={note?.id ?? null} onSelectNote={onSelectNote} sharedState={sharedState} rootFolderName={rootFolderName} />
                </DropdownMenuContent>
              </DropdownMenu>

              {segmentItems.map((seg, i) => {
                const ChevRight = getToolbarIcon("chevronRight", settings.iconPack);
                return (
                  <span key={seg.path || i} className="flex items-center gap-1 shrink-0">
                    <ChevRight className="h-3.5 w-3.5 text-muted-foreground/75 shrink-0" />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="flex items-center gap-1 rounded px-1 py-0.5 hover:bg-muted hover:text-foreground cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring text-muted-foreground/90 leading-none max-w-[120px] truncate"
                        >
                          <span className="truncate">{seg.label}</span>
                          <NoteSharedIndicator
                            folderPath={seg.path}
                            sharedState={sharedState}
                            rootFolderName={rootFolderName}
                            directOnly
                            tooltipSide="bottom"
                            className="h-3 w-3"
                          />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-64 rounded-xl p-1.5 shadow-xl max-h-[28rem] overflow-y-auto z-[60] bg-sidebar text-sidebar-foreground border border-sidebar-border">
                        <BreadcrumbTreeView notes={notes} baseFolderPath={seg.path} activeNoteId={note?.id ?? null} onSelectNote={onSelectNote} sharedState={sharedState} rootFolderName={rootFolderName} />
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </span>
                );
              })}

              {(() => {
                const ChevRight = getToolbarIcon("chevronRight", settings.iconPack);
                return <ChevRight className="h-3.5 w-3.5 text-muted-foreground/75 shrink-0" />;
              })()}
              <span className="flex items-center gap-1.5 min-w-[40px] px-0.5 leading-none shrink truncate font-semibold text-foreground">
                <NoteIcon note={note} active={false} />
                <span className="truncate">{fileName}</span>
                <NoteSharedIndicator note={note} sharedState={sharedState} rootFolderName={rootFolderName} tooltipSide="bottom" className="h-3 w-3" />
              </span>
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 @sm:gap-2 shrink-0 text-xs pl-1">
        <div id={`breadcrumb-save-status-${paneId}`} className="flex items-center gap-1.5 shrink-0" />
        <div id={`breadcrumb-editor-actions-${paneId}`} className="flex items-center gap-1.5 shrink-0" />
        {onOpenRightPanel && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onOpenRightPanel}
                aria-label={t("rightPanel.togglePanel")}
                className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
              >
                {(() => {
                  const MoreIcon = getToolbarIcon("moreHorizontal", settings.iconPack);
                  return <MoreIcon className="h-3.5 w-3.5" />;
                })()}
                <span className="sr-only">{t("rightPanel.togglePanel")}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent align="end">{t("rightPanel.togglePanel")}</TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

function areBreadcrumbPropsEqual(prevProps: BreadcrumbProps, nextProps: BreadcrumbProps): boolean {
  if (prevProps.rootFolderName !== nextProps.rootFolderName) return false;
  if (prevProps.paneId !== nextProps.paneId) return false;
  if (prevProps.isCloudWorkspace !== nextProps.isCloudWorkspace) return false;
  if (prevProps.onSelectNote !== nextProps.onSelectNote) return false;
  if (prevProps.onOpenRightPanel !== nextProps.onOpenRightPanel) return false;
  if (!areSharedStatesEqual(prevProps.sharedState, nextProps.sharedState)) return false;

  const pn = prevProps.note;
  const nn = nextProps.note;
  if (pn !== nn) {
    if (!pn || !nn) return false;
    if (
      pn.id !== nn.id ||
      pn.title !== nn.title ||
      pn.fileName !== nn.fileName ||
      pn.folderPath !== nn.folderPath ||
      pn.fileType !== nn.fileType ||
      pn.icon !== nn.icon ||
      pn.iconColor !== nn.iconColor ||
      pn.isLocked !== nn.isLocked ||
      pn.isShared !== nn.isShared
    ) {
      return false;
    }
  }

  const pNotes = prevProps.notes;
  const nNotes = nextProps.notes;
  if (pNotes !== nNotes) {
    if (!pNotes || !nNotes || pNotes.length !== nNotes.length) return false;
    for (let i = 0; i < pNotes.length; i++) {
      if (
        pNotes[i].id !== nNotes[i].id ||
        pNotes[i].fileName !== nNotes[i].fileName ||
        pNotes[i].folderPath !== nNotes[i].folderPath ||
        pNotes[i].title !== nNotes[i].title ||
        pNotes[i].contentFormat !== nNotes[i].contentFormat ||
        pNotes[i].isFavorite !== nNotes[i].isFavorite ||
        pNotes[i].isShared !== nNotes[i].isShared
      ) {
        return false;
      }
    }
  }

  return true;
}

export default React.memo(BreadcrumbComponent, areBreadcrumbPropsEqual);
