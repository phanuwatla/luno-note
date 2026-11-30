import { describe, it, expect } from "vitest";
import { TIPS, getRandomTipIndex, getNextTipIndex, type TipCategory } from "./tips";

const ALL_TIP_CATEGORIES: TipCategory[] = [
  "shortcuts",
  "editor",
  "workspace",
  "templates",
  "ai",
  "customization",
];

describe("tips utility", () => {
  it("contains valid, unique tips across every category in both th and en", () => {
    expect(TIPS.length).toBeGreaterThan(30);

    const seenIds = new Set<string>();
    const seenCategories = new Set<TipCategory>();

    for (const tip of TIPS) {
      expect(tip.id).toBeTruthy();
      expect(seenIds.has(tip.id), `Duplicate tip id: ${tip.id}`).toBe(false);
      seenIds.add(tip.id);

      expect(ALL_TIP_CATEGORIES).toContain(tip.category);
      seenCategories.add(tip.category);

      expect(tip.th.trim().length).toBeGreaterThan(10);
      expect(tip.en.trim().length).toBeGreaterThan(10);
      expect(/[\u0E00-\u0E7F]/.test(tip.th), `Thai text missing Thai characters in tip: ${tip.id}`).toBe(true);
      expect(/[\u0E00-\u0E7F]/.test(tip.en), `English text contains Thai characters in tip: ${tip.id}`).toBe(false);
    }

    for (const category of ALL_TIP_CATEGORIES) {
      expect(seenCategories.has(category), `Missing tips for category: ${category}`).toBe(true);
    }
  });

  it("does not contain deprecated or non-existent feature claims", () => {
    for (const tip of TIPS) {
      const combined = `${tip.th}\n${tip.en}`;
      expect(combined).not.toMatch(/\/callout|> \[!NOTE\]/i);
      expect(combined).not.toMatch(/\.docx/i);
      expect(combined).not.toMatch(/appearance styles like Minimal/i);
      expect(combined).not.toMatch(/อย่าง Minimal/);
    }
  });

  it("returns a valid random tip index within bounds", () => {
    const randomIndex = getRandomTipIndex();
    expect(randomIndex).toBeGreaterThanOrEqual(0);
    expect(randomIndex).toBeLessThan(TIPS.length);
  });

  it("cycles to the next tip index correctly with wrap-around and invalid input safety", () => {
    expect(getNextTipIndex(0)).toBe(1);
    expect(getNextTipIndex(TIPS.length - 1)).toBe(0);
    expect(getNextTipIndex(-1)).toBe(0);
    expect(getNextTipIndex(Number.NaN)).toBe(1);
  });
});
