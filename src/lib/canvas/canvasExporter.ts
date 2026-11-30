import type { CanvasDocument, CanvasNode } from "./canvasTypes";
import { computeContentBounds, computeEdgeGeometry, getNodeAnchorPoint, resolveAutoEdgeSides, resolveCanvasColorToken } from "./canvasGeometry";
import { buildCanvasShapeSvgSpec, isCenteredShapeText, isVectorCanvasShape } from "./canvasShapes";
import { escapeHtml } from "@/lib/htmlUtils";

export interface CanvasExportOptions {
  isDark?: boolean;
  title?: string;
  padding?: number;
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const rawLines = text.replace(/\r\n/g, "\n").split("\n");
  const result: string[] = [];

  for (const raw of rawLines) {
    const clean = raw.replace(/^#+\s+/, "").trim();
    if (!clean) {
      if (result.length > 0 && result.length < maxLines) result.push("");
      continue;
    }
    let remaining = clean;
    while (remaining.length > maxCharsPerLine && result.length < maxLines) {
      let cut = remaining.lastIndexOf(" ", maxCharsPerLine);
      if (cut <= 0) cut = maxCharsPerLine;
      result.push(remaining.slice(0, cut));
      remaining = remaining.slice(cut).trimStart();
    }
    if (remaining && result.length < maxLines) {
      result.push(remaining);
    }
    if (result.length >= maxLines) break;
  }

  return result;
}

function getNodeExportLabel(node: CanvasNode): string {
  if (node.type === "text") return node.text || "";
  if (node.type === "file") return `${node.file}${node.subpath || ""}`;
  if (node.type === "link") return node.title || node.url;
  if (node.type === "group") return node.label || "";
  return "";
}

/**
 * Generates a self-contained, sanitized SVG string for exporting a Canvas board.
 */
export function generateCanvasSvg(
  doc: CanvasDocument,
  options: CanvasExportOptions = {}
): string {
  const isDark = Boolean(options.isDark);
  const padding = options.padding ?? 48;
  const strokes = doc.luno?.strokes || [];
  const bounds = computeContentBounds(doc.nodes, strokes) || { x: 0, y: 0, width: 800, height: 600 };

  const viewX = Math.floor(bounds.x - padding);
  const viewY = Math.floor(bounds.y - padding);
  const width = Math.max(320, Math.ceil(bounds.width + padding * 2));
  const height = Math.max(240, Math.ceil(bounds.height + padding * 2));

  const bgColor = isDark ? "#0f172a" : "#f8fafc";
  const cardBg = isDark ? "#1e293b" : "#ffffff";
  const cardBorder = isDark ? "#334155" : "#cbd5e1";
  const textColor = isDark ? "#f1f5f9" : "#0f172a";
  const mutedColor = isDark ? "#94a3b8" : "#475569";
  const edgeDefaultColor = isDark ? "#64748b" : "#94a3b8";

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewX} ${viewY} ${width} ${height}">`
  );
  parts.push(`<rect x="${viewX}" y="${viewY}" width="${width}" height="${height}" fill="${bgColor}" />`);

  // 1. Groups first (background)
  const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));
  const groups = doc.nodes.filter((n) => n.type === "group");
  const cards = doc.nodes.filter((n) => n.type !== "group");

  for (const grp of groups) {
    const palette = resolveCanvasColorToken(grp.color, isDark);
    const fill = palette?.surface || (isDark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.03)");
    const stroke = palette?.border || cardBorder;
    parts.push(
      `<rect x="${grp.x}" y="${grp.y}" width="${grp.width}" height="${grp.height}" rx="12" fill="${escapeHtml(fill)}" stroke="${escapeHtml(stroke)}" stroke-width="1.5" />`
    );
    if (grp.type === "group" && grp.label) {
      const badgeBg = palette?.accent || (isDark ? "#475569" : "#64748b");
      const badgeText = palette?.badgeText || "#ffffff";
      const approxWidth = Math.max(48, Math.min(grp.width, grp.label.length * 8 + 20));
      const badgeY = grp.y - 26;
      parts.push(
        `<rect x="${grp.x}" y="${badgeY}" width="${approxWidth}" height="21" rx="6" fill="${escapeHtml(badgeBg)}" />`
      );
      parts.push(
        `<text x="${grp.x + 10}" y="${badgeY + 14.5}" font-family="system-ui, sans-serif" font-size="12.5" font-weight="500" fill="${escapeHtml(badgeText)}">${escapeHtml(grp.label)}</text>`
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
      trimStart: edge.fromEnd === "arrow" ? 4.8 : 0,
      trimEnd: edge.toEnd !== "none" ? 4.8 : 0,
    });
    const palette = resolveCanvasColorToken(edge.color, isDark);
    const stroke = palette?.accent || edgeDefaultColor;
    const dashAttr = edge.dashed ? ' stroke-dasharray="6 4"' : "";

    parts.push(
      `<path d="${geom.path}" fill="none" stroke="${escapeHtml(stroke)}" stroke-width="1.6"${dashAttr} stroke-linecap="round" />`
    );

    if (edge.toEnd !== "none") {
      parts.push(
        `<polygon points="-7,-3.4 0,0 -7,3.4" fill="${escapeHtml(stroke)}" transform="translate(${toPt.x}, ${toPt.y}) rotate(${geom.toAngleDeg})" />`
      );
    }
    if (edge.fromEnd === "arrow") {
      parts.push(
        `<polygon points="-7,-3.4 0,0 -7,3.4" fill="${escapeHtml(stroke)}" transform="translate(${fromPt.x}, ${fromPt.y}) rotate(${geom.fromAngleDeg})" />`
      );
    }
    if (edge.label) {
      const labelW = Math.max(40, edge.label.length * 7 + 12);
      parts.push(
        `<rect x="${geom.midPoint.x - labelW / 2}" y="${geom.midPoint.y - 12}" width="${labelW}" height="24" rx="6" fill="${bgColor}" />`
      );
      parts.push(
        `<text x="${geom.midPoint.x}" y="${geom.midPoint.y + 4}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="${textColor}">${escapeHtml(edge.label)}</text>`
      );
    }
  }

  // 3. Cards & Shapes
  for (const node of cards) {
    const palette = resolveCanvasColorToken(node.color, isDark);
    const fill = palette?.surface || cardBg;
    const stroke = palette?.border || cardBorder;
    const isVector = node.type === "text" && isVectorCanvasShape(node.shape);

    if (isVector) {
      const spec = buildCanvasShapeSvgSpec(node.shape, node.width, node.height, 0);
      parts.push(`<g transform="translate(${node.x}, ${node.y})">`);
      parts.push(
        `<path d="${spec.outlinePath}" fill="${cardBg}" stroke="${escapeHtml(stroke)}" stroke-width="1.5" stroke-linejoin="round" />`
      );
      if (palette?.surface) {
        parts.push(`<path d="${spec.outlinePath}" fill="${escapeHtml(fill)}" />`);
      }
      for (const detail of spec.detailPaths) {
        parts.push(
          `<path d="${detail}" fill="none" stroke="${escapeHtml(stroke)}" stroke-width="1.5" stroke-linecap="round" />`
        );
      }
      parts.push("</g>");
    } else {
      const rx = node.shape === "pill" ? Math.min(node.height / 2, 40) : node.shape === "rect" ? 8 : 14;
      parts.push(
        `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="${rx}" fill="${cardBg}" stroke="${escapeHtml(stroke)}" stroke-width="1.5" />`
      );
      if (palette?.surface) {
        parts.push(
          `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="${rx}" fill="${escapeHtml(fill)}" />`
        );
      }
    }

    const label = getNodeExportLabel(node);
    const maxChars = Math.max(10, Math.floor((node.width - (isVector ? 44 : 28)) / 7.5));
    const maxLines = Math.max(1, Math.floor((node.height - 28) / 18));
    const lines = wrapTextLines(label, maxChars, maxLines);
    const centerText = node.type === "text" && isCenteredShapeText(node.shape);

    lines.forEach((line, idx) => {
      const ly = centerText
        ? node.y + node.height / 2 - ((lines.length - 1) * 18) / 2 + idx * 18 + 4
        : node.y + 26 + idx * 18;
      const fillTxt = idx === 0 && node.type !== "text" ? mutedColor : textColor;
      const weight = idx === 0 ? "600" : "400";
      if (centerText) {
        parts.push(
          `<text x="${node.x + node.width / 2}" y="${ly}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="${weight}" fill="${fillTxt}">${escapeHtml(line)}</text>`
        );
      } else {
        parts.push(
          `<text x="${node.x + 14}" y="${ly}" font-family="system-ui, sans-serif" font-size="12.5" font-weight="${weight}" fill="${fillTxt}">${escapeHtml(line)}</text>`
        );
      }
    });
  }

  // 4. Freehand strokes
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    const palette = resolveCanvasColorToken(stroke.color, isDark);
    const strokeColor = palette?.accent || textColor;
    const opacity = stroke.opacity ?? (stroke.tool === "highlighter" ? 0.35 : 1);
    const d = stroke.points
      .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
      .join(" ");
    parts.push(
      `<path d="${d}" fill="none" stroke="${escapeHtml(strokeColor)}" stroke-width="${stroke.width}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round" />`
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
