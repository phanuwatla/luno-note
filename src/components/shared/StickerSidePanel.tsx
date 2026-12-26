import React, { memo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, WifiOff } from "@/components/shared/AppIcon";
import {
  StickerPicker,
  type StickerDragPreviewFit,
  type StickerPickerHandle,
} from "@/components/shared/StickerPicker";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon } from "@/lib/iconPacks";
import { resolveTransition, useAnimationsEnabled } from "@/lib/motion";
import type { StickerSelectionPayload } from "@/lib/stickerCatalog";

export interface StickerSidePanelProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (payload: StickerSelectionPayload) => void;
  dragPreviewSize?: number;
  dragPreviewFit?: StickerDragPreviewFit;
}

/**
 * Standard Luno Note right-docked slide-in drawer for picking stickers
 * (matching VersionHistoryPanel, RightPanel, and AiAssistantPanel geometry and animation).
 */
function StickerSidePanelComponent({
  isOpen,
  onClose,
  onSelect,
  dragPreviewSize,
  dragPreviewFit,
}: StickerSidePanelProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const animationsEnabled = useAnimationsEnabled();
  const pickerRef = useRef<StickerPickerHandle | null>(null);

  const [isImporting, setIsImporting] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine === false : false
  );

  if (!isOpen) return null;

  const pack = settings?.iconPack || "lucide";
  const StickerIcon = getToolbarIcon("sticker", pack);
  const PlusIcon = getToolbarIcon("plus", pack);
  const CloseIcon = getToolbarIcon("x", pack);

  return (
    <motion.aside
      data-sticker-panel="true"
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 268, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={resolveTransition({ duration: 0.22, ease: [0.16, 1, 0.3, 1] }, animationsEnabled)}
      className="h-full w-[268px] shrink-0 border-l border-border bg-background flex flex-col select-none overflow-hidden"
    >
      {/* Header Bar (Matches VersionHistoryPanel, RightPanel, and AiAssistantPanel h-10 header) */}
      <div
        data-sticker-panel-header="true"
        className="flex h-10 items-center justify-between border-b border-border/50 px-3.5 shrink-0"
      >
        <div className="flex items-center gap-2 text-[13px] font-bold text-foreground min-w-0">
          <StickerIcon className="h-4 w-4 text-primary shrink-0" />
          <span className="truncate">{t("sticker.panelTitle")}</span>
          {isOffline && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex items-center text-muted-foreground/80">
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={4}>
                {t("sticker.offlineCacheHint")}
              </TooltipContent>
            </Tooltip>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={isImporting}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickerRef.current?.openImport()}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4"
                aria-label={t("sticker.importButton")}
              >
                {isImporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlusIcon className="h-4 w-4" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={4}>
              {t("sticker.importTooltip")}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4"
                aria-label={t("common.close")}
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={4}>
              {t("common.close")}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Full-Height Sticker Picker Body (edge-to-edge dividers matching RightPanel / AiAssistantPanel) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <StickerPicker
          ref={pickerRef}
          variant="panel"
          onSelect={onSelect}
          dragPreviewSize={dragPreviewSize}
          dragPreviewFit={dragPreviewFit}
          onImportingChange={setIsImporting}
          onOfflineChange={setIsOffline}
        />
      </div>
    </motion.aside>
  );
}

export const StickerSidePanel = memo(StickerSidePanelComponent);
export default StickerSidePanel;
