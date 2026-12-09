import { describe, expect, it } from "vitest";
import {
  hexToHsv,
  hexToRgb,
  hsvToHex,
  hsvToRgb,
  normalizeHexColor,
  parseColorToHex,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  hslToRgb,
} from "./colorUtils";

describe("colorUtils", () => {
  it("converts between hex, rgb, and hsv accurately", () => {
    expect(hexToRgb("#3b82f6")).toEqual({ r: 59, g: 130, b: 246 });
    expect(hexToRgb("#0af")).toEqual({ r: 0, g: 170, b: 255 });
    expect(hexToRgb("26A295")).toEqual({ r: 38, g: 162, b: 149 });
    expect(hexToRgb("not-a-color")).toBeNull();

    expect(rgbToHex(59, 130, 246)).toBe("#3b82f6");
    expect(rgbToHex(300, -10, 0)).toBe("#ff0000");

    const hsv = hexToHsv("#3b82f6");
    expect(Math.round(hsv.h)).toBe(217);
    expect(Math.round(hsv.s)).toBe(76);
    expect(Math.round(hsv.v)).toBe(96);
    expect(hsvToHex(hsv.h, hsv.s, hsv.v)).toBe("#3b82f6");
  });

  it("preserves fallbackHue for achromatic colors (black, white, gray)", () => {
    expect(hexToHsv("#000000", 210)).toEqual({ h: 210, s: 0, v: 0 });
    expect(hexToHsv("#ffffff", 145)).toEqual({ h: 145, s: 0, v: 100 });
    expect(rgbToHsv(128, 128, 128, 300).h).toBe(300);
  });

  it("parses hex, rgb, rgba, hsl, and hsla into normalized #rrggbb", () => {
    expect(parseColorToHex("#333")).toBe("#333333");
    expect(parseColorToHex("#14afa9ff")).toBe("#14afa9");
    expect(parseColorToHex("rgb(255, 0, 128)")).toBe("#ff0080");
    expect(parseColorToHex("rgba(59, 130, 246, 0.5)")).toBe("#3b82f6");
    expect(parseColorToHex("hsl(120, 100%, 50%)")).toBe("#00ff00");
    expect(parseColorToHex("hsla(240 100% 50% / 0.5)")).toBe("#0000ff");
    expect(parseColorToHex("invalid")).toBeNull();
  });

  it("normalizes user hex input strings", () => {
    expect(normalizeHexColor("#abc")).toBe("#aabbcc");
    expect(normalizeHexColor("26A295")).toBe("#26a295");
    expect(normalizeHexColor("  #3B82F6  ")).toBe("#3b82f6");
    expect(normalizeHexColor("#12")).toBeNull();
    expect(normalizeHexColor("#zzzzzz")).toBeNull();
  });

  it("clamps out-of-range HSV inputs cleanly", () => {
    expect(hsvToRgb(360, 100, 100)).toEqual({ r: 255, g: 0, b: 0 });
    expect(hsvToRgb(-60, 100, 100)).toEqual({ r: 255, g: 0, b: 255 });
    expect(hsvToHex(180, 150, 150)).toBe("#00ffff");
  });

  it("converts between rgb and hsl accurately including achromatic fallbackHue", () => {
    const hsl = rgbToHsl(59, 130, 246);
    expect(Math.round(hsl.h)).toBe(217);
    expect(Math.round(hsl.s)).toBe(91);
    expect(Math.round(hsl.l)).toBe(60);
    expect(hslToRgb(hsl.h, hsl.s, hsl.l)).toEqual({ r: 59, g: 130, b: 246 });

    expect(rgbToHsl(128, 128, 128, 180)).toEqual({ h: 180, s: 0, l: expect.closeTo(50.2, 0) });
  });
});
