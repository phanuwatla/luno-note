import { describe, it, expect, vi, beforeEach } from "vitest";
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
});
