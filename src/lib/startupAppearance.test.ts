import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  BOOT_THEME_STORAGE_KEY,
  DEFAULT_DARK_BACKGROUND_HEX,
  DEFAULT_LIGHT_BACKGROUND_HEX,
  parseCssColorToHex,
  readStoredBootThemeSnapshot,
  resolveBootBackgroundHex,
  syncStartupAppearanceFromDom,
} from "./startupAppearance";
import {
  BOOT_THEME_HARMONY_STORAGE_KEY,
  THEME_HARMONY_STYLE_ELEMENT_ID,
  buildVisualThemeHarmonyCacheKey,
  clearVisualThemeAccentHarmony,
  readCachedVisualThemeHarmony,
  restoreCachedThemeHarmonyFromStorage,
  saveCachedVisualThemeHarmony,
} from "./visualThemeToneRules";

describe("Startup Appearance & Fast Boot Regression Guards", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("style");
    document.documentElement.classList.remove("dark");
    const existingBootStyle = document.getElementById("luno-boot-style");
    if (existingBootStyle) existingBootStyle.remove();
  });

  it("parses hex, rgb, rgba, and Tailwind HSL triplets into opaque 6-digit hex colors", () => {
    expect(parseCssColorToHex("#16181D")).toBe("#16181d");
    expect(parseCssColorToHex("#fff")).toBe("#ffffff");
    expect(parseCssColorToHex("#000")).toBe("#000000");
    expect(parseCssColorToHex("rgb(22, 24, 29)")).toBe("#16181d");
    expect(parseCssColorToHex("rgba(22, 24, 29, 1)")).toBe("#16181d");
    expect(parseCssColorToHex("rgba(0, 0, 0, 0)")).toBeNull();
    expect(parseCssColorToHex("transparent")).toBeNull();
    expect(parseCssColorToHex("")).toBeNull();

    // Luno Note default dark mode --background: 222 14% 10%
    expect(parseCssColorToHex("222 14% 10%")).toBe(DEFAULT_DARK_BACKGROUND_HEX);
    // Luno Note default light mode --background: 0 0% 100%
    expect(parseCssColorToHex("0 0% 100%")).toBe(DEFAULT_LIGHT_BACKGROUND_HEX);
  });

  it("resolves accurate dark/light startup backgrounds including system mode switches", () => {
    const darkDefault = resolveBootBackgroundHex({
      colorScheme: "dark",
      appearanceStyle: "default",
      systemPrefersDark: false,
    });
    expect(darkDefault.isDark).toBe(true);
    expect(darkDefault.bg).toBe(DEFAULT_DARK_BACKGROUND_HEX);

    const midnightDark = resolveBootBackgroundHex({
      colorScheme: "dark",
      appearanceStyle: "midnight",
      systemPrefersDark: false,
    });
    expect(midnightDark.bg).toBe("#000000");

    const systemWithBothCached = {
      colorScheme: "system" as const,
      isDark: true,
      bg: "#1e1e2e",
      fg: "#e8eaee",
      primary: "#a78bfa",
      darkBg: "#1e1e2e",
      lightBg: "#f8f5ef",
      style: "catppuccin",
      theme: "violet",
    };

    expect(
      resolveBootBackgroundHex({
        bootSnapshot: systemWithBothCached,
        colorScheme: "system",
        systemPrefersDark: true,
      }).bg
    ).toBe("#1e1e2e");

    expect(
      resolveBootBackgroundHex({
        bootSnapshot: systemWithBothCached,
        colorScheme: "system",
        systemPrefersDark: false,
      }).bg
    ).toBe("#f8f5ef");
  });

  it("syncs resolved DOM surface colors to localStorage and Electron IPC, preserving both dark and light backgrounds", () => {
    const syncSpy = vi.fn();
    const prevElectronApi = window.electronAPI;
    window.electronAPI = {
      ...(prevElectronApi || {}),
      syncWindowAppearance: syncSpy,
    };

    const bootStyle = document.createElement("style");
    bootStyle.id = "luno-boot-style";
    document.head.appendChild(bootStyle);

    try {
      document.documentElement.style.setProperty("--background", "222 14% 10%");
      document.documentElement.style.setProperty("--foreground", "220 13% 92%");
      document.documentElement.style.setProperty("--primary", "174 62% 44%");

      const darkSnap = syncStartupAppearanceFromDom({
        colorScheme: "dark",
        isDark: true,
        appearanceStyle: "default",
        theme: "emerald",
        animationsEnabled: true,
      });

      expect(darkSnap?.bg).toBe(DEFAULT_DARK_BACKGROUND_HEX);
      expect(darkSnap?.darkBg).toBe(DEFAULT_DARK_BACKGROUND_HEX);
      expect(document.getElementById("luno-boot-style")).toBeNull();
      expect(syncSpy).toHaveBeenCalledWith({
        backgroundColor: DEFAULT_DARK_BACKGROUND_HEX,
        isDark: true,
        colorScheme: "dark",
      });

      // Switch to light mode and verify darkBg is preserved alongside lightBg
      document.documentElement.style.setProperty("--background", "0 0% 100%");
      const lightSnap = syncStartupAppearanceFromDom({
        colorScheme: "system",
        isDark: false,
        appearanceStyle: "default",
        theme: "emerald",
        animationsEnabled: true,
      });

      expect(lightSnap?.bg).toBe(DEFAULT_LIGHT_BACKGROUND_HEX);
      expect(lightSnap?.lightBg).toBe(DEFAULT_LIGHT_BACKGROUND_HEX);
      expect(lightSnap?.darkBg).toBe(DEFAULT_DARK_BACKGROUND_HEX);

      const stored = readStoredBootThemeSnapshot();
      expect(stored?.darkBg).toBe(DEFAULT_DARK_BACKGROUND_HEX);
      expect(stored?.lightBg).toBe(DEFAULT_LIGHT_BACKGROUND_HEX);
      expect(window.localStorage.getItem(BOOT_THEME_STORAGE_KEY)).toBeTruthy();
    } finally {
      window.electronAPI = prevElectronApi;
    }
  });

  it("enforces anti-white-flash boot shell and non-render-blocking fonts in index.html, Electron main, and Index.tsx", () => {
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf8");
    expect(indexHtml).toContain('id="luno-boot-style"');
    expect(indexHtml).toContain('localStorage.getItem("luno-boot-theme")');
    expect(indexHtml).toContain('localStorage.getItem("luno-boot-theme-harmony")');
    expect(indexHtml).toContain('localStorage.getItem("notes-app-settings")');
    expect(indexHtml).toContain('docEl.setAttribute("data-app-font", fontFamily)');
    expect(indexHtml).toContain('docEl.setAttribute("data-editor-font", editorFontFamily)');
    expect(indexHtml).toContain('id="luno-google-fonts"');
    expect(indexHtml).not.toContain("luno-boot-shell");

    const mainTsx = fs.readFileSync(path.resolve(process.cwd(), "src/main.tsx"), "utf8");
    expect(mainTsx).toContain("restoreCachedThemeHarmonyFromStorage()");

    // Ensure Google Fonts stylesheet outside <noscript> is strictly non-render-blocking
    const htmlWithoutNoscript = indexHtml.replace(/<noscript>[\s\S]*?<\/noscript>/gi, "");
    const gfontsLinkMatch = htmlWithoutNoscript.match(/<link[^>]*fonts\.googleapis\.com\/css2[^>]*>/i);
    expect(gfontsLinkMatch?.[0]).toContain('rel="preload"');
    expect(gfontsLinkMatch?.[0]).toContain('as="style"');

    const mainJs = fs.readFileSync(path.resolve(process.cwd(), "electron/main.js"), "utf8");
    expect(mainJs).toContain("resolveStartupWindowBackgroundColor");
    expect(mainJs).toContain("backgroundColor: startupBackgroundColor");
    expect(mainJs).toContain("show: false");
    expect(mainJs).toContain('ipcMain.on("app-ready-to-show"');
    expect(mainJs).toContain("prewarmedWorkspaceTreeMap");
    expect(mainJs).toContain('ipcMain.on("sync-window-appearance"');
    expect(mainJs).toContain("function getAutoUpdater()");

    const indexTsx = fs.readFileSync(path.resolve(process.cwd(), "src/pages/Index.tsx"), "utf8");
    expect(indexTsx).toContain('const Editor = lazy(() => import("@/components/Editor"))');
    expect(indexTsx).toContain("notifyAppReady");
    const restoreStart = indexTsx.indexOf("async function restoreFolderConnection()");
    expect(restoreStart).toBeGreaterThan(-1);
    const restoreBlock = indexTsx.slice(restoreStart, restoreStart + 4500);
    expect(restoreBlock).not.toContain("setTimeout(resolve, 200)");
  });

  it("restores cached Theme Color Tone CSS synchronously at the end of <head> with zero delay and clears it on reset", () => {
    clearVisualThemeAccentHarmony();

    // Simulate index.css already present in <head>
    const dummyBaseStyle = document.createElement("style");
    dummyBaseStyle.textContent = ":root[data-app-style='honeyglass'] { --background: 40 30% 96%; }";
    document.head.appendChild(dummyBaseStyle);

    try {
      const key = buildVisualThemeHarmonyCacheKey("honeyglass", "rose", "emerald");
      const sampleHarmonyCss = ":root[data-app-style='honeyglass'] { --background: 347 30% 96%; }";

      window.localStorage.setItem(
        "notes-app-settings",
        JSON.stringify({
          appearanceStyle: "honeyglass",
          appearanceStyleTone: "rose",
          theme: "emerald",
        })
      );
      saveCachedVisualThemeHarmony({
        key,
        harmonyAttr: "rose",
        css: sampleHarmonyCss,
      });

      expect(readCachedVisualThemeHarmony()?.key).toBe(key);

      // Simulate fresh boot before React mounts
      const restored = restoreCachedThemeHarmonyFromStorage();
      expect(restored).toBe(true);

      const styleEl = document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID);
      expect(styleEl).not.toBeNull();
      expect(styleEl?.textContent).toBe(sampleHarmonyCss);
      // Must be strictly AFTER base stylesheet in <head> cascade order
      expect(document.head.lastElementChild).toBe(styleEl);
      expect(document.documentElement.getAttribute("data-theme-harmony")).toBe("rose");

      // Mismatched tone in settings must NOT apply stale cached CSS
      clearVisualThemeAccentHarmony();
      saveCachedVisualThemeHarmony({
        key,
        harmonyAttr: "rose",
        css: sampleHarmonyCss,
      });
      window.localStorage.setItem(
        "notes-app-settings",
        JSON.stringify({
          appearanceStyle: "honeyglass",
          appearanceStyleTone: "violet",
          theme: "emerald",
        })
      );
      expect(restoreCachedThemeHarmonyFromStorage()).toBe(false);
      expect(document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID)).toBeNull();

      // Clearing harmony removes both DOM style and localStorage cache
      clearVisualThemeAccentHarmony();
      expect(window.localStorage.getItem(BOOT_THEME_HARMONY_STORAGE_KEY)).toBeNull();
    } finally {
      clearVisualThemeAccentHarmony();
      dummyBaseStyle.remove();
    }
  });
});
