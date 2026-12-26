import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ClipboardPaste,
  Copy,
  FileText,
  Languages,
  Scissors,
  Wrench,
} from "@/components/shared/AppIcon";
import { cn } from "@/lib/utils";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { getActiveAppLanguage, translate } from "@/translation/translate";
import { formatShortcutCompact, getEffectiveShortcut } from "@/lib/shortcuts";
import {
  TEXT_CONTEXT_MENU_DISMISS_EVENT,
  TEXT_CONTEXT_MENU_IFRAME_OPEN_EVENT,
  captureTextContextSnapshot,
  computeClampedMenuPosition,
  executeTextCopy,
  executeTextCut,
  executeTextFixLanguage,
  executeTextPaste,
  executeTextSelectAll,
  executeTextTranslateSelection,
  resolveTextContextMenuTarget,
  type IframeTextContextMenuEventDetail,
  type TextContextSnapshot,
} from "@/lib/textContextMenuUtils";

interface OpenMenuState {
  anchorX: number;
  anchorY: number;
  snapshot: TextContextSnapshot;
}

interface TextMenuActionEntry {
  type: "item";
  id: string;
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
  disabled?: boolean;
  variant?: "default" | "destructive";
  onSelect: () => void | Promise<void>;
}

interface TextMenuSeparatorEntry {
  type: "separator";
  id: string;
}

type TextMenuEntry = TextMenuActionEntry | TextMenuSeparatorEntry;

/**
 * Single root-level right-click context menu for all text boxes (`<input>`, `<textarea>`,
 * generic `contentEditable`, and bridged same-origin iframes) across Luno Note.
 *
 * Matches Luno Note's Radix `<ContextMenu>` styling (`z-[60]`, `rounded-xl`, bare icons),
 * preserves input focus so inline blur-to-commit editors stay open, and works cleanly
 * inside `z-50` Radix `<Dialog>` / `<AlertDialog>` / `<Popover>` layers.
 */
export function GlobalTextContextMenu() {
  const appSettings = useAppSettingsSafe();
  const language = appSettings?.settings?.language || getActiveAppLanguage();
  const customShortcuts = appSettings?.settings?.customShortcuts;

  const t = useCallback(
    (key: string) => translate(language, key),
    [language],
  );

  const [menuState, setMenuState] = useState<OpenMenuState | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const closeMenu = useCallback(() => {
    setMenuState(null);
    setPosition(null);
    setHighlightedIndex(-1);
  }, []);

  const openMenuForTarget = useCallback(
    (rawTarget: EventTarget | null, clientX: number, clientY: number): boolean => {
      const resolved = resolveTextContextMenuTarget(rawTarget);
      if (!resolved) {
        return false;
      }

      const snapshot = captureTextContextSnapshot(resolved);

      let anchorX = clientX;
      let anchorY = clientY;
      if (anchorX === 0 && anchorY === 0) {
        const rect = resolved.element.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
          anchorX = rect.left + Math.min(24, rect.width / 2);
          anchorY = rect.bottom + 4;
        }
      }

      setPosition({ left: anchorX, top: anchorY });
      setHighlightedIndex(-1);
      setMenuState({ anchorX, anchorY, snapshot });
      return true;
    },
    [],
  );

  const fixLanguageShortcut = useMemo(
    () => formatShortcutCompact(getEffectiveShortcut("fixLanguage", customShortcuts)),
    [customShortcuts],
  );

  const entries = useMemo<TextMenuEntry[]>(() => {
    if (!menuState) return [];
    const { snapshot } = menuState;
    const items: TextMenuEntry[] = [];

    if (!snapshot.readOnly) {
      items.push(
        {
          type: "item",
          id: "cut",
          label: t("editor.cut"),
          shortcut: "Ctrl+X",
          icon: <Scissors />,
          disabled: !snapshot.hasSelection || snapshot.isPassword,
          onSelect: async () => {
            await executeTextCut(snapshot);
          },
        },
        {
          type: "item",
          id: "copy",
          label: t("editor.copy"),
          shortcut: "Ctrl+C",
          icon: <Copy />,
          disabled: !snapshot.hasSelection || snapshot.isPassword,
          onSelect: async () => {
            await executeTextCopy(snapshot);
          },
        },
        {
          type: "item",
          id: "paste",
          label: t("editor.paste"),
          shortcut: "Ctrl+V",
          icon: <ClipboardPaste />,
          onSelect: async () => {
            await executeTextPaste(snapshot);
          },
        },
        { type: "separator", id: "sep-clipboard" },
        {
          type: "item",
          id: "select-all",
          label: t("editor.selectAll"),
          shortcut: "Ctrl+A",
          icon: <FileText />,
          disabled: !snapshot.hasValue,
          onSelect: () => {
            executeTextSelectAll(snapshot);
          },
        },
      );
    } else {
      items.push(
        {
          type: "item",
          id: "copy",
          label: t("editor.copy"),
          shortcut: "Ctrl+C",
          icon: <Copy />,
          disabled: !snapshot.hasSelection || snapshot.isPassword,
          onSelect: async () => {
            await executeTextCopy(snapshot);
          },
        },
        {
          type: "item",
          id: "select-all",
          label: t("editor.selectAll"),
          shortcut: "Ctrl+A",
          icon: <FileText />,
          disabled: !snapshot.hasValue,
          onSelect: () => {
            executeTextSelectAll(snapshot);
          },
        },
      );
    }

    const canShowSelectionTools = snapshot.hasSelection && !snapshot.isPassword && Boolean(snapshot.selectedText.trim());
    if (canShowSelectionTools) {
      const showTranslate = !snapshot.insideTranslator;
      const showFixLanguage = !snapshot.readOnly;
      if (showTranslate || showFixLanguage) {
        items.push({ type: "separator", id: "sep-tools" });
        if (showTranslate) {
          items.push({
            type: "item",
            id: "translate",
            label: t("editor.translateSelection"),
            icon: <Languages />,
            onSelect: () => {
              executeTextTranslateSelection(snapshot);
            },
          });
        }
        if (showFixLanguage) {
          items.push({
            type: "item",
            id: "fix-language",
            label: t("editor.fixLanguage"),
            shortcut: fixLanguageShortcut,
            icon: <Wrench />,
            onSelect: () => {
              executeTextFixLanguage(snapshot);
            },
          });
        }
      }
    }

    return items;
  }, [menuState, t, fixLanguageShortcut]);

  const actionableItems = useMemo(
    () => entries.filter((entry): entry is TextMenuActionEntry => entry.type === "item"),
    [entries],
  );

  const runAction = useCallback(
    (item: TextMenuActionEntry) => {
      if (item.disabled) return;
      closeMenu();
      void item.onSelect();
    },
    [closeMenu],
  );

  // Global capture-phase contextmenu listener & iframe bridge
  useEffect(() => {
    const handleContextMenu = (event: MouseEvent) => {
      if (event.defaultPrevented) return;

      // Ignore right-clicks directly on our own menu
      const menuEl = menuRef.current;
      if (menuEl && event.target instanceof Node && menuEl.contains(event.target)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      const opened = openMenuForTarget(event.target, event.clientX, event.clientY);
      if (opened) {
        event.preventDefault();
        event.stopPropagation();
      } else {
        closeMenu();
      }
    };

    const handleIframeOpen = (event: Event) => {
      const detail = (event as CustomEvent<IframeTextContextMenuEventDetail>).detail;
      if (!detail) return;
      openMenuForTarget(detail.target, detail.clientX, detail.clientY);
    };

    const handleExternalDismiss = () => {
      closeMenu();
    };

    window.addEventListener("contextmenu", handleContextMenu, true);
    window.addEventListener(TEXT_CONTEXT_MENU_IFRAME_OPEN_EVENT, handleIframeOpen);
    window.addEventListener(TEXT_CONTEXT_MENU_DISMISS_EVENT, handleExternalDismiss);

    return () => {
      window.removeEventListener("contextmenu", handleContextMenu, true);
      window.removeEventListener(TEXT_CONTEXT_MENU_IFRAME_OPEN_EVENT, handleIframeOpen);
      window.removeEventListener(TEXT_CONTEXT_MENU_DISMISS_EVENT, handleExternalDismiss);
    };
  }, [openMenuForTarget, closeMenu]);

  // Clamp menu within viewport immediately before paint
  useLayoutEffect(() => {
    if (!menuState || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const width = rect.width || 224;
    const height = rect.height || 260;
    const clamped = computeClampedMenuPosition(
      menuState.anchorX,
      menuState.anchorY,
      width,
      height,
      window.innerWidth || 1280,
      window.innerHeight || 720,
    );
    setPosition(clamped);
  }, [menuState, entries.length]);

  // Keep native pointerdown/mousedown inside the menu from blurring the text box
  // or bubbling to document (which would otherwise dismiss an open Radix Dialog/Popover).
  useEffect(() => {
    const menuEl = menuRef.current;
    if (!menuState || !menuEl) return;

    const keepFocusAndIsolateLayer = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };

    menuEl.addEventListener("pointerdown", keepFocusAndIsolateLayer);
    menuEl.addEventListener("mousedown", keepFocusAndIsolateLayer);

    return () => {
      menuEl.removeEventListener("pointerdown", keepFocusAndIsolateLayer);
      menuEl.removeEventListener("mousedown", keepFocusAndIsolateLayer);
    };
  }, [menuState]);

  // Dismiss on outside interaction, scroll, resize, blur, and handle keyboard navigation
  useEffect(() => {
    if (!menuState) return;

    const findNextEnabledIndex = (start: number, step: 1 | -1): number => {
      const len = actionableItems.length;
      if (len === 0) return -1;
      for (let i = 0; i < len; i++) {
        const candidate = (start + step * i + len) % len;
        if (!actionableItems[candidate]?.disabled) {
          return candidate;
        }
      }
      return -1;
    };

    const handleOutsidePointerDown = (event: MouseEvent | PointerEvent) => {
      const menuEl = menuRef.current;
      if (menuEl && event.target instanceof Node && menuEl.contains(event.target)) {
        return;
      }
      if (event.button === 2) {
        // Right-click elsewhere will either reopen for the new text target or dismiss in contextmenu
        return;
      }
      closeMenu();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        setHighlightedIndex((prev) => findNextEnabledIndex(prev < 0 ? 0 : prev + 1, 1));
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        setHighlightedIndex((prev) =>
          findNextEnabledIndex(prev < 0 ? actionableItems.length - 1 : prev - 1, -1),
        );
        return;
      }

      if (event.key === "Home") {
        event.preventDefault();
        event.stopPropagation();
        setHighlightedIndex(findNextEnabledIndex(0, 1));
        return;
      }

      if (event.key === "End") {
        event.preventDefault();
        event.stopPropagation();
        setHighlightedIndex(findNextEnabledIndex(actionableItems.length - 1, -1));
        return;
      }

      if ((event.key === "Enter" || event.key === " ") && highlightedIndex >= 0) {
        const selectedItem = actionableItems[highlightedIndex];
        if (selectedItem && !selectedItem.disabled) {
          event.preventDefault();
          event.stopPropagation();
          runAction(selectedItem);
          return;
        }
      }

      if (event.key === "Tab") {
        closeMenu();
        return;
      }

      // Close menu seamlessly if user resumes typing or invokes another shortcut
      if (!["Shift", "Control", "Alt", "Meta"].includes(event.key)) {
        closeMenu();
      }
    };

    const handleScroll = (event: Event) => {
      const menuEl = menuRef.current;
      if (menuEl && event.target instanceof Node && menuEl.contains(event.target)) {
        return;
      }
      closeMenu();
    };

    const handleDismiss = () => closeMenu();

    window.addEventListener("pointerdown", handleOutsidePointerDown, true);
    window.addEventListener("mousedown", handleOutsidePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleDismiss);
    window.addEventListener("blur", handleDismiss);

    return () => {
      window.removeEventListener("pointerdown", handleOutsidePointerDown, true);
      window.removeEventListener("mousedown", handleOutsidePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleDismiss);
      window.removeEventListener("blur", handleDismiss);
    };
  }, [menuState, actionableItems, highlightedIndex, closeMenu, runAction]);

  if (!menuState || !position || typeof document === "undefined") {
    return null;
  }

  let actionCounter = -1;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={t("common.textContextMenu")}
      data-luno-text-context-menu-popup="true"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      onMouseLeave={() => setHighlightedIndex(-1)}
      className={cn(
        "fixed z-[60] pointer-events-auto min-w-[14rem] w-max max-w-[20rem] overflow-hidden rounded-xl border border-border/80 bg-popover p-1.5 text-popover-foreground shadow-xl outline-none animate-in fade-in-0 zoom-in-95 duration-100",
      )}
    >
      {entries.map((entry) => {
        if (entry.type === "separator") {
          return (
            <div
              key={entry.id}
              role="separator"
              className="-mx-1 my-1 h-px bg-border/60"
            />
          );
        }

        actionCounter += 1;
        const currentIndex = actionCounter;
        const isHighlighted = highlightedIndex === currentIndex && !entry.disabled;
        const isDestructive = entry.variant === "destructive";

        return (
          <button
            key={entry.id}
            type="button"
            role="menuitem"
            tabIndex={-1}
            disabled={entry.disabled}
            data-disabled={entry.disabled ? "" : undefined}
            data-highlighted={isHighlighted ? "true" : undefined}
            data-variant={isDestructive ? "destructive" : undefined}
            onMouseEnter={() => {
              if (!entry.disabled) {
                setHighlightedIndex(currentIndex);
              }
            }}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              runAction(entry);
            }}
            className={cn(
              "relative flex w-full cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] outline-none transition-colors disabled:pointer-events-none disabled:opacity-50",
              isDestructive
                ? "text-destructive hover:bg-destructive/10 hover:text-destructive data-[highlighted=true]:bg-destructive/10 data-[highlighted=true]:text-destructive [&>svg]:text-destructive"
                : "hover:bg-primary/[0.08] hover:text-primary data-[highlighted=true]:bg-primary/15 data-[highlighted=true]:text-primary data-[highlighted=true]:font-medium [&>svg:not(.text-primary)]:text-muted-foreground hover:[&>svg]:text-primary data-[highlighted=true]:[&>svg]:text-primary",
              "[&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0",
            )}
          >
            {entry.icon}
            <span className="whitespace-nowrap">{entry.label}</span>
            {entry.shortcut && (
              <span className="ml-auto shrink-0 pl-4 text-[11px] text-muted-foreground/80">
                {entry.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}

export default GlobalTextContextMenu;
