import React from "react";
import { describe, it, expect, beforeEach } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { AppSettingsProvider, useAppSettings } from "@/hooks/useAppSettings";
import {
  AppIcon,
  APP_ICON_KEY_BY_NAME,
  Search,
  Folder,
  Settings,
  X,
  Globe,
} from "./AppIcon";
import { NoteIcon } from "./NoteIcon";
import { VALID_ICON_PACK_IDS, TOOLBAR_ICON_MAP, getToolbarIcon, type IconPackId } from "@/lib/iconPacks";
import { LunoAIIcon } from "@/components/icons/LunoAIIcon";
import { LunoLogoIcon } from "@/components/icons/LunoLogoIcon";
import { GoogleDriveIcon } from "@/components/icons/GoogleDriveIcon";
import { FootnoteIcon } from "@/components/icons/FootnoteIcon";
import { Heading1Icon } from "@/components/icons/Heading1Icon";
import { SparklesIcon } from "@/components/icons/SparklesIcon";
import { ListTodoIcon } from "@/components/icons/ListTodoIcon";
import { PanelRightCloseIcon } from "@/components/icons/PanelRightCloseIcon";
import { WandSparklesIcon } from "@/components/icons/WandSparklesIcon";
import { CircleDotDashedIcon } from "@/components/icons/CircleDotDashedIcon";

function PackSwitcherHarness() {
  const { settings, updateSetting } = useAppSettings();
  return (
    <div>
      <span data-testid="active-pack">{settings.iconPack}</span>
      {VALID_ICON_PACK_IDS.map((pack) => (
        <button
          key={pack}
          type="button"
          data-testid={`switch-${pack}`}
          onClick={() => updateSetting("iconPack", pack)}
        >
          {pack}
        </button>
      ))}
      <div data-testid="search-icon">
        <Search className="h-4 w-4" strokeWidth={2} />
      </div>
      <div data-testid="app-icon-settings">
        <AppIcon name="settings" className="h-4 w-4" />
      </div>
      <div data-testid="override-folder">
        <Folder className="h-4 w-4" iconPack="tabler" />
      </div>
      <div data-testid="close-icon">
        <X className="h-4 w-4" />
      </div>
      <div data-testid="web-note-icon">
        <NoteIcon
          note={{ id: "web:1", fileName: "Example", fileType: "web-viewer" }}
          className="h-4 w-4"
        />
      </div>
      <div data-testid="legacy-wrappers">
        <Heading1Icon className="h-4 w-4" />
        <SparklesIcon className="h-4 w-4" />
        <ListTodoIcon className="h-4 w-4" />
        <PanelRightCloseIcon className="h-4 w-4" />
        <WandSparklesIcon className="h-4 w-4" />
        <CircleDotDashedIcon className="h-4 w-4" />
      </div>
      <div data-testid="custom-icons">
        <LunoAIIcon className="h-4 w-4" />
        <LunoLogoIcon className="h-4 w-4" />
        <GoogleDriveIcon className="h-4 w-4" />
        <FootnoteIcon className="h-4 w-4" />
      </div>
    </div>
  );
}

describe("AppIcon pack-aware system (LN-ICON-01)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("maps every APP_ICON_KEY_BY_NAME entry to a valid TOOLBAR_ICON_MAP key across all 6 icon packs", () => {
    for (const [iconName, toolKey] of Object.entries(APP_ICON_KEY_BY_NAME)) {
      const entry = TOOLBAR_ICON_MAP[toolKey];
      expect(entry, `APP_ICON_KEY_BY_NAME.${iconName} -> missing TOOLBAR_ICON_MAP.${toolKey}`).toBeDefined();
      for (const pack of VALID_ICON_PACK_IDS) {
        expect(entry[pack], `Missing ${toolKey}["${pack}"] for ${iconName}`).toBeDefined();
      }
    }
  });

  it("dynamically updates standard icons, NoteIcon web-viewer globe, and legacy wrappers across all 6 packs while preserving Custom Icons", () => {
    const { getByTestId } = render(
      <AppSettingsProvider>
        <PackSwitcherHarness />
      </AppSettingsProvider>
    );

    const searchHtmlByPack = new Map<IconPackId, string>();
    const settingsHtmlByPack = new Map<IconPackId, string>();
    const webHtmlByPack = new Map<IconPackId, string>();
    const legacyHtmlByPack = new Map<IconPackId, string>();
    const customHtmlByPack = new Map<IconPackId, string>();
    const overrideHtmlByPack = new Map<IconPackId, string>();

    for (const pack of VALID_ICON_PACK_IDS) {
      fireEvent.click(getByTestId(`switch-${pack}`));
      expect(getByTestId("active-pack").textContent).toBe(pack);

      const searchSvg = getByTestId("search-icon").querySelector("svg");
      expect(searchSvg).not.toBeNull();
      searchHtmlByPack.set(pack, getByTestId("search-icon").innerHTML);
      settingsHtmlByPack.set(pack, getByTestId("app-icon-settings").innerHTML);
      webHtmlByPack.set(pack, getByTestId("web-note-icon").innerHTML);
      legacyHtmlByPack.set(pack, getByTestId("legacy-wrappers").innerHTML);
      customHtmlByPack.set(pack, getByTestId("custom-icons").innerHTML);
      overrideHtmlByPack.set(pack, getByTestId("override-folder").innerHTML);
    }

    // All 6 icon packs must produce distinct rendered SVG markup for standard icons
    expect(new Set(searchHtmlByPack.values()).size).toBe(VALID_ICON_PACK_IDS.length);
    expect(new Set(settingsHtmlByPack.values()).size).toBe(VALID_ICON_PACK_IDS.length);
    expect(new Set(webHtmlByPack.values()).size).toBe(VALID_ICON_PACK_IDS.length);
    expect(new Set(legacyHtmlByPack.values()).size).toBe(VALID_ICON_PACK_IDS.length);

    // Explicit iconPack override stays pinned to Tabler regardless of active setting
    expect(new Set(overrideHtmlByPack.values()).size).toBe(1);
    expect(overrideHtmlByPack.get("remix")).toContain("tabler-icon");

    // Custom brand/domain icons (Luno AI, Luno Logo, Google Drive, Footnote) stay unchanged across packs
    expect(new Set(customHtmlByPack.values()).size).toBe(1);
    for (const pack of VALID_ICON_PACK_IDS) {
      expect(getToolbarIcon("ai", pack)).toBe(LunoAIIcon);
      expect(getToolbarIcon("aiAssistant", pack)).toBe(LunoAIIcon);
      expect(getToolbarIcon("footnote", pack)).toBe(FootnoteIcon);
    }
  });

  it("safely falls back to Lucide when rendered outside AppSettingsProvider", () => {
    const { container } = render(<Globe className="h-4 w-4" />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg?.classList.contains("lucide")).toBe(true);
  });
});
