import React, { useCallback, useState } from "react";
import { ChevronDown, ChevronUp } from "@/components/shared/AppIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/hooks/useTranslation";
import {
  DEFAULT_TABLE_COLS,
  DEFAULT_TABLE_ROWS,
  MAX_TABLE_COLS,
  MAX_TABLE_ROWS,
  MIN_TABLE_COLS,
  MIN_TABLE_ROWS,
  clampTableDimensions,
} from "./tableUtils";

export interface TableInsertConfig {
  rows: number;
  cols: number;
  withHeaderRow: boolean;
}

export interface TableInsertPickerProps {
  onInsert: (config: TableInsertConfig) => void;
  defaultRows?: number;
  defaultCols?: number;
  defaultWithHeaderRow?: boolean;
  className?: string;
}

const GRID_ROWS = 6;
const GRID_COLS = 8;

export const TableInsertPicker: React.FC<TableInsertPickerProps> = ({
  onInsert,
  defaultRows = DEFAULT_TABLE_ROWS,
  defaultCols = DEFAULT_TABLE_COLS,
  defaultWithHeaderRow = true,
  className = "",
}) => {
  const { t } = useTranslation();
  const [selectedRows, setSelectedRows] = useState(
    Math.max(1, Math.min(GRID_ROWS, defaultRows))
  );
  const [selectedCols, setSelectedCols] = useState(
    Math.max(1, Math.min(GRID_COLS, defaultCols))
  );
  const [withHeaderRow, setWithHeaderRow] = useState(defaultWithHeaderRow);
  const [showCustom, setShowCustom] = useState(false);
  const [customRows, setCustomRows] = useState(String(defaultRows));
  const [customCols, setCustomCols] = useState(String(defaultCols));

  const handleGridSelect = useCallback(
    (rows: number, cols: number) => {
      onInsert({ rows, cols, withHeaderRow });
    },
    [onInsert, withHeaderRow]
  );

  const handleCustomSubmit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      const parsedRows = parseInt(customRows, 10);
      const parsedCols = parseInt(customCols, 10);
      const { rows, cols } = clampTableDimensions(
        Number.isNaN(parsedRows) ? DEFAULT_TABLE_ROWS : parsedRows,
        Number.isNaN(parsedCols) ? DEFAULT_TABLE_COLS : parsedCols
      );
      onInsert({ rows, cols, withHeaderRow });
    },
    [customRows, customCols, onInsert, withHeaderRow]
  );

  const handleGridKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setSelectedCols((c) => Math.min(GRID_COLS, c + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSelectedCols((c) => Math.max(1, c - 1));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedRows((r) => Math.min(GRID_ROWS, r + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedRows((r) => Math.max(1, r - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleGridSelect(selectedRows, selectedCols);
      }
    },
    [handleGridSelect, selectedCols, selectedRows]
  );

  return (
    <div
      data-table-insert-picker="true"
      className={`w-[224px] select-none space-y-2.5 p-1 text-popover-foreground ${className}`}
    >
      {/* Header + Live Dimension Readout */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-xs font-semibold text-foreground">
          {t("editor.insertTable")}
        </span>
        <span
          data-table-picker-dimensions="true"
          className="text-[11px] font-medium tabular-nums text-primary"
        >
          {t("editor.tableDimensions", {
            rows: selectedRows,
            cols: selectedCols,
          })}
        </span>
      </div>

      {/* Interactive Hover / Keyboard Grid Matrix */}
      <div
        role="grid"
        aria-label={t("editor.insertTable")}
        tabIndex={0}
        onKeyDown={handleGridKeyDown}
        onMouseLeave={() => {
          setSelectedRows(Math.max(1, Math.min(GRID_ROWS, defaultRows)));
          setSelectedCols(Math.max(1, Math.min(GRID_COLS, defaultCols)));
        }}
        className="flex flex-col gap-1 rounded-lg border border-border/50 bg-muted/20 p-2 outline-none focus-visible:border-primary"
      >
        {Array.from({ length: GRID_ROWS }, (_, rowIdx) => {
          const row = rowIdx + 1;
          return (
            <div key={row} role="row" className="grid grid-cols-8 gap-1">
              {Array.from({ length: GRID_COLS }, (_, colIdx) => {
                const col = colIdx + 1;
                const isSelected = row <= selectedRows && col <= selectedCols;
                const isHeaderPreview = isSelected && withHeaderRow && row === 1;
                return (
                  <button
                    key={`${row}-${col}`}
                    type="button"
                    role="gridcell"
                    aria-label={t("editor.tableDimensions", { rows: row, cols: col })}
                    aria-selected={isSelected}
                    data-table-cell={`${row}x${col}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => {
                      setSelectedRows(row);
                      setSelectedCols(col);
                      setCustomRows(String(row));
                      setCustomCols(String(col));
                    }}
                    onFocus={() => {
                      setSelectedRows(row);
                      setSelectedCols(col);
                    }}
                    onClick={() => handleGridSelect(row, col)}
                    className={`h-[20px] w-[20px] rounded-[4px] border transition-colors cursor-pointer ${
                      isHeaderPreview
                        ? "border-primary bg-primary/35"
                        : isSelected
                        ? "border-primary/70 bg-primary/15"
                        : "border-border/70 bg-background/80 hover:border-primary/50"
                    }`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Header Row Toggle */}
      <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
        <span className="text-xs text-muted-foreground">
          {t("editor.toggleHeaderRow")}
        </span>
        <Switch
          checked={withHeaderRow}
          onCheckedChange={setWithHeaderRow}
          aria-label={t("editor.toggleHeaderRow")}
          className="scale-90 origin-right"
        />
      </div>

      {/* Expandable Custom Table Size (up to 20 x 12) */}
      <div className="border-t border-border/50 pt-1.5">
        <button
          type="button"
          onClick={() => setShowCustom((v) => !v)}
          className="flex w-full items-center justify-between rounded-lg px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-primary/[0.08] hover:text-primary"
        >
          <span>{t("editor.customTableSize")}</span>
          {showCustom ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
          )}
        </button>

        {showCustom && (
          <form onSubmit={handleCustomSubmit} noValidate className="mt-2 space-y-2 px-0.5 luno-tree-reveal">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">
                  {t("editor.tableRowsLabel")}
                </span>
                <Input
                  type="number"
                  min={MIN_TABLE_ROWS}
                  max={MAX_TABLE_ROWS}
                  value={customRows}
                  onChange={(e) => setCustomRows(e.target.value)}
                  className="h-8 rounded-lg px-2 text-xs tabular-nums"
                  aria-label={t("editor.tableRowsLabel")}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">
                  {t("editor.tableColsLabel")}
                </span>
                <Input
                  type="number"
                  min={MIN_TABLE_COLS}
                  max={MAX_TABLE_COLS}
                  value={customCols}
                  onChange={(e) => setCustomCols(e.target.value)}
                  className="h-8 rounded-lg px-2 text-xs tabular-nums"
                  aria-label={t("editor.tableColsLabel")}
                />
              </label>
            </div>
            <Button
              type="submit"
              size="sm"
              className="h-8 w-full rounded-lg text-xs"
            >
              {t("editor.insertTable")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};

export default TableInsertPicker;
