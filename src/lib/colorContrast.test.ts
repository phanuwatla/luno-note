import { describe, it, expect } from "vitest";
import {
  CONTRAST_DARK_FG,
  CONTRAST_LIGHT_FG,
  getContrastForeground,
  getContrastTextClass,
  getContrastTone,
} from "./colorContrast";

describe("colorContrast helpers", () => {
  it("picks crisp white foreground on vibrant mid-tone UI colors (green, orange, cyan, red, purple, sky, teal)", () => {
    const whiteBgColors = [
      "#ef4444", // Red
      "#f97316", // Orange
      "#10b981", // Emerald / Green
      "#06b6d4", // Cyan
      "#8b5cf6", // Purple
      "#0ea5e9", // Sky
      "#14b8a6", // Teal
      "#26A295", // Brand teal
      "#3b82f6", // Blue
    ];

    for (const color of whiteBgColors) {
      expect(getContrastTone(color), color).toBe("light");
      expect(getContrastForeground(color), color).toBe(CONTRAST_LIGHT_FG);
      expect(getContrastTextClass(color), color).toBe("text-white");
    }
  });

  it("picks dark foreground on bright yellows, limes, pastels, and white", () => {
    const darkBgColors = [
      "#eab308", // Yellow
      "#f59e0b", // Amber
      "#84cc16", // Lime
      "#facc15", // Bright yellow
      "#fef08a", // Pastel yellow
      "#ffffff", // White
    ];

    for (const color of darkBgColors) {
      expect(getContrastTone(color), color).toBe("dark");
      expect(getContrastForeground(color), color).toBe(CONTRAST_DARK_FG);
      expect(getContrastTextClass(color), color).toBe("text-slate-900");
    }
  });
});
