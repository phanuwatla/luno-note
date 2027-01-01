import { describe, it, expect } from "vitest";
import { Editor as CoreEditor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {
  findNextInlineMathIndex,
  matchInlineMathAt,
  renderKatexInnerHtml,
  renderKatexMathHtml,
} from "./katexMath";
import { renderLunoAiMarkdown } from "./lunoAiMarkdown";
import { sanitizeHtml } from "./sanitizeHtml";
import {
  MathBlock,
  MathInline,
  parseInlineMarkdownToProseMirrorNodes,
  serializeBlockToRawMarkdown,
} from "@/components/editor/extensions/editorExtensions";
import { renderMarkdownToEditorHtml } from "@/components/Editor";
import { createTurndownService } from "@/components/editor/turndownService";

describe("katexMath", () => {
  it("renders inline and block LaTeX formulas into KaTeX HTML", () => {
    const inlineHtml = renderKatexMathHtml("CO_2", false);
    expect(inlineHtml).toContain('class="luno-math-inline"');
    expect(inlineHtml).toContain('data-type="math-inline"');
    expect(inlineHtml).toContain('data-latex="CO_2"');
    expect(inlineHtml).toContain('class="katex"');

    const blockHtml = renderKatexMathHtml("E = mc^2", true);
    expect(blockHtml).toContain('class="luno-math-block"');
    expect(blockHtml).toContain('data-type="math-block"');
    expect(blockHtml).toContain('data-latex="E = mc^2"');
    expect(blockHtml).toContain("katex-display");
  });

  it("supports mhchem chemistry notation and complex SVG radicals safely through sanitizeHtml", () => {
    const chemHtml = renderKatexMathHtml("\\ce{2H2 + O2 -> 2H2O}", false);
    const sqrtHtml = renderKatexMathHtml("\\sqrt{\\frac{a^2 + b^2}{c}}", true);

    const cleanChem = sanitizeHtml(chemHtml);
    const cleanSqrt = sanitizeHtml(sqrtHtml);

    expect(cleanChem).toContain('data-type="math-inline"');
    expect(cleanChem).toContain('class="katex"');
    expect(cleanSqrt).toContain('data-type="math-block"');
    expect(cleanSqrt).toContain("<svg");
    expect(cleanSqrt).toContain("<path");
  });

  it("never executes untrusted LaTeX commands (trust: false) or crashes on invalid syntax", () => {
    const malicious = renderKatexInnerHtml("\\href{javascript:alert(1)}{click}", false);
    const clean = sanitizeHtml(malicious);
    expect(clean).not.toContain("javascript:");
    expect(clean).not.toContain("<a ");

    const broken = renderKatexInnerHtml("\\frac{1}{", false);
    expect(broken).toContain("katex");
  });

  it("distinguishes valid inline math from currency values and skips code spans", () => {
    expect(matchInlineMathAt("$CO_2$", 0)).toEqual({
      raw: "$CO_2$",
      latex: "CO_2",
      displayMode: false,
    });
    expect(matchInlineMathAt("$N \\equiv N$", 0)).toEqual({
      raw: "$N \\equiv N$",
      latex: "N \\equiv N",
      displayMode: false,
    });

    // Currency false positives must not match
    expect(findNextInlineMathIndex("Price is $50 and tax is $10")).toBeUndefined();
    expect(findNextInlineMathIndex("Costs $10-$20 per month")).toBeUndefined();
    expect(findNextInlineMathIndex("Total $5 ($10 originally)")).toBeUndefined();
    expect(findNextInlineMathIndex("Escaped \\$CO_2\\$ stays literal")).toBeUndefined();

    // Mixed currency + real math on the same line finds only the real math
    const mixed = "ราคา $50-$100 สำหรับสูตร $CO_2$";
    const idx = findNextInlineMathIndex(mixed);
    expect(idx).toBe(mixed.indexOf("$CO_2$"));

    // Inline code spans are skipped
    const withCode = "Use `$CO_2$` in code and $H_2O$ outside";
    const codeIdx = findNextInlineMathIndex(withCode);
    expect(codeIdx).toBe(withCode.indexOf("$H_2O$"));
  });

  it("renders Thai covalent bonding chemistry response in renderLunoAiMarkdown without raw dollar signs", () => {
    const md = [
      "- พันธะเดี่ยว (Single Bond): ใช้ร่วมกัน 1 คู่ (แสดงด้วยขีดเดี่ยว เช่น $H-H$, $Cl-Cl$)",
      "- พันธะคู่ (Double Bond): ใช้ร่วมกัน 2 คู่ (แสดงด้วยสองขีด เช่น $O=O$, $CO_2$)",
      "- พันธะสาม (Triple Bond): ใช้ร่วมกัน 3 คู่ (แสดงด้วยสามขีด เช่น $N \\equiv N$, $HC \\equiv CH$)",
      "- ซิลิคอนไดออกไซด์ ($SiO_2$) และ กรดไฮโดรคลอริก ($HCl$)",
      "",
      "$$",
      "E = mc^2",
      "$$",
      "",
      "รองรับแบบวงเล็บ \\(a^2 + b^2 = c^2\\) และแบบบล็อก:",
      "\\[",
      "\\frac{1}{2}mv^2",
      "\\]",
      "",
      "ราคา $50-$100 และโค้ด `$CO_2$` ต้องไม่โดนแปลง",
    ].join("\n");

    const html = renderLunoAiMarkdown(md);
    const wrapper = document.createElement("div");
    wrapper.innerHTML = html;

    const inlineNodes = Array.from(wrapper.querySelectorAll('span[data-type="math-inline"]'));
    expect(inlineNodes.map((el) => el.getAttribute("data-latex"))).toEqual([
      "H-H",
      "Cl-Cl",
      "O=O",
      "CO_2",
      "N \\equiv N",
      "HC \\equiv CH",
      "SiO_2",
      "HCl",
      "a^2 + b^2 = c^2",
    ]);
    for (const node of inlineNodes) {
      expect(node.querySelector(".katex")).not.toBeNull();
    }

    const blockNodes = Array.from(wrapper.querySelectorAll('div[data-type="math-block"]'));
    expect(blockNodes.map((el) => el.getAttribute("data-latex"))).toEqual([
      "E = mc^2",
      "\\frac{1}{2}mv^2",
    ]);

    // Currency and inline code remain literal
    expect(wrapper.textContent).toContain("$50-$100");
    expect(wrapper.querySelector("code")?.textContent).toBe("$CO_2$");
    // Rendered chemistry formulas do not leak raw "\equiv"
    expect(wrapper.textContent).not.toContain("\\equiv");
  });

  it("round-trips inline and block KaTeX math cleanly through Editor HTML, TipTap, LivePreview, and Turndown", () => {
    const originalMd = [
      "สูตรเคมี $CO_2$ และ $N \\equiv N$ ราคา $50-$100",
      "",
      "$$",
      "E = mc^2",
      "$$",
    ].join("\n");

    const html = renderMarkdownToEditorHtml(originalMd);
    expect(html).toContain('data-type="math-inline"');
    expect(html).toContain('data-latex="CO_2"');
    expect(html).toContain('data-type="math-block"');
    expect(html).toContain('data-latex="E = mc^2"');

    const editor = new CoreEditor({
      extensions: [StarterKit, MathInline, MathBlock],
      content: html,
    });

    try {
      // Live Preview serialization & re-parsing of inline math
      const firstPara = editor.state.doc.child(0);
      const serialized = serializeBlockToRawMarkdown(editor.state.doc, 0, firstPara, false);
      expect(serialized.rawMarkdown).toBe("สูตรเคมี $CO_2$ และ $N \\equiv N$ ราคา $50-$100");

      const reparsed = parseInlineMarkdownToProseMirrorNodes(
        serialized.rawMarkdown,
        editor.state.schema
      );
      const mathNodes = reparsed.filter((n) => n.type.name === "mathInline");
      expect(mathNodes.map((n) => n.attrs.latex)).toEqual(["CO_2", "N \\equiv N"]);

      // Turndown Markdown serialization round-trip
      const td = createTurndownService();
      const roundTrippedMd = td.turndown(editor.getHTML());
      expect(roundTrippedMd).toContain("$CO_2$");
      expect(roundTrippedMd).toContain("$N \\equiv N$");
      expect(roundTrippedMd).toContain("$50-$100");
      expect(roundTrippedMd).toContain("$$\nE = mc^2\n$$");
    } finally {
      editor.destroy();
    }
  });
});
