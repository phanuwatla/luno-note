import type { Editor as TiptapEditor } from "@tiptap/react";
import type { Editor as CoreEditor } from "@tiptap/core";
import { Fragment, type Node as PMNode, type Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey, Selection, TextSelection } from "@tiptap/pm/state";
import {
  CellSelection,
  TableMap,
  addColumnAfter,
  addRowAfter,
  columnResizingPluginKey,
} from "@tiptap/pm/tables";
import { collapseBlockInTransaction, livePreviewPluginKey } from "./extensions/livePreview";

export type TableAlignment = "left" | "center" | "right";
export type AnyTiptapEditor = TiptapEditor | CoreEditor;

export const DEFAULT_TABLE_ROWS = 3;
export const DEFAULT_TABLE_COLS = 3;
export const MIN_TABLE_ROWS = 1;
export const MAX_TABLE_ROWS = 20;
export const MIN_TABLE_COLS = 1;
export const MAX_TABLE_COLS = 12;

export interface InsertTableOptions {
  rows?: number;
  cols?: number;
  withHeaderRow?: boolean;
  /** When true (default), protects a document title <h1> at pos 0 from being split or replaced */
  protectTitleH1?: boolean;
  /** Optional header cell texts (e.g. from GFM pipe-table auto-conversion) */
  headerTexts?: string[];
  /** Optional body row texts */
  bodyRows?: string[][];
  /** Optional per-column alignments */
  alignments?: Array<TableAlignment | null>;
  /** Place cursor in row 0 col 0 (default) or first body cell (row 1 col 0) */
  focusTarget?: "firstCell" | "firstBodyCell";
}

export interface ParsedSlashTableQuery {
  rows: number;
  cols: number;
  hasExplicitSize: boolean;
}

export function clampTableDimensions(rows?: number, cols?: number): { rows: number; cols: number } {
  const safeRows = Number.isFinite(rows) ? Math.round(rows as number) : DEFAULT_TABLE_ROWS;
  const safeCols = Number.isFinite(cols) ? Math.round(cols as number) : DEFAULT_TABLE_COLS;
  return {
    rows: Math.max(MIN_TABLE_ROWS, Math.min(MAX_TABLE_ROWS, safeRows)),
    cols: Math.max(MIN_TABLE_COLS, Math.min(MAX_TABLE_COLS, safeCols)),
  };
}

/**
 * Checks whether a single Markdown line is a valid GFM table delimiter row
 * such as `| --- | --- |`, `| :--- | :---: | ---: |`, or `--- | ---`.
 */
export function isGfmTableDelimiterRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.includes("|") || !trimmed.includes("-")) {
    return false;
  }
  const inner = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  const cells = inner.split("|");
  if (cells.length === 0) return false;
  if (!trimmed.startsWith("|") && !trimmed.endsWith("|") && cells.length < 2) {
    return false;
  }
  return cells.every((cell) => /^\s*:?-{1,}:?\s*$/.test(cell));
}

/**
 * Checks whether a single Markdown line could be a GFM table header or body row.
 */
export function isGfmTableRowCandidate(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.includes("|")) return false;
  if (/^(?:>|#{1,6}\s|```|~~~)/.test(trimmed)) return false;
  return true;
}

/**
 * Returns the set of 0-based line indices that belong to valid GFM Markdown tables
 * (skipping fenced code blocks). Empty cells like `|  |  |  |` inside a valid table
 * are included so they are never stripped or converted into stray blank paragraphs.
 */
export function findGfmTableLineIndices(lines: string[]): Set<number> {
  const tableLineIndices = new Set<number>();
  let inFencedCode = false;
  let fenceChar = "";
  let fenceLength = 0;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fenceMatch = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const fenceStr = fenceMatch[2];
      if (!inFencedCode) {
        inFencedCode = true;
        fenceChar = fenceStr[0];
        fenceLength = fenceStr.length;
        i++;
        continue;
      } else if (fenceStr[0] === fenceChar && fenceStr.length >= fenceLength && !fenceMatch[3].trim()) {
        inFencedCode = false;
        fenceChar = "";
        fenceLength = 0;
        i++;
        continue;
      }
    }

    if (inFencedCode) {
      i++;
      continue;
    }

    if (
      i > 0 &&
      isGfmTableDelimiterRow(line) &&
      isGfmTableRowCandidate(lines[i - 1]) &&
      !isGfmTableDelimiterRow(lines[i - 1])
    ) {
      tableLineIndices.add(i - 1);
      tableLineIndices.add(i);
      let j = i + 1;
      while (j < lines.length && isGfmTableRowCandidate(lines[j])) {
        // Stop if a new fenced code block starts
        if (/^\s*(?:`{3,}|~{3,})/.test(lines[j])) break;
        tableLineIndices.add(j);
        j++;
      }
      i = j;
      continue;
    }

    i++;
  }

  return tableLineIndices;
}

/**
 * Parses GFM delimiter row cells into column alignments (`left`, `center`, `right`, or `null`).
 */
export function parseGfmTableColumnAlignments(delimiterLine: string): Array<TableAlignment | null> {
  const trimmed = delimiterLine.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((raw) => {
    const cell = raw.trim();
    const startsColon = cell.startsWith(":");
    const endsColon = cell.endsWith(":");
    if (startsColon && endsColon) return "center";
    if (endsColon) return "right";
    if (startsColon) return "left";
    return null;
  });
}

/**
 * Splits a GFM pipe-table row into cell strings, preserving escaped pipes (`\|`).
 */
export function parseGfmTableRowCells(line: string): string[] {
  const trimmed = line.trim();
  const withoutLeading = trimmed.startsWith("|") ? trimmed.slice(1) : trimmed;
  const withoutOuter =
    withoutLeading.endsWith("|") && !withoutLeading.endsWith("\\|")
      ? withoutLeading.slice(0, -1)
      : withoutLeading;

  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < withoutOuter.length; i++) {
    const ch = withoutOuter[i];
    if (ch === "\\" && withoutOuter[i + 1] === "|") {
      current += "|";
      i++;
    } else if (ch === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Detects whether a plain-text clipboard payload is a standalone GFM Markdown table
 * (e.g. copied from GitHub, ChatGPT, Claude, Obsidian, or another Markdown document).
 */
export function isStandaloneMarkdownTableText(text: string): boolean {
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return false;
  const lines = normalized.split("\n");
  if (lines.length < 2) return false;
  if (!isGfmTableRowCandidate(lines[0]) || !isGfmTableDelimiterRow(lines[1])) {
    return false;
  }
  const delimiterCols = parseGfmTableColumnAlignments(lines[1]).length;
  const headerCols = parseGfmTableRowCells(lines[0]).length;
  if (delimiterCols < 1 || headerCols !== delimiterCols) {
    return false;
  }
  for (let i = 2; i < lines.length; i++) {
    if (!lines[i].trim() || !isGfmTableRowCandidate(lines[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Parses slash queries for table insertion, supporting both plain `/table` / `/ตาราง`
 * and explicit dimension syntax like `/table 4x3`, `/table4x3`, `/table 4×5`, `/ตาราง 5x2`.
 */
export function parseSlashTableQuery(rawQuery: string): ParsedSlashTableQuery | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;

  const exactMatch = q.match(/^(?:table|grid|ตาราง)\s*(\d+)\s*[x×*]\s*(\d+)$/i);
  if (exactMatch) {
    const parsedRows = parseInt(exactMatch[1], 10);
    const parsedCols = parseInt(exactMatch[2], 10);
    if (!Number.isNaN(parsedRows) && !Number.isNaN(parsedCols)) {
      const { rows, cols } = clampTableDimensions(parsedRows, parsedCols);
      return { rows, cols, hasExplicitSize: true };
    }
  }

  return null;
}

/**
 * Returns true if the partial slash query is a table-size command in progress
 * (so typing `/table 4x3` with a space keeps the slash menu open).
 */
export function isSlashTableQueryInProgress(rawQuery: string): boolean {
  return /^(?:table|grid|ตาราง)\s+\d*(?:[x×*]\d*)?$/i.test(rawQuery);
}

/**
 * Builds a ProseMirror table node with optional pre-populated header/body cells and column alignments.
 */
export function buildTableNode(
  schema: Schema,
  options?: {
    rows?: number;
    cols?: number;
    withHeaderRow?: boolean;
    headerTexts?: string[];
    bodyRows?: string[][];
    alignments?: Array<TableAlignment | null>;
  }
): PMNode | null {
  const tableType = schema.nodes.table;
  const rowType = schema.nodes.tableRow;
  const headerType = schema.nodes.tableHeader;
  const cellType = schema.nodes.tableCell;
  const paragraphType = schema.nodes.paragraph;

  if (!tableType || !rowType || !cellType || !paragraphType) {
    return null;
  }

  const withHeaderRow = options?.withHeaderRow ?? true;
  const { rows, cols } = clampTableDimensions(options?.rows, options?.cols);
  const alignments = options?.alignments ?? [];

  const createCellNode = (isHeader: boolean, colIndex: number, text?: string): PMNode => {
    const type = isHeader && headerType ? headerType : cellType;
    const align = alignments[colIndex] ?? null;
    const cellAttrs = align ? { align } : null;
    const paragraphAttrs = align ? { textAlign: align } : null;
    const contentText = text && text.length > 0 ? [schema.text(text)] : undefined;
    const paragraphNode = paragraphType.create(paragraphAttrs, contentText);
    return type.createChecked(cellAttrs, [paragraphNode]);
  };

  const rowNodes: PMNode[] = [];
  for (let r = 0; r < rows; r++) {
    const isHeader = withHeaderRow && r === 0;
    const bodyIndex = withHeaderRow ? r - 1 : r;
    const rowTexts = isHeader ? options?.headerTexts : options?.bodyRows?.[bodyIndex];
    const cells: PMNode[] = [];
    for (let c = 0; c < cols; c++) {
      cells.push(createCellNode(isHeader, c, rowTexts?.[c]));
    }
    rowNodes.push(rowType.createChecked(null, cells));
  }

  return tableType.createChecked(null, rowNodes);
}

/**
 * Finds the innermost (or outermost) enclosing `table` node around the current selection.
 */
export function findEnclosingTable(
  editor: AnyTiptapEditor | null | undefined,
  mode: "innermost" | "outermost" = "innermost"
): { node: PMNode; pos: number; start: number; after: number; depth: number } | null {
  if (!editor || editor.isDestroyed || !editor.state) return null;
  const { $from } = editor.state.selection;
  let found: { node: PMNode; pos: number; start: number; after: number; depth: number } | null = null;
  for (let d = $from.depth; d >= 1; d--) {
    const node = $from.node(d);
    if (node.type.name === "table") {
      found = {
        node,
        pos: $from.before(d),
        start: $from.start(d),
        after: $from.after(d),
        depth: d,
      };
      if (mode === "innermost") return found;
    }
  }
  return found;
}

/**
 * Safely and intelligently inserts a table matching modern editor UX (Notion, Word, Google Docs, Typora):
 * - Protects the document Title `<h1>` at pos 0 (inserts below title instead of splitting/replacing it)
 * - Never creates nested tables (inserts cleanly after the active table)
 * - Replaces an empty paragraph without leaving stray blank lines
 * - Splits mid-paragraph or inserts cleanly after a non-empty block without losing text
 * - Always guarantees an editable paragraph below the table when inserted at document end (or before another non-textblock)
 * - Places cursor cleanly inside the first cell (or first body cell) in a single atomic undoable transaction
 */
export function insertSmartTable(
  editor: AnyTiptapEditor | null | undefined,
  options?: InsertTableOptions
): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) {
    return false;
  }

  const { state, view } = editor;
  const { schema } = state;
  const paragraphType = schema.nodes.paragraph;
  if (!paragraphType) return false;

  const tableNode = buildTableNode(schema, {
    rows: options?.rows ?? DEFAULT_TABLE_ROWS,
    cols: options?.cols ?? DEFAULT_TABLE_COLS,
    withHeaderRow: options?.withHeaderRow ?? true,
    headerTexts: options?.headerTexts,
    bodyRows: options?.bodyRows,
    alignments: options?.alignments,
  });
  if (!tableNode) return false;

  const tr = state.tr;

  // Collapse active LivePreview block first so raw markdown isn't left behind
  const lpState = state.plugins ? livePreviewPluginKey.getState(state) : undefined;
  if (lpState?.activeBlock) {
    collapseBlockInTransaction(tr, lpState.activeBlock, schema);
    tr.setMeta(livePreviewPluginKey, { activeBlock: null });
  }

  const sel = tr.selection;
  const $from = sel.$from;
  const protectTitleH1 = options?.protectTitleH1 !== false;

  const isInTitleH1 =
    protectTitleH1 &&
    $from.depth >= 1 &&
    $from.before(1) === 0 &&
    $from.node(1).type.name === "heading" &&
    $from.node(1).attrs?.level === 1;

  // Check if cursor is already inside a table
  let enclosingTableDepth = -1;
  for (let d = $from.depth; d >= 1; d--) {
    if ($from.node(d).type.name === "table") {
      enclosingTableDepth = d;
    }
  }

  // Check if cursor is inside a Toggle body (depth 1 = toggle, depth 2 = direct child block)
  let enclosingToggleDepth = -1;
  for (let d = $from.depth; d >= 1; d--) {
    if ($from.node(d).type.name === "toggle") {
      enclosingToggleDepth = d;
      break;
    }
  }

  let tablePos = 0;

  if (isInTitleH1) {
    // Keep the H1 title untouched and insert the table directly below it
    tablePos = $from.after(1);
    tr.insert(tablePos, tableNode);
  } else if (enclosingTableDepth > 0) {
    // Never nest tables: insert the new table directly below the enclosing table
    tablePos = $from.after(enclosingTableDepth);
    tr.insert(tablePos, tableNode);
  } else if (
    enclosingToggleDepth > 0 &&
    $from.depth === enclosingToggleDepth + 1 &&
    $from.parent.type.name === "paragraph" &&
    $from.parent.content.size === 0 &&
    sel.empty
  ) {
    // Empty paragraph inside a Toggle: replace it in place with the table
    const replaceFrom = $from.before($from.depth);
    const replaceTo = $from.after($from.depth);
    tablePos = replaceFrom;
    tr.replaceWith(replaceFrom, replaceTo, tableNode);
  } else if (enclosingToggleDepth > 0) {
    // Non-empty block inside a Toggle: insert after that block inside the Toggle
    const blockDepth = Math.min($from.depth, enclosingToggleDepth + 1);
    tablePos = $from.after(blockDepth);
    tr.insert(tablePos, tableNode);
  } else if (
    $from.depth === 1 &&
    $from.parent.type.name === "paragraph" &&
    $from.parent.content.size === 0 &&
    sel.empty
  ) {
    // Empty top-level paragraph: replace it cleanly so no extra blank line appears above
    const replaceFrom = $from.before(1);
    const replaceTo = $from.after(1);
    tablePos = replaceFrom;
    tr.replaceWith(replaceFrom, replaceTo, tableNode);
  } else if (
    $from.depth === 1 &&
    $from.parent.type.name === "paragraph" &&
    sel.empty &&
    $from.parentOffset === 0
  ) {
    // Cursor at start of a non-empty paragraph: insert table right above it
    tablePos = $from.before(1);
    tr.insert(tablePos, tableNode);
  } else if (
    $from.depth === 1 &&
    $from.parent.type.name === "paragraph" &&
    sel.empty &&
    $from.parentOffset > 0 &&
    $from.parentOffset < $from.parent.content.size
  ) {
    // Cursor in the middle of a paragraph: split cleanly around the table
    const paraNode = $from.parent;
    const beforeContent = paraNode.content.cut(0, $from.parentOffset);
    const afterContent = paraNode.content.cut($from.parentOffset);
    const beforePara = paragraphType.create(paraNode.attrs, beforeContent);
    const afterPara = paragraphType.create(paraNode.attrs, afterContent);
    const replaceFrom = $from.before(1);
    const replaceTo = $from.after(1);
    tr.replaceWith(replaceFrom, replaceTo, Fragment.fromArray([beforePara, tableNode, afterPara]));
    tablePos = replaceFrom + beforePara.nodeSize;
  } else if ($from.depth >= 1) {
    // End of a non-empty paragraph, heading, list, blockquote, or selection: insert cleanly after the top-level block
    tablePos = $from.after(1);
    tr.insert(tablePos, tableNode);
  } else {
    tablePos = tr.doc.content.size;
    tr.insert(tablePos, tableNode);
  }

  // Always guarantee an editable paragraph below the table if none follows
  const afterTablePos = tablePos + tableNode.nodeSize;
  if (afterTablePos <= tr.doc.content.size) {
    const $after = tr.doc.resolve(afterTablePos);
    const nextNode = $after.nodeAfter;
    const hasEditableTextblockAfter =
      nextNode && (nextNode.type.name === "paragraph" || nextNode.type.name === "heading");
    if (!hasEditableTextblockAfter) {
      tr.insert(afterTablePos, paragraphType.create());
    }
  }

  // Place cursor cleanly inside the target cell (row 0 col 0, or row 1 col 0 if requested)
  let targetOffsetInsideTable = 1;
  if (options?.focusTarget === "firstBodyCell" && tableNode.childCount >= 2) {
    targetOffsetInsideTable = 1 + tableNode.child(0).nodeSize + 1;
  }
  const focusPos = Math.min(tablePos + targetOffsetInsideTable, tr.doc.content.size);
  try {
    tr.setSelection(TextSelection.near(tr.doc.resolve(focusPos), 1));
  } catch {
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(tablePos + 1, tr.doc.content.size)), 1));
  }

  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/**
 * Appends a new row at the VERY BOTTOM of the active table (regardless of which row the cursor is in)
 * and moves the cursor into the first cell of the newly appended row.
 */
export function appendRowToTableEnd(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const tableInfo = findEnclosingTable(editor, "innermost");
  if (!tableInfo || tableInfo.node.childCount === 0) return false;

  const { state, view } = editor;
  const tableNode = tableInfo.node;
  const lastRowIndex = tableNode.childCount - 1;
  let lastRowOffset = 0;
  for (let i = 0; i < lastRowIndex; i++) {
    lastRowOffset += tableNode.child(i).nodeSize;
  }
  const lastRowFirstCellPos = Math.min(tableInfo.start + lastRowOffset + 2, state.doc.content.size);

  const selectLastRowTr = state.tr.setSelection(
    TextSelection.near(state.doc.resolve(lastRowFirstCellPos), 1)
  );
  const tempState = state.apply(selectLastRowTr);

  let rowAdded = false;
  addRowAfter(tempState, (rowTr) => {
    const updatedTable = rowTr.doc.nodeAt(tableInfo.pos);
    if (updatedTable && updatedTable.type.name === "table" && updatedTable.childCount > tableNode.childCount) {
      let newLastRowOffset = 0;
      for (let i = 0; i < updatedTable.childCount - 1; i++) {
        newLastRowOffset += updatedTable.child(i).nodeSize;
      }
      const newRowTargetPos = Math.min(
        tableInfo.pos + 1 + newLastRowOffset + 2,
        rowTr.doc.content.size
      );
      try {
        rowTr.setSelection(TextSelection.near(rowTr.doc.resolve(newRowTargetPos), 1));
      } catch {
        // Keep default selection
      }
    }
    view.dispatch(rowTr.scrollIntoView());
    view.focus();
    rowAdded = true;
  });

  return rowAdded;
}

/**
 * Appends a new column at the FAR RIGHT of the active table (regardless of which column the cursor is in)
 * and moves the cursor into the newly appended rightmost cell on the current row.
 */
export function appendColumnToTableEnd(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const tableInfo = findEnclosingTable(editor, "innermost");
  if (!tableInfo || tableInfo.node.childCount === 0) return false;

  const { state, view } = editor;
  const { $from } = state.selection;
  const tableNode = tableInfo.node;

  // Determine the active row index within the table (fallback to row 0)
  let activeRowIndex = 0;
  for (let d = $from.depth; d > tableInfo.depth; d--) {
    if ($from.node(d).type.name === "tableRow") {
      activeRowIndex = $from.index(tableInfo.depth);
      break;
    }
  }
  const safeRowIndex = Math.max(0, Math.min(activeRowIndex, tableNode.childCount - 1));
  const targetRow = tableNode.child(safeRowIndex);
  if (targetRow.childCount === 0) return false;

  let rowOffset = 0;
  for (let i = 0; i < safeRowIndex; i++) {
    rowOffset += tableNode.child(i).nodeSize;
  }
  let lastCellOffset = 0;
  for (let c = 0; c < targetRow.childCount - 1; c++) {
    lastCellOffset += targetRow.child(c).nodeSize;
  }
  const lastCellPos = Math.min(
    tableInfo.start + rowOffset + 1 + lastCellOffset + 1,
    state.doc.content.size
  );

  const selectLastColTr = state.tr.setSelection(
    TextSelection.near(state.doc.resolve(lastCellPos), 1)
  );
  const tempState = state.apply(selectLastColTr);

  let colAdded = false;
  addColumnAfter(tempState, (colTr) => {
    const updatedTable = colTr.doc.nodeAt(tableInfo.pos);
    if (updatedTable && updatedTable.type.name === "table" && safeRowIndex < updatedTable.childCount) {
      let updatedRowOffset = 0;
      for (let i = 0; i < safeRowIndex; i++) {
        updatedRowOffset += updatedTable.child(i).nodeSize;
      }
      const updatedRow = updatedTable.child(safeRowIndex);
      if (updatedRow.childCount > 0) {
        let newColCellOffset = 0;
        for (let c = 0; c < updatedRow.childCount - 1; c++) {
          newColCellOffset += updatedRow.child(c).nodeSize;
        }
        const newCellTargetPos = Math.min(
          tableInfo.pos + 1 + updatedRowOffset + 1 + newColCellOffset + 1,
          colTr.doc.content.size
        );
        try {
          colTr.setSelection(TextSelection.near(colTr.doc.resolve(newCellTargetPos), 1));
        } catch {
          // Keep default selection
        }
      }
    }
    view.dispatch(colTr.scrollIntoView());
    view.focus();
    colAdded = true;
  });

  return colAdded;
}

/**
 * Sets column alignment (`left`, `center`, `right`) across all rows in the active column(s),
 * syncing both cell `align` and inner paragraph `textAlign` so UI rendering and GFM Markdown stay in sync.
 */
export function setTableColumnAlignment(
  editor: AnyTiptapEditor | null | undefined,
  alignment: TableAlignment
): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const tableInfo = findEnclosingTable(editor, "innermost");
  if (!tableInfo) return false;

  const { state, view } = editor;
  const map = TableMap.get(tableInfo.node);
  const targetCols = new Set<number>();

  if (state.selection instanceof CellSelection) {
    state.selection.forEachCell((_cellNode, cellPos) => {
      const relPos = cellPos - tableInfo.start;
      const rect = map.findCell(relPos);
      for (let c = rect.left; c < rect.right; c++) {
        targetCols.add(c);
      }
    });
  } else {
    const { $from } = state.selection;
    for (let d = $from.depth; d > tableInfo.depth; d--) {
      const name = $from.node(d).type.name;
      if (name === "tableCell" || name === "tableHeader") {
        const relPos = $from.before(d) - tableInfo.start;
        const rect = map.findCell(relPos);
        for (let c = rect.left; c < rect.right; c++) {
          targetCols.add(c);
        }
        break;
      }
    }
  }

  if (targetCols.size === 0) return false;

  const visitedCellRelPositions = new Set<number>();
  const tr = state.tr;

  for (let row = 0; row < map.height; row++) {
    for (const col of targetCols) {
      const cellRelPos = map.map[row * map.width + col];
      if (visitedCellRelPositions.has(cellRelPos)) continue;
      visitedCellRelPositions.add(cellRelPos);

      const absCellPos = tableInfo.start + cellRelPos;
      const cellNode = tr.doc.nodeAt(absCellPos);
      if (!cellNode) continue;

      const nextAlignAttr = alignment === "left" ? null : alignment;
      tr.setNodeMarkup(absCellPos, undefined, {
        ...cellNode.attrs,
        align: nextAlignAttr,
      });

      // Also sync paragraph textAlign inside the cell so toolbar alignment indicator matches
      cellNode.forEach((child, offset) => {
        if (child.type.name === "paragraph" || child.type.name === "heading") {
          const childPos = absCellPos + 1 + offset;
          tr.setNodeMarkup(childPos, undefined, {
            ...child.attrs,
            textAlign: alignment,
          });
        }
      });
    }
  }

  if (!tr.docChanged) return false;
  view.dispatch(tr);
  view.focus();
  return true;
}

/**
 * Returns the active column's alignment (`left`, `center`, or `right`).
 */
export function getActiveTableColumnAlignment(
  editor: AnyTiptapEditor | null | undefined
): TableAlignment {
  if (!editor || editor.isDestroyed || !editor.state) return "left";
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d >= 1; d--) {
    const node = $from.node(d);
    if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
      const cellAlign = String(node.attrs?.align || "").toLowerCase();
      if (cellAlign === "center" || cellAlign === "right" || cellAlign === "left") {
        return cellAlign;
      }
      const firstChild = node.firstChild;
      const pAlign = String(firstChild?.attrs?.textAlign || "").toLowerCase();
      if (pAlign === "center" || pAlign === "right" || pAlign === "left") {
        return pAlign;
      }
      return "left";
    }
  }
  return "left";
}

/**
 * Exits the active table into the paragraph directly below it, creating an empty paragraph if needed.
 */
export function exitTableBelow(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const tableInfo = findEnclosingTable(editor, "outermost");
  if (!tableInfo) return false;

  const { state, view } = editor;
  const paragraphType = state.schema.nodes.paragraph;
  if (!paragraphType) return false;

  const tr = state.tr;
  const afterPos = tableInfo.after;
  const $after = tr.doc.resolve(afterPos);
  const nextNode = $after.nodeAfter;

  if (nextNode && (nextNode.type.name === "paragraph" || nextNode.type.name === "heading")) {
    const targetPos = Math.min(afterPos + 1, tr.doc.content.size);
    tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos), 1));
  } else {
    tr.insert(afterPos, paragraphType.create());
    const targetPos = Math.min(afterPos + 1, tr.doc.content.size);
    tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos), 1));
  }

  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/**
 * Exits the active table into the block directly above it (inserting an empty paragraph if needed).
 */
export function exitTableAbove(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const tableInfo = findEnclosingTable(editor, "outermost");
  if (!tableInfo) return false;

  const { state, view } = editor;
  const paragraphType = state.schema.nodes.paragraph;
  if (!paragraphType) return false;

  const tr = state.tr;
  const beforePos = tableInfo.pos;
  const $before = tr.doc.resolve(beforePos);
  const prevNode = $before.nodeBefore;

  if (prevNode && (prevNode.type.name === "paragraph" || prevNode.type.name === "heading")) {
    const targetPos = Math.max(0, beforePos - 1);
    tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos), -1));
  } else {
    tr.insert(beforePos, paragraphType.create());
    const targetPos = Math.min(beforePos + 1, tr.doc.content.size);
    tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos), 1));
  }

  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/**
 * Focuses the end of the document when clicking the empty canvas area below the editor.
 * If the document ends with a non-textblock (such as a table, HR, or media node),
 * appends a new editable paragraph below it instead of trapping the cursor back inside the last cell.
 */
export function focusEditorBottomArea(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const { state, view } = editor;
  const lastChild = state.doc.lastChild;
  const paragraphType = state.schema.nodes.paragraph;

  if (
    lastChild &&
    paragraphType &&
    lastChild.type.name !== "paragraph" &&
    lastChild.type.name !== "heading"
  ) {
    const endPos = state.doc.content.size;
    const tr = state.tr.insert(endPos, paragraphType.create());
    tr.setSelection(TextSelection.near(tr.doc.resolve(endPos + 1), 1));
    view.dispatch(tr.scrollIntoView());
    view.focus();
    return true;
  }

  editor.commands.focus("end");
  return true;
}

/**
 * Checks whether the cursor is at the very last row and end of its cell in the active table,
 * and whether the table is the last child of its parent (so ArrowDown would otherwise trap the cursor).
 */
export function isCursorTrappedAtTableBottom(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.state) return false;
  const { selection } = editor.state;
  if (!selection.empty) return false;

  const tableInfo = findEnclosingTable(editor, "innermost");
  if (!tableInfo) return false;

  const { $from } = selection;
  let rowIndex = -1;
  let cellDepth = -1;
  for (let d = $from.depth; d > tableInfo.depth; d--) {
    const name = $from.node(d).type.name;
    if ((name === "tableCell" || name === "tableHeader") && cellDepth === -1) {
      cellDepth = d;
    }
    if (name === "tableRow") {
      rowIndex = $from.index(tableInfo.depth);
      break;
    }
  }

  if (rowIndex !== tableInfo.node.childCount - 1 || cellDepth < 0) {
    return false;
  }

  // Must be on the last block child inside the cell
  const cellNode = $from.node(cellDepth);
  if ($from.index(cellDepth) !== cellNode.childCount - 1) {
    return false;
  }

  // Intercept when there is no editable textblock directly after the enclosing table
  const outerTable = findEnclosingTable(editor, "outermost");
  if (!outerTable) return false;
  const $after = editor.state.doc.resolve(outerTable.after);
  const nextNode = $after.nodeAfter;
  return !nextNode || (nextNode.type.name !== "paragraph" && nextNode.type.name !== "heading");
}

/**
 * Duplicates the active table row directly below it.
 */
export function duplicateActiveTableRow(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const { state, view } = editor;
  const $from = state.selection.$from;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === "tableRow") {
      const rowAfterPos = $from.after(d);
      const clonedRow = node.type.create(node.attrs, node.content, node.marks);
      const tr = state.tr.insert(rowAfterPos, clonedRow);
      try {
        tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(rowAfterPos + 2, tr.doc.content.size)), 1));
      } catch {
        // fallback
      }
      view.dispatch(tr);
      view.focus();
      return true;
    }
  }
  return false;
}

/**
 * Duplicates the active table column directly to its right.
 */
export function duplicateActiveTableColumn(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const { state, view } = editor;
  const $from = state.selection.$from;
  let tableDepth = -1;
  let cellDepth = -1;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if ((name === "tableCell" || name === "tableHeader") && cellDepth === -1) {
      cellDepth = d;
    }
    if (name === "table") {
      tableDepth = d;
      break;
    }
  }
  if (tableDepth > 0 && cellDepth > 0) {
    const rowDepth = cellDepth - 1;
    const colIndex = $from.index(rowDepth);
    const tableNode = $from.node(tableDepth);
    const tableStart = $from.start(tableDepth);
    let tr = state.tr;
    let offset = 0;
    tableNode.forEach((rowNode, rowOffset) => {
      if (rowNode.type.name === "tableRow" && colIndex < rowNode.childCount) {
        let cellPos = tableStart + rowOffset + 1;
        for (let i = 0; i <= colIndex; i++) {
          cellPos += rowNode.child(i).nodeSize;
        }
        const targetCell = rowNode.child(colIndex);
        const clonedCell = targetCell.type.create(targetCell.attrs, targetCell.content, targetCell.marks);
        tr = tr.insert(cellPos + offset, clonedCell);
        offset += clonedCell.nodeSize;
      }
    });
    if (tr.docChanged) {
      view.dispatch(tr);
      view.focus();
      return true;
    }
  }
  return false;
}

/**
 * Clears contents of the active cell (or all selected cells in a CellSelection) without deleting the cell structure.
 */
export function clearActiveTableCellContents(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const { state, view } = editor;
  const paragraphType = state.schema.nodes.paragraph;
  if (!paragraphType) return false;

  if (state.selection instanceof CellSelection) {
    const cellRanges: Array<{ start: number; end: number }> = [];
    state.selection.forEachCell((cellNode, cellPos) => {
      cellRanges.push({ start: cellPos + 1, end: cellPos + cellNode.nodeSize - 1 });
    });
    if (cellRanges.length === 0) return false;
    // Sort descending so earlier replacements don't shift later positions
    cellRanges.sort((a, b) => b.start - a.start);
    const tr = state.tr;
    for (const range of cellRanges) {
      tr.replaceWith(range.start, range.end, paragraphType.create());
    }
    view.dispatch(tr);
    view.focus();
    return true;
  }

  if (!state.selection.empty) {
    editor.chain().focus(undefined, { scrollIntoView: false }).deleteSelection().run();
    return true;
  }

  const $from = state.selection.$from;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
      const start = $from.start(d);
      const end = $from.end(d);
      const tr = state.tr.replaceWith(start, end, paragraphType.create());
      tr.setSelection(TextSelection.near(tr.doc.resolve(start + 1), 1));
      view.dispatch(tr);
      view.focus();
      return true;
    }
  }
  return false;
}

/**
 * Converts a typed 2-line GFM Markdown table header + delimiter row into a live TipTap table on Enter.
 * Example:
 *   Line 1: `| Name | Role |`
 *   Line 2: `| --- | :---: |` + Enter -> real 2×2 table with alignments & cursor in row 2 col 1.
 */
export function tryConvertGfmTableOnEnter(editor: AnyTiptapEditor | null | undefined): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || !editor.view) return false;
  const { state, view } = editor;
  const { selection, schema } = state;
  if (!selection.empty) return false;

  const { $from } = selection;
  // Only operate on a normal top-level paragraph (never inside codeBlock, heading, table, or list)
  if ($from.depth !== 1 || $from.parent.type.name !== "paragraph") {
    return false;
  }

  const currentLineText = $from.parent.textContent;
  if (!isGfmTableDelimiterRow(currentLineText)) {
    return false;
  }

  const currentIndex = $from.index(0);
  if (currentIndex <= 0) return false;

  const prevNode = state.doc.child(currentIndex - 1);
  if (prevNode.type.name !== "paragraph") return false;

  const headerLineText = prevNode.textContent;
  if (!isGfmTableRowCandidate(headerLineText) || isGfmTableDelimiterRow(headerLineText)) {
    return false;
  }

  const alignments = parseGfmTableColumnAlignments(currentLineText);
  const headerTexts = parseGfmTableRowCells(headerLineText);
  const cols = Math.max(alignments.length, headerTexts.length);
  if (cols < 1 || cols > MAX_TABLE_COLS) return false;

  const normalizedHeaders = Array.from({ length: cols }, (_, idx) => headerTexts[idx] ?? "");
  const normalizedAlignments = Array.from({ length: cols }, (_, idx) => alignments[idx] ?? null);

  const tableNode = buildTableNode(schema, {
    rows: 2,
    cols,
    withHeaderRow: true,
    headerTexts: normalizedHeaders,
    alignments: normalizedAlignments,
  });
  if (!tableNode) return false;

  const paragraphType = schema.nodes.paragraph;
  if (!paragraphType) return false;

  const currentStart = $from.before(1);
  const currentEnd = $from.after(1);
  const prevStart = currentStart - prevNode.nodeSize;

  const tr = state.tr;
  tr.replaceWith(prevStart, currentEnd, tableNode);

  // Ensure an editable paragraph exists below the newly created table
  const afterTablePos = prevStart + tableNode.nodeSize;
  const $after = tr.doc.resolve(afterTablePos);
  const nextNode = $after.nodeAfter;
  if (!nextNode || (nextNode.type.name !== "paragraph" && nextNode.type.name !== "heading")) {
    tr.insert(afterTablePos, paragraphType.create());
  }

  // Place cursor directly in the first body cell (Row 2, Col 1) so user can immediately enter data
  const firstBodyCellPos = Math.min(prevStart + 1 + tableNode.child(0).nodeSize + 2, tr.doc.content.size);
  try {
    tr.setSelection(TextSelection.near(tr.doc.resolve(firstBodyCellPos), 1));
  } catch {
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(prevStart + 1, tr.doc.content.size)), 1));
  }

  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

const tableResizeInitPluginKey = new PluginKey("lunoTableColumnResizeInit");

/**
 * ProseMirror plugin that runs immediately before `prosemirror-tables`'s `columnResizing` mousedown handler.
 * When the user begins dragging any column border on a table whose sibling columns do not yet have explicit
 * `colwidth` values, it snapshots each column's current rendered pixel width into `colwidth` (without creating
 * a separate undo step). This ensures `fixedWidth === true` immediately on the very first drag, so dragging
 * ANY individual column (including the first or last column) resizes smoothly pixel-for-pixel while sibling
 * columns hold steady.
 */
export function createTableColumnResizeInitializerPlugin(cellMinWidth = 48): Plugin {
  return new Plugin({
    key: tableResizeInitPluginKey,
    props: {
      handleDOMEvents: {
        mousedown(view) {
          if (!view.editable) return false;
          const resizeState = columnResizingPluginKey.getState(view.state) as
            | { activeHandle: number; dragging: unknown }
            | undefined;
          if (!resizeState || resizeState.activeHandle < 0 || resizeState.dragging) {
            return false;
          }

          try {
            const $cell = view.state.doc.resolve(resizeState.activeHandle);
            const tableNode = $cell.node(-1);
            if (!tableNode || tableNode.type.name !== "table") return false;

            const tableStart = $cell.start(-1);
            const map = TableMap.get(tableNode);
            if (map.width <= 0 || map.height <= 0) return false;

            // Check whether every logical column already has an explicit positive colwidth
            let needsSnapshot = false;
            const visitedCheck = new Set<number>();
            for (let i = 0; i < map.map.length; i++) {
              const relPos = map.map[i];
              if (visitedCheck.has(relPos)) continue;
              visitedCheck.add(relPos);
              const cell = tableNode.nodeAt(relPos);
              const colspan = Number(cell?.attrs?.colspan) || 1;
              const cw = cell?.attrs?.colwidth as number[] | null | undefined;
              if (!Array.isArray(cw) || cw.length !== colspan || cw.some((w) => !w || w <= 0)) {
                needsSnapshot = true;
                break;
              }
            }
            if (!needsSnapshot) return false;

            // Measure current rendered pixel width for each logical column from the live DOM table
            const measuredColWidths: number[] = new Array(map.width).fill(0);
            for (let col = 0; col < map.width; col++) {
              // Prefer a single-colspan cell in this column for the cleanest measurement
              for (let row = 0; row < map.height; row++) {
                const relPos = map.map[row * map.width + col];
                const cellNode = tableNode.nodeAt(relPos);
                if (!cellNode) continue;
                const colspan = Number(cellNode.attrs?.colspan) || 1;
                if (colspan === 1) {
                  const domNode = view.nodeDOM(tableStart + relPos);
                  if (domNode instanceof HTMLElement) {
                    const rectWidth = domNode.getBoundingClientRect().width || domNode.offsetWidth;
                    if (rectWidth > 0) {
                      measuredColWidths[col] = Math.max(cellMinWidth, Math.round(rectWidth));
                      break;
                    }
                  }
                }
              }
            }

            // Fallback for any column that only appears in merged cells: divide the merged cell's width
            for (let col = 0; col < map.width; col++) {
              if (measuredColWidths[col] > 0) continue;
              for (let row = 0; row < map.height; row++) {
                const relPos = map.map[row * map.width + col];
                const cellNode = tableNode.nodeAt(relPos);
                if (!cellNode) continue;
                const colspan = Math.max(1, Number(cellNode.attrs?.colspan) || 1);
                const domNode = view.nodeDOM(tableStart + relPos);
                if (domNode instanceof HTMLElement) {
                  const rectWidth = domNode.getBoundingClientRect().width || domNode.offsetWidth;
                  if (rectWidth > 0) {
                    measuredColWidths[col] = Math.max(cellMinWidth, Math.round(rectWidth / colspan));
                    break;
                  }
                }
              }
              if (measuredColWidths[col] <= 0) {
                measuredColWidths[col] = Math.max(cellMinWidth, 120);
              }
            }

            // Write measured colwidths onto every cell in the table without disrupting activeHandle
            const tr = view.state.tr.setMeta("addToHistory", false).setMeta("skipCursorScroll", true);
            const visitedWrite = new Set<number>();
            for (let row = 0; row < map.height; row++) {
              for (let col = 0; col < map.width; col++) {
                const relPos = map.map[row * map.width + col];
                if (visitedWrite.has(relPos)) continue;
                visitedWrite.add(relPos);
                const cellNode = tableNode.nodeAt(relPos);
                if (!cellNode) continue;
                const colspan = Math.max(1, Number(cellNode.attrs?.colspan) || 1);
                const existing = Array.isArray(cellNode.attrs?.colwidth)
                  ? (cellNode.attrs.colwidth as number[])
                  : [];
                const nextColWidth: number[] = [];
                for (let j = 0; j < colspan; j++) {
                  const prevVal = existing[j];
                  nextColWidth.push(
                    prevVal && prevVal > 0 ? prevVal : measuredColWidths[col + j] ?? Math.max(cellMinWidth, 120)
                  );
                }
                const unchanged =
                  existing.length === nextColWidth.length &&
                  existing.every((val, idx) => val === nextColWidth[idx]);
                if (!unchanged) {
                  tr.setNodeMarkup(tableStart + relPos, undefined, {
                    ...cellNode.attrs,
                    colwidth: nextColWidth,
                  });
                }
              }
            }

            if (tr.docChanged) {
              view.dispatch(tr);
            }
          } catch {
            // Let default prosemirror-tables columnResizing proceed cleanly
          }
          // Always return false so prosemirror-tables's handleMouseDown begins dragging on the same click
          return false;
        },
      },
    },
  });
}
