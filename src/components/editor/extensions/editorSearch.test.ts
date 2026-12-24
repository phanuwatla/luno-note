import { describe, it, expect, vi } from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { HeadingToggle, headingTogglePluginKey } from "@/lib/headingToggle";
import {
  EditorSearch,
  clearEditorSearch,
  findDocumentSearchMatches,
  findNextEditorSearchMatch,
  findPrevEditorSearchMatch,
  getEditorSearchState,
  getSelectedEditorSearchText,
  replaceAllEditorSearchMatches,
  replaceCurrentEditorSearchMatch,
  scrollEditorSearchMatchIntoView,
  setEditorSearchOptions,
  setEditorSearchQuery,
  unfoldHeadingsContainingPos,
} from "./editorSearch";

function createTestEditor(content: string, onStatsChange?: (stats: { total: number; current: number }) => void) {
  return new Editor({
    extensions: [
      StarterKit,
      HeadingToggle.configure({ enabled: true }),
      EditorSearch.configure({ onStatsChange }),
    ],
    content,
  });
}

describe("EditorSearch ProseMirror extension", () => {
  it("finds case-insensitive literal matches across headings, paragraphs, code blocks, and Thai text", () => {
    const editor = createTestEditor(
      "<h1>Luno Note Guide</h1><p>Welcome to luno note. ค้นหาข้อความในโน้ตนี้</p><pre><code>const LUNO = 'luno';</code></pre>"
    );

    const matches = findDocumentSearchMatches(editor.state.doc, "luno");
    expect(matches).toHaveLength(4);

    const thaiMatches = findDocumentSearchMatches(editor.state.doc, "ค้นหาข้อความ");
    expect(thaiMatches).toHaveLength(1);
    expect(editor.state.doc.textBetween(thaiMatches[0].from, thaiMatches[0].to)).toBe("ค้นหาข้อความ");

    editor.destroy();
  });

  it("matches phrases spanning inline marks (bold/italic) without crossing hard breaks", () => {
    const editor = createTestEditor(
      "<p>Hello <strong>world</strong> today</p><p>Hello<br>world</p>"
    );

    const matches = findDocumentSearchMatches(editor.state.doc, "hello world");
    expect(matches).toHaveLength(1);
    expect(editor.state.doc.textBetween(matches[0].from, matches[0].to)).toBe("Hello world");

    editor.destroy();
  });

  it("navigates next/prev with wrap-around, renders inline decorations, and clears cleanly", () => {
    const onStatsChange = vi.fn();
    const editor = createTestEditor(
      "<p>alpha one</p><p>alpha two</p><p>alpha three</p>",
      onStatsChange
    );

    // Put cursor at start so first match is index 0
    editor.commands.setTextSelection(1);

    const initial = setEditorSearchQuery(editor, "alpha");
    expect(initial.stats).toEqual({ total: 3, current: 0 });
    expect(editor.view.dom.querySelectorAll(".luno-editor-search-match")).toHaveLength(3);
    expect(editor.view.dom.querySelectorAll(".luno-editor-search-match-current")).toHaveLength(1);

    const next1 = findNextEditorSearchMatch(editor);
    expect(next1.stats).toEqual({ total: 3, current: 1 });

    const next2 = findNextEditorSearchMatch(editor);
    expect(next2.stats).toEqual({ total: 3, current: 2 });

    // Wraps around to 0
    const next3 = findNextEditorSearchMatch(editor);
    expect(next3.stats).toEqual({ total: 3, current: 0 });

    // Prev wraps around to 2
    const prev1 = findPrevEditorSearchMatch(editor);
    expect(prev1.stats).toEqual({ total: 3, current: 2 });

    clearEditorSearch(editor);
    expect(getEditorSearchState(editor)?.matches).toHaveLength(0);
    expect(editor.view.dom.querySelectorAll(".luno-editor-search-match")).toHaveLength(0);

    editor.destroy();
  });

  it("does not pollute undo history when searching and navigating matches", () => {
    const editor = createTestEditor("<p>first draft</p>");

    editor.commands.insertContent(" updated");
    expect(editor.can().undo()).toBe(true);

    setEditorSearchQuery(editor, "draft");
    findNextEditorSearchMatch(editor);
    findPrevEditorSearchMatch(editor);
    clearEditorSearch(editor);

    // Undoing should immediately revert the content edit, not a search transaction
    editor.commands.undo();
    expect(editor.getText()).toBe("first draft");

    editor.destroy();
  });

  it("recomputes match count automatically when document changes while search is active", () => {
    const onStatsChange = vi.fn();
    const editor = createTestEditor("<p>note alpha</p>", onStatsChange);

    setEditorSearchQuery(editor, "alpha");
    expect(getEditorSearchState(editor)?.matches).toHaveLength(1);

    editor.commands.insertContentAt(editor.state.doc.content.size - 1, " and alpha");
    expect(getEditorSearchState(editor)?.matches).toHaveLength(2);
    expect(onStatsChange).toHaveBeenLastCalledWith({ total: 2, current: 0 });

    editor.destroy();
  });

  it("unfolds folded headings when navigating to a match inside a collapsed section", () => {
    const editor = createTestEditor(
      "<h1>Doc Title</h1><h2>Section A</h2><p>Hidden target keyword</p><h2>Section B</h2><p>Visible text</p>"
    );

    // Find H2 "Section A" pos and fold it
    let sectionAPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "heading" && node.textContent === "Section A") {
        sectionAPos = pos;
        return false;
      }
      return true;
    });
    expect(sectionAPos).toBeGreaterThan(0);

    editor.commands.toggleHeadingFold(sectionAPos);
    expect(headingTogglePluginKey.getState(editor.state)?.foldedPositions.has(sectionAPos)).toBe(true);

    const { activeMatch } = setEditorSearchQuery(editor, "keyword");
    expect(activeMatch).not.toBeNull();

    const unfolded = unfoldHeadingsContainingPos(editor, activeMatch!.from);
    expect(unfolded).toBe(true);
    expect(headingTogglePluginKey.getState(editor.state)?.foldedPositions.has(sectionAPos)).toBe(false);

    // Ensure scroll helper runs safely without throwing in jsdom
    expect(() => scrollEditorSearchMatchIntoView(editor, null, activeMatch)).not.toThrow();

    editor.destroy();
  });

  it("extracts clean single-line selection for prefill and ignores multi-line selections", () => {
    const editor = createTestEditor("<p>Hello Luno</p><p>Second line</p>");

    // Single-line selection: "Luno"
    editor.commands.setTextSelection({ from: 7, to: 11 });
    expect(getSelectedEditorSearchText(editor)).toBe("Luno");

    // Multi-line selection spanning two paragraphs -> ignored
    editor.commands.setTextSelection({ from: 2, to: 18 });
    expect(getSelectedEditorSearchText(editor)).toBe("");

    editor.destroy();
  });

  it("respects maxMatches safety cap", () => {
    const repeated = Array.from({ length: 20 }, () => "a").join(" ");
    const editor = createTestEditor(`<p>${repeated}</p>`);

    const matches = findDocumentSearchMatches(editor.state.doc, "a", 5);
    expect(matches).toHaveLength(5);

    editor.destroy();
  });

  it("supports Match Case and Whole Word options", () => {
    const editor = createTestEditor("<p>Cat cat catalog CAT</p>");

    setEditorSearchQuery(editor, "cat");
    expect(getEditorSearchState(editor)?.matches).toHaveLength(4);

    setEditorSearchOptions(editor, { matchCase: true });
    expect(getEditorSearchState(editor)?.matches).toHaveLength(2);

    setEditorSearchOptions(editor, { matchCase: true, wholeWord: true });
    expect(getEditorSearchState(editor)?.matches).toHaveLength(1);

    setEditorSearchOptions(editor, { matchCase: false, wholeWord: true });
    expect(getEditorSearchState(editor)?.matches).toHaveLength(3);

    editor.destroy();
  });

  it("replaces current match and replaces all matches in a single undoable step", () => {
    const editor = createTestEditor("<p>apple pie and apple juice and apple</p>");
    editor.commands.setTextSelection(1);

    setEditorSearchQuery(editor, "apple");
    expect(getEditorSearchState(editor)?.matches).toHaveLength(3);

    const single = replaceCurrentEditorSearchMatch(editor, "mango");
    expect(single.replaced).toBe(true);
    expect(editor.getText()).toBe("mango pie and apple juice and apple");
    expect(single.stats.total).toBe(2);

    const all = replaceAllEditorSearchMatches(editor, "pear");
    expect(all.replacedCount).toBe(2);
    expect(editor.getText()).toBe("mango pie and pear juice and pear");
    expect(all.stats.total).toBe(0);

    // Single undo reverts the entire Replace All batch
    editor.commands.undo();
    expect(editor.getText()).toBe("mango pie and apple juice and apple");

    // Second undo reverts the single Replace
    editor.commands.undo();
    expect(editor.getText()).toBe("apple pie and apple juice and apple");

    editor.destroy();
  });
});
