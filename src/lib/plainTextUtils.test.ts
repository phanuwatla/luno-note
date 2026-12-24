import { describe, it, expect } from "vitest";
import {
  PLAIN_TEXT_DIVIDER,
  applyPlainTextListPrefix,
  buildConvertedMarkdownFileName,
  countPlainTextLines,
  transformPlainTextLines,
  transformTextCase,
} from "./plainTextUtils";

describe("plainTextUtils", () => {
  describe("transformTextCase", () => {
    it("converts text to upper, lower, title, and sentence case while preserving Thai", () => {
      expect(transformTextCase("hello สวัสดี World", "upper")).toBe("HELLO สวัสดี WORLD");
      expect(transformTextCase("HELLO สวัสดี World", "lower")).toBe("hello สวัสดี world");
      expect(transformTextCase("hello WORLD (foo-bar) สวัสดี luno", "title")).toBe(
        "Hello World (Foo-Bar) สวัสดี Luno"
      );
      expect(transformTextCase("HELLO WORLD. HOW ARE YOU?\nGREAT! สวัสดี", "sentence")).toBe(
        "Hello world. How are you?\nGreat! สวัสดี"
      );
    });
  });

  describe("transformPlainTextLines", () => {
    it("sorts lines naturally ascending and descending", () => {
      const input = "item 10\nitem 2\nitem 1";
      expect(transformPlainTextLines(input, "sort-asc")).toBe("item 1\nitem 2\nitem 10");
      expect(transformPlainTextLines(input, "sort-desc")).toBe("item 10\nitem 2\nitem 1");
    });

    it("removes duplicate lines preserving first occurrence order", () => {
      expect(transformPlainTextLines("b\na\nb\nc\na", "deduplicate")).toBe("b\na\nc");
    });

    it("removes empty/whitespace-only lines and trims leading/trailing whitespace", () => {
      expect(transformPlainTextLines("a\n   \n\nb\n\t\nc", "remove-empty")).toBe("a\nb\nc");
      expect(transformPlainTextLines("  hello  \n\tworld\t", "trim")).toBe("hello\nworld");
    });
  });

  describe("applyPlainTextListPrefix", () => {
    it("inserts starter marker on a single empty line", () => {
      expect(applyPlainTextListPrefix("", "bullet")).toBe("- ");
      expect(applyPlainTextListPrefix("", "numbered")).toBe("1. ");
      expect(applyPlainTextListPrefix("", "checkbox")).toBe("[ ] ");
    });

    it("applies and toggles bullet and numbered lists while preserving indentation", () => {
      const lines = "alpha\n  beta\ngamma";
      const bulleted = applyPlainTextListPrefix(lines, "bullet");
      expect(bulleted).toBe("- alpha\n  - beta\n- gamma");
      expect(applyPlainTextListPrefix(bulleted, "bullet")).toBe(lines);

      const numbered = applyPlainTextListPrefix(bulleted, "numbered");
      expect(numbered).toBe("1. alpha\n  2. beta\n3. gamma");
      expect(applyPlainTextListPrefix(numbered, "numbered")).toBe(lines);
    });

    it("cycles plain-text checkboxes from plain to unchecked to checked to plain", () => {
      const plain = "task one\ntask two";
      const unchecked = applyPlainTextListPrefix(plain, "checkbox");
      expect(unchecked).toBe("[ ] task one\n[ ] task two");
      const checked = applyPlainTextListPrefix(unchecked, "checkbox");
      expect(checked).toBe("[x] task one\n[x] task two");
      expect(applyPlainTextListPrefix(checked, "checkbox")).toBe(plain);
    });
  });

  describe("countPlainTextLines & buildConvertedMarkdownFileName", () => {
    it("counts logical lines accurately with minimum 1", () => {
      expect(countPlainTextLines("")).toBe(1);
      expect(countPlainTextLines("one line")).toBe(1);
      expect(countPlainTextLines("one\ntwo\r\nthree")).toBe(3);
      expect(PLAIN_TEXT_DIVIDER.length).toBeGreaterThanOrEqual(16);
    });

    it("builds target .md file names cleanly", () => {
      expect(buildConvertedMarkdownFileName("notes.txt", "notes")).toBe("notes.md");
      expect(buildConvertedMarkdownFileName("my.draft.TXT", "my.draft")).toBe("my.draft.md");
      expect(buildConvertedMarkdownFileName(undefined, "Daily Plan")).toBe("Daily Plan.md");
      expect(buildConvertedMarkdownFileName("already.md", "already")).toBe("already.md");
    });
  });
});
