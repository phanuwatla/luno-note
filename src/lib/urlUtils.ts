/**
 * Utility functions for URL classification and external browser delegation.
 * High-risk developer/API-key portals (like Google AI Studio, Google Cloud Console,
 * and AI provider API key dashboards — plus Google auth URLs redirecting to them)
 * should be opened in the system default browser rather than an embedded webview.
 * Standard Google services (Google Search, YouTube, Google Drive, Docs, Gmail,
 * and their standard Google account sign-in flows) remain allowed in Luno Browser.
 */

const AUTH_REDIRECT_QUERY_KEYS = [
  "continue",
  "followup",
  "redirect_uri",
  "return_to",
  "next",
] as const;

function isSensitiveHostOrPath(host: string, pathname: string): boolean {
  // 1. Google AI Studio, Cloud Console & API key portals
  if (
    host === "aistudio.google.com" ||
    host === "makersuite.google.com" ||
    host === "console.cloud.google.com" ||
    host === "console.developers.google.com" ||
    (host.endsWith(".google.com") && pathname.includes("/app/apikey"))
  ) {
    return true;
  }

  // 2. AI Provider Console & API Key Portals
  if (
    host === "platform.openai.com" ||
    host === "console.anthropic.com" ||
    host === "console.groq.com" ||
    host === "openrouter.ai" ||
    (host === "huggingface.co" && pathname.includes("/settings/tokens"))
  ) {
    return true;
  }

  return false;
}

export function isSensitiveWebUrl(rawUrl: string, depth = 0): boolean {
  if (!rawUrl || depth > 2) return false;
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
      return false;
    }
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    if (isSensitiveHostOrPath(host, pathname)) {
      return true;
    }

    // If a Google auth/OAuth URL is explicitly redirecting to a sensitive AI/Cloud portal,
    // keep delegating it to the external system browser.
    if (
      host === "accounts.google.com" ||
      (host.endsWith(".google.com") &&
        (pathname.includes("/o/oauth2/") || pathname.includes("/gsi/")))
    ) {
      for (const key of AUTH_REDIRECT_QUERY_KEYS) {
        const target = parsed.searchParams.get(key);
        if (target && isSensitiveWebUrl(target, depth + 1)) {
          return true;
        }
      }
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Detects Google Accounts pages where Google blocks interactive sign-in inside
 * embedded Electron webviews (e.g., personal @gmail.com accounts hitting
 * /signin/rejected or error=disallowed_useragent), so Luno Browser can surface
 * a helpful one-click "Open in External Browser" notice.
 */
export function isGoogleUnsupportedBrowserUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
      return false;
    }
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    if (host !== "accounts.google.com") {
      return false;
    }
    if (pathname.includes("/rejected")) {
      return true;
    }
    const errParam = (parsed.searchParams.get("error") || "").toLowerCase();
    return errParam === "disallowed_useragent";
  } catch {
    return false;
  }
}

/**
 * Opens a URL in the user's default system browser (via Electron shell.openExternal
 * or standard window.open in browser environments).
 */
export function openExternalUrl(url: string): void {
  if (!url) return;
  const target = url.trim();
  if (typeof window !== "undefined" && window.electronAPI?.openExternal) {
    try {
      window.electronAPI.openExternal(target);
      return;
    } catch {
      /* fallback below */
    }
  }

  if (typeof window !== "undefined") {
    window.open(target, "_blank", "noopener,noreferrer");
  }
}

/**
 * Builds a Chromium standard-scheme safe `luno-asset://local/...` URL so
 * Chromium GURL never strips the colon from Windows drive letters (`C:`).
 */
export function buildLunoAssetUrl(fullPath: string): string {
  const norm = fullPath.replace(/\\/g, "/").replace(/^\/+/, "");
  return `luno-asset://local/${encodeURI(norm).replace(/#/g, "%23").replace(/\?/g, "%3F")}`;
}

/**
 * Extracts the filesystem or relative path from a `luno-asset://` URL, supporting
 * both `luno-asset://local/...` and legacy `luno-asset:///...` formats.
 */
export function extractLunoAssetPath(rawUrl: string): string {
  if (!rawUrl || !rawUrl.startsWith("luno-asset://")) return rawUrl;
  let rel = rawUrl.replace(/^luno-asset:\/\//i, "");
  if (/^local\//i.test(rel)) {
    rel = rel.slice("local".length);
  } else {
    rel = rel.replace(/^\/+/, "/");
  }
  try {
    rel = decodeURIComponent(rel);
  } catch {
    /* ignore malformed percent encoding */
  }
  if (/^\/[a-zA-Z]:[\\/]/.test(rel)) {
    rel = rel.slice(1);
  }
  return rel;
}
