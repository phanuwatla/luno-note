import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SettingsTabView from "./SettingsTabView";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import { syncEngine, type SyncExecutionResult } from "@/lib/googleDriveSync";
import { saveTokenInfo, saveUserProfile, clearTokenInfo } from "@/lib/googleDriveAuth";
import en from "@/translation/en";

const mockToast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({
  toast: (...args: unknown[]) => mockToast(...args),
  useToast: () => ({
    toast: (...args: unknown[]) => mockToast(...args),
    toasts: [],
    dismiss: vi.fn(),
  }),
}));

const storageMap = new Map<string, string>();
const localStorageMock: Storage = {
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
  configurable: true,
});
Object.defineProperty(window, "localStorage", {
  value: localStorageMock,
  writable: true,
  configurable: true,
});

function setNavigatorOnLine(online: boolean) {
  Object.defineProperty(window.navigator, "onLine", {
    value: online,
    writable: true,
    configurable: true,
  });
}

describe("SettingsTabView - Google Drive manual sync toast lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearTokenInfo();
    syncEngine.disconnect();
    setNavigatorOnLine(true);

    // Connect Google Drive account so the Storage sync controls are visible
    saveUserProfile({ email: "user@example.com", name: "Test User" });
    saveTokenInfo("valid_test_token", 3600, undefined, "refresh_token_test");
    syncEngine.setUserProfile({ email: "user@example.com", name: "Test User" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setNavigatorOnLine(true);
  });

  function renderStorageSettings() {
    return render(
      <TooltipProvider>
        <AppSettingsProvider>
          <SettingsTabView initialCategory="storage" />
        </AppSettingsProvider>
      </TooltipProvider>
    );
  }

  it("shows offline error toast immediately without claiming success when offline", async () => {
    setNavigatorOnLine(false);
    const triggerSpy = vi.spyOn(syncEngine, "triggerFullSync");

    renderStorageSettings();

    const syncButton = await screen.findByRole("button", { name: en.settings.syncNow });

    const connectedBadges = screen.getAllByText(en.settings.connected);
    expect(connectedBadges.length).toBeGreaterThanOrEqual(2);
    for (const badge of connectedBadges) {
      expect(badge.className).toContain("bg-primary/10");
      expect(badge.className).toContain("text-primary");
      expect(badge.className).not.toContain("emerald-");
      const dot = badge.querySelector("span");
      expect(dot?.className).toContain("bg-primary");
      expect(dot?.className).not.toContain("emerald-");
    }

    fireEvent.click(syncButton);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledTimes(1);
    });

    expect(triggerSpy).toHaveBeenCalledTimes(1);
    expect(syncEngine.getState().status).toBe("offline");
    expect(mockToast).toHaveBeenCalledWith({
      variant: "destructive",
      title: en.settings.syncOfflineTitle,
      description: en.settings.syncOfflineDesc,
    });
  });

  it("shows sync started toast on click, then shows completion toast only after sync resolves", async () => {
    let resolveSync!: (result: SyncExecutionResult) => void;
    const syncPromise = new Promise<SyncExecutionResult>((resolve) => {
      resolveSync = resolve;
    });

    vi.spyOn(syncEngine, "triggerFullSync").mockReturnValue(syncPromise);

    renderStorageSettings();

    const syncButton = await screen.findByRole("button", { name: en.settings.syncNow });

    const connectedBadges = screen.getAllByText(en.settings.connected);
    expect(connectedBadges.length).toBeGreaterThanOrEqual(2);
    for (const badge of connectedBadges) {
      expect(badge.className).toContain("bg-primary/10");
      expect(badge.className).toContain("text-primary");
      expect(badge.className).not.toContain("emerald-");
      const dot = badge.querySelector("span");
      expect(dot?.className).toContain("bg-primary");
      expect(dot?.className).not.toContain("emerald-");
    }

    fireEvent.click(syncButton);

    // Immediately upon click, only the "started" toast should be displayed (not "complete")
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenNthCalledWith(1, {
      title: en.settings.syncStartedTitle,
      description: en.settings.syncStartedDesc,
    });

    // Finish syncing
    resolveSync({ status: "synced" });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledTimes(2);
    });

    expect(mockToast).toHaveBeenNthCalledWith(2, {
      title: en.settings.syncSuccessTitle,
      description: en.settings.syncSuccessDesc,
    });
  });

  it("shows sync started toast then failure toast when sync returns error", async () => {
    let resolveSync!: (result: SyncExecutionResult) => void;
    const syncPromise = new Promise<SyncExecutionResult>((resolve) => {
      resolveSync = resolve;
    });

    vi.spyOn(syncEngine, "triggerFullSync").mockReturnValue(syncPromise);

    renderStorageSettings();

    const syncButton = await screen.findByRole("button", { name: en.settings.syncNow });

    const connectedBadges = screen.getAllByText(en.settings.connected);
    expect(connectedBadges.length).toBeGreaterThanOrEqual(2);
    for (const badge of connectedBadges) {
      expect(badge.className).toContain("bg-primary/10");
      expect(badge.className).toContain("text-primary");
      expect(badge.className).not.toContain("emerald-");
      const dot = badge.querySelector("span");
      expect(dot?.className).toContain("bg-primary");
      expect(dot?.className).not.toContain("emerald-");
    }

    fireEvent.click(syncButton);

    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenNthCalledWith(1, {
      title: en.settings.syncStartedTitle,
      description: en.settings.syncStartedDesc,
    });

    resolveSync({ status: "error", errorMessage: "Network down" });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledTimes(2);
    });

    expect(mockToast).toHaveBeenNthCalledWith(2, {
      variant: "destructive",
      title: en.settings.syncFailedTitle,
      description: en.settings.syncFailedDesc,
    });
  });

  it("shows sync started toast then offline toast when connection drops mid-sync", async () => {
    let resolveSync!: (result: SyncExecutionResult) => void;
    const syncPromise = new Promise<SyncExecutionResult>((resolve) => {
      resolveSync = resolve;
    });

    vi.spyOn(syncEngine, "triggerFullSync").mockReturnValue(syncPromise);

    renderStorageSettings();

    const syncButton = await screen.findByRole("button", { name: en.settings.syncNow });

    const connectedBadges = screen.getAllByText(en.settings.connected);
    expect(connectedBadges.length).toBeGreaterThanOrEqual(2);
    for (const badge of connectedBadges) {
      expect(badge.className).toContain("bg-primary/10");
      expect(badge.className).toContain("text-primary");
      expect(badge.className).not.toContain("emerald-");
      const dot = badge.querySelector("span");
      expect(dot?.className).toContain("bg-primary");
      expect(dot?.className).not.toContain("emerald-");
    }

    fireEvent.click(syncButton);

    expect(mockToast).toHaveBeenCalledTimes(1);

    resolveSync({ status: "offline" });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledTimes(2);
    });

    expect(mockToast).toHaveBeenNthCalledWith(2, {
      variant: "destructive",
      title: en.settings.syncOfflineTitle,
      description: en.settings.syncOfflineDesc,
    });
  });
});
