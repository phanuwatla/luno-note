import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Pipette, RotateCcw, X } from "@/components/shared/AppIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getContrastTextClass } from "@/lib/colorContrast";
import {
  clampNumber,
  hexToHsv,
  hsvToHex,
  normalizeHexColor,
  parseColorToHex,
  type HsvColor,
} from "@/lib/colorUtils";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { getActiveAppLanguage, translate, type TranslationKey } from "@/translation/translate";
import { cn } from "@/lib/utils";

export interface ColorPickerPreset {
  /** Value passed to `onPresetSelect` (or `onChange` when omitted). */
  value: string;
  /** Renderable `#rrggbb` swatch color. */
  color: string;
  /** Accessible label for the swatch button (defaults to `color`). */
  label?: string;
}

export interface ColorPickerResetAction {
  label: string;
  icon?: "reset" | "clear";
  onClick: () => void;
}

export interface ColorPickerLeadingSwatch {
  label: string;
  isActive: boolean;
  onClick: () => void;
}

export interface ColorPickerPanelProps {
  /** Current color string (hex, rgb, hsl) or empty/null/undefined when unset. */
  value?: string | null;
  /** Fallback hex color used to initialize the SV/Hue sliders when `value` is empty. */
  fallbackColor?: string;
  /** Header title shown at the top of the color picker. */
  title?: string;
  /** Label shown in header readout when `value` is empty/unset (defaults to hex value). */
  emptyDisplayLabel?: string;
  /** Optional custom node rendered on the right side of the header (replaces hex readout). */
  headerAction?: React.ReactNode;
  /** Committed color callback (always lowercase `#rrggbb`). */
  onChange: (hex: string) => void;
  /**
   * Optional lightweight live preview callback invoked via `requestAnimationFrame`
   * during pointer drags (e.g. updating CSS variables on `:root` without React re-renders).
   */
  onLiveChange?: (hex: string) => void;
  /**
   * Controls when `onChange` fires during pointer drags:
   * - `"release"` (default): 0 parent re-renders mid-drag; commits once cleanly on pointer release.
   * - `"throttled"`: emits at most once every `throttleMs` while dragging plus final value on release.
   */
  commitMode?: "release" | "throttled";
  /** Throttle interval in ms when `commitMode="throttled"`. Defaults to `64`. */
  throttleMs?: number;
  /** Called when the user clears the hex input field and commits (Enter/blur). */
  onEmptyInput?: () => void;
  /** Hex input placeholder (defaults to uppercase `fallbackColor`). */
  placeholder?: string;
  /** Quick preset colors (either `#rrggbb` strings or structured `{ value, color, label }` items). */
  presets?: readonly (string | ColorPickerPreset)[];
  /** Optional label above presets (defaults to localized `settings.quickPresets` when `showPresetsLabel` is true). */
  showPresetsLabel?: boolean;
  /** Custom active preset value for non-hex preset IDs (e.g. Canvas preset IDs `"1"`..`"6"`). */
  activePresetValue?: string | null;
  /** Optional callback for structured preset clicks (defaults to calling `onChange(preset.color)`). */
  onPresetSelect?: (value: string, color: string) => void;
  /** Optional leading clear/none swatch rendered at the start of the preset grid. */
  leadingSwatch?: ColorPickerLeadingSwatch;
  /** Optional reset/clear icon button rendered beside the hex input. */
  resetAction?: ColorPickerResetAction;
  /** Hide checkmarks on presets when an exclusive state (e.g. `noStroke`) is active. */
  suppressPresetSelection?: boolean;
  /** Additional footer content (e.g. stroke width slider, opacity slider, accent preview card). */
  children?: React.ReactNode;
  /** Extra classes for the root container. */
  className?: string;
}

interface EyeDropperResult {
  sRGBHex: string;
}

interface EyeDropperConstructor {
  new (): {
    open: () => Promise<EyeDropperResult>;
  };
}

function getEyeDropperConstructor(): EyeDropperConstructor | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { EyeDropper?: EyeDropperConstructor }).EyeDropper;
  return typeof ctor === "function" ? ctor : null;
}

const HUE_GRADIENT =
  "linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)";

/**
 * Canonical 60fps custom color picker panel shared across Settings, Rich-Text Editor,
 * PDF Annotations, Infinite Canvas, Code Editor, Icon Picker, and QR Code Generator (LN-REUSE-01).
 *
 * Uses direct DOM ref updates during pointer drags with Pointer Capture so SV pad and
 * hue slider interaction stays silky-smooth without re-rendering parent React trees or
 * spawning Chromium's slow native `<input type="color">` OS popup.
 */
export const ColorPickerPanel = React.memo(function ColorPickerPanel({
  value,
  fallbackColor = "#26a295",
  title,
  emptyDisplayLabel,
  headerAction,
  onChange,
  onLiveChange,
  commitMode = "release",
  throttleMs = 64,
  onEmptyInput,
  placeholder,
  presets,
  showPresetsLabel = false,
  activePresetValue,
  onPresetSelect,
  leadingSwatch,
  resetAction,
  suppressPresetSelection = false,
  children,
  className,
}: ColorPickerPanelProps) {
  const appSettingsCtx = useAppSettingsSafe();
  const activeLanguage = appSettingsCtx?.settings.language ?? getActiveAppLanguage();
  const t = useCallback(
    (key: TranslationKey | (string & {}), vars?: Record<string, string | number>) =>
      translate(activeLanguage, key, vars),
    [activeLanguage]
  );

  const normalizedFallback = useMemo(
    () => parseColorToHex(fallbackColor) ?? "#26a295",
    [fallbackColor]
  );

  const parsedValueHex = useMemo(() => parseColorToHex(value), [value]);
  const isEmpty = !parsedValueHex;
  const effectiveHex = parsedValueHex ?? normalizedFallback;

  const initialHsv = useMemo(() => hexToHsv(effectiveHex, 174), [effectiveHex]);
  const [hsv, setHsv] = useState<HsvColor>(initialHsv);
  const [draftHex, setDraftHex] = useState<string>(
    parsedValueHex ? parsedValueHex.toUpperCase() : ""
  );
  const [isPickingScreenColor, setIsPickingScreenColor] = useState(false);

  const hsvRef = useRef<HsvColor>(initialHsv);
  const isDraggingRef = useRef(false);
  const activeHexRef = useRef<string>(effectiveHex);
  const lastCommittedHexRef = useRef<string | null>(parsedValueHex);
  const lastThrottleEmitAtRef = useRef<number>(0);
  const throttleTimerRef = useRef<number | null>(null);
  const liveRafRef = useRef<number | null>(null);
  const pendingLiveHexRef = useRef<string | null>(null);
  const dragRectRef = useRef<DOMRect | null>(null);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onLiveChangeRef = useRef(onLiveChange);
  onLiveChangeRef.current = onLiveChange;

  const svPadRef = useRef<HTMLDivElement | null>(null);
  const svThumbRef = useRef<HTMLDivElement | null>(null);
  const hueTrackRef = useRef<HTMLDivElement | null>(null);
  const hueThumbRef = useRef<HTMLDivElement | null>(null);
  const swatchRef = useRef<HTMLDivElement | null>(null);
  const swatchSlashRef = useRef<HTMLSpanElement | null>(null);
  const readoutRef = useRef<HTMLSpanElement | null>(null);
  const hexInputRef = useRef<HTMLInputElement | null>(null);

  const supportsEyeDropper = useMemo(() => Boolean(getEyeDropperConstructor()), []);

  const syncVisualDom = useCallback((nextHsv: HsvColor, nextHex: string, emptyState: boolean) => {
    const pureHueColor = `hsl(${Math.round(nextHsv.h)}, 100%, 50%)`;
    if (svPadRef.current) {
      svPadRef.current.style.backgroundColor = pureHueColor;
    }
    if (svThumbRef.current) {
      svThumbRef.current.style.left = `${clampNumber(nextHsv.s, 0, 100)}%`;
      svThumbRef.current.style.top = `${100 - clampNumber(nextHsv.v, 0, 100)}%`;
      svThumbRef.current.style.backgroundColor = nextHex;
    }
    if (hueThumbRef.current) {
      hueThumbRef.current.style.left = `${(clampNumber(nextHsv.h, 0, 360) / 360) * 100}%`;
      hueThumbRef.current.style.backgroundColor = pureHueColor;
    }
    if (swatchRef.current) {
      swatchRef.current.style.backgroundColor = emptyState ? "" : nextHex;
    }
    if (swatchSlashRef.current) {
      swatchSlashRef.current.style.display = emptyState ? "" : "none";
    }
    if (readoutRef.current) {
      readoutRef.current.textContent = emptyState
        ? (emptyDisplayLabel ?? nextHex.toUpperCase())
        : nextHex.toUpperCase();
    }
    if (hexInputRef.current && document.activeElement !== hexInputRef.current) {
      hexInputRef.current.value = emptyState ? "" : nextHex.toUpperCase();
    }
  }, [emptyDisplayLabel]);

  // Sync from external value changes when not actively dragging
  useEffect(() => {
    if (isDraggingRef.current) return;
    const nextHex = parsedValueHex ?? normalizedFallback;
    const nextHsv = hexToHsv(nextHex, hsvRef.current.h);
    hsvRef.current = nextHsv;
    activeHexRef.current = nextHex;
    lastCommittedHexRef.current = parsedValueHex;
    setHsv(nextHsv);
    setDraftHex(parsedValueHex ? parsedValueHex.toUpperCase() : "");
    syncVisualDom(nextHsv, nextHex, !parsedValueHex);
  }, [parsedValueHex, normalizedFallback, syncVisualDom]);

  // Cleanup pending timers / animation frames on unmount
  useEffect(() => {
    return () => {
      if (liveRafRef.current !== null) {
        cancelAnimationFrame(liveRafRef.current);
      }
      if (throttleTimerRef.current !== null) {
        window.clearTimeout(throttleTimerRef.current);
      }
    };
  }, []);

  const scheduleLivePreview = useCallback((hex: string) => {
    if (!onLiveChangeRef.current) return;
    pendingLiveHexRef.current = hex;
    if (liveRafRef.current !== null) return;
    liveRafRef.current = requestAnimationFrame(() => {
      liveRafRef.current = null;
      const latest = pendingLiveHexRef.current;
      if (latest) {
        onLiveChangeRef.current?.(latest);
      }
    });
  }, []);

  const emitThrottledChange = useCallback(
    (hex: string) => {
      if (commitMode !== "throttled") return;
      const now = performance.now();
      const elapsed = now - lastThrottleEmitAtRef.current;
      if (elapsed >= throttleMs) {
        lastThrottleEmitAtRef.current = now;
        lastCommittedHexRef.current = hex;
        onChangeRef.current(hex);
      } else if (throttleTimerRef.current === null) {
        throttleTimerRef.current = window.setTimeout(() => {
          throttleTimerRef.current = null;
          const latest = activeHexRef.current;
          lastThrottleEmitAtRef.current = performance.now();
          if (latest !== lastCommittedHexRef.current) {
            lastCommittedHexRef.current = latest;
            onChangeRef.current(latest);
          }
        }, Math.max(16, throttleMs - elapsed));
      }
    },
    [commitMode, throttleMs]
  );

  const applyInteractiveHsv = useCallback(
    (nextHsv: HsvColor, isFinalCommit: boolean) => {
      const clamped: HsvColor = {
        h: clampNumber(nextHsv.h, 0, 359.99),
        s: clampNumber(nextHsv.s, 0, 100),
        v: clampNumber(nextHsv.v, 0, 100),
      };
      const nextHex = hsvToHex(clamped.h, clamped.s, clamped.v);
      hsvRef.current = clamped;
      activeHexRef.current = nextHex;

      syncVisualDom(clamped, nextHex, false);
      scheduleLivePreview(nextHex);

      if (isFinalCommit) {
        if (throttleTimerRef.current !== null) {
          window.clearTimeout(throttleTimerRef.current);
          throttleTimerRef.current = null;
        }
        setHsv(clamped);
        setDraftHex(nextHex.toUpperCase());
        lastCommittedHexRef.current = nextHex;
        onChangeRef.current(nextHex);
      } else {
        emitThrottledChange(nextHex);
      }
    },
    [emitThrottledChange, scheduleLivePreview, syncVisualDom]
  );

  // ---- Saturation / Value 2D Pad pointer handling ----
  const computeSvFromPointer = useCallback((clientX: number, clientY: number, rect: DOMRect) => {
    const width = rect.width || 1;
    const height = rect.height || 1;
    const s = clampNumber(((clientX - rect.left) / width) * 100, 0, 100);
    const v = clampNumber((1 - (clientY - rect.top) / height) * 100, 0, 100);
    return { h: hsvRef.current.h, s, v };
  }, []);

  const handleSvPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      e.stopPropagation();
      const target = e.currentTarget;
      const rect = target.getBoundingClientRect();
      dragRectRef.current = rect;
      isDraggingRef.current = true;
      try {
        target.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore in environments without pointer capture (e.g. jsdom)
      }
      applyInteractiveHsv(computeSvFromPointer(e.clientX, e.clientY, rect), false);
    },
    [applyInteractiveHsv, computeSvFromPointer]
  );

  const handleSvPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = dragRectRef.current ?? e.currentTarget.getBoundingClientRect();
      applyInteractiveHsv(computeSvFromPointer(e.clientX, e.clientY, rect), false);
    },
    [applyInteractiveHsv, computeSvFromPointer]
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current) return;
      e.stopPropagation();
      isDraggingRef.current = false;
      dragRectRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture?.(e.pointerId);
        }
      } catch {
        // Ignore
      }
      if (throttleTimerRef.current !== null) {
        window.clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
      const finalHsv = hsvRef.current;
      const finalHex = activeHexRef.current;
      setHsv(finalHsv);
      setDraftHex(finalHex.toUpperCase());
      if (finalHex !== lastCommittedHexRef.current) {
        lastCommittedHexRef.current = finalHex;
        onChangeRef.current(finalHex);
      }
    },
    []
  );

  const handleSvKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = e.shiftKey ? 10 : 2;
      let nextS = hsvRef.current.s;
      let nextV = hsvRef.current.v;
      if (e.key === "ArrowRight") nextS += step;
      else if (e.key === "ArrowLeft") nextS -= step;
      else if (e.key === "ArrowUp") nextV += step;
      else if (e.key === "ArrowDown") nextV -= step;
      else return;
      e.preventDefault();
      e.stopPropagation();
      applyInteractiveHsv({ h: hsvRef.current.h, s: nextS, v: nextV }, true);
    },
    [applyInteractiveHsv]
  );

  // ---- Hue Slider pointer handling ----
  const computeHueFromPointer = useCallback((clientX: number, rect: DOMRect) => {
    const width = rect.width || 1;
    const h = clampNumber(((clientX - rect.left) / width) * 359.99, 0, 359.99);
    return { h, s: hsvRef.current.s, v: hsvRef.current.v };
  }, []);

  const handleHuePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      e.stopPropagation();
      const target = e.currentTarget;
      const rect = target.getBoundingClientRect();
      dragRectRef.current = rect;
      isDraggingRef.current = true;
      try {
        target.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore
      }
      applyInteractiveHsv(computeHueFromPointer(e.clientX, rect), false);
    },
    [applyInteractiveHsv, computeHueFromPointer]
  );

  const handleHuePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = dragRectRef.current ?? e.currentTarget.getBoundingClientRect();
      applyInteractiveHsv(computeHueFromPointer(e.clientX, rect), false);
    },
    [applyInteractiveHsv, computeHueFromPointer]
  );

  const handleHueKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = e.shiftKey ? 15 : 3;
      let nextH = hsvRef.current.h;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") nextH += step;
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") nextH -= step;
      else return;
      e.preventDefault();
      e.stopPropagation();
      applyInteractiveHsv({ h: nextH, s: hsvRef.current.s, v: hsvRef.current.v }, true);
    },
    [applyInteractiveHsv]
  );

  // ---- Hex Input handling ----
  const handleHexInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      setDraftHex(raw);
      const trimmed = raw.trim();
      if (!trimmed) {
        onEmptyInput?.();
        return;
      }
      if (/^#?[0-9a-fA-F]{6}$/.test(trimmed)) {
        const normalized = normalizeHexColor(trimmed);
        if (normalized) {
          const nextHsv = hexToHsv(normalized, hsvRef.current.h);
          hsvRef.current = nextHsv;
          activeHexRef.current = normalized;
          lastCommittedHexRef.current = normalized;
          setHsv(nextHsv);
          syncVisualDom(nextHsv, normalized, false);
          onLiveChangeRef.current?.(normalized);
          onChangeRef.current(normalized);
        }
      }
    },
    [onEmptyInput, syncVisualDom]
  );

  const commitHexInput = useCallback(() => {
    const trimmed = draftHex.trim();
    if (!trimmed) {
      if (onEmptyInput) {
        onEmptyInput();
      } else {
        setDraftHex(parsedValueHex ? parsedValueHex.toUpperCase() : "");
      }
      return;
    }
    const normalized = normalizeHexColor(trimmed);
    if (normalized) {
      const nextHsv = hexToHsv(normalized, hsvRef.current.h);
      hsvRef.current = nextHsv;
      activeHexRef.current = normalized;
      lastCommittedHexRef.current = normalized;
      setHsv(nextHsv);
      setDraftHex(normalized.toUpperCase());
      syncVisualDom(nextHsv, normalized, false);
      onLiveChangeRef.current?.(normalized);
      onChangeRef.current(normalized);
    } else {
      setDraftHex(parsedValueHex ? parsedValueHex.toUpperCase() : "");
    }
  }, [draftHex, onEmptyInput, parsedValueHex, syncVisualDom]);

  // ---- EyeDropper handling ----
  const handleEyeDropper = useCallback(async () => {
    const EyeDropperCtor = getEyeDropperConstructor();
    if (!EyeDropperCtor || isPickingScreenColor) return;
    setIsPickingScreenColor(true);
    try {
      const picker = new EyeDropperCtor();
      const result = await picker.open();
      const picked = parseColorToHex(result?.sRGBHex);
      if (picked) {
        const nextHsv = hexToHsv(picked, hsvRef.current.h);
        hsvRef.current = nextHsv;
        activeHexRef.current = picked;
        lastCommittedHexRef.current = picked;
        setHsv(nextHsv);
        setDraftHex(picked.toUpperCase());
        syncVisualDom(nextHsv, picked, false);
        onLiveChangeRef.current?.(picked);
        onChangeRef.current(picked);
      }
    } catch {
      // User cancelled eyedropper (AbortError) or unsupported context
    } finally {
      setIsPickingScreenColor(false);
    }
  }, [isPickingScreenColor, syncVisualDom]);

  const normalizedPresets = useMemo<ColorPickerPreset[]>(() => {
    if (!presets || presets.length === 0) return [];
    return presets.map((item) =>
      typeof item === "string"
        ? { value: item, color: item, label: item }
        : item
    );
  }, [presets]);

  const pureHueCss = `hsl(${Math.round(hsv.h)}, 100%, 50%)`;
  const displayedReadout = isEmpty
    ? (emptyDisplayLabel ?? effectiveHex.toUpperCase())
    : effectiveHex.toUpperCase();

  return (
    <div
      data-color-picker="true"
      className={cn("space-y-3 select-none", className)}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      {(title || headerAction) && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground min-w-0 truncate">
            {title ?? t("settings.customColorPicker")}
          </span>
          {headerAction ?? (
            <span
              ref={readoutRef}
              className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide tabular-nums shrink-0"
            >
              {displayedReadout}
            </span>
          )}
        </div>
      )}

      {/* 2D Saturation / Brightness Gradient Pad */}
      <div
        ref={svPadRef}
        role="slider"
        tabIndex={0}
        aria-label={t("settings.colorSaturationBrightness")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.s)}
        aria-valuetext={effectiveHex.toUpperCase()}
        data-testid="color-picker-sv-pad"
        onPointerDown={handleSvPointerDown}
        onPointerMove={handleSvPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={handleSvKeyDown}
        style={{ backgroundColor: pureHueCss }}
        className="relative h-[120px] w-full rounded-xl border border-border/70 overflow-hidden cursor-crosshair touch-none shadow-sm focus-visible:outline-none focus-visible:border-primary"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: "linear-gradient(to right, #ffffff, transparent)" }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: "linear-gradient(to top, #000000, transparent)" }}
        />
        <div
          ref={svThumbRef}
          style={{
            left: `${clampNumber(hsv.s, 0, 100)}%`,
            top: `${100 - clampNumber(hsv.v, 0, 100)}%`,
            backgroundColor: effectiveHex,
          }}
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.35)] will-change-[left,top]"
        />
      </div>

      {/* Hue Spectrum Slider */}
      <div
        ref={hueTrackRef}
        role="slider"
        tabIndex={0}
        aria-label={t("settings.colorHue")}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        data-testid="color-picker-hue-slider"
        onPointerDown={handleHuePointerDown}
        onPointerMove={handleHuePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={handleHueKeyDown}
        style={{ background: HUE_GRADIENT }}
        className="relative h-3 w-full rounded-full border border-border/60 cursor-pointer touch-none shadow-sm focus-visible:outline-none focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-primary"
      >
        <div
          ref={hueThumbRef}
          style={{
            left: `${(clampNumber(hsv.h, 0, 360) / 360) * 100}%`,
            backgroundColor: pureHueCss,
          }}
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45),0_1px_4px_rgba(0,0,0,0.3)] will-change-[left]"
        />
      </div>

      {/* Live Preview Swatch + Editable Hex Input + Optional EyeDropper + Optional Reset */}
      <div className="flex items-center gap-1.5">
        <div
          ref={swatchRef}
          aria-hidden="true"
          style={isEmpty ? undefined : { backgroundColor: effectiveHex }}
          className="relative h-9 w-9 rounded-xl border border-border/70 shadow-sm shrink-0 bg-background flex items-center justify-center overflow-hidden"
        >
          <span
            ref={swatchSlashRef}
            style={{ display: isEmpty ? undefined : "none" }}
            className="block w-11 h-[1.5px] bg-destructive/75 -rotate-45 pointer-events-none"
          />
        </div>

        <Input
          ref={hexInputRef}
          value={draftHex}
          onChange={handleHexInputChange}
          onBlur={commitHexInput}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              commitHexInput();
            }
          }}
          aria-label={t("settings.hexColor")}
          placeholder={placeholder ?? normalizedFallback.toUpperCase()}
          className="h-9 min-w-0 flex-1 rounded-xl text-xs font-sans tabular-nums uppercase tracking-wider border-border/70 bg-background shadow-sm focus-visible:border-primary"
          maxLength={7}
        />

        {supportsEyeDropper && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={isPickingScreenColor}
                aria-label={t("settings.colorEyedropper")}
                onClick={() => void handleEyeDropper()}
                className="h-9 w-9 rounded-xl text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer shrink-0 border-border/70"
              >
                <Pipette className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("settings.colorEyedropper")}</TooltipContent>
          </Tooltip>
        )}

        {resetAction && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={resetAction.label}
                onClick={resetAction.onClick}
                className="h-9 w-9 rounded-xl text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer shrink-0 border-border/70"
              >
                {resetAction.icon === "clear" ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{resetAction.label}</TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Quick Presets */}
      {(normalizedPresets.length > 0 || leadingSwatch) && (
        <div>
          {showPresetsLabel && (
            <span className="text-[10px] font-medium text-muted-foreground mb-1.5 block">
              {t("settings.quickPresets")}
            </span>
          )}
          <div className="flex flex-wrap gap-1.5">
            {leadingSwatch && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={leadingSwatch.onClick}
                    aria-label={leadingSwatch.label}
                    className={cn(
                      "h-5 w-5 rounded-full border border-border bg-background transition-transform cursor-pointer flex items-center justify-center relative overflow-hidden",
                      leadingSwatch.isActive
                        ? "ring-2 ring-primary ring-offset-1 ring-offset-popover scale-110"
                        : "hover:scale-110 opacity-85 hover:opacity-100"
                    )}
                  >
                    <span className="block w-6 h-[1.5px] bg-destructive/80 -rotate-45 pointer-events-none" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{leadingSwatch.label}</TooltipContent>
              </Tooltip>
            )}

            {normalizedPresets.map((preset) => {
              const presetHex = parseColorToHex(preset.color) ?? preset.color.toLowerCase();
              const isSelected =
                !suppressPresetSelection &&
                ((activePresetValue !== undefined &&
                  activePresetValue !== null &&
                  activePresetValue === preset.value) ||
                  (!isEmpty && effectiveHex.toLowerCase() === presetHex.toLowerCase()));
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    const nextHsv = hexToHsv(presetHex, hsvRef.current.h);
                    hsvRef.current = nextHsv;
                    activeHexRef.current = presetHex;
                    lastCommittedHexRef.current = presetHex;
                    setHsv(nextHsv);
                    setDraftHex(presetHex.toUpperCase());
                    syncVisualDom(nextHsv, presetHex, false);
                    onLiveChangeRef.current?.(presetHex);
                    if (onPresetSelect) {
                      onPresetSelect(preset.value, presetHex);
                    } else {
                      onChangeRef.current(presetHex);
                    }
                  }}
                  aria-label={preset.label ?? preset.color}
                  style={{
                    backgroundColor: preset.color,
                    borderColor:
                      presetHex === "#ffffff" ? "hsl(var(--border))" : "transparent",
                  }}
                  className={cn(
                    "h-5 w-5 rounded-full border transition-transform cursor-pointer flex items-center justify-center relative",
                    isSelected
                      ? "ring-2 ring-primary ring-offset-1 ring-offset-popover scale-110"
                      : "hover:scale-110 opacity-85 hover:opacity-100"
                  )}
                >
                  {isSelected && (
                    <Check className={cn("w-3 h-3", getContrastTextClass(presetHex))} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Footer (sliders, previews, etc.) */}
      {children}
    </div>
  );
});

export default ColorPickerPanel;
