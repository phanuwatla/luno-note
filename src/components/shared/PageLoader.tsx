import React from "react";
import { Loader2 } from "@/components/shared/AppIcon";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/hooks/useTranslation";

export interface PageLoaderProps {
  title?: string;
  description?: string;
  className?: string;
  compact?: boolean;
  transparent?: boolean;
}

/**
 * Standardized Page/View Loader component (LN-UI-01 / LN-REUSE-01).
 * Matches the application startup loading design across all views, tabs, and lazy-loaded screens.
 */
export function PageLoader({
  title,
  description,
  className,
  compact = false,
  transparent = false,
}: PageLoaderProps) {
  const { t } = useTranslation();
  const displayTitle = title ?? t("common.loading");
  const displayDescription = description ?? t("common.loadingPageDesc");

  return (
    <div
      data-page-loader="true"
      data-page-loader-compact={compact ? "true" : undefined}
      data-page-loader-transparent={transparent ? "true" : undefined}
      className={cn(
        "flex flex-1 min-h-0 w-full flex-col items-center justify-center text-foreground select-none",
        transparent
          ? "p-6 bg-transparent"
          : compact
          ? "p-4 bg-background/80 backdrop-blur-sm"
          : "p-6 bg-background",
        className,
      )}
    >
      <div
        className={cn(
          "flex flex-col items-center text-center max-w-full min-w-0 animate-in fade-in zoom-in-95 duration-300",
          compact ? "gap-2.5 px-4" : "gap-4 px-6",
        )}
      >
        <div className={cn("relative flex items-center justify-center", compact ? "py-1" : "py-2")}>
          <Loader2
            className={cn(
              "text-primary animate-spin",
              compact ? "h-7 w-7" : "h-9 w-9",
            )}
          />
        </div>
        <div className="space-y-1 max-w-full min-w-0">
          <h2
            className={cn(
              "font-semibold text-foreground tracking-tight max-w-full truncate",
              compact ? "text-sm" : "text-base",
            )}
          >
            {displayTitle}
          </h2>
          {displayDescription && (
            <p className="text-xs text-muted-foreground max-w-[320px] break-words">
              {displayDescription}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default PageLoader;
