import React from "react";
import fs from "fs";
import path from "path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { createRequire } from "module";
import {
  findShortcutConflict,
  formatShortcutCompact,
  formatShortcutDisplay,
  getEffectiveShortcut,
  getShortcutDisplay,
  isShortcutRecordingActive,
  keyboardEventToShortcut,
  matchesActionShortcut,
  matchesShortcutEvent,
  normalizeCustomShortcuts,
  setActiveCustomShortcuts,
  toElectronAccelerator,
  validateShortcutBinding,
} from "./shortcuts";
import { isFixLanguageShortcutEvent } from "./fixLanguageSystem";
import { AppSettingsProvider, DEFAULT_SETTINGS } from "@/hooks/useAppSettings";
import { ShortcutsSection } from "@/components/shared/ShortcutsSection";
import SettingsTabView from "@/components/SettingsTabView";
import HelpTabView from "@/components/HelpTabView";
import { buildSettingsSearchCatalog, searchSettingsCatalog } from "./settingsSearch";
import * as toastModule from "@/hooks/use-toast";

const nodeRequire = createRequire(import.meta.url);
const electronSystemFix = nodeRequire("../../electron/systemFixLanguage.js") as {
  GLOBAL_FIX_LANGUAGE_SHORTCUT: string;
  parseGlobalShortcutAccelerator: (raw: string) => {
    accelerator: string;
    ctrl: boolean;
    alt: boolean;
    shift: boolean;
    key: string;
    code: string;
    vk: number;
  } | null;
  normalizeGlobalShortcutAccelerator: (raw: string) => string;
  createSystemFixLanguageManager: (opts: Record<string, unknown>) => {
    configure: (config?: Record<string, unknown>) => Promise<{
      enabled: boolean;
      registered: boolean;
      shortcut: string;
      mode: string;
    }>;
    attachWebViewShortcut: (contents: Record<string, unknown>) => void;
    dispose: () => void;
  };
};

describe("Custom Shortcuts Registry & Matching", () => {
  afterEach(() => {
    setActiveCustomShortcuts({});
    window.localStorage.clear();
    delete window.electronAPI;
    document.body.innerHTML = "";
  });

  it("normalizes, formats, and converts shortcuts to Electron accelerators", () => {
    expect(formatShortcutDisplay("Ctrl+Shift+L")).toBe("Ctrl + Shift + L");
    expect(formatShortcutCompact("Ctrl + Alt + Q")).toBe("Ctrl+Alt+Q");
    expect(toElectronAccelerator("Ctrl+Shift+L")).toBe("CommandOrControl+Shift+L");
    expect(toElectronAccelerator("Alt+Q")).toBe("Alt+Q");
    expect(toElectronAccelerator("Ctrl+Enter")).toBe("CommandOrControl+Return");
    expect(toElectronAccelerator("F8")).toBe("F8");
  });

  it("matches KeyboardEvents across English QWERTY and Thai Kedmanee layouts", () => {
    expect(
      matchesShortcutEvent(
        new KeyboardEvent("keydown", { altKey: true, key: "q", code: "KeyQ" }),
        "Alt+Q"
      )
    ).toBe(true);
    // Thai Kedmanee 'ๆ' without code
    expect(
      matchesShortcutEvent(
        new KeyboardEvent("keydown", { altKey: true, key: "ๆ" }),
        "Alt+Q"
      )
    ).toBe(true);
    // Shifted comma (< / ฒ)
    expect(
      matchesShortcutEvent(
        new KeyboardEvent("keydown", { ctrlKey: true, shiftKey: true, key: "ฒ" }),
        "Ctrl+Shift+,"
      )
    ).toBe(true);
    expect(
      keyboardEventToShortcut(
        new KeyboardEvent("keydown", { ctrlKey: true, altKey: true, key: "ศ", code: "KeyL" })
      )
    ).toBe("Ctrl+Alt+L");
  });

  it("validates modifiers, single-key canvas tools, and reserved Fix Language bindings", () => {
    expect(validateShortcutBinding("newNote", "A")).toEqual({
      valid: false,
      error: "needsModifier",
    });
    expect(validateShortcutBinding("newNote", "Ctrl+Alt+N")).toEqual({
      valid: true,
      normalized: "Ctrl+Alt+N",
    });
    expect(validateShortcutBinding("fixLanguage", "Ctrl+C")).toEqual({
      valid: false,
      error: "reservedFixLanguage",
    });
    expect(validateShortcutBinding("fixLanguage", "Alt+F4")).toEqual({
      valid: false,
      error: "reservedSystem",
    });
    expect(validateShortcutBinding("fixLanguage", "F8")).toEqual({
      valid: true,
      normalized: "F8",
    });
    expect(validateShortcutBinding("canvasSelect", "Q")).toEqual({
      valid: true,
      normalized: "Q",
    });
  });

  it("detects conflicts across scopes while preserving default Ctrl+K pairing between search and insertLink", () => {
    expect(findShortcutConflict("newNote", "Ctrl+O")?.id).toBe("openFolder");
    expect(findShortcutConflict("fixLanguage", "Ctrl+B")?.id).toBe("bold");
    expect(findShortcutConflict("search", "Ctrl+K")).toBeNull();
    expect(findShortcutConflict("insertLink", "Ctrl+K")).toBeNull();
  });

  it("updates isFixLanguageShortcutEvent and matchesActionShortcut dynamically from active custom shortcuts", () => {
    setActiveCustomShortcuts({ fixLanguage: "Alt+Q" });

    expect(getEffectiveShortcut("fixLanguage")).toBe("Alt+Q");
    expect(
      isFixLanguageShortcutEvent(new KeyboardEvent("keydown", { altKey: true, key: "q", code: "KeyQ" }))
    ).toBe(true);
    expect(
      isFixLanguageShortcutEvent(new KeyboardEvent("keydown", { altKey: true, key: "ๆ" }))
    ).toBe(true);
    expect(
      isFixLanguageShortcutEvent(
        new KeyboardEvent("keydown", { ctrlKey: true, shiftKey: true, key: "L", code: "KeyL" })
      )
    ).toBe(false);
    expect(
      matchesActionShortcut(new KeyboardEvent("keydown", { altKey: true, key: "q", code: "KeyQ" }), "fixLanguage")
    ).toBe(true);
  });

  it("strips invalid or default entries during normalizeCustomShortcuts", () => {
    expect(
      normalizeCustomShortcuts({
        fixLanguage: "Alt+Q",
        newNote: "Ctrl+N", // default -> omitted
        bold: "B", // invalid (no modifier) -> omitted
        unknownKey: "Ctrl+J", // unknown -> omitted
      })
    ).toEqual({ fixLanguage: "Alt+Q" });
  });
});

describe("Electron System-wide Fix Language Custom Shortcut", () => {
  it("parses and validates Electron accelerators including function keys and rejects unsafe bindings", () => {
    expect(electronSystemFix.parseGlobalShortcutAccelerator("Alt+Q")).toMatchObject({
      accelerator: "Alt+Q",
      alt: true,
      ctrl: false,
      shift: false,
      key: "Q",
      code: "KeyQ",
      vk: 0x51,
    });
    expect(electronSystemFix.parseGlobalShortcutAccelerator("F8")).toMatchObject({
      accelerator: "F8",
      key: "F8",
      vk: 0x77,
    });
    expect(electronSystemFix.parseGlobalShortcutAccelerator("A")).toBeNull();
    expect(electronSystemFix.parseGlobalShortcutAccelerator("CommandOrControl+C")).toBeNull();
    expect(electronSystemFix.normalizeGlobalShortcutAccelerator("invalid")).toBe(
      electronSystemFix.GLOBAL_FIX_LANGUAGE_SHORTCUT
    );
  });

  it("re-registers Electron globalShortcut and forwards custom shortcut to native helper and webview", async () => {
    const registerSpy = vi.fn(() => true);
    const unregisterSpy = vi.fn();
    const startOrSyncSpy = vi.fn(async () => ({ running: true, registered: true, autoStart: true }));
    const detachSpy = vi.fn();
    const webviewExec = vi.fn().mockResolvedValue("converted");
    let beforeInputHandler: ((event: { preventDefault: () => void }, input: Record<string, unknown>) => void) | null = null;

    const manager = electronSystemFix.createSystemFixLanguageManager({
      platform: "win32",
      BrowserWindow: { getFocusedWindow: () => null },
      webContents: { getFocusedWebContents: () => null },
      globalShortcut: { register: registerSpy, unregister: unregisterSpy },
      clipboard: { availableFormats: () => [], readText: () => "" },
      Notification: { isSupported: () => false },
      helperController: {
        isSupported: () => true,
        startOrSync: startOrSyncSpy,
        stopAndUninstall: vi.fn(async () => ({ running: false, registered: false, autoStart: false })),
        detachFromLunoOnQuit: detachSpy,
        queryLiveStatus: async () => ({ supported: true, running: true, registered: true, autoStart: true }),
      },
      inputDriver: {
        warmUp: vi.fn(),
        stop: vi.fn(),
        dispose: vi.fn(),
        copySelection: vi.fn(),
        pasteClipboard: vi.fn(),
      },
    });

    // 1. Electron mode: initial registration on default, then rebind to Alt+Q unregisters old and registers new
    const st1 = await manager.configure({ enabled: true, backgroundHelper: false });
    expect(st1.shortcut).toBe("CommandOrControl+Shift+L");
    expect(registerSpy).toHaveBeenLastCalledWith("CommandOrControl+Shift+L", expect.any(Function));

    const st2 = await manager.configure({ enabled: true, backgroundHelper: false, shortcut: "Alt+Q" });
    expect(st2.shortcut).toBe("Alt+Q");
    expect(unregisterSpy).toHaveBeenCalledWith("CommandOrControl+Shift+L");
    expect(registerSpy).toHaveBeenLastCalledWith("Alt+Q", expect.any(Function));

    // 2. WebView shortcut dynamically matches Alt+Q (including Thai layout 'ๆ') and ignores old Ctrl+Shift+L
    manager.attachWebViewShortcut({
      on: (name: string, cb: typeof beforeInputHandler) => {
        if (name === "before-input-event") beforeInputHandler = cb;
      },
      executeJavaScript: webviewExec,
      isDestroyed: () => false,
    });

    const preventOld = vi.fn();
    beforeInputHandler?.({ preventDefault: preventOld }, { type: "keyDown", control: true, shift: true, alt: false, key: "L", code: "KeyL" });
    expect(preventOld).not.toHaveBeenCalled();

    const preventNew = vi.fn();
    beforeInputHandler?.({ preventDefault: preventNew }, { type: "keyDown", control: false, shift: false, alt: true, key: "ๆ", code: "KeyQ" });
    expect(preventNew).toHaveBeenCalledTimes(1);
    expect(webviewExec).toHaveBeenCalledTimes(1);

    // 3. Background helper mode passes custom shortcut to startOrSync and detachFromLunoOnQuit
    const st3 = await manager.configure({ enabled: true, backgroundHelper: true, shortcut: "Alt+Q" });
    expect(st3.mode).toBe("helper");
    expect(st3.shortcut).toBe("Alt+Q");
    expect(startOrSyncSpy).toHaveBeenCalledWith(expect.objectContaining({ shortcut: "Alt+Q" }));

    manager.dispose();
    expect(detachSpy).toHaveBeenCalledWith(expect.objectContaining({ shortcut: "Alt+Q" }));
  });
});

describe("Shortcuts Customization UI & Settings Search", () => {
  let toastSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    toastSpy = vi.spyOn(toastModule, "toast").mockImplementation(() => ({
      id: "test-toast",
      dismiss: vi.fn(),
      update: vi.fn(),
    }));
  });

  afterEach(() => {
    toastSpy.mockRestore();
    setActiveCustomShortcuts({});
    window.localStorage.clear();
    delete window.electronAPI;
    document.body.innerHTML = "";
  });

  it("records, validates, rejects conflicts, persists, and resets shortcuts in ShortcutsSection", () => {
    const { getByTestId, queryByTestId } = render(
      <AppSettingsProvider>
        <ShortcutsSection editable />
      </AppSettingsProvider>
    );

    const fixBtn = getByTestId("shortcut-recorder-fixLanguage");
    expect(fixBtn.textContent).toBe("Ctrl + Shift + L");
    expect(fixBtn.className).toContain("bg-background");
    expect(fixBtn.className).not.toContain("bg-primary/");
    expect(fixBtn).not.toHaveAttribute("title");

    // Start recording -> sets global recording flag
    fireEvent.click(fixBtn);
    expect(fixBtn).toHaveAttribute("data-recording", "true");
    expect(fixBtn.className).toContain("bg-background");
    expect(fixBtn.className).not.toContain("bg-primary/");
    expect(getByTestId("shortcut-cancel-fixLanguage")).not.toHaveAttribute("title");
    expect(isShortcutRecordingActive()).toBe(true);

    // Reserved clipboard key rejected with inline error
    fireEvent.keyDown(window, { ctrlKey: true, key: "c", code: "KeyC" });
    expect(getByTestId("shortcut-error-fixLanguage")).toBeInTheDocument();
    expect(fixBtn).toHaveAttribute("data-recording", "true");

    // Conflicting key (Ctrl+N used by New Note) rejected with inline error
    fireEvent.keyDown(window, { ctrlKey: true, key: "n", code: "KeyN" });
    expect(getByTestId("shortcut-error-fixLanguage")).toBeInTheDocument();

    // Valid custom shortcut Alt+Q saves & persists
    fireEvent.keyDown(window, { altKey: true, key: "q", code: "KeyQ" });
    expect(fixBtn).toHaveAttribute("data-recording", "false");
    expect(isShortcutRecordingActive()).toBe(false);
    expect(fixBtn.textContent).toBe("Alt + Q");

    const saved = JSON.parse(window.localStorage.getItem("notes-app-settings") || "{}");
    expect(saved.customShortcuts).toEqual({ fixLanguage: "Alt+Q" });

    // Reset all restores default
    fireEvent.click(getByTestId("shortcuts-reset-all-btn"));
    expect(fixBtn.textContent).toBe("Ctrl + Shift + L");
    expect(queryByTestId("shortcuts-reset-all-btn")).not.toBeInTheDocument();
  });

  it("shows inline Fix Language shortcut customizer in SettingsTabView Editor tab and updates dynamic label", async () => {
    window.electronAPI = {
      configureGlobalFixLanguage: vi.fn().mockResolvedValue({
        enabled: true,
        registered: true,
        shortcut: "CommandOrControl+Shift+L",
        platform: "win32",
        backgroundHelperSupported: true,
        backgroundHelperEnabled: true,
        backgroundHelperRunning: true,
        backgroundHelperAutoStart: true,
        switchKeyboardLayout: true,
        mode: "helper",
      }),
      getGlobalFixLanguageStatus: vi.fn().mockResolvedValue({
        enabled: true,
        registered: true,
        shortcut: "CommandOrControl+Shift+L",
        platform: "win32",
        backgroundHelperSupported: true,
        backgroundHelperEnabled: true,
        backgroundHelperRunning: true,
        backgroundHelperAutoStart: true,
        switchKeyboardLayout: true,
        mode: "helper",
      }),
    };

    const { getByTestId, findByTestId, getAllByText } = render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="editor" />
      </AppSettingsProvider>
    );

    const recorder = await findByTestId("shortcut-recorder-fixLanguage");
    expect(recorder.textContent).toBe("Ctrl + Shift + L");

    fireEvent.click(recorder);
    fireEvent.keyDown(window, { altKey: true, shiftKey: true, key: "F", code: "KeyF" });

    expect(getByTestId("shortcut-recorder-fixLanguage").textContent).toBe("Alt + Shift + F");
    expect(getAllByText(/Alt \+ Shift \+ F/).length).toBeGreaterThanOrEqual(2);
  });

  it("renders HelpTabView Shortcuts and About with the same editable full-width layout as SettingsTabView", () => {
    const { getByTestId, container, rerender } = render(
      <AppSettingsProvider>
        <HelpTabView initialCategory="shortcuts" />
      </AppSettingsProvider>
    );

    const recorder = getByTestId("shortcut-recorder-fixLanguage");
    expect(recorder.textContent).toBe("Ctrl + Shift + L");
    expect(container.querySelector(".max-w-4xl")).toBeNull();

    fireEvent.click(recorder);
    fireEvent.keyDown(window, { altKey: true, key: "q", code: "KeyQ" });
    expect(getByTestId("shortcut-recorder-fixLanguage").textContent).toBe("Alt + Q");

    rerender(
      <AppSettingsProvider>
        <HelpTabView initialCategory="about" />
      </AppSettingsProvider>
    );
    expect(container.querySelector('[data-setting-id="about-luno-note"]')).toBeInTheDocument();
    expect(container.querySelector(".max-w-4xl")).toBeNull();
  });

  it("indexes customized shortcuts in settingsSearch", () => {
    const customSettings = {
      ...DEFAULT_SETTINGS,
      language: "en" as const,
      customShortcuts: { fixLanguage: "Alt+Q" },
    };
    expect(getShortcutDisplay("fixLanguage", customSettings.customShortcuts)).toBe("Alt + Q");

    const catalog = buildSettingsSearchCatalog({
      language: "en",
      settings: customSettings,
      isElectronDesktop: true,
      backgroundHelperSupported: true,
    });
    const matches = searchSettingsCatalog(catalog, "alt+q");
    expect(matches.orderedMatches.some((m) => m.item.id === "shortcut-settings.kbFixLang")).toBe(true);
    expect(matches.orderedMatches.some((m) => m.item.id === "editor-global-fix-language-shortcut")).toBe(true);
  });

  it("uses app interface font rather than monospace on shortcut buttons, kbd badges, and base kbd CSS", () => {
    const { container, getByTestId } = render(
      <AppSettingsProvider>
        <ShortcutsSection editable />
      </AppSettingsProvider>
    );

    const recorder = getByTestId("shortcut-recorder-newNote");
    expect(recorder.className).toContain("font-sans");
    expect(recorder.className).not.toContain("font-mono");

    const kbdElements = Array.from(container.querySelectorAll("kbd"));
    expect(kbdElements.length).toBeGreaterThan(0);
    for (const kbd of kbdElements) {
      expect(kbd.className).toContain("font-sans");
      expect(kbd.className).not.toContain("font-mono");
      expect(kbd.className).not.toContain("bg-muted");
      expect(kbd.className).not.toContain("rounded-");
      expect(kbd.className).not.toContain("border");
      expect(kbd.className).not.toContain("px-");
    }

    const cssContent = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    expect(cssContent).toMatch(/kbd\s*\{\s*font-family:\s*"Twemoji Country Flags",\s*var\(--app-font-family\);/);
  });
});
