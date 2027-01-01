import { describe, it, expect, beforeEach } from "vitest";
import { render, act, fireEvent, screen } from "@testing-library/react";
import { createElement } from "react";
import { THEME_COLOR_RULES } from "virtual:luno-theme-color-rules";
import SettingsTabView from "@/components/SettingsTabView";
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
  NEUTRAL_THEMES_WITHOUT_TONE,
  THEME_HARMONY_STYLE_ELEMENT_ID,
  TRICOLOR_THEME_PRESETS,
  VISUAL_THEME_HARMONY_PROFILES,
  applyVisualThemeAccentHarmony,
  buildVisualThemeHarmonyCss,
  buildVisualThemeToneHarmonyCss,
  clearVisualThemeAccentHarmony,
  harmonizeVisualThemePreviewStyle,
  harmonizeVisualThemePreviewValue,
  isVisualThemeDefaultAccent,
  resolveTriColorSet,
  resolveVisualThemeToneTarget,
  supportsVisualThemeTone,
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
    document.documentElement.removeAttribute("data-app-style-tone");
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

  it("follows accent color by default after selecting a visual theme, and supports locking default or explicit/custom sub-tones independently", () => {
    let ctx!: ReturnType<typeof useAppSettings>;
    function Probe() {
      ctx = useAppSettings();
      return null;
    }

    render(createElement(AppSettingsProvider, null, createElement(Probe)));

    // 1. Default initial state => appearanceStyleTone is "match-accent", zero harmony overrides on recommended accent
    expect(ctx.settings.appearanceStyleTone).toBe("match-accent");
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();

    // 2. Selecting a Visual Theme sets appearanceStyleTone="match-accent" with recommended accent => zero overrides
    act(() => {
      ctx.applyAppearanceStyle("honeyglass");
    });
    expect(ctx.settings.appearanceStyle).toBe("honeyglass");
    expect(ctx.settings.appearanceStyleTone).toBe("match-accent");
    expect(ctx.settings.theme).toBe("amber");
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();

    // 3. Selecting an Accent Color after choosing a Visual Theme makes Theme Tone follow that Accent automatically!
    act(() => {
      ctx.updateSetting("theme", "emerald");
    });
    const styleEl = document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID);
    expect(styleEl).not.toBeNull();
    expect(styleEl?.textContent).toContain(":root[data-app-style='honeyglass']");
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("emerald");

    // Live dragging Custom Accent Color while in "match-accent" updates theme tone in real time
    act(() => {
      applyCustomAccentCssVars("#7c3aed", "dark");
    });
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("custom:#7c3aed");
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)?.textContent).toContain(
      ":root[data-app-style='honeyglass']"
    );

    // 4. Explicitly locking tone to "default" restores 100% original theme background even with a different Accent Color!
    act(() => {
      ctx.updateSetting("appearanceStyleTone", "default");
    });
    expect(ctx.settings.theme).toBe("emerald");
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBeNull();

    // Changing Accent Color or dragging Custom Accent Color while locked to "default" keeps theme background untouched
    act(() => {
      ctx.updateSetting("theme", "blue");
      applyCustomAccentCssVars("#e11d48", "dark");
    });
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBeNull();

    // 5. Choosing an explicit sub-tone ("rose") applies rose surface independently from active Accent Color
    act(() => {
      ctx.updateSetting("appearanceStyleTone", "rose");
    });
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("rose");
    act(() => {
      ctx.updateSetting("theme", "teal");
    });
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("rose");

    // 6. Switching Visual Theme via applyAppearanceStyle resets tone cleanly to "match-accent"
    act(() => {
      ctx.applyAppearanceStyle("mecha");
    });
    expect(ctx.settings.appearanceStyle).toBe("mecha");
    expect(ctx.settings.appearanceStyleTone).toBe("match-accent");
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();

    // Choosing an Accent right after switching to mecha updates mecha's tri-color tone automatically
    act(() => {
      ctx.updateSetting("theme", "violet");
    });
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("violet");

    // 7. Custom interface text color remains inline and does not collide with theme tone harmony
    act(() => {
      ctx.updateSetting("customInterfaceTextColor", "#1e3a8a");
    });
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).not.toBeNull();
    expect(document.documentElement.getAttribute("data-custom-interface-text")).toBe("#1e3a8a");
    expect(document.documentElement.style.getPropertyValue("--foreground")).not.toBe("");
  });

  it("resolves theme tone targets accurately across default, match-accent, and preset modes", () => {
    expect(resolveVisualThemeToneTarget("mecha", "default", "rose")).toEqual({ toneTheme: null });
    expect(buildVisualThemeToneHarmonyCss("mecha", "default", "rose")).toBe("");

    expect(resolveVisualThemeToneTarget("mecha", "blue", "rose")).toEqual({ toneTheme: null });
    expect(resolveVisualThemeToneTarget("mecha", "violet", "rose")).toEqual({ toneTheme: "violet" });

    expect(resolveVisualThemeToneTarget("mecha", undefined, "rose")).toEqual({ toneTheme: "rose", customHex: undefined });
    expect(resolveVisualThemeToneTarget("mecha", "match-accent", "blue")).toEqual({ toneTheme: null });
    expect(resolveVisualThemeToneTarget("mecha", "match-accent", "rose")).toEqual({ toneTheme: "rose", customHex: undefined });
    expect(resolveVisualThemeToneTarget("mecha", "match-accent", "custom", "#10b981")).toEqual({
      toneTheme: "custom",
      customHex: "#10b981",
    });
  });

  it("renders borderless per-card Theme Color Tone swatch on Visual Theme cards with tri-color previews and preserves accent color", () => {
    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({
        language: "th",
        appearanceStyle: "mecha",
        appearanceStyleTone: "default",
        theme: "rose",
      })
    );

    const { container } = render(
      createElement(AppSettingsProvider, null, createElement(SettingsTabView, { initialCategory: "appearance" }))
    );

    // No duplicate standalone tone section cluttering between Visual Theme and Accent Color
    expect(container.querySelector('[data-setting-id="appearance-visual-theme-tone"]')).toBeNull();

    // Per-card tone trigger is a clean edge-to-edge swatch with zero thick white bg-background ring
    const mechaTrigger = screen.getByTestId("theme-card-tone-trigger-mecha");
    expect(mechaTrigger).toHaveAttribute("data-tone-preview", "tricolor");
    expect(mechaTrigger.className).not.toContain("bg-background");
    expect(mechaTrigger.querySelectorAll("span > span")).toHaveLength(3);
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();

    // Open mecha card's tone popover — should NOT auto-focus the first swatch ("emerald") or pop its tooltip unhovered
    fireEvent.click(mechaTrigger);
    expect(document.activeElement).not.toBe(screen.getByTestId("theme-card-tone-mecha-emerald"));
    expect(screen.queryByRole("tooltip")).toBeNull();

    // The 2 mode buttons and custom tone button are omitted; effective default swatch ("blue") is highlighted
    expect(screen.queryByTestId("theme-card-tone-default-mecha")).toBeNull();
    expect(screen.queryByTestId("theme-card-tone-match-accent-mecha")).toBeNull();
    expect(screen.queryByTestId("theme-card-tone-mecha-custom")).toBeNull();

    const blueToneBtn = screen.getByTestId("theme-card-tone-mecha-blue");
    const violetToneBtn = screen.getByTestId("theme-card-tone-mecha-violet");

    expect(blueToneBtn).toHaveAttribute("aria-pressed", "true");
    expect(violetToneBtn).toHaveAttribute("data-tone-preview", "tricolor");
    expect(violetToneBtn.querySelectorAll("span > span")).toHaveLength(3);

    // Clicking violet sub-tone applies EVA violet tri-color armor while keeping accent color = "rose"
    fireEvent.click(violetToneBtn);
    expect(violetToneBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("violet");
    expect(document.documentElement.getAttribute("data-app-theme")).toBe("rose");

    // Clicking reset restores original Mecha palette ("default" / blue) while accent remains "rose"
    fireEvent.click(screen.getByTestId("theme-card-tone-reset-mecha"));
    expect(blueToneBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.documentElement.getAttribute("data-app-theme")).toBe("rose");

    // Picking a sub-tone directly on an unselected sibling card (`pixel` on same page)
    // First confirm its default tone (`indigo`) is already highlighted even before selecting the card
    fireEvent.click(screen.getByTestId("theme-card-tone-trigger-pixel"));
    expect(screen.getByTestId("theme-card-tone-pixel-indigo")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByTestId("theme-card-tone-pixel-emerald"));
    expect(document.documentElement.getAttribute("data-app-style")).toBe("pixel");
    expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("emerald");
    expect(document.documentElement.getAttribute("data-app-theme")).toBe("rose");
  });

  it("omits tone selector and keeps surfaces pure on neutral themes (default, midnight, eink)", () => {
    for (const style of APPEARANCE_STYLE_OPTIONS) {
      const expectedSupport = !NEUTRAL_THEMES_WITHOUT_TONE.has(style.id);
      expect(supportsVisualThemeTone(style.id)).toBe(expectedSupport);
    }

    for (const neutralId of ["default", "midnight", "eink"] as const) {
      expect(resolveVisualThemeToneTarget(neutralId, "match-accent", "rose")).toEqual({
        toneTheme: null,
      });
      expect(resolveVisualThemeToneTarget(neutralId, "rose", "rose")).toEqual({
        toneTheme: null,
      });
      expect(buildVisualThemeToneHarmonyCss(neutralId, "match-accent", "custom", "#e11d48")).toBe("");
    }

    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({
        language: "en",
        appearanceStyle: "default",
        theme: "rose",
      })
    );

    render(
      createElement(AppSettingsProvider, null, createElement(SettingsTabView, { initialCategory: "appearance" }))
    );

    // On page 1: default and midnight have NO tone trigger; chromatic themes like paper and glass DO
    expect(screen.queryByTestId("theme-card-tone-trigger-default")).toBeNull();
    expect(screen.queryByTestId("theme-card-tone-trigger-midnight")).toBeNull();
    expect(screen.getByTestId("theme-card-tone-trigger-paper")).toBeInTheDocument();
    expect(screen.getByTestId("theme-card-tone-trigger-glass")).toBeInTheDocument();
    // Neutral default theme with rose accent emits zero harmony overrides
    expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();

    // Expanding all themes confirms eink also has NO tone trigger while sakura DOES
    fireEvent.click(screen.getByTestId("appearance-themes-toggle-all"));
    expect(screen.queryByTestId("theme-card-tone-trigger-eink")).toBeNull();
    expect(screen.getByTestId("theme-card-tone-trigger-sakura")).toBeInTheDocument();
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

    // Active tab bottom-seam transparency on neumorphism (glass & catppuccin now use borderless curved tabs)
    const neumorphismAmber = buildVisualThemeHarmonyCss("neumorphism", "amber");
    expect(neumorphismAmber, "Expected transparent active tab seam on neumorphism").toContain(
      "border-bottom-color: transparent !important;"
    );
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

  it("harmonizes visual theme preview values and styles cleanly while preserving defaults and non-color properties", () => {
    const rawBg = "radial-gradient(circle, rgba(245, 158, 11, 0.14) 1.5px, transparent 2px), #fffbeb";
    // Default / null tone leaves values completely untouched
    expect(harmonizeVisualThemePreviewValue("honeybee", "background", rawBg, "light", { toneTheme: null })).toBe(rawBg);

    const styleObj = {
      backgroundColor: "#ffffff",
      border: "1.5px solid #fcd34d",
      boxShadow: "0 3px 0 #fde68a",
      borderRadius: "10px",
    };
    expect(harmonizeVisualThemePreviewStyle("honeybee", styleObj, "light", { toneTheme: null })).toBe(styleObj);

    // Preset tone harmonizes background gradients, borders, and shadows while preserving pure white & borderRadius
    const roseBg = harmonizeVisualThemePreviewValue("honeybee", "background", rawBg, "light", { toneTheme: "rose" });
    expect(roseBg).not.toBe(rawBg);
    expect(roseBg).not.toContain("#fffbeb");

    const roseStyle = harmonizeVisualThemePreviewStyle("honeybee", styleObj, "light", { toneTheme: "rose" });
    expect(roseStyle.backgroundColor).toBe("#ffffff");
    expect(roseStyle.borderRadius).toBe("10px");
    expect(roseStyle.border).not.toBe(styleObj.border);
    expect(roseStyle.boxShadow).not.toBe(styleObj.boxShadow);

    // Custom hex tone also harmonizes smoothly
    const customSunset = harmonizeVisualThemePreviewValue(
      "sunset",
      "background-color",
      "#f97316",
      "light",
      { toneTheme: "custom", customHex: "#06b6d4" }
    );
    expect(customSunset).not.toBe("#f97316");
    const customRgb = hexToRgb(customSunset)!;
    const customHue = rgbToHsl(customRgb.r, customRgb.g, customRgb.b).h;
    expect(circularHueDist(customHue, 189)).toBeLessThan(15);
  });

  it("updates the active visual theme mini mockup preview to match the selected color tone and restores defaults on reset", () => {
    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({
        language: "en",
        appearanceStyle: "sunset",
        appearanceStyleTone: "default",
        theme: "orange",
      })
    );

    const { container } = render(
      createElement(AppSettingsProvider, null, createElement(SettingsTabView, { initialCategory: "appearance" }))
    );

    const getSunsetMiniParts = () => {
      const preview = container.querySelector('[data-theme-card="sunset"] [data-theme-preview="true"]') as HTMLElement;
      const sidebar = preview.children[0] as HTMLElement;
      const contentWrap = preview.children[1] as HTMLElement;
      const miniCard = contentWrap.children[0] as HTMLElement;
      const barRow = miniCard.children[0] as HTMLElement;
      const bar1 = barRow.children[0] as HTMLElement;
      const bar2 = barRow.children[1] as HTMLElement;
      const mutedLine = miniCard.children[1] as HTMLElement;
      return { preview, sidebar, miniCard, bar1, bar2, mutedLine };
    };

    const initial = getSunsetMiniParts();
    const origSidebarBg = initial.sidebar.style.background;
    const origBar1Bg = initial.bar1.style.backgroundColor;
    const origBar2Bg = initial.bar2.style.backgroundColor;
    const origMutedBg = initial.mutedLine.style.backgroundColor;
    expect(origSidebarBg).not.toBe("");
    expect(origBar1Bg).not.toBe("");
    expect(origBar2Bg).not.toBe("");
    expect(origMutedBg).not.toBe("");

    // Also snapshot an unselected sibling card on the same page (`journal` — solid hex bg & sidebar)
    const journalCardBefore = container.querySelector('[data-theme-card="journal"] [data-theme-preview="true"]') as HTMLElement;
    const journalBgBefore = journalCardBefore.style.background;
    const journalSidebarBefore = (journalCardBefore.children[0] as HTMLElement).style.background;
    expect(journalBgBefore).not.toBe("");

    // Open Sunset's color tone popover and select Emerald
    fireEvent.click(screen.getByTestId("theme-card-tone-trigger-sunset"));
    fireEvent.click(screen.getByTestId("theme-card-tone-sunset-emerald"));

    const harmonized = getSunsetMiniParts();
    expect(harmonized.sidebar.style.background).not.toBe(origSidebarBg);
    expect(harmonized.bar1.style.backgroundColor).not.toBe(origBar1Bg);
    expect(harmonized.bar2.style.backgroundColor).not.toBe(origBar2Bg);
    expect(harmonized.mutedLine.style.backgroundColor).not.toBe(origMutedBg);

    // Unselected sibling card preview stays untouched in its native default palette
    const journalCardAfter = container.querySelector('[data-theme-card="journal"] [data-theme-preview="true"]') as HTMLElement;
    expect(journalCardAfter.style.background).toBe(journalBgBefore);
    expect((journalCardAfter.children[0] as HTMLElement).style.background).toBe(journalSidebarBefore);

    // Clicking reset restores Sunset's exact original preview colors
    fireEvent.click(screen.getByTestId("theme-card-tone-reset-sunset"));
    const restored = getSunsetMiniParts();
    expect(restored.sidebar.style.background).toBe(origSidebarBg);
    expect(restored.bar1.style.backgroundColor).toBe(origBar1Bg);
    expect(restored.bar2.style.backgroundColor).toBe(origBar2Bg);
    expect(restored.mutedLine.style.backgroundColor).toBe(origMutedBg);

    // Also verify selecting a solid-background theme (`journal`) updates its outer preview background & sidebar
    fireEvent.click(screen.getByTestId("theme-card-tone-trigger-journal"));
    fireEvent.click(screen.getByTestId("theme-card-tone-journal-rose"));
    const journalHarmonized = container.querySelector('[data-theme-card="journal"] [data-theme-preview="true"]') as HTMLElement;
    expect(journalHarmonized.style.background).not.toBe(journalBgBefore);
    expect((journalHarmonized.children[0] as HTMLElement).style.background).not.toBe(journalSidebarBefore);
  }, 15000);
});
