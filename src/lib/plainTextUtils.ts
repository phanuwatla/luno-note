export type PlainTextCaseMode = "upper" | "lower" | "title" | "sentence";

export type PlainTextLineAction =
  | "sort-asc"
  | "sort-desc"
  | "deduplicate"
  | "remove-empty"
  | "trim";

export type PlainTextListStyle = "bullet" | "numbered" | "checkbox";

export const PLAIN_TEXT_DIVIDER = "--------------------------------";

const NATURAL_LINE_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

const BULLET_LINE_RE = /^([ \t]*)[-*•]\s+(.*)$/;
const NUMBERED_LINE_RE = /^([ \t]*)\d+\.\s+(.*)$/;
const UNCHECKED_BOX_RE = /^([ \t]*)\[ \]\s+(.*)$/;
const CHECKED_BOX_RE = /^([ \t]*)\[[xX]\]\s+(.*)$/;
const ANY_LIST_PREFIX_RE = /^([ \t]*)(?:(?:\[[ xX]\]|[-*•]|\d+\.)\s+)(.*)$/;

function splitLines(text: string): string[] {
  return text.split(/\r\n|\r|\n/);
}

/**
 * Transforms letter casing across Unicode text while leaving scripts without
 * case distinctions (such as Thai) untouched.
 */
export function transformTextCase(text: string, mode: PlainTextCaseMode): string {
  if (!text) return text;
  switch (mode) {
    case "upper":
      return text.toLocaleUpperCase();
    case "lower":
      return text.toLocaleLowerCase();
    case "title":
      return text.replace(
        /(^|[\s\-_/(["'])(\p{L})(\p{L}*)/gu,
        (_match, sep: string, first: string, rest: string) =>
          `${sep}${first.toLocaleUpperCase()}${rest.toLocaleLowerCase()}`
      );
    case "sentence": {
      const lowered = text.toLocaleLowerCase();
      return lowered.replace(
        /(^|[\n\r]|[.!?]\s+)(\p{L})/gu,
        (_match, prefix: string, first: string) => `${prefix}${first.toLocaleUpperCase()}`
      );
    }
    default:
      return text;
  }
}

/**
 * Performs line-oriented plain-text transformations (sort, deduplicate,
 * remove empty lines, trim whitespace).
 */
export function transformPlainTextLines(text: string, action: PlainTextLineAction): string {
  const lines = splitLines(text);
  switch (action) {
    case "sort-asc":
      return [...lines].sort((a, b) => NATURAL_LINE_COLLATOR.compare(a, b)).join("\n");
    case "sort-desc":
      return [...lines].sort((a, b) => NATURAL_LINE_COLLATOR.compare(b, a)).join("\n");
    case "deduplicate": {
      const seen = new Set<string>();
      const result: string[] = [];
      for (const line of lines) {
        if (!seen.has(line)) {
          seen.add(line);
          result.push(line);
        }
      }
      return result.join("\n");
    }
    case "remove-empty":
      return lines.filter((line) => line.trim().length > 0).join("\n");
    case "trim":
      return lines.map((line) => line.trim()).join("\n");
    default:
      return text;
  }
}

function stripListPrefix(line: string): { indent: string; body: string } {
  const match = ANY_LIST_PREFIX_RE.exec(line);
  if (match) {
    return { indent: match[1], body: match[2] };
  }
  const indentMatch = /^([ \t]*)(.*)$/.exec(line);
  return {
    indent: indentMatch ? indentMatch[1] : "",
    body: indentMatch ? indentMatch[2] : line,
  };
}

/**
 * Applies or toggles plain-text list markers (`- `, `1. `, `[ ] ` / `[x] `)
 * across the given lines without introducing HTML or Markdown rich-text nodes.
 */
export function applyPlainTextListPrefix(text: string, style: PlainTextListStyle): string {
  const lines = splitLines(text);

  if (lines.length === 1 && lines[0].trim().length === 0) {
    const indent = lines[0];
    if (style === "bullet") return `${indent}- `;
    if (style === "numbered") return `${indent}1. `;
    return `${indent}[ ] `;
  }

  const nonEmptyLines = lines.filter((line) => line.trim().length > 0);
  if (nonEmptyLines.length === 0) {
    return lines
      .map((line, index) => {
        if (style === "bullet") return `${line}- `;
        if (style === "numbered") return `${line}${index + 1}. `;
        return `${line}[ ] `;
      })
      .join("\n");
  }

  if (style === "bullet") {
    const allBullet = nonEmptyLines.every((line) => BULLET_LINE_RE.test(line));
    return lines
      .map((line) => {
        if (line.trim().length === 0) return line;
        const { indent, body } = stripListPrefix(line);
        return allBullet ? `${indent}${body}` : `${indent}- ${body}`;
      })
      .join("\n");
  }

  if (style === "numbered") {
    const allNumbered = nonEmptyLines.every((line) => NUMBERED_LINE_RE.test(line));
    let counter = 1;
    return lines
      .map((line) => {
        if (line.trim().length === 0) return line;
        const { indent, body } = stripListPrefix(line);
        if (allNumbered) return `${indent}${body}`;
        const numbered = `${indent}${counter}. ${body}`;
        counter += 1;
        return numbered;
      })
      .join("\n");
  }

  // style === "checkbox": plain -> [ ] -> [x] -> plain
  const allUnchecked = nonEmptyLines.every((line) => UNCHECKED_BOX_RE.test(line));
  const allChecked = nonEmptyLines.every((line) => CHECKED_BOX_RE.test(line));
  return lines
    .map((line) => {
      if (line.trim().length === 0) return line;
      const { indent, body } = stripListPrefix(line);
      if (allUnchecked) return `${indent}[x] ${body}`;
      if (allChecked) return `${indent}${body}`;
      return `${indent}[ ] ${body}`;
    })
    .join("\n");
}

/**
 * Counts logical lines in plain text (minimum 1 for an empty document).
 */
export function countPlainTextLines(text: string): number {
  if (!text) return 1;
  return splitLines(text).length;
}

/**
 * Computes the target `.md` file name when converting a `.txt` note to Markdown.
 */
export function buildConvertedMarkdownFileName(
  fileName?: string | null,
  title?: string | null
): string {
  const trimmedFile = (fileName || "").trim();
  if (trimmedFile) {
    if (/\.txt$/i.test(trimmedFile)) {
      return trimmedFile.replace(/\.txt$/i, ".md");
    }
    if (/\.md$/i.test(trimmedFile) || /\.markdown$/i.test(trimmedFile)) {
      return trimmedFile;
    }
    const withoutExt = trimmedFile.replace(/\.[^/.]+$/, "");
    return `${withoutExt || trimmedFile}.md`;
  }
  const safeTitle = (title || "Untitled").trim().replace(/[\\/:*?"<>|]/g, "_") || "Untitled";
  return `${safeTitle}.md`;
}
