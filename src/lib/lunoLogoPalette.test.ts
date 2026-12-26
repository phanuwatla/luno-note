import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { hexToRgb, rgbToHsl } from "@/lib/colorUtils";
import { APP_THEMES } from "@/hooks/useAppSettings";
import {
  buildLunoLogoSvg,
  LUNO_LOGO_PATHS,
  ORIGINAL_EMERALD_AI_PALETTE,
  ORIGINAL_EMERALD_PALETTE,
  resolveLunoAiLogoPalette,
  resolveLunoLogoPalette,
} from "@/lib/lunoLogoPalette";
import { LunoLogoIcon } from "@/components/icons/LunoLogoIcon";
import { LunoAiLogoIcon } from "@/components/icons/LunoAiLogoIcon";

function getHsl(hex: string) {
  const rgb = hexToRgb(hex);
  expect(rgb).not.toBeNull();
  return rgbToHsl(rgb!.r, rgb!.g, rgb!.b);
}

function circularHueDistance(a: number, b: number) {
  const diff = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(diff, 360 - diff);
}

function getLstar(hex: string) {
  const rgb = hexToRgb(hex);
  expect(rgb).not.toBeNull();
  const toLin = (c: number) => {
    const n = c / 255;
    return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  };
  const y = 0.2126 * toLin(rgb!.r) + 0.7152 * toLin(rgb!.g) + 0.0722 * toLin(rgb!.b);
  const f = y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116;
  return 116 * f - 16;
}

describe("lunoLogoPalette", () => {
  it("preserves exact original public/luno_icon.svg paths and emerald gradient stops", () => {
    const publicSvg = fs.readFileSync(path.resolve(process.cwd(), "public/luno_icon.svg"), "utf-8");
    const publicPaths = Array.from(publicSvg.matchAll(/<path[^>]*\bd="([^"]+)"/g), (m) => m[1]);
    expect(Object.values(LUNO_LOGO_PATHS)).toEqual(publicPaths);

    const palette = resolveLunoLogoPalette("emerald");
    expect(palette).toEqual(ORIGINAL_EMERALD_PALETTE);

    const emeraldSvg = buildLunoLogoSvg("emerald");
    const allColors = [
      ...ORIGINAL_EMERALD_PALETTE.mintTop,
      ...ORIGINAL_EMERALD_PALETTE.lid,
      ...ORIGINAL_EMERALD_PALETTE.base,
      ORIGINAL_EMERALD_PALETTE.seam,
      ORIGINAL_EMERALD_PALETTE.notch,
    ];
    for (const color of allColors) {
      expect(publicSvg).toContain(color);
      expect(emeraldSvg).toContain(color);
    }
  });

  it("generates valid isometric 5-layer hex palettes for all 19 preset themes", () => {
    for (const themeCfg of APP_THEMES) {
      const palette = resolveLunoLogoPalette(themeCfg.id);
      for (const stops of [palette.mintTop, palette.lid, palette.base]) {
        expect(stops).toHaveLength(3);
        for (const hex of stops) {
          expect(hex).toMatch(/^#[0-9A-F]{6}$/);
        }
      }
      expect(palette.seam).toMatch(/^#[0-9A-F]{6}$/);
      expect(palette.notch).toMatch(/^#[0-9A-F]{6}$/);
      // Top facet stays brighter than lid & base for crisp 3D depth
      expect(getLstar(palette.mintTop[0])).toBeGreaterThan(getLstar(palette.lid[1]));
      expect(getLstar(palette.lid[1])).toBeGreaterThan(getLstar(palette.notch));
    }
  });

  it("keeps Lime palette strictly in fresh lime/green hues without drifting into orange", () => {
    const lime = resolveLunoLogoPalette("lime");
    for (const hex of [...lime.mintTop, ...lime.lid, ...lime.base, lime.seam, lime.notch]) {
      const { h, s } = getHsl(hex);
      expect(s).toBeGreaterThan(25);
      expect(h).toBeGreaterThanOrEqual(68);
      expect(h).toBeLessThanOrEqual(120);
    }
  });

  it("keeps Gold, Amber, Blue, Rose, and Slate palettes perceptually harmonious", () => {
    for (const warmTheme of ["gold", "amber"] as const) {
      const p = resolveLunoLogoPalette(warmTheme);
      for (const hex of [...p.mintTop, ...p.lid, ...p.base]) {
        const { h } = getHsl(hex);
        expect(h).toBeGreaterThanOrEqual(22);
        expect(h).toBeLessThanOrEqual(60);
      }
    }

    const blue = resolveLunoLogoPalette("blue");
    for (const hex of [...blue.mintTop, ...blue.lid, ...blue.base]) {
      const { h } = getHsl(hex);
      expect(h).toBeGreaterThanOrEqual(195);
      expect(h).toBeLessThanOrEqual(242);
    }

    const rose = resolveLunoLogoPalette("rose");
    for (const hex of [...rose.mintTop, ...rose.lid, ...rose.base]) {
      const { h } = getHsl(hex);
      expect(circularHueDistance(h, 347)).toBeLessThanOrEqual(22);
    }

    const slate = resolveLunoLogoPalette("slate");
    for (const hex of [...slate.mintTop, ...slate.lid, ...slate.base]) {
      expect(getHsl(hex).s).toBeLessThanOrEqual(20);
    }
  });

  it("tailors custom hex accent colors across vibrant, muted, dark, and grayscale inputs", () => {
    const customLime = resolveLunoLogoPalette("custom", "#A3E635");
    for (const hex of [...customLime.mintTop, ...customLime.lid]) {
      const { h } = getHsl(hex);
      expect(h).toBeGreaterThanOrEqual(68);
      expect(h).toBeLessThanOrEqual(120);
    }

    const customYellow = resolveLunoLogoPalette("custom", "#FACC15");
    for (const hex of [...customYellow.mintTop, ...customYellow.lid]) {
      const { h } = getHsl(hex);
      expect(h).toBeGreaterThanOrEqual(28);
      expect(h).toBeLessThanOrEqual(62);
    }

    const dusty = resolveLunoLogoPalette("custom", "#C48B9F");
    const vivid = resolveLunoLogoPalette("custom", "#EC4899");
    expect(getHsl(dusty.lid[1]).s).toBeLessThan(getHsl(vivid.lid[1]).s);

    const darkForest = resolveLunoLogoPalette("custom", "#1B4332");
    const mint = resolveLunoLogoPalette("mint");
    expect(getHsl(darkForest.lid[1]).l).toBeLessThan(getHsl(mint.lid[1]).l);

    const charcoal = resolveLunoLogoPalette("custom", "#222222");
    for (const hex of [...charcoal.mintTop, ...charcoal.lid, ...charcoal.base]) {
      expect(getHsl(hex).s).toBeLessThanOrEqual(5);
    }

    expect(resolveLunoLogoPalette("custom", "not-a-color")).toEqual(ORIGINAL_EMERALD_PALETTE);
    expect(resolveLunoLogoPalette("custom", undefined)).toEqual(ORIGINAL_EMERALD_PALETTE);
  });

  it("maintains balanced perceptual top-to-lid contrast across all 19 preset themes", () => {
    const emeraldGap = getLstar(ORIGINAL_EMERALD_PALETTE.mintTop[1]) - getLstar(ORIGINAL_EMERALD_PALETTE.lid[1]);
    for (const themeCfg of APP_THEMES) {
      const palette = resolveLunoLogoPalette(themeCfg.id);
      const gap = getLstar(palette.mintTop[1]) - getLstar(palette.lid[1]);
      expect(gap).toBeGreaterThanOrEqual(emeraldGap - 5);
      expect(gap).toBeLessThanOrEqual(emeraldGap + 5);
    }
  });

  it("renders themed gradient stops inside LunoLogoIcon and supports custom colors", () => {
    const { container, rerender } = render(React.createElement(LunoLogoIcon, { theme: "lime" }));
    const limeExpected = resolveLunoLogoPalette("lime");
    const limeStops = Array.from(container.querySelectorAll("stop")).map((el) => el.getAttribute("stop-color"));
    expect(limeStops).toContain(limeExpected.mintTop[0]);
    expect(limeStops).toContain(limeExpected.lid[1]);

    rerender(React.createElement(LunoLogoIcon, { theme: "custom", customAccentColor: "#EC4899" }));
    const pinkExpected = resolveLunoLogoPalette("custom", "#EC4899");
    const pinkStops = Array.from(container.querySelectorAll("stop")).map((el) => el.getAttribute("stop-color"));
    expect(pinkStops).toContain(pinkExpected.mintTop[0]);
    expect(pinkStops).toContain(pinkExpected.lid[1]);
  });

  it("scopes SVG gradient IDs cleanly in buildLunoLogoSvg when idPrefix is provided", () => {
    const svg = buildLunoLogoSvg("lime", undefined, "fav");
    expect(svg).toContain('id="fav-mint-top"');
    expect(svg).toContain('fill="url(#fav-mint-top)"');
  });

  it("preserves exact original emerald stops and generates theme-adaptive palettes for LunoAiLogoIcon", () => {
    expect(resolveLunoAiLogoPalette("emerald")).toEqual(ORIGINAL_EMERALD_AI_PALETTE);

    for (const themeCfg of APP_THEMES) {
      const palette = resolveLunoAiLogoPalette(themeCfg.id);
      expect(palette.mint).toHaveLength(3);
      expect(palette.sparkle).toHaveLength(2);
      for (const hex of [...palette.mint, palette.light, ...palette.sparkle]) {
        expect(hex).toMatch(/^#[0-9A-F]{6}$/);
      }
      expect(getLstar(palette.mint[0])).toBeGreaterThan(getLstar(palette.mint[2]));
      expect(getLstar(palette.sparkle[0])).toBeGreaterThan(getLstar(palette.sparkle[1]));
    }

    const { container, rerender } = render(React.createElement(LunoAiLogoIcon, { theme: "blue" }));
    const blueExpected = resolveLunoAiLogoPalette("blue");
    const blueStops = Array.from(container.querySelectorAll("stop")).map((el) => el.getAttribute("stop-color"));
    expect(blueStops).toContain(blueExpected.mint[0]);
    expect(blueStops).toContain(blueExpected.sparkle[1]);

    rerender(React.createElement(LunoAiLogoIcon, { theme: "custom", customAccentColor: "#EC4899" }));
    const pinkExpected = resolveLunoAiLogoPalette("custom", "#EC4899");
    const pinkStops = Array.from(container.querySelectorAll("stop")).map((el) => el.getAttribute("stop-color"));
    expect(pinkStops).toContain(pinkExpected.mint[0]);
    expect(pinkStops).toContain(pinkExpected.sparkle[1]);
  });

  it("renders idle and thinking SVG animation classes and groups on LunoAiLogoIcon", () => {
    const { container, rerender } = render(
      React.createElement(LunoAiLogoIcon, { animation: "idle", theme: "lime" })
    );
    const idleSvg = container.querySelector("svg");
    expect(idleSvg?.classList.contains("luno-ai-idle")).toBe(true);
    expect(idleSvg?.getAttribute("data-luno-ai-logo-animation")).toBe("idle");
    expect(container.querySelector("g.luno-idle-body")).not.toBeNull();
    expect(container.querySelector("path.luno-idle-eyes")).not.toBeNull();
    expect(container.querySelector("g.luno-idle-sparkle")).not.toBeNull();

    rerender(React.createElement(LunoAiLogoIcon, { animation: "thinking", theme: "lime" }));
    const thinkingSvg = container.querySelector("svg");
    expect(thinkingSvg?.classList.contains("luno-ai-thinking")).toBe(true);
    expect(thinkingSvg?.getAttribute("data-luno-ai-logo-animation")).toBe("thinking");
    expect(container.querySelector("g.luno-thinking-body")).not.toBeNull();
    expect(container.querySelector("g.luno-thinking-sparkle")).not.toBeNull();

    rerender(React.createElement(LunoAiLogoIcon, { animation: "idle-play", theme: "lime" }));
    const playSvg = container.querySelector("svg");
    expect(playSvg?.classList.contains("luno-play")).toBe(true);
    expect(playSvg?.getAttribute("data-luno-ai-logo-animation")).toBe("idle-play");
    expect(container.querySelector("g.play-body")).not.toBeNull();
    expect(container.querySelector("g.play-eyes")).not.toBeNull();
    expect(container.querySelector("g.play-spark")).not.toBeNull();
  });
});
