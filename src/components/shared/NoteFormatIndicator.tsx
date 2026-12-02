import React from "react";
import { ArrowDown } from "lucide-react";
import type { Note } from "@/hooks/useNotes";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { translate } from "@/translation/translate";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export type NoteFormatIndicatorKind = "markdown" | "canvas" | null;

export interface NoteFormatIndicatorProps {
  note?: Pick<Note, "fileName" | "contentFormat" | "fileType"> | null;
  active?: boolean;
  className?: string;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  showTooltip?: boolean;
}

const EXPLICIT_NON_MD_EXT_RE = /\.[a-z][a-z0-9]{0,9}$/i;

/**
 * Classifies whether a note should display a compact trailing format indicator
 * (`markdown` or `canvas`) in file trees, breadcrumb dropdowns, and pickers.
 */
export function getNoteFormatIndicatorKind(
  note?: Pick<Note, "fileName" | "contentFormat" | "fileType"> | null
): NoteFormatIndicatorKind {
  if (!note) return null;
  if (note.fileType === "image" || note.fileType === "binary" || note.fileType === "web-viewer") {
    return null;
  }

  const name = (note.fileName || "").trim().toLowerCase();
  if (name.endsWith(".canvas") || note.contentFormat === "canvas") {
    return "canvas";
  }

  if (name.endsWith(".md") || name.endsWith(".markdown")) {
    return "markdown";
  }

  if (note.contentFormat === "markdown") {
    const hasExplicitOtherExt =
      name.includes(".") &&
      !name.endsWith(".md") &&
      !name.endsWith(".markdown") &&
      EXPLICIT_NON_MD_EXT_RE.test(name);
    if (!hasExplicitOtherExt) {
      return "markdown";
    }
  }

  return null;
}

/**
 * Compact trailing file-format badge (`M↓` for Markdown, `canvas` for Canvas).
 */
export function NoteFormatIndicator({
  note,
  active = false,
  className = "",
  tooltipSide = "left",
  showTooltip = true,
}: NoteFormatIndicatorProps) {
  const appSettings = useAppSettingsSafe();
  const kind = getNoteFormatIndicatorKind(note);
  if (!kind) return null;

  const lang = appSettings?.settings?.language === "th" ? "th" : "en";
  const label = kind === "canvas" ? translate(lang, "canvas.label") : "Markdown";

  const badge = (
    <span
      className={`flex shrink-0 items-center justify-end gap-[1px] text-[10px] font-bold leading-none select-none cursor-default ${
        active ? "text-primary opacity-90" : "text-muted-foreground/70"
      } ${className}`}
      aria-label={label}
      data-format-indicator={kind}
    >
      {kind === "canvas" ? (
        <span aria-hidden="true" className="tracking-tight">canvas</span>
      ) : (
        <>
          <span aria-hidden="true">M</span>
          <ArrowDown className="h-2.5 w-2.5 shrink-0 stroke-[2.5]" aria-hidden="true" />
        </>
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
