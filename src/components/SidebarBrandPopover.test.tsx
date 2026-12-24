import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Sidebar from "./Sidebar";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import { resetUpdateStoreForTesting } from "@/hooks/useAppUpdate";
import { APP_NAME, APP_VERSION } from "@/lib/appVersion";

function getNextMajorVersion(version: string): string {
  const major = parseInt(String(version).split(".")[0] || "1", 10) || 1;
  return `${major + 1}.0.0`;
}

const NEXT_VERSION = getNextMajorVersion(APP_VERSION);

describe("Sidebar Brand Popover", () => {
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

  let originalElectronAPI: unknown;

  beforeEach(() => {
    storageMap.clear();
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    if (typeof global.ResizeObserver === "undefined") {
      global.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
    }
    if (typeof global.DOMRect === "undefined" || !global.DOMRect.fromRect) {
      global.DOMRect = class DOMRect {
        x = 0;
        y = 0;
        width = 0;
        height = 0;
        top = 0;
        right = 0;
        bottom = 0;
        left = 0;
        constructor(x = 0, y = 0, width = 0, height = 0) {
          this.x = x;
          this.y = y;
          this.width = width;
          this.height = height;
          this.top = y;
          this.right = x + width;
          this.bottom = y + height;
          this.left = x;
        }
        static fromRect(other?: DOMRectInit) {
          return new DOMRect(other?.x, other?.y, other?.width, other?.height);
        }
        toJSON() {
          return JSON.stringify(this);
        }
      } as unknown as typeof DOMRect;
      window.DOMRect = global.DOMRect;
    }
    originalElectronAPI = window.electronAPI;
    resetUpdateStoreForTesting();
  });

  afterEach(() => {
    resetUpdateStoreForTesting();
    Object.defineProperty(window, "electronAPI", {
      value: originalElectronAPI,
      writable: true,
      configurable: true,
    });
  });

  function renderExpandedSidebar(onSelect = vi.fn(), onClose = vi.fn(), isMobile = false) {
    return render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Sidebar
            notes={[]}
            folderPaths={[]}
            activeNoteId={null}
            sidebarOpen={true}
            isMobile={isMobile}
            onClose={onClose}
            onSelect={onSelect}
            onCreate={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );
  }

  it("opens popover from Luno brand dropdown showing version, check for updates, and What's New", async () => {
    const onSelect = vi.fn();
    renderExpandedSidebar(onSelect);

    const trigger = screen.getByRole("button", { name: "Luno Note menu" });
    expect(trigger).toBeDefined();
    expect(trigger.textContent).toContain("Luno");
    expect(trigger.querySelector('svg[data-sidebar-app-logo="true"]')).not.toBeNull();
    // Chevron dropdown arrow rendered after Luno text
    expect(trigger.querySelectorAll("svg").length).toBeGreaterThanOrEqual(2);

    fireEvent.click(trigger);

    expect(await screen.findByText(APP_NAME)).toBeDefined();
    expect(screen.getByText(`Version ${APP_VERSION}`)).toBeDefined();
    expect(screen.getByRole("button", { name: "Check for Updates" })).toBeDefined();

    const whatsNewBtn = screen.getByRole("button", { name: "What's New" });
    fireEvent.click(whatsNewBtn);
    expect(onSelect).toHaveBeenCalledWith("whats-new");
  });

  it("triggers checkForUpdates and transitions to Download Update when a newer version is available", async () => {
    const checkForUpdates = vi.fn().mockResolvedValue({
      success: true,
      currentVersion: APP_VERSION,
      isUpdateAvailable: true,
      updateInfo: { version: NEXT_VERSION },
    });
    const downloadUpdate = vi.fn().mockResolvedValue({ success: true, openedExternally: true });

    Object.defineProperty(window, "electronAPI", {
      value: {
        getAppVersion: vi.fn().mockResolvedValue(APP_VERSION),
        checkForUpdates,
        downloadUpdate,
        quitAndInstallUpdate: vi.fn().mockResolvedValue(undefined),
        onUpdateChecking: vi.fn().mockReturnValue(() => {}),
        onUpdateAvailable: vi.fn().mockReturnValue(() => {}),
        onUpdateNotAvailable: vi.fn().mockReturnValue(() => {}),
        onUpdateDownloadProgress: vi.fn().mockReturnValue(() => {}),
        onUpdateDownloaded: vi.fn().mockReturnValue(() => {}),
        onUpdateError: vi.fn().mockReturnValue(() => {}),
      },
      writable: true,
      configurable: true,
    });

    renderExpandedSidebar();

    fireEvent.click(screen.getByRole("button", { name: "Luno Note menu" }));

    const checkBtn = await screen.findByRole("button", { name: "Check for Updates" });
    fireEvent.click(checkBtn);

    await waitFor(() => {
      expect(checkForUpdates).toHaveBeenCalledTimes(1);
    });

    const downloadBtn = await screen.findByRole("button", { name: "Download Update" });
    expect(screen.getByText(`Update Available: v${NEXT_VERSION}`)).toBeDefined();

    fireEvent.click(downloadBtn);
    await waitFor(() => {
      expect(downloadUpdate).toHaveBeenCalledTimes(1);
    });
  });

  it("closes sidebar on mobile when clicking What's New", async () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    renderExpandedSidebar(onSelect, onClose, true);

    fireEvent.click(screen.getByRole("button", { name: "Luno Note menu" }));
    fireEvent.click(await screen.findByRole("button", { name: "What's New" }));

    expect(onSelect).toHaveBeenCalledWith("whats-new");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
