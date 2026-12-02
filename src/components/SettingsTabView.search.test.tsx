import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SettingsTabView from "./SettingsTabView";
import { AppSettingsProvider } from "@/hooks/useAppSettings";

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

describe("SettingsTabView - Settings Search", () => {
  beforeEach(() => {
    localStorage.clear();
    delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  });

  it("renders a localized search input inside the left settings sidebar (EN & TH)", () => {
    const { unmount } = render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="general" />
      </AppSettingsProvider>
    );

    const nav = screen.getByRole("navigation", { name: "Settings" });
    const enInput = screen.getByPlaceholderText("Search settings...");
    expect(nav).toContainElement(enInput);
    unmount();

    localStorage.setItem("notes-app-settings", JSON.stringify({ language: "th" }));
    render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="general" />
      </AppSettingsProvider>
    );

    const thNav = screen.getByRole("navigation", { name: "การตั้งค่า" });
    const thInput = screen.getByPlaceholderText("ค้นหาการตั้งค่า...");
    expect(thNav).toContainElement(thInput);
  });

  it("searches across all categories, shows category match counts, and jumps to highlight target setting", async () => {
    const onCategoryChange = vi.fn();

    render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="general" onCategoryChange={onCategoryChange} />
      </AppSettingsProvider>
    );

    const searchInput = screen.getByPlaceholderText("Search settings...");
    fireEvent.change(searchInput, { target: { value: "show file extensions" } });

    expect(screen.getByText("Search Results")).toBeInTheDocument();
    const resultRow = await screen.findByText((_, el) => {
      return el?.tagName === "DIV" && el.textContent === "Show file extensions";
    });
    expect(resultRow).toBeInTheDocument();

    fireEvent.click(resultRow.closest("button")!);

    expect(onCategoryChange).toHaveBeenCalledWith("files");
    expect((searchInput as HTMLInputElement).value).toBe("");
    await waitFor(() => {
      expect(screen.getByTestId("show-file-extensions-switch")).toBeInTheDocument();
    });
  });

  it("supports keyboard navigation (ArrowDown / Enter / Escape) and clear button", async () => {
    const onCategoryChange = vi.fn();

    render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="general" onCategoryChange={onCategoryChange} />
      </AppSettingsProvider>
    );

    const searchInput = screen.getByPlaceholderText("Search settings...") as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: "Backup" } });

    expect(screen.getByText("Search Results")).toBeInTheDocument();

    fireEvent.keyDown(searchInput, { key: "Enter" });
    expect(onCategoryChange).toHaveBeenCalledWith("backup");
    expect(searchInput.value).toBe("");

    fireEvent.change(searchInput, { target: { value: "theme" } });
    expect(searchInput.value).toBe("theme");
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(searchInput.value).toBe("");

    fireEvent.change(searchInput, { target: { value: "font" } });
    const clearBtn = screen.getByRole("button", { name: "Clear search" });
    fireEvent.click(clearBtn);
    expect(searchInput.value).toBe("");
  });

  it("renders EmptyState when no settings match and allows clearing search", () => {
    render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="general" />
      </AppSettingsProvider>
    );

    const searchInput = screen.getByPlaceholderText("Search settings...") as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: "nonexistent-xyz-setting" } });

    expect(screen.getByText("No matching settings")).toBeInTheDocument();
    const emptyState = document.querySelector('[data-empty-state="true"]') as HTMLElement;
    expect(emptyState).toBeInTheDocument();
    expect(emptyState.parentElement?.className).toContain("flex-col");
    expect(emptyState.className).toContain("items-center");
    expect(emptyState.className).toContain("justify-center");
    const iconWrap = emptyState.querySelector('[data-empty-state-icon="true"]') as HTMLElement;
    expect(iconWrap).toBeInTheDocument();
    expect(iconWrap.className).not.toMatch(/\bbg-/);
    expect(iconWrap.className).not.toMatch(/\brounded-/);

    const clearBtn = screen.getAllByRole("button", { name: "Clear search" })[1];
    fireEvent.click(clearBtn);
    expect(searchInput.value).toBe("");
    expect(screen.queryByText("No matching settings")).not.toBeInTheDocument();
  });

  it("focuses the settings search input on Ctrl+F when visible", () => {
    render(
      <AppSettingsProvider>
        <SettingsTabView initialCategory="general" />
      </AppSettingsProvider>
    );

    const searchInput = screen.getByPlaceholderText("Search settings...") as HTMLInputElement;
    Object.defineProperty(searchInput, "offsetParent", {
      configurable: true,
      get: () => document.body,
    });

    fireEvent.keyDown(window, { key: "f", code: "KeyF", ctrlKey: true });
    expect(document.activeElement).toBe(searchInput);
  });
});
