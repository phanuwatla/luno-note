import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react";
import { Editor as CoreEditor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import Editor, {
  CustomParagraph,
  createTurndownService,
  normalizeSerializedMarkdown,
  preprocessMarkdownForEditor,
  renderMarkdownToEditorHtml,
} from "@/components/Editor";
import { TableInsertPicker } from "@/components/editor/TableInsertPicker";
import {
  appendColumnToTableEnd,
  appendRowToTableEnd,
  clearActiveTableCellContents,
  duplicateActiveTableColumn,
  duplicateActiveTableRow,
  exitTableBelow,
  focusEditorBottomArea,
  getActiveTableColumnAlignment,
  insertSmartTable,
  isCursorTrappedAtTableBottom,
  isSlashTableQueryInProgress,
  isStandaloneMarkdownTableText,
  parseSlashTableQuery,
  setTableColumnAlignment,
  tryConvertGfmTableOnEnter,
} from "@/components/editor/tableUtils";
import { TextAlign } from "@/lib/tiptapCustomMarks";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Note } from "@/hooks/useNotes";

vi.mock("@/hooks/use-toast", () => ({
  toast: vi.fn(),
  useToast: () => ({
    toast: vi.fn(),
    toasts: [],
    dismiss: vi.fn(),
  }),
}));

const AlignedTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: null,
        parseHTML: (element) => element.getAttribute("align") || element.style.textAlign || null,
        renderHTML: (attributes) => {
          if (!attributes.align) return {};
          return {
            align: attributes.align,
            style: `text-align: ${attributes.align};`,
          };
        },
      },
    };
  },
});

const AlignedTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: null,
        parseHTML: (element) => element.getAttribute("align") || element.style.textAlign || null,
        renderHTML: (attributes) => {
          if (!attributes.align) return {};
          return {
            align: attributes.align,
            style: `text-align: ${attributes.align};`,
          };
        },
      },
    };
  },
});

interface TestJsonNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: TestJsonNode[];
}

function getDocBlocks(editor: CoreEditor): TestJsonNode[] {
  return ((editor.getJSON().content ?? []) as unknown as TestJsonNode[]);
}

function createTableTestEditor(content: string): CoreEditor {
  return new CoreEditor({
    extensions: [
      StarterKit.configure({ paragraph: false }),
      CustomParagraph,
      TextAlign,
      Table.configure({ resizable: true }),
      TableRow,
      AlignedTableHeader,
      AlignedTableCell,
    ],
    content,
    parseOptions: { preserveWhitespace: "full" },
  });
}

describe("TableInsertPicker visual dimension selector", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("updates live dimensions on hover and inserts selected rows x cols on click", () => {
    const onInsert = vi.fn();
    const { container } = render(
      <AppSettingsProvider>
        <TableInsertPicker onInsert={onInsert} />
      </AppSettingsProvider>
    );

    const cell4x5 = container.querySelector('[data-table-cell="4x5"]') as HTMLButtonElement;
    expect(cell4x5).not.toBeNull();

    fireEvent.mouseEnter(cell4x5);
    const readout = container.querySelector('[data-table-picker-dimensions="true"]');
    expect(readout?.textContent).toContain("4");
    expect(readout?.textContent).toContain("5");

    fireEvent.click(cell4x5);
    expect(onInsert).toHaveBeenCalledTimes(1);
    expect(onInsert).toHaveBeenCalledWith({ rows: 4, cols: 5, withHeaderRow: true });
  });

  it("supports toggling header row off and keyboard grid navigation", () => {
    const onInsert = vi.fn();
    const { container, getByRole } = render(
      <AppSettingsProvider>
        <TableInsertPicker onInsert={onInsert} defaultRows={2} defaultCols={2} />
      </AppSettingsProvider>
    );

    const headerSwitch = getByRole("switch");
    fireEvent.click(headerSwitch);

    const grid = container.querySelector('[role="grid"]') as HTMLElement;
    fireEvent.keyDown(grid, { key: "ArrowDown" });
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    fireEvent.keyDown(grid, { key: "Enter" });

    expect(onInsert).toHaveBeenCalledWith({ rows: 3, cols: 3, withHeaderRow: false });
  });

  it("supports custom table dimensions and clamps out-of-range values", () => {
    const onInsert = vi.fn();
    const { getByText, container } = render(
      <AppSettingsProvider>
        <TableInsertPicker onInsert={onInsert} />
      </AppSettingsProvider>
    );

    fireEvent.click(getByText(/Custom size|กำหนดขนาดเอง/i));

    const inputs = container.querySelectorAll('input[type="number"]');
    expect(inputs.length).toBe(2);
    fireEvent.change(inputs[0], { target: { value: "50" } });
    fireEvent.change(inputs[1], { target: { value: "25" } });

    const submitBtn = container.querySelector('button[type="submit"]') as HTMLButtonElement;
    fireEvent.click(submitBtn);

    expect(onInsert).toHaveBeenCalledWith({ rows: 20, cols: 12, withHeaderRow: true });
  });
});

describe("Smart table insertion, navigation, alignment, and GFM auto-conversion", () => {
  const editors: CoreEditor[] = [];
  const track = (ed: CoreEditor) => {
    editors.push(ed);
    return ed;
  };

  afterEach(() => {
    while (editors.length > 0) {
      editors.pop()?.destroy();
    }
  });

  it("protects document Title H1 at pos 0, inserts below it, ensures trailing paragraph, and focuses first cell", () => {
    const editor = track(createTableTestEditor("<h1>My Note Title</h1>"));
    editor.commands.setTextSelection(5); // inside H1 title

    expect(insertSmartTable(editor, { rows: 2, cols: 4, withHeaderRow: true })).toBe(true);

    const blocks = getDocBlocks(editor);
    expect(blocks.map((b) => b.type)).toEqual(["heading", "table", "paragraph"]);
    expect(blocks[0].content).toEqual([{ type: "text", text: "My Note Title" }]);
    expect(blocks[1].content?.length).toBe(2); // 2 rows
    expect(blocks[1].content?.[0]?.content?.length).toBe(4); // 4 cols
    expect(editor.isActive("table")).toBe(true);

    // Single undo cleanly removes the inserted table while keeping the Title H1 intact
    editor.commands.undo();
    const afterUndoBlocks = getDocBlocks(editor);
    expect(afterUndoBlocks[0]?.type).toBe("heading");
    expect(afterUndoBlocks[0]?.content).toEqual([{ type: "text", text: "My Note Title" }]);
    expect(afterUndoBlocks.some((b) => b.type === "table")).toBe(false);
  });

  it("replaces an empty paragraph without stray blank lines and appends a trailing exit paragraph", () => {
    const editor = track(createTableTestEditor("<h1>Title</h1><p></p>"));
    // Place cursor inside the empty paragraph
    const emptyParaPos = editor.state.doc.child(0).nodeSize + 1;
    editor.commands.setTextSelection(emptyParaPos);

    insertSmartTable(editor, { rows: 3, cols: 3, withHeaderRow: true });
    const blocks = getDocBlocks(editor);
    expect(blocks.map((b) => b.type)).toEqual(["heading", "table", "paragraph"]);
  });

  it("splits a non-empty paragraph cleanly when inserting in the middle", () => {
    const editor = track(createTableTestEditor("<h1>Title</h1><p>HelloWorld</p>"));
    const pStart = editor.state.doc.child(0).nodeSize + 1;
    editor.commands.setTextSelection(pStart + 5); // between Hello and World

    insertSmartTable(editor, { rows: 2, cols: 2, withHeaderRow: true });
    const blocks = getDocBlocks(editor);
    expect(blocks.map((b) => b.type)).toEqual(["heading", "paragraph", "table", "paragraph"]);
    expect(blocks[1].content).toEqual([{ type: "text", text: "Hello" }]);
    expect(blocks[3].content).toEqual([{ type: "text", text: "World" }]);
  });

  it("never creates nested tables when inserting while already inside a table", () => {
    const editor = track(createTableTestEditor("<h1>Title</h1><p></p>"));
    editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
    insertSmartTable(editor, { rows: 2, cols: 2, withHeaderRow: true });
    expect(editor.isActive("table")).toBe(true);

    // Insert a second table while cursor is inside the first table
    insertSmartTable(editor, { rows: 2, cols: 3, withHeaderRow: true });
    const blocks = getDocBlocks(editor);
    const tableBlocks = blocks.filter((b) => b.type === "table");
    expect(tableBlocks.length).toBe(2);
    // Neither table contains a nested table
    const container = document.createElement("div");
    container.innerHTML = editor.getHTML();
    expect(container.querySelector("td table, th table")).toBeNull();
    expect(container.querySelectorAll("table").length).toBe(2);
  });

  it("appendRowToTableEnd appends at the VERY BOTTOM even when cursor is in the header row", () => {
    const editor = track(
      createTableTestEditor(
        "<table><tbody><tr><th><p>H1</p></th><th><p>H2</p></th></tr><tr><td><p>R1C1</p></td><td><p>R1C2</p></td></tr></tbody></table>"
      )
    );
    // Cursor inside header cell "H1" (Row 0)
    editor.commands.setTextSelection(4);
    expect(appendRowToTableEnd(editor)).toBe(true);

    const table = getDocBlocks(editor)[0];
    expect(table?.content?.length).toBe(3);
    // Row 0 is still H1, Row 1 is still R1C1, Row 2 is the new empty row at the bottom
    expect(table?.content?.[0]?.content?.[0]?.content?.[0]?.content?.[0]?.text).toBe("H1");
    expect(table?.content?.[1]?.content?.[0]?.content?.[0]?.content?.[0]?.text).toBe("R1C1");
    expect(table?.content?.[2]?.content?.[0]?.content?.[0]?.content).toBeUndefined();
  });

  it("appendColumnToTableEnd appends at the FAR RIGHT even when cursor is in column 1", () => {
    const editor = track(
      createTableTestEditor(
        "<table><tbody><tr><th><p>Col1</p></th><th><p>Col2</p></th></tr><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>"
      )
    );
    // Cursor inside Col1 (first column)
    editor.commands.setTextSelection(4);
    expect(appendColumnToTableEnd(editor)).toBe(true);

    const table = getDocBlocks(editor)[0];
    const headerRow = table?.content?.[0]?.content ?? [];
    expect(headerRow.length).toBe(3);
    expect(headerRow[0]?.content?.[0]?.content?.[0]?.text).toBe("Col1");
    expect(headerRow[1]?.content?.[0]?.content?.[0]?.text).toBe("Col2");
    expect(headerRow[2]?.content?.[0]?.content).toBeUndefined();
  });

  it("exits below a table cleanly via exitTableBelow and focusEditorBottomArea", () => {
    const editor = track(
      new CoreEditor({
        extensions: [
          StarterKit.configure({ paragraph: false, trailingNode: false }),
          CustomParagraph,
          TextAlign,
          Table.configure({ resizable: true }),
          TableRow,
          AlignedTableHeader,
          AlignedTableCell,
        ],
        content:
          "<table><tbody><tr><th><p>H1</p></th></tr><tr><td><p>B1</p></td></tr></tbody></table>",
        parseOptions: { preserveWhitespace: "full" },
      })
    );
    // Move cursor to the last cell (B1)
    let b1Pos = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "B1") {
        b1Pos = pos + 2;
        return false;
      }
      return true;
    });
    editor.commands.setTextSelection(b1Pos);
    expect(isCursorTrappedAtTableBottom(editor)).toBe(true);

    expect(exitTableBelow(editor)).toBe(true);
    expect(editor.isActive("table")).toBe(false);
    expect(editor.getJSON().content?.map((b) => b.type)).toEqual(["table", "paragraph"]);

    // Also test focusEditorBottomArea on a doc ending directly in a table
    const editor2 = track(
      new CoreEditor({
        extensions: [
          StarterKit.configure({ paragraph: false, trailingNode: false }),
          CustomParagraph,
          TextAlign,
          Table.configure({ resizable: true }),
          TableRow,
          AlignedTableHeader,
          AlignedTableCell,
        ],
        content: "<table><tbody><tr><th><p>Only Table</p></th></tr></tbody></table>",
        parseOptions: { preserveWhitespace: "full" },
      })
    );
    expect(focusEditorBottomArea(editor2)).toBe(true);
    expect(editor2.isActive("table")).toBe(false);
    expect(editor2.getJSON().content?.map((b) => b.type)).toEqual(["table", "paragraph"]);
  });

  it("duplicates rows/columns and clears cell contents cleanly", () => {
    const editor = track(
      createTableTestEditor(
        "<table><tbody><tr><th><p>Name</p></th><th><p>Age</p></th></tr><tr><td><p>Alice</p></td><td><p>30</p></td></tr></tbody></table>"
      )
    );
    let alicePos = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "Alice") {
        alicePos = pos + 1;
        return false;
      }
      return true;
    });
    editor.commands.setTextSelection(alicePos);

    expect(duplicateActiveTableRow(editor)).toBe(true);
    expect(getDocBlocks(editor)[0]?.content?.length).toBe(3);

    expect(duplicateActiveTableColumn(editor)).toBe(true);
    expect(getDocBlocks(editor)[0]?.content?.[0]?.content?.length).toBe(3);

    expect(clearActiveTableCellContents(editor)).toBe(true);
  });

  it("converts typed 2-line GFM header + delimiter rows into a live aligned table on Enter", () => {
    const editor = track(
      createTableTestEditor("<h1>Doc</h1><p>| Feature | Priority | Status |</p><p>| :--- | :---: | ---: |</p>")
    );
    // Move cursor to end of delimiter paragraph
    editor.commands.focus("end");

    expect(tryConvertGfmTableOnEnter(editor)).toBe(true);
    const blocks = getDocBlocks(editor);
    expect(blocks.map((b) => b.type)).toEqual(["heading", "table", "paragraph"]);
    const table = blocks[1];
    expect(table.content?.length).toBe(2); // header + 1 empty body row
    expect(table.content?.[0]?.content?.map((c) => c.content?.[0]?.content?.[0]?.text)).toEqual([
      "Feature",
      "Priority",
      "Status",
    ]);
    expect(table.content?.[0]?.content?.[1]?.attrs?.align).toBe("center");
    expect(table.content?.[0]?.content?.[2]?.attrs?.align).toBe("right");
    expect(editor.isActive("table")).toBe(true);
  });

  it("parses slash table queries and standalone Markdown table text accurately", () => {
    expect(parseSlashTableQuery("table 4x5")).toEqual({ rows: 4, cols: 5, hasExplicitSize: true });
    expect(parseSlashTableQuery("ตาราง 3×6")).toEqual({ rows: 3, cols: 6, hasExplicitSize: true });
    expect(parseSlashTableQuery("table5*2")).toEqual({ rows: 5, cols: 2, hasExplicitSize: true });
    expect(parseSlashTableQuery("table")).toBeNull();
    expect(isSlashTableQueryInProgress("table 4")).toBe(true);
    expect(isSlashTableQueryInProgress("table 4x")).toBe(true);
    expect(isSlashTableQueryInProgress("hello world")).toBe(false);

    expect(isStandaloneMarkdownTableText("| A | B |\n| --- | :---: |\n| 1 | 2 |")).toBe(true);
    expect(isStandaloneMarkdownTableText("Normal prose | with pipe")).toBe(false);
  });
});

describe("Markdown table roundtrip persistence (regression guards)", () => {
  const td = createTurndownService();

  const roundtrip = (md: string): string => {
    const html = renderMarkdownToEditorHtml(md);
    const editor = createTableTestEditor(html);
    const saved = normalizeSerializedMarkdown(td.turndown(editor.getHTML()));
    editor.destroy();
    return saved;
  };

  it("preserves a freshly inserted completely EMPTY 3x3 table across multiple save & reload cycles", () => {
    const editor = createTableTestEditor("<p></p>");
    insertSmartTable(editor, { rows: 3, cols: 3, withHeaderRow: true });
    const initialMd = normalizeSerializedMarkdown(td.turndown(editor.getHTML()));
    editor.destroy();

    expect(initialMd).toContain("| --- | --- | --- |");
    // Must contain header + delimiter + 2 empty body rows = 4 lines
    expect(initialMd.split("\n").filter((l) => l.includes("|")).length).toBe(4);

    let current = initialMd;
    for (let i = 0; i < 4; i++) {
      const reloadedHtml = renderMarkdownToEditorHtml(current);
      const reloadedEditor = createTableTestEditor(reloadedHtml);
      const tableNode = getDocBlocks(reloadedEditor).find((b) => b.type === "table");
      expect(tableNode).toBeDefined();
      expect(tableNode?.content?.length).toBe(3); // All 3 rows survived!
      expect(tableNode?.content?.[0]?.content?.length).toBe(3); // All 3 cols survived!
      current = normalizeSerializedMarkdown(td.turndown(reloadedEditor.getHTML()));
      reloadedEditor.destroy();
    }
  });

  it("preserves headerless tables (withHeaderRow: false) without converting row 1 into <th> on reload", () => {
    const editor = createTableTestEditor("<p></p>");
    insertSmartTable(editor, { rows: 2, cols: 2, withHeaderRow: false });
    const saved = normalizeSerializedMarkdown(td.turndown(editor.getHTML()));
    editor.destroy();

    const reloadedHtml = renderMarkdownToEditorHtml(saved);
    const reloaded = createTableTestEditor(reloadedHtml);
    const html = reloaded.getHTML();
    expect(html).toContain("<td");
    expect(html).not.toContain("<th");
    reloaded.destroy();
  });

  it("preserves empty middle rows and empty trailing rows inside populated tables without splitting", () => {
    const md = [
      "| Col A | Col B |",
      "| --- | --- |",
      "| 1 | 2 |",
      "|  |  |",
      "| 3 | 4 |",
      "|  |  |",
    ].join("\n");

    const saved = roundtrip(md);
    const html = renderMarkdownToEditorHtml(saved);
    const editor = createTableTestEditor(html);
    const tables = getDocBlocks(editor).filter((b) => b.type === "table");
    expect(tables.length).toBe(1); // Not split into 2 tables!
    expect(tables[0].content?.length).toBe(5); // Header + 4 body rows all intact!
    editor.destroy();
  });

  it("persists column alignment set via setTableColumnAlignment across save & reload", () => {
    const editor = createTableTestEditor("<p></p>");
    insertSmartTable(editor, { rows: 2, cols: 3, withHeaderRow: true });
    // Move to column 2 and center-align it
    editor.commands.goToNextCell();
    expect(setTableColumnAlignment(editor, "center")).toBe(true);
    expect(getActiveTableColumnAlignment(editor)).toBe("center");
    // Move to column 3 and right-align it
    editor.commands.goToNextCell();
    expect(setTableColumnAlignment(editor, "right")).toBe(true);
    expect(getActiveTableColumnAlignment(editor)).toBe("right");

    const saved = normalizeSerializedMarkdown(td.turndown(editor.getHTML()));
    editor.destroy();

    expect(saved).toContain("| --- | :---: | ---: |");
    const cycled = roundtrip(saved);
    expect(cycled).toContain("| --- | :---: | ---: |");
  });

  it("preserves multi-line cell content with <br> across save & reload", () => {
    const editor = createTableTestEditor(
      "<table><tbody><tr><th><p>Header</p></th></tr><tr><td><p>Line 1</p><p>Line 2</p></td></tr></tbody></table>"
    );
    const saved = normalizeSerializedMarkdown(td.turndown(editor.getHTML()));
    editor.destroy();

    expect(saved).toContain("Line 1<br>Line 2");
    const cycled = roundtrip(saved);
    expect(cycled).toContain("Line 1<br>Line 2");
  });

  it("still cleans stray non-table pipe lines outside GFM tables", () => {
    const stray = "Before\n|\nAfter";
    const normalized = normalizeSerializedMarkdown(stray);
    expect(normalized).toBe("Before\n\nAfter");

    const preprocessed = preprocessMarkdownForEditor(stray);
    expect(preprocessed).toContain("<p></p>");
  });
});

describe("Editor full UI table insertion & context menu integration", () => {
  const baseNote: Note = {
    id: "test-note-table-ui",
    title: "Table UI Test",
    content: "Intro line",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    fileName: "table-ui.md",
    contentFormat: "markdown",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("opens the visual grid picker from the toolbar button and inserts the chosen dimensions", async () => {
    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Editor note={baseNote} onUpdate={vi.fn()} onDelete={vi.fn()} onOpenSidebar={vi.fn()} />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    await waitFor(() => {
      expect(container.querySelector(".ProseMirror")).not.toBeNull();
    });

    const srLabel = Array.from(container.querySelectorAll("span.sr-only")).find((el) =>
      /Insert Table|แทรกตาราง/i.test(el.textContent || "")
    );
    const tableBtn = srLabel?.closest("button") as HTMLButtonElement | null;
    expect(tableBtn).not.toBeNull();

    fireEvent.click(tableBtn!);

    const picker = await waitFor(() => {
      const el = document.querySelector('[data-table-insert-picker="true"]');
      expect(el).not.toBeNull();
      return el!;
    });

    const cell2x4 = picker.querySelector('[data-table-cell="2x4"]') as HTMLButtonElement;
    expect(cell2x4).not.toBeNull();
    fireEvent.click(cell2x4);

    await waitFor(() => {
      const proseMirror = container.querySelector(".ProseMirror");
      const table = proseMirror?.querySelector("table");
      expect(table).not.toBeNull();
      expect(table?.querySelectorAll("tr").length).toBe(2);
      expect(table?.querySelectorAll("tr:first-child th").length).toBe(4);
    });
  });

  it("smart-pastes a plain-text GFM Markdown table into a real interactive HTML table", async () => {
    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Editor note={baseNote} onUpdate={vi.fn()} onDelete={vi.fn()} onOpenSidebar={vi.fn()} />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const proseMirror = await waitFor(() => {
      const el = container.querySelector(".ProseMirror") as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });

    const mdTable = "| Item | Qty |\n| --- | ---: |\n| Apple | 5 |\n| Banana | 3 |";
    const pasteEvent = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteEvent, "clipboardData", {
      value: {
        files: [],
        items: [],
        getData: (type: string) => (type === "text/plain" ? mdTable : ""),
      },
    });
    fireEvent(proseMirror, pasteEvent);

    await waitFor(() => {
      const table = proseMirror.querySelector("table");
      expect(table).not.toBeNull();
      expect(table?.querySelectorAll("tr").length).toBe(3);
      expect(table?.textContent).toContain("Apple");
      expect(table?.textContent).toContain("Banana");
    });
  });
});
