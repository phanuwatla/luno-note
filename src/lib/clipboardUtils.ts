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

export interface ClipboardImagePayload {
  dataUrl: string;
  fileName?: string;
  mimeType?: string;
}

const IMAGE_FILE_EXTENSION_RE = /\.(png|jpe?g|gif|webp|bmp|svg|ico|tiff?|avif|heic|heif)$/i;
const STANDALONE_LOCAL_IMAGE_PATH_RE =
  /^(?:[a-zA-Z]:[\\/]|\\\\|file:\/\/|\/)[^\r\n]+\.(png|jpe?g|gif|webp|bmp|svg|ico|tiff?|avif|heic|heif)$/i;
const VALID_IMAGE_DATA_URL_RE = /^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+$/i;

/**
 * Checks whether a File-like object represents an image by MIME type or filename extension.
 */
export function isImageFileLike(file: { name?: string; type?: string } | null | undefined): boolean {
  if (!file) return false;
  if (typeof file.type === "string" && file.type.toLowerCase().startsWith("image/")) {
    return true;
  }
  return typeof file.name === "string" && IMAGE_FILE_EXTENSION_RE.test(file.name.trim());
}

/**
 * Infers an image MIME type from a filename extension when `file.type` is empty or generic.
 */
export function inferImageMimeType(fileName?: string, fallbackMime = "image/png"): string {
  const cleanName = (fileName || "").trim().toLowerCase();
  if (cleanName.endsWith(".jpg") || cleanName.endsWith(".jpeg")) return "image/jpeg";
  if (cleanName.endsWith(".png")) return "image/png";
  if (cleanName.endsWith(".webp")) return "image/webp";
  if (cleanName.endsWith(".gif")) return "image/gif";
  if (cleanName.endsWith(".bmp")) return "image/bmp";
  if (cleanName.endsWith(".svg")) return "image/svg+xml";
  if (cleanName.endsWith(".avif")) return "image/avif";
  if (cleanName.endsWith(".ico")) return "image/x-icon";
  if (cleanName.endsWith(".tif") || cleanName.endsWith(".tiff")) return "image/tiff";
  if (cleanName.endsWith(".heic")) return "image/heic";
  if (cleanName.endsWith(".heif")) return "image/heif";
  return fallbackMime;
}

/**
 * Returns true if the string is a single-line local image file path (e.g. copied from File Explorer).
 */
export function isStandaloneLocalImagePath(text: string): boolean {
  const trimmed = (text || "").trim();
  if (!trimmed || trimmed.includes("\n") || trimmed.includes("\r")) return false;
  const unquoted = trimmed.replace(/^["']|["']$/g, "");
  return STANDALONE_LOCAL_IMAGE_PATH_RE.test(unquoted);
}

/**
 * Returns true when an HTML clipboard fragment contains an `<img>` element with no surrounding text.
 */
function isStandaloneHtmlImageOnly(html: string): boolean {
  if (!html || !/<img[\s>]/i.test(html)) return false;
  const withoutMeta = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<head[\s\S]*?<\/head>/gi, "");
  const visibleText = withoutMeta
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .trim();
  return visibleText.length === 0;
}

/**
 * Decides whether a paste event carrying both text and a bitmap preview (such as copying
 * cells from Excel or rich text from Word) should paste as normal text instead of an image.
 */
export function shouldPreferClipboardTextOverImage(
  plainText: string,
  html: string,
  imageFiles: File[] = [],
): boolean {
  const trimmedText = (plainText || "").trim();
  if (!trimmedText) return false;
  if (isStandaloneLocalImagePath(trimmedText)) return false;
  if (
    imageFiles.length > 0 &&
    imageFiles.some((f) => Boolean(f.name && f.name.trim() === trimmedText))
  ) {
    return false;
  }
  if (isStandaloneHtmlImageOnly(html)) return false;
  return true;
}

export interface ExtractedClipboardPasteImages {
  files: File[];
  dataUrls: ClipboardImagePayload[];
  shouldCheckAsyncElectron: boolean;
}

/**
 * Extracts pasted image files or data URLs from a DOM `paste` event's `clipboardData`
 * (and Electron's synchronous native clipboard fallback) without hijacking normal text pastes.
 */
export function extractClipboardImagesFromPasteEvent(
  clipboardData: DataTransfer | null | undefined,
): ExtractedClipboardPasteImages {
  const emptyResult: ExtractedClipboardPasteImages = {
    files: [],
    dataUrls: [],
    shouldCheckAsyncElectron: false,
  };

  let plainText = "";
  let html = "";
  const collectedFiles: File[] = [];

  if (clipboardData) {
    try {
      plainText = clipboardData.getData("text/plain") || "";
    } catch {
      plainText = "";
    }
    try {
      html = clipboardData.getData("text/html") || "";
    } catch {
      html = "";
    }

    // 1. Collect image File objects from clipboardData.files (preserves multiple files & original names)
    const dtFiles = clipboardData.files;
    if (dtFiles && dtFiles.length > 0) {
      for (let i = 0; i < dtFiles.length; i++) {
        const file = dtFiles[i];
        if (file && isImageFileLike(file)) {
          collectedFiles.push(file);
        }
      }
    }

    // 2. Only inspect clipboardData.items when files yielded nothing (prevents Chromium duplicate reads)
    if (collectedFiles.length === 0) {
      const dtItems = clipboardData.items;
      if (dtItems && dtItems.length > 0) {
        for (let i = 0; i < dtItems.length; i++) {
          const item = dtItems[i];
          if (item && (item.kind === "file" || (item.type && item.type.toLowerCase().startsWith("image/")))) {
            const file = item.getAsFile?.();
            if (file && isImageFileLike(file)) {
              collectedFiles.push(file);
            }
          }
        }
      }
    }
  }

  // Respect substantive text pastes (e.g. Excel cells or Word paragraphs that also include a bitmap preview)
  if (shouldPreferClipboardTextOverImage(plainText, html, collectedFiles)) {
    return emptyResult;
  }

  if (collectedFiles.length > 0) {
    return {
      files: collectedFiles,
      dataUrls: [],
      shouldCheckAsyncElectron: false,
    };
  }

  // 3. Check standalone <img src="data:image/..."> inside HTML clipboard fragments
  if (html && isStandaloneHtmlImageOnly(html)) {
    const imgMatch = html.match(/<img[^>]+src=["']([^"']+)["']/i);
    const src = imgMatch?.[1]?.trim() || "";
    if (VALID_IMAGE_DATA_URL_RE.test(src)) {
      const mimeMatch = src.match(/^data:([^;]+);base64,/i);
      return {
        files: [],
        dataUrls: [{ dataUrl: src, mimeType: mimeMatch?.[1] || "image/png" }],
        shouldCheckAsyncElectron: false,
      };
    }
  }

  // 4. Electron synchronous native clipboard check (Windows Snipping Tool, Explorer FileNameW, etc.)
  const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (electronAPI?.readClipboardImageSync) {
    try {
      const clip = electronAPI.readClipboardImageSync();
      if (clip?.hasImage && clip.dataUrl && VALID_IMAGE_DATA_URL_RE.test(clip.dataUrl.trim())) {
        const trimmedUrl = clip.dataUrl.trim();
        const mimeMatch = trimmedUrl.match(/^data:([^;]+);base64,/i);
        return {
          files: [],
          dataUrls: [
            {
              dataUrl: trimmedUrl,
              fileName: clip.fileName,
              mimeType: mimeMatch?.[1] || inferImageMimeType(clip.fileName),
            },
          ],
          shouldCheckAsyncElectron: false,
        };
      }
    } catch (err) {
      console.warn("readClipboardImageSync error:", err);
    }
  }

  // 5. Signal async Electron clipboard fallback when no plain text is present
  if (!plainText.trim() && electronAPI?.readClipboardImage) {
    return {
      files: [],
      dataUrls: [],
      shouldCheckAsyncElectron: true,
    };
  }

  return emptyResult;
}

/**
 * Cross-platform clipboard image reading utility for Electron and Browser environments
 * (used by programmatic Paste actions such as context menus).
 */
export async function readImageFromClipboard(): Promise<ClipboardImagePayload | null> {
  if (typeof window !== "undefined") {
    const electronAPI = window.electronAPI;
    if (electronAPI?.readClipboardImageSync) {
      try {
        const clip = electronAPI.readClipboardImageSync();
        if (clip?.hasImage && clip.dataUrl && VALID_IMAGE_DATA_URL_RE.test(clip.dataUrl.trim())) {
          const trimmedUrl = clip.dataUrl.trim();
          const mimeMatch = trimmedUrl.match(/^data:([^;]+);base64,/i);
          return {
            dataUrl: trimmedUrl,
            fileName: clip.fileName,
            mimeType: mimeMatch?.[1] || inferImageMimeType(clip.fileName),
          };
        }
      } catch (err) {
        console.warn("Electron readClipboardImageSync failed:", err);
      }
    }

    if (electronAPI?.readClipboardImage) {
      try {
        const clip = await electronAPI.readClipboardImage();
        if (clip?.hasImage && clip.dataUrl && VALID_IMAGE_DATA_URL_RE.test(clip.dataUrl.trim())) {
          const trimmedUrl = clip.dataUrl.trim();
          const mimeMatch = trimmedUrl.match(/^data:([^;]+);base64,/i);
          return {
            dataUrl: trimmedUrl,
            fileName: clip.fileName,
            mimeType: mimeMatch?.[1] || inferImageMimeType(clip.fileName),
          };
        }
      } catch (err) {
        console.warn("Electron readClipboardImage failed:", err);
      }
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.read) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.toLowerCase().startsWith("image/"));
        if (imgType) {
          const blob = await item.getType(imgType);
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              if (typeof reader.result === "string") resolve(reader.result);
              else reject(new Error("Failed to read clipboard image blob"));
            };
            reader.onerror = () => reject(reader.error ?? new Error("FileReader error"));
            reader.readAsDataURL(blob);
          });
          if (VALID_IMAGE_DATA_URL_RE.test(dataUrl.trim())) {
            return {
              dataUrl: dataUrl.trim(),
              mimeType: imgType,
            };
          }
        }
      }
    } catch {
      // clipboard read permission denied or unsupported
    }
  }

  return null;
}
