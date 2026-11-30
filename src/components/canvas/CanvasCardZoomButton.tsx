import React from "react";
import { Scan } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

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
          <Scan className="h-3 w-3" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>{label}</TooltipContent>
    </Tooltip>
  );
});
