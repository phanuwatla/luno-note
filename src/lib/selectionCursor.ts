/**
 * Shared PDF-Editor / Figma-style selection cursor utilities
 * (curved double-arrow outer-corner rotate cursor & rotation-aware 8-direction resize cursors)
 * reused across Markdown Editor stickers and Infinite Canvas shapes/stickers.
 */

const ROTATE_CURSOR_CACHE = new Map<number, string>();

export type SelectionResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export const SELECTION_RESIZE_HANDLE_ANGLES: Record<SelectionResizeHandle, number> = {
  e: 0,
  se: 45,
  s: 90,
  sw: 135,
  w: 180,
  nw: 225,
  n: 270,
  ne: 315,
};

export function getFigmaRotateCursor(angleDeg: number): string {
  const snapped = (((Math.round(angleDeg / 15) * 15) % 360) + 360) % 360;
  const cached = ROTATE_CURSOR_CACHE.get(snapped);
  if (cached) return cached;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 20 20">` +
    `<g transform="rotate(${snapped} 10 10)">` +
    `<path d="M17.2 5.5L12.8 2.4V4.6A8.9 8.9 0 0 0 4.6 12.8H2.4L5.5 17.2L8.6 12.8H6.4A7.1 7.1 0 0 1 12.8 6.4V8.6Z" fill="#ffffff" stroke="#000000" stroke-width="1.5" stroke-linejoin="round" paint-order="stroke"/>` +
    `</g></svg>`;
  const value = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 9 9, grab`;
  ROTATE_CURSOR_CACHE.set(snapped, value);
  return value;
}

export function getRotateCursorForPoint(
  center: { x: number; y: number },
  point: { x: number; y: number }
): string {
  const deg = (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI + 135;
  return getFigmaRotateCursor(deg);
}

export function getRotatedResizeCursor(
  handle: SelectionResizeHandle,
  rotationDeg = 0
): string {
  const base = SELECTION_RESIZE_HANDLE_ANGLES[handle];
  const bucket = (((Math.round((base + rotationDeg) / 45) * 45) % 180) + 180) % 180;
  if (bucket === 0) return "ew-resize";
  if (bucket === 45) return "nwse-resize";
  if (bucket === 90) return "ns-resize";
  return "nesw-resize";
}

export interface AnchoredProportionalResizeInput {
  handle: SelectionResizeHandle;
  /** Initial box center X in parent/world coordinates */
  centerX: number;
  /** Initial box center Y in parent/world coordinates */
  centerY: number;
  /** Initial unrotated box width (> 0) */
  width: number;
  /** Initial unrotated box height (> 0) */
  height: number;
  /** Clockwise rotation angle in degrees */
  rotationDeg?: number;
  /** Pointer displacement in parent/world coordinates */
  dx: number;
  dy: number;
  minWidth: number;
  maxWidth?: number;
  /** Optional snap increment for width (e.g. 12px grid) */
  snapWidthStep?: number;
  /**
   * Optional exact height calculator for boxes with fixed inner padding (e.g. `p-[3px]`).
   * Defaults to proportional `nextWidth * (height / width)`.
   */
  heightForWidth?: (nextWidth: number) => number;
}

export interface AnchoredResizeResult {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

/**
 * Computes proportional resize around a rotation-aware opposite anchor point so that
 * dragging ANY of the 8 handles at ANY rotation angle always expands strictly toward
 * the dragged handle while keeping the opposite corner/edge midpoint pinned in place.
 */
export function computeAnchoredProportionalResize(
  input: AnchoredProportionalResizeInput
): AnchoredResizeResult {
  const {
    handle,
    centerX,
    centerY,
    width,
    height,
    rotationDeg = 0,
    dx,
    dy,
    minWidth,
    maxWidth = Number.POSITIVE_INFINITY,
    snapWidthStep,
    heightForWidth,
  } = input;

  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const hx = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
  const hy = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;

  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Transform pointer delta from world/parent frame into the box's unrotated local frame: R(-rot) * (dx, dy)
  const localDx = dx * cos + dy * sin;
  const localDy = -dx * sin + dy * cos;

  // Vector from opposite anchor to initial handle in local frame: (hx * safeW, hy * safeH)
  const anchorToHandleX = hx * safeW;
  const anchorToHandleY = hy * safeH;
  const diagSq = anchorToHandleX * anchorToHandleX + anchorToHandleY * anchorToHandleY;

  const rawScale =
    diagSq > 0
      ? 1 + (anchorToHandleX * localDx + anchorToHandleY * localDy) / diagSq
      : 1;

  let nextWidth = safeW * rawScale;
  if (snapWidthStep && snapWidthStep > 0) {
    nextWidth = Math.round(nextWidth / snapWidthStep) * snapWidthStep;
  } else {
    nextWidth = Math.round(nextWidth);
  }
  nextWidth = Math.max(minWidth, Math.min(maxWidth, nextWidth));

  const nextHeight = heightForWidth
    ? heightForWidth(nextWidth)
    : (nextWidth * safeH) / safeW;

  const deltaW = nextWidth - safeW;
  const deltaH = nextHeight - safeH;

  // Shift center in local frame by half the growth toward the dragged handle so the opposite anchor moves by 0
  const shiftLocalX = 0.5 * hx * deltaW;
  const shiftLocalY = 0.5 * hy * deltaH;

  // Rotate local center shift back into world/parent frame: R(+rot) * shiftLocal
  const shiftWorldX = shiftLocalX * cos - shiftLocalY * sin;
  const shiftWorldY = shiftLocalX * sin + shiftLocalY * cos;

  return {
    centerX: centerX + shiftWorldX,
    centerY: centerY + shiftWorldY,
    width: nextWidth,
    height: nextHeight,
  };
}

export interface AnchoredRectResizeInput {
  handle: SelectionResizeHandle;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg?: number;
  dx: number;
  dy: number;
  minWidth: number;
  minHeight: number;
  snapGrid?: number;
}

export interface AnchoredRectResizeResult {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes independent width/height resize around a rotation-aware opposite anchor point
 * (used by Canvas nodes/shapes so rotated or unrotated boxes expand strictly toward the dragged handle).
 */
export function computeAnchoredRectResize(
  input: AnchoredRectResizeInput
): AnchoredRectResizeResult {
  const {
    handle,
    x,
    y,
    width,
    height,
    rotationDeg = 0,
    dx,
    dy,
    minWidth,
    minHeight,
    snapGrid,
  } = input;

  const hx = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
  const hy = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;

  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const localDx = dx * cos + dy * sin;
  const localDy = -dx * sin + dy * cos;

  let nextW = hx !== 0 ? Math.max(minWidth, width + hx * localDx) : width;
  let nextH = hy !== 0 ? Math.max(minHeight, height + hy * localDy) : height;

  if (snapGrid && snapGrid > 0) {
    if (hx !== 0) nextW = Math.max(minWidth, Math.round(nextW / snapGrid) * snapGrid);
    if (hy !== 0) nextH = Math.max(minHeight, Math.round(nextH / snapGrid) * snapGrid);
  }

  const deltaW = nextW - width;
  const deltaH = nextH - height;

  const shiftLocalX = 0.5 * hx * deltaW;
  const shiftLocalY = 0.5 * hy * deltaH;

  const shiftWorldX = shiftLocalX * cos - shiftLocalY * sin;
  const shiftWorldY = shiftLocalX * sin + shiftLocalY * cos;

  const centerX = x + width / 2 + shiftWorldX;
  const centerY = y + height / 2 + shiftWorldY;

  return {
    x: centerX - nextW / 2,
    y: centerY - nextH / 2,
    width: nextW,
    height: nextH,
  };
}
