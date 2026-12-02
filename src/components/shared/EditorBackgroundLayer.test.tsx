import { describe, it, expect, beforeEach, vi } from "vitest";
import { render } from "@testing-library/react";
import { EditorBackgroundLayer } from "./EditorBackgroundLayer";
import { DEFAULT_SETTINGS, normalizeSettings, type AppSettings } from "@/hooks/useAppSettings";
import {
  saveEditorBackgroundImage,
  clearEditorBackgroundImage,
  resolveWorkspaceImageBlob,
  EDITOR_BACKGROUND_CHANGED_EVENT,
  MAX_EDITOR_BACKGROUND_BYTES,
  __resetEditorBackgroundStoreForTests,
} from "@/lib/editorBackgroundStore";
import { buildSettingsSearchCatalog, searchSettingsCatalog } from "@/lib/settingsSearch";

describe("EditorBackgroundLayer & Editor Background Settings", () => {
  beforeEach(() => {
    __resetEditorBackgroundStoreForTests();
  });

  it("normalizes editor background settings with safe bounds and defaults", () => {
    const defaults = normalizeSettings({});
    expect(defaults.editorBackgroundEnabled).toBe(false);
    expect(defaults.editorBackgroundImage).toBe("");
    expect(defaults.editorBackgroundOpacity).toBe(25);
    expect(defaults.editorBackgroundBlur).toBe(0);
    expect(defaults.editorBackgroundFit).toBe("cover");
    expect(defaults.editorBackgroundPosition).toBe("center");

    const clamped = normalizeSettings({
      editorBackgroundEnabled: true,
      editorBackgroundImage: "custom:123",
      editorBackgroundOpacity: 250,
      editorBackgroundBlur: 99,
      editorBackgroundFit: "tile",
      editorBackgroundPosition: "top",
    });
    expect(clamped.editorBackgroundEnabled).toBe(true);
    expect(clamped.editorBackgroundImage).toBe("custom:123");
    expect(clamped.editorBackgroundOpacity).toBe(100);
    expect(clamped.editorBackgroundBlur).toBe(24);
    expect(clamped.editorBackgroundFit).toBe("tile");
    expect(clamped.editorBackgroundPosition).toBe("top");

    const clampedLow = normalizeSettings({
      editorBackgroundOpacity: -10,
      editorBackgroundBlur: -5,
      editorBackgroundFit: "invalid" as unknown as AppSettings["editorBackgroundFit"],
      editorBackgroundPosition: "invalid" as unknown as AppSettings["editorBackgroundPosition"],
    });
    expect(clampedLow.editorBackgroundOpacity).toBe(5);
    expect(clampedLow.editorBackgroundBlur).toBe(0);
    expect(clampedLow.editorBackgroundFit).toBe("cover");
    expect(clampedLow.editorBackgroundPosition).toBe("center");
  });

  it("renders nothing when disabled or when no image URL is provided", () => {
    const { container: c1 } = render(
      <EditorBackgroundLayer enabledOverride={false} imageUrlOverride="blob:test-bg" />
    );
    expect(c1.querySelector('[data-editor-background-layer="true"]')).toBeNull();

    const { container: c2 } = render(
      <EditorBackgroundLayer enabledOverride={true} imageUrlOverride={null} />
    );
    expect(c2.querySelector('[data-editor-background-layer="true"]')).toBeNull();
  });

  it("renders background layer with cover, opacity, blur, and scale when enabled", () => {
    const { container } = render(
      <EditorBackgroundLayer
        enabledOverride={true}
        imageUrlOverride="blob:mock-wallpaper"
        opacityOverride={40}
        blurOverride={8}
        fitOverride="cover"
        positionOverride="top"
      />
    );

    const layer = container.querySelector('[data-editor-background-layer="true"]');
    const imgDiv = container.querySelector('[data-editor-background-image="true"]') as HTMLElement | null;

    expect(layer).not.toBeNull();
    expect(layer?.getAttribute("aria-hidden")).toBe("true");
    expect(imgDiv).not.toBeNull();
    expect(imgDiv?.style.backgroundImage).toContain("blob:mock-wallpaper");
    expect(imgDiv?.style.backgroundSize).toBe("cover");
    expect(imgDiv?.style.backgroundRepeat).toBe("no-repeat");
    expect(imgDiv?.style.backgroundPosition).toBe("center top");
    expect(imgDiv?.style.opacity).toBe("0.4");
    expect(imgDiv?.style.filter).toBe("blur(8px)");
    expect(imgDiv?.style.transform).toBe("scale(1.06)");
  });

  it("renders tile mode with repeat and auto sizing without scale distortion", () => {
    const { container } = render(
      <EditorBackgroundLayer
        enabledOverride={true}
        imageUrlOverride="blob:mock-pattern"
        opacityOverride={30}
        blurOverride={4}
        fitOverride="tile"
        positionOverride="bottom"
      />
    );

    const imgDiv = container.querySelector('[data-editor-background-image="true"]') as HTMLElement | null;
    expect(imgDiv?.style.backgroundSize).toBe("auto");
    expect(imgDiv?.style.backgroundRepeat).toBe("repeat");
    expect(imgDiv?.style.backgroundPosition).toBe("center bottom");
    expect(imgDiv?.style.transform).toBe("");
  });

  it("rejects unsupported file formats and oversized files in editorBackgroundStore", async () => {
    const badFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    await expect(saveEditorBackgroundImage(badFile)).rejects.toThrow("UNSUPPORTED_IMAGE_FORMAT");

    const hugeBlob = new Blob([new Uint8Array(16)], { type: "image/png" });
    Object.defineProperty(hugeBlob, "size", { value: MAX_EDITOR_BACKGROUND_BYTES + 1 });
    await expect(saveEditorBackgroundImage(hugeBlob, "huge.png")).rejects.toThrow("IMAGE_TOO_LARGE");
  });

  it("saves, dispatches change event, and clears editor background image", async () => {
    const createUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:saved-bg");
    const revokeUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const onChanged = vi.fn();
    window.addEventListener(EDITOR_BACKGROUND_CHANGED_EVENT, onChanged);

    try {
      const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
      const result = await saveEditorBackgroundImage(pngBlob, "desk.png");

      expect(result.token).toMatch(/^custom:\d+$/);
      expect(result.meta.fileName).toBe("desk.png");
      expect(result.meta.mimeType).toBe("image/png");
      expect(result.url).toBe("blob:saved-bg");
      expect(onChanged).toHaveBeenCalledTimes(1);

      await clearEditorBackgroundImage();
      expect(onChanged).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener(EDITOR_BACKGROUND_CHANGED_EVENT, onChanged);
      createUrlSpy.mockRestore();
      revokeUrlSpy.mockRestore();
    }
  });

  it("keeps the same live blob URL across multiple subscribers without premature revocation", async () => {
    let urlCounter = 0;
    const createUrlSpy = vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:live-${++urlCounter}`);
    const revokeUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    try {
      const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
      const saved = await saveEditorBackgroundImage(pngBlob, "preview.png");

      expect(saved.url).toBe("blob:live-1");
      // Immediate revoke must NOT have happened for the active URL
      expect(revokeUrlSpy).not.toHaveBeenCalledWith("blob:live-1");
      expect(createUrlSpy).toHaveBeenCalledTimes(1);
    } finally {
      createUrlSpy.mockRestore();
      revokeUrlSpy.mockRestore();
    }
  });

  it("resolves workspace image from data URL and Electron disk even when fetch(blob:) fails", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    const prevElectronAPI = window.electronAPI;

    try {
      // 1. Direct data: URL decoding without fetch
      const fromDataUrl = await resolveWorkspaceImageBlob({
        fileName: "sky.png",
        blobUrl: "data:image/png;base64,iVBORw0KGgo=",
      });
      expect(fromDataUrl).not.toBeNull();
      expect(fromDataUrl?.type).toBe("image/png");
      expect(fromDataUrl?.size).toBeGreaterThan(0);
      expect(fetchSpy).not.toHaveBeenCalled();

      // 2. Electron workspace native disk read when blobUrl cannot be fetched (file:// origin)
      window.electronAPI = {
        getSavedWorkspace: vi.fn().mockResolvedValue({ folderPath: "C:/Vault", folderName: "Vault" }),
        readFileBase64: vi.fn().mockResolvedValue("iVBORw0KGgo="),
      };

      const fromElectron = await resolveWorkspaceImageBlob({
        fileName: "wallpaper.webp",
        folderPath: "attachments",
        relativePath: "attachments/wallpaper.webp",
        blobUrl: "blob:file:///unreachable-blob-id",
      });
      expect(fromElectron).not.toBeNull();
      expect(fromElectron?.type).toBe("image/webp");
      expect(window.electronAPI.readFileBase64).toHaveBeenCalledWith("C:/Vault/attachments/wallpaper.webp");
    } finally {
      window.electronAPI = prevElectronAPI;
      fetchSpy.mockRestore();
    }
  });

  it("exposes editor background in Settings search catalog (EN and TH)", () => {
    const enCatalog = buildSettingsSearchCatalog({ language: "en", settings: DEFAULT_SETTINGS });
    const enRes = searchSettingsCatalog(enCatalog, "wallpaper");
    expect(enRes.orderedMatches.some((m) => m.item.id === "appearance-editor-background")).toBe(true);

    const thCatalog = buildSettingsSearchCatalog({ language: "th", settings: DEFAULT_SETTINGS });
    const thRes = searchSettingsCatalog(thCatalog, "รูปพื้นหลัง");
    expect(thRes.orderedMatches.some((m) => m.item.id === "appearance-editor-background")).toBe(true);
  });
});
