import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import TabBar from "./TabBar";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Note } from "@/hooks/useNotes";

const sampleNote: Note = {
  id: "note-1",
  title: "Note 1",
  content: "",
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

describe("TabBar split & window controls", () => {
  const storageMap = new Map<string, string>();
  const localStorageMock: Storage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageMap.set(key, String(value));
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
    clear: () => {
      storageMap.clear();
    },
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    get length() {
      return storageMap.size;
    },
  };

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    storageMap.clear();
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    window.electronAPI = {
      isElectron: true,
      minimize: vi.fn(),
      maximize: vi.fn(),
      close: vi.fn(),
      isMaximized: vi.fn().mockResolvedValue(false),
    } as unknown as Window["electronAPI"];
  });

  afterEach(() => {
    delete (window as { electronAPI?: Window["electronAPI"] }).electronAPI;
    storageMap.clear();
  });

  it("renders WindowControls by default and hides it when showWindowControls is false", () => {
    const { rerender } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <TabBar
            tabs={[sampleNote]}
            activeTabId="note-1"
            onSelectTab={vi.fn()}
            onCloseTab={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    expect(screen.getByRole("button", { name: /^Close$|^ปิด$/i })).toBeTruthy();

    rerender(
      <AppSettingsProvider>
        <TooltipProvider>
          <TabBar
            tabs={[sampleNote]}
            activeTabId="note-1"
            onSelectTab={vi.fn()}
            onCloseTab={vi.fn()}
            showWindowControls={false}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    expect(screen.queryByRole("button", { name: /^Close$|^ปิด$/i })).toBeNull();
  });

  it("renders Close Split button when onCloseSplit is provided and invokes it on click", () => {
    const onCloseSplit = vi.fn();

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <TabBar
            tabs={[sampleNote]}
            activeTabId="note-1"
            onSelectTab={vi.fn()}
            onCloseTab={vi.fn()}
            onCloseSplit={onCloseSplit}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const closeSplitBtn = screen.getByRole("button", { name: /Close split|ปิด Split/i });
    fireEvent.click(closeSplitBtn);
    expect(onCloseSplit).toHaveBeenCalledTimes(1);
  });
});
