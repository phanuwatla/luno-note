import React, { useId, useRef } from "react";
import { motion } from "framer-motion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LUNO_SPRING_SNAPPY, resolveTransition, useAnimationsEnabled } from "@/lib/motion";

export interface AppTabItem<T extends string = string> {
  id: T;
  label?: React.ReactNode;
  icon?: React.ReactNode;
  ariaLabel?: string;
  tooltip?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

export interface AppTabsProps<T extends string = string> {
  items: readonly AppTabItem<NoInfer<T>>[];
  value: T | null;
  onValueChange: (value: NoInfer<T>) => void;
  ariaLabel: string;
  variant?: "underline" | "segmented";
  size?: "sm" | "md";
  fit?: "equal" | "auto" | "content" | "scroll";
  showBorder?: boolean;
  tooltipSide?: "top" | "bottom" | "left" | "right";
  preventMouseDownFocus?: boolean;
  layoutId?: string;
  className?: string;
}

/**
 * Shared accessible Tab / Segmented Switcher primitive (LN-REUSE-01 / LN-A11Y-01).
 * Strict visual rule:
 * - "underline": panel headers, floating utilities, and any tablist with >= 4 tabs
 * - "segmented": mode/source switchers inside dialogs and cards (strictly <= 3 tabs)
 *   Passing >= 4 items with variant="segmented" automatically enforces "underline".
 */
export function AppTabs<T extends string = string>({
  items,
  value,
  onValueChange,
  ariaLabel,
  variant = "underline",
  size = "sm",
  fit,
  showBorder = true,
  tooltipSide = "bottom",
  preventMouseDownFocus = false,
  layoutId,
  className = "",
}: AppTabsProps<T>) {
  const generatedId = useId();
  const activeLayoutId = layoutId ?? `app-tabs-${generatedId}`;
  const animationsEnabled = useAnimationsEnabled();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  if (import.meta.env.DEV && variant === "segmented" && items.length >= 4) {
    console.warn(
      `[AppTabs] "${ariaLabel}" has ${items.length} tabs; enforcing "underline" variant (segmented is restricted to <= 3 tabs).`
    );
  }

  const effectiveVariant = variant === "segmented" && items.length >= 4 ? "underline" : variant;
  const resolvedFit = fit ?? (effectiveVariant === "segmented" ? "auto" : "equal");
  const isUnderline = effectiveVariant === "underline";
  const enabledItems = items.filter((item) => !item.disabled);
  const firstEnabledId = enabledItems[0]?.id;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentId: T) => {
    if (enabledItems.length <= 1) return;
    const currentIndex = enabledItems.findIndex((item) => item.id === currentId);
    if (currentIndex === -1) return;

    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % enabledItems.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + enabledItems.length) % enabledItems.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = enabledItems.length - 1;
    }

    if (nextIndex === null) return;
    e.preventDefault();
    const nextItem = enabledItems[nextIndex];
    if (!nextItem) return;
    tabRefs.current[nextItem.id]?.focus();
    onValueChange(nextItem.id);
  };

  const containerClassName = isUnderline
    ? [
        "flex items-center relative select-none min-w-0",
        size === "md" ? "h-full text-[12.5px]" : "text-xs",
        resolvedFit === "scroll"
          ? "overflow-x-auto justify-between gap-3"
          : resolvedFit === "content"
            ? "gap-4"
            : "justify-between gap-1",
        showBorder ? "border-b border-border/50" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")
    : [
        "flex items-center gap-1 rounded-xl bg-muted/60 p-1 text-xs font-semibold select-none border border-border/40 min-w-0",
        resolvedFit === "scroll" ? "overflow-x-auto" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ");

  const fitClass =
    resolvedFit === "equal"
      ? "flex-1 min-w-0"
      : resolvedFit === "auto"
        ? "flex-auto min-w-0"
        : "shrink-0";

  const indicatorTransition = resolveTransition(LUNO_SPRING_SNAPPY, animationsEnabled);

  return (
    <div role="tablist" aria-label={ariaLabel} className={containerClassName}>
      {items.map((item) => {
        const isActive = value === item.id;
        const isFocusable = isActive || (value === null && item.id === firstEnabledId);

        const buttonClassName = isUnderline
          ? [
              "relative flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap outline-none",
              size === "md" ? "h-full px-0.5" : "pt-1 pb-2 px-1",
              fitClass,
              isActive
                ? "text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground font-medium",
              item.disabled ? "opacity-40 pointer-events-none" : "",
              item.className ?? "",
            ]
              .filter(Boolean)
              .join(" ")
          : [
              "relative flex items-center justify-center gap-1.5 rounded-lg transition-colors duration-150 cursor-pointer whitespace-nowrap outline-none active:scale-[0.98]",
              size === "sm" ? "py-1 px-2" : "py-1.5 px-2.5",
              fitClass,
              isActive
                ? "text-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground font-medium",
              item.disabled ? "opacity-40 pointer-events-none" : "",
              item.className ?? "",
            ]
              .filter(Boolean)
              .join(" ");

        const buttonEl = (
          <button
            key={item.tooltip ? undefined : item.id}
            ref={(el) => {
              tabRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={item.ariaLabel}
            tabIndex={item.disabled ? -1 : isFocusable ? 0 : -1}
            disabled={item.disabled}
            onMouseDown={preventMouseDownFocus ? (e) => e.preventDefault() : undefined}
            onKeyDown={(e) => handleKeyDown(e, item.id)}
            onClick={() => onValueChange(item.id)}
            className={buttonClassName}
          >
            {!isUnderline && isActive && (
              animationsEnabled ? (
                <motion.div
                  layoutId={activeLayoutId}
                  transition={indicatorTransition}
                  className="absolute inset-0 rounded-lg bg-background shadow-sm pointer-events-none"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-lg bg-background shadow-sm pointer-events-none"
                />
              )
            )}

            {isUnderline ? (
              <>
                {item.icon}
                {item.label !== undefined && item.label !== null && (
                  <span className="truncate">{item.label}</span>
                )}
              </>
            ) : (
              <span className="relative z-10 flex items-center justify-center gap-1.5 min-w-0">
                {item.icon}
                {item.label !== undefined && item.label !== null && (
                  <span className="truncate">{item.label}</span>
                )}
              </span>
            )}

            {isUnderline && isActive && (
              animationsEnabled ? (
                <motion.div
                  layoutId={activeLayoutId}
                  transition={indicatorTransition}
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-primary rounded-full pointer-events-none"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-primary rounded-full pointer-events-none"
                />
              )
            )}
          </button>
        );

        if (item.tooltip) {
          return (
            <Tooltip key={item.id}>
              <TooltipTrigger asChild>{buttonEl}</TooltipTrigger>
              <TooltipContent side={tooltipSide}>{item.tooltip}</TooltipContent>
            </Tooltip>
          );
        }

        return buttonEl;
      })}
    </div>
  );
}
