import { describe, it, expect, beforeEach } from "vitest";
import { render, act } from "@testing-library/react";
import { createElement } from "react";
import {
  AppSettingsProvider,
  useAppSettings,
  applyCustomTextColorCssVars,
  clearCustomTextColorCssVars,
  hexToHsl,
} from "./useAppSettings";
import { buildSettingsSearchCatalog, searchSettingsCatalog } from "@/lib/settingsSearch";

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

Object.defineProperty(globalThis, "localStorage", {
  value: localStorageMock,
  writable: true,
});
Object.defineProperty(window, "localStorage", {
  value: localStorageMock,
  writable: true,
});

describe("Custom Interface & Editor text colors", () => {
  beforeEach(() => {
    localStorage.clear();
    clearCustomTextColorCssVars();
    document.documentElement.classList.remove("dark");
    document.documentElement.removeAttribute("data-app-style");
  });

  it("applies custom editor text color independently without overriding interface foreground", () => {
    applyCustomTextColorCssVars({
      interfaceColor: "",
      editorColor: "#14532d",
      colorScheme: "light",
      appearanceStyle: "default",
    });

    const expectedEditorHsl = hexToHsl("#14532d").hslString;
    expect(document.documentElement.getAttribute("data-custom-editor-text")).toBe("#14532d");
    expect(document.documentElement.style.getPropertyValue("--editor-foreground")).toBe(expectedEditorHsl);
    expect(document.documentElement.style.getPropertyValue("--editor-muted-foreground")).not.toBe("");

    // Interface foreground vars remain untouched (theme default)
    expect(document.documentElement.getAttribute("data-custom-interface-text")).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--foreground")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--sidebar-foreground")).toBe("");
  });

  it("applies custom interface text color while preserving theme default for editor when editor color is unset", () => {
    applyCustomTextColorCssVars({
      interfaceColor: "#1e3a8a",
      editorColor: "",
      colorScheme: "light",
      appearanceStyle: "default",
    });

    const expectedInterfaceHsl = hexToHsl("#1e3a8a").hslString;
    expect(document.documentElement.getAttribute("data-custom-interface-text")).toBe("#1e3a8a");
    expect(document.documentElement.style.getPropertyValue("--foreground")).toBe(expectedInterfaceHsl);
    expect(document.documentElement.style.getPropertyValue("--card-foreground")).toBe(expectedInterfaceHsl);
    expect(document.documentElement.style.getPropertyValue("--sidebar-foreground")).toBe(expectedInterfaceHsl);
    expect(document.documentElement.style.getPropertyValue("--muted-foreground")).not.toBe("");

    // Editor keeps theme default rather than inheriting custom interface color
    expect(document.documentElement.getAttribute("data-custom-editor-text")).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--editor-foreground")).not.toBe("");
    expect(document.documentElement.style.getPropertyValue("--editor-foreground")).not.toBe(expectedInterfaceHsl);
  });

  it("persists custom text colors in AppSettings and resets them when switching appearance style", () => {
    let ctx!: ReturnType<typeof useAppSettings>;
    function Probe() {
      ctx = useAppSettings();
      return null;
    }

    render(createElement(AppSettingsProvider, null, createElement(Probe)));

    expect(ctx.settings.customInterfaceTextColor).toBe("");
    expect(ctx.settings.customEditorTextColor).toBe("");

    act(() => {
      ctx.updateSetting("customInterfaceTextColor", "#1e293b");
      ctx.updateSetting("customEditorTextColor", "#451a03");
    });

    expect(ctx.settings.customInterfaceTextColor).toBe("#1e293b");
    expect(ctx.settings.customEditorTextColor).toBe("#451a03");
    expect(document.documentElement.getAttribute("data-custom-interface-text")).toBe("#1e293b");
    expect(document.documentElement.getAttribute("data-custom-editor-text")).toBe("#451a03");

    // Switching appearance style restores the new style's own Interface & Editor text colors
    act(() => {
      ctx.applyAppearanceStyle("paper");
    });

    expect(ctx.settings.appearanceStyle).toBe("paper");
    expect(ctx.settings.customInterfaceTextColor).toBe("");
    expect(ctx.settings.customEditorTextColor).toBe("");
    expect(document.documentElement.getAttribute("data-custom-interface-text")).toBeNull();
    expect(document.documentElement.getAttribute("data-custom-editor-text")).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--foreground")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--editor-foreground")).toBe("");
  });

  it("indexes both Interface and Editor text color settings in settingsSearch (EN & TH)", () => {
    let ctx!: ReturnType<typeof useAppSettings>;
    function Probe() {
      ctx = useAppSettings();
      return null;
    }
    render(createElement(AppSettingsProvider, null, createElement(Probe)));

    const enCatalog = buildSettingsSearchCatalog({ language: "en", settings: ctx.settings });
    const enResult = searchSettingsCatalog(enCatalog, "text color");
    expect(enResult.orderedMatches.some((m) => m.item.id === "appearance-interface-text-color")).toBe(true);
    expect(enResult.orderedMatches.some((m) => m.item.id === "appearance-editor-text-color")).toBe(true);

    const thCatalog = buildSettingsSearchCatalog({ language: "th", settings: { ...ctx.settings, language: "th" } });
    const thResult = searchSettingsCatalog(thCatalog, "สีตัวอักษร");
    expect(thResult.orderedMatches.some((m) => m.item.id === "appearance-interface-text-color")).toBe(true);
    expect(thResult.orderedMatches.some((m) => m.item.id === "appearance-editor-text-color")).toBe(true);
  });
});
