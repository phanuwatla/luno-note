import React from "react";
import { Loader2 } from "@/components/shared/AppIcon";
import type { Note } from "@/hooks/useNotes";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { getToolbarIcon, type IconPackId } from "@/lib/iconPacks";
import { translate } from "@/translation/translate";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ROOT_SHARED_FOLDER_KEY,
  getFolderShareStatus,
  getNoteShareStatus,
  type EffectiveShareStatus,
  type WorkspaceSharedState,
} from "@/lib/workspaceSharedItems";

export interface NoteSharedIndicatorProps {
  note?: Partial<
    Pick<Note, "folderPath" | "fileName" | "title" | "driveFileId" | "isShared" | "driveShareLink"> & {
      originalFolderPath?: string;
      originalFileName?: string;
      sharedViaFolder?: string;
    }
  > | null;
  folderPath?: string;
  sharedState?: WorkspaceSharedState | null;
  /** Optional explicit pre-resolved share status (overrides note/folderPath lookup). */
  status?: EffectiveShareStatus;
  /** Display name of the workspace root folder for inherited-from-root tooltips. */
  rootFolderName?: string | null;
  /** Only render when the item is directly shared (useful for parent path segments). */
  directOnly?: boolean;
  isLoading?: boolean;
  className?: string;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  showTooltip?: boolean;
  iconPack?: IconPackId;
}

/**
 * Standardized Google Drive-style shared people-group indicator (LN-REUSE-01).
 * Renders a neutral `users` icon with a Radix `<Tooltip>` describing direct or folder-inherited sharing.
 */
export function NoteSharedIndicator({
  note,
  folderPath,
  sharedState,
  status,
  rootFolderName,
  directOnly = false,
  isLoading = false,
  className = "h-3 w-3",
  tooltipSide = "top",
  showTooltip = true,
  iconPack,
}: NoteSharedIndicatorProps) {
  const appSettings = useAppSettingsSafe();
  const settings = appSettings?.settings;
  const pack: IconPackId = iconPack || settings?.iconPack || "lucide";
  const lang = settings?.language === "th" ? "th" : "en";

  if (isLoading) {
    return (
      <Loader2
        className={`${className} animate-spin text-muted-foreground shrink-0`}
        aria-hidden="true"
      />
    );
  }

  const resolvedStatus: EffectiveShareStatus = (() => {
    if (status) return status;
    if (note) {
      const normalizedNote = {
        ...note,
        folderPath: note.originalFolderPath ?? note.folderPath,
        fileName: note.originalFileName ?? note.fileName,
      };
      const base = getNoteShareStatus(normalizedNote, sharedState);
      if (base.isShared) return base;
      if (note.sharedViaFolder) {
        return {
          isShared: true,
          isDirect: false,
          inheritedFrom: note.sharedViaFolder,
        };
      }
      return base;
    }
    if (folderPath) {
      return getFolderShareStatus(folderPath, sharedState);
    }
    return { isShared: false, isDirect: false };
  })();

  if (!resolvedStatus.isShared) return null;
  if (directOnly && !resolvedStatus.isDirect) return null;

  const inheritedLabel = (() => {
    const inheritedFrom = resolvedStatus.inheritedFrom;
    if (!inheritedFrom) return "";
    if (inheritedFrom === ROOT_SHARED_FOLDER_KEY) {
      return rootFolderName || translate(lang, "sidebar.workspace");
    }
    const parts = inheritedFrom.split("/").filter(Boolean);
    return parts[parts.length - 1] || inheritedFrom;
  })();

  const tooltipLabel = resolvedStatus.isDirect
    ? translate(lang, "sidebar.sharedViaDrive")
    : translate(lang, "sidebar.sharedViaFolder", { folder: inheritedLabel });

  const SharedUsersIcon = getToolbarIcon("users", pack);

  const badge = (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${
        resolvedStatus.isDirect ? "text-muted-foreground" : "text-muted-foreground/60"
      }`}
      aria-label={tooltipLabel}
      data-shared-indicator={resolvedStatus.isDirect ? "direct" : "inherited"}
    >
      <SharedUsersIcon className={`${className} shrink-0`} aria-hidden="true" />
    </span>
  );

  if (!showTooltip) {
    return badge;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent side={tooltipSide} sideOffset={4}>
        {tooltipLabel}
      </TooltipContent>
    </Tooltip>
  );
}

export default NoteSharedIndicator;
