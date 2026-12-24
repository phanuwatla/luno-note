import React, { useId, useMemo } from "react";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import {
  LUNO_LOGO_GRADIENT_SPECS,
  LUNO_LOGO_PATHS,
  LUNO_LOGO_VIEWBOX,
  resolveLunoLogoPalette,
  type LunoLogoThemeId,
  type LunoLogoThreeStops,
} from "@/lib/lunoLogoPalette";

interface LunoLogoIconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
  /** Optional explicit accent theme override (defaults to active app theme). */
  theme?: LunoLogoThemeId;
  /** Optional explicit custom hex accent override (used when theme is `"custom"`). */
  customAccentColor?: string;
}

/**
 * Theme-adaptive Luno app logo derived verbatim from `public/luno_icon.svg`
 * (`luno-app-mark.svg`). Computes perceptually harmonious isometric gradients
 * for every preset accent theme and custom accent color (keeping exact original
 * stops for `"emerald"`), without CSS `hue-rotate` distortion.
 */
export function LunoLogoIcon({
  className = "h-5 w-5",
  theme,
  customAccentColor,
  ...props
}: LunoLogoIconProps) {
  const uid = useId().replace(/:/g, "");
  const appSettings = useAppSettingsSafe();
  const activeTheme: LunoLogoThemeId = theme ?? appSettings?.settings?.theme ?? "emerald";
  const activeCustomColor = customAccentColor ?? appSettings?.settings?.customAccentColor;

  const palette = useMemo(
    () => resolveLunoLogoPalette(activeTheme, activeCustomColor),
    [activeTheme, activeCustomColor]
  );

  const hasLabel = Boolean(props["aria-label"] || props["aria-labelledby"]);

  const renderStops = (stops: LunoLogoThreeStops, offsets: readonly [string, string, string]) =>
    stops.map((color, idx) => (
      <stop key={offsets[idx]} offset={offsets[idx]} stopColor={color} />
    ));

  const mintTopId = `${uid}-mint-top`;
  const lidId = `${uid}-lid`;
  const baseId = `${uid}-base`;

  return (
    <svg
      className={className}
      viewBox={LUNO_LOGO_VIEWBOX}
      preserveAspectRatio="xMidYMid meet"
      xmlns="http://www.w3.org/2000/svg"
      role={hasLabel ? "img" : undefined}
      aria-hidden={hasLabel ? undefined : true}
      {...props}
    >
      <defs>
        <linearGradient
          id={mintTopId}
          x1={LUNO_LOGO_GRADIENT_SPECS.mintTop.x1}
          y1={LUNO_LOGO_GRADIENT_SPECS.mintTop.y1}
          x2={LUNO_LOGO_GRADIENT_SPECS.mintTop.x2}
          y2={LUNO_LOGO_GRADIENT_SPECS.mintTop.y2}
          gradientUnits="userSpaceOnUse"
        >
          {renderStops(palette.mintTop, LUNO_LOGO_GRADIENT_SPECS.mintTop.offsets)}
        </linearGradient>
        <linearGradient
          id={lidId}
          x1={LUNO_LOGO_GRADIENT_SPECS.lid.x1}
          y1={LUNO_LOGO_GRADIENT_SPECS.lid.y1}
          x2={LUNO_LOGO_GRADIENT_SPECS.lid.x2}
          y2={LUNO_LOGO_GRADIENT_SPECS.lid.y2}
          gradientUnits="userSpaceOnUse"
        >
          {renderStops(palette.lid, LUNO_LOGO_GRADIENT_SPECS.lid.offsets)}
        </linearGradient>
        <linearGradient
          id={baseId}
          x1={LUNO_LOGO_GRADIENT_SPECS.base.x1}
          y1={LUNO_LOGO_GRADIENT_SPECS.base.y1}
          x2={LUNO_LOGO_GRADIENT_SPECS.base.x2}
          y2={LUNO_LOGO_GRADIENT_SPECS.base.y2}
          gradientUnits="userSpaceOnUse"
        >
          {renderStops(palette.base, LUNO_LOGO_GRADIENT_SPECS.base.offsets)}
        </linearGradient>
      </defs>
      <g>
        <path fill={`url(#${baseId})`} d={LUNO_LOGO_PATHS.base} />
        <path fill={palette.seam} fillOpacity={0.44} d={LUNO_LOGO_PATHS.seam} />
        <path fill={`url(#${lidId})`} d={LUNO_LOGO_PATHS.lid} />
        <path fill={palette.notch} d={LUNO_LOGO_PATHS.notch} transform="translate(0 -10)" />
        <path fill={`url(#${mintTopId})`} d={LUNO_LOGO_PATHS.mintTop} />
      </g>
    </svg>
  );
}
