import { Marked } from "marked";
import type { AppTheme } from "@/hooks/useAppSettings";
import { parseFrontmatterAndTags } from "@/lib/frontmatter";
import { createMarkedKatexExtensions } from "@/lib/katexMath";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { highlightCode, getLanguageLabel, escapeHtml } from "@/lib/syntaxHighlighter";
import { getTagColorClass } from "@/lib/tagColors";

export interface LunoAiMarkdownOptions {
  showCodeLineNumbers?: boolean;
  accentHeadings?: boolean;
  copyButtonText?: string;
  canInsertToNote?: boolean;
  /** Skip reading/writing the LRU cache for transient streaming frames. */
  skipCache?: boolean;
  /** Strip leading YAML frontmatter block when previewing full note documents (matching Editor). */
  stripFrontmatter?: boolean;
  /** Render inline #tag pill badges matching Editor's HashtagDecoration. */
  renderHashtags?: boolean;
  /** Active app theme for inline #tag badge colors. */
  theme?: AppTheme;
  /** Active tag color style for inline #tag badges. */
  tagColorStyle?: "multicolor" | "accent";
}

const markdownRenderCache = new Map<string, string>();
const MAX_CACHE_SIZE = 150;
const markedInstanceCache = new Map<string, Marked>();
const SKIP_INLINE_TRANSFORM_TAGS = new Set(["pre", "code", "a", "input", "style", "script"]);
const BLOCK_CHILD_TAG_RE = /^(UL|OL|P|DIV|BLOCKQUOTE|PRE|TABLE|HR|DETAILS)$/i;

function getCachedLunoAiMarked(options?: LunoAiMarkdownOptions): Marked {
  const key = `${Boolean(options?.showCodeLineNumbers)}:${options?.copyButtonText || "Copy"}`;
  const existing = markedInstanceCache.get(key);
  if (existing) return existing;
  const created = createLunoAiMarked(options);
  if (markedInstanceCache.size >= 16) {
    markedInstanceCache.clear();
  }
  markedInstanceCache.set(key, created);
  return created;
}

function createLunoAiMarked(options?: LunoAiMarkdownOptions): Marked {
  const marked = new Marked({
    gfm: true,
    breaks: true,
  });

  // 1. Inline Highlight ==highlight== & KaTeX Math ($...$, $$...$$, \(...\), \[...\])
  marked.use({
    extensions: [
      ...createMarkedKatexExtensions({ enableLatexBrackets: true }),
      {
        name: "highlight",
        level: "inline",
        start(src: string) {
          return src.match(/==/)?.index;
        },
        tokenizer(src: string) {
          const match = src.match(/^==((?:\\=|[^\r\n=]|=(?!=))+?)==/);
          if (match) {
            return {
              type: "highlight",
              raw: match[0],
              text: match[1],
              tokens: (this as any).lexer.inlineTokens(match[1]),
            };
          }
        },
        renderer(token: any) {
          return `<mark class="luno-highlight">${(this as any).parser.parseInline(token.tokens || [])}</mark>`;
        },
      },
    ],
  });

  // 2. Custom CodeBlock Renderer matching Editor's CodeBlockNodeView
  marked.use({
    renderer: {
      code(token: { text: string; lang?: string; escaped?: boolean }) {
        const rawCode = token.text || "";
        const lang = (token.lang || "").trim();
        const displayLabel = getLanguageLabel(lang);
        const highlightedHtml = highlightCode(rawCode, lang);
        const encodedCode = encodeURIComponent(rawCode);
        const showLineNumbers = options?.showCodeLineNumbers ?? false;
        const linesCount = Math.max(1, rawCode.split("\n").length);
        const copyLabel = options?.copyButtonText || "Copy";

        const lineNumbersHtml = showLineNumbers
          ? `<div aria-hidden="true" class="code-line-numbers flex flex-col select-none pr-3 text-right text-muted-foreground/65 border-r border-border/30 mr-3.5 shrink-0" style="font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 13.5px; line-height: 22px;">` +
            Array.from({ length: linesCount }, (_, i) =>
              `<span class="block select-none" style="height: 22px; line-height: 22px; margin: 0; padding: 0;">${i + 1}</span>`
            ).join("") +
            `</div>`
          : "";

        return (
          `<div class="code-block-wrapper my-5 md:my-6 rounded-xl border border-border/50 bg-muted/70 overflow-hidden shadow-sm transition-all">` +
          `<div class="code-block-header flex items-center justify-between px-3.5 pt-2 pb-1 text-[11px] select-none border-b border-border/30">` +
          `<span class="font-semibold text-muted-foreground/90">${escapeHtml(displayLabel)}</span>` +
          `<button type="button" class="luno-code-copy-btn flex items-center justify-center p-1 rounded-md text-muted-foreground/80 hover:text-foreground hover:bg-background/40 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-copy-code="true" data-code="${encodedCode}" data-tooltip="${escapeHtml(copyLabel)}" aria-label="${escapeHtml(copyLabel)}">` +
          `<svg class="h-3.5 w-3.5 shrink-0" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>` +
          `</button>` +
          `</div>` +
          `<div class="flex px-3.5 py-2.5 overflow-x-auto text-[13.5px] text-foreground items-start">` +
          lineNumbersHtml +
          `<div class="flex-1 min-w-0" style="font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 13.5px; line-height: 22px;">` +
          `<pre class="outline-none focus:outline-none bg-transparent p-0 m-0 border-0 block" style="font-family: inherit; font-size: inherit; line-height: 22px; white-space: pre; margin: 0; padding: 0;"><code class="language-${escapeHtml(lang || "plaintext")} block" style="font-family: inherit; font-size: inherit; line-height: inherit; background-color: transparent !important; padding: 0 !important; border: none !important;">${highlightedHtml}</code></pre>` +
          `</div>` +
          `</div>` +
          `</div>`
        );
      },
    },
  });

  return marked;
}

/**
 * Fence-aware line preprocessing matching Editor's Markdown conventions
 * without mutating content inside fenced code blocks.
 */
function preprocessLunoAiMarkdownLines(markdownText: string, markedInstance: Marked): string {
  const lines = markdownText.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let inFencedCode = false;
  let fenceChar = "";
  let fenceLength = 0;
  let inMathBlock: "$$" | "\\[" | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/);
    if (fenceMatch && !inMathBlock) {
      const fenceStr = fenceMatch[2];
      if (!inFencedCode) {
        inFencedCode = true;
        fenceChar = fenceStr[0];
        fenceLength = fenceStr.length;
        out.push(line);
        continue;
      } else if (fenceStr[0] === fenceChar && fenceStr.length >= fenceLength && !fenceMatch[3].trim()) {
        inFencedCode = false;
        fenceChar = "";
        fenceLength = 0;
        out.push(line);
        continue;
      }
    }

    if (inFencedCode) {
      out.push(line);
      continue;
    }

    // Preserve multi-line KaTeX math blocks ($$ ... $$ and \[ ... \]) verbatim
    if (inMathBlock === "$$") {
      out.push(line);
      if (/^[ \t]*\$\$[ \t]*$/.test(line)) {
        inMathBlock = null;
      }
      continue;
    }
    if (inMathBlock === "\\[") {
      out.push(line);
      if (/^[ \t]*\\\][ \t]*$/.test(line)) {
        inMathBlock = null;
      }
      continue;
    }
    if (/^[ \t]*\$\$[ \t]*$/.test(line)) {
      inMathBlock = "$$";
      out.push(line);
      continue;
    }
    if (/^[ \t]*\\\[[ \t]*$/.test(line)) {
      inMathBlock = "\\[";
      out.push(line);
      continue;
    }

    // Footnote definitions outside code blocks: e.g. [^1]: This is a footnote.
    const footnoteDefMatch = line.match(/^\[\^([^\]\r\n\s]+)\]:\s*(.*)$/);
    if (footnoteDefMatch) {
      const fnId = footnoteDefMatch[1].trim();
      const fnContent = footnoteDefMatch[2].trim();
      const escapedId = escapeHtml(fnId);
      let parsedBody = escapeHtml(fnContent);
      try {
        const inline = markedInstance.parseInline(fnContent);
        if (typeof inline === "string") {
          parsedBody = inline;
        }
      } catch {
        // fallback to escaped text
      }
      out.push(
        `<p data-footnote-def="${escapedId}" class="footnote-def"><a href="#fnref-${escapedId}" data-footnote-backref="${escapedId}" class="footnote-backref mr-1 select-none">[^${escapedId}]:</a> ${parsedBody}</p>`
      );
      if (i + 1 < lines.length && lines[i + 1].trim()) {
        out.push("");
      }
      continue;
    }

    let processedLine = line;

    // Normalize headings missing a space after hashes (e.g. "##✨Title" -> "## ✨Title")
    processedLine = processedLine
      .replace(/^(#{2,6})([^\s#])/, "$1 $2")
      .replace(/^#([^\s#a-zA-Z0-9_\-\/\u0E00-\u0E7F])/, "# $1");

    // Normalize checklist variants into standard GFM task items (never touching markdown links like [x](url))
    processedLine = processedLine
      .replace(/^([ \t]*[-*+])[ \t]+\[\]([ \t]+.*)$/, "$1 [ ]$2")
      .replace(/^([ \t]*[-*+])[ \t]{2,}\[([ xX])\]([ \t]+.*)$/, "$1 [$2]$3")
      .replace(/^([ \t]*[-*+])[ \t]+\[([ xX])\]([^\s(\[].*)$/, "$1 [$2] $3")
      .replace(/^([ \t]*)\[([ xX])\][ \t]+(.*)$/, "$1- [$2] $3")
      .replace(/^([ \t]*)\[([ xX])\]\s*$/, "$1- [$2] ");

    // Ensure markdown inside <details><summary>...</summary>\n- [ ] ...\n</details> is parsed cleanly
    if (/^\s*<\/details>\s*$/i.test(processedLine) && out.length > 0 && out[out.length - 1].trim() !== "") {
      out.push("");
    }
    out.push(processedLine);
    if (/<\/summary>\s*$/i.test(processedLine) && i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      if (nextLine.trim() && !/^\s*<\/details>\s*$/i.test(nextLine)) {
        out.push("");
      }
    }
  }

  return out.join("\n");
}

/**
 * Finds the task checkbox belonging directly to a given <li> element
 * (either a direct child <input> or inside its first direct <p>), never descending into nested lists.
 */
function findDirectTaskCheckbox(li: HTMLElement): HTMLInputElement | null {
  for (const child of Array.from(li.children)) {
    if (child.tagName === "INPUT" && (child as HTMLInputElement).type === "checkbox") {
      return child as HTMLInputElement;
    }
    if (child.tagName === "P") {
      for (const pChild of Array.from(child.children)) {
        if (pChild.tagName === "INPUT" && (pChild as HTMLInputElement).type === "checkbox") {
          return pChild as HTMLInputElement;
        }
      }
      break;
    }
    if (child.tagName === "UL" || child.tagName === "OL") {
      break;
    }
  }
  return null;
}

/**
 * Normalizes task lists and checklist items into TipTap/Editor structure
 * using DOM node movement (bottom-up) so nested subtasks and mixed lists remain intact.
 */
function postProcessTaskLists(root: HTMLElement) {
  const allListItems = Array.from(root.querySelectorAll("li")).reverse();

  for (const li of allListItems) {
    if (li.getAttribute("data-type") === "taskItem") continue;
    const checkbox = findDirectTaskCheckbox(li);
    if (!checkbox) continue;

    const isChecked = checkbox.checked || checkbox.hasAttribute("checked");

    // Remove the single space marked emits right after <input type="checkbox">
    const nextSibling = checkbox.nextSibling;
    if (nextSibling && nextSibling.nodeType === Node.TEXT_NODE && nextSibling.nodeValue) {
      nextSibling.nodeValue = nextSibling.nodeValue.replace(/^[ \t]+/, "");
      if (!nextSibling.nodeValue) {
        nextSibling.remove();
      }
    }
    checkbox.remove();

    li.setAttribute("data-type", "taskItem");
    li.setAttribute("data-checked", isChecked ? "true" : "false");
    li.classList.add("task-item");

    const label = document.createElement("label");
    label.className = "task-checkbox-label";
    const input = document.createElement("input");
    input.type = "checkbox";
    if (isChecked) {
      input.setAttribute("checked", "");
      input.checked = true;
    }
    input.setAttribute("disabled", "");
    input.disabled = true;
    const styler = document.createElement("span");
    label.appendChild(input);
    label.appendChild(styler);

    const contentDiv = document.createElement("div");
    contentDiv.className = "task-item-content flex-1 min-w-0";

    const existingNodes = Array.from(li.childNodes);
    let inlineWrapper: HTMLDivElement | null = null;
    const flushInlineWrapper = () => {
      if (!inlineWrapper) return;
      while (
        inlineWrapper.lastChild &&
        inlineWrapper.lastChild.nodeType === Node.TEXT_NODE &&
        !(inlineWrapper.lastChild.nodeValue || "").trim()
      ) {
        inlineWrapper.lastChild.remove();
      }
      if (inlineWrapper.childNodes.length > 0) {
        contentDiv.appendChild(inlineWrapper);
      }
      inlineWrapper = null;
    };

    for (const node of existingNodes) {
      const isBlockElement =
        node.nodeType === Node.ELEMENT_NODE &&
        BLOCK_CHILD_TAG_RE.test((node as HTMLElement).tagName);
      if (isBlockElement) {
        flushInlineWrapper();
        contentDiv.appendChild(node);
      } else {
        if (
          !inlineWrapper &&
          node.nodeType === Node.TEXT_NODE &&
          !(node.nodeValue || "").trim()
        ) {
          continue;
        }
        if (!inlineWrapper) {
          inlineWrapper = document.createElement("div");
          inlineWrapper.className = "task-item-text";
        }
        inlineWrapper.appendChild(node);
      }
    }
    flushInlineWrapper();

    li.appendChild(label);
    li.appendChild(contentDiv);
  }

  root.querySelectorAll("ul").forEach((ul) => {
    const hasDirectTaskItem = Array.from(ul.children).some(
      (child) => child.tagName === "LI" && child.getAttribute("data-type") === "taskItem"
    );
    if (hasDirectTaskItem) {
      ul.setAttribute("data-type", "taskList");
      ul.classList.add("task-list");
    }
  });

  root.querySelectorAll("ol").forEach((ol) => {
    const listItems = Array.from(ol.children).filter((child) => child.tagName === "LI");
    if (
      listItems.length > 0 &&
      listItems.every((child) => child.getAttribute("data-type") === "taskItem")
    ) {
      ol.setAttribute("data-type", "taskList");
      ol.classList.add("task-list");
    }
  });
}

/**
 * Walks text nodes outside code blocks, inline code, links, and inputs.
 */
function walkTextNodes(root: Node, visitor: (textNode: Text) => void) {
  const children = Array.from(root.childNodes);
  for (const child of children) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (
        SKIP_INLINE_TRANSFORM_TAGS.has(tag) ||
        el.getAttribute("data-type") === "math-inline" ||
        el.getAttribute("data-type") === "math-block" ||
        el.classList.contains("katex")
      ) {
        continue;
      }
      walkTextNodes(child, visitor);
    } else if (child.nodeType === Node.TEXT_NODE) {
      visitor(child as Text);
    }
  }
}

/**
 * Converts Obsidian/Luno Wikilinks [[Target]] or [[Target|Alias]] into styled Editor links.
 */
function postProcessWikilinks(root: HTMLElement) {
  const wikilinkRegex = /(?<!\!)\[\[([^\]|\r\n]+)(?:\|([^\]\r\n]+))?\]\]/g;
  walkTextNodes(root, (textNode) => {
    const text = textNode.nodeValue || "";
    wikilinkRegex.lastIndex = 0;
    if (!wikilinkRegex.test(text)) return;

    const frag = document.createDocumentFragment();
    wikilinkRegex.lastIndex = 0;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = wikilinkRegex.exec(text)) !== null) {
      const target = (match[1] || "").trim();
      const alias = (match[2] || "").trim();
      if (!target) continue;

      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      const link = document.createElement("a");
      link.href = `wikilink:${encodeURIComponent(target)}`;
      link.setAttribute("data-wikilink", target);
      link.className = "internal-wikilink text-primary underline underline-offset-4 cursor-pointer";
      link.textContent = alias || target;
      frag.appendChild(link);

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex === 0) return;
    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    textNode.replaceWith(frag);
  });
}

/**
 * Converts inline footnote references [^1] into Editor superscript links.
 */
function postProcessFootnoteRefs(root: HTMLElement) {
  const footnoteRefRegex = /(?<!\\)\[\^([^\]\r\n\s]+)\]/g;
  walkTextNodes(root, (textNode) => {
    const text = textNode.nodeValue || "";
    footnoteRefRegex.lastIndex = 0;
    if (!footnoteRefRegex.test(text)) return;

    const frag = document.createDocumentFragment();
    footnoteRefRegex.lastIndex = 0;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = footnoteRefRegex.exec(text)) !== null) {
      const cleanId = (match[1] || "").trim();
      if (!cleanId) continue;

      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      const sup = document.createElement("sup");
      const link = document.createElement("a");
      link.href = `#fn-${cleanId}`;
      link.setAttribute("data-footnote-ref", cleanId);
      link.className = "footnote-ref select-none px-0.5";
      link.textContent = `[${cleanId}]`;
      sup.appendChild(link);
      frag.appendChild(sup);

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex === 0) return;
    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    textNode.replaceWith(frag);
  });
}

/**
 * Converts inline hashtags (#tag) into Editor pill badges when enabled for document previews.
 */
function postProcessHashtags(
  root: HTMLElement,
  theme?: AppTheme,
  tagColorStyle?: "multicolor" | "accent"
) {
  const inlineTagRegex = /(?:^|[\s(\[{])#([a-zA-Z\u0E00-\u0E7F0-9_\-\/]+)(?=[\s)\]},.!?:;\r\n]|$)/g;
  walkTextNodes(root, (textNode) => {
    const text = textNode.nodeValue || "";
    inlineTagRegex.lastIndex = 0;
    if (!inlineTagRegex.test(text)) return;

    const frag = document.createDocumentFragment();
    inlineTagRegex.lastIndex = 0;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = inlineTagRegex.exec(text)) !== null) {
      const rawTag = match[1];
      if (!rawTag || /^\d+$/.test(rawTag)) continue;

      const hashIndex = match[0].indexOf("#");
      const matchStart = match.index + hashIndex;
      const matchEnd = matchStart + 1 + rawTag.length;

      if (matchStart > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, matchStart)));
      }

      const badge = document.createElement("span");
      const colorClass = getTagColorClass(rawTag, theme, undefined, tagColorStyle);
      badge.className = `inline-tag-badge border ${colorClass}`;
      badge.textContent = `#${rawTag}`;
      frag.appendChild(badge);

      lastIndex = matchEnd;
    }

    if (lastIndex === 0) return;
    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    textNode.replaceWith(frag);
  });
}

/**
 * Wraps tables in .tableWrapper to match TipTap Editor scroll layout.
 */
function postProcessTables(root: HTMLElement) {
  root.querySelectorAll("table").forEach((table) => {
    if (!table.parentElement?.classList.contains("tableWrapper")) {
      const wrapper = document.createElement("div");
      wrapper.className = "tableWrapper";
      table.parentNode?.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    }
  });
}

/**
 * Converts native title attributes on markdown elements (links, images, buttons)
 * into data-tooltip attributes so they display with our custom tooltip system.
 */
function postProcessTooltips(root: HTMLElement) {
  root.querySelectorAll("[title]").forEach((el) => {
    const titleVal = el.getAttribute("title");
    if (titleVal && !el.hasAttribute("data-tooltip")) {
      el.setAttribute("data-tooltip", titleVal);
    }
    el.removeAttribute("title");
  });
}

/**
 * Converts raw markdown text to beautiful, syntax-highlighted, editor-consistent HTML for Luno AI.
 */
export function renderLunoAiMarkdown(
  markdownText: string,
  options?: LunoAiMarkdownOptions
): string {
  if (!markdownText) return "";

  const cacheKey = options?.skipCache
    ? ""
    : `${Boolean(options?.showCodeLineNumbers)}:${Boolean(options?.canInsertToNote)}:${Boolean(options?.stripFrontmatter)}:${Boolean(options?.renderHashtags)}:${options?.theme || ""}:${options?.tagColorStyle || ""}:${options?.copyButtonText || "Copy"}:${markdownText.length}:${markdownText}`;
  if (cacheKey) {
    const cached = markdownRenderCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
  }

  let sourceText = markdownText;
  if (options?.stripFrontmatter) {
    const parsedFrontmatter = parseFrontmatterAndTags(sourceText);
    if (parsedFrontmatter.hasFrontmatter && parsedFrontmatter.bodyContent.trim().length > 0) {
      sourceText = parsedFrontmatter.bodyContent;
    }
  }

  const markedInstance = getCachedLunoAiMarked(options);
  const normalizedText = preprocessLunoAiMarkdownLines(sourceText, markedInstance);

  let rawHtml = "";
  try {
    const parsed = markedInstance.parse(normalizedText);
    rawHtml = typeof parsed === "string" ? parsed : normalizedText;
  } catch {
    rawHtml = normalizedText;
  }

  let finalHtml = "";
  if (typeof document !== "undefined") {
    try {
      const root = document.createElement("div");
      root.innerHTML = sanitizeHtml(rawHtml);

      postProcessTaskLists(root);
      postProcessWikilinks(root);
      postProcessFootnoteRefs(root);
      if (options?.renderHashtags) {
        postProcessHashtags(root, options.theme, options.tagColorStyle);
      }
      postProcessTables(root);
      postProcessTooltips(root);

      finalHtml = sanitizeHtml(root.innerHTML);
    } catch {
      finalHtml = sanitizeHtml(rawHtml);
    }
  } else {
    finalHtml = sanitizeHtml(rawHtml);
  }

  if (cacheKey) {
    if (markdownRenderCache.size >= MAX_CACHE_SIZE) {
      const oldestKey = markdownRenderCache.keys().next().value;
      if (oldestKey) markdownRenderCache.delete(oldestKey);
    }
    markdownRenderCache.set(cacheKey, finalHtml);
  }

  return finalHtml;
}
