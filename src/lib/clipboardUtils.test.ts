import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  copyToClipboard,
  readTextFromClipboard,
  readHtmlFromClipboard,
  readImageFromClipboard,
  extractClipboardImagesFromPasteEvent,
  isImageFileLike,
  isStandaloneLocalImagePath,
} from "./clipboardUtils";

describe("copyToClipboard", () => {
  const originalNavigator = global.navigator;
  const originalElectronAPI = (global.window as any)?.electronAPI;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalElectronAPI !== undefined) {
      (global.window as any).electronAPI = originalElectronAPI;
    } else {
      delete (global.window as any).electronAPI;
    }
  });

  it("returns false for null or undefined", async () => {
    expect(await copyToClipboard(null as unknown as string)).toBe(false);
    expect(await copyToClipboard(undefined as unknown as string)).toBe(false);
  });

  it("uses electronAPI.writeClipboardText when available", async () => {
    const writeClipboardText = vi.fn().mockResolvedValue(true);
    (global.window as any).electronAPI = { writeClipboardText };

    const result = await copyToClipboard("hello/path/note.md");
    expect(result).toBe(true);
    expect(writeClipboardText).toHaveBeenCalledWith("hello/path/note.md");
  });

  it("falls back to navigator.clipboard.writeText if electronAPI is not present", async () => {
    delete (global.window as any).electronAPI;
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText },
    });

    const result = await copyToClipboard("sub/test.txt");
    expect(result).toBe(true);
    expect(writeText).toHaveBeenCalledWith("sub/test.txt");
  });

  it("falls back to document.execCommand if navigator.clipboard throws", async () => {
    delete (global.window as any).electronAPI;
    const writeText = vi.fn().mockRejectedValue(new Error("Document not focused"));
    Object.assign(navigator, {
      clipboard: { writeText },
    });
    const execCommand = vi.fn().mockReturnValue(true);
    document.execCommand = execCommand;

    const result = await copyToClipboard("folder/path");
    expect(result).toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
  });
});

describe("readTextFromClipboard", () => {
  const originalElectronAPI = window.electronAPI;
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalElectronAPI !== undefined) {
      window.electronAPI = originalElectronAPI;
    } else {
      delete window.electronAPI;
    }
    Object.defineProperty(navigator, "clipboard", {
      value: originalClipboard,
      configurable: true,
    });
  });

  it("uses electronAPI.readClipboardText even when navigator.clipboard.readText denies permission", async () => {
    const readClipboardText = vi.fn().mockResolvedValue("Hello from Electron\nLine 2");
    window.electronAPI = { readClipboardText };
    const readText = vi.fn().mockRejectedValue(new DOMException("Read permission denied", "NotAllowedError"));
    Object.defineProperty(navigator, "clipboard", {
      value: { readText },
      configurable: true,
    });

    const result = await readTextFromClipboard();
    expect(result).toBe("Hello from Electron\nLine 2");
    expect(readClipboardText).toHaveBeenCalledTimes(1);
    expect(readText).not.toHaveBeenCalled();
  });

  it("falls back to navigator.clipboard.readText when electronAPI is unavailable", async () => {
    delete window.electronAPI;
    const readText = vi.fn().mockResolvedValue("Web clipboard text");
    Object.defineProperty(navigator, "clipboard", {
      value: { readText },
      configurable: true,
    });

    const result = await readTextFromClipboard();
    expect(result).toBe("Web clipboard text");
    expect(readText).toHaveBeenCalledTimes(1);
  });

  it("falls back to navigator.clipboard.read() when readText throws", async () => {
    delete window.electronAPI;
    const readText = vi.fn().mockRejectedValue(new Error("readText denied"));
    const read = vi.fn().mockResolvedValue([
      {
        types: ["text/plain"],
        getType: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue("From clipboard.read()"),
        }),
      },
    ]);
    Object.defineProperty(navigator, "clipboard", {
      value: { readText, read },
      configurable: true,
    });

    const result = await readTextFromClipboard();
    expect(result).toBe("From clipboard.read()");
  });

  it("returns empty string when all clipboard read mechanisms fail", async () => {
    window.electronAPI = {
      readClipboardText: vi.fn().mockRejectedValue(new Error("IPC error")),
    };
    Object.defineProperty(navigator, "clipboard", {
      value: {
        readText: vi.fn().mockRejectedValue(new Error("denied")),
        read: vi.fn().mockRejectedValue(new Error("denied")),
      },
      configurable: true,
    });

    const result = await readTextFromClipboard();
    expect(result).toBe("");
  });
});

describe("readHtmlFromClipboard", () => {
  const originalElectronAPI = window.electronAPI;
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalElectronAPI !== undefined) {
      window.electronAPI = originalElectronAPI;
    } else {
      delete window.electronAPI;
    }
    Object.defineProperty(navigator, "clipboard", {
      value: originalClipboard,
      configurable: true,
    });
  });

  it("uses electronAPI.readClipboardHtml when available", async () => {
    const readClipboardHtml = vi.fn().mockResolvedValue("<p><strong>Bold</strong> text</p>");
    window.electronAPI = { readClipboardHtml };

    const result = await readHtmlFromClipboard();
    expect(result).toBe("<p><strong>Bold</strong> text</p>");
    expect(readClipboardHtml).toHaveBeenCalledTimes(1);
  });

  it("falls back to navigator.clipboard.read() for text/html when electronAPI is unavailable", async () => {
    delete window.electronAPI;
    const read = vi.fn().mockResolvedValue([
      {
        types: ["text/plain", "text/html"],
        getType: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue("<p><em>Formatted</em></p>"),
        }),
      },
    ]);
    Object.defineProperty(navigator, "clipboard", {
      value: { read },
      configurable: true,
    });

    const result = await readHtmlFromClipboard();
    expect(result).toBe("<p><em>Formatted</em></p>");
  });

  it("returns empty string when clipboard has no HTML", async () => {
    window.electronAPI = { readClipboardHtml: vi.fn().mockResolvedValue("") };
    Object.defineProperty(navigator, "clipboard", {
      value: {
        read: vi.fn().mockResolvedValue([
          {
            types: ["text/plain"],
            getType: vi.fn(),
          },
        ]),
      },
      configurable: true,
    });

    const result = await readHtmlFromClipboard();
    expect(result).toBe("");
  });
});

const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("extractClipboardImagesFromPasteEvent & readImageFromClipboard", () => {
  const originalElectronAPI = window.electronAPI;
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    vi.restoreAllMocks();
    delete window.electronAPI;
  });

  afterEach(() => {
    if (originalElectronAPI !== undefined) {
      window.electronAPI = originalElectronAPI;
    } else {
      delete window.electronAPI;
    }
    Object.defineProperty(navigator, "clipboard", {
      value: originalClipboard,
      configurable: true,
    });
  });

  it("extracts image files from clipboardData.files without duplicating clipboardData.items", () => {
    const file1 = new File([new Uint8Array([1, 2, 3])], "screenshot.png", { type: "image/png" });
    const file2 = new File([new Uint8Array([4, 5, 6])], "diagram.jpg", { type: "image/jpeg" });

    const clipboardData = {
      getData: () => "",
      files: [file1, file2],
      items: [
        { kind: "file", type: "image/png", getAsFile: () => file1 },
        { kind: "file", type: "image/jpeg", getAsFile: () => file2 },
      ],
    } as unknown as DataTransfer;

    const result = extractClipboardImagesFromPasteEvent(clipboardData);
    expect(result.files).toHaveLength(2);
    expect(result.files[0].name).toBe("screenshot.png");
    expect(result.files[1].name).toBe("diagram.jpg");
    expect(result.dataUrls).toHaveLength(0);
    expect(result.shouldCheckAsyncElectron).toBe(false);
  });

  it("extracts screenshot from clipboardData.items when files is empty", () => {
    const shot = new File([new Uint8Array([1, 2])], "image.png", { type: "image/png" });
    const clipboardData = {
      getData: () => "",
      files: [],
      items: [{ kind: "file", type: "image/png", getAsFile: () => shot }],
    } as unknown as DataTransfer;

    const result = extractClipboardImagesFromPasteEvent(clipboardData);
    expect(result.files).toHaveLength(1);
    expect(result.files[0]).toBe(shot);
  });

  it("prefers normal text paste when clipboard has substantive text alongside a bitmap preview (Excel/Word)", () => {
    const bitmap = new File([new Uint8Array([1, 2])], "image.png", { type: "image/png" });
    const clipboardData = {
      getData: (type: string) =>
        type === "text/plain"
          ? "Name\tScore\nAlice\t98"
          : type === "text/html"
            ? "<table><tr><td>Name</td><td>Score</td></tr></table>"
            : "",
      files: [],
      items: [{ kind: "file", type: "image/png", getAsFile: () => bitmap }],
    } as unknown as DataTransfer;

    const result = extractClipboardImagesFromPasteEvent(clipboardData);
    expect(result.files).toHaveLength(0);
    expect(result.dataUrls).toHaveLength(0);
    expect(result.shouldCheckAsyncElectron).toBe(false);
  });

  it("still treats macOS Finder filename text or standalone HTML <img> copies as image pastes", () => {
    const finderFile = new File([new Uint8Array([1, 2])], "chart.png", { type: "image/png" });
    const finderData = {
      getData: (type: string) => (type === "text/plain" ? "chart.png" : ""),
      files: [finderFile],
      items: [],
    } as unknown as DataTransfer;

    expect(extractClipboardImagesFromPasteEvent(finderData).files).toHaveLength(1);

    const htmlOnlyImgData = {
      getData: (type: string) =>
        type === "text/plain"
          ? "https://example.com/photo.png"
          : type === "text/html"
            ? `<!--StartFragment--><img src="${SAMPLE_PNG_DATA_URL}" alt="photo" /><!--EndFragment-->`
            : "",
      files: [],
      items: [],
    } as unknown as DataTransfer;

    const htmlRes = extractClipboardImagesFromPasteEvent(htmlOnlyImgData);
    expect(htmlRes.dataUrls).toHaveLength(1);
    expect(htmlRes.dataUrls[0].dataUrl).toBe(SAMPLE_PNG_DATA_URL);
  });

  it("falls back to Electron readClipboardImageSync and signals async Electron read when needed", () => {
    window.electronAPI = {
      readClipboardImageSync: vi.fn().mockReturnValue({
        hasImage: true,
        dataUrl: SAMPLE_PNG_DATA_URL,
        fileName: "explorer-photo.png",
      }),
    };

    const emptyData = {
      getData: () => "",
      files: [],
      items: [],
    } as unknown as DataTransfer;

    const syncRes = extractClipboardImagesFromPasteEvent(emptyData);
    expect(syncRes.dataUrls).toHaveLength(1);
    expect(syncRes.dataUrls[0]).toMatchObject({
      dataUrl: SAMPLE_PNG_DATA_URL,
      fileName: "explorer-photo.png",
      mimeType: "image/png",
    });

    window.electronAPI = {
      readClipboardImage: vi.fn().mockResolvedValue({
        hasImage: true,
        dataUrl: SAMPLE_PNG_DATA_URL,
      }),
    };

    const asyncHint = extractClipboardImagesFromPasteEvent(emptyData);
    expect(asyncHint.shouldCheckAsyncElectron).toBe(true);
  });

  it("readImageFromClipboard resolves from Electron or Web Clipboard API", async () => {
    window.electronAPI = {
      readClipboardImage: vi.fn().mockResolvedValue({
        hasImage: true,
        dataUrl: SAMPLE_PNG_DATA_URL,
        fileName: "snip.png",
      }),
    };

    const electronImg = await readImageFromClipboard();
    expect(electronImg).toMatchObject({
      dataUrl: SAMPLE_PNG_DATA_URL,
      fileName: "snip.png",
      mimeType: "image/png",
    });

    delete window.electronAPI;
    const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        read: vi.fn().mockResolvedValue([
          {
            types: ["image/png"],
            getType: vi.fn().mockResolvedValue(pngBlob),
          },
        ]),
      },
      configurable: true,
    });

    const webImg = await readImageFromClipboard();
    expect(webImg?.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(webImg?.mimeType).toBe("image/png");
  });

  it("identifies image file-like objects and standalone local image paths", () => {
    expect(isImageFileLike({ name: "photo.webp", type: "" })).toBe(true);
    expect(isImageFileLike({ name: "notes.md", type: "text/markdown" })).toBe(false);
    expect(isStandaloneLocalImagePath("C:\\Users\\demo\\Pictures\\capture.png")).toBe(true);
    expect(isStandaloneLocalImagePath("Hello world")).toBe(false);
  });
});
