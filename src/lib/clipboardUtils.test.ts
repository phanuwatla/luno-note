import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { copyToClipboard, readTextFromClipboard, readHtmlFromClipboard } from "./clipboardUtils";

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
