import React, { useId, useMemo } from "react";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import {
  LUNO_AI_LOGO_GRADIENT_SPECS,
  LUNO_AI_LOGO_PATHS,
  LUNO_AI_LOGO_VIEWBOX,
  resolveLunoAiLogoPalette,
  type LunoLogoThemeId,
} from "@/lib/lunoLogoPalette";

export type LunoAiLogoAnimation = "none" | "idle" | "idle-play" | "thinking";

interface LunoAiLogoIconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
  /** Optional explicit accent theme override (defaults to active app theme). */
  theme?: LunoLogoThemeId;
  /** Optional explicit custom hex accent override (used when theme is `"custom"`). */
  customAccentColor?: string;
  /** Optional SVG animation state matching `luno-ai-idle.svg`, `luno-ai-idle-play.svg`, and `luno-ai-thinking.svg`. */
  animation?: LunoAiLogoAnimation;
}

/**
 * Theme-adaptive Luno AI crescent-chat mark derived verbatim from `luno-ai-sparkle.svg`,
 * with optional idle/idle-play/thinking SVG animations.
 * Computes perceptually harmonious gradients for every preset accent theme and custom
 * accent color (keeping exact original stops for `"emerald"`), matching `LunoLogoIcon`.
 */
export function LunoAiLogoIcon({
  className = "h-9 w-9",
  theme,
  customAccentColor,
  animation = "none",
  ...props
}: LunoAiLogoIconProps) {
  const uid = useId().replace(/:/g, "");
  const appSettings = useAppSettingsSafe();
  const activeTheme: LunoLogoThemeId = theme ?? appSettings?.settings?.theme ?? "emerald";
  const activeCustomColor = customAccentColor ?? appSettings?.settings?.customAccentColor;

  const palette = useMemo(
    () => resolveLunoAiLogoPalette(activeTheme, activeCustomColor),
    [activeTheme, activeCustomColor]
  );

  const hasLabel = Boolean(props["aria-label"] || props["aria-labelledby"]);

  const mintId = `${uid}-ai-mint`;
  const lightId = `${uid}-ai-light`;
  const sparkleId = `${uid}-ai-sparkle`;

  const animationRootClass =
    animation === "thinking"
      ? "luno-ai-thinking"
      : animation === "idle-play"
        ? "luno-play"
        : animation === "idle"
          ? "luno-ai-idle"
          : "";
  const bodyGroupClass =
    animation === "thinking"
      ? "luno-thinking-body"
      : animation === "idle-play"
        ? "play-body"
        : animation === "idle"
          ? "luno-idle-body"
          : undefined;
  const eyesGroupClass = animation === "idle-play" ? "play-eyes" : undefined;
  const eyesClass = animation === "idle" ? "luno-idle-eyes" : undefined;
  const sparkleGroupClass =
    animation === "thinking"
      ? "luno-thinking-sparkle"
      : animation === "idle-play"
        ? "play-spark"
        : animation === "idle"
          ? "luno-idle-sparkle"
          : undefined;

  return (
    <svg
      className={animationRootClass ? `${animationRootClass} overflow-visible ${className}` : className}
      data-luno-ai-logo-animation={animation}
      viewBox={LUNO_AI_LOGO_VIEWBOX}
      preserveAspectRatio="xMidYMid meet"
      xmlns="http://www.w3.org/2000/svg"
      role={hasLabel ? "img" : undefined}
      aria-hidden={hasLabel ? undefined : true}
      {...props}
    >
      <defs>
        <linearGradient
          id={mintId}
          gradientUnits="userSpaceOnUse"
          x1={LUNO_AI_LOGO_GRADIENT_SPECS.mint.x1}
          y1={LUNO_AI_LOGO_GRADIENT_SPECS.mint.y1}
          x2={LUNO_AI_LOGO_GRADIENT_SPECS.mint.x2}
          y2={LUNO_AI_LOGO_GRADIENT_SPECS.mint.y2}
        >
          <stop offset={LUNO_AI_LOGO_GRADIENT_SPECS.mint.offsets[0]} stopColor={palette.mint[0]} />
          <stop offset={LUNO_AI_LOGO_GRADIENT_SPECS.mint.offsets[1]} stopColor={palette.mint[1]} />
          <stop offset={LUNO_AI_LOGO_GRADIENT_SPECS.mint.offsets[2]} stopColor={palette.mint[2]} />
        </linearGradient>
        <radialGradient
          id={lightId}
          gradientUnits="userSpaceOnUse"
          cx={LUNO_AI_LOGO_GRADIENT_SPECS.light.cx}
          cy={LUNO_AI_LOGO_GRADIENT_SPECS.light.cy}
          r={LUNO_AI_LOGO_GRADIENT_SPECS.light.r}
          gradientTransform={LUNO_AI_LOGO_GRADIENT_SPECS.light.gradientTransform}
        >
          <stop stopColor={palette.light} stopOpacity={LUNO_AI_LOGO_GRADIENT_SPECS.light.opacity} />
          <stop offset="1" stopColor={palette.light} stopOpacity="0" />
        </radialGradient>
        <linearGradient
          id={sparkleId}
          gradientUnits="userSpaceOnUse"
          x1={LUNO_AI_LOGO_GRADIENT_SPECS.sparkle.x1}
          y1={LUNO_AI_LOGO_GRADIENT_SPECS.sparkle.y1}
          x2={LUNO_AI_LOGO_GRADIENT_SPECS.sparkle.x2}
          y2={LUNO_AI_LOGO_GRADIENT_SPECS.sparkle.y2}
        >
          <stop offset={LUNO_AI_LOGO_GRADIENT_SPECS.sparkle.offsets[0]} stopColor={palette.sparkle[0]} />
          <stop offset={LUNO_AI_LOGO_GRADIENT_SPECS.sparkle.offsets[1]} stopColor={palette.sparkle[1]} />
        </linearGradient>
      </defs>
      <g className={bodyGroupClass}>
        <path fill={`url(#${mintId})`} d={LUNO_AI_LOGO_PATHS.body} />
        <path fill={`url(#${lightId})`} d={LUNO_AI_LOGO_PATHS.body} />
        <g className={eyesGroupClass}>
          <path className={eyesClass} fill="#FFFFFF" d={LUNO_AI_LOGO_PATHS.eyes} />
        </g>
      </g>
      <g className={sparkleGroupClass}>
        <path transform="translate(1 -2)" fill={`url(#${sparkleId})`} d={LUNO_AI_LOGO_PATHS.sparkle} />
      </g>
    </svg>
  );
}
