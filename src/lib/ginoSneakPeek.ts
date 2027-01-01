/** Exact SMIL duration in milliseconds (matches `dur="9.6s"` in the source SVG). */
export const GINO_SNEAK_PEEK_DURATION_MS = 9_600;

type SvgUrlModule = { default: string };

/**
 * Strictly lazy dynamic import so the Gino sneak-peek SVG asset is only
 * requested when the Luno AI New Chat sneak peek actually plays, and never
 * bundled into the startup or LunoAiView JS chunks.
 */
const loadGinoSneakPeekAssetModule = (): Promise<SvgUrlModule> =>
  import("@/assets/luno-ai/gino-sneak-peek-desktop-rigid-toes.svg?url");

let cachedAssetUrl: string | null = null;
let inFlightAssetUrlLoad: Promise<string> | null = null;

/** In-memory per-app-launch state (resets on every fresh app launch). */
let hasAutoPlayedInSession = false;
let isReplayButtonRevealedInSession = false;
let hasDisplayedInSession = false;
let globalPlayCounter = 0;

export function hasPlayedGinoSneakPeekInSession(): boolean {
  return hasAutoPlayedInSession;
}

export function isGinoSneakPeekButtonRevealed(): boolean {
  return isReplayButtonRevealedInSession;
}

export function markGinoSneakPeekAutoPlayed(): void {
  hasAutoPlayedInSession = true;
  hasDisplayedInSession = true;
}

export function markGinoSneakPeekButtonRevealed(): void {
  hasAutoPlayedInSession = true;
  isReplayButtonRevealedInSession = true;
}

export function nextGinoSneakPeekPlayId(): number {
  globalPlayCounter += 1;
  return globalPlayCounter;
}

export async function loadGinoSneakPeekUrl(playId: number): Promise<string> {
  let baseUrl = cachedAssetUrl;
  if (baseUrl === null) {
    if (!inFlightAssetUrlLoad) {
      inFlightAssetUrlLoad = loadGinoSneakPeekAssetModule()
        .then((mod) => {
          const url = typeof mod?.default === "string" ? mod.default.trim() : "";
          if (!url) {
            throw new Error("Empty Gino sneak peek SVG asset URL");
          }
          cachedAssetUrl = url;
          return url;
        })
        .finally(() => {
          inFlightAssetUrlLoad = null;
        });
    }
    baseUrl = await inFlightAssetUrlLoad;
  }

  // On the first load in this app launch, use the clean static asset URL.
  // On replays within the same session, append a monotonic query token on
  // non-data/blob URLs so Chromium resets the SVG SMIL clock back to 0s.
  if (hasDisplayedInSession && !/^(data|blob):/i.test(baseUrl)) {
    const separator = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${separator}play=${playId}`;
  }
  return baseUrl;
}

export function isGinoSneakPeekLoaded(): boolean {
  return cachedAssetUrl !== null;
}

export function resetGinoSneakPeekState(): void {
  cachedAssetUrl = null;
  inFlightAssetUrlLoad = null;
  hasAutoPlayedInSession = false;
  isReplayButtonRevealedInSession = false;
  hasDisplayedInSession = false;
  globalPlayCounter = 0;
}
