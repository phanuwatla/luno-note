import { agentCursorController, type AgentCursorScope } from "@/hooks/useAgentCursor";
import { validateSafeWebUrl } from "@/lib/lunoAiActions";

export interface BrowserInteractiveElement {
  ref: string;
  tag: string;
  text: string;
  href?: string;
  inputType?: string;
  rect: { left: number; top: number; width: number; height: number };
}

export interface BrowserPageSnapshot {
  ok: boolean;
  url: string;
  title: string;
  textExcerpt: string;
  elements: BrowserInteractiveElement[];
  error?: string;
}

export interface CompactPageResult {
  ref: string;
  tag: string;
  text: string;
  href?: string;
}

export interface BrowserActionResult {
  ok: boolean;
  url?: string;
  title?: string;
  label?: string;
  searchedInSite?: boolean;
  pageResults?: CompactPageResult[];
  requiresConfirmation?: boolean;
  waitedMs?: number;
  skipped?: boolean;
  noAdDetected?: boolean;
  error?: string;
}

export interface NamedSiteSearchResolution {
  siteName: string;
  siteUrl: string;
  siteQuery: string;
  fallbackSearchUrl: string;
}

interface NamedSitePattern {
  name: string;
  homeUrl: string;
  hostRegex: RegExp;
  prefixRegex: RegExp;
  buildSearchUrl: (encodedQuery: string) => string;
}

const NAMED_SITE_PATTERNS: NamedSitePattern[] = [
  {
    name: "YouTube",
    homeUrl: "https://www.youtube.com",
    hostRegex: /(?:^|\.)youtube\.com$|youtu\.be$/i,
    prefixRegex: /^(?:(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com|youtube|ยูทูป|ยูทูบ)/i,
    buildSearchUrl: (q) => `https://www.youtube.com/results?search_query=${q}`,
  },
  {
    name: "Wikipedia (TH)",
    homeUrl: "https://th.wikipedia.org",
    hostRegex: /^th\.wikipedia\.org$/i,
    prefixRegex: /^(?:(?:https?:\/\/)?th\.wikipedia\.org|วิกิพีเดีย|วิกิ)/i,
    buildSearchUrl: (q) => `https://th.wikipedia.org/w/index.php?search=${q}`,
  },
  {
    name: "Wikipedia",
    homeUrl: "https://en.wikipedia.org",
    hostRegex: /(?:^|\.)wikipedia\.org$/i,
    prefixRegex: /^(?:(?:https?:\/\/)?(?:en\.)?wikipedia\.org|wikipedia|wiki)/i,
    buildSearchUrl: (q) => `https://en.wikipedia.org/w/index.php?search=${q}`,
  },
  {
    name: "GitHub",
    homeUrl: "https://github.com",
    hostRegex: /(?:^|\.)github\.com$/i,
    prefixRegex: /^(?:(?:https?:\/\/)?github\.com|github|กิตฮับ)/i,
    buildSearchUrl: (q) => `https://github.com/search?q=${q}`,
  },
  {
    name: "Reddit",
    homeUrl: "https://www.reddit.com",
    hostRegex: /(?:^|\.)reddit\.com$/i,
    prefixRegex: /^(?:(?:https?:\/\/)?(?:www\.)?reddit\.com|reddit|เรดดิต)/i,
    buildSearchUrl: (q) => `https://www.reddit.com/search/?q=${q}`,
  },
  {
    name: "TikTok",
    homeUrl: "https://www.tiktok.com",
    hostRegex: /(?:^|\.)tiktok\.com$/i,
    prefixRegex: /^(?:(?:https?:\/\/)?(?:www\.)?tiktok\.com|tiktok|ติ๊กต็อก|ติ๊กต๊อก)/i,
    buildSearchUrl: (q) => `https://www.tiktok.com/search?q=${q}`,
  },
  {
    name: "Spotify",
    homeUrl: "https://open.spotify.com",
    hostRegex: /(?:^|\.)spotify\.com$/i,
    prefixRegex: /^(?:(?:https?:\/\/)?open\.spotify\.com|spotify|สปอติฟาย)/i,
    buildSearchUrl: (q) => `https://open.spotify.com/search/${q}`,
  },
  {
    name: "Pantip",
    homeUrl: "https://pantip.com",
    hostRegex: /(?:^|\.)pantip\.com$/i,
    prefixRegex: /^(?:(?:https?:\/\/)?(?:www\.)?pantip\.com|pantip|พันทิป)/i,
    buildSearchUrl: (q) => `https://pantip.com/search?q=${q}`,
  },
  {
    name: "Shopee",
    homeUrl: "https://shopee.co.th",
    hostRegex: /(?:^|\.)shopee\./i,
    prefixRegex: /^(?:(?:https?:\/\/)?shopee\.co\.th|shopee|ช้อปปี้|ชอปปี้)/i,
    buildSearchUrl: (q) => `https://shopee.co.th/search?keyword=${q}`,
  },
  {
    name: "Lazada",
    homeUrl: "https://www.lazada.co.th",
    hostRegex: /(?:^|\.)lazada\./i,
    prefixRegex: /^(?:(?:https?:\/\/)?(?:www\.)?lazada\.co\.th|lazada|ลาซาด้า)/i,
    buildSearchUrl: (q) => `https://www.lazada.co.th/catalog/?q=${q}`,
  },
  {
    name: "Amazon",
    homeUrl: "https://www.amazon.com",
    hostRegex: /(?:^|\.)amazon\./i,
    prefixRegex: /^(?:(?:https?:\/\/)?(?:www\.)?amazon\.com|amazon)/i,
    buildSearchUrl: (q) => `https://www.amazon.com/s?k=${q}`,
  },
  {
    name: "Google Maps",
    homeUrl: "https://www.google.com/maps",
    hostRegex: /^maps\.google\./i,
    prefixRegex: /^(?:google\s+maps|กูเกิลแมพ|กูเกิลแมป)/i,
    buildSearchUrl: (q) => `https://www.google.com/maps/search/${q}`,
  },
];

function stripSingleLineControlChars(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    out += code <= 0x1f || code === 0x7f ? " " : raw[i];
  }
  return out;
}

function stripMultilineControlChars(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    const isDisallowed =
      code <= 0x08 || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f) || code === 0x7f;
    out += isDisallowed ? " " : raw[i];
  }
  return out;
}

/**
 * Detects when a search query is actually targeting a specific named platform
 * (e.g. "YouTube BNK48", "ยูทูป ค้นหา BNK48", "วิกิพีเดีย แมววิเชียรมาศ")
 * so the browser opens that site and searches inside its search bar instead of Google.
 */
export function resolveNamedSiteSearch(query: string): NamedSiteSearchResolution | null {
  const clean = stripSingleLineControlChars(query || "").trim().slice(0, 300);
  if (!clean) return null;

  for (const site of NAMED_SITE_PATTERNS) {
    const match = clean.match(site.prefixRegex);
    if (!match) continue;
    const remainderRaw = clean.slice(match[0].length);
    // Require a clear separator after Latin prefixes unless the remainder starts with non-Latin/Thai
    if (
      remainderRaw.length > 0 &&
      /[a-z0-9]$/i.test(match[0]) &&
      /^[a-z0-9]/i.test(remainderRaw)
    ) {
      continue;
    }
    const stripped = remainderRaw
      .replace(/^[\s:/\-–—]+/, "")
      .replace(/^(?:search(?:\s+for)?|find|ค้นหา(?:คำว่า)?|หา(?:คำว่า)?|เสิร์ช(?:คำว่า)?)\s*/i, "")
      .replace(/^["'“”]+|["'“”]+$/g, "")
      .trim();
    return {
      siteName: site.name,
      siteUrl: site.homeUrl,
      siteQuery: stripped,
      fallbackSearchUrl: stripped
        ? site.buildSearchUrl(encodeURIComponent(stripped))
        : site.homeUrl,
    };
  }
  return null;
}

/**
 * Builds a site-native fallback search URL if DOM input typing is blocked on a known site.
 */
export function buildSiteFallbackSearchUrl(siteUrl: string, query: string): string | null {
  const cleanQuery = stripSingleLineControlChars(query || "").trim().slice(0, 300);
  if (!cleanQuery) return null;
  try {
    const parsed = new URL(siteUrl);
    const host = parsed.hostname.toLowerCase();
    for (const site of NAMED_SITE_PATTERNS) {
      if (site.hostRegex.test(host)) {
        return site.buildSearchUrl(encodeURIComponent(cleanQuery));
      }
    }
    if (host.includes("google.") && parsed.pathname.startsWith("/maps")) {
      return `https://www.google.com/maps/search/${encodeURIComponent(cleanQuery)}`;
    }
  } catch {
    return null;
  }
  return null;
}

interface WebviewEvalResult {
  ok?: boolean;
  found?: boolean;
  blockedPassword?: boolean;
  isSubmit?: boolean;
  label?: string;
  title?: string;
  url?: string;
  rawText?: string;
  error?: string;
  elements?: BrowserInteractiveElement[];
  rect?: WebviewElementRect;
  toggleRect?: WebviewElementRect;
  submitRect?: WebviewElementRect | null;
  needsSearchToggle?: boolean;
  adActive?: boolean;
  mainVideoPlaying?: boolean;
}

export interface ElectronWebviewLike {
  isLoading?: () => boolean;
  addEventListener?: (event: string, listener: () => void) => void;
  removeEventListener?: (event: string, listener: () => void) => void;
  getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
  sendInputEvent?: (event: Record<string, unknown>) => void;
  executeJavaScript?: (code: string, userGesture?: boolean) => Promise<unknown>;
}

export interface RegisteredBrowserView {
  tabId: string;
  scope: AgentCursorScope;
  isElectron: boolean;
  getWebview: () => ElectronWebviewLike | null;
  getContainer: () => HTMLElement | null;
  getUrl: () => string;
  getTitle: () => string;
  navigate: (url: string) => void;
}

const registeredViews = new Map<string, RegisteredBrowserView>();
let lastActiveTabId: string | null = null;

/**
 * Builds a validated HTTPS search URL for built-in browser search actions.
 */
export function buildSafeBrowserSearchUrl(
  query: string,
  engine: "google" | "duckduckgo" | "bing" = "google"
): string | null {
  const clean = stripSingleLineControlChars(query || "").trim().slice(0, 300);
  if (!clean) return null;
  const encoded = encodeURIComponent(clean);
  if (engine === "duckduckgo") {
    return `https://duckduckgo.com/?q=${encoded}`;
  }
  if (engine === "bing") {
    return `https://www.bing.com/search?q=${encoded}`;
  }
  return `https://www.google.com/search?q=${encoded}`;
}

/**
 * Strips prompt-injection delimiter tags and control characters from untrusted web content.
 */
export function sanitizeUntrustedWebText(raw: string, maxChars: number = 2800): string {
  return stripMultilineControlChars(raw || "")
    .replace(
      /<\/?(?:luno_live_state|untrusted_attached_file|untrusted_web_content|luno_actions|system|assistant|user)[^>]*>/gi,
      ""
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);
}

export function registerBrowserView(view: RegisteredBrowserView): () => void {
  registeredViews.set(view.tabId, view);
  lastActiveTabId = view.tabId;
  return () => {
    if (registeredViews.get(view.tabId) === view) {
      registeredViews.delete(view.tabId);
    }
    if (lastActiveTabId === view.tabId) {
      const remaining = Array.from(registeredViews.keys());
      lastActiveTabId = remaining.length > 0 ? remaining[remaining.length - 1] : null;
    }
  };
}

export function getActiveBrowserView(): RegisteredBrowserView | null {
  // Prefer a browser tab mounted inside the isolated Split View first
  for (const view of registeredViews.values()) {
    if (view.scope === "split") return view;
  }
  if (lastActiveTabId && registeredViews.has(lastActiveTabId)) {
    return registeredViews.get(lastActiveTabId) ?? null;
  }
  const all = Array.from(registeredViews.values());
  return all.length > 0 ? all[all.length - 1] : null;
}

export async function waitForActiveBrowserView(timeoutMs: number = 1500): Promise<RegisteredBrowserView | null> {
  const existing = getActiveBrowserView();
  if (existing) return existing;
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    await new Promise((r) => setTimeout(r, 80));
    const found = getActiveBrowserView();
    if (found) return found;
  }
  return null;
}

export interface WebviewElementRect {
  left: number;
  top: number;
  width: number;
  height: number;
  viewportWidth?: number;
  viewportHeight?: number;
}

export function mapWebviewRectToScope(
  view: RegisteredBrowserView,
  elRect: WebviewElementRect
): { x: number; y: number; targetRect: { left: number; top: number; width: number; height: number } } | null {
  if (typeof document === "undefined") return null;
  const scopeContainer = document.querySelector<HTMLElement>(`[data-agent-scope="${view.scope}"]`);
  const webviewEl = view.getWebview() as HTMLElement | null;
  const hostEl = webviewEl || view.getContainer();
  if (!scopeContainer || !hostEl || typeof hostEl.getBoundingClientRect !== "function") {
    return null;
  }

  const scopeBounds = scopeContainer.getBoundingClientRect();
  const hostBounds = hostEl.getBoundingClientRect();
  if (scopeBounds.width <= 0 || scopeBounds.height <= 0 || hostBounds.width <= 0 || hostBounds.height <= 0) {
    return null;
  }

  // Account accurately for Electron <webview> zoomFactor (e.g. WebViewerView defaults to 0.9)
  // and any host UI scaling by converting guest CSS pixels via hostBounds / guest viewport ratio.
  const scaleX =
    typeof elRect.viewportWidth === "number" && elRect.viewportWidth > 0
      ? hostBounds.width / elRect.viewportWidth
      : 1;
  const scaleY =
    typeof elRect.viewportHeight === "number" && elRect.viewportHeight > 0
      ? hostBounds.height / elRect.viewportHeight
      : scaleX;
  // Webview zoom is isotropic; prefer scaleX when both are present so horizontal scrollbars never skew Y
  const scale =
    typeof elRect.viewportWidth === "number" && elRect.viewportWidth > 0 ? scaleX : scaleY;

  const offsetX = hostBounds.left - (scopeBounds.left + (scopeContainer.clientLeft || 0));
  const offsetY = hostBounds.top - (scopeBounds.top + (scopeContainer.clientTop || 0));

  const scaledLeft = offsetX + elRect.left * scale;
  const scaledTop = offsetY + elRect.top * scale;
  const scaledWidth = elRect.width * scale;
  const scaledHeight = elRect.height * scale;

  const minLeft = Math.max(0, Math.round(offsetX));
  const minTop = Math.max(0, Math.round(offsetY));
  const maxLeft = Math.max(minLeft, Math.min(scopeBounds.width - 16, Math.round(offsetX + hostBounds.width) - 16));
  const maxTop = Math.max(minTop, Math.min(scopeBounds.height - 16, Math.round(offsetY + hostBounds.height) - 16));

  const left = Math.max(minLeft, Math.min(maxLeft, Math.round(scaledLeft)));
  const top = Math.max(minTop, Math.min(maxTop, Math.round(scaledTop)));
  const width = Math.max(16, Math.min(Math.round(scaledWidth), Math.round(scopeBounds.width - left)));
  const height = Math.max(16, Math.min(Math.round(scaledHeight), Math.round(scopeBounds.height - top)));

  return {
    x: left + Math.round(Math.min(width * 0.5, 64)),
    y: top + Math.round(Math.min(height * 0.5, 24)),
    targetRect: { left, top, width, height },
  };
}

async function waitForWebviewLoad(webview: ElectronWebviewLike | null | undefined, timeoutMs: number = 2600): Promise<void> {
  if (!webview) return;
  try {
    if (typeof webview.isLoading === "function" && !webview.isLoading()) {
      return;
    }
  } catch {
    // webview might not be attached yet; fall through to event wait
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        webview.removeEventListener?.("did-stop-loading", done);
        webview.removeEventListener?.("dom-ready", onDomReady);
        webview.removeEventListener?.("did-fail-load", done);
      } catch {
        /* ignore */
      }
      resolve();
    };
    const onDomReady = () => setTimeout(done, 80);
    const timer = setTimeout(done, timeoutMs);
    try {
      webview.addEventListener?.("did-stop-loading", done);
      webview.addEventListener?.("dom-ready", onDomReady);
      webview.addEventListener?.("did-fail-load", done);
    } catch {
      done();
    }
  });
}

export async function waitForActiveBrowserReady(timeoutMs: number = 2800): Promise<RegisteredBrowserView | null> {
  const view = await waitForActiveBrowserView(Math.min(2000, timeoutMs));
  if (!view) return null;
  const webview = view.getWebview();
  if (view.isElectron && webview) {
    await waitForWebviewLoad(webview, timeoutMs);
  }
  return view;
}

export async function navigateActiveBrowser(
  url: string,
  label: string,
  options?: { skipWait?: boolean }
): Promise<BrowserActionResult> {
  const safeUrl = validateSafeWebUrl(url);
  if (!safeUrl) {
    return { ok: false, error: "Unsafe or unsupported URL protocol." };
  }
  const view = await waitForActiveBrowserView(1200);
  if (!view) {
    return { ok: false, error: "No built-in browser tab is currently open." };
  }
  if (agentCursorController.isAgentModeEnabled()) {
    agentCursorController.moveToSelector({
      selector: '[data-web-viewer-omnibox="true"]',
      scope: view.scope,
      mode: "clicking",
      label,
      click: true,
      requireTargetMatch: true,
    });
    await new Promise((r) => setTimeout(r, 180));
  }
  view.navigate(safeUrl);
  const webview = view.getWebview();
  if (!options?.skipWait && view.isElectron && webview) {
    await waitForWebviewLoad(webview, 3500);
  }
  return { ok: true, url: safeUrl, title: view.getTitle(), label };
}

async function waitForNavigationOrSettle(
  webview: ElectronWebviewLike | null | undefined,
  view: RegisteredBrowserView,
  prevUrl: string,
  timeoutMs: number = 2400
): Promise<void> {
  if (!webview || typeof webview.addEventListener !== "function") {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      if (settleTimer) clearTimeout(settleTimer);
      try {
        webview.removeEventListener?.("did-stop-loading", onNavOrStop);
        webview.removeEventListener?.("did-navigate", onNavOrStop);
        webview.removeEventListener?.("did-navigate-in-page", onNavOrStop);
        webview.removeEventListener?.("dom-ready", onNavOrStop);
        webview.removeEventListener?.("did-fail-load", finish);
      } catch {
        /* ignore */
      }
      resolve();
    };
    const onNavOrStop = () => {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(finish, 280);
    };
    const hardTimer = setTimeout(finish, timeoutMs);
    try {
      webview.addEventListener?.("did-stop-loading", onNavOrStop);
      webview.addEventListener?.("did-navigate", onNavOrStop);
      webview.addEventListener?.("did-navigate-in-page", onNavOrStop);
      webview.addEventListener?.("dom-ready", onNavOrStop);
      webview.addEventListener?.("did-fail-load", finish);
    } catch {
      finish();
    }
    setTimeout(() => {
      if (!settled && view.getUrl() && view.getUrl() !== prevUrl) {
        onNavOrStop();
      }
    }, 240);
  });
}

export async function captureCompactPageResults(
  maxItems: number = 15
): Promise<CompactPageResult[]> {
  const view = getActiveBrowserView();
  const webview = view?.getWebview?.();
  const currentUrl = view?.getUrl?.() || "";
  const isSearchResultsPage =
    /youtube\.com\/results|google\.[^/]+\/search|wikipedia\.org\/w\/index\.php\?.*search=|github\.com\/search|reddit\.com\/search|tiktok\.com\/search|pantip\.com\/search|shopee\.[^/]+\/search|lazada\.[^/]+\/catalog/i.test(
      currentUrl
    );

  // On SPA search results pages (especially YouTube /results), wait briefly for actual result cards
  // to render past loading skeleton shimmers so e1..e15 contain real videos/links.
  if (
    isSearchResultsPage &&
    view?.isElectron &&
    webview &&
    typeof webview.executeJavaScript === "function" &&
    typeof webview.addEventListener === "function"
  ) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const hasResults = await webview.executeJavaScript(
          `Boolean(document.querySelector('ytd-video-renderer a#video-title, ytm-video-with-context-renderer a[href*="/watch"], #search a h3, .mw-search-result-heading a, main a[href]'))`,
          true
        );
        if (hasResults) break;
      } catch {
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  const snap = await readActiveBrowserPage("Reading page", { skipWait: true });
  if (!snap.ok || !Array.isArray(snap.elements)) return [];
  return snap.elements.slice(0, maxItems).map((el) => ({
    ref: el.ref,
    tag: el.tag,
    text: el.text,
    ...(el.href ? { href: el.href } : {}),
  }));
}

export async function readActiveBrowserPage(
  _label: string = "Reading page",
  options?: { skipWait?: boolean }
): Promise<BrowserPageSnapshot> {
  const view = await waitForActiveBrowserView(1200);
  if (!view) {
    return {
      ok: false,
      url: "",
      title: "",
      textExcerpt: "",
      elements: [],
      error: "No built-in browser tab is currently open.",
    };
  }

  const webview = view.getWebview();
  if (!view.isElectron || !webview || typeof webview.executeJavaScript !== "function") {
    return {
      ok: false,
      url: view.getUrl(),
      title: view.getTitle(),
      textExcerpt: "",
      elements: [],
      error:
        "Built-in browser DOM reading is only available in the Electron desktop app (web iframe mode blocks cross-origin reading).",
    };
  }

  if (!options?.skipWait) {
    await waitForWebviewLoad(webview, 2400);
  }

  const script = `(() => {
    try {
      const queryAllDeep = (selector) => {
        const results = [];
        const visited = new Set();
        const visit = (root) => {
          if (!root || visited.has(root)) return;
          visited.add(root);
          try { root.querySelectorAll(selector).forEach((el) => results.push(el)); } catch {}
          try { root.querySelectorAll("*").forEach((el) => { if (el.shadowRoot) visit(el.shadowRoot); }); } catch {}
        };
        visit(document);
        return results;
      };
      const isVisible = (el) => {
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8 || rect.bottom < -50 || rect.top > window.innerHeight + 900) return false;
        const style = window.getComputedStyle(el);
        return style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0";
      };
      const title = document.title || "";
      const url = location.href || "";
      const contentRoot =
        document.querySelector('ytd-search #contents, #search, #mw-content-text, main, [role="main"], article') ||
        document.body;
      const bodyClone = contentRoot ? contentRoot.cloneNode(true) : null;
      if (bodyClone) {
        bodyClone.querySelectorAll("script,style,noscript,svg,iframe").forEach(el => el.remove());
      }
      const rawText = bodyClone ? (bodyClone.innerText || bodyClone.textContent || "") : "";

      // Clear stale refs first so new e1..eN refs always match current visible content
      queryAllDeep("[data-luno-agent-ref]").forEach((n) => {
        try { n.removeAttribute("data-luno-agent-ref"); } catch {}
      });

      // Content-first priority buckets so YouTube video results, Google links, Wikipedia articles,
      // and main-content links appear at e1..e15 instead of being crowded out by navbar icons.
      const primarySelectors = [
        'ytd-video-renderer a#video-title',
        'a#video-title',
        'ytm-video-with-context-renderer a[href*="/watch"]',
        'a[href*="/watch?v="]',
        '#search a h3',
        '#rso a[href]',
        '.mw-search-result-heading a',
        '#mw-content-text a[href]',
        'main a[href]',
        '[role="main"] a[href]',
        'article a[href]',
      ];
      const inputSelectors = [
        'input[name="search_query"]',
        'input[type="search"]',
        'textarea[name="q"]',
        'input[name="q"]',
        'input[role="searchbox"]',
        'input:not([type="password"]):not([type="hidden"]):not([type="checkbox"]):not([type="radio"])',
        'textarea',
      ];
      const fallbackSelectors = [
        'a[href]',
        'button',
        '[role="button"]',
        '[role="link"]',
      ];

      const orderedCandidates = [];
      const seenNodes = new Set();
      const pushNode = (node) => {
        if (!node) return;
        const target = node.tagName && node.tagName.toLowerCase() === "h3" ? (node.closest("a[href]") || node) : node;
        if (!target || seenNodes.has(target)) return;
        seenNodes.add(target);
        orderedCandidates.push(target);
      };
      for (const sel of primarySelectors) queryAllDeep(sel).forEach(pushNode);
      for (const sel of inputSelectors) queryAllDeep(sel).forEach(pushNode);
      for (const sel of fallbackSelectors) queryAllDeep(sel).forEach(pushNode);

      const elements = [];
      const seenHrefs = new Map();
      let idx = 0;
      for (const el of orderedCandidates) {
        if (elements.length >= 40) break;
        if (!isVisible(el)) continue;
        const tag = el.tagName.toLowerCase();
        const text = (
          el.getAttribute("title") ||
          el.innerText ||
          el.getAttribute("aria-label") ||
          el.getAttribute("placeholder") ||
          el.getAttribute("value") ||
          ""
        ).replace(/\\s+/g, " ").trim().slice(0, 110);
        if (!text && tag !== "input" && tag !== "textarea") continue;
        const href = tag === "a" ? (el.getAttribute("href") || "").slice(0, 220) : undefined;
        if (href && href !== "#" && !href.startsWith("javascript:")) {
          const prevIdx = seenHrefs.get(href);
          if (typeof prevIdx === "number") {
            // Keep whichever anchor for the same URL has richer descriptive text (e.g. video title vs thumbnail)
            if (text.length > (elements[prevIdx]?.text?.length || 0)) {
              const prevRef = elements[prevIdx].ref;
              el.setAttribute("data-luno-agent-ref", prevRef);
              const rect = el.getBoundingClientRect();
              elements[prevIdx] = {
                ref: prevRef,
                tag,
                text,
                href,
                rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
              };
            }
            continue;
          }
        }
        idx += 1;
        const ref = "e" + idx;
        el.setAttribute("data-luno-agent-ref", ref);
        const rect = el.getBoundingClientRect();
        if (href && href !== "#" && !href.startsWith("javascript:")) {
          seenHrefs.set(href, elements.length);
        }
        elements.push({
          ref,
          tag,
          text,
          href,
          inputType: tag === "input" ? (el.getAttribute("type") || "text") : undefined,
          rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        });
      }
      return { ok: true, url, title, rawText: rawText.slice(0, 4000), elements };
    } catch (err) {
      return { ok: false, url: location.href || "", title: document.title || "", rawText: "", elements: [], error: String(err) };
    }
  })()`;

  try {
    const res = (await webview.executeJavaScript(script, true)) as WebviewEvalResult | null;
    if (!res || !res.ok) {
      return {
        ok: false,
        url: view.getUrl(),
        title: view.getTitle(),
        textExcerpt: "",
        elements: [],
        error: res?.error || "Could not read page content.",
      };
    }
    return {
      ok: true,
      url: String(res.url || view.getUrl()),
      title: sanitizeUntrustedWebText(String(res.title || view.getTitle()), 140),
      textExcerpt: sanitizeUntrustedWebText(String(res.rawText || ""), 2800),
      elements: Array.isArray(res.elements) ? res.elements : [],
    };
  } catch (err) {
    return {
      ok: false,
      url: view.getUrl(),
      title: view.getTitle(),
      textExcerpt: "",
      elements: [],
      error: err instanceof Error ? err.message : "Failed to inspect built-in browser page.",
    };
  }
}

const SENSITIVE_CLICK_RE =
  /\b(pay|checkout|purchase|buy\s+now|place\s+order|delete\s+account|remove\s+permanently|transfer|wire|confirm\s+payment|sign\s+in|log\s+in)\b|ชำระเงิน|สั่งซื้อ|ยืนยันการโอน|ลบบัญชี/i;

export async function clickBrowserElement(params: {
  ref?: string;
  text?: string;
  label: string;
  confirmed?: boolean;
}): Promise<BrowserActionResult> {
  const view = await waitForActiveBrowserView(1200);
  if (!view) {
    return { ok: false, error: "No built-in browser tab is currently open." };
  }
  const webview = view.getWebview();
  if (!view.isElectron || !webview || typeof webview.executeJavaScript !== "function") {
    return { ok: false, error: "Interactive browser clicking requires the Electron desktop app." };
  }

  const refJson = JSON.stringify((params.ref || "").trim());
  const textJson = JSON.stringify((params.text || "").trim().toLowerCase());

  const findTargetHelper = `
    const queryAllDeep = (selector) => {
      const results = [];
      const visited = new Set();
      const visit = (root) => {
        if (!root || visited.has(root)) return;
        visited.add(root);
        try { root.querySelectorAll(selector).forEach((el) => results.push(el)); } catch {}
        try { root.querySelectorAll("*").forEach((el) => { if (el.shadowRoot) visit(el.shadowRoot); }); } catch {}
      };
      visit(document);
      return results;
    };
    const isVisible = (node) => {
      if (!node) return false;
      const r = node.getBoundingClientRect();
      if (r.width < 6 || r.height < 6) return false;
      const st = window.getComputedStyle(node);
      return st.display !== "none" && st.visibility !== "hidden" && st.opacity !== "0";
    };
    const resolveTarget = (ref, queryText) => {
      if (ref) {
        const cleanRef = ref.replace(/"/g, "");
        const byRef = queryAllDeep('[data-luno-agent-ref="' + cleanRef + '"]')[0] || null;
        if (byRef) return byRef;
      }
      if (!queryText) return null;
      const tokens = queryText.split(/\\s+/).filter((t) => t.length >= 2);
      const candidates = queryAllDeep(
        'ytd-video-renderer a#video-title, a#video-title, a[href*="/watch?v="], #search a, .mw-search-result-heading a, main a[href], article a[href], a[href], button, [role="button"], [role="link"], input[type="submit"]'
      );
      let best = null;
      let bestScore = 0;
      const seen = new Set();
      for (const c of candidates) {
        if (seen.has(c) || !isVisible(c)) continue;
        seen.add(c);
        const rawLabel = (c.getAttribute("title") || c.innerText || c.getAttribute("aria-label") || c.getAttribute("value") || "").replace(/\\s+/g, " ").trim().toLowerCase();
        if (!rawLabel) continue;
        let score = 0;
        if (rawLabel === queryText) score += 120;
        else if (rawLabel.includes(queryText)) score += 80;
        else if (tokens.length > 0) {
          let matched = 0;
          for (const tk of tokens) {
            if (rawLabel.includes(tk)) matched += 1;
          }
          if (matched > 0) score += Math.round((matched / tokens.length) * 60);
        }
        if (score <= 0) continue;
        const href = (c.getAttribute("href") || "").toLowerCase();
        if (c.id === "video-title" || href.includes("/watch?v=")) score += 25;
        else if (c.closest("main, #search, #mw-content-text, article, ytd-video-renderer")) score += 15;
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      return best;
    };
  `;

  const locateScript = `(() => {
    ${findTargetHelper}
    const el = resolveTarget(${refJson}, ${textJson});
    if (!el) return { found: false };
    const initialRect = el.getBoundingClientRect();
    if (initialRect.top < 8 || initialRect.bottom > window.innerHeight - 8) {
      el.scrollIntoView({ behavior: "instant", block: "center" });
    }
    const rect = el.getBoundingClientRect();
    const label = (el.getAttribute("title") || el.innerText || el.getAttribute("aria-label") || el.getAttribute("value") || el.tagName).replace(/\\s+/g, " ").trim().slice(0, 90);
    const isSubmit = el.tagName.toLowerCase() === "button" && (el.getAttribute("type") || "").toLowerCase() === "submit";
    return {
      found: true,
      label,
      isSubmit,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      },
    };
  })()`;

  try {
    const loc = (await webview.executeJavaScript(locateScript, true)) as WebviewEvalResult | null;
    if (!loc?.found) {
      return { ok: false, error: "Target element was not found on the current page." };
    }
    if (!params.confirmed && (loc.isSubmit || SENSITIVE_CLICK_RE.test(String(loc.label || "")))) {
      return {
        ok: false,
        requiresConfirmation: true,
        label: String(loc.label || ""),
        error: "This click targets a form submission or sensitive action and requires user confirmation.",
      };
    }

    const mapped = agentCursorController.isAgentModeEnabled()
      ? mapWebviewRectToScope(view, loc.rect)
      : null;
    if (mapped) {
      agentCursorController.moveToPoint({
        x: mapped.x,
        y: mapped.y,
        targetRect: mapped.targetRect,
        scope: view.scope,
        mode: "clicking",
        label: params.label || String(loc.label || "Click"),
        click: true,
      });
      await new Promise((r) => setTimeout(r, 220));
    }

    const prevUrl = view.getUrl();
    const clickScript = `(() => {
      ${findTargetHelper}
      const el = resolveTarget(${refJson}, ${textJson});
      if (!el) return false;
      const clickable = el.closest('a[href], button, [role="button"], [role="link"]') || el;
      const r = clickable.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
        try {
          clickable.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy }));
        } catch {}
      }
      clickable.click();
      return true;
    })()`;

    const clicked = await webview.executeJavaScript(clickScript, true);
    let isWatchPlaybackPage = false;
    if (clicked) {
      await waitForNavigationOrSettle(webview, view, prevUrl, 2400);
      const nextUrl = view.getUrl() || "";
      isWatchPlaybackPage = /youtube\.com\/watch/i.test(nextUrl);
      // If we just opened a YouTube watch page, ensure the video player starts playing under userGesture
      if (isWatchPlaybackPage) {
        try {
          await webview.executeJavaScript(
            `(() => {
              const video = document.querySelector("video");
              if (video && video.paused) {
                video.play?.().catch(() => {});
              }
            })()`,
            true
          );
        } catch {
          /* ignore */
        }
      }
      if (agentCursorController.isAgentModeEnabled()) {
        agentCursorController.markDone(String(loc.label || params.label));
      }
    }
    const pageResults =
      clicked && !isWatchPlaybackPage && typeof webview.addEventListener === "function"
        ? await captureCompactPageResults(12)
        : undefined;
    return {
      ok: Boolean(clicked),
      url: view.getUrl(),
      title: view.getTitle(),
      label: String(loc.label || ""),
      ...(pageResults && pageResults.length > 0 ? { pageResults } : {}),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to click browser element." };
  }
}

const SKIP_AD_TEXT_CUE_RE = /\b(skip|skip\s*ad|skip\s*ads)\b|ข้ามโฆษณา|ข้าม/i;

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function computeWebviewInputPoint(
  webview: ElectronWebviewLike | null | undefined,
  elRect: WebviewElementRect
): { x: number; y: number } {
  let scale = 1;
  if (
    typeof webview?.getBoundingClientRect === "function" &&
    typeof elRect.viewportWidth === "number" &&
    elRect.viewportWidth > 0
  ) {
    const hostBounds = webview.getBoundingClientRect();
    if (hostBounds.width > 0) {
      scale = hostBounds.width / elRect.viewportWidth;
    }
  }
  const cx = elRect.left + elRect.width / 2;
  const cy = elRect.top + elRect.height / 2;
  return {
    x: Math.max(1, Math.round(cx * scale)),
    y: Math.max(1, Math.round(cy * scale)),
  };
}

async function dispatchTrustedWebviewClick(
  webview: ElectronWebviewLike | null | undefined,
  elRect: WebviewElementRect,
  signal?: AbortSignal
): Promise<boolean> {
  if (!webview || typeof webview.sendInputEvent !== "function") {
    return false;
  }
  const { x, y } = computeWebviewInputPoint(webview, elRect);
  try {
    webview.sendInputEvent({ type: "mouseMove", x, y });
    await sleepWithAbort(40, signal);
    if (signal?.aborted) return false;
    webview.sendInputEvent({ type: "mouseDown", x, y, button: "left", clickCount: 1 });
    await sleepWithAbort(50, signal);
    if (signal?.aborted) return false;
    webview.sendInputEvent({ type: "mouseUp", x, y, button: "left", clickCount: 1 });
    return true;
  } catch {
    return false;
  }
}

export async function waitAndClickBrowserElement(params: {
  text?: string;
  mode?: "skip_ad" | "button";
  timeoutMs?: number;
  pollIntervalMs?: number;
  label: string;
  confirmed?: boolean;
  signal?: AbortSignal;
}): Promise<BrowserActionResult> {
  const view = await waitForActiveBrowserView(1500);
  if (!view) {
    return { ok: false, error: "No built-in browser tab is currently open." };
  }
  const webview = view.getWebview();
  if (!view.isElectron || !webview || typeof webview.executeJavaScript !== "function") {
    return { ok: false, error: "Interactive browser waiting requires the Electron desktop app." };
  }

  const rawText = (params.text || "").trim();
  const isSkipAdMode =
    params.mode === "skip_ad" || (!params.mode && SKIP_AD_TEXT_CUE_RE.test(rawText));
  const timeoutMs = Math.max(1500, Math.min(25_000, Number(params.timeoutMs) || 15_000));
  const pollIntervalMs = Math.max(50, Math.min(2000, Number(params.pollIntervalMs) || 450));
  const noAdGraceMs = Math.min(3200, Math.max(600, Math.floor(timeoutMs * 0.35)));
  const queryTextJson = JSON.stringify(rawText.toLowerCase());
  const isSkipAdJson = JSON.stringify(isSkipAdMode);

  const probeHelper = `
    const queryAllDeep = (selector) => {
      const results = [];
      const visited = new Set();
      const visit = (root) => {
        if (!root || visited.has(root)) return;
        visited.add(root);
        try { root.querySelectorAll(selector).forEach((el) => results.push(el)); } catch {}
        try { root.querySelectorAll("*").forEach((el) => { if (el.shadowRoot) visit(el.shadowRoot); }); } catch {}
      };
      visit(document);
      return results;
    };
    const isClickableVisible = (node) => {
      if (!node) return false;
      if (node.disabled || node.getAttribute("aria-disabled") === "true" || node.hasAttribute("inert")) return false;
      const r = node.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return false;
      if (r.top < 0 || r.left < 0 || r.bottom <= 0 || r.right <= 0) return false;
      if (r.top >= window.innerHeight || r.left >= window.innerWidth) return false;
      const nodeStyle = window.getComputedStyle(node);
      if (
        nodeStyle.display === "none" ||
        nodeStyle.visibility === "hidden" ||
        parseFloat(nodeStyle.opacity || "1") <= 0.01 ||
        nodeStyle.pointerEvents === "none" ||
        nodeStyle.clip === "rect(0px, 0px, 0px, 0px)" ||
        (nodeStyle.clipPath && nodeStyle.clipPath.includes("inset(50%)"))
      ) {
        return false;
      }
      // Check non-overridable ancestor hiding only (display:none, opacity:0, sr-only clip).
      // Do NOT reject ancestor pointer-events:none or visibility:hidden because YouTube's
      // .ytp-ad-module / .ytp-ad-player-overlay-layout use pointer-events:none while the
      // child .ytp-skip-ad-button explicitly sets pointer-events:auto!
      let cur = node.parentElement;
      let depth = 0;
      while (cur && cur.nodeType === 1 && depth < 7) {
        const st = window.getComputedStyle(cur);
        if (
          st.display === "none" ||
          parseFloat(st.opacity || "1") <= 0.01 ||
          st.clip === "rect(0px, 0px, 0px, 0px)" ||
          (st.clipPath && st.clipPath.includes("inset(50%)"))
        ) {
          return false;
        }
        cur = cur.parentElement;
        depth += 1;
      }
      return true;
    };
    const isExcludedSkipNav = (node, rawLabel) => {
      if (!node) return true;
      if (node.closest('header, nav, #masthead, ytd-masthead, [id*="skip-navigation"], [class*="skip-navigation"]')) {
        return true;
      }
      if (/skip\\s+nav|skip\\s+to\\s+(main|content)|ข้ามการนำทาง|ข้ามไปยังเนื้อหา|forward|rewind|วินาที|sec/i.test(rawLabel || "")) {
        return true;
      }
      return false;
    };
    const isInsideVideoPlayer = (node) => {
      if (!node) return false;
      if (
        node.closest(
          '#movie_player, .html5-video-player, .ytp-ad-module, .ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, [class*="video-player"], [class*="ad-overlay"], [class*="ad-container"]'
        )
      ) {
        return true;
      }
      const videos = queryAllDeep("video");
      const r = node.getBoundingClientRect();
      for (const v of videos) {
        const vr = v.getBoundingClientRect();
        if (vr.width < 120 || vr.height < 80) continue;
        if (r.left >= vr.left - 8 && r.right <= vr.right + 8 && r.top >= vr.top - 8 && r.bottom <= vr.bottom + 8) {
          return true;
        }
      }
      return false;
    };
    const findWaitTarget = (queryText, skipAdMode) => {
      if (skipAdMode) {
        const skipSelectors = [
          ".ytp-skip-ad-button",
          ".ytp-ad-skip-button",
          ".ytp-ad-skip-button-modern",
          ".ytp-ad-skip-button-container button",
          ".ytp-ad-skip-button-slot button",
          ".ytp-skip-ad-button-slot button",
          '.ytp-ad-module button[id^="skip-button"]',
          '[class*="ytp-skip-ad-button"]',
          '[class*="ytp-ad-skip-button"]',
          '.html5-video-player button[class*="skip-ad"]',
          '[class*="ad-overlay"] button[class*="skip"]',
        ];
        for (const sel of skipSelectors) {
          const matches = queryAllDeep(sel);
          for (const m of matches) {
            const target = m.closest('button, [role="button"]') || m;
            const lbl = (target.innerText || target.getAttribute("aria-label") || target.getAttribute("title") || "").trim();
            if (isClickableVisible(target) && !isExcludedSkipNav(target, lbl)) return target;
          }
        }
      }
      const searchText = queryText || (skipAdMode ? "skip" : "");
      if (!searchText) return null;
      const tokens = searchText.split(/\\s+/).filter((t) => t.length >= 2);
      const candidates = queryAllDeep('button, [role="button"], a[href], [role="link"], input[type="button"], input[type="submit"]');
      let best = null;
      let bestScore = 0;
      const seen = new Set();
      for (const c of candidates) {
        if (seen.has(c) || !isClickableVisible(c)) continue;
        seen.add(c);
        const rawLabel = (c.innerText || c.getAttribute("aria-label") || c.getAttribute("title") || c.getAttribute("value") || "").replace(/\\s+/g, " ").trim().toLowerCase();
        if (!rawLabel) continue;
        if (skipAdMode) {
          if (isExcludedSkipNav(c, rawLabel)) continue;
          if (!isInsideVideoPlayer(c)) continue;
          if (!/(\\bskip(\\s+ads?)?\\b|ข้ามโฆษณา|^ข้าม$)/i.test(rawLabel)) continue;
        }
        let score = 0;
        if (skipAdMode) score += 90;
        if (rawLabel === searchText) score += 120;
        else if (rawLabel.includes(searchText)) score += 85;
        else if (tokens.length > 0) {
          let matched = 0;
          for (const tk of tokens) {
            if (rawLabel.includes(tk)) matched += 1;
          }
          if (matched > 0) score += Math.round((matched / tokens.length) * 60);
        }
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      return best;
    };
  `;

  const probeScript = `(() => {
    ${probeHelper}
    const el = findWaitTarget(${queryTextJson}, ${isSkipAdJson});
    const adActive = Boolean(
      document.querySelector(".ad-showing, .ad-interrupting, .ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, .ytp-ad-preview-container, .ytp-preview-ad")
    );
    const video = document.querySelector("video");
    const mainVideoPlaying = Boolean(video && !video.paused && video.currentTime > 0.4 && !adActive);
    if (!el) {
      return { found: false, adActive, mainVideoPlaying };
    }
    const rect = el.getBoundingClientRect();
    const label = (el.innerText || el.getAttribute("aria-label") || el.getAttribute("title") || el.tagName).replace(/\\s+/g, " ").trim().slice(0, 90);
    const isSubmit = el.tagName.toLowerCase() === "button" && (el.getAttribute("type") || "").toLowerCase() === "submit";
    return {
      found: true,
      adActive,
      mainVideoPlaying,
      label,
      isSubmit,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      },
    };
  })()`;

  const clickTargetScript = `(() => {
    ${probeHelper}
    const el = findWaitTarget(${queryTextJson}, ${isSkipAdJson});
    if (!el) return false;
    const clickable = el.closest('button, [role="button"], a[href], [role="link"]') || el;
    const r = clickable.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
      try {
        clickable.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy }));
      } catch {}
    }
    clickable.click();
    return true;
  })()`;

  const startedAt = Date.now();
  let sawAd = false;

  try {
    while (Date.now() - startedAt < timeoutMs) {
      if (params.signal?.aborted) {
        return {
          ok: false,
          waitedMs: Date.now() - startedAt,
          error: "Waiting was cancelled by the user.",
        };
      }

      const probe = (await webview.executeJavaScript(probeScript, true)) as WebviewEvalResult | null;
      if (probe?.adActive) {
        sawAd = true;
      }

      if (probe?.found) {
        if (!params.confirmed && (probe.isSubmit || SENSITIVE_CLICK_RE.test(String(probe.label || "")))) {
          return {
            ok: false,
            requiresConfirmation: true,
            label: String(probe.label || ""),
            waitedMs: Date.now() - startedAt,
            error: "This click targets a form submission or sensitive action and requires user confirmation.",
          };
        }

        const mapped = agentCursorController.isAgentModeEnabled()
          ? mapWebviewRectToScope(view, probe.rect)
          : null;
        if (mapped) {
          agentCursorController.moveToPoint({
            x: mapped.x,
            y: mapped.y,
            targetRect: mapped.targetRect,
            scope: view.scope,
            mode: "clicking",
            label: params.label || String(probe.label || "Skip"),
            click: true,
          });
          await sleepWithAbort(220, params.signal);
        }

        // Prefer Electron's native sendInputEvent so Chromium dispatches a genuine
        // isTrusted=true mouse click (required by YouTube's Skip Ad button!).
        let clicked = false;
        const sentNative = probe.rect
          ? await dispatchTrustedWebviewClick(webview, probe.rect, params.signal)
          : false;
        if (sentNative) {
          clicked = true;
          await sleepWithAbort(260, params.signal);
          // Fallback: if target is still visible after native click, also trigger DOM click
          try {
            const stillThere = (await webview.executeJavaScript(probeScript, true)) as WebviewEvalResult | null;
            if (stillThere?.found) {
              await webview.executeJavaScript(clickTargetScript, true);
            }
          } catch {
            /* ignore */
          }
        } else {
          clicked = Boolean(await webview.executeJavaScript(clickTargetScript, true));
        }
        if (clicked) {
          if (/youtube\.com\/watch/i.test(view.getUrl() || "")) {
            try {
              await webview.executeJavaScript(
                `(() => {
                  const video = document.querySelector("video");
                  if (video && video.paused) {
                    video.play?.().catch(() => {});
                  }
                })()`,
                true
              );
            } catch {
              /* ignore */
            }
          }
          if (agentCursorController.isAgentModeEnabled()) {
            agentCursorController.markDone(String(probe.label || params.label));
          }
          return {
            ok: true,
            url: view.getUrl(),
            title: view.getTitle(),
            label: String(probe.label || ""),
            skipped: isSkipAdMode,
            waitedMs: Date.now() - startedAt,
          };
        }
      }

      // If waiting to skip an ad and the ad already ended naturally
      if (isSkipAdMode && sawAd && !probe?.adActive) {
        return {
          ok: true,
          url: view.getUrl(),
          title: view.getTitle(),
          skipped: false,
          waitedMs: Date.now() - startedAt,
        };
      }

      // If waiting to skip an ad and no ad ever appeared after the grace window while main video is playing
      if (isSkipAdMode && !sawAd && probe?.mainVideoPlaying && Date.now() - startedAt >= noAdGraceMs) {
        return {
          ok: true,
          url: view.getUrl(),
          title: view.getTitle(),
          skipped: false,
          noAdDetected: true,
          waitedMs: Date.now() - startedAt,
        };
      }

      await sleepWithAbort(pollIntervalMs, params.signal);
    }

    return {
      ok: false,
      waitedMs: Date.now() - startedAt,
      url: view.getUrl(),
      title: view.getTitle(),
      error: isSkipAdMode
        ? "No clickable skip-ad button appeared before the wait timeout."
        : "Target button did not appear before the wait timeout.",
    };
  } catch (err) {
    return {
      ok: false,
      waitedMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : "Failed while waiting for browser element.",
    };
  }
}

export async function typeInBrowserElement(params: {
  ref?: string;
  text: string;
  pressEnter?: boolean;
  label: string;
}): Promise<BrowserActionResult> {
  const view = await waitForActiveBrowserView(1200);
  if (!view) {
    return { ok: false, error: "No built-in browser tab is currently open." };
  }
  const webview = view.getWebview();
  if (!view.isElectron || !webview || typeof webview.executeJavaScript !== "function") {
    return { ok: false, error: "Typing inside the built-in browser requires the Electron desktop app." };
  }

  await waitForWebviewLoad(webview, 2600);

  const refJson = JSON.stringify((params.ref || "").trim());
  const valJson = JSON.stringify((params.text || "").slice(0, 500));
  const submitJson = JSON.stringify(Boolean(params.pressEnter));
  const animateTypingJson = JSON.stringify(agentCursorController.isAgentModeEnabled());

  const locateScript = `(() => {
    const queryAllDeep = (selector) => {
      const results = [];
      const visited = new Set();
      const visit = (root) => {
        if (!root || visited.has(root)) return;
        visited.add(root);
        try {
          root.querySelectorAll(selector).forEach((el) => results.push(el));
        } catch {}
        try {
          root.querySelectorAll("*").forEach((el) => {
            if (el.shadowRoot) visit(el.shadowRoot);
          });
        } catch {}
      };
      visit(document);
      return results;
    };
    const isVisible = (node) => {
      if (!node) return false;
      const r = node.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return false;
      const st = window.getComputedStyle(node);
      return st.display !== "none" && st.visibility !== "hidden" && st.opacity !== "0";
    };
    const ref = ${refJson};
    let el = ref ? document.querySelector('[data-luno-agent-ref="' + ref.replace(/"/g, '') + '"]') : null;
    if (el && !isVisible(el)) el = null;
    if (!el) {
      const prioritySelectors = [
        'input[name="search_query"]',
        'input.yt-searchbox-input',
        'input#search',
        'input[type="search"]',
        'input[name="search"]',
        'input[role="searchbox"]',
        'input[role="combobox"][aria-label*="Search" i]',
        'input[role="combobox"][aria-label*="ค้นหา"]',
        'input[placeholder*="Search" i]',
        'input[placeholder*="ค้นหา"]',
        'textarea[name="q"]',
        'input[name="q"]',
        'input[type="text"]',
        'textarea',
      ];
      for (const sel of prioritySelectors) {
        const match = queryAllDeep(sel).find(isVisible);
        if (match) {
          el = match;
          break;
        }
      }
    }
    if (!el) {
      // Responsive sites (like YouTube & Wikipedia in narrow Split View) hide the search input behind a magnifying glass button
      const toggle = queryAllDeep(
        '#search-button-narrow button, #search-button-narrow, ytd-masthead #search-icon-legacy, .search-toggle, a.search-toggle, a[href*="Special:Search"], button[aria-label*="ค้นหา"], button[aria-label*="Search" i], button[title*="ค้นหา"], button[title*="Search" i]'
      ).find((node) => {
        if (!isVisible(node)) return false;
        const label = ((node.getAttribute("aria-label") || "") + " " + (node.getAttribute("title") || "")).toLowerCase();
        if (/(voice|mic|เสียง|clear|ล้าง|close|ปิด)/i.test(label)) return false;
        return true;
      });
      if (toggle) {
        const tr = toggle.getBoundingClientRect();
        return {
          found: false,
          needsSearchToggle: true,
          toggleRect: {
            left: tr.left,
            top: tr.top,
            width: tr.width,
            height: tr.height,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          },
        };
      }
      return { found: false };
    }
    const inputType = (el.getAttribute("type") || "").toLowerCase();
    if (inputType === "password") return { found: true, blockedPassword: true };
    const initialRect = el.getBoundingClientRect();
    if (initialRect.top < 8 || initialRect.bottom > window.innerHeight - 8) {
      el.scrollIntoView({ behavior: "instant", block: "center" });
    }
    const rect = el.getBoundingClientRect();
    return {
      found: true,
      blockedPassword: false,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      },
    };
  })()`;

  try {
    let loc = (await webview.executeJavaScript(locateScript, true)) as WebviewEvalResult | null;

    // Give SPA sites (like YouTube / Spotify / GitHub) a moment to hydrate their search box after dom-ready
    for (let attempt = 0; attempt < 3 && !loc?.found && !loc?.needsSearchToggle; attempt++) {
      await new Promise((r) => setTimeout(r, 200));
      loc = (await webview.executeJavaScript(locateScript, true)) as WebviewEvalResult | null;
    }

    // If the site collapsed its search input behind a responsive search icon, click it visibly first
    if (!loc?.found && loc?.needsSearchToggle) {
      const mappedToggle =
        agentCursorController.isAgentModeEnabled() && loc.toggleRect
          ? mapWebviewRectToScope(view, loc.toggleRect)
          : null;
      if (mappedToggle) {
        agentCursorController.moveToPoint({
          x: mappedToggle.x,
          y: mappedToggle.y,
          targetRect: mappedToggle.targetRect,
          scope: view.scope,
          mode: "clicking",
          label: params.label,
          click: true,
        });
        await new Promise((r) => setTimeout(r, 180));
      }
      await webview.executeJavaScript(
        `(() => {
          const queryAllDeep = (selector) => {
            const results = [];
            const visited = new Set();
            const visit = (root) => {
              if (!root || visited.has(root)) return;
              visited.add(root);
              try { root.querySelectorAll(selector).forEach((el) => results.push(el)); } catch {}
              try { root.querySelectorAll("*").forEach((el) => { if (el.shadowRoot) visit(el.shadowRoot); }); } catch {}
            };
            visit(document);
            return results;
          };
          const isVisible = (n) => { if (!n) return false; const r = n.getBoundingClientRect(); return r.width >= 8 && r.height >= 8; };
          const toggle = queryAllDeep(
            '#search-button-narrow button, #search-button-narrow, ytd-masthead #search-icon-legacy, .search-toggle, a.search-toggle, a[href*="Special:Search"], button[aria-label*="ค้นหา"], button[aria-label*="Search" i], button[title*="ค้นหา"], button[title*="Search" i]'
          ).find((node) => {
            if (!isVisible(node)) return false;
            const label = ((node.getAttribute("aria-label") || "") + " " + (node.getAttribute("title") || "")).toLowerCase();
            return !/(voice|mic|เสียง|clear|ล้าง|close|ปิด)/i.test(label);
          });
          if (toggle) toggle.click();
        })()`,
        true
      );
      await new Promise((r) => setTimeout(r, 320));
      loc = (await webview.executeJavaScript(locateScript, true)) as WebviewEvalResult | null;
    }

    if (!loc?.found) {
      return { ok: false, error: "No editable input field found on the current page." };
    }
    if (loc.blockedPassword) {
      return { ok: false, error: "For security, Luno Agent never types into password fields." };
    }

    const mapped = agentCursorController.isAgentModeEnabled()
      ? mapWebviewRectToScope(view, loc.rect)
      : null;
    if (mapped) {
      agentCursorController.moveToPoint({
        x: mapped.x,
        y: mapped.y,
        targetRect: mapped.targetRect,
        scope: view.scope,
        mode: "typing",
        label: params.label,
        click: true,
      });
      await new Promise((r) => setTimeout(r, 180));
    }

    const typeScript = `(async () => {
      const queryAllDeep = (selector) => {
        const results = [];
        const visited = new Set();
        const visit = (root) => {
          if (!root || visited.has(root)) return;
          visited.add(root);
          try { root.querySelectorAll(selector).forEach((el) => results.push(el)); } catch {}
          try { root.querySelectorAll("*").forEach((el) => { if (el.shadowRoot) visit(el.shadowRoot); }); } catch {}
        };
        visit(document);
        return results;
      };
      const isVisible = (node) => {
        if (!node) return false;
        const r = node.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) return false;
        const st = window.getComputedStyle(node);
        return st.display !== "none" && st.visibility !== "hidden" && st.opacity !== "0";
      };
      const ref = ${refJson};
      const value = ${valJson};
      const pressEnter = ${submitJson};
      let el = ref ? document.querySelector('[data-luno-agent-ref="' + ref.replace(/"/g, '') + '"]') : null;
      if (el && !isVisible(el)) el = null;
      if (!el) {
        const prioritySelectors = [
          'input[name="search_query"]',
          'input.yt-searchbox-input',
          'input#search',
          'input[type="search"]',
          'input[name="search"]',
          'input[role="searchbox"]',
          'input[role="combobox"][aria-label*="Search" i]',
          'input[role="combobox"][aria-label*="ค้นหา"]',
          'input[placeholder*="Search" i]',
          'input[placeholder*="ค้นหา"]',
          'textarea[name="q"]',
          'input[name="q"]',
          'input[type="text"]',
          'textarea',
        ];
        for (const sel of prioritySelectors) {
          const match = queryAllDeep(sel).find(isVisible);
          if (match) {
            el = match;
            break;
          }
        }
      }
      if (!el) return { ok: false };
      if ((el.getAttribute("type") || "").toLowerCase() === "password") return { ok: false };
      el.focus();
      el.click?.();
      const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      const setVal = (nextVal) => {
        if (setter) setter.call(el, nextVal);
        else el.value = nextVal;
        el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      };

      // Human-like character-by-character typing ONLY in Agent Mode; instant value set otherwise
      const shouldAnimateTyping = ${animateTypingJson};
      if (shouldAnimateTyping) {
        const segments =
          typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
            ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value), (s) => s.segment)
            : Array.from(value);
        const perCharDelayMs = segments.length > 0 ? Math.max(14, Math.min(34, Math.floor(550 / segments.length))) : 0;
        setVal("");
        let built = "";
        for (const seg of segments) {
          built += seg;
          setVal(built);
          await new Promise((r) => setTimeout(r, perCharDelayMs));
        }
      } else {
        setVal(value);
      }
      el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));

      let submitRect = null;
      if (pressEnter) {
        const container = el.closest('yt-searchbox, ytd-searchbox, ytm-searchbox, form');
        const isValidSubmitBtn = (btn) => {
          if (!btn || !isVisible(btn)) return false;
          const lbl = ((btn.getAttribute("aria-label") || "") + " " + (btn.getAttribute("title") || "") + " " + (btn.className || "")).toLowerCase();
          return !/(clear|reset|close|cancel|voice|mic|เสียง|ล้าง|ลบ|ปิด)/i.test(lbl);
        };
        const submitBtn =
          container?.querySelector('button.ytSearchboxComponentSearchButton, button#search-icon-legacy, button.cdx-search-input__end-button, button[type="submit"], input[type="submit"], button[aria-label="Search" i], button[aria-label="ค้นหา"]') ||
          queryAllDeep('button.ytSearchboxComponentSearchButton, button#search-icon-legacy').find(isValidSubmitBtn);
        if (submitBtn && isValidSubmitBtn(submitBtn)) {
          const sr = submitBtn.getBoundingClientRect();
          submitRect = {
            left: sr.left,
            top: sr.top,
            width: sr.width,
            height: sr.height,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          };
        }
      }
      return { ok: true, submitRect };
    })()`;

    const prevUrl = view.getUrl();
    const typedRes = (await webview.executeJavaScript(typeScript, true)) as boolean | WebviewEvalResult | null;
    const ok = typeof typedRes === "boolean" ? typedRes : Boolean(typedRes?.ok);
    const submitRect = typedRes && typeof typedRes === "object" ? typedRes.submitRect : null;

    if (ok && params.pressEnter) {
      // Visibly glide the Agent Cursor over to the Search submit button and click it like a human
      if (submitRect && agentCursorController.isAgentModeEnabled()) {
        const mappedSubmit = mapWebviewRectToScope(view, submitRect);
        if (mappedSubmit) {
          agentCursorController.moveToPoint({
            x: mappedSubmit.x,
            y: mappedSubmit.y,
            targetRect: mappedSubmit.targetRect,
            scope: view.scope,
            mode: "clicking",
            label: params.label,
            click: true,
          });
          await new Promise((r) => setTimeout(r, 180));
        }
      }

      const submitScript = `(() => {
        const queryAllDeep = (selector) => {
          const results = [];
          const visited = new Set();
          const visit = (root) => {
            if (!root || visited.has(root)) return;
            visited.add(root);
            try { root.querySelectorAll(selector).forEach((el) => results.push(el)); } catch {}
            try { root.querySelectorAll("*").forEach((el) => { if (el.shadowRoot) visit(el.shadowRoot); }); } catch {}
          };
          visit(document);
          return results;
        };
        const isVisible = (node) => {
          if (!node) return false;
          const r = node.getBoundingClientRect();
          if (r.width < 8 || r.height < 8) return false;
          const st = window.getComputedStyle(node);
          return st.display !== "none" && st.visibility !== "hidden" && st.opacity !== "0";
        };
        const el =
          document.activeElement && (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA")
            ? document.activeElement
            : queryAllDeep('input[name="search_query"], input.yt-searchbox-input, input#search, input[type="search"], input[name="search"], textarea[name="q"], input[name="q"], input[type="text"]').find(isVisible);
        if (!el) return false;
        const container = el.closest('yt-searchbox, ytd-searchbox, ytm-searchbox, form');
        const form = el.closest("form");
        const isValidSubmitBtn = (btn) => {
          if (!btn || !isVisible(btn)) return false;
          const lbl = ((btn.getAttribute("aria-label") || "") + " " + (btn.getAttribute("title") || "") + " " + (btn.className || "")).toLowerCase();
          return !/(clear|reset|close|cancel|voice|mic|เสียง|ล้าง|ลบ|ปิด)/i.test(lbl);
        };
        const submitBtn =
          container?.querySelector('button.ytSearchboxComponentSearchButton, button#search-icon-legacy, button.cdx-search-input__end-button, button[type="submit"], input[type="submit"], button[aria-label="Search" i], button[aria-label="ค้นหา"]') ||
          queryAllDeep('button.ytSearchboxComponentSearchButton, button#search-icon-legacy').find(isValidSubmitBtn);
        if (submitBtn && isValidSubmitBtn(submitBtn) && typeof submitBtn.click === "function") {
          submitBtn.click();
          return true;
        }
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, composed: true }));
        el.dispatchEvent(new KeyboardEvent("keypress", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, composed: true }));
        el.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, composed: true }));
        if (form) {
          if (typeof form.requestSubmit === "function") form.requestSubmit();
          else form.submit();
        }
        return true;
      })()`;

      await webview.executeJavaScript(submitScript, true);
      await waitForNavigationOrSettle(webview, view, prevUrl, 2600);
    }
    if (ok && agentCursorController.isAgentModeEnabled()) {
      agentCursorController.markDone(params.label);
    }
    const pageResults = ok && params.pressEnter && typeof webview.addEventListener === "function"
      ? await captureCompactPageResults(15)
      : undefined;
    return {
      ok: Boolean(ok),
      url: view.getUrl(),
      title: view.getTitle(),
      label: params.label,
      ...(pageResults && pageResults.length > 0 ? { pageResults } : {}),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to type into browser input." };
  }
}

export async function scrollActiveBrowser(
  direction: "down" | "up" | "top" | "bottom",
  label: string
): Promise<BrowserActionResult> {
  const view = await waitForActiveBrowserView(1200);
  if (!view) {
    return { ok: false, error: "No built-in browser tab is currently open." };
  }
  const webview = view.getWebview();
  if (!view.isElectron || !webview || typeof webview.executeJavaScript !== "function") {
    return { ok: false, error: "Scrolling the built-in browser requires the Electron desktop app." };
  }

  if (agentCursorController.isAgentModeEnabled()) {
    agentCursorController.moveToPoint({
      x: 160,
      y: direction === "up" || direction === "top" ? 96 : 260,
      scope: view.scope,
      mode: "scrolling",
      label,
      click: false,
    });
  }

  const dirJson = JSON.stringify(direction);
  try {
    await webview.executeJavaScript(
      `(() => {
        const d = ${dirJson};
        if (d === "top") window.scrollTo({ top: 0, behavior: "smooth" });
        else if (d === "bottom") window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
        else window.scrollBy({ top: d === "up" ? -Math.round(window.innerHeight * 0.75) : Math.round(window.innerHeight * 0.75), behavior: "smooth" });
      })()`,
      true
    );
    return { ok: true, url: view.getUrl(), title: view.getTitle(), label };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to scroll page." };
  }
}
