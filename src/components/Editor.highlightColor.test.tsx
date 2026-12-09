import { describe, it, expect, afterEach } from "vitest";
import { Editor as CoreEditor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { ANNOTATION_HIGHLIGHT_COLORS, ANNOTATION_TOOL_DEFAULTS } from "@/lib/annotationPresets";
import {
  DEFAULT_HIGHLIGHT_COLOR,
  Highlight,
  TextColor,
  Underline,
  applyEditorHighlightColor,
  extractHighlightColorFromAttrsString,
  extractHighlightColorFromElement,
  formatHighlightBackgroundCss,
  normalizeHighlightColor,
  removeEditorHighlight,
  toggleEditorHighlight,
} from "@/lib/tiptapCustomMarks";
import { createTurndownService } from "@/components/editor/turndownService";
import {
  parseInlineMarkdownToProseMirrorNodes,
  serializeInlineNodesToRawMarkdown,
} from "@/components/editor/extensions/livePreview";
import { CustomParagraph, renderMarkdownToEditorHtml } from "@/components/Editor";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { generatePdfHtml } from "@/lib/pdfExportGenerator";
import { generateDocHtml } from "@/lib/docExportGenerator";

const td = createTurndownService();

const editorsToCleanup: CoreEditor[] = [];

function createHighlightTestEditor(content: string): CoreEditor {
  const editor = new CoreEditor({
    extensions: [
      StarterKit.configure({ paragraph: false, underline: false }),
      CustomParagraph,
      Underline,
      Highlight,
      TextColor,
    ],
    content,
    parseOptions: { preserveWhitespace: "full" },
  });
  editorsToCleanup.push(editor);
  return editor;
}

afterEach(() => {
  while (editorsToCleanup.length > 0) {
    editorsToCleanup.pop()?.destroy();
  }
});

describe("Highlight color normalization & security helpers", () => {
  it("normalizes default yellow to null and custom colors to lowercase #rrggbb", () => {
    expect(DEFAULT_HIGHLIGHT_COLOR).toBe(ANNOTATION_TOOL_DEFAULTS.highlightColor.toLowerCase());
    expect(normalizeHighlightColor("#facc15")).toBeNull();
    expect(normalizeHighlightColor("#FACC15")).toBeNull();
    expect(normalizeHighlightColor("rgba(250, 204, 21, 0.4)")).toBeNull();
    expect(normalizeHighlightColor(null)).toBeNull();
    expect(normalizeHighlightColor("")).toBeNull();

    expect(normalizeHighlightColor("#4ADE80")).toBe("#4ade80");
    expect(normalizeHighlightColor("rgb(56, 189, 248)")).toBe("#38bdf8");
    expect(normalizeHighlightColor("rgba(244, 114, 182, 0.4)")).toBe("#f472b6");
    expect(formatHighlightBackgroundCss("#4ade80")).toBe("rgba(74, 222, 128, 0.4)");
    expect(formatHighlightBackgroundCss("#facc15")).toBeNull();
  });

  it("rejects transparent values and malicious CSS injection strings", () => {
    expect(normalizeHighlightColor("transparent")).toBeNull();
    expect(normalizeHighlightColor("inherit")).toBeNull();
    expect(normalizeHighlightColor("rgba(0, 0, 0, 0)")).toBeNull();
    expect(normalizeHighlightColor("rgba(255, 255, 255, 0.0)")).toBeNull();
    expect(normalizeHighlightColor("red; background-image: url(javascript:alert(1))")).toBeNull();
    expect(normalizeHighlightColor("#4ade80; } body { display: none }")).toBeNull();
    expect(formatHighlightBackgroundCss("red; expression(alert(1))")).toBeNull();
  });

  it("extracts highlight colors from DOM elements and raw HTML attribute strings", () => {
    const greenMark = document.createElement("mark");
    greenMark.setAttribute("data-color", "#4ade80");
    expect(extractHighlightColorFromElement(greenMark)).toBe("#4ade80");

    const blueMark = document.createElement("mark");
    blueMark.setAttribute("style", "background-color: rgba(56, 189, 248, 0.4)");
    expect(extractHighlightColorFromElement(blueMark)).toBe("#38bdf8");

    const defaultMark = document.createElement("mark");
    defaultMark.className = "luno-highlight";
    expect(extractHighlightColorFromElement(defaultMark)).toBeNull();

    const transparentSpan = document.createElement("span");
    transparentSpan.setAttribute("style", "background-color: rgba(0, 0, 0, 0)");
    expect(extractHighlightColorFromElement(transparentSpan)).toBeNull();

    expect(
      extractHighlightColorFromAttrsString(' style="background-color: rgba(192, 132, 252, 0.4)"')
    ).toBe("#c084fc");
    expect(extractHighlightColorFromAttrsString(' data-color="#fb923c"')).toBe("#fb923c");
    expect(
      extractHighlightColorFromAttrsString(' data-color="red; background: url(evil)"')
    ).toBeNull();
  });
});

describe("TipTap Highlight mark commands & cursor helpers", () => {
  it("applies, switches, toggles, and removes highlight colors cleanly", () => {
    const editor = createHighlightTestEditor("<p>Hello world</p>");
    editor.commands.setTextSelection({ from: 1, to: 6 }); // "Hello"

    // Default yellow highlight renders without inline style
    editor.commands.setHighlight({ color: "#facc15" });
    expect(editor.isActive("highlight")).toBe(true);
    expect(editor.getAttributes("highlight")?.color).toBeNull();
    expect(editor.getHTML()).toContain('<mark class="luno-highlight">Hello</mark>');

    // Switch Yellow -> Green
    editor.commands.setHighlight({ color: "#4ade80" });
    expect(editor.getAttributes("highlight")?.color).toBe("#4ade80");
    expect(editor.getHTML()).toContain('data-color="#4ade80"');
    expect(editor.getHTML()).toContain("background-color: rgba(74, 222, 128, 0.4)");

    // toggleHighlight with a different color switches Green -> Pink
    editor.commands.toggleHighlight({ color: "#f472b6" });
    expect(editor.getAttributes("highlight")?.color).toBe("#f472b6");

    // toggleHighlight with the same color removes Pink highlight
    editor.commands.toggleHighlight({ color: "#f472b6" });
    expect(editor.isActive("highlight")).toBe(false);
    expect(editor.getHTML()).not.toContain("<mark");

    // Re-apply Blue, then toggleHighlight() with no args removes it
    editor.commands.setHighlight({ color: "#38bdf8" });
    expect(editor.getAttributes("highlight")?.color).toBe("#38bdf8");
    editor.commands.toggleHighlight();
    expect(editor.isActive("highlight")).toBe(false);
  });

  it("ignores transparent background spans when parsing HTML", () => {
    const editor = createHighlightTestEditor(
      '<p><span style="background-color: transparent">plain1</span> <span style="background-color: rgba(0, 0, 0, 0)">plain2</span> <span style="background-color: #2dd4bf">teal</span></p>'
    );
    const html = editor.getHTML();
    expect(html).not.toContain("<mark>plain1");
    expect(html).not.toContain("plain1</mark>");
    expect(html).not.toContain("plain2</mark>");
    expect(html).toContain('data-color="#2dd4bf"');
    expect(html).toContain(">teal</mark>");
  });

  it("recolors and removes enclosing highlight span when cursor is collapsed strictly inside", () => {
    const editor = createHighlightTestEditor(
      '<p>Prefix <mark class="luno-highlight">highlighted</mark> suffix</p>'
    );
    // Place collapsed cursor strictly inside "highlighted" (between 'h' and 'i' -> pos 10)
    editor.commands.setTextSelection(11);
    expect(editor.state.selection.empty).toBe(true);
    expect(editor.isActive("highlight")).toBe(true);

    // Changing color updates the entire enclosing highlight span while keeping cursor collapsed
    applyEditorHighlightColor(editor, "#38bdf8");
    expect(editor.state.selection.empty).toBe(true);
    expect(editor.state.selection.from).toBe(11);
    expect(editor.getHTML()).toContain('data-color="#38bdf8"');
    expect(editor.getHTML()).toContain(">highlighted</mark>");

    // Removing highlight clears the entire enclosing span while preserving cursor position
    removeEditorHighlight(editor);
    expect(editor.state.selection.empty).toBe(true);
    expect(editor.state.selection.from).toBe(11);
    expect(editor.getHTML()).not.toContain("<mark");
  });

  it("uses active highlight color on toggleEditorHighlight and does not erase previous word at trailing edge", () => {
    const editor = createHighlightTestEditor("<p>Alpha Beta</p>");

    // Select "Alpha" and toggle with green active color
    editor.commands.setTextSelection({ from: 1, to: 6 });
    toggleEditorHighlight(editor, "#4ade80");
    expect(editor.getHTML()).toContain('data-color="#4ade80"');
    expect(editor.getHTML()).toContain(">Alpha</mark>");

    // Place collapsed cursor at trailing edge of "Alpha" (pos 6) and toggle off
    editor.commands.setTextSelection(6);
    toggleEditorHighlight(editor, "#4ade80");
    // "Alpha" must stay highlighted; only storedMarks are cleared for subsequent typing
    expect(editor.getHTML()).toContain(">Alpha</mark>");
    expect(editor.isActive("highlight")).toBe(false);
  });
});

describe("Markdown save/reload & Live Preview round-trip for colored highlights", () => {
  it("preserves all PDF/Canvas preset colors and custom hex colors across Markdown save and reload", () => {
    const customColors = [...ANNOTATION_HIGHLIGHT_COLORS, "#a3e635"];

    for (const color of customColors) {
      const editor1 = createHighlightTestEditor("<p>ข้อความ ทดสอบ ไฮไลต์</p>");
      editor1.commands.setTextSelection({ from: 9, to: 14 }); // "ทดสอบ"
      editor1.commands.setHighlight({ color });

      const savedMd = td.turndown(editor1.getHTML()).trim();
      const expectedNormalized = normalizeHighlightColor(color);
      if (expectedNormalized === null) {
        expect(savedMd).toBe("ข้อความ ==ทดสอบ== ไฮไลต์");
      } else {
        const expectedBg = formatHighlightBackgroundCss(expectedNormalized);
        expect(savedMd).toBe(`ข้อความ <mark style="background-color: ${expectedBg}">ทดสอบ</mark> ไฮไลต์`);
      }

      const reloadedHtml = renderMarkdownToEditorHtml(savedMd);
      const editor2 = createHighlightTestEditor(reloadedHtml);
      editor2.commands.setTextSelection(11);
      expect(editor2.isActive("highlight")).toBe(true);
      expect(editor2.getAttributes("highlight")?.color ?? null).toBe(expectedNormalized);
    }
  });

  it("preserves mixed highlight colors, bold, and textColor combined across Markdown round-trip", () => {
    const editor1 = createHighlightTestEditor("<p>Yellow Green BoldBlue RedOnPink</p>");
    // "Yellow" (1..7)
    editor1.commands.setTextSelection({ from: 1, to: 7 });
    editor1.commands.setHighlight({ color: "#facc15" });
    // "Green" (8..13)
    editor1.commands.setTextSelection({ from: 8, to: 13 });
    editor1.commands.setHighlight({ color: "#4ade80" });
    // "BoldBlue" (14..22)
    editor1.commands.setTextSelection({ from: 14, to: 22 });
    editor1.commands.toggleBold();
    editor1.commands.setHighlight({ color: "#38bdf8" });
    // "RedOnPink" (23..32)
    editor1.commands.setTextSelection({ from: 23, to: 32 });
    editor1.commands.setColor("#dc2626");
    editor1.commands.setHighlight({ color: "#f472b6" });

    const savedMd = td.turndown(editor1.getHTML()).trim();
    expect(savedMd).toContain("==Yellow==");
    expect(savedMd).toContain('<mark style="background-color: rgba(74, 222, 128, 0.4)">Green</mark>');
    expect(savedMd).toContain("rgba(56, 189, 248, 0.4)");
    expect(savedMd).toContain("rgba(244, 114, 182, 0.4)");
    expect(savedMd).toMatch(/color:\s*(?:#dc2626|rgb\(220,\s*38,\s*38\))/i);

    const reloadedHtml = renderMarkdownToEditorHtml(savedMd);
    const editor2 = createHighlightTestEditor(reloadedHtml);

    // Verify every segment retained its exact marks after reload
    editor2.commands.setTextSelection(3); // Yellow
    expect(editor2.isActive("highlight")).toBe(true);
    expect(editor2.getAttributes("highlight")?.color).toBeNull();

    editor2.commands.setTextSelection(10); // Green
    expect(editor2.isActive("highlight")).toBe(true);
    expect(editor2.getAttributes("highlight")?.color).toBe("#4ade80");

    editor2.commands.setTextSelection(17); // BoldBlue
    expect(editor2.isActive("bold")).toBe(true);
    expect(editor2.isActive("highlight")).toBe(true);
    expect(editor2.getAttributes("highlight")?.color).toBe("#38bdf8");

    editor2.commands.setTextSelection(26); // RedOnPink
    expect(editor2.isActive("highlight")).toBe(true);
    expect(editor2.getAttributes("highlight")?.color).toBe("#f472b6");
    expect(editor2.getAttributes("textColor")?.color).toBeTruthy();
  });

  it("round-trips colored and default highlights cleanly in Live Preview expand & collapse", () => {
    const editor = createHighlightTestEditor(
      '<p><mark class="luno-highlight">Yellow</mark> <mark class="luno-highlight" data-color="#c084fc" style="background-color: rgba(192, 132, 252, 0.4)"><strong>PurpleBold</strong></mark></p>'
    );
    const paragraph = editor.state.doc.firstChild!;
    const children: typeof paragraph[] = [];
    paragraph.forEach((child) => {
      if (child.isText) children.push(child);
    });

    const { rawMarkdown } = serializeInlineNodesToRawMarkdown(children);
    expect(rawMarkdown).toBe(
      '==Yellow== <mark style="background-color: rgba(192, 132, 252, 0.4)">**PurpleBold**</mark>'
    );

    const parsedNodes = parseInlineMarkdownToProseMirrorNodes(rawMarkdown, editor.state.schema);
    expect(parsedNodes.length).toBe(3);

    const yellowNode = parsedNodes[0];
    expect(yellowNode.text).toBe("Yellow");
    const yellowMark = yellowNode.marks.find((m) => m.type.name === "highlight");
    expect(yellowMark).toBeTruthy();
    expect(yellowMark?.attrs?.color).toBeNull();

    const purpleNode = parsedNodes[2];
    expect(purpleNode.text).toBe("PurpleBold");
    const purpleMark = purpleNode.marks.find((m) => m.type.name === "highlight");
    expect(purpleMark).toBeTruthy();
    expect(purpleMark?.attrs?.color).toBe("#c084fc");
    expect(purpleNode.marks.some((m) => m.type.name === "bold")).toBe(true);
  });
});

describe("Sanitization and PDF/DOC export parity for colored highlights", () => {
  it("preserves safe colored <mark> attributes while stripping XSS payloads", () => {
    const safeMark =
      '<mark class="luno-highlight" data-color="#4ade80" style="background-color: rgba(74, 222, 128, 0.4)">Safe</mark>';
    const sanitized = sanitizeHtml(safeMark);
    expect(sanitized).toContain('data-color="#4ade80"');
    expect(sanitized).toContain("background-color");
    expect(sanitized).toContain(">Safe</mark>");

    const xssMark =
      '<mark class="luno-highlight" onclick="alert(1)" style="background-color: rgba(74, 222, 128, 0.4)">Clean</mark>';
    const sanitizedXss = sanitizeHtml(xssMark);
    expect(sanitizedXss).not.toContain("onclick");
    expect(sanitizedXss).toContain(">Clean</mark>");
  });

  it("scopes default yellow !important in PDF and DOC exports so custom highlight colors remain intact", () => {
    const bodyHtml =
      '<p><mark class="luno-highlight">Yellow</mark> <mark class="luno-highlight" data-color="#38bdf8" style="background-color: rgba(56, 189, 248, 0.4)">Blue</mark></p>';

    const pdfHtml = generatePdfHtml({ title: "Highlight Export", bodyHtml });
    expect(pdfHtml).toContain('mark:not([data-color]):not([style*="background"])');
    expect(pdfHtml).toContain('data-color="#38bdf8"');
    expect(pdfHtml).toContain("rgba(56, 189, 248, 0.4)");

    const docHtml = generateDocHtml({ title: "Highlight Export", bodyHtml });
    expect(docHtml).toContain('mark:not([data-color]):not([style*="background"])');
    expect(docHtml).toContain('data-color="#38bdf8"');
    expect(docHtml).toContain("rgba(56, 189, 248, 0.4)");
  });
});
