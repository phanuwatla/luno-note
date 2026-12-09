import { describe, it, expect, beforeEach } from "vitest";
import { render, act } from "@testing-library/react";
import { createElement } from "react";
import { THEME_COLOR_RULES } from "virtual:luno-theme-color-rules";
import {
  APP_THEMES,
  APPEARANCE_STYLE_OPTIONS,
  AppSettingsProvider,
  applyCustomAccentCssVars,
  clearCustomAccentCssVars,
  clearCustomTextColorCssVars,
  useAppSettings,
  type AppTheme,
} from "@/hooks/useAppSettings";
import {
  THEME_HARMONY_STYLE_ELEMENT_ID,
  TRICOLOR_THEME_PRESETS,
  VISUAL_THEME_HARMONY_PROFILES,
  applyVisualThemeAccentHarmony,
  buildVisualThemeHarmonyCss,
  clearVisualThemeAccentHarmony,
  isVisualThemeDefaultAccent,
  resolveTriColorSet,
  type TriColorThemeId,
} from "./visualThemeHarmony";
import { hslToRgb, hexToRgb, rgbToHsl } from "./colorUtils";
import { getContrastRatio, getRelativeLuminance } from "./colorContrast";

const storageMap = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => storageMap.get(key) ?? null,
  setItem: (key: string, val: string) => {
    storageMap.set(key, String(val));
  },
  removeItem: (key: string) => {
    storageMap.delete(key);
  },
  clear: () => {
    storageMap.clear();
  },
  key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
  get length() {
    return storageMap.size;
  },
};

Object.defineProperty(globalThis, "localStorage", { value: localStorageMock, writable: true });
Object.defineProperty(window, "localStorage", { value: localStorageMock, writable: true });

function extractCssVarFromBlock(css: string, selectorPrefix: string, varName: string): string | null {
  const escapedSel = selectorPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const blockRe = new RegExp(`${escapedSel}\\s*\\{([^}]+)\\}`);
  const blockMatch = css.match(blockRe);
  if (!blockMatch) return null;
  const varRe = new RegExp(`${varName}\\s*:\\s*([^;]+);`);
  const varMatch = blockMatch[1].match(varRe);
  return varMatch ? varMatch[1].trim() : null;
}

function parseHslTriplet(raw: string): { h: number; s: number; l: number } {
  const m = raw.trim().match(/^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/);
  if (!m) throw new Error(`Invalid HSL triplet: ${raw}`);
  return { h: parseFloat(m[1]), s: parseFloat(m[2]), l: parseFloat(m[3]) };
}

function circularHueDist(a: number, b: number): number {
  const diff = Math.abs(((a - b) % 360 + 540) % 360 - 180);
  return diff;
}

describe("Visual Theme Accent Harmonization", () => {
  beforeEach(() => {
    localStorage.clear();
    clearVisualThemeAccentHarmony();
    clearCustomAccentCssVars();
    clearCustomTextColorCssVars();
    document.documentElement.classList.remove("dark");
    document.documentElement.removeAttribute("data-app-style");
    document.documentElement.removeAttribute("data-app-theme");
  });

  it("covers all 48 Visual Themes with matching recommendedTheme profiles and extracted Light+Dark rules", () => {
    expect(APPEARANCE_STYLE_OPTIONS.length).toBeGreaterThanOrEqual(48);

    for (const style of APPEARANCE_STYLE_OPTIONS) {
      const profile = VISUAL_THEME_HARMONY_PROFILES[style.id];
      expect(profile, `Missing harmony profile for ${style.id}`).toBeDefined();
      expect(profile.recommendedTheme).toBe(style.recommendedTheme);

      const rules = THEME_COLOR_RULES[style.id];
      expect(rules, `Missing extracted CSS rules for ${style.id}`).toBeDefined();
      expect(rules.some((r) => r.mode === "light" && r.isRootTokenBlock)).toBe(true);
      expect(rules.some((r) => r.mode === "dark" && r.isRootTokenBlock)).toBe(true);
    }
  });

  it("preserves every Visual Theme 100% untouched when its default recommendedTheme is active", () => {
    for (const style of APPEARANCE_STYLE_OPTIONS) {
      expect(isVisualThemeDefaultAccent(style.id, style.recommendedTheme)).toBe(true);
      expect(buildVisualThemeHarmonyCss(style.id, style.recommendedTheme)).toBe("");

      applyVisualThemeAccentHarmony(style.id, style.recommendedTheme);
      expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();
      expect(document.documentElement.getAttribute("data-theme-harmony")).toBeNull();
    }
  });

  it("harmonizes all 48 Visual Themes across non-default presets and custom colors without clobbering accent tokens", () => {
    const forbiddenProps = [
      "--primary:",
      "--primary-foreground:",
      "--accent:",
      "--accent-foreground:",
      "--ring:",
      "--destructive:",
      "--canvas-sticky-bg:",
      "--hl-tag:",
    ];

    for (const style of APPEARANCE_STYLE_OPTIONS) {
      const altPreset = APP_THEMES.find((t) => t.id !== style.recommendedTheme)!.id;
      const presetCss = buildVisualThemeHarmonyCss(style.id, altPreset);
      expect(presetCss.length, `Expected non-empty CSS for ${style.id} + ${altPreset}`).toBeGreaterThan(50);

      for (const prop of forbiddenProps) {
        expect(presetCss).not.toContain(prop);
      }

      const customCss = buildVisualThemeHarmonyCss(style.id, "custom", "#e11d48");
      expect(customCss.length, `Expected non-empty CSS for ${style.id} + custom`).toBeGreaterThan(50);
    }
  });

  it("harmonizes signature visual themes accurately (honeyglass, sakura, terminal, tactical, midnight, default)", () => {
    // 1. Honeyglass + rose: shifts amber 43° light bg and 28° dark bg into rose (~347°)
    const honeyRose = buildVisualThemeHarmonyCss("honeyglass", "rose");
    const honeyLightBg = parseHslTriplet(extractCssVarFromBlock(honeyRose, ":root[data-app-style='honeyglass']", "--background")!);
    const honeyDarkBg = parseHslTriplet(extractCssVarFromBlock(honeyRose, ".dark:root[data-app-style='honeyglass']", "--background")!);
    expect(circularHueDist(honeyLightBg.h, 347)).toBeLessThan(15);
    expect(circularHueDist(honeyDarkBg.h, 347)).toBeLessThan(15);
    // Also transforms hardcoded honeyglass radial gradient blobs & frosted panels
    expect(honeyRose).toContain("radial-gradient");
    expect(honeyRose).not.toContain("251, 191, 36");

    // 2. Sakura + blue: shifts pink 345° bg into blue (~217°)
    const sakuraBlue = buildVisualThemeHarmonyCss("sakura", "blue");
    const sakuraLightBg = parseHslTriplet(extractCssVarFromBlock(sakuraBlue, ":root[data-app-style='sakura']", "--background")!);
    expect(circularHueDist(sakuraLightBg.h, 217)).toBeLessThan(12);
    expect(sakuraBlue).toContain("::selection");

    // 3. Terminal Dark + amber: transforms phosphor green CRT into authentic amber CRT (~38°)
    const termAmber = buildVisualThemeHarmonyCss("terminal", "amber");
    const termDarkBg = parseHslTriplet(extractCssVarFromBlock(termAmber, ".dark:root[data-app-style='terminal']", "--background")!);
    const termDarkFg = parseHslTriplet(extractCssVarFromBlock(termAmber, ".dark:root[data-app-style='terminal']", "--foreground")!);
    expect(circularHueDist(termDarkBg.h, 38)).toBeLessThan(12);
    expect(circularHueDist(termDarkFg.h, 38)).toBeLessThan(12);

    // 4. Tactical + emerald (unify strategy): aligns both HUD border and dark chassis toward emerald (~174°)
    const tacticalEmerald = buildVisualThemeHarmonyCss("tactical", "emerald");
    const tacDarkBg = parseHslTriplet(extractCssVarFromBlock(tacticalEmerald, ".dark:root[data-app-style='tactical']", "--background")!);
    const tacDarkBorder = parseHslTriplet(extractCssVarFromBlock(tacticalEmerald, ".dark:root[data-app-style='tactical']", "--border")!);
    expect(circularHueDist(tacDarkBg.h, 174)).toBeLessThan(15);
    expect(circularHueDist(tacDarkBorder.h, 174)).toBeLessThan(15);

    // 5. Midnight + rose (tint-neutral): preserves pure OLED black (0 0% 0%) on dark bg & white on light bg, while tinting borders/cards
    const midnightRose = buildVisualThemeHarmonyCss("midnight", "rose");
    const midDarkBg = parseHslTriplet(extractCssVarFromBlock(midnightRose, ".dark:root[data-app-style='midnight']", "--background")!);
    const midDarkBorder = parseHslTriplet(extractCssVarFromBlock(midnightRose, ".dark:root[data-app-style='midnight']", "--border")!);
    const midLightBg = parseHslTriplet(extractCssVarFromBlock(midnightRose, ":root[data-app-style='midnight']", "--background")!);
    expect(midDarkBg).toEqual({ h: 0, s: 0, l: 0 });
    expect(midLightBg).toEqual({ h: 0, s: 0, l: 100 });
    expect(circularHueDist(midDarkBorder.h, 347)).toBeLessThan(5);
    expect(midDarkBorder.s).toBeGreaterThanOrEqual(15);

    // 6. Default + rose: preserves crisp white light bg (0 0% 100%) while harmonizing sidebar/dark bg
    const defaultRose = buildVisualThemeHarmonyCss("default", "rose");
    const defLightBg = parseHslTriplet(extractCssVarFromBlock(defaultRose, ":root[data-app-style='default']:not(.dark)", "--background")!);
    const defLightSb = parseHslTriplet(extractCssVarFromBlock(defaultRose, ":root[data-app-style='default']:not(.dark)", "--sidebar-background")!);
    const defDarkBg = parseHslTriplet(extractCssVarFromBlock(defaultRose, ".dark:root[data-app-style='default']", "--background")!);
    expect(defLightBg).toEqual({ h: 0, s: 0, l: 100 });
    expect(circularHueDist(defLightSb.h, 347)).toBeLessThan(15);
    expect(circularHueDist(defDarkBg.h, 347)).toBeLessThan(15);
  });

  it("handles low-saturation accents (slate) and pure grayscale custom colors cleanly without red-shifting", () => {
    const honeyGray = buildVisualThemeHarmonyCss("honeyglass", "custom", "#777777");
    const lightBg = parseHslTriplet(extractCssVarFromBlock(honeyGray, ":root[data-app-style='honeyglass']", "--background")!);
    const darkBg = parseHslTriplet(extractCssVarFromBlock(honeyGray, ".dark:root[data-app-style='honeyglass']", "--background")!);
    expect(lightBg.s).toBe(0);
    expect(darkBg.s).toBe(0);

    const honeySlate = buildVisualThemeHarmonyCss("honeyglass", "slate");
    const slateBg = parseHslTriplet(extractCssVarFromBlock(honeySlate, ":root[data-app-style='honeyglass']", "--background")!);
    expect(circularHueDist(slateBg.h, 215)).toBeLessThan(10);
    expect(slateBg.s).toBeLessThanOrEqual(40);
  });

  it("maintains WCAG AA foreground readability across all 48 Visual Themes and challenging accents", () => {
    const testAccents: Array<{ theme: AppTheme; custom?: string }> = [
      { theme: "gold" },
      { theme: "lime" },
      { theme: "blue" },
      { theme: "rose" },
      { theme: "slate" },
      { theme: "custom", custom: "#ffff00" },
      { theme: "custom", custom: "#1e1b4b" },
    ];

    for (const style of APPEARANCE_STYLE_OPTIONS) {
      for (const acc of testAccents) {
        if (acc.theme === style.recommendedTheme) continue;
        const css = buildVisualThemeHarmonyCss(style.id, acc.theme, acc.custom);

        const lightSel =
          style.id === "default"
            ? ":root[data-app-style='default']:not(.dark)"
            : `:root[data-app-style='${style.id}']`;
        const darkSel = `.dark:root[data-app-style='${style.id}']`;

        for (const sel of [lightSel, darkSel]) {
          const bgRaw = extractCssVarFromBlock(css, sel, "--background");
          const fgRaw = extractCssVarFromBlock(css, sel, "--foreground");
          if (bgRaw && fgRaw) {
            const bg = parseHslTriplet(bgRaw);
            const fg = parseHslTriplet(fgRaw);
            const bgRgb = hslToRgb(bg.h, bg.s, bg.l);
            const fgRgb = hslToRgb(fg.h, fg.s, fg.l);
            const ratio = getContrastRatio(
              getRelativeLuminance([fgRgb.r, fgRgb.g, fgRgb.b]),
              getRelativeLuminance([bgRgb.r, bgRgb.g, bgRgb.b])
            );
            expect(ratio, `Low contrast on ${style.id} (${sel}) + ${acc.theme}`).toBeGreaterThanOrEqual(4.5);
          }

          const badgeBgRaw = extractCssVarFromBlock(css, sel, "--canvas-group-badge-bg");
          const badgeFgRaw = extractCssVarFromBlock(css, sel, "--canvas-group-badge-fg");
          if (badgeBgRaw?.startsWith("#") && badgeFgRaw?.startsWith("#")) {
            const bgRgb = hexToRgb(badgeBgRaw);
            const fgRgb = hexToRgb(badgeFgRaw);
            if (bgRgb && fgRgb) {
              const ratio = getContrastRatio(
                getRelativeLuminance([fgRgb.r, fgRgb.g, fgRgb.b]),
                getRelativeLuminance([bgRgb.r, bgRgb.g, bgRgb.b])
              );
              expect(ratio, `Low badge contrast on ${style.id} (${sel}) + ${acc.theme}`).toBeGreaterThanOrEqual(4.5);
            }
          }
        }
      }
    }
  });

  it("rejects CSS injection payloads in customAccentColor safely (LN-SEC-02)", () => {
    const malicious = "#ff0000; } body { background: url(javascript:alert(1)); } /*";
    const css = buildVisualThemeHarmonyCss("honeyglass", "custom", malicious);
    expect(css).not.toContain("javascript:");
    expect(css).not.toContain("alert(");
    expect(css).not.toContain("url(");
  });

  it("integrates seamlessly with AppSettingsProvider, live custom picker dragging, and custom text colors", () => {
    let ctx!: ReturnType<typeof useAppSettings>;
    function Probe() {
      ctx = useAppSettings();
      return null;
    }

    render(createElement(AppSettingsProvider, null, createElement(Probe)));

    // Default initial state (`default` + `emerald` recommended) => zero harmony overrides
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();

    // Selecting a Visual Theme applies its recommendedTheme => still zero harmony overrides
    act(() => {
      ctx.applyAppearanceStyle("honeyglass");
    });
    expect(ctx.settings.appearanceStyle).toBe("honeyglass");
    expect(ctx.settings.theme).toBe("amber");
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();

    // Selecting another preset accent injects harmonized CSS
    act(() => {
      ctx.updateSetting("theme", "emerald");
    });
    const styleEl = document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID);
    expect(styleEl).not.toBeNull();
    expect(styleEl?.textContent).toContain(":root[data-app-style='honeyglass']");
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("emerald");

    // Live dragging custom color updates harmony synchronously without needing commit
    act(() => {
      applyCustomAccentCssVars("#7c3aed", "dark");
    });
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("custom:#7c3aed");
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)?.textContent).toContain(
      ":root[data-app-style='honeyglass']"
    );

    // Restoring the theme's default accent removes harmony overrides cleanly
    act(() => {
      ctx.updateSetting("theme", "amber");
    });
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBeNull();

    // Custom interface text color remains inline and does not collide with theme harmony
    act(() => {
      ctx.updateSetting("theme", "rose");
      ctx.updateSetting("customInterfaceTextColor", "#1e3a8a");
    });
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).not.toBeNull();
    expect(document.documentElement.getAttribute("data-custom-interface-text")).toBe("#1e3a8a");
    expect(document.documentElement.style.getPropertyValue("--foreground")).not.toBe("");
  });

  it("preserves CSS shorthand companion declarations so tri-color top stripes and active tab seams never disappear", () => {
    const mechaRose = buildVisualThemeHarmonyCss("mecha", "rose");
    expect(mechaRose).toContain("border-top: 3px solid transparent !important;");
    expect(mechaRose).toContain("border-top: 3px solid transparent;");
    // Ensure border-top always appears AFTER its sibling border shorthand in the same rule
    const mechaCardMatch = mechaRose.match(/border:\s*1\.5px solid [^;]+ !important;[^}]*border-top:\s*3px solid transparent !important;/);
    expect(mechaCardMatch).not.toBeNull();

    const tapeCyan = buildVisualThemeHarmonyCss("tape", "cyan");
    expect(tapeCyan).toContain("border-top: 3px solid transparent !important;");

    const filetabsViolet = buildVisualThemeHarmonyCss("filetabs", "violet");
    expect(filetabsViolet).toContain("border-top: 5px solid transparent !important;");

    // Active tab bottom-seam transparency on glass, catppuccin, and neumorphism
    for (const [styleId, altTheme] of [
      ["glass", "rose"],
      ["catppuccin", "emerald"],
      ["neumorphism", "amber"],
    ] as const) {
      const css = buildVisualThemeHarmonyCss(styleId, altTheme);
      expect(css, `Expected transparent active tab seam on ${styleId}`).toContain(
        "border-bottom-color: transparent !important;"
      );
    }
  });

  it("applies curated tri-color sets for every preset accent on mecha, filetabs, and tape (Light + Dark) with WCAG badge contrast", () => {
    const triThemes: Array<{ id: TriColorThemeId; stops: [string, string] }> = [
      { id: "mecha", stops: ["46%", "76%"] },
      { id: "filetabs", stops: ["52%", "78%"] },
      { id: "tape", stops: ["40%", "74%"] },
    ];

    for (const { id: styleId, stops: [p1, p2] } of triThemes) {
      const recommended = VISUAL_THEME_HARMONY_PROFILES[styleId].recommendedTheme;
      // Default pairing stays 100% untouched
      expect(buildVisualThemeHarmonyCss(styleId, recommended)).toBe("");

      for (const themeOpt of APP_THEMES) {
        expect(TRICOLOR_THEME_PRESETS[styleId][themeOpt.id]).toBeDefined();
        if (themeOpt.id === recommended) continue;

        const css = buildVisualThemeHarmonyCss(styleId, themeOpt.id);
        const [l1, l2, l3] = resolveTriColorSet(styleId, themeOpt.id, undefined, "light");
        const [d1, d2, d3] = resolveTriColorSet(styleId, themeOpt.id, undefined, "dark");

        const expectedLightStripe = `linear-gradient(90deg, ${l1} 0%, ${l1} ${p1}, ${l2} ${p1}, ${l2} ${p2}, ${l3} ${p2}, ${l3} 100%)`;
        const expectedDarkStripe = `linear-gradient(90deg, ${d1} 0%, ${d1} ${p1}, ${d2} ${p1}, ${d2} ${p2}, ${d3} ${p2}, ${d3} 100%)`;

        expect(css, `Missing Light tri-color stripe for ${styleId} + ${themeOpt.id}`).toContain(expectedLightStripe);
        expect(css, `Missing Dark tri-color stripe for ${styleId} + ${themeOpt.id}`).toContain(expectedDarkStripe);

        if (styleId === "mecha") {
          expect(css).toContain(`border-right: 2px solid ${l1} !important;`);
          expect(css).toContain(`border-right: 2px solid ${d1} !important;`);
        }

        // Verify WCAG AA contrast on canvas group badges for all curated stripes
        for (const sel of [`:root[data-app-style='${styleId}']`, `.dark:root[data-app-style='${styleId}']`]) {
          const badgeBg = extractCssVarFromBlock(css, sel, "--canvas-group-badge-bg");
          const badgeFg = extractCssVarFromBlock(css, sel, "--canvas-group-badge-fg");
          if (badgeBg?.startsWith("#") && badgeFg?.startsWith("#")) {
            const bgRgb = hexToRgb(badgeBg)!;
            const fgRgb = hexToRgb(badgeFg)!;
            const ratio = getContrastRatio(
              getRelativeLuminance([fgRgb.r, fgRgb.g, fgRgb.b]),
              getRelativeLuminance([bgRgb.r, bgRgb.g, bgRgb.b])
            );
            expect(ratio, `Low badge contrast on ${styleId} (${sel}) + ${themeOpt.id}`).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    }
  });

  it("generates cohesive custom tri-color palettes across the hue wheel and neutral grays", () => {
    const customSamples = ["#e11d48", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899"];
    const triThemeIds: TriColorThemeId[] = ["mecha", "filetabs", "tape"];

    for (const styleId of triThemeIds) {
      // Grayscale custom colors cleanly fall back to stealth/metallic slate trio
      for (const grayHex of ["#777777", "#111111", "#f4f4f5"]) {
        expect(resolveTriColorSet(styleId, "custom", grayHex, "light")).toEqual(
          TRICOLOR_THEME_PRESETS[styleId].slate.light
        );
        expect(resolveTriColorSet(styleId, "custom", grayHex, "dark")).toEqual(
          TRICOLOR_THEME_PRESETS[styleId].slate.dark
        );
      }

      // Chromatic custom colors anchor Stripe 1 to the custom hue and emit 3 distinct valid hex stops
      for (const hex of customSamples) {
        const srcRgb = hexToRgb(hex)!;
        const srcHue = rgbToHsl(srcRgb.r, srcRgb.g, srcRgb.b).h;

        for (const mode of ["light", "dark"] as const) {
          const [s1, s2, s3] = resolveTriColorSet(styleId, "custom", hex, mode);
          expect(s1).toMatch(/^#[0-9a-f]{6}$/i);
          expect(s2).toMatch(/^#[0-9a-f]{6}$/i);
          expect(s3).toMatch(/^#[0-9a-f]{6}$/i);
          expect(new Set([s1, s2, s3]).size).toBe(3);

          const s1Rgb = hexToRgb(s1)!;
          const s1Hue = rgbToHsl(s1Rgb.r, s1Rgb.g, s1Rgb.b).h;
          expect(circularHueDist(s1Hue, srcHue)).toBeLessThan(8);
        }

        const css = buildVisualThemeHarmonyCss(styleId, "custom", hex);
        const [l1] = resolveTriColorSet(styleId, "custom", hex, "light");
        expect(css).toContain(`linear-gradient(90deg, ${l1} 0%, ${l1}`);
      }
    }
  });
});
