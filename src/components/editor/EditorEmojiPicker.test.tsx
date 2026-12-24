import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import EditorEmojiPicker from "./EditorEmojiPicker";
import {
  EDITOR_EMOJI_CATEGORIES,
  RECENT_EMOJIS_STORAGE_KEY,
} from "@/lib/emojiCatalog";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";

function renderPicker(onSelect = vi.fn()) {
  return {
    onSelect,
    ...render(
      <AppSettingsProvider>
        <TooltipProvider>
          <EditorEmojiPicker onSelect={onSelect} />
        </TooltipProvider>
      </AppSettingsProvider>
    ),
  };
}

describe("EditorEmojiPicker", () => {
  beforeEach(() => {
    window.localStorage.removeItem(RECENT_EMOJIS_STORAGE_KEY);
  });

  it("provides a complete deduplicated emoji catalog across all 9 categories including all ISO flags", () => {
    expect(EDITOR_EMOJI_CATEGORIES).toHaveLength(9);
    const totalCount = EDITOR_EMOJI_CATEGORIES.reduce(
      (acc, cat) => acc + cat.emojis.length,
      0
    );
    expect(totalCount).toBeGreaterThanOrEqual(1100);

    for (const cat of EDITOR_EMOJI_CATEGORIES) {
      expect(cat.emojis.length).toBeGreaterThan(30);
      expect(new Set(cat.emojis).size).toBe(cat.emojis.length);
    }

    const flagsCategory = EDITOR_EMOJI_CATEGORIES.find((cat) => cat.id === "flags");
    expect(flagsCategory).toBeDefined();
    expect(flagsCategory!.emojis).toHaveLength(269);
    expect(flagsCategory!.emojis).toContain("🇹🇭");
    expect(flagsCategory!.emojis).toContain("🇦🇫");
    expect(flagsCategory!.emojis).toContain("🇿🇼");
    expect(flagsCategory!.emojis).toContain("🏴󠁧󠁢󠁥󠁮󠁧󠁿");
    expect(flagsCategory!.emojis).not.toContain("🇨🇶");
  });

  it("renders 10 icon-only category tabs (Recent + 9 categories) and switches categories on click", () => {
    renderPicker();

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(10);
    for (const tab of tabs) {
      expect(tab.textContent?.trim()).toBe("");
      expect(tab.querySelector("svg")).not.toBeNull();
      expect(tab.getAttribute("title")).toBeNull();
    }

    // Default active tab is Smileys & Emotion
    expect(screen.getByRole("button", { name: "😀" })).toBeInTheDocument();

    // Switch to Recent tab when empty — renders EmptyState with icon
    fireEvent.click(tabs[0]);
    const tabpanel = screen.getByRole("tabpanel");
    expect(tabpanel.querySelector("svg")).not.toBeNull();

    // Switch to Food & Drink (index 4: recent=0, smileys=1, people=2, animals=3, food=4)
    fireEvent.click(tabs[4]);
    expect(screen.getByRole("button", { name: "🍕" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "😀" })).not.toBeInTheDocument();

    // Switch to Flags (last tab)
    fireEvent.click(tabs[9]);
    expect(screen.getByRole("button", { name: "🇹🇭" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "🇿🇼" })).toBeInTheDocument();
  });

  it("invokes onSelect and records the emoji into the Recently Used tab", () => {
    const { onSelect } = renderPicker();

    fireEvent.click(screen.getByRole("button", { name: "😀" }));
    expect(onSelect).toHaveBeenCalledWith("😀");

    // Switch to Recent tab (index 0)
    const tabs = screen.getAllByRole("tab");
    fireEvent.click(tabs[0]);
    expect(screen.getByRole("button", { name: "😀" })).toBeInTheDocument();
  });

  it("filters emojis by English or Thai category keywords and shows empty state when unmatched", () => {
    renderPicker();

    const searchInput = screen.getByRole("textbox");

    // Search by Thai keyword for flags
    fireEvent.change(searchInput, { target: { value: "ธง" } });
    expect(screen.getByRole("button", { name: "🇹🇭" })).toBeInTheDocument();

    // Search by English keyword for food
    fireEvent.change(searchInput, { target: { value: "food" } });
    expect(screen.getByRole("button", { name: "🍜" })).toBeInTheDocument();

    // Unmatched search shows EmptyState with icon
    fireEvent.change(searchInput, { target: { value: "zzzz-no-emoji-match" } });
    expect(screen.queryByRole("button", { name: "🍜" })).not.toBeInTheDocument();
    expect(screen.getByRole("tabpanel").querySelector("svg")).not.toBeNull();
  });

  it("bundles COLRv1 WOFF2-only Noto Color Emoji subsets covering 100% of catalog emojis and unbroken ZWJ sequences", () => {
    const WOFF2_KNOWN_TAGS = [
      "cmap","head","hhea","hmtx","maxp","name","OS/2","post","cvt ","fpgm","glyf","loca","prep","CFF ","VORG","EBDT",
      "EBLC","gasp","hdmx","kern","LTSH","PCLT","VDMX","vhea","vmtx","BASE","GDEF","GPOS","GSUB","EBSC","JSTF","MATH",
      "CBDT","CBLC","COLR","CPAL","SVG ","sbix","acnt","avar","bdat","bloc","bsln","cvar","fdsc","feat","fmtx","fvar",
      "gvar","hsty","just","lcar","mort","morx","opbd","prop","trak","Zapf","Silf","Glat","Gloc","Feat","Sill",
    ];
    const readWoff2Tables = (buf: Buffer): string[] => {
      const readBase128 = (offset: number): [number, number] => {
        let accum = 0;
        let off = offset;
        for (let i = 0; i < 5; i++) {
          const b = buf[off++];
          accum = (accum << 7) | (b & 0x7f);
          if ((b & 0x80) === 0) return [accum, off];
        }
        return [accum, off];
      };
      const numTables = buf.readUInt16BE(12);
      let off = 48;
      const tags: string[] = [];
      for (let i = 0; i < numTables; i++) {
        const flags = buf[off++];
        const idx = flags & 0x3f;
        let tag: string;
        if (idx === 63) {
          tag = buf.toString("ascii", off, off + 4);
          off += 4;
        } else {
          tag = WOFF2_KNOWN_TAGS[idx];
        }
        [, off] = readBase128(off);
        const xformVer = (flags >> 6) & 0x03;
        if (tag === "glyf" || tag === "loca" ? xformVer === 0 : xformVer !== 0) {
          [, off] = readBase128(off);
        }
        tags.push(tag);
      }
      return tags;
    };

    const parseUnicodeRanges = (rangeList: string): Array<[number, number]> =>
      rangeList
        .split(",")
        .map((token) => token.trim().replace(/^U\+/i, ""))
        .filter(Boolean)
        .map((token) => {
          if (token.includes("-")) {
            const [startHex, endHex] = token.split("-");
            return [parseInt(startHex, 16), parseInt(endHex, 16)] as [number, number];
          }
          const code = parseInt(token, 16);
          return [code, code] as [number, number];
        });

    const isCodePointInRanges = (cp: number, ranges: Array<[number, number]>) =>
      ranges.some(([start, end]) => cp >= start && cp <= end);

    const notoCssPath = path.resolve(process.cwd(), "src/styles/notoColorEmoji.css");
    const notoCss = fs.readFileSync(notoCssPath, "utf8");

    // WOFF2-only (no legacy .woff fallback) and no subset 0 (flags handled by Twemoji Country Flags)
    expect(notoCss).not.toMatch(/\.woff\b/i);
    expect(notoCss).not.toContain("noto-color-emoji-0.");

    const notoBlocks = notoCss.split("@font-face").slice(1);
    expect(notoBlocks).toHaveLength(10);

    const notoSubsets: Array<[number, number]>[] = [];
    for (let idx = 1; idx <= 10; idx++) {
      const block = notoBlocks[idx - 1];
      const expectedFile = `noto-color-emoji-${idx}.woff2`;
      expect(block).toContain(expectedFile);
      const fontFilePath = path.resolve(process.cwd(), "src/assets/fonts/noto-color-emoji", expectedFile);
      expect(fs.existsSync(fontFilePath)).toBe(true);

      // Chromium/Electron requires COLR+CPAL vector color tables and does NOT render OT-SVG (SVG table)
      const tables = readWoff2Tables(fs.readFileSync(fontFilePath));
      expect(tables, `${expectedFile} must contain COLR table for Chromium/Electron`).toContain("COLR");
      expect(tables, `${expectedFile} must contain CPAL table for Chromium/Electron`).toContain("CPAL");
      expect(tables, `${expectedFile} must NOT be an OT-SVG font (renders blank in Chromium)`).not.toContain("SVG ");

      const rangeMatch = block.match(/unicode-range:\s*([^;]+);/i);
      expect(rangeMatch).not.toBeNull();
      notoSubsets.push(parseUnicodeRanges(rangeMatch![1]));
    }

    const indexCss = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    const twemojiBlockMatch = indexCss.match(
      /@font-face\s*\{[^}]*font-family:\s*"Twemoji Country Flags"[^}]*unicode-range:\s*([^;]+);/i
    );
    expect(twemojiBlockMatch).not.toBeNull();
    const twemojiRanges = parseUnicodeRanges(twemojiBlockMatch![1]);

    const allCatalogEmojis = EDITOR_EMOJI_CATEGORIES.flatMap((cat) => cat.emojis);
    for (const expectedEmoji of ["🫠", "🫢", "🫣", "🫡", "🫥", "🫨", "🫤", "🥹", "🩷", "🩵", "🩶", "🐦‍⬛"]) {
      expect(allCatalogEmojis).toContain(expectedEmoji);
    }

    for (const emoji of allCatalogEmojis) {
      const codePoints = Array.from(emoji).map((ch) => ch.codePointAt(0)!);
      for (const cp of codePoints) {
        const covered =
          isCodePointInRanges(cp, twemojiRanges) ||
          notoSubsets.some((subset) => isCodePointInRanges(cp, subset));
        expect(covered, `Uncovered code point U+${cp.toString(16).toUpperCase()} in ${emoji}`).toBe(true);
      }

      if (emoji.includes("\u200d")) {
        const singleSubsetMatches = notoSubsets.some((subset) =>
          codePoints.every((cp) => isCodePointInRanges(cp, subset))
        );
        expect(
          singleSubsetMatches,
          `ZWJ emoji ${emoji} spans multiple Noto subsets and would break ligature shaping`
        ).toBe(true);
      }
    }
  });
});
