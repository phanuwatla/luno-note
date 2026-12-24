import type { CanvasDocument, CanvasGridStyle, CanvasNode } from "./canvasTypes";
import {
  buildPressureStrokeOutline,
  buildPressureStrokeSvgPath,
  computeArrowHeadPoints,
  computeContentBounds,
  computeEdgeGeometry,
  getNodeAnchorPoint,
  getPressureWidthScale,
  getStrokeLocalBounds,
  hasStrokePressureData,
  resolveAutoEdgeSides,
  resolveCanvasColorToken,
} from "./canvasGeometry";
import {
  buildCanvasShapeSvgSpec,
  getShapeTextPadding,
  isVectorCanvasShape,
} from "./canvasShapes";
import { FONT_FAMILY_CSS } from "@/hooks/useAppSettings";
import { escapeHtml } from "@/lib/htmlUtils";
import { isCanvasStickerNode } from "./canvasSchema";

export interface CanvasExportOptions {
  isDark?: boolean;
  title?: string;
  padding?: number;
  gridStyle?: CanvasGridStyle;
  baseFontSize?: number;
  defaultFontFamily?: string;
  customFonts?: Array<{ id: string; css: string }>;
  /** Optional map of node.id -> data:image/... URL for embedding live image file cards. */
  imageDataUrls?: Record<string, string>;
  /** Optional sanitized @font-face CSS rules with inlined data: URIs for exact font rendering in SVG/PNG. */
  embeddedFontCss?: string;
}

const fontDataUrlCache = new Map<string, string>();
const SAFE_FONT_NAME_RE = /^['"]?([a-zA-Z0-9 _-]+)['"]?$/;
const SAFE_FONT_STYLE_RE = /^(normal|italic|oblique)$/;
const SAFE_FONT_WEIGHT_RE = /^([1-9]00|normal|bold|[1-9]00\s+[1-9]00)$/;
const SAFE_UNICODE_RANGE_RE = /^[U+0-9A-Fa-f,\s?-]+$/;

function normalizeFamilyName(raw: string): string {
  return raw.trim().replace(/^['"]+|['"]+$/g, "").trim().toLowerCase();
}

function extractFamilyNamesFromCssList(cssLists: string[]): Set<string> {
  const names = new Set<string>();
  const genericFamilies = new Set([
    "sans-serif",
    "serif",
    "monospace",
    "cursive",
    "fantasy",
    "system-ui",
    "-apple-system",
    "ui-monospace",
    "ui-sans-serif",
    "ui-serif",
  ]);
  for (const css of cssLists) {
    if (!css) continue;
    for (const part of css.split(",")) {
      const norm = normalizeFamilyName(part);
      if (norm && !genericFamilies.has(norm)) {
        names.add(norm);
      }
    }
  }
  return names;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchFontAsDataUrl(resolvedUrl: string, formatHint?: string): Promise<string | null> {
  if (resolvedUrl.startsWith("data:")) return resolvedUrl;
  const cached = fontDataUrlCache.get(resolvedUrl);
  if (cached) return cached;
  if (typeof fetch !== "function") return null;

  try {
    const res = await fetch(resolvedUrl);
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    const contentType = res.headers.get("content-type") || "";
    const mime =
      contentType.startsWith("font/") || contentType.startsWith("application/font")
        ? contentType.split(";")[0].trim()
        : formatHint === "woff2" || resolvedUrl.endsWith(".woff2")
        ? "font/woff2"
        : formatHint === "woff" || resolvedUrl.endsWith(".woff")
        ? "font/woff"
        : formatHint === "opentype" || resolvedUrl.endsWith(".otf")
        ? "font/otf"
        : "font/ttf";
    const dataUrl = `data:${mime};base64,${arrayBufferToBase64(buffer)}`;
    fontDataUrlCache.set(resolvedUrl, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

/**
 * Collects and inlines only the @font-face rules actually referenced by the exported Canvas
 * so standalone SVG files and rasterized PNGs render with the exact same fonts as the live editor.
 */
export async function collectEmbeddedCanvasFontCss(usedFontCssLists: string[]): Promise<string> {
  if (typeof document === "undefined" || !document.styleSheets) return "";
  const targetFamilies = extractFamilyNamesFromCssList(usedFontCssLists);
  if (targetFamilies.size === 0) return "";

  interface MatchedRule {
    family: string;
    style: string;
    weight: string;
    unicodeRange: string;
    url: string;
    format: string;
  }

  const matchedRules: MatchedRule[] = [];
  const seenKeys = new Set<string>();
  const urlRe = /url\(\s*['"]?([^'")]+)['"]?\s*\)(?:\s*format\(\s*['"]?([^'")]+)['"]?\s*\))?/gi;

  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    const baseHref = sheet.href || (typeof window !== "undefined" ? window.location.href : "");

    for (const rule of Array.from(rules)) {
      if (typeof CSSFontFaceRule === "undefined" || !(rule instanceof CSSFontFaceRule)) continue;
      const rawFamily = rule.style.getPropertyValue("font-family").trim();
      const normFamily = normalizeFamilyName(rawFamily);
      if (!normFamily || !targetFamilies.has(normFamily)) continue;
      const safeNameMatch = SAFE_FONT_NAME_RE.exec(rawFamily);
      if (!safeNameMatch) continue;

      const rawSrc = rule.style.getPropertyValue("src").trim();
      if (!rawSrc) continue;

      // Pick the best font URL (prefer woff2 > woff > ttf/otf/data)
      let bestUrl = "";
      let bestFormat = "";
      let bestScore = -1;
      urlRe.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = urlRe.exec(rawSrc)) !== null) {
        const candidateUrl = m[1].trim();
        const candidateFmt = (m[2] || "").trim().toLowerCase();
        const score =
          candidateFmt === "woff2" || candidateUrl.includes(".woff2")
            ? 3
            : candidateFmt === "woff" || candidateUrl.includes(".woff")
            ? 2
            : 1;
        if (score > bestScore) {
          bestScore = score;
          bestUrl = candidateUrl;
          bestFormat = candidateFmt || (candidateUrl.includes(".woff2") ? "woff2" : candidateUrl.includes(".woff") ? "woff" : "truetype");
        }
      }
      if (!bestUrl) continue;

      let resolvedUrl = bestUrl;
      if (!bestUrl.startsWith("data:") && baseHref) {
        try {
          resolvedUrl = new URL(bestUrl, baseHref).href;
        } catch {
          continue;
        }
      }

      const rawStyle = rule.style.getPropertyValue("font-style").trim().toLowerCase() || "normal";
      const rawWeight = rule.style.getPropertyValue("font-weight").trim().toLowerCase() || "400";
      const rawRange = rule.style.getPropertyValue("unicode-range").trim();
      const safeStyle = SAFE_FONT_STYLE_RE.test(rawStyle) ? rawStyle : "normal";
      const safeWeight = SAFE_FONT_WEIGHT_RE.test(rawWeight) ? rawWeight : "400";
      const safeRange = rawRange && SAFE_UNICODE_RANGE_RE.test(rawRange) ? rawRange : "";

      const dedupeKey = `${normFamily}|${safeStyle}|${safeWeight}|${safeRange}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      matchedRules.push({
        family: safeNameMatch[1],
        style: safeStyle,
        weight: safeWeight,
        unicodeRange: safeRange,
        url: resolvedUrl,
        format: bestFormat,
      });

      if (matchedRules.length >= 36) break;
    }
    if (matchedRules.length >= 36) break;
  }

  if (matchedRules.length === 0) return "";

  const cssBlocks = await Promise.all(
    matchedRules.map(async (item) => {
      const dataUrl = await fetchFontAsDataUrl(item.url, item.format);
      if (!dataUrl || !dataUrl.startsWith("data:")) return "";
      const safeFmt = /^[a-z0-9-]+$/i.test(item.format) ? item.format : "woff2";
      const rangeDecl = item.unicodeRange ? `unicode-range:${item.unicodeRange};` : "";
      return `@font-face{font-family:'${item.family}';font-style:${item.style};font-weight:${item.weight};${rangeDecl}src:url("${dataUrl}") format("${safeFmt}");}`;
    })
  );

  return cssBlocks.filter(Boolean).join("");
}

interface StyledSegment {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  strike?: boolean;
}

interface FormattedLine {
  segments: StyledSegment[];
  isHeading: boolean;
  headingLevel: number;
}

function parseInlineMarkdownSegments(line: string): StyledSegment[] {
  const tokenRe = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|~~([^~]+)~~)/g;
  const segments: StyledSegment[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(line)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ text: line.slice(lastIdx, match.index) });
    }
    if (match[2] !== undefined) {
      segments.push({ text: match[2], bold: true });
    } else if (match[3] !== undefined) {
      segments.push({ text: match[3], italic: true });
    } else if (match[4] !== undefined) {
      segments.push({ text: match[4], code: true });
    } else if (match[5] !== undefined) {
      segments.push({ text: match[5], strike: true });
    }
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < line.length) {
    segments.push({ text: line.slice(lastIdx) });
  }
  return segments;
}

function wrapFormattedLines(
  text: string,
  maxCharsPerLine: number,
  maxLines: number,
  parseMarkdown = true
): FormattedLine[] {
  const rawLines = text.replace(/\r\n/g, "\n").split("\n");
  const result: FormattedLine[] = [];

  for (const raw of rawLines) {
    const headingMatch = parseMarkdown ? /^(#{1,6})\s+(.*)$/.exec(raw.trim()) : null;
    const isHeading = Boolean(headingMatch);
    const headingLevel = headingMatch ? headingMatch[1].length : 0;
    const clean = (headingMatch ? headingMatch[2] : raw).trim();
    if (!clean) {
      if (result.length > 0 && result.length < maxLines) {
        result.push({ segments: [], isHeading: false, headingLevel: 0 });
      }
      continue;
    }

    const effectiveMax = isHeading ? Math.max(8, Math.floor(maxCharsPerLine * 0.82)) : maxCharsPerLine;
    const segments = parseMarkdown ? parseInlineMarkdownSegments(clean) : [{ text: clean }];
    let currentLine: StyledSegment[] = [];
    let currentLen = 0;

    const pushCurrentLine = () => {
      if (result.length < maxLines) {
        result.push({ segments: currentLine, isHeading, headingLevel });
      }
      currentLine = [];
      currentLen = 0;
    };

    for (const seg of segments) {
      let rem = seg.text;
      while (rem.length > 0 && result.length < maxLines) {
        const spaceLeft = effectiveMax - currentLen;
        if (rem.length <= spaceLeft) {
          currentLine.push({ ...seg, text: rem });
          currentLen += rem.length;
          rem = "";
        } else if (spaceLeft > 0) {
          let cut = rem.lastIndexOf(" ", spaceLeft);
          if (cut <= 0) {
            if (currentLen > 0) {
              pushCurrentLine();
              rem = rem.trimStart();
              continue;
            }
            cut = spaceLeft;
          }
          const part = rem.slice(0, cut);
          if (part) {
            currentLine.push({ ...seg, text: part });
          }
          pushCurrentLine();
          rem = rem.slice(cut).trimStart();
        } else {
          pushCurrentLine();
          rem = rem.trimStart();
        }
      }
    }

    if (currentLine.length > 0 && result.length < maxLines) {
      pushCurrentLine();
    }
    if (result.length >= maxLines) break;
  }

  return result;
}

function renderStyledSegmentsTspans(segments: StyledSegment[]): string {
  if (segments.length === 0) return "&#160;";
  return segments
    .map((seg) => {
      const escaped = escapeHtml(seg.text);
      if (seg.bold) return `<tspan font-weight="700">${escaped}</tspan>`;
      if (seg.italic) return `<tspan font-style="italic">${escaped}</tspan>`;
      if (seg.code) {
        return `<tspan font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="0.9em">${escaped}</tspan>`;
      }
      if (seg.strike) return `<tspan text-decoration="line-through">${escaped}</tspan>`;
      return escaped;
    })
    .join("");
}

function getNodeExportLabel(node: CanvasNode): string {
  if (node.type === "text") return node.text || "";
  if (node.type === "file") return node.file.split("/").pop() || node.file;
  if (node.type === "link") return node.title || node.url;
  if (node.type === "group") return node.label || "";
  return "";
}

interface CanvasExportTheme {
  bgColor: string;
  dotColor: string;
  lineColor: string;
  cardBg: string;
  stickyBg: string;
  cardBorder: string;
  textColor: string;
  mutedColor: string;
  edgeDefaultColor: string;
  groupSurface: string;
  groupBorder: string;
  groupBadgeBg: string;
  groupBadgeText: string;
  appFontFamily: string;
}

function resolveCssVarRefs(raw: string, styles: CSSStyleDeclaration, depth = 0): string {
  if (!raw || depth > 4 || !raw.includes("var(")) return raw;
  return raw.replace(
    /var\(\s*(--[a-zA-Z0-9-_]+)\s*(?:,\s*([^)]+))?\)/g,
    (_match, varName: string, fallback?: string) => {
      const value = styles.getPropertyValue(varName).trim();
      const chosen = value || (fallback ? fallback.trim() : "");
      if (!chosen) return "";
      return resolveCssVarRefs(chosen, styles, depth + 1);
    }
  );
}

function readComputedCssColor(varName: string, fallback: string, canReadDom: boolean): string {
  if (!canReadDom || typeof document === "undefined" || typeof getComputedStyle === "undefined") {
    return fallback;
  }
  const styles = getComputedStyle(document.documentElement);
  const raw = styles.getPropertyValue(varName).trim();
  if (!raw) return fallback;
  const resolved = resolveCssVarRefs(raw, styles).trim();
  if (!resolved || resolved.includes("var(") || resolved.includes("gradient(")) {
    return fallback;
  }
  if (/^(#|rgb\(|rgba\(|hsl\(|hsla\()/i.test(resolved)) {
    return resolved;
  }
  if (/^\d+(\.\d+)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%(\s*\/\s*[\d.]+)?$/i.test(resolved)) {
    return `hsl(${resolved})`;
  }
  return fallback;
}

function resolveCanvasExportTheme(isDark: boolean): CanvasExportTheme {
  const canReadDom =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark") === isDark;

  const bgFallback = isDark ? "#0f172a" : "#f8fafc";
  const cardFallback = isDark ? "#1e293b" : "#ffffff";
  const borderFallback = isDark ? "#334155" : "#cbd5e1";
  const textFallback = isDark ? "#f1f5f9" : "#0f172a";
  const mutedFallback = isDark ? "#94a3b8" : "#475569";

  const cardBg = readComputedCssColor("--canvas-node-fill", cardFallback, canReadDom);
  const resolvedCard =
    cardBg === cardFallback ? readComputedCssColor("--card", cardFallback, canReadDom) : cardBg;
  const cardBorder = readComputedCssColor("--border", borderFallback, canReadDom);
  const stickyFallback = isDark ? "rgba(234,179,8,0.16)" : "rgba(254,249,195,0.88)";

  let appFontFamily = "system-ui, -apple-system, 'Segoe UI', sans-serif";
  if (canReadDom && typeof document !== "undefined" && typeof getComputedStyle !== "undefined") {
    const rawFont = getComputedStyle(document.documentElement)
      .getPropertyValue("--editor-font-family")
      .trim();
    if (rawFont && !rawFont.includes("var(")) {
      appFontFamily = rawFont;
    }
  }

  return {
    bgColor: readComputedCssColor("--background", bgFallback, canReadDom),
    dotColor: readComputedCssColor(
      "--canvas-dot-color",
      isDark ? "rgba(148,163,184,0.2)" : "rgba(100,116,139,0.22)",
      canReadDom
    ),
    lineColor: readComputedCssColor(
      "--canvas-line-color",
      isDark ? "rgba(148,163,184,0.09)" : "rgba(100,116,139,0.1)",
      canReadDom
    ),
    cardBg: resolvedCard,
    stickyBg: readComputedCssColor("--canvas-sticky-bg", stickyFallback, canReadDom),
    cardBorder,
    textColor: readComputedCssColor("--foreground", textFallback, canReadDom),
    mutedColor: readComputedCssColor("--muted-foreground", mutedFallback, canReadDom),
    edgeDefaultColor: readComputedCssColor(
      "--muted-foreground",
      isDark ? "#64748b" : "#94a3b8",
      canReadDom
    ),
    groupSurface: readComputedCssColor(
      "--canvas-group-bg",
      isDark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.03)",
      canReadDom
    ),
    groupBorder: readComputedCssColor("--canvas-group-border", cardBorder, canReadDom),
    groupBadgeBg: readComputedCssColor(
      "--canvas-group-badge-bg",
      isDark ? "#475569" : "#64748b",
      canReadDom
    ),
    groupBadgeText: readComputedCssColor("--canvas-group-badge-fg", "#ffffff", canReadDom),
    appFontFamily,
  };
}

/**
 * Generates a self-contained, sanitized SVG string for exporting a Canvas board.
 */
export function generateCanvasSvg(
  doc: CanvasDocument,
  options: CanvasExportOptions = {}
): string {
  const isDark = Boolean(options.isDark);
  const padding = options.padding ?? 56;
  const gridStyle = options.gridStyle ?? doc.luno?.grid ?? "dots";
  const baseFontSize = options.baseFontSize ?? 15;
  const strokes = doc.luno?.strokes || [];
  const bounds = computeContentBounds(doc.nodes, strokes) || { x: 0, y: 0, width: 800, height: 600 };

  const viewX = Math.floor(bounds.x - padding);
  const viewY = Math.floor(bounds.y - padding);
  const width = Math.max(320, Math.ceil(bounds.width + padding * 2));
  const height = Math.max(240, Math.ceil(bounds.height + padding * 2));

  const {
    bgColor,
    dotColor,
    lineColor,
    cardBg,
    stickyBg,
    cardBorder,
    textColor,
    mutedColor,
    edgeDefaultColor,
    groupSurface,
    groupBorder,
    groupBadgeBg,
    groupBadgeText,
    appFontFamily,
  } = resolveCanvasExportTheme(isDark);

  const defaultFontCss = options.defaultFontFamily || appFontFamily;

  const resolveFontCss = (fontId?: string): string => {
    if (!fontId) return defaultFontCss;
    if (FONT_FAMILY_CSS[fontId]) return FONT_FAMILY_CSS[fontId];
    const customMatch = options.customFonts?.find((f) => f.id === fontId);
    if (customMatch?.css) return customMatch.css;
    return defaultFontCss;
  };

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewX} ${viewY} ${width} ${height}">`
  );

  // Reusable defs: optional embedded @font-face CSS, card shadow filter, and grid pattern
  const defs: string[] = [];
  if (options.embeddedFontCss) {
    defs.push(`<style>${options.embeddedFontCss}</style>`);
  }
  defs.push(
    `<filter id="luno-card-shadow" x="-8%" y="-8%" width="116%" height="120%"><feDropShadow dx="0" dy="1" stdDeviation="2" flood-color="#000000" flood-opacity="${isDark ? "0.28" : "0.08"}" /></filter>`
  );
  if (gridStyle === "dots") {
    defs.push(
      `<pattern id="luno-grid-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.15" fill="${escapeHtml(dotColor)}" /></pattern>`
    );
  } else if (gridStyle === "lines") {
    defs.push(
      `<pattern id="luno-grid-lines" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="${escapeHtml(lineColor)}" stroke-width="1" /></pattern>`
    );
  }

  const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));
  const groups = doc.nodes.filter((n) => n.type === "group");
  const cards = doc.nodes.filter((n) => n.type !== "group");

  // Add clip paths for embedded image file cards (stickers are borderless and unclipped)
  const safeImageMap = options.imageDataUrls || {};
  for (const node of cards) {
    if (
      node.type === "file" &&
      !isCanvasStickerNode(node) &&
      safeImageMap[node.id]?.startsWith("data:image/")
    ) {
      defs.push(
        `<clipPath id="clip-${escapeHtml(node.id)}"><rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="12" /></clipPath>`
      );
    }
  }

  parts.push(`<defs>${defs.join("")}</defs>`);
  parts.push(`<rect x="${viewX}" y="${viewY}" width="${width}" height="${height}" fill="${escapeHtml(bgColor)}" />`);
  if (gridStyle === "dots") {
    parts.push(`<rect x="${viewX}" y="${viewY}" width="${width}" height="${height}" fill="url(#luno-grid-dots)" />`);
  } else if (gridStyle === "lines") {
    parts.push(`<rect x="${viewX}" y="${viewY}" width="${width}" height="${height}" fill="url(#luno-grid-lines)" />`);
  }

  // 1. Groups first (background)
  for (const grp of groups) {
    const palette = resolveCanvasColorToken(grp.color, isDark);
    const fill = palette?.surface || groupSurface;
    const stroke = palette?.border || groupBorder;
    parts.push(
      `<rect x="${grp.x}" y="${grp.y}" width="${grp.width}" height="${grp.height}" rx="12" fill="${escapeHtml(fill)}" stroke="${escapeHtml(stroke)}" stroke-width="1.5" />`
    );
    if (grp.type === "group" && grp.label) {
      const badgeBg = palette?.accent || groupBadgeBg;
      const badgeText = palette?.badgeText || groupBadgeText;
      const approxWidth = Math.max(54, Math.min(grp.width, grp.label.length * 8.6 + 22));
      const badgeY = grp.y - 28;
      parts.push(
        `<rect x="${grp.x}" y="${badgeY}" width="${approxWidth}" height="22" rx="6" fill="${escapeHtml(badgeBg)}" />`
      );
      parts.push(
        `<text x="${grp.x + 10}" y="${badgeY + 15}" font-family="${escapeHtml(defaultFontCss)}" font-size="13" font-weight="500" fill="${escapeHtml(badgeText)}">${escapeHtml(grp.label)}</text>`
      );
    }
  }

  // 2. Edges
  for (const edge of doc.edges) {
    const fromNode = nodeMap.get(edge.fromNode);
    const toNode = nodeMap.get(edge.toNode);
    if (!fromNode || !toNode) continue;

    const sides = resolveAutoEdgeSides(fromNode, toNode, edge.fromSide, edge.toSide);
    const fromPt = getNodeAnchorPoint(fromNode, sides.fromSide);
    const toPt = getNodeAnchorPoint(toNode, sides.toSide);
    const geom = computeEdgeGeometry(fromPt, sides.fromSide, toPt, sides.toSide, edge.style || "bezier", {
      trimStart: edge.fromEnd === "arrow" ? 5.2 : 0,
      trimEnd: edge.toEnd !== "none" ? 5.2 : 0,
    });
    const palette = resolveCanvasColorToken(edge.color, isDark);
    const stroke = palette?.accent || edgeDefaultColor;
    const dashAttr = edge.dashed ? ' stroke-dasharray="6 4"' : "";

    parts.push(
      `<path d="${geom.path}" fill="none" stroke="${escapeHtml(stroke)}" stroke-width="2"${dashAttr} stroke-linecap="round" />`
    );

    if (edge.toEnd !== "none") {
      parts.push(
        `<polygon points="-8,-3.8 0,0 -8,3.8" fill="${escapeHtml(stroke)}" transform="translate(${toPt.x}, ${toPt.y}) rotate(${geom.toAngleDeg})" />`
      );
    }
    if (edge.fromEnd === "arrow") {
      parts.push(
        `<polygon points="-8,-3.8 0,0 -8,3.8" fill="${escapeHtml(stroke)}" transform="translate(${fromPt.x}, ${fromPt.y}) rotate(${geom.fromAngleDeg})" />`
      );
    }
    if (edge.label) {
      const labelW = Math.max(28, edge.label.length * 7.5 + 12);
      parts.push(
        `<rect x="${geom.midPoint.x - labelW / 2}" y="${geom.midPoint.y - 11}" width="${labelW}" height="22" rx="4" fill="${escapeHtml(bgColor)}" />`
      );
      parts.push(
        `<text x="${geom.midPoint.x}" y="${geom.midPoint.y + 4.5}" text-anchor="middle" font-family="${escapeHtml(defaultFontCss)}" font-size="13" font-weight="500" fill="${escapeHtml(textColor)}">${escapeHtml(edge.label)}</text>`
      );
    }
  }

  // 3. Cards & Shapes
  for (const node of cards) {
    const palette = resolveCanvasColorToken(node.color, isDark);
    const isVector = node.type === "text" && isVectorCanvasShape(node.shape);
    const hasExplicitNoFill = node.fillColor === "none";
    const customFillColor =
      node.fillColor && node.fillColor !== "none"
        ? resolveCanvasColorToken(node.fillColor, isDark)?.accent || node.fillColor
        : null;
    const customBorderColor = node.borderColor
      ? resolveCanvasColorToken(node.borderColor, isDark)?.accent || node.borderColor
      : null;
    const fillOpacity = Math.max(0.1, Math.min(1, (node.fillOpacity ?? 100) / 100));
    const stroke = node.noStroke
      ? "none"
      : customBorderColor || palette?.border || cardBorder;
    const strokeWidth = node.noStroke ? 0 : node.borderWidth ?? 1.5;
    const baseSurface = node.shape === "sticky" ? stickyBg : cardBg;
    const filterAttr = hasExplicitNoFill ? "" : ' filter="url(#luno-card-shadow)"';

    // Embedded image file card or borderless sticker
    const embeddedImageData = node.type === "file" ? safeImageMap[node.id] : undefined;
    if (node.type === "file" && embeddedImageData && embeddedImageData.startsWith("data:image/")) {
      if (isCanvasStickerNode(node)) {
        const rot = node.rotation || 0;
        const cx = node.x + node.width / 2;
        const cy = node.y + node.height / 2;
        const transformAttr =
          Math.abs(rot) > 0.05 ? ` transform="rotate(${rot} ${cx} ${cy})"` : "";
        parts.push(
          `<image href="${embeddedImageData}" x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" preserveAspectRatio="xMidYMid meet"${transformAttr} />`
        );
        continue;
      }
      parts.push(
        `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="12" fill="${escapeHtml(cardBg)}" stroke="${escapeHtml(stroke)}" stroke-width="${strokeWidth}"${filterAttr} />`
      );
      parts.push(
        `<image href="${embeddedImageData}" x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip-${escapeHtml(node.id)})" />`
      );
      const fileLabel = getNodeExportLabel(node);
      if (fileLabel) {
        parts.push(
          `<text x="${node.x + 2}" y="${node.y - 7}" font-family="${escapeHtml(defaultFontCss)}" font-size="12" font-weight="500" fill="${escapeHtml(mutedColor)}">${escapeHtml(fileLabel)}</text>`
        );
      }
      continue;
    }

    if (isVector) {
      const spec = buildCanvasShapeSvgSpec(node.shape, node.width, node.height, 0);
      const mainFill = hasExplicitNoFill
        ? "none"
        : customFillColor || cardBg;
      const mainFillOpacity = customFillColor ? fillOpacity : 1;
      parts.push(`<g transform="translate(${node.x}, ${node.y})"${filterAttr}>`);
      parts.push(
        `<path d="${spec.outlinePath}" fill="${escapeHtml(mainFill)}" fill-opacity="${mainFillOpacity}" stroke="${escapeHtml(stroke)}" stroke-width="${strokeWidth}" stroke-linejoin="round" />`
      );
      if (!customFillColor && !hasExplicitNoFill && palette?.surface) {
        parts.push(`<path d="${spec.outlinePath}" fill="${escapeHtml(palette.surface)}" stroke="none" />`);
      }
      if (!node.noStroke) {
        for (const detail of spec.detailPaths) {
          parts.push(
            `<path d="${detail}" fill="none" stroke="${escapeHtml(stroke)}" stroke-width="${strokeWidth}" stroke-linecap="round" />`
          );
        }
      }
      parts.push("</g>");
    } else {
      const rx = node.shape === "pill" ? Math.min(node.height / 2, 48) : node.shape === "rect" ? 6 : 12;
      const rectFill = hasExplicitNoFill
        ? "none"
        : customFillColor || baseSurface;
      const rectFillOpacity = customFillColor ? fillOpacity : 1;
      parts.push(
        `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="${rx}" fill="${escapeHtml(rectFill)}" fill-opacity="${rectFillOpacity}" stroke="${escapeHtml(stroke)}" stroke-width="${strokeWidth}"${filterAttr} />`
      );
      if (!customFillColor && !hasExplicitNoFill && palette?.surface) {
        parts.push(
          `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="${rx}" fill="${escapeHtml(palette.surface)}" stroke="none" />`
        );
      }
    }

    const label = getNodeExportLabel(node);
    const nodeFontSize =
      node.type === "text"
        ? Math.round(baseFontSize * (node.fontScale || 1))
        : 13;
    const lineHeight = Math.round(nodeFontSize * 1.48);
    const textPad =
      node.type === "text"
        ? getShapeTextPadding(node.shape, node.width, node.height)
        : { top: 14, right: 14, bottom: 14, left: 14 };
    const usableW = Math.max(40, node.width - textPad.left - textPad.right);
    const usableH = Math.max(lineHeight, node.height - textPad.top - textPad.bottom);
    const approxCharW = Math.max(5.5, nodeFontSize * 0.56);
    const maxChars = Math.max(6, Math.floor(usableW / approxCharW));
    const maxLines = Math.max(1, Math.floor(usableH / lineHeight));
    const lines = wrapFormattedLines(label, maxChars, maxLines, node.type === "text");

    const hAlign = node.type === "text" ? node.textAlign || "center" : "left";
    const vAlign = node.type === "text" ? node.verticalAlign || "middle" : "top";
    const textAnchor = hAlign === "center" ? "middle" : hAlign === "right" ? "end" : "start";
    const textX =
      hAlign === "center"
        ? node.x + textPad.left + usableW / 2
        : hAlign === "right"
        ? node.x + node.width - textPad.right
        : node.x + textPad.left;

    const nodeTextColor =
      node.type === "text" && node.textColor
        ? resolveCanvasColorToken(node.textColor, isDark)?.accent || node.textColor
        : null;
    const nodeFontFamily = resolveFontCss(node.type === "text" ? node.fontFamily : undefined);

    const totalBlockH = lines.length * lineHeight;
    const startBaselineY =
      vAlign === "middle"
        ? node.y + textPad.top + (usableH - totalBlockH) / 2 + nodeFontSize * 0.85
        : vAlign === "bottom"
        ? node.y + node.height - textPad.bottom - totalBlockH + nodeFontSize * 0.85
        : node.y + textPad.top + nodeFontSize * 0.85;

    lines.forEach((lineObj, idx) => {
      const ly = Math.round((startBaselineY + idx * lineHeight) * 10) / 10;
      const fillTxt =
        nodeTextColor || (idx === 0 && node.type !== "text" ? mutedColor : textColor);
      const headingScale =
        lineObj.headingLevel === 1
          ? 1.35
          : lineObj.headingLevel === 2
          ? 1.2
          : lineObj.headingLevel >= 3
          ? 1.08
          : 1;
      const lineFontSize = Math.round(nodeFontSize * headingScale * 10) / 10;
      const weight = lineObj.isHeading || (idx === 0 && node.type !== "text") ? "600" : "400";
      const contentMarkup = renderStyledSegmentsTspans(lineObj.segments);
      parts.push(
        `<text x="${textX}" y="${ly}" text-anchor="${textAnchor}" font-family="${escapeHtml(nodeFontFamily)}" font-size="${lineFontSize}" font-weight="${weight}" fill="${escapeHtml(fillTxt)}">${contentMarkup}</text>`
      );
    });
  }

  // 4. Freehand strokes & drawn vector shapes
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    const palette = resolveCanvasColorToken(stroke.color, isDark);
    const strokeColor = palette?.accent || textColor;
    const opacity = stroke.opacity ?? (stroke.tool === "highlighter" ? 0.4 : 1);
    const strokeLocal = getStrokeLocalBounds(stroke);
    const strokeRot = stroke.rotation || 0;
    const strokeTransformAttr =
      strokeLocal && Math.abs(strokeRot) > 0.01
        ? ` transform="rotate(${strokeRot} ${strokeLocal.x + strokeLocal.width / 2} ${strokeLocal.y + strokeLocal.height / 2})"`
        : "";

    if ((stroke.tool === "rectangle" || stroke.tool === "circle") && stroke.points.length >= 2) {
      const local = strokeLocal;
      if (!local) continue;
      const cx = local.x + local.width / 2;
      const cy = local.y + local.height / 2;
      const hasFill = Boolean(stroke.fillColor && stroke.fillColor !== "none");
      const fillCol = hasFill
        ? resolveCanvasColorToken(stroke.fillColor || undefined, isDark)?.accent || stroke.fillColor!
        : "none";
      const fillOp = hasFill ? Math.max(0.05, Math.min(1, (stroke.fillOpacity ?? 100) / 100)) : 0;
      const strokeAttr = stroke.noStroke
        ? ' stroke="none"'
        : ` stroke="${escapeHtml(strokeColor)}" stroke-width="${stroke.width}" stroke-linejoin="round"`;
      const fillAttr = hasFill
        ? ` fill="${escapeHtml(fillCol)}" fill-opacity="${fillOp}"`
        : ' fill="none"';

      if (stroke.tool === "rectangle") {
        parts.push(
          `<rect x="${local.x}" y="${local.y}" width="${local.width}" height="${local.height}"${fillAttr}${strokeAttr} opacity="${opacity}"${strokeTransformAttr} />`
        );
      } else {
        parts.push(
          `<ellipse cx="${cx}" cy="${cy}" rx="${local.width / 2}" ry="${local.height / 2}"${fillAttr}${strokeAttr} opacity="${opacity}"${strokeTransformAttr} />`
        );
      }
      continue;
    }

    if ((stroke.tool === "line" || stroke.tool === "arrow") && stroke.points.length >= 2) {
      const start = stroke.points[0];
      const end = stroke.points[stroke.points.length - 1];
      parts.push(
        `<line x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="${escapeHtml(strokeColor)}" stroke-width="${stroke.width}" stroke-opacity="${opacity}" stroke-linecap="round"${strokeTransformAttr} />`
      );
      if (stroke.tool === "arrow") {
        const head = computeArrowHeadPoints(start, end, stroke.width);
        if (head) {
          parts.push(
            `<path d="M ${head.wing1.x} ${head.wing1.y} L ${end.x} ${end.y} L ${head.wing2.x} ${head.wing2.y}" fill="none" stroke="${escapeHtml(strokeColor)}" stroke-width="${stroke.width}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round"${strokeTransformAttr} />`
          );
        }
      }
      continue;
    }

    if (stroke.points.length === 1) {
      const dotRadius =
        stroke.tool === "pen" && hasStrokePressureData(stroke)
          ? Math.max(0.75, (stroke.width * getPressureWidthScale(stroke.points[0].p)) / 2)
          : Math.max(1, stroke.width / 2);
      parts.push(
        `<circle cx="${stroke.points[0].x}" cy="${stroke.points[0].y}" r="${Math.round(dotRadius * 100) / 100}" fill="${escapeHtml(strokeColor)}" fill-opacity="${opacity}" />`
      );
      continue;
    }

    if (hasStrokePressureData(stroke)) {
      const outline = buildPressureStrokeOutline(stroke.points, stroke.width);
      const outlinePath = buildPressureStrokeSvgPath(outline);
      if (outlinePath) {
        parts.push(
          `<path d="${outlinePath}" fill="${escapeHtml(strokeColor)}" fill-opacity="${opacity}" stroke="none"${strokeTransformAttr} />`
        );
        continue;
      }
    }

    // Smooth quadratic Bézier midpoint curve matching CanvasBackgroundLayer
    const pts = stroke.points;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = Math.round(((pts[i].x + pts[i + 1].x) / 2) * 100) / 100;
      const midY = Math.round(((pts[i].y + pts[i + 1].y) / 2) * 100) / 100;
      d += ` Q ${pts[i].x} ${pts[i].y} ${midX} ${midY}`;
    }
    const lastPt = pts[pts.length - 1];
    d += ` L ${lastPt.x} ${lastPt.y}`;
    parts.push(
      `<path d="${d}" fill="none" stroke="${escapeHtml(strokeColor)}" stroke-width="${stroke.width}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round"${strokeTransformAttr} />`
    );
  }

  parts.push("</svg>");
  return parts.join("\n");
}

/**
 * Renders the exported SVG onto an offscreen canvas at 2x scale and returns a PNG Blob.
 */
export async function exportCanvasAsPngBlob(
  doc: CanvasDocument,
  options: CanvasExportOptions = {}
): Promise<Blob | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") return null;
  const svgString = generateCanvasSvg(doc, options);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = (err) => reject(err);
      el.src = svgUrl;
    });

    const scale = 2;
    const maxDim = 8192;
    const targetW = Math.min(maxDim, Math.max(1, Math.round(img.naturalWidth * scale)));
    const targetH = Math.min(maxDim, Math.max(1, Math.round(img.naturalHeight * scale)));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
