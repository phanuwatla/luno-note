import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { extractThemeColorRulesFromCss } from "../src/lib/themeColorRulesExtractor";

const VIRTUAL_MODULE_ID = "virtual:luno-theme-color-rules";
const RESOLVED_VIRTUAL_MODULE_ID = `\0${VIRTUAL_MODULE_ID}`;

/**
 * Vite plugin that reads `src/index.css` and exposes a pre-indexed map of
 * color-bearing rules for all 48 Visual Themes via `virtual:luno-theme-color-rules`.
 *
 * Works identically in `vite` dev (with HMR when `src/index.css` changes),
 * production `vite build` / Electron `file://` bundles, and Vitest tests.
 */
export function lunoThemeColorRulesPlugin(rootDir: string): Plugin {
  const indexCssPath = path.resolve(rootDir, "src/index.css");

  return {
    name: "luno-theme-color-rules",
    resolveId(id) {
      if (id === VIRTUAL_MODULE_ID) {
        return RESOLVED_VIRTUAL_MODULE_ID;
      }
      return null;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_MODULE_ID) return null;
      this.addWatchFile(indexCssPath);
      const cssText = fs.readFileSync(indexCssPath, "utf8");
      const rulesMap = extractThemeColorRulesFromCss(cssText);
      return `export const THEME_COLOR_RULES = ${JSON.stringify(rulesMap)};\n`;
    },
    handleHotUpdate(ctx) {
      if (path.resolve(ctx.file) !== indexCssPath) return;
      const mod = ctx.server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_MODULE_ID);
      if (mod) {
        ctx.server.moduleGraph.invalidateModule(mod);
        return [...ctx.modules, mod];
      }
    },
  };
}
