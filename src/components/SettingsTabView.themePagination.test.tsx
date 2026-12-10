import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import SettingsTabView from "./SettingsTabView";
import { AppSettingsProvider, APPEARANCE_STYLE_OPTIONS } from "@/hooks/useAppSettings";
import { ICON_PACK_OPTIONS } from "@/lib/iconPacks";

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

describe("SettingsTabView - Visual Theme Pagination & Show All", () => {
  beforeEach(() => {
    localStorage.clear();
    delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  });

  it("paginates visual themes (8 per page) and toggles Show all / Show less", () => {
    const { container } = render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="appearance" />
      </AppSettingsProvider>
    );

    const visualSection = container.querySelector('[data-setting-id="appearance-visual-theme"]');
    expect(visualSection).not.toBeNull();

    const getVisibleThemeCards = () =>
      visualSection!.querySelectorAll("[data-theme-card]");

    const totalPages = Math.ceil(APPEARANCE_STYLE_OPTIONS.length / 8);

    // Default page 1 renders first 8 themes
    expect(getVisibleThemeCards()).toHaveLength(8);
    expect(screen.getByTestId("appearance-themes-pagination")).toHaveTextContent(`Page 1 of ${totalPages}`);

    const prevBtn = screen.getByRole("button", { name: "Previous themes page" });
    const nextBtn = screen.getByRole("button", { name: "Next themes page" });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).not.toBeDisabled();

    // Navigate to page 2 and final page
    fireEvent.click(nextBtn);
    expect(getVisibleThemeCards()).toHaveLength(8);
    expect(screen.getByTestId("appearance-themes-pagination")).toHaveTextContent(`Page 2 of ${totalPages}`);

    for (let p = 2; p < totalPages; p++) {
      fireEvent.click(nextBtn);
    }
    const expectedLastPageCount = APPEARANCE_STYLE_OPTIONS.length - (totalPages - 1) * 8;
    expect(getVisibleThemeCards()).toHaveLength(expectedLastPageCount);
    expect(screen.getByTestId("appearance-themes-pagination")).toHaveTextContent(`Page ${totalPages} of ${totalPages}`);
    expect(nextBtn).toBeDisabled();

    // Click "Show all" to expand all themes and hide pagination bar
    const toggleBtn = screen.getByTestId("appearance-themes-toggle-all");
    expect(toggleBtn).toHaveTextContent(`Show all (${APPEARANCE_STYLE_OPTIONS.length})`);
    fireEvent.click(toggleBtn);

    expect(getVisibleThemeCards()).toHaveLength(APPEARANCE_STYLE_OPTIONS.length);
    expect(screen.queryByTestId("appearance-themes-pagination")).not.toBeInTheDocument();
    expect(toggleBtn).toHaveTextContent("Show less");

    // Collapse back to paginated view
    fireEvent.click(toggleBtn);
    expect(screen.getByTestId("appearance-themes-pagination")).toBeInTheDocument();
  }, 15000);

  it("opens directly on the page containing the active selected visual theme and localizes controls in Thai", () => {
    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({ language: "th", appearanceStyle: "pixel" })
    );

    render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="appearance" />
      </AppSettingsProvider>
    );

    const totalPages = Math.ceil(APPEARANCE_STYLE_OPTIONS.length / 8);
    expect(screen.getByTestId("appearance-themes-pagination")).toHaveTextContent(`หน้า 3 จาก ${totalPages}`);
    expect(screen.getByTestId("appearance-themes-toggle-all")).toHaveTextContent(
      `แสดงทั้งหมด (${APPEARANCE_STYLE_OPTIONS.length})`
    );
    expect(screen.getByText("Pixel 8-Bit")).toBeInTheDocument();
  });

  it("paginates icon packs (3 per page), toggles Show all / Show less, and opens on active pack page", () => {
    const { container, unmount } = render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="appearance" />
      </AppSettingsProvider>
    );

    const iconPackSection = container.querySelector('[data-setting-id="appearance-icon-pack"]');
    expect(iconPackSection).not.toBeNull();

    const getVisiblePackCards = () =>
      iconPackSection!.querySelectorAll(".grid > button");

    const totalPackPages = Math.ceil(ICON_PACK_OPTIONS.length / 3);

    // Default page 1 renders first 3 icon packs
    expect(getVisiblePackCards()).toHaveLength(3);
    expect(screen.getByTestId("appearance-icon-packs-pagination")).toHaveTextContent(`Page 1 of ${totalPackPages}`);

    const prevBtn = screen.getByRole("button", { name: "Previous icon packs page" });
    const nextBtn = screen.getByRole("button", { name: "Next icon packs page" });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).not.toBeDisabled();

    // Navigate to page 2
    fireEvent.click(nextBtn);
    expect(getVisiblePackCards()).toHaveLength(ICON_PACK_OPTIONS.length - 3);
    expect(screen.getByTestId("appearance-icon-packs-pagination")).toHaveTextContent(`Page 2 of ${totalPackPages}`);
    expect(screen.getByText("Remix Icon")).toBeInTheDocument();

    // Expand all icon packs and collapse back
    const toggleBtn = screen.getByTestId("appearance-icon-packs-toggle-all");
    expect(toggleBtn).toHaveTextContent(`Show all (${ICON_PACK_OPTIONS.length})`);
    fireEvent.click(toggleBtn);
    expect(getVisiblePackCards()).toHaveLength(ICON_PACK_OPTIONS.length);
    expect(screen.queryByTestId("appearance-icon-packs-pagination")).not.toBeInTheDocument();
    expect(toggleBtn).toHaveTextContent("Show less");

    fireEvent.click(toggleBtn);
    expect(screen.getByTestId("appearance-icon-packs-pagination")).toBeInTheDocument();

    unmount();

    // Re-open with an icon pack on page 2 selected in Thai
    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({ language: "th", iconPack: "remix" })
    );

    render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="appearance" />
      </AppSettingsProvider>
    );

    expect(screen.getByTestId("appearance-icon-packs-pagination")).toHaveTextContent(`หน้า 2 จาก ${totalPackPages}`);
    expect(screen.getByTestId("appearance-icon-packs-toggle-all")).toHaveTextContent(
      `แสดงทั้งหมด (${ICON_PACK_OPTIONS.length})`
    );
    expect(screen.getByText("Remix Icon")).toBeInTheDocument();
  }, 15000);
});
