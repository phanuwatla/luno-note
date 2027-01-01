import fs from "fs";
import path from "path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  GINO_SNEAK_PEEK_DURATION_MS,
  hasPlayedGinoSneakPeekInSession,
  isGinoSneakPeekButtonRevealed,
  isGinoSneakPeekLoaded,
  loadGinoSneakPeekUrl,
  markGinoSneakPeekAutoPlayed,
  markGinoSneakPeekButtonRevealed,
  nextGinoSneakPeekPlayId,
  resetGinoSneakPeekState,
} from "@/lib/ginoSneakPeek";

describe("ginoSneakPeek", () => {
  beforeEach(() => {
    resetGinoSneakPeekState();
  });

  it("does not eagerly load the SVG asset until requested and appends a replay query token after initial playback", async () => {
    expect(isGinoSneakPeekLoaded()).toBe(false);

    const firstPlayId = nextGinoSneakPeekPlayId();
    const firstUrl = await loadGinoSneakPeekUrl(firstPlayId);
    expect(typeof firstUrl).toBe("string");
    expect(firstUrl.length).toBeGreaterThan(0);
    expect(isGinoSneakPeekLoaded()).toBe(true);
    expect(firstUrl).not.toContain("play=");

    markGinoSneakPeekAutoPlayed();
    const secondPlayId = nextGinoSneakPeekPlayId();
    const replayUrl = await loadGinoSneakPeekUrl(secondPlayId);
    if (!/^(data|blob):/i.test(firstUrl)) {
      expect(replayUrl).toContain(`play=${secondPlayId}`);
    }
  });

  it("tracks auto-play and post-walk replay button visibility per app session in memory", () => {
    expect(hasPlayedGinoSneakPeekInSession()).toBe(false);
    expect(isGinoSneakPeekButtonRevealed()).toBe(false);

    markGinoSneakPeekAutoPlayed();
    expect(hasPlayedGinoSneakPeekInSession()).toBe(true);
    expect(isGinoSneakPeekButtonRevealed()).toBe(false);

    markGinoSneakPeekButtonRevealed();
    expect(hasPlayedGinoSneakPeekInSession()).toBe(true);
    expect(isGinoSneakPeekButtonRevealed()).toBe(true);

    // Simulating a fresh app launch resets both session flags
    resetGinoSneakPeekState();
    expect(hasPlayedGinoSneakPeekInSession()).toBe(false);
    expect(isGinoSneakPeekButtonRevealed()).toBe(false);
  });

  it("ships the Gino sneak-peek SVG sanitized, non-looping, with all 5 cast characters and matching 9.6s duration", () => {
    const svgPath = path.resolve(
      process.cwd(),
      "src/assets/luno-ai/gino-sneak-peek-desktop-rigid-toes.svg"
    );
    const svgContent = fs.readFileSync(svgPath, "utf8");

    expect(svgContent).toContain('viewBox="0 0 1200 245"');
    expect(svgContent).toContain('dur="9.6s"');
    expect(GINO_SNEAK_PEEK_DURATION_MS).toBe(9_600);
    expect(svgContent).toContain('begin="0s"');
    expect(svgContent).toContain('fill="freeze"');
    expect(svgContent).not.toMatch(/<script\b/i);
    expect(svgContent).not.toContain('repeatCount="indefinite"');
    expect(svgContent).not.toMatch(/<foreignObject\b/i);
    expect(svgContent).toContain('data-character="Comy"');
    expect(svgContent).toContain('data-character="Sol"');
    expect(svgContent).toContain('data-character="Luno"');
    expect(svgContent).toContain('data-character="Stella"');
    expect(svgContent).toContain('data-character="Nebby"');
  });
});
