import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LUNO_AI_CLICK_ANIMATIONS,
  applyThemeToLunoAiClickAnimationSvg,
  clearLunoAiClickAnimationCache,
  createLunoAiClickAnimationUrl,
  isLunoAiClickAnimationLoaded,
  loadLunoAiClickAnimationSvg,
  pickRandomLunoAiClickAnimation,
} from "@/lib/lunoAiClickAnimations";
import { resolveLunoAiLogoPalette, resolveLunoLogoPalette } from "@/lib/lunoLogoPalette";

describe("lunoAiClickAnimations", () => {
  beforeEach(() => {
    clearLunoAiClickAnimationCache();
  });

  it("does not eagerly load any click animation SVGs before requested and loads only the selected file on demand", async () => {
    expect(isLunoAiClickAnimationLoaded("spin-360")).toBe(false);
    expect(isLunoAiClickAnimationLoaded("double-bounce")).toBe(false);
    expect(isLunoAiClickAnimationLoaded("star-toss")).toBe(false);

    const bounceSvg = await loadLunoAiClickAnimationSvg("double-bounce");
    expect(bounceSvg).toContain("<svg");
    expect(isLunoAiClickAnimationLoaded("double-bounce")).toBe(true);
    expect(isLunoAiClickAnimationLoaded("spin-360")).toBe(false);
    expect(isLunoAiClickAnimationLoaded("star-toss")).toBe(false);
  });

  it("ships all 3 click animation SVGs sanitized (no scripts), starting at 0s, and playing once without looping", async () => {
    for (const meta of LUNO_AI_CLICK_ANIMATIONS) {
      const svg = await loadLunoAiClickAnimationSvg(meta.id);
      expect(svg).toContain('viewBox="0 0 128 128"');
      expect(svg).not.toMatch(/<script\b/i);
      expect(svg).not.toContain(".click");
      expect(svg).not.toContain('repeatCount="indefinite"');
      expect(svg).toContain('begin="0s"');
      expect(svg).toContain(`data-ms="${meta.durationMs}"`);
    }
  });

  it("picks across all 3 animations randomly and avoids repeating the exact same animation consecutively", () => {
    expect(pickRandomLunoAiClickAnimation(null, () => 0).id).toBe("spin-360");
    expect(pickRandomLunoAiClickAnimation(null, () => 0.4).id).toBe("double-bounce");
    expect(pickRandomLunoAiClickAnimation(null, () => 0.9).id).toBe("star-toss");

    const nextA = pickRandomLunoAiClickAnimation("spin-360", () => 0);
    const nextB = pickRandomLunoAiClickAnimation("spin-360", () => 0.99);
    expect(nextA.id).toBe("double-bounce");
    expect(nextB.id).toBe("star-toss");
    expect(nextA.id).not.toBe("spin-360");
    expect(nextB.id).not.toBe("spin-360");
  });

  it("keeps emerald colors verbatim and adapts gradient stops in <defs> for preset and custom themes", async () => {
    const spinSvg = await loadLunoAiClickAnimationSvg("spin-360");

    // Emerald theme returns exact original SVG untouched
    expect(applyThemeToLunoAiClickAnimationSvg(spinSvg, "emerald")).toBe(spinSvg);

    // Blue theme adapts both 2D body/sparkle stops and 3D puff shade stops, keeping white eyes intact
    const blueSvg = applyThemeToLunoAiClickAnimationSvg(spinSvg, "blue");
    const blueAiPalette = resolveLunoAiLogoPalette("blue");
    const blueLogoPalette = resolveLunoLogoPalette("blue");

    expect(blueSvg).not.toBe(spinSvg);
    expect(blueSvg).toContain(`stop-color="${blueAiPalette.mint[0]}"`);
    expect(blueSvg).toContain(`stop-color="${blueAiPalette.mint[1]}"`);
    expect(blueSvg).toContain(`stop-color="${blueAiPalette.mint[2]}"`);
    expect(blueSvg).toContain(`stop-color="${blueAiPalette.light}"`);
    expect(blueSvg).toContain(`stop-color="${blueAiPalette.sparkle[0]}"`);
    expect(blueSvg).toContain(`stop-color="${blueLogoPalette.seam}"`);
    expect(blueSvg).toContain('fill="#FFFFFF"');

    // Custom hex accent adapts cleanly too
    const customSvg = applyThemeToLunoAiClickAnimationSvg(spinSvg, "custom", "#E11D48");
    const customAiPalette = resolveLunoAiLogoPalette("custom", "#E11D48");
    expect(customSvg).toContain(`stop-color="${customAiPalette.mint[0]}"`);
  });

  it("creates and safely revokes object URLs with defensive script stripping", () => {
    const createSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:luno-click-test");
    const revokeSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    try {
      const asset = createLunoAiClickAnimationUrl("<svg><script>alert(1)</script></svg>");
      expect(asset.url).toBe("blob:luno-click-test");
      expect(createSpy).toHaveBeenCalledTimes(1);
      const passedBlob = createSpy.mock.calls[0][0] as Blob;
      expect(passedBlob.type).toContain("image/svg+xml");

      asset.revoke();
      asset.revoke(); // idempotent
      expect(revokeSpy).toHaveBeenCalledTimes(1);
      expect(revokeSpy).toHaveBeenCalledWith("blob:luno-click-test");
    } finally {
      createSpy.mockRestore();
      revokeSpy.mockRestore();
    }
  });
});
