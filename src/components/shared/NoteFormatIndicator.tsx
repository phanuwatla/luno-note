import React from "react";
import { ArrowDown } from "@/components/shared/AppIcon";
import type { Note } from "@/hooks/useNotes";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { getFileFormatLabel } from "@/lib/fileIconUtils";
import { translate } from "@/translation/translate";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export type NoteFormatIndicatorKind = string | null;

export interface NoteFormatIndicatorProps {
  note?: Pick<Note, "fileName" | "contentFormat" | "fileType"> | null;
  active?: boolean;
  className?: string;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  showTooltip?: boolean;
  /** Override settings.showFileTypeBadges check (default: false — respects user setting). */
  alwaysShow?: boolean;
}

const NON_FILE_TYPES = new Set([
  "settings",
  "luno-ai",
  "web-viewer",
  "whats-new",
  "help",
  "home",
  "trash",
  "templates",
  "relations",
  "favorites",
  "tags",
]);

const VALID_EXT_RE = /^(?:[a-z][a-z0-9]{0,9}|[0-9][a-z][a-z0-9]{0,8})$/i;

const SPECIAL_FILENAMES: Record<string, string> = {
  dockerfile: "docker",
  makefile: "make",
  ".env": "env",
};

/**
 * Classifies the compact trailing format indicator kind for any file
 * (`markdown`, `canvas`, file extension such as `txt` / `pdf` / `png`, or fallback type)
 * in file trees, breadcrumb dropdowns, and pickers. Returns `null` for virtual/system tabs.
 */
export function getNoteFormatIndicatorKind(
  note?: Pick<Note, "fileName" | "contentFormat" | "fileType"> | null
): NoteFormatIndicatorKind {
  if (!note) return null;
  if (note.fileType && NON_FILE_TYPES.has(note.fileType)) {
    return null;
  }

  const name = (note.fileName || "").trim().toLowerCase();

  if (name) {
    if (name in SPECIAL_FILENAMES) {
      return SPECIAL_FILENAMES[name];
    }
    if (name.startsWith(".env.")) {
      return "env";
    }

    const lastDot = name.lastIndexOf(".");
    if (lastDot > 0 && lastDot < name.length - 1) {
      const ext = name.slice(lastDot + 1);
      if (VALID_EXT_RE.test(ext)) {
        if (ext === "canvas") return "canvas";
        if (ext === "md" || ext === "markdown") return "markdown";
        return ext;
      }
    }
  }

  if (note.contentFormat === "canvas") return "canvas";
  if (note.contentFormat === "markdown") return "markdown";
  if (note.contentFormat === "plain") return "txt";
  if (note.contentFormat === "html") return "html";
  if (note.contentFormat === "css") return "css";
  if (note.contentFormat === "javascript" || note.contentFormat === "js") return "js";

  if (note.fileType === "image") return "img";
  if (note.fileType === "video") return "video";
  if (note.fileType === "audio") return "audio";
  if (note.fileType === "binary") return "bin";

  if (name.startsWith(".") && name.length > 1) {
    const dotName = name.slice(1);
    if (VALID_EXT_RE.test(dotName)) {
      return dotName;
    }
  }

  if (name) {
    return "file";
  }

  return null;
}

function getNoteFormatTooltipLabel(
  kind: string,
  note: Pick<Note, "fileName" | "contentFormat" | "fileType">,
  lang: "en" | "th"
): string {
  if (kind === "canvas") return translate(lang, "canvas.label");
  if (kind === "markdown") return "Markdown";

  const formatLabel = getFileFormatLabel(note, lang);
  const markdownFallback = translate(lang, "editor.formatMarkdown");
  if (formatLabel && formatLabel !== markdownFallback) {
    return formatLabel;
  }
  return kind.toUpperCase();
}

/**
 * Compact trailing file-format badge (`M↓` for Markdown, `canvas` for Canvas,
 * or lowercase extension/type label for all other files).
 */
export function NoteFormatIndicator({
  note,
  active = false,
  className = "",
  tooltipSide = "left",
  showTooltip = true,
  alwaysShow = false,
}: NoteFormatIndicatorProps) {
  const appSettings = useAppSettingsSafe();
  if (!alwaysShow && appSettings?.settings?.showFileTypeBadges === false) {
    return null;
  }

  const kind = getNoteFormatIndicatorKind(note);
  if (!kind || !note) return null;

  const lang = appSettings?.settings?.language === "th" ? "th" : "en";
  const label = getNoteFormatTooltipLabel(kind, note, lang);

  const badge = (
    <span
      className={`flex shrink-0 items-center justify-end gap-[1px] text-[10px] font-bold leading-none select-none cursor-default ${
        active ? "text-primary opacity-90" : "text-muted-foreground/70"
      } ${className}`}
      aria-label={label}
      data-format-indicator={kind}
    >
      {kind === "markdown" ? (
        <>
          <span aria-hidden="true">M</span>
          <ArrowDown className="h-2.5 w-2.5 shrink-0 stroke-[2.5]" aria-hidden="true" />
        </>
      ) : (
        <span aria-hidden="true" className="tracking-tight leading-normal max-w-[44px] truncate">
          {kind}
        </span>
      )}
    </span>
  );

  if (!showTooltip) {
    return badge;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent
        side={tooltipSide}
        sideOffset={4}
        className={tooltipSide === "bottom" ? "text-xs" : undefined}
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

export default NoteFormatIndicator;
