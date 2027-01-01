import { describe, it, expect } from "vitest";
import { renderLunoAiMarkdown } from "./lunoAiMarkdown";
import { highlightCode, getLanguageLabel } from "./syntaxHighlighter";

describe("syntaxHighlighter", () => {
  it("resolves language display names correctly", () => {
    expect(getLanguageLabel("js")).toBe("JavaScript");
    expect(getLanguageLabel("javascript")).toBe("JavaScript");
    expect(getLanguageLabel("ts")).toBe("TypeScript");
    expect(getLanguageLabel("python")).toBe("Python");
    expect(getLanguageLabel("py")).toBe("Python");
    expect(getLanguageLabel("bash")).toBe("Bash");
    expect(getLanguageLabel("")).toBe("Plain Text");
    expect(getLanguageLabel(undefined)).toBe("Plain Text");
  });

  it("highlights code using lowlight classes", () => {
    const code = "const x = 42;";
    const highlighted = highlightCode(code, "javascript");
    expect(highlighted).toContain("hljs-keyword");
    expect(highlighted).toContain("const");
    expect(highlighted).toContain("hljs-number");
    expect(highlighted).toContain("42");
  });

  it("handles unknown languages gracefully", () => {
    const code = "unknown syntax text";
    const highlighted = highlightCode(code, "unknownlang123");
    expect(highlighted).toContain("unknown syntax text");
  });
});

describe("renderLunoAiMarkdown", () => {
  it("renders code blocks with code-block-wrapper, header, language, and copy button", () => {
    const md = "```js\nconst greeting = 'hello';\n```";
    const html = renderLunoAiMarkdown(md);

    expect(html).toContain("code-block-wrapper");
    expect(html).toContain("code-block-header");
    expect(html).toContain("JavaScript");
    expect(html).toContain("data-copy-code=\"true\"");
    expect(html).toContain("data-code=");
    expect(html).toContain("hljs-keyword");
    expect(html).toContain("hljs-string");
  });

  it("includes line numbers gutter when showCodeLineNumbers is true", () => {
    const md = "```python\ndef add(a, b):\n    return a + b\n```";
    const htmlWithNumbers = renderLunoAiMarkdown(md, { showCodeLineNumbers: true });
    expect(htmlWithNumbers).toContain("code-line-numbers");
    expect(htmlWithNumbers).toContain(">1<");
    expect(htmlWithNumbers).toContain(">2<");

    const htmlWithoutNumbers = renderLunoAiMarkdown(md, { showCodeLineNumbers: false });
    expect(htmlWithoutNumbers).not.toContain("code-line-numbers");
  });

  it("only includes copy button and no insert button matching editor code block", () => {
    const md = "```html\n<div>Test</div>\n```";
    const html = renderLunoAiMarkdown(md);
    expect(html).toContain("data-copy-code=\"true\"");
    expect(html).not.toContain("data-insert-code");
    expect(html).not.toContain("luno-code-insert-btn");
  });

  it("renders inline highlight ==text== into <mark class=\"luno-highlight\">", () => {
    const md = "This is ==highlighted text== here.";
    const html = renderLunoAiMarkdown(md);
    expect(html).toContain("<mark class=\"luno-highlight\">highlighted text</mark>");
  });

  it("wraps tables in tableWrapper matching Editor structure", () => {
    const md = "| Name | Value |\n| --- | --- |\n| Test | 100 |";
    const html = renderLunoAiMarkdown(md);
    expect(html).toContain("tableWrapper");
    expect(html).toContain("<table");
    expect(html).toContain("Test");
    expect(html).toContain("100");
  });

  it("converts task lists into data-type=\"taskList\" and data-type=\"taskItem\" with real checkbox inputs", () => {
    const md = "- [ ] Pending task\n- [x] Completed task";
    const html = renderLunoAiMarkdown(md);
    const wrapper = document.createElement("div");
    wrapper.innerHTML = html;

    const list = wrapper.querySelector('ul[data-type="taskList"]');
    expect(list).not.toBeNull();

    const items = Array.from(wrapper.querySelectorAll('li[data-type="taskItem"]'));
    expect(items).toHaveLength(2);
    expect(items[0].getAttribute("data-checked")).toBe("false");
    expect(items[1].getAttribute("data-checked")).toBe("true");

    const checkboxes = items.map(
      (item) => item.querySelector('label.task-checkbox-label input[type="checkbox"]') as HTMLInputElement | null
    );
    expect(checkboxes[0]).not.toBeNull();
    expect(checkboxes[0]!.checked).toBe(false);
    expect(checkboxes[0]!.disabled).toBe(true);
    expect(checkboxes[1]).not.toBeNull();
    expect(checkboxes[1]!.checked).toBe(true);
    expect(checkboxes[1]!.disabled).toBe(true);

    expect(items[0].querySelector(".task-item-text")?.textContent?.trim()).toBe("Pending task");
    expect(items[1].querySelector(".task-item-text")?.textContent?.trim()).toBe("Completed task");
  });

  it("preserves nested task lists and does not steal child checkboxes onto parent bullet/ordered items", () => {
    const md = [
      "### Tasks",
      "- [x] Parent task",
      "  - [ ] Child pending",
      "  - [x] Child done",
      "",
      "### Bullet Group",
      "- Regular bullet group",
      "  - [ ] Nested task under bullet",
      "",
      "### Numbered Group",
      "1. Numbered group",
      "   - [ ] Nested task under number",
    ].join("\n");

    const html = renderLunoAiMarkdown(md);
    const wrapper = document.createElement("div");
    wrapper.innerHTML = html;

    // Nested task list inside checked parent task
    const parentTask = wrapper.querySelector('ul[data-type="taskList"] > li[data-type="taskItem"][data-checked="true"]');
    expect(parentTask).not.toBeNull();
    const parentContent = Array.from(parentTask!.children).find((el) =>
      el.classList.contains("task-item-content")
    );
    expect(parentContent).toBeDefined();
    const parentTextEl = Array.from(parentContent!.children).find(
      (el) => el.classList.contains("task-item-text") || el.tagName === "P"
    );
    expect(parentTextEl?.textContent?.trim()).toBe("Parent task");

    const nestedTaskList = Array.from(parentContent!.children).find(
      (el) => el.tagName === "UL" && el.getAttribute("data-type") === "taskList"
    );
    expect(nestedTaskList).toBeDefined();
    const nestedItems = Array.from(nestedTaskList!.children).filter(
      (el) => el.tagName === "LI" && el.getAttribute("data-type") === "taskItem"
    );
    expect(nestedItems).toHaveLength(2);
    expect(nestedItems[0].getAttribute("data-checked")).toBe("false");
    expect(nestedItems[0].querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(nestedItems[1].getAttribute("data-checked")).toBe("true");
    expect((nestedItems[1].querySelector('input[type="checkbox"]') as HTMLInputElement | null)?.checked).toBe(true);

    // Regular bullet list stays regular while its nested task list becomes taskList
    const allUls = Array.from(wrapper.querySelectorAll("ul"));
    const regularBulletUl = allUls.find(
      (ul) => !ul.hasAttribute("data-type") && ul.textContent?.includes("Regular bullet group")
    );
    expect(regularBulletUl).toBeDefined();
    const bulletParentLi = Array.from(regularBulletUl!.children).find((el) => el.tagName === "LI");
    expect(bulletParentLi?.getAttribute("data-type")).toBeNull();
    expect(
      bulletParentLi?.querySelector('ul[data-type="taskList"] li[data-type="taskItem"] input[type="checkbox"]')
    ).not.toBeNull();

    // Ordered list stays numbered while its nested task list becomes taskList
    const orderedLi = wrapper.querySelector("ol > li");
    expect(orderedLi).not.toBeNull();
    expect(orderedLi?.getAttribute("data-type")).toBeNull();
    expect(
      orderedLi?.querySelector('ul[data-type="taskList"] li[data-type="taskItem"] input[type="checkbox"]')
    ).not.toBeNull();
  });

  it("handles loose task lists, checklist shorthands, details blocks, and leaves code fences and links intact", () => {
    const md = [
      "- [] Compact empty checkbox",
      "",
      "[ ] Standalone open task",
      "[x] Standalone done task",
      "- [x](https://example.com)",
      "",
      "```md",
      "[ ] Inside code fence stays literal",
      "```",
      "",
      "<details>",
      "<summary>Hidden checklist</summary>",
      "- [ ] Inside details",
      "</details>",
    ].join("\n");

    const html = renderLunoAiMarkdown(md);
    const wrapper = document.createElement("div");
    wrapper.innerHTML = html;

    const taskItems = Array.from(wrapper.querySelectorAll('li[data-type="taskItem"]'));
    expect(taskItems.map((el) => el.textContent?.trim())).toEqual([
      "Compact empty checkbox",
      "Standalone open task",
      "Standalone done task",
      "Inside details",
    ]);

    // Link - [x](https://example.com) must stay a link, NOT become a checkbox
    const link = wrapper.querySelector('a[href="https://example.com"]');
    expect(link).not.toBeNull();
    expect(link?.textContent).toBe("x");

    // Fenced code block must not be rewritten into "- [ ]"
    const codeText = wrapper.querySelector("pre code")?.textContent || "";
    expect(codeText).toContain("[ ] Inside code fence stays literal");
    expect(codeText).not.toContain("- [ ] Inside code fence");
  });

  it("renders wikilinks, footnotes, stripped frontmatter, and inline hashtags matching Editor", () => {
    const md = [
      "---",
      "icon: lucide:Calendar",
      "tags:",
      "  - daily",
      "---",
      "# Summary #work #123",
      "",
      "See [[review.md|Review Notes]] and `[[literal]]`[^1].",
      "",
      "[^1]: Footnote **detail** here.",
    ].join("\n");

    const html = renderLunoAiMarkdown(md, {
      stripFrontmatter: true,
      renderHashtags: true,
      theme: "emerald",
      tagColorStyle: "multicolor",
    });
    const wrapper = document.createElement("div");
    wrapper.innerHTML = html;

    // Frontmatter must not leak into rendered preview
    expect(wrapper.textContent).not.toContain("lucide:Calendar");
    expect(wrapper.querySelector("h1")?.textContent).toContain("Summary");

    // Inline hashtag badge for #work, not pure digits #123
    const badges = Array.from(wrapper.querySelectorAll(".inline-tag-badge"));
    expect(badges.map((b) => b.textContent)).toEqual(["#work"]);

    // Wikilink outside inline code rendered; inside inline code stays literal
    const wikilink = wrapper.querySelector('a[data-wikilink="review.md"]');
    expect(wikilink).not.toBeNull();
    expect(wikilink?.textContent).toBe("Review Notes");
    expect(wrapper.querySelector("code")?.textContent).toBe("[[literal]]");

    // Footnote reference & definition
    expect(wrapper.querySelector('sup a[data-footnote-ref="1"]')?.textContent).toBe("[1]");
    const fnDef = wrapper.querySelector('p[data-footnote-def="1"]');
    expect(fnDef).not.toBeNull();
    expect(fnDef?.querySelector("strong")?.textContent).toBe("detail");
  });

  it("renders blockquotes and inline code cleanly", () => {
    const md = "> This is an important note\n\nUse the `console.log()` function.";
    const html = renderLunoAiMarkdown(md);
    expect(html).toContain("<blockquote");
    expect(html).toContain("<code");
    expect(html).toContain("console.log()");
  });
});
