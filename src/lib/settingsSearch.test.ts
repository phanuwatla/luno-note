import { describe, it, expect } from "vitest";
import {
  buildSettingsSearchCatalog,
  searchSettingsCatalog,
  highlightTextSegments,
} from "./settingsSearch";
import { SETTINGS_CATEGORIES } from "@/types/settingsCategory";
import { DEFAULT_SETTINGS, type AppSettings } from "@/hooks/useAppSettings";

const BASE_SETTINGS: AppSettings = {
  ...DEFAULT_SETTINGS,
  language: "en",
};

describe("settingsSearch", () => {
  it("covers every settings category in the catalog", () => {
    const catalog = buildSettingsSearchCatalog({
      language: "en",
      settings: BASE_SETTINGS,
      isElectronDesktop: true,
      backgroundHelperSupported: true,
    });

    const categoriesInCatalog = new Set(catalog.map((item) => item.category));
    for (const cat of SETTINGS_CATEGORIES) {
      expect(categoriesInCatalog.has(cat)).toBe(true);
    }
  });

  it("returns empty results for blank or whitespace queries", () => {
    const catalog = buildSettingsSearchCatalog({
      language: "en",
      settings: BASE_SETTINGS,
    });

    expect(searchSettingsCatalog(catalog, "").orderedMatches).toEqual([]);
    expect(searchSettingsCatalog(catalog, "   ").orderedMatches).toEqual([]);
  });

  it("supports cross-language search (English query in Thai UI and Thai query in English UI)", () => {
    const thCatalog = buildSettingsSearchCatalog({
      language: "th",
      settings: { ...BASE_SETTINGS, language: "th" },
    });
    const enCatalog = buildSettingsSearchCatalog({
      language: "en",
      settings: BASE_SETTINGS,
    });

    const autoSaveFromEnQuery = searchSettingsCatalog(thCatalog, "auto save");
    expect(autoSaveFromEnQuery.orderedMatches.some((m) => m.item.id === "editor-auto-save")).toBe(true);

    const fontFromThQuery = searchSettingsCatalog(enCatalog, "ฟอนต์");
    expect(fontFromThQuery.orderedMatches.some((m) => m.item.id === "appearance-interface-font")).toBe(true);
    expect(fontFromThQuery.orderedMatches.some((m) => m.item.id === "appearance-editor-font")).toBe(true);
  });

  it("matches sub-options, themes, icon packs, and normalized shortcut key combos", () => {
    const catalog = buildSettingsSearchCatalog({
      language: "en",
      settings: BASE_SETTINGS,
    });

    const themeResult = searchSettingsCatalog(catalog, "Catppuccin");
    expect(themeResult.orderedMatches[0]?.item.id).toBe("appearance-visual-theme");
    expect(themeResult.orderedMatches[0]?.matchedOption).toContain("Catppuccin");

    const iconResult = searchSettingsCatalog(catalog, "Phosphor");
    expect(iconResult.orderedMatches[0]?.item.id).toBe("appearance-icon-pack");

    const shortcutResult = searchSettingsCatalog(catalog, "ctrl+b");
    expect(shortcutResult.orderedMatches.some((m) => m.item.id === "shortcut-settings.kbBold")).toBe(true);
  });

  it("handles regex special characters safely in search and highlightTextSegments", () => {
    const catalog = buildSettingsSearchCatalog({
      language: "en",
      settings: BASE_SETTINGS,
    });

    expect(() => searchSettingsCatalog(catalog, "(/)[.*+?")).not.toThrow();
    const slashResult = searchSettingsCatalog(catalog, "(/)");
    expect(slashResult.orderedMatches.some((m) => m.item.id === "editor-slash-commands")).toBe(true);

    const segments = highlightTextSegments("Slash commands menu (/)", "(/)");
    expect(segments.map((s) => s.text).join("")).toBe("Slash commands menu (/)");
    expect(segments.some((s) => s.highlight && s.text === "(/)")).toBe(true);
  });

  it("excludes Electron-only settings on non-Electron web builds", () => {
    const webCatalog = buildSettingsSearchCatalog({
      language: "en",
      settings: BASE_SETTINGS,
      isElectronDesktop: false,
    });

    expect(webCatalog.some((item) => item.id === "editor-global-fix-language")).toBe(false);
    expect(webCatalog.some((item) => item.id === "editor-fix-language-switch-keyboard")).toBe(false);
  });
});
