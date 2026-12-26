import React from "react";
import { Scan } from "@/components/shared/AppIcon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { getToolbarIcon } from "@/lib/iconPacks";

interface CanvasCardZoomButtonProps {
  label: string;
  onClick: () => void;
}

/**
 * Shared floating card header icon button to focus and center a Canvas card in the viewport.
 */
export const CanvasCardZoomButton = React.memo(function CanvasCardZoomButton({
  label,
  onClick,
}: CanvasCardZoomButtonProps) {
  const appSettings = useAppSettingsSafe();
  const pack = appSettings?.settings.iconPack || "lucide";
  const ZoomIcon = getToolbarIcon("scan", pack, Scan);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={label}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
        >
          <ZoomIcon className="h-3 w-3" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>{label}</TooltipContent>
    </Tooltip>
  );
});
