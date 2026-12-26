import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor as TiptapEditor } from "@tiptap/react";
import {
  ChevronUp,
  ChevronDown,
  Plus,
  Eraser,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Table as TableIcon,
  Copy,
  ChevronRight,
  Columns,
  Layers,
  AlignLeft,
  AlignCenter,
  AlignRight,
} from "@/components/shared/AppIcon";
import { useTranslation } from "@/hooks/useTranslation";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DeleteRowIcon } from "@/components/icons/DeleteRowIcon";
import { DeleteColumnIcon } from "@/components/icons/DeleteColumnIcon";
import { DeleteTableIcon } from "@/components/icons/DeleteTableIcon";
import {
  appendColumnToTableEnd,
  appendRowToTableEnd,
  clearActiveTableCellContents,
  duplicateActiveTableColumn,
  duplicateActiveTableRow,
  getActiveTableColumnAlignment,
  setTableColumnAlignment,
  type TableAlignment,
} from "./tableUtils";

interface ClippedRect {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

interface OverlayGeometry {
  tableRect: ClippedRect;
  cellRect: ClippedRect;
  /** Visible vertical segment of the right `+` bar clipped to the editor scroll viewport */
  rightBar: { top: number; left: number; height: number } | null;
  /** Visible horizontal segment of the bottom `+` bar clipped to the table wrapper & scroll viewport */
  bottomBar: { top: number; left: number; width: number } | null;
  /** Whether the active cell's top handle bar lies inside the visible scroll viewport */
  showTopHandle: boolean;
  /** Whether the active cell outline lies inside the visible scroll viewport */
  showCellOutline: boolean;
  /** Clipped outline rect for the active cell */
  clippedCellOutline: { top: number; left: number; width: number; height: number } | null;
}

function toClippedRect(r: DOMRect): ClippedRect {
  return {
    top: r.top,
    left: r.left,
    width: r.width,
    height: r.height,
    right: r.right,
    bottom: r.bottom,
  };
}

export function TableInteractiveOverlay({ editor }: { editor: TiptapEditor }) {
  const { t } = useTranslation();
  const [geometry, setGeometry] = useState<OverlayGeometry | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [duplicateSubmenuOpen, setDuplicateSubmenuOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const popoverRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  const scrollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopAutoScroll = useCallback(() => {
    if (scrollIntervalRef.current) {
      clearInterval(scrollIntervalRef.current);
      scrollIntervalRef.current = null;
    }
  }, []);

  const checkScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const hasScrollable = el.scrollHeight > el.clientHeight;
    setCanScrollUp(hasScrollable && el.scrollTop > 2);
    setCanScrollDown(hasScrollable && el.scrollTop < el.scrollHeight - el.clientHeight - 2);
  }, []);

  const startAutoScroll = useCallback(
    (direction: "up" | "down") => {
      stopAutoScroll();
      const step = () => {
        const el = scrollContainerRef.current;
        if (!el) return;
        el.scrollTop += direction === "up" ? -12 : 12;
        checkScroll();
      };
      step();
      scrollIntervalRef.current = setInterval(step, 30);
    },
    [checkScroll, stopAutoScroll]
  );

  const scrollMenu = useCallback(
    (direction: "up" | "down") => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const delta = direction === "up" ? -100 : 100;
      el.scrollBy({ top: delta, behavior: "smooth" });
      setTimeout(checkScroll, 150);
    },
    [checkScroll]
  );

  useEffect(() => {
    if (menuOpen) {
      setTimeout(checkScroll, 50);
    } else {
      stopAutoScroll();
      setCanScrollUp(false);
      setCanScrollDown(false);
    }
  }, [menuOpen, duplicateSubmenuOpen, checkScroll, stopAutoScroll]);

  useEffect(() => {
    if (!menuOpen) {
      setDuplicateSubmenuOpen(false);
    }
  }, [menuOpen]);

  // Click / Tap outside to dismiss popover menu
  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    return () => window.removeEventListener("pointerdown", handlePointerDown, true);
  }, [menuOpen]);

  const updatePositions = useCallback(() => {
    if (!editor || editor.isDestroyed || !editor.isActive("table")) {
      setGeometry((prev) => (prev !== null ? null : prev));
      return;
    }

    try {
      const { selection } = editor.state;
      const domAtPos = editor.view.domAtPos(selection.from);
      let node: Node | null = domAtPos.node;
      if (node && node.nodeType === Node.TEXT_NODE) {
        node = node.parentNode;
      }
      const tableEl = (node as HTMLElement)?.closest?.("table") as HTMLElement | null;

      if (!tableEl) {
        setGeometry((prev) => (prev !== null ? null : prev));
        return;
      }

      const rawTableRect = tableEl.getBoundingClientRect();
      if (rawTableRect.width <= 0 || rawTableRect.height <= 0) {
        setGeometry((prev) => (prev !== null ? null : prev));
        return;
      }

      const wrapperEl = tableEl.closest(".tableWrapper") as HTMLElement | null;
      const scrollEl =
        (editor.view.dom.closest(".editor-scroll-container") as HTMLElement | null) ||
        (editor.view.dom.closest(".overflow-y-auto") as HTMLElement | null);

      const viewportTop = scrollEl ? scrollEl.getBoundingClientRect().top : 0;
      const viewportBottom = scrollEl ? scrollEl.getBoundingClientRect().bottom : window.innerHeight;
      const viewportLeft = scrollEl ? scrollEl.getBoundingClientRect().left : 0;
      const viewportRight = scrollEl ? scrollEl.getBoundingClientRect().right : window.innerWidth;

      const wrapperRect = wrapperEl ? wrapperEl.getBoundingClientRect() : rawTableRect;
      const clipLeft = Math.max(viewportLeft, wrapperRect.left);
      const clipRight = Math.min(viewportRight, wrapperRect.right);

      // Determine active cell or multi-cell selection rect
      const selectedCells = tableEl.querySelectorAll("td.selectedCell, th.selectedCell");
      let rawCellRect: ClippedRect | null = null;

      if (selectedCells.length > 0) {
        let minTop = Infinity;
        let minLeft = Infinity;
        let maxRight = -Infinity;
        let maxBottom = -Infinity;

        selectedCells.forEach((cell) => {
          const r = cell.getBoundingClientRect();
          if (r.top < minTop) minTop = r.top;
          if (r.left < minLeft) minLeft = r.left;
          if (r.right > maxRight) maxRight = r.right;
          if (r.bottom > maxBottom) maxBottom = r.bottom;
        });

        rawCellRect = {
          top: minTop,
          left: minLeft,
          width: maxRight - minLeft,
          height: maxBottom - minTop,
          right: maxRight,
          bottom: maxBottom,
        };
      } else {
        const cellEl = (node as HTMLElement)?.closest?.("td, th") as HTMLElement | null;
        if (cellEl) {
          rawCellRect = toClippedRect(cellEl.getBoundingClientRect());
        }
      }

      if (!rawCellRect) {
        setGeometry((prev) => (prev !== null ? null : prev));
        return;
      }

      // Clip active cell outline to visible viewport & horizontal wrapper
      const outlineTop = Math.max(rawCellRect.top, viewportTop);
      const outlineBottom = Math.min(rawCellRect.bottom, viewportBottom);
      const outlineLeft = Math.max(rawCellRect.left, clipLeft);
      const outlineRight = Math.min(rawCellRect.right, clipRight);
      const showCellOutline = outlineBottom - outlineTop > 2 && outlineRight - outlineLeft > 2;
      const clippedCellOutline = showCellOutline
        ? {
            top: outlineTop,
            left: outlineLeft,
            width: outlineRight - outlineLeft,
            height: outlineBottom - outlineTop,
          }
        : null;

      const handleCenterX = rawCellRect.left + rawCellRect.width / 2;
      const showTopHandle =
        rawCellRect.top >= viewportTop + 2 &&
        rawCellRect.top <= viewportBottom - 4 &&
        handleCenterX >= clipLeft + 8 &&
        handleCenterX <= clipRight - 8;

      // Clip right `+` bar vertically to scroll viewport and place at visible right edge of table
      const rightBarTop = Math.max(rawTableRect.top, viewportTop + 2);
      const rightBarBottom = Math.min(rawTableRect.bottom, viewportBottom - 2);
      const visibleTableRight = Math.min(rawTableRect.right, clipRight);
      const rightBarLeft = visibleTableRight + 10;
      const rightBar =
        rightBarBottom - rightBarTop >= 18 && rightBarLeft + 16 <= viewportRight + 24
          ? {
              top: rightBarTop,
              left: rightBarLeft,
              height: rightBarBottom - rightBarTop,
            }
          : null;

      // Clip bottom `+` bar horizontally to visible wrapper and hide if scrolled out of viewport
      const bottomBarTop = rawTableRect.bottom + 10;
      const bottomBarLeft = Math.max(rawTableRect.left, clipLeft);
      const bottomBarRight = Math.min(rawTableRect.right, clipRight);
      const bottomBar =
        bottomBarTop >= viewportTop &&
        bottomBarTop + 16 <= viewportBottom &&
        bottomBarRight - bottomBarLeft >= 24
          ? {
              top: bottomBarTop,
              left: bottomBarLeft,
              width: bottomBarRight - bottomBarLeft,
            }
          : null;

      setGeometry({
        tableRect: toClippedRect(rawTableRect),
        cellRect: rawCellRect,
        rightBar,
        bottomBar,
        showTopHandle,
        showCellOutline,
        clippedCellOutline,
      });
    } catch {
      setGeometry((prev) => (prev !== null ? null : prev));
    }
  }, [editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    updatePositions();

    const handleSelectionUpdate = () => updatePositions();
    const handleTransaction = () => {
      if (editor.isActive("table")) {
        updatePositions();
      } else {
        setMenuOpen(false);
        setGeometry((prev) => (prev !== null ? null : prev));
      }
    };
    const handleDragResizeSync = (e: MouseEvent) => {
      if (e.buttons !== 1) return;
      if (editor.view?.dom?.classList?.contains("resize-cursor")) {
        updatePositions();
      }
    };

    editor.on("selectionUpdate", handleSelectionUpdate);
    editor.on("transaction", handleTransaction);
    window.addEventListener("scroll", handleSelectionUpdate, true);
    window.addEventListener("resize", handleSelectionUpdate);
    window.addEventListener("mousemove", handleDragResizeSync, true);
    window.addEventListener("mouseup", handleSelectionUpdate, true);

    return () => {
      if (!editor.isDestroyed) {
        editor.off("selectionUpdate", handleSelectionUpdate);
        editor.off("transaction", handleTransaction);
      }
      window.removeEventListener("scroll", handleSelectionUpdate, true);
      window.removeEventListener("resize", handleSelectionUpdate);
      window.removeEventListener("mousemove", handleDragResizeSync, true);
      window.removeEventListener("mouseup", handleSelectionUpdate, true);
    };
  }, [editor, updatePositions]);

  let isMultiSelection = false;
  try {
    if (editor && !editor.isDestroyed && geometry) {
      const { selection } = editor.state;
      const domAtPos = editor.view.domAtPos(selection.from);
      let node: Node | null = domAtPos.node;
      if (node && node.nodeType === Node.TEXT_NODE) {
        node = node.parentNode;
      }
      const tableEl = (node as HTMLElement)?.closest?.("table") as HTMLElement | null;
      if (tableEl) {
        isMultiSelection = tableEl.querySelectorAll("td.selectedCell, th.selectedCell").length > 1;
      }
    }
  } catch {
    // fallback
  }

  const canMerge = editor?.can()?.mergeCells();
  const canSplit = editor?.can()?.splitCell();
  const activeAlignment: TableAlignment =
    editor && !editor.isDestroyed && editor.isActive("table")
      ? getActiveTableColumnAlignment(editor)
      : "left";

  const items = useMemo(() => {
    if (!editor || editor.isDestroyed) return [];
    return [
      {
        id: "toggleHeaderRow",
        label: t("editor.toggleHeaderRow"),
        icon: <TableIcon className="h-4 w-4 shrink-0" />,
        action: () => editor.chain().focus(undefined, { scrollIntoView: false }).toggleHeaderRow().run(),
      },
      {
        id: "toggleHeaderColumn",
        label: t("editor.toggleHeaderColumn"),
        icon: <Columns className="h-4 w-4 shrink-0" />,
        action: () => editor.chain().focus(undefined, { scrollIntoView: false }).toggleHeaderColumn().run(),
      },
      ...(isMultiSelection || canMerge
        ? [
            {
              id: "mergeCells",
              label: t("editor.mergeCells"),
              icon: <Layers className="h-4 w-4 shrink-0" />,
              action: () => editor.chain().focus(undefined, { scrollIntoView: false }).mergeCells().run(),
            },
          ]
        : []),
      ...(canSplit
        ? [
            {
              id: "splitCell",
              label: t("editor.splitCell"),
              icon: <Layers className="h-4 w-4 shrink-0" />,
              action: () => editor.chain().focus(undefined, { scrollIntoView: false }).splitCell().run(),
            },
          ]
        : []),
      {
        id: "addColumnBefore",
        label: t("editor.addColumnLeft"),
        icon: <ArrowLeft className="h-4 w-4 shrink-0" />,
        action: () => editor.chain().focus(undefined, { scrollIntoView: false }).addColumnBefore().run(),
      },
      {
        id: "addColumnAfter",
        label: t("editor.addColumnRight"),
        icon: <ArrowRight className="h-4 w-4 shrink-0" />,
        action: () => editor.chain().focus(undefined, { scrollIntoView: false }).addColumnAfter().run(),
      },
      {
        id: "addRowBefore",
        label: t("editor.addRowAbove"),
        icon: <ArrowUp className="h-4 w-4 shrink-0" />,
        action: () => editor.chain().focus(undefined, { scrollIntoView: false }).addRowBefore().run(),
      },
      {
        id: "addRowAfter",
        label: t("editor.addRowBelow"),
        icon: <ArrowDown className="h-4 w-4 shrink-0" />,
        action: () => editor.chain().focus(undefined, { scrollIntoView: false }).addRowAfter().run(),
      },
      {
        id: "clearContents",
        label: t("editor.clearContents"),
        icon: <Eraser className="h-4 w-4 shrink-0" />,
        action: () => {
          clearActiveTableCellContents(editor);
        },
      },
      {
        id: "deleteRow",
        label: t("editor.deleteRow"),
        icon: <DeleteRowIcon className="h-4 w-4 shrink-0" />,
        danger: true,
        action: () => editor.chain().focus(undefined, { scrollIntoView: false }).deleteRow().run(),
      },
      {
        id: "deleteColumn",
        label: t("editor.deleteColumn"),
        icon: <DeleteColumnIcon className="h-4 w-4 shrink-0" />,
        danger: true,
        action: () => editor.chain().focus(undefined, { scrollIntoView: false }).deleteColumn().run(),
      },
      {
        id: "deleteTable",
        label: t("editor.deleteTable"),
        icon: <DeleteTableIcon className="h-4 w-4 shrink-0" />,
        danger: true,
        action: () => editor.chain().focus(undefined, { scrollIntoView: false }).deleteTable().run(),
      },
    ];
  }, [editor, isMultiSelection, canMerge, canSplit, t]);

  const duplicateActiveRow = useCallback(() => {
    if (!duplicateActiveTableRow(editor)) {
      editor.chain().focus(undefined, { scrollIntoView: false }).addRowAfter().run();
    }
  }, [editor]);

  const duplicateActiveColumn = useCallback(() => {
    if (!duplicateActiveTableColumn(editor)) {
      editor.chain().focus(undefined, { scrollIntoView: false }).addColumnAfter().run();
    }
  }, [editor]);

  const normalItems = useMemo(() => items.filter((item) => !item.danger), [items]);
  const dangerItems = useMemo(() => items.filter((item) => item.danger), [items]);

  const allFlatItems = useMemo(() => {
    const list: Array<{ id: string; label: string; icon: React.ReactNode; danger?: boolean; action: () => void }> = [];
    normalItems.forEach((item) => list.push(item));
    list.push({
      id: "duplicate",
      label: t("editor.duplicate"),
      icon: <Copy className="h-4 w-4 shrink-0" />,
      action: () => setDuplicateSubmenuOpen((v) => !v),
    });
    if (duplicateSubmenuOpen) {
      list.push({
        id: "duplicateRow",
        label: t("editor.duplicateRow"),
        icon: <Copy className="h-4 w-4 shrink-0 opacity-70" />,
        action: () => {
          duplicateActiveRow();
          setMenuOpen(false);
          setDuplicateSubmenuOpen(false);
        },
      });
      list.push({
        id: "duplicateColumn",
        label: t("editor.duplicateColumn"),
        icon: <Copy className="h-4 w-4 shrink-0 opacity-70" />,
        action: () => {
          duplicateActiveColumn();
          setMenuOpen(false);
          setDuplicateSubmenuOpen(false);
        },
      });
    }
    dangerItems.forEach((item) => list.push(item));
    return list;
  }, [normalItems, duplicateSubmenuOpen, dangerItems, duplicateActiveRow, duplicateActiveColumn, t]);

  useEffect(() => {
    setSelectedIndex(-1);
  }, [menuOpen, duplicateSubmenuOpen]);

  // Arrow up/down & Enter/Escape keyboard navigation
  useEffect(() => {
    if (!menuOpen || allFlatItems.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev < 0 ? 0 : (prev + 1) % allFlatItems.length));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < 0 ? allFlatItems.length - 1 : (prev - 1 + allFlatItems.length) % allFlatItems.length
        );
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (selectedIndex >= 0) {
          const selected = allFlatItems[selectedIndex];
          if (selected) {
            selected.action();
            if (selected.id !== "duplicate") {
              setMenuOpen(false);
            }
          }
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        setMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [menuOpen, selectedIndex, allFlatItems]);

  useEffect(() => {
    if (!menuOpen || selectedIndex < 0 || !scrollContainerRef.current) return;
    const activeEl = scrollContainerRef.current.querySelector(`[data-flat-index="${selectedIndex}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex, menuOpen]);

  if (!editor || !editor.isEditable || editor.isDestroyed || !editor.isActive("table") || !geometry) {
    return null;
  }

  const { cellRect, rightBar, bottomBar, showTopHandle, clippedCellOutline } = geometry;
  let currentFlatIndex = 0;

  const clampedMenuTop = Math.max(8, Math.min(menuPos.top, window.innerHeight - 360));
  const clampedMenuLeft = Math.max(8, Math.min(menuPos.left, window.innerWidth - 240));

  return (
    <>
      {/* Active Focused Cell Blue Outline */}
      {clippedCellOutline && (
        <div
          className="fixed pointer-events-none z-20 border-2 border-primary rounded-[2px]"
          style={{
            top: `${clippedCellOutline.top}px`,
            left: `${clippedCellOutline.left}px`,
            width: `${clippedCellOutline.width}px`,
            height: `${clippedCellOutline.height}px`,
          }}
        />
      )}

      {/* Column Handle Bar */}
      {showTopHandle && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={t("editor.tableOptions")}
              data-table-handle="true"
              className="fixed z-20 cursor-pointer rounded-full bg-primary shadow-sm hover:scale-110 transition-transform -translate-x-1/2 -translate-y-1/2 border-0 p-0"
              style={{
                top: `${cellRect.top + 1}px`,
                left: `${cellRect.left + cellRect.width / 2}px`,
                width: "20px",
                height: "6px",
              }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                setMenuPos({ top: cellRect.top + 10, left: cellRect.left + cellRect.width / 2 - 112 });
                setMenuOpen((v) => !v);
              }}
            />
          </TooltipTrigger>
          <TooltipContent>{t("editor.tableOptions")}</TooltipContent>
        </Tooltip>
      )}

      {/* Right Margin Plus Button (+) to append Column at far right of table */}
      {rightBar && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={t("editor.addColumnEnd")}
              data-table-add-col="true"
              className="fixed z-20 flex items-center justify-center rounded-lg border border-border/80 bg-popover/90 text-muted-foreground hover:text-primary hover:border-primary/50 hover:bg-accent/10 cursor-pointer shadow-sm transition-all p-0"
              style={{
                top: `${rightBar.top}px`,
                left: `${rightBar.left}px`,
                width: "16px",
                height: `${rightBar.height}px`,
              }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                appendColumnToTableEnd(editor);
                setTimeout(updatePositions, 50);
              }}
            >
              <Plus className="h-3 w-3" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{t("editor.addColumnEnd")}</TooltipContent>
        </Tooltip>
      )}

      {/* Bottom Margin Plus Button (+) to append Row at very bottom of table */}
      {bottomBar && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={t("editor.addRowEnd")}
              data-table-add-row="true"
              className="fixed z-20 flex items-center justify-center rounded-lg border border-border/80 bg-popover/90 text-muted-foreground hover:text-primary hover:border-primary/50 hover:bg-accent/10 cursor-pointer shadow-sm transition-all p-0"
              style={{
                top: `${bottomBar.top}px`,
                left: `${bottomBar.left}px`,
                width: `${bottomBar.width}px`,
                height: "16px",
              }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                appendRowToTableEnd(editor);
                setTimeout(updatePositions, 50);
              }}
            >
              <Plus className="h-3 w-3" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{t("editor.addRowEnd")}</TooltipContent>
        </Tooltip>
      )}

      {/* Floating Actions Popover Card */}
      {menuOpen && (
        <div
          ref={popoverRef}
          data-slash-menu="true"
          data-table-actions-menu="true"
          className="fixed z-[60] w-56 rounded-xl border border-border/80 bg-popover p-1.5 shadow-xl animate-in fade-in-80 zoom-in-95 flex flex-col max-h-80 overflow-hidden text-popover-foreground select-none"
          style={{
            top: `${clampedMenuTop}px`,
            left: `${clampedMenuLeft}px`,
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 text-xs font-semibold text-muted-foreground tracking-wider border-b border-border/40 shrink-0">
            {t("editor.tableOptions")}
          </div>

          {/* Quick Column Alignment Strip */}
          <div className="flex items-center justify-between gap-1 px-2 py-1.5 border-b border-border/40 shrink-0">
            <span className="text-[11px] font-medium text-muted-foreground pl-1">
              {t("editor.columnAlignment")}
            </span>
            <div className="flex items-center gap-0.5">
              {(
                [
                  { id: "left" as const, icon: AlignLeft, label: t("editor.alignLeft") },
                  { id: "center" as const, icon: AlignCenter, label: t("editor.alignCenter") },
                  { id: "right" as const, icon: AlignRight, label: t("editor.alignRight") },
                ] as const
              ).map(({ id, icon: IconComp, label }) => {
                const isActive = activeAlignment === id;
                return (
                  <Tooltip key={id}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={label}
                        aria-pressed={isActive}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setTableColumnAlignment(editor, id);
                          setMenuOpen(false);
                        }}
                        className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors cursor-pointer ${
                          isActive
                            ? "bg-primary/15 text-primary"
                            : "text-muted-foreground hover:bg-primary/[0.08] hover:text-primary"
                        }`}
                      >
                        <IconComp className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{label}</TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          </div>

          {canScrollUp && (
            <div
              role="button"
              tabIndex={-1}
              onMouseEnter={() => startAutoScroll("up")}
              onMouseLeave={stopAutoScroll}
              onClick={() => scrollMenu("up")}
              className="flex cursor-default items-center justify-center py-1 shrink-0 text-muted-foreground select-none"
            >
              <ChevronUp className="h-4 w-4" />
            </div>
          )}

          <div
            ref={scrollContainerRef}
            onScroll={checkScroll}
            className="overflow-y-auto no-scrollbar flex-1 py-1"
          >
            {normalItems.map((item) => {
              const flatIndex = currentFlatIndex++;
              const isSelected = flatIndex === selectedIndex;
              return (
                <div
                  key={item.id}
                  data-flat-index={flatIndex}
                  data-selected={isSelected ? "true" : undefined}
                  role="button"
                  tabIndex={0}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors select-none [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground ${
                    isSelected
                      ? "bg-primary/15 text-primary font-medium [&>svg]:text-primary hover:bg-primary/[0.08] hover:text-primary hover:[&>svg]:text-primary hover:[&_svg]:text-primary"
                      : "text-foreground font-normal hover:bg-primary/[0.08] hover:text-primary hover:[&>svg]:text-primary hover:[&_svg]:text-primary"
                  }`}
                  onMouseEnter={() => setSelectedIndex(flatIndex)}
                  onClick={() => {
                    item.action();
                    setMenuOpen(false);
                  }}
                >
                  {item.icon}
                  <span className="truncate flex-1">{item.label}</span>
                </div>
              );
            })}

            {/* Duplicate Waterfall Submenu */}
            {(() => {
              const duplicateFlatIndex = currentFlatIndex++;
              const isDuplicateSelected = duplicateFlatIndex === selectedIndex;
              return (
                <>
                  <div
                    data-flat-index={duplicateFlatIndex}
                    data-selected={isDuplicateSelected ? "true" : undefined}
                    role="button"
                    tabIndex={0}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors select-none [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground ${
                      isDuplicateSelected
                        ? "bg-primary/15 text-primary font-medium [&>svg]:text-primary hover:bg-primary/[0.08] hover:text-primary hover:[&>svg]:text-primary hover:[&_svg]:text-primary"
                        : "text-foreground font-normal hover:bg-primary/[0.08] hover:text-primary hover:[&>svg]:text-primary hover:[&_svg]:text-primary"
                    }`}
                    onMouseEnter={() => setSelectedIndex(duplicateFlatIndex)}
                    onClick={() => setDuplicateSubmenuOpen((v) => !v)}
                  >
                    <Copy className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate flex-1">{t("editor.duplicate")}</span>
                    <ChevronRight
                      className={`ml-auto h-4 w-4 shrink-0 opacity-60 transition-transform ${
                        duplicateSubmenuOpen ? "rotate-90" : ""
                      }`}
                    />
                  </div>

                  {duplicateSubmenuOpen && (
                    <div className="my-0.5 space-y-0.5 animate-in fade-in-50 slide-in-from-top-1">
                      {(() => {
                        const dupRowIndex = currentFlatIndex++;
                        const isDupRowSelected = dupRowIndex === selectedIndex;
                        return (
                          <div
                            data-flat-index={dupRowIndex}
                            data-selected={isDupRowSelected ? "true" : undefined}
                            role="button"
                            tabIndex={0}
                            className={`ml-4 flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors select-none [&>svg]:text-muted-foreground ${
                              isDupRowSelected
                                ? "bg-primary/15 text-primary font-medium [&>svg]:text-primary hover:bg-primary/[0.08] hover:text-primary hover:[&>svg]:text-primary hover:[&_svg]:text-primary"
                                : "text-foreground/90 font-normal hover:bg-primary/[0.08] hover:text-primary hover:[&>svg]:text-primary hover:[&_svg]:text-primary"
                            }`}
                            onMouseEnter={() => setSelectedIndex(dupRowIndex)}
                            onClick={() => {
                              duplicateActiveRow();
                              setMenuOpen(false);
                              setDuplicateSubmenuOpen(false);
                            }}
                          >
                            <Copy className="h-4 w-4 shrink-0 opacity-70" />
                            <span className="truncate flex-1">{t("editor.duplicateRow")}</span>
                          </div>
                        );
                      })()}
                      {(() => {
                        const dupColIndex = currentFlatIndex++;
                        const isDupColSelected = dupColIndex === selectedIndex;
                        return (
                          <div
                            data-flat-index={dupColIndex}
                            data-selected={isDupColSelected ? "true" : undefined}
                            role="button"
                            tabIndex={0}
                            className={`ml-4 flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors select-none [&>svg]:text-muted-foreground ${
                              isDupColSelected
                                ? "bg-primary/15 text-primary font-medium [&>svg]:text-primary hover:bg-primary/[0.08] hover:text-primary hover:[&>svg]:text-primary hover:[&_svg]:text-primary"
                                : "text-foreground/90 font-normal hover:bg-primary/[0.08] hover:text-primary hover:[&>svg]:text-primary hover:[&_svg]:text-primary"
                            }`}
                            onMouseEnter={() => setSelectedIndex(dupColIndex)}
                            onClick={() => {
                              duplicateActiveColumn();
                              setMenuOpen(false);
                              setDuplicateSubmenuOpen(false);
                            }}
                          >
                            <Copy className="h-4 w-4 shrink-0 opacity-70" />
                            <span className="truncate flex-1">{t("editor.duplicateColumn")}</span>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </>
              );
            })()}

            {dangerItems.length > 0 && (
              <>
                <div className="-mx-1 my-1 h-px bg-border/60" />
                <div className="px-3 py-1.5 text-xs font-semibold text-muted-foreground tracking-wider shrink-0">
                  {t("editor.deleteActions")}
                </div>
                {dangerItems.map((item) => {
                  const flatIndex = currentFlatIndex++;
                  const isSelected = flatIndex === selectedIndex;
                  return (
                    <div
                      key={item.id}
                      data-flat-index={flatIndex}
                      data-selected={isSelected ? "true" : undefined}
                      role="button"
                      tabIndex={0}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors select-none [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 ${
                        isSelected
                          ? "bg-destructive/10 text-destructive font-medium"
                          : "text-destructive font-normal hover:bg-destructive/10 hover:text-destructive"
                      }`}
                      onMouseEnter={() => setSelectedIndex(flatIndex)}
                      onClick={() => {
                        item.action();
                        setMenuOpen(false);
                      }}
                    >
                      {item.icon}
                      <span className="truncate flex-1">{item.label}</span>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {canScrollDown && (
            <div
              role="button"
              tabIndex={-1}
              onMouseEnter={() => startAutoScroll("down")}
              onMouseLeave={stopAutoScroll}
              onClick={() => scrollMenu("down")}
              className="flex cursor-default items-center justify-center py-1 shrink-0 text-muted-foreground select-none"
            >
              <ChevronDown className="h-4 w-4" />
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default TableInteractiveOverlay;
