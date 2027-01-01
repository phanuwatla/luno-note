import React from "react";
import type { NoteTemplateType } from "@/lib/templateMetadata";

export type TemplateMiniPreviewFormat = "markdown" | "html" | "plain" | "canvas";

export interface TemplateMiniPreviewProps {
  type: NoteTemplateType;
  format: TemplateMiniPreviewFormat;
  color?: string;
  /**
   * "gallery": Compact top recessed visual stage for TemplatesView cards.
   * "peek": Compact right-edge angled sheet preview for HomeView cards.
   */
  variant?: "gallery" | "peek";
  isBlank?: boolean;
  className?: string;
}

/**
 * Converts a 3- or 6-digit hex color to an rgba() string with fallback to emerald.
 */
function hexToRgba(hex: string | undefined, alpha: number): string {
  if (!hex || typeof hex !== "string") {
    return `rgba(16, 185, 129, ${alpha})`;
  }
  const clean = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(16, 185, 129, ${alpha})`;
}

interface Palette {
  accent: string;
  accentSoft: string;
  accentMed: string;
  accentBorder: string;
}

function makePalette(color?: string): Palette {
  const accent = color || "#10b981";
  return {
    accent,
    accentSoft: hexToRgba(accent, 0.16),
    accentMed: hexToRgba(accent, 0.52),
    accentBorder: hexToRgba(accent, 0.34),
  };
}

function CanvasMiniGraphic({
  type,
  palette,
  isBlank,
  peek,
}: {
  type: NoteTemplateType;
  palette: Palette;
  isBlank?: boolean;
  peek?: boolean;
}) {
  const { accent, accentSoft, accentMed, accentBorder } = palette;

  if (isBlank) {
    return (
      <div
        className={`w-full h-full flex items-center justify-center ${peek ? "p-1.5" : "p-2"}`}
        style={{
          backgroundImage: "radial-gradient(var(--template-preview-dot) 1px, transparent 1px)",
          backgroundSize: "8px 8px",
        }}
      >
        <div
          data-template-mini-sheet="true"
          className="w-10 h-6 rounded-sm border border-dashed"
        />
      </div>
    );
  }

  const nodeStyle: React.CSSProperties = {
    fill: "var(--template-preview-sheet-bg)",
    stroke: "var(--template-preview-sheet-border)",
  };
  const nodeFillOnly: React.CSSProperties = {
    fill: "var(--template-preview-sheet-bg)",
  };

  let body: React.ReactNode;

  switch (type) {
    case "canvas-mindmap":
      body = (
        <>
          <path
            d="M90 43 C66 43, 62 22, 44 22 M90 43 C66 43, 62 64, 44 64 M110 43 C134 43, 138 22, 156 22 M110 43 C134 43, 138 64, 156 64"
            stroke={accentMed}
            strokeWidth="1.6"
            fill="none"
          />
          <rect x="74" y="32" width="52" height="22" rx="6" fill={accentSoft} stroke={accent} strokeWidth="1.4" />
          <rect x="85" y="41" width="30" height="4" rx="2" fill={accent} />
          <rect x="10" y="13" width="36" height="18" rx="5" style={nodeStyle} strokeWidth="1.1" />
          <rect x="16" y="20" width="22" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="10" y="55" width="36" height="18" rx="5" style={nodeStyle} strokeWidth="1.1" />
          <rect x="16" y="62" width="20" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="154" y="13" width="36" height="18" rx="5" style={nodeStyle} strokeWidth="1.1" />
          <rect x="160" y="20" width="22" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="154" y="55" width="36" height="18" rx="5" style={nodeStyle} strokeWidth="1.1" />
          <rect x="160" y="62" width="24" height="3.5" rx="1.5" className="fill-foreground/30" />
        </>
      );
      break;

    case "canvas-kanban":
      body = (
        <>
          <rect x="12" y="10" width="52" height="66" rx="6" style={nodeStyle} strokeWidth="1" />
          <rect x="18" y="16" width="22" height="4" rx="2" fill="#f59e0b" />
          <rect x="18" y="26" width="40" height="15" rx="3.5" className="fill-foreground/[0.08]" />
          <rect x="18" y="45" width="40" height="15" rx="3.5" className="fill-foreground/[0.08]" />

          <rect x="74" y="10" width="52" height="66" rx="6" style={nodeFillOnly} stroke={accentBorder} strokeWidth="1.2" />
          <rect x="80" y="16" width="24" height="4" rx="2" fill={accent} />
          <rect x="80" y="26" width="40" height="18" rx="3.5" fill={accentSoft} />
          <rect x="80" y="48" width="40" height="13" rx="3.5" className="fill-foreground/[0.08]" />

          <rect x="136" y="10" width="52" height="66" rx="6" style={nodeStyle} strokeWidth="1" />
          <rect x="142" y="16" width="20" height="4" rx="2" fill="#10b981" />
          <rect x="142" y="26" width="40" height="14" rx="3.5" className="fill-foreground/[0.08]" />
        </>
      );
      break;

    case "canvas-flowchart":
      body = (
        <>
          <path d="M56 43 H76 M124 43 H146 M100 63 V74 H166 V57" className="stroke-foreground/30" strokeWidth="1.4" fill="none" />
          <rect x="14" y="32" width="42" height="22" rx="11" style={nodeStyle} strokeWidth="1.2" />
          <rect x="24" y="41" width="22" height="4" rx="2" className="fill-foreground/30" />
          <polygon points="100,20 124,43 100,66 76,43" fill={accentSoft} stroke={accent} strokeWidth="1.4" />
          <rect x="92" y="41" width="16" height="4" rx="2" fill={accent} />
          <rect x="146" y="31" width="42" height="24" rx="5" style={nodeStyle} strokeWidth="1.2" />
          <rect x="155" y="41" width="24" height="4" rx="2" className="fill-foreground/30" />
        </>
      );
      break;

    case "canvas-decision-tree":
      body = (
        <>
          <path d="M100 26 V36 M82 48 H48 V58 M118 48 H152 V58" stroke={accentMed} strokeWidth="1.4" fill="none" />
          <rect x="74" y="8" width="52" height="18" rx="9" style={nodeStyle} strokeWidth="1.1" />
          <rect x="86" y="15" width="28" height="3.5" rx="1.5" className="fill-foreground/30" />
          <polygon points="100,34 120,48 100,62 80,48" fill={accentSoft} stroke={accent} strokeWidth="1.3" />
          <rect x="22" y="58" width="52" height="20" rx="5" style={nodeStyle} strokeWidth="1.1" />
          <rect x="34" y="66" width="28" height="3.5" rx="1.5" fill="#10b981" />
          <rect x="126" y="58" width="52" height="20" rx="5" style={nodeStyle} strokeWidth="1.1" />
          <rect x="138" y="66" width="28" height="3.5" rx="1.5" fill="#f43f5e" />
        </>
      );
      break;

    case "canvas-system-arch":
      body = (
        <>
          <path d="M50 43 H74 M118 32 H142 M118 56 H142" stroke={accentMed} strokeWidth="1.4" fill="none" />
          <rect x="14" y="29" width="36" height="28" rx="5" style={nodeStyle} strokeWidth="1.1" />
          <rect x="21" y="41" width="22" height="4" rx="2" className="fill-foreground/30" />
          <rect x="74" y="21" width="44" height="44" rx="6" fill={accentSoft} stroke={accent} strokeWidth="1.3" />
          <rect x="84" y="35" width="24" height="4" rx="2" fill={accent} />
          <rect x="84" y="44" width="18" height="3.5" rx="2" className="fill-foreground/20" />
          <rect x="142" y="19" width="44" height="22" rx="5" style={nodeStyle} strokeWidth="1.1" />
          <rect x="151" y="28" width="26" height="4" rx="2" className="fill-foreground/30" />
          <rect x="142" y="47" width="44" height="22" rx="5" style={nodeStyle} strokeWidth="1.1" />
          <rect x="151" y="56" width="22" height="4" rx="2" className="fill-foreground/30" />
        </>
      );
      break;

    case "canvas-user-flow":
      body = (
        <>
          <path d="M54 43 H74 M118 43 H142 M96 57 V68 H162 V57" stroke={accentMed} strokeWidth="1.4" fill="none" />
          <rect x="14" y="29" width="40" height="28" rx="6" style={nodeStyle} strokeWidth="1.1" />
          <rect x="22" y="39" width="24" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="22" y="46" width="16" height="3" rx="1.5" className="fill-foreground/15" />
          <rect x="74" y="29" width="44" height="28" rx="6" fill={accentSoft} stroke={accent} strokeWidth="1.3" />
          <rect x="84" y="39" width="24" height="3.5" rx="1.5" fill={accent} />
          <rect x="84" y="46" width="18" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="142" y="29" width="44" height="28" rx="6" style={nodeStyle} strokeWidth="1.1" />
          <rect x="152" y="39" width="24" height="3.5" rx="1.5" fill="#10b981" />
          <rect x="152" y="46" width="18" height="3" rx="1.5" className="fill-foreground/15" />
        </>
      );
      break;

    case "canvas-swot":
      body = (
        <>
          <rect x="18" y="10" width="78" height="31" rx="5" fill="rgba(16, 185, 129, 0.14)" stroke="rgba(16, 185, 129, 0.35)" />
          <rect x="26" y="18" width="24" height="4" rx="2" fill="#10b981" />
          <rect x="26" y="26" width="48" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="104" y="10" width="78" height="31" rx="5" fill="rgba(245, 158, 11, 0.14)" stroke="rgba(245, 158, 11, 0.35)" />
          <rect x="112" y="18" width="24" height="4" rx="2" fill="#f59e0b" />
          <rect x="112" y="26" width="46" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="18" y="47" width="78" height="31" rx="5" fill="rgba(14, 165, 233, 0.14)" stroke="rgba(14, 165, 233, 0.35)" />
          <rect x="26" y="55" width="24" height="4" rx="2" fill="#0ea5e9" />
          <rect x="26" y="63" width="44" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="104" y="47" width="78" height="31" rx="5" fill="rgba(239, 68, 68, 0.14)" stroke="rgba(239, 68, 68, 0.35)" />
          <rect x="112" y="55" width="24" height="4" rx="2" fill="#ef4444" />
          <rect x="112" y="63" width="42" height="3" rx="1.5" className="fill-foreground/20" />
        </>
      );
      break;

    case "canvas-retro":
      body = (
        <>
          <rect x="14" y="10" width="52" height="66" rx="6" style={nodeStyle} strokeWidth="1" />
          <rect x="21" y="17" width="24" height="3.5" rx="1.5" fill="#10b981" />
          <rect x="21" y="26" width="17" height="17" rx="3" fill="rgba(16, 185, 129, 0.22)" />
          <rect x="42" y="26" width="17" height="17" rx="3" fill="rgba(16, 185, 129, 0.14)" />
          <rect x="21" y="47" width="17" height="17" rx="3" fill="rgba(16, 185, 129, 0.16)" />

          <rect x="74" y="10" width="52" height="66" rx="6" style={nodeStyle} strokeWidth="1" />
          <rect x="81" y="17" width="24" height="3.5" rx="1.5" fill="#f59e0b" />
          <rect x="81" y="26" width="17" height="17" rx="3" fill="rgba(245, 158, 11, 0.22)" />
          <rect x="102" y="26" width="17" height="17" rx="3" fill="rgba(245, 158, 11, 0.14)" />

          <rect x="134" y="10" width="52" height="66" rx="6" style={nodeFillOnly} stroke={accentBorder} strokeWidth="1.2" />
          <rect x="141" y="17" width="26" height="3.5" rx="1.5" fill={accent} />
          <rect x="141" y="26" width="38" height="12" rx="3" fill={accentSoft} />
          <rect x="141" y="42" width="38" height="12" rx="3" className="fill-foreground/[0.08]" />
        </>
      );
      break;

    case "canvas-roadmap":
      body = (
        <>
          <line x1="16" y1="22" x2="184" y2="22" className="stroke-border" strokeWidth="1.2" />
          <circle cx="42" cy="22" r="4" fill={accent} />
          <circle cx="100" cy="22" r="4" fill={accentMed} />
          <circle cx="158" cy="22" r="4" className="fill-foreground/30" />
          <rect x="18" y="34" width="48" height="38" rx="5" fill={accentSoft} stroke={accentBorder} />
          <rect x="25" y="43" width="26" height="3.5" rx="1.5" fill={accent} />
          <rect x="25" y="51" width="34" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="76" y="34" width="48" height="38" rx="5" style={nodeStyle} />
          <rect x="83" y="43" width="28" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="83" y="51" width="32" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="134" y="34" width="48" height="38" rx="5" style={nodeStyle} />
          <rect x="141" y="43" width="24" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="141" y="51" width="30" height="3" rx="1.5" className="fill-foreground/20" />
        </>
      );
      break;

    case "canvas-er-diagram":
      body = (
        <>
          <path d="M72 39 H128" stroke={accentMed} strokeWidth="1.5" />
          <circle cx="75" cy="39" r="2.5" fill={accent} />
          <path d="M122 34 L128 39 L122 44" stroke={accent} strokeWidth="1.4" fill="none" />
          <rect x="16" y="16" width="56" height="52" rx="5" style={nodeFillOnly} stroke={accentBorder} />
          <rect x="16" y="16" width="56" height="14" rx="5" fill={accentSoft} />
          <rect x="23" y="21" width="26" height="4" rx="2" fill={accent} />
          <rect x="23" y="37" width="38" height="3" rx="1.5" className="fill-foreground/30" />
          <rect x="23" y="45" width="30" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="23" y="53" width="34" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="128" y="16" width="56" height="52" rx="5" style={nodeStyle} />
          <rect x="128" y="16" width="56" height="14" rx="5" className="fill-foreground/[0.08]" />
          <rect x="135" y="21" width="28" height="4" rx="2" className="fill-foreground/30" />
          <rect x="135" y="37" width="36" height="3" rx="1.5" className="fill-foreground/30" />
          <rect x="135" y="45" width="32" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="135" y="53" width="26" height="3" rx="1.5" className="fill-foreground/20" />
        </>
      );
      break;

    case "canvas-study":
      body = (
        <>
          <path d="M62 32 H76 M124 32 H138 M100 50 V60" stroke={accentMed} strokeWidth="1.4" fill="none" />
          <rect x="14" y="16" width="48" height="34" rx="5" style={nodeStyle} />
          <rect x="21" y="24" width="24" height="3.5" rx="1.5" fill={accent} />
          <rect x="21" y="32" width="32" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="76" y="14" width="48" height="36" rx="6" fill={accentSoft} stroke={accent} strokeWidth="1.3" />
          <rect x="84" y="24" width="30" height="3.5" rx="1.5" fill={accent} />
          <rect x="84" y="32" width="26" height="3" rx="1.5" className="fill-foreground/25" />
          <rect x="138" y="16" width="48" height="34" rx="5" style={nodeStyle} />
          <rect x="145" y="24" width="26" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="145" y="32" width="32" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="44" y="60" width="112" height="16" rx="5" style={nodeStyle} />
          <rect x="64" y="66" width="72" height="3.5" rx="1.5" className="fill-foreground/25" />
        </>
      );
      break;

    default:
      body = (
        <>
          <rect x="14" y="12" width="172" height="16" rx="4" fill={accentSoft} stroke={accentBorder} />
          <rect x="22" y="18" width="46" height="4" rx="2" fill={accent} />
          <rect x="14" y="34" width="54" height="40" rx="5" style={nodeStyle} />
          <rect x="73" y="34" width="54" height="40" rx="5" style={nodeStyle} />
          <rect x="132" y="34" width="54" height="40" rx="5" style={nodeStyle} />
          <rect x="21" y="42" width="30" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="21" y="50" width="38" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="80" y="42" width="32" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="80" y="50" width="36" height="3" rx="1.5" className="fill-foreground/20" />
          <rect x="139" y="42" width="28" height="3.5" rx="1.5" className="fill-foreground/30" />
          <rect x="139" y="50" width="34" height="3" rx="1.5" className="fill-foreground/20" />
        </>
      );
      break;
  }

  return (
    <div
      className={`w-full h-full flex items-center justify-center ${peek ? "p-1" : "p-1.5"}`}
      style={{
        backgroundImage: "radial-gradient(var(--template-preview-dot) 1px, transparent 1px)",
        backgroundSize: "9px 9px",
      }}
    >
      <svg
        viewBox="0 0 200 86"
        className="w-full h-full max-h-[64px] pointer-events-none"
        fill="none"
        aria-hidden="true"
      >
        {body}
      </svg>
    </div>
  );
}

function HtmlMiniBody({
  type,
  palette,
  isBlank,
}: {
  type: NoteTemplateType;
  palette: Palette;
  isBlank?: boolean;
}) {
  const { accent, accentSoft, accentMed, accentBorder } = palette;

  if (isBlank) {
    return (
      <div className="space-y-1 pt-0.5">
        <div className="h-1 w-1/3 rounded-full bg-foreground/[0.14]" />
        <div className="h-5 rounded-sm border border-dashed border-border/70 bg-muted/20" />
      </div>
    );
  }

  switch (type) {
    case "landing-page":
      return (
        <>
          <div className="flex flex-col items-center gap-1">
            <div className="h-1 w-[56%] rounded-full bg-foreground/30" />
            <div className="h-[2.5px] w-[72%] rounded-full bg-foreground/15" />
            <div className="h-2 w-8 rounded-sm" style={{ backgroundColor: accent, opacity: 0.85 }} />
          </div>
          <div className="grid grid-cols-3 gap-1 mt-1.5">
            <div className="h-3.5 rounded-sm bg-foreground/[0.08]" />
            <div className="h-3.5 rounded-sm" style={{ backgroundColor: accentSoft }} />
            <div className="h-3.5 rounded-sm bg-foreground/[0.08]" />
          </div>
        </>
      );

    case "dashboard":
      return (
        <div className="grid grid-cols-4 gap-1 h-full">
          <div className="col-span-1 rounded-sm p-1 space-y-1 bg-foreground/[0.08]">
            <div className="h-[2.5px] w-4/5 rounded-full" style={{ backgroundColor: accentMed }} />
            <div className="h-[2.5px] w-2/3 rounded-full bg-foreground/20" />
            <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/20" />
          </div>
          <div className="col-span-3 space-y-1">
            <div className="grid grid-cols-3 gap-1">
              <div className="h-2.5 rounded-sm" style={{ backgroundColor: accentSoft }} />
              <div className="h-2.5 rounded-sm bg-foreground/[0.08]" />
              <div className="h-2.5 rounded-sm bg-foreground/[0.08]" />
            </div>
            <div className="h-6 rounded-sm flex items-end gap-0.5 p-1 bg-foreground/[0.08]">
              <div className="flex-1 rounded-sm bg-foreground/20" style={{ height: "45%" }} />
              <div className="flex-1 rounded-sm" style={{ height: "75%", backgroundColor: accentMed }} />
              <div className="flex-1 rounded-sm bg-foreground/20" style={{ height: "55%" }} />
              <div className="flex-1 rounded-sm" style={{ height: "95%", backgroundColor: accent }} />
              <div className="flex-1 rounded-sm" style={{ height: "68%", backgroundColor: accentMed }} />
            </div>
          </div>
        </div>
      );

    case "portfolio":
      return (
        <>
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }} />
            <div className="flex-1 space-y-1">
              <div className="h-1 w-1/2 rounded-full bg-foreground/30" />
              <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/15" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1 mt-1.5">
            <div className="h-4 rounded-sm" style={{ backgroundColor: accentSoft }} />
            <div className="h-4 rounded-sm bg-foreground/[0.08]" />
          </div>
        </>
      );

    case "blog":
      return (
        <>
          <div className="h-4 rounded-sm w-full" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }} />
          <div className="mt-1.5 space-y-1">
            <div className="h-1 w-2/3 rounded-full bg-foreground/30" />
            <div className="h-[2.5px] w-full rounded-full bg-foreground/15" />
            <div className="h-[2.5px] w-4/5 rounded-full bg-foreground/15" />
          </div>
        </>
      );

    case "documentation":
      return (
        <div className="grid grid-cols-4 gap-1">
          <div className="col-span-1 space-y-1 pr-1 border-r border-border/60">
            <div className="h-[2.5px] w-full rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/20" />
            <div className="h-[2.5px] w-5/6 rounded-full bg-foreground/20" />
          </div>
          <div className="col-span-3 space-y-1">
            <div className="h-1 w-3/5 rounded-full bg-foreground/30" />
            <div className="h-5 rounded-sm p-1 space-y-1 bg-foreground/[0.08]">
              <div className="h-[2.5px] w-1/2 rounded-full" style={{ backgroundColor: accent }} />
              <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/25" />
            </div>
          </div>
        </div>
      );

    case "link-tree":
      return (
        <div className="flex flex-col items-center gap-1">
          <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: accent, opacity: 0.85 }} />
          <div className="h-2 w-4/5 rounded-full" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }} />
          <div className="h-2 w-4/5 rounded-full bg-foreground/[0.08]" />
          <div className="h-2 w-4/5 rounded-full bg-foreground/[0.08]" />
        </div>
      );

    case "invoice":
      return (
        <>
          <div className="flex items-center justify-between">
            <div className="h-1 w-1/3 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-1 w-1/5 rounded-full bg-foreground/30" />
          </div>
          <div className="mt-1.5 space-y-1 pt-1 border-t border-border/60">
            <div className="flex justify-between">
              <div className="h-[2.5px] w-1/2 rounded-full bg-foreground/20" />
              <div className="h-[2.5px] w-1/5 rounded-full bg-foreground/30" />
            </div>
            <div className="flex justify-between">
              <div className="h-[2.5px] w-2/5 rounded-full bg-foreground/20" />
              <div className="h-[2.5px] w-1/5 rounded-full bg-foreground/30" />
            </div>
          </div>
          <div className="flex justify-end mt-1 pt-1 border-t border-dashed border-border/60">
            <div className="h-1.5 w-1/3 rounded-sm" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }} />
          </div>
        </>
      );

    case "pricing-table":
      return (
        <div className="grid grid-cols-3 gap-1 items-end pt-0.5">
          <div className="h-7 rounded-sm p-1 space-y-1 bg-foreground/[0.08]">
            <div className="h-[2.5px] w-3/5 rounded-full bg-foreground/30" />
            <div className="h-[2px] w-4/5 rounded-full bg-foreground/15" />
          </div>
          <div className="h-9 rounded-sm p-1 space-y-1" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }}>
            <div className="h-[3px] w-3/4 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-[2px] w-5/6 rounded-full bg-foreground/25" />
            <div className="h-[2px] w-3/4 rounded-full bg-foreground/15" />
          </div>
          <div className="h-7 rounded-sm p-1 space-y-1 bg-foreground/[0.08]">
            <div className="h-[2.5px] w-3/5 rounded-full bg-foreground/30" />
            <div className="h-[2px] w-4/5 rounded-full bg-foreground/15" />
          </div>
        </div>
      );

    case "event-invite":
      return (
        <div className="space-y-1">
          <div className="h-5 rounded-sm p-1 flex flex-col justify-center items-center gap-1" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }}>
            <div className="h-1 w-1/2 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-[2px] w-2/3 rounded-full bg-foreground/20" />
          </div>
          <div className="flex items-center justify-between">
            <div className="h-[2.5px] w-1/2 rounded-full bg-foreground/20" />
            <div className="h-2 w-7 rounded-full" style={{ backgroundColor: accent, opacity: 0.85 }} />
          </div>
        </div>
      );

    case "restaurant-menu":
      return (
        <div className="space-y-1">
          <div className="h-1 w-1/3 mx-auto rounded-full" style={{ backgroundColor: accent }} />
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <div className="space-y-1">
              <div className="h-[2.5px] w-4/5 rounded-full bg-foreground/30" />
              <div className="h-[2px] w-3/5 rounded-full bg-foreground/15" />
              <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/25" />
            </div>
            <div className="space-y-1">
              <div className="h-[2.5px] w-4/5 rounded-full bg-foreground/30" />
              <div className="h-[2px] w-3/5 rounded-full bg-foreground/15" />
              <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/25" />
            </div>
          </div>
        </div>
      );

    case "faq-page":
      return (
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-foreground/[0.08] px-1 flex items-center">
            <div className="h-[2px] w-2/5 rounded-full bg-foreground/20" />
          </div>
          <div className="h-2.5 rounded-sm px-1 flex items-center justify-between" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }}>
            <div className="h-[2px] w-3/5 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-1 w-1 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="h-2 rounded-sm bg-foreground/[0.08] px-1 flex items-center">
            <div className="h-[2px] w-1/2 rounded-full bg-foreground/20" />
          </div>
        </div>
      );

    default:
      return (
        <>
          <div className="flex justify-between items-center pb-1 border-b border-border/60">
            <div className="h-1 w-1/4 rounded-full" style={{ backgroundColor: accent }} />
            <div className="flex gap-1">
              <div className="h-[2.5px] w-2.5 rounded-full bg-foreground/20" />
              <div className="h-[2.5px] w-2.5 rounded-full bg-foreground/20" />
            </div>
          </div>
          <div className="mt-1.5 space-y-1">
            <div className="h-1 w-3/5 rounded-full bg-foreground/30" />
            <div className="h-[2.5px] w-11/12 rounded-full bg-foreground/15" />
            <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/15" />
          </div>
        </>
      );
  }
}

function DocumentMiniBody({
  type,
  format,
  palette,
  isBlank,
}: {
  type: NoteTemplateType;
  format: TemplateMiniPreviewFormat;
  palette: Palette;
  isBlank?: boolean;
}) {
  const { accent, accentSoft, accentMed, accentBorder } = palette;

  if (isBlank) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-1">
          <div className="h-2.5 w-[2px] rounded-full bg-primary/70" />
          <div className="h-1 w-2/5 rounded-full bg-foreground/[0.14]" />
        </div>
        <div className="space-y-1">
          <div className="h-[2.5px] w-4/5 rounded-full bg-foreground/[0.08]" />
          <div className="h-[2.5px] w-3/5 rounded-full bg-foreground/[0.08]" />
        </div>
      </div>
    );
  }

  if (format === "plain") {
    switch (type) {
      case "todo":
      case "shopping-list":
        return (
          <div className="space-y-1">
            <div className="h-1 w-2/5 rounded-sm bg-foreground/30" />
            <div className="pt-1 border-t border-dashed border-border/60 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: accent }} />
                <div className="h-[2.5px] w-3/4 rounded-sm bg-foreground/20" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm shrink-0 border border-foreground/30" />
                <div className="h-[2.5px] w-3/5 rounded-sm bg-foreground/25" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm shrink-0 border border-foreground/30" />
                <div className="h-[2.5px] w-4/5 rounded-sm bg-foreground/20" />
              </div>
            </div>
          </div>
        );

      case "work-log":
      case "changelog":
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-5 rounded-sm" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }} />
              <div className="h-1 w-2/5 rounded-sm bg-foreground/30" />
            </div>
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center gap-1">
                <div className="h-[2.5px] w-4 rounded-sm" style={{ backgroundColor: accentMed }} />
                <div className="h-[2.5px] flex-1 rounded-sm bg-foreground/20" />
              </div>
              <div className="flex items-center gap-1">
                <div className="h-[2.5px] w-4 rounded-sm" style={{ backgroundColor: accentMed }} />
                <div className="h-[2.5px] w-3/5 rounded-sm bg-foreground/20" />
              </div>
              <div className="flex items-center gap-1">
                <div className="h-[2.5px] w-4 rounded-sm bg-foreground/25" />
                <div className="h-[2.5px] w-2/3 rounded-sm bg-foreground/15" />
              </div>
            </div>
          </div>
        );

      case "server-config":
        return (
          <div className="space-y-1">
            <div className="h-1 w-1/2 rounded-sm" style={{ backgroundColor: accent }} />
            <div className="p-1 rounded-sm bg-foreground/[0.08] space-y-1">
              <div className="flex gap-1">
                <div className="h-[2.5px] w-1/3 rounded-sm" style={{ backgroundColor: accentMed }} />
                <div className="h-[2.5px] w-1/2 rounded-sm bg-foreground/25" />
              </div>
              <div className="flex gap-1">
                <div className="h-[2.5px] w-2/5 rounded-sm" style={{ backgroundColor: accentMed }} />
                <div className="h-[2.5px] w-2/5 rounded-sm bg-foreground/25" />
              </div>
            </div>
          </div>
        );

      case "incident-report":
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: accent }} />
              <div className="h-1 w-1/2 rounded-sm bg-foreground/30" />
            </div>
            <div className="p-1 rounded-sm space-y-1" style={{ backgroundColor: accentSoft }}>
              <div className="h-[2.5px] w-3/5 rounded-sm" style={{ backgroundColor: accent }} />
              <div className="h-[2px] w-5/6 rounded-sm bg-foreground/25" />
            </div>
            <div className="h-[2.5px] w-4/5 rounded-sm bg-foreground/15" />
          </div>
        );

      case "recipe-txt":
        return (
          <div className="space-y-1">
            <div className="h-1 w-1/2 rounded-sm bg-foreground/30" />
            <div className="grid grid-cols-5 gap-1 pt-1 border-t border-dashed border-border/60">
              <div className="col-span-2 space-y-1">
                <div className="h-[2.5px] w-4/5 rounded-sm" style={{ backgroundColor: accentMed }} />
                <div className="h-[2px] w-full rounded-sm bg-foreground/15" />
              </div>
              <div className="col-span-3 space-y-1 pl-1 border-l border-border/60">
                <div className="h-[2.5px] w-full rounded-sm bg-foreground/25" />
                <div className="h-[2px] w-5/6 rounded-sm bg-foreground/15" />
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="space-y-1">
            <div className="h-1 w-1/2 rounded-sm" style={{ backgroundColor: accent }} />
            <div className="border-t border-dashed border-border/60 pt-1 space-y-1">
              <div className="h-[2.5px] w-11/12 rounded-sm bg-foreground/25" />
              <div className="h-[2.5px] w-4/5 rounded-sm bg-foreground/15" />
              <div className="h-[2.5px] w-2/3 rounded-sm bg-foreground/[0.12]" />
            </div>
          </div>
        );
    }
  }

  // Markdown (.md) compact wireframes tuned cleanly for 60-66px sheet height
  switch (type) {
    case "daily":
      return (
        <>
          <div className="flex items-center justify-between">
            <div className="h-1 w-1/2 rounded-full bg-foreground/30" />
            <div className="flex gap-0.5">
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: accent }} />
              <span className="w-1.5 h-1.5 rounded-full bg-foreground/[0.12]" />
              <span className="w-1.5 h-1.5 rounded-full bg-foreground/[0.12]" />
            </div>
          </div>
          <div className="space-y-1 mt-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: accent }} />
              <div className="h-[2.5px] w-2/3 rounded-full bg-foreground/20" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm shrink-0 border border-foreground/30" />
              <div className="h-[2.5px] w-7/12 rounded-full bg-foreground/20" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm shrink-0 border border-foreground/30" />
              <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/20" />
            </div>
          </div>
        </>
      );

    case "weekly-review":
      return (
        <>
          <div className="h-1 w-2/5 rounded-full bg-foreground/30" />
          <div className="grid grid-cols-3 gap-1 mt-1.5">
            <div className="h-3.5 rounded-sm p-0.5" style={{ backgroundColor: accentSoft }}>
              <div className="h-[2.5px] w-3/5 rounded-full" style={{ backgroundColor: accent }} />
            </div>
            <div className="h-3.5 rounded-sm p-0.5 bg-foreground/[0.08]">
              <div className="h-[2.5px] w-3/5 rounded-full bg-foreground/30" />
            </div>
            <div className="h-3.5 rounded-sm p-0.5 bg-foreground/[0.08]">
              <div className="h-[2.5px] w-2/3 rounded-full bg-foreground/30" />
            </div>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full overflow-hidden bg-foreground/[0.08]">
            <div className="h-full rounded-full" style={{ width: "72%", backgroundColor: accent }} />
          </div>
        </>
      );

    case "todo":
      return (
        <>
          <div className="flex items-center gap-1">
            <span className="h-1.5 w-4 rounded-full" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }} />
            <div className="h-1 w-2/5 rounded-full bg-foreground/30" />
          </div>
          <div className="space-y-1 mt-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: accent }} />
              <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/[0.14]" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm shrink-0 border border-foreground/30" />
              <div className="h-[2.5px] w-4/5 rounded-full bg-foreground/30" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm shrink-0 border border-foreground/30" />
              <div className="h-[2.5px] w-3/5 rounded-full bg-foreground/20" />
            </div>
          </div>
        </>
      );

    case "meeting":
      return (
        <>
          <div className="flex items-center justify-between">
            <div className="h-1 w-1/2 rounded-full bg-foreground/30" />
            <div className="flex -space-x-1">
              <span className="w-2.5 h-2.5 rounded-full border" style={{ backgroundColor: accentSoft, borderColor: "var(--template-preview-sheet-bg)" }} />
              <span className="w-2.5 h-2.5 rounded-full border bg-foreground/20" style={{ borderColor: "var(--template-preview-sheet-bg)" }} />
              <span className="w-2.5 h-2.5 rounded-full border" style={{ backgroundColor: accent, borderColor: "var(--template-preview-sheet-bg)" }} />
            </div>
          </div>
          <div className="mt-1.5 p-1 rounded-sm space-y-1 bg-foreground/[0.08]">
            <div className="h-[2.5px] w-2/5 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-[2px] w-5/6 rounded-full bg-foreground/20" />
          </div>
          <div className="mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accent }} />
            <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/20" />
          </div>
        </>
      );

    case "project":
      return (
        <>
          <div className="h-1 w-1/2 rounded-full bg-foreground/30" />
          <div className="mt-2 space-y-1">
            <div className="h-1.5 rounded-full" style={{ width: "64%", backgroundColor: accent, opacity: 0.85 }} />
            <div className="h-1.5 rounded-full" style={{ width: "48%", marginLeft: "24%", backgroundColor: accentMed }} />
            <div className="h-1.5 rounded-full bg-foreground/20" style={{ width: "40%", marginLeft: "50%" }} />
          </div>
        </>
      );

    case "study":
      return (
        <>
          <div className="p-1 rounded-sm flex items-center gap-1" style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }}>
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accent }} />
            <div className="h-[2.5px] w-3/5 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="grid grid-cols-2 gap-1 mt-1.5">
            <div className="p-1 rounded-sm bg-foreground/[0.08] space-y-1">
              <div className="h-[2.5px] w-2/3 rounded-full bg-foreground/30" />
              <div className="h-[2px] w-4/5 rounded-full bg-foreground/15" />
            </div>
            <div className="p-1 rounded-sm bg-foreground/[0.08] space-y-1">
              <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/30" />
              <div className="h-[2px] w-3/5 rounded-full bg-foreground/15" />
            </div>
          </div>
        </>
      );

    case "book-notes":
      return (
        <>
          <div className="h-1 w-1/2 rounded-full bg-foreground/30" />
          <div className="mt-1.5 pl-1.5 space-y-1" style={{ borderLeft: `2px solid ${accent}` }}>
            <div className="h-[2.5px] w-11/12 rounded-full bg-foreground/30" />
            <div className="h-[2.5px] w-2/3 rounded-full bg-foreground/20" />
          </div>
          <div className="mt-1.5 h-[2.5px] w-5/6 rounded-full bg-foreground/[0.12]" />
        </>
      );

    case "cornell-notes":
      return (
        <>
          <div className="grid grid-cols-3 gap-1 pb-1 border-b border-border/60">
            <div className="col-span-1 pr-1 space-y-1" style={{ borderRight: `1px solid ${accentBorder}` }}>
              <div className="h-[2.5px] w-5/6 rounded-full" style={{ backgroundColor: accent }} />
              <div className="h-[2.5px] w-2/3 rounded-full" style={{ backgroundColor: accentMed }} />
              <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/20" />
            </div>
            <div className="col-span-2 space-y-1">
              <div className="h-[2.5px] w-11/12 rounded-full bg-foreground/30" />
              <div className="h-[2.5px] w-4/5 rounded-full bg-foreground/20" />
              <div className="h-[2.5px] w-5/6 rounded-full bg-foreground/20" />
            </div>
          </div>
          <div className="mt-1 p-1 rounded-sm" style={{ backgroundColor: accentSoft }}>
            <div className="h-[2.5px] w-2/3 rounded-full" style={{ backgroundColor: accent }} />
          </div>
        </>
      );

    case "content-planner":
      return (
        <>
          <div className="flex gap-1.5">
            <div
              className="w-9 h-6 rounded-sm flex items-center justify-center shrink-0"
              style={{ backgroundColor: accentSoft, border: `1px solid ${accentBorder}` }}
            >
              <svg width="8" height="8" viewBox="0 0 12 12" className="pointer-events-none" aria-hidden="true">
                <polygon points="3,2 10,6 3,10" fill={accent} />
              </svg>
            </div>
            <div className="flex-1 space-y-1 pt-0.5">
              <div className="h-1 w-5/6 rounded-full bg-foreground/30" />
              <div className="h-[2.5px] w-2/3 rounded-full" style={{ backgroundColor: accentMed }} />
            </div>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: accent }} />
            <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/20" />
          </div>
        </>
      );

    case "api-doc":
      return (
        <>
          <div className="flex items-center gap-1">
            <span className="h-2 w-4 rounded-sm shrink-0" style={{ backgroundColor: accent, opacity: 0.85 }} />
            <div className="h-1 w-3/5 rounded-full bg-foreground/30" />
          </div>
          <div className="mt-1.5 p-1 rounded-sm space-y-1 bg-foreground/[0.08]">
            <div className="h-[2.5px] w-2/5 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-[2px] w-4/5 rounded-full bg-foreground/30" />
            <div className="h-[2px] w-3/5 rounded-full bg-foreground/20" />
          </div>
        </>
      );

    case "bug":
      return (
        <>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accent }} />
            <div className="h-1 w-1/2 rounded-full bg-foreground/30" />
          </div>
          <div className="mt-1.5 h-[2.5px] w-5/6 rounded-full bg-foreground/20" />
          <div className="mt-1.5 p-1 rounded-sm space-y-1" style={{ backgroundColor: accentSoft }}>
            <div className="h-[2.5px] w-3/5 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-[2px] w-4/5 rounded-full bg-foreground/25" />
          </div>
        </>
      );

    case "habit-tracker": {
      const cells = [1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1];
      return (
        <>
          <div className="h-1 w-1/2 rounded-full bg-foreground/30" />
          <div className="grid grid-cols-7 gap-0.5 mt-1.5">
            {cells.map((on, idx) => (
              <div
                key={idx}
                className={`h-2 rounded-sm ${on ? "" : "bg-foreground/[0.08]"}`}
                style={on ? { backgroundColor: accent, opacity: 0.8 } : undefined}
              />
            ))}
          </div>
        </>
      );
    }

    case "monthly-budget":
      return (
        <>
          <div className="grid grid-cols-2 gap-1">
            <div className="p-1 rounded-sm space-y-0.5" style={{ backgroundColor: accentSoft }}>
              <div className="h-[2px] w-1/2 rounded-full" style={{ backgroundColor: accent }} />
              <div className="h-1 w-4/5 rounded-full bg-foreground/30" />
            </div>
            <div className="p-1 rounded-sm space-y-0.5 bg-foreground/[0.08]">
              <div className="h-[2px] w-1/2 rounded-full bg-foreground/20" />
              <div className="h-1 w-2/3 rounded-full bg-foreground/30" />
            </div>
          </div>
          <div className="mt-1.5 space-y-1">
            <div className="flex justify-between">
              <div className="h-[2.5px] w-1/2 rounded-full bg-foreground/20" />
              <div className="h-[2.5px] w-1/5 rounded-full bg-foreground/30" />
            </div>
            <div className="flex justify-between">
              <div className="h-[2.5px] w-2/5 rounded-full bg-foreground/20" />
              <div className="h-[2.5px] w-1/4 rounded-full" style={{ backgroundColor: accent }} />
            </div>
          </div>
        </>
      );

    case "travel-itinerary":
      return (
        <>
          <div className="h-1 w-1/2 rounded-full bg-foreground/30" />
          <div className="mt-1.5 space-y-1 pl-1.5 border-l" style={{ borderColor: accentBorder }}>
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accent }} />
              <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/30" />
            </div>
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accentMed }} />
              <div className="h-[2.5px] w-2/3 rounded-full bg-foreground/20" />
            </div>
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-foreground/25" />
              <div className="h-[2.5px] w-4/5 rounded-full bg-foreground/20" />
            </div>
          </div>
        </>
      );

    default:
      return (
        <div className="space-y-1">
          <div className="h-1 w-1/2 rounded-full bg-foreground/30" />
          <div className="h-[2.5px] w-5/6 rounded-full bg-foreground/20" />
          <div className="h-[2.5px] w-3/4 rounded-full bg-foreground/15" />
          <div className="h-[2.5px] w-2/3 rounded-full bg-foreground/[0.12]" />
        </div>
      );
  }
}

export const TemplateMiniPreview: React.FC<TemplateMiniPreviewProps> = ({
  type,
  format,
  color,
  variant = "gallery",
  isBlank = false,
  className = "",
}) => {
  const palette = makePalette(color);
  const isPeek = variant === "peek";

  if (format === "canvas") {
    return (
      <div
        data-template-mini-preview="true"
        aria-hidden="true"
        className={`w-full h-full select-none pointer-events-none ${
          isPeek
            ? "transition-transform duration-200 ease-out group-hover:scale-[1.04]"
            : "transition-transform duration-200 ease-out group-hover:scale-[1.02]"
        } ${className}`}
      >
        <CanvasMiniGraphic type={type} palette={palette} isBlank={isBlank} peek={isPeek} />
      </div>
    );
  }

  if (format === "html") {
    const chromeBar = (
      <div
        data-template-mini-chrome="true"
        className="flex items-center gap-1 px-1.5 py-0.5 border-b shrink-0"
      >
        <span className="w-1 h-1 rounded-full bg-rose-400/80" />
        <span className="w-1 h-1 rounded-full bg-amber-400/80" />
        <span className="w-1 h-1 rounded-full bg-emerald-400/80" />
        <div className="ml-0.5 h-1 w-8 rounded-full bg-foreground/[0.14]" />
      </div>
    );

    if (isPeek) {
      return (
        <div
          data-template-mini-preview="true"
          aria-hidden="true"
          className={`w-full h-full select-none pointer-events-none pt-2 pl-2 ${className}`}
        >
          <div
            data-template-mini-sheet="true"
            className="w-full h-full rounded-tl-[10px] border border-r-0 border-b-0 overflow-hidden flex flex-col translate-x-1 translate-y-1.5 -rotate-2 group-hover:translate-x-0 group-hover:translate-y-0.5 group-hover:rotate-0 transition-transform duration-200 ease-out"
          >
            {chromeBar}
            <div className="p-2 flex-1 overflow-hidden">
              <HtmlMiniBody type={type} palette={palette} isBlank={isBlank} />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        data-template-mini-preview="true"
        aria-hidden="true"
        className={`w-full h-full flex items-end justify-center px-2.5 pt-2 select-none pointer-events-none ${className}`}
      >
        <div
          data-template-mini-sheet="true"
          className="w-full h-full rounded-t-[8px] border border-b-0 overflow-hidden flex flex-col transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:scale-[1.015]"
        >
          {chromeBar}
          <div className="p-1.5 flex-1 overflow-hidden">
            <HtmlMiniBody type={type} palette={palette} isBlank={isBlank} />
          </div>
        </div>
      </div>
    );
  }

  // Markdown & Plain Text document sheet
  if (isPeek) {
    return (
      <div
        data-template-mini-preview="true"
        aria-hidden="true"
        className={`w-full h-full select-none pointer-events-none pt-2 pl-2 ${className}`}
      >
        <div
          data-template-mini-sheet="true"
          className={`w-full h-full rounded-tl-[10px] border border-r-0 border-b-0 p-2 overflow-hidden translate-x-1 translate-y-1.5 -rotate-2 group-hover:translate-x-0 group-hover:translate-y-0.5 group-hover:rotate-0 transition-transform duration-200 ease-out ${
            isBlank ? "border-dashed" : ""
          }`}
        >
          <DocumentMiniBody type={type} format={format} palette={palette} isBlank={isBlank} />
        </div>
      </div>
    );
  }

  return (
    <div
      data-template-mini-preview="true"
      aria-hidden="true"
      className={`w-full h-full flex items-end justify-center px-2.5 pt-2 select-none pointer-events-none ${className}`}
    >
      <div
        data-template-mini-sheet="true"
        className="w-full h-full rounded-t-[8px] border border-b-0 p-2 overflow-hidden transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:scale-[1.015]"
      >
        <DocumentMiniBody type={type} format={format} palette={palette} isBlank={isBlank} />
      </div>
    </div>
  );
};
