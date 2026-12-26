import React from "react";
import { Check, ChevronDown } from "@/components/shared/AppIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon, type IconPack } from "@/lib/iconPacks";
import { cn } from "@/lib/utils";

export const DEFAULT_ZOOM_PRESETS = [50, 75, 100, 125, 150, 200] as const;

export interface StatusZoomTopAction {
  label: string;
  onSelect: () => void;
  active?: boolean;
}

export interface StatusZoomControlProps {
  displayLabel: string;
  activePercent?: number | null;
  presets?: readonly number[];
  onZoomOut: () => void;
  onZoomIn: () => void;
  onSelectPreset: (percent: number) => void;
  topAction?: StatusZoomTopAction;
  iconPack?: IconPack;
  zoomOutLabel?: string;
  zoomInLabel?: string;
  zoomOutTooltip?: string;
  zoomInTooltip?: string;
  optionsTooltip?: string;
  menuSide?: "top" | "bottom" | "left" | "right";
  menuAlign?: "start" | "center" | "end";
  menuWidthClassName?: string;
  className?: string;
}

/**
 * Unified PDF/Canvas-style zoom control (`ZoomOut | % Dropdown | ZoomIn`)
 * shared across Editor modes (Markdown/Code, Image, PDF, Canvas), RelationsView, and WebViewer.
 */
export function StatusZoomControl({
  displayLabel,
  activePercent = null,
  presets = DEFAULT_ZOOM_PRESETS,
  onZoomOut,
  onZoomIn,
  onSelectPreset,
  topAction,
  iconPack = "lucide",
  zoomOutLabel,
  zoomInLabel,
  zoomOutTooltip,
  zoomInTooltip,
  optionsTooltip,
  menuSide = "top",
  menuAlign = "center",
  menuWidthClassName = "w-36",
  className,
}: StatusZoomControlProps) {
  const { t } = useTranslation();

  const resolvedZoomOutLabel = zoomOutLabel ?? t("editor.zoomOut");
  const resolvedZoomInLabel = zoomInLabel ?? t("editor.zoomIn");
  const resolvedZoomOutTooltip = zoomOutTooltip ?? resolvedZoomOutLabel;
  const resolvedZoomInTooltip = zoomInTooltip ?? resolvedZoomInLabel;
  const resolvedOptionsTooltip = optionsTooltip ?? t("editor.zoomOptions");

  const ZoomOutIconComp = getToolbarIcon("zoomOut", iconPack);
  const ZoomInIconComp = getToolbarIcon("zoomIn", iconPack);

  return (
    <div
      data-status-zoom="true"
      className={cn("flex items-center gap-1 shrink-0", className)}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onZoomOut}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-muted/80 hover:text-foreground text-muted-foreground transition-colors cursor-pointer"
          >
            <ZoomOutIconComp className="h-3.5 w-3.5" />
            <span className="sr-only">{resolvedZoomOutLabel}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side={menuSide}>
          {resolvedZoomOutTooltip}
        </TooltipContent>
      </Tooltip>

      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-testid="status-zoom-trigger"
                data-status-zoom-trigger="true"
                className="tabular-nums font-normal text-muted-foreground hover:text-foreground transition-colors cursor-pointer rounded px-1.5 py-0.5 hover:bg-muted/60 flex items-center gap-0.5"
              >
                <span>{displayLabel}</span>
                <ChevronDown className="h-2.5 w-2.5 opacity-60 shrink-0" />
              </button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side={menuSide}>
            {resolvedOptionsTooltip}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent
          data-status-zoom-menu="true"
          side={menuSide}
          align={menuAlign}
          className={cn(menuWidthClassName, "rounded-xl p-1.5 shadow-md")}
        >
          {topAction && (
            <>
              <DropdownMenuItem
                onClick={topAction.onSelect}
                className={cn(
                  "cursor-pointer py-1.5 px-2.5 rounded-lg text-xs flex items-center justify-between",
                  topAction.active &&
                    "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                )}
              >
                <span>{topAction.label}</span>
                {topAction.active && (
                  <Check className="h-3.5 w-3.5 stroke-[2.5] text-primary shrink-0" />
                )}
              </DropdownMenuItem>
              <div className="my-1 h-px bg-border/60" />
            </>
          )}
          {presets.map((pct) => {
            const isPctActive = activePercent === pct;
            return (
              <DropdownMenuItem
                key={pct}
                onClick={() => onSelectPreset(pct)}
                className={cn(
                  "cursor-pointer py-1 px-2.5 rounded-lg text-xs tabular-nums flex items-center justify-between",
                  isPctActive &&
                    "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                )}
              >
                <span>{`${pct}%`}</span>
                {isPctActive && (
                  <Check className="h-3.5 w-3.5 stroke-[2.5] text-primary shrink-0" />
                )}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onZoomIn}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-muted/80 hover:text-foreground text-muted-foreground transition-colors cursor-pointer"
          >
            <ZoomInIconComp className="h-3.5 w-3.5" />
            <span className="sr-only">{resolvedZoomInLabel}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side={menuSide}>
          {resolvedZoomInTooltip}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

export default StatusZoomControl;
