import React from "react";
import { useAppSettingsSafe, useEditorBackground } from "@/hooks/useAppSettings";

export interface EditorBackgroundLayerProps {
  /** Optional explicit image URL override (e.g. for live Settings preview). */
  imageUrlOverride?: string | null;
  /** Optional explicit enabled override. */
  enabledOverride?: boolean;
  /** Optional explicit opacity override (5..100). */
  opacityOverride?: number;
  /** Optional explicit blur override in px (0..24). */
  blurOverride?: number;
  /** Optional explicit fit override. */
  fitOverride?: "cover" | "contain" | "tile";
  /** Optional explicit position override. */
  positionOverride?: "center" | "top" | "bottom";
  /** Optional extra className on the wrapper. */
  className?: string;
}

function resolveBackgroundPosition(position: "center" | "top" | "bottom"): string {
  if (position === "top") return "center top";
  if (position === "bottom") return "center bottom";
  return "center center";
}

/**
 * Shared non-interactive background image layer rendered behind all Luno Note editors
 * (Markdown/TipTap, Plain Text, HTML/CSS/JS CodeMirror, Canvas, PDF, and Media views).
 */
export const EditorBackgroundLayer = React.memo(function EditorBackgroundLayer({
  imageUrlOverride,
  enabledOverride,
  opacityOverride,
  blurOverride,
  fitOverride,
  positionOverride,
  className = "",
}: EditorBackgroundLayerProps) {
  const settingsCtx = useAppSettingsSafe();
  const settings = settingsCtx?.settings;

  const isEnabled =
    enabledOverride !== undefined
      ? enabledOverride
      : Boolean(settings?.editorBackgroundEnabled && settings?.editorBackgroundImage);

  const { imageUrl: storedImageUrl } = useEditorBackground(
    imageUrlOverride !== undefined
      ? undefined
      : isEnabled
      ? settings?.editorBackgroundImage
      : undefined
  );

  const effectiveUrl = imageUrlOverride !== undefined ? imageUrlOverride : storedImageUrl;

  if (!isEnabled || !effectiveUrl) {
    return null;
  }

  const opacityPct = Math.min(
    100,
    Math.max(5, opacityOverride ?? settings?.editorBackgroundOpacity ?? 25)
  );
  const blurPx = Math.min(24, Math.max(0, blurOverride ?? settings?.editorBackgroundBlur ?? 0));
  const fit = fitOverride ?? settings?.editorBackgroundFit ?? "cover";
  const position = positionOverride ?? settings?.editorBackgroundPosition ?? "center";

  const backgroundSize = fit === "tile" ? "auto" : fit;
  const backgroundRepeat = fit === "tile" ? "repeat" : "no-repeat";
  const backgroundPosition = resolveBackgroundPosition(position);

  // Scale slightly when blurred in cover mode to avoid soft transparent edges
  const scaleTransform = blurPx > 0 && fit === "cover" ? "scale(1.06)" : undefined;

  return (
    <div
      aria-hidden="true"
      data-editor-background-layer="true"
      data-bg-fit={fit}
      data-bg-position={position}
      className={`pointer-events-none select-none absolute inset-0 z-0 overflow-hidden ${className}`}
    >
      <div
        data-editor-background-image="true"
        className="absolute inset-0"
        style={{
          backgroundImage: `url("${effectiveUrl}")`,
          backgroundSize,
          backgroundRepeat,
          backgroundPosition,
          opacity: opacityPct / 100,
          filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
          transform: scaleTransform,
        }}
      />
    </div>
  );
});
