import React, { useMemo } from "react";
import { Check, ChevronRight, Folder, LayoutGrid, List, Loader2, Paperclip, Plus } from "@/components/shared/AppIcon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AppTabs } from "@/components/shared/AppTabs";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  buildGenericFolderTree,
  useWorkspaceOpenFolders,
  WorkspaceFolderIcon,
  WorkspacePickerSearchBox,
  type GenericWorkspaceFolderNode,
} from "@/components/shared/WorkspaceFolderTree";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { formatDisplayFileName } from "@/lib/fileIconUtils";

export interface MediaPickerItemBase {
  id: string;
  fileName: string;
  folderPath: string;
}

export interface WorkspaceMediaPickerShellProps<T extends MediaPickerItemBase> {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  searchPlaceholder: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  viewMode: "list" | "grid";
  onToggleViewMode: () => void;
  activeTab: "attachments" | "all";
  onChangeTab: (tab: "attachments" | "all") => void;
  attachmentsCount: number;
  workspaceCount: number;
  allTabIcon: React.ReactNode;
  allTabLabel: string;
  isLoading: boolean;
  hasAnyScanned: boolean;
  displayedItems: T[];
  selectedItemId: string | null;
  onSelectItem: (id: string) => void;
  onConfirmItem: (item: T) => void;
  emptyIcon: React.ReactNode;
  emptyAttachmentsLabel: string;
  emptyWorkspaceLabel: string;
  confirmLabel: string;
  getFolderDisplay: (folderPath: string) => string;
  renderThumbnail: (item: T, isListMode: boolean) => React.ReactNode;
}

/**
 * Shared Dialog shell for WorkspaceImagePickerDialog and WorkspaceVideoPickerDialog (LN-REUSE-01 / LN-MDL-01).
 * Aligns search box, list-mode folder tree, and clean modal styling with Luno AI's WorkspaceFolderTree.
 */
export function WorkspaceMediaPickerShell<T extends MediaPickerItemBase>({
  isOpen,
  onClose,
  title,
  description,
  searchPlaceholder,
  searchQuery,
  onSearchChange,
  viewMode,
  onToggleViewMode,
  activeTab,
  onChangeTab,
  attachmentsCount,
  workspaceCount,
  allTabIcon,
  allTabLabel,
  isLoading,
  hasAnyScanned,
  displayedItems,
  selectedItemId,
  onSelectItem,
  onConfirmItem,
  emptyIcon,
  emptyAttachmentsLabel,
  emptyWorkspaceLabel,
  confirmLabel,
  getFolderDisplay,
  renderThumbnail,
}: WorkspaceMediaPickerShellProps<T>) {
  const { t } = useTranslation();
  const appSettings = useAppSettingsSafe();
  const showFileExtensions = appSettings?.settings?.showFileExtensions === true;
  const showGuideLines = appSettings?.settings?.showGuideLines === true;

  const folderTree = useMemo(
    () => buildGenericFolderTree(displayedItems, (item) => item.folderPath || ""),
    [displayedItems]
  );

  const { openFolders, toggleFolder } = useWorkspaceOpenFolders();

  const renderListRow = (item: T, depth: number, showFolderSubtitle: boolean) => {
    const isSelected = selectedItemId === item.id;
    return (
      <div
        key={item.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelectItem(item.id)}
        onDoubleClick={() => onConfirmItem(item)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectItem(item.id);
          }
        }}
        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors rounded-lg group my-0.5 cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          isSelected
            ? "bg-primary/10 text-primary font-semibold"
            : "text-foreground/80 hover:bg-muted/70 hover:text-foreground"
        }`}
        style={showFolderSubtitle ? undefined : { paddingLeft: `${12 + depth * 14}px` }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          {!showFolderSubtitle && <span className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          <div className="h-7 w-7 rounded-md overflow-hidden bg-muted/30 border border-border/30 shrink-0 flex items-center justify-center relative">
            {renderThumbnail(item, true)}
          </div>
          <div className="flex flex-col min-w-0 flex-1 overflow-hidden">
            <span className={`truncate text-xs font-medium ${isSelected ? "text-primary" : "text-foreground"}`}>
              {formatDisplayFileName(item.fileName, showFileExtensions)}
            </span>
            {showFolderSubtitle && (
              <span className="text-[10px] text-muted-foreground truncate">
                {getFolderDisplay(item.folderPath)}
              </span>
            )}
          </div>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={confirmLabel}
              onClick={(e) => {
                e.stopPropagation();
                onConfirmItem(item);
              }}
              className="shrink-0 flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
            >
              {isSelected ? (
                <Check className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Plus className="h-3.5 w-3.5 group-hover:text-primary transition-colors" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="left">{confirmLabel}</TooltipContent>
        </Tooltip>
      </div>
    );
  };

  const renderFolderNode = (node: GenericWorkspaceFolderNode<T>, depth = 0): React.ReactNode => {
    if (node.path === "" && !node.name) {
      return (
        <div key="root-media-node" className="space-y-0.5">
          {node.items.map((item) => renderListRow(item, depth, false))}
          {node.children.map((child) => renderFolderNode(child, depth))}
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
          <ChevronRight
            className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ${
              isOpen ? "rotate-90 text-foreground" : ""
            }`}
          />
          <WorkspaceFolderIcon path={node.path} isOpen={isOpen} />
          <span className="truncate flex-1 font-semibold text-xs text-foreground">{node.name}</span>
          <span className="text-[10px] text-muted-foreground/70 shrink-0 font-normal">
            {node.items.length + node.children.length}
          </span>
        </button>

        {isOpen && (
          <div className="relative space-y-0.5 luno-tree-reveal">
            {showGuideLines && (
              <div
                className="absolute top-0 bottom-0 border-l border-border/50 dark:border-border/40 pointer-events-none z-10"
                style={{ left: `${18 + depth * 14}px` }}
              />
            )}
            {node.items.map((item) => renderListRow(item, depth + 1, false))}
            {node.children.map((child) => renderFolderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:w-full max-w-md rounded-2xl p-4 gap-3 max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pb-1">
          <DialogTitle className="text-base font-bold">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 min-w-0">
          {/* Search bar & View Mode Switcher */}
          <div className="flex items-center gap-2 min-w-0">
            <WorkspacePickerSearchBox
              className="flex-1"
              value={searchQuery}
              onChange={onSearchChange}
              placeholder={searchPlaceholder}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const target = displayedItems.find((i) => i.id === selectedItemId) || displayedItems[0];
                  if (target) onConfirmItem(target);
                }
              }}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onToggleViewMode}
                  className="h-9 w-9 flex items-center justify-center rounded-xl border border-border/50 bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer shrink-0"
                >
                  {viewMode === "list" ? (
                    <LayoutGrid className="h-4 w-4" />
                  ) : (
                    <List className="h-4 w-4" />
                  )}
                  <span className="sr-only">
                    {viewMode === "list" ? t("launcher.gridView") : t("launcher.listView")}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {viewMode === "list" ? t("launcher.gridView") : t("launcher.listView")}
              </TooltipContent>
            </Tooltip>
          </div>

          {/* Segmented Pill Toggle Switcher */}
          <AppTabs
            variant="segmented"
            size="md"
            fit="auto"
            ariaLabel={title}
            value={activeTab}
            onValueChange={onChangeTab}
            layoutId="workspaceMediaPickerTab"
            items={[
              {
                id: "attachments",
                icon: <Paperclip className="h-3.5 w-3.5 shrink-0" />,
                label: `${t("editor.tabAttachments")} (${attachmentsCount})`,
                tooltip: `${t("editor.tabAttachments")} (${attachmentsCount})`,
              },
              {
                id: "all",
                icon: allTabIcon,
                label: `${allTabLabel} (${workspaceCount})`,
                tooltip: `${allTabLabel} (${workspaceCount})`,
              },
            ]}
          />

          {/* Grid / Luno AI Folder Tree List Container */}
          <div className={`max-h-64 min-h-[148px] overflow-y-auto pr-1 py-1 min-w-0 ${(isLoading && !hasAnyScanned) || displayedItems.length === 0 ? "flex flex-col" : ""}`}>
            {isLoading && !hasAnyScanned ? (
              <div className="flex flex-1 flex-col items-center justify-center py-6 text-center text-muted-foreground gap-2">
                <Loader2 className="h-5 w-5 animate-spin opacity-50" />
                <p className="text-xs">{t("common.loading")}</p>
              </div>
            ) : displayedItems.length === 0 ? (
              <EmptyState
                variant="compact"
                icon={emptyIcon}
                title={activeTab === "attachments" ? emptyAttachmentsLabel : emptyWorkspaceLabel}
              />
            ) : viewMode === "grid" ? (
              <div key={`${activeTab}-grid`} className="grid grid-cols-3 gap-2 min-w-0 luno-section-enter">
                {displayedItems.map((item) => {
                  const isSelected = selectedItemId === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => onSelectItem(item.id)}
                      onDoubleClick={() => onConfirmItem(item)}
                      className={`group relative flex flex-col rounded-xl border p-1.5 text-left cursor-pointer transition-all duration-150 min-w-0 ${
                        isSelected
                          ? "border-primary bg-primary/10 shadow-sm"
                          : "border-border/60 bg-card hover:border-border hover:bg-muted/40"
                      }`}
                    >
                      <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-muted/30 border border-border/30 flex items-center justify-center group-hover:border-primary/40 transition-colors">
                        {renderThumbnail(item, false)}
                      </div>
                      <div className="mt-1 space-y-0.5 min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate leading-tight group-hover:text-primary transition-colors min-w-0">
                          {formatDisplayFileName(item.fileName, showFileExtensions)}
                        </p>
                        <div className="flex items-center gap-1 text-[10px] text-muted-foreground truncate leading-none min-w-0">
                          <Folder className="h-2.5 w-2.5 shrink-0 opacity-70" />
                          <span className="truncate min-w-0">{getFolderDisplay(item.folderPath)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : searchQuery.trim() ? (
              <div key={`${activeTab}-search`} className="space-y-0.5 min-w-0 luno-section-enter">
                {displayedItems.map((item) => renderListRow(item, 0, true))}
              </div>
            ) : (
              <div key={`${activeTab}-tree`} className="space-y-0.5 min-w-0 luno-section-enter">
                {renderFolderNode(folderTree)}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-end pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!selectedItemId}
            onClick={() => {
              const target = displayedItems.find((i) => i.id === selectedItemId);
              if (target) onConfirmItem(target);
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default WorkspaceMediaPickerShell;
