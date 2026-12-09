/**
 * Cross-platform clipboard text copying utility for Electron and Browser environments.
 * Ensures clipboard write succeeds reliably even when document is not focused or inside context menus.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (text === undefined || text === null) return false;

  // 1. Try Electron native clipboard API first (immune to window/document focus requirements in Electron)
  try {
    const electronAPI = (window as unknown as { electronAPI?: { writeClipboardText?: (t: string) => Promise<boolean> } })?.electronAPI;
    if (electronAPI?.writeClipboardText) {
      const res = await electronAPI.writeClipboardText(text);
      if (res !== false) {
        return true;
      }
    }
  } catch (err) {
    console.warn("Electron native writeClipboardText failed, falling back to web clipboard:", err);
  }

  // 2. Try standard Async Clipboard API
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      console.warn("navigator.clipboard.writeText failed, falling back to execCommand:", err);
    }
  }

  // 3. Fallback using invisible textarea + document.execCommand('copy')
  if (typeof document !== "undefined") {
    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.left = "-9999px";
      textArea.style.top = "-9999px";
      textArea.style.opacity = "0";
      textArea.setAttribute("readonly", "");
      document.body.appendChild(textArea);
      try {
        textArea.focus();
        textArea.select();
        const success = document.execCommand("copy");
        if (success) {
          return true;
        }
      } finally {
        document.body.removeChild(textArea);
      }
    } catch (fallbackErr) {
      console.warn("document.execCommand('copy') failed:", fallbackErr);
    }
  }

  return false;
}

/**
 * Cross-platform clipboard text reading utility for Electron and Browser environments.
 * Prefers Electron native IPC so paste actions work reliably inside context menus
 * even when Chromium denies the web `clipboard-read` permission.
 */
export async function readTextFromClipboard(): Promise<string> {
  // 1. Try Electron native clipboard API first
  if (typeof window !== "undefined") {
    try {
      const electronAPI = window.electronAPI;
      if (electronAPI?.readClipboardText) {
        const res = await electronAPI.readClipboardText();
        if (typeof res === "string" && res.length > 0) {
          return res;
        }
      }
    } catch (err) {
      console.warn("Electron native readClipboardText failed, falling back to web clipboard:", err);
    }
  }

  // 2. Try standard Async Clipboard API readText()
  if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
    try {
      const text = await navigator.clipboard.readText();
      if (typeof text === "string" && text.length > 0) {
        return text;
      }
    } catch (err) {
      console.warn("navigator.clipboard.readText failed, trying clipboard.read():", err);
    }
  }

  // 3. Fallback to Async Clipboard API read() for text/plain items
  if (typeof navigator !== "undefined" && navigator.clipboard?.read) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.includes("text/plain")) {
          const blob = await item.getType("text/plain");
          const text = await blob.text();
          if (text.length > 0) {
            return text;
          }
        }
      }
    } catch {
      // clipboard read permission denied or unsupported
    }
  }

  return "";
}

/**
 * Cross-platform clipboard HTML reading utility for Electron and Browser environments.
 * Returns the clipboard's `text/html` payload when available so rich-text paste actions
 * preserve formatting consistently with native Ctrl+V.
 */
export async function readHtmlFromClipboard(): Promise<string> {
  // 1. Try Electron native clipboard API first
  if (typeof window !== "undefined") {
    try {
      const electronAPI = window.electronAPI;
      if (electronAPI?.readClipboardHtml) {
        const res = await electronAPI.readClipboardHtml();
        if (typeof res === "string" && res.trim().length > 0) {
          return res;
        }
      }
    } catch (err) {
      console.warn("Electron native readClipboardHtml failed, falling back to web clipboard:", err);
    }
  }

  // 2. Try Async Clipboard API read() for text/html items
  if (typeof navigator !== "undefined" && navigator.clipboard?.read) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.includes("text/html")) {
          const blob = await item.getType("text/html");
          const html = await blob.text();
          if (html.trim().length > 0) {
            return html;
          }
        }
      }
    } catch {
      // clipboard read permission denied or unsupported
    }
  }

  return "";
}
