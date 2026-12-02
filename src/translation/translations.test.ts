import { describe, it, expect } from "vitest";
import en from "./en";
import th from "./th";
import fs from "fs";
import path from "path";
import ts from "typescript";
import { APP_THEMES, APPEARANCE_STYLE_OPTIONS, FONT_OPTIONS } from "@/hooks/useAppSettings";
import {
  ICON_PACK_OPTIONS,
  LUCIDE_ICON_CATEGORIES,
  TABLER_ICON_CATEGORIES,
  PHOSPHOR_ICON_CATEGORIES,
  PHOSPHOR_DUOTONE_ICON_CATEGORIES,
  REMIX_ICON_CATEGORIES,
  ICONOIR_ICON_CATEGORIES,
} from "@/lib/iconPacks";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): Set<string> {
  const keys = new Set<string>();
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const nested = flattenKeys(v as Record<string, unknown>, fullKey);
      for (const nk of nested) keys.add(nk);
    } else {
      keys.add(fullKey);
    }
  }
  return keys;
}

const enKeys = flattenKeys(en);
const thKeys = flattenKeys(th);

describe("Translation Dictionary Integrity", () => {
  it("en and th have no missing keys between each other", () => {
    const missingInTh = [...enKeys].filter((k) => !thKeys.has(k));
    const missingInEn = [...thKeys].filter((k) => !enKeys.has(k));

    expect(missingInTh, `Keys in EN but missing in TH: ${missingInTh.join(", ")}`).toEqual([]);
    expect(missingInEn, `Keys in TH but missing in EN: ${missingInEn.join(", ")}`).toEqual([]);
  });

  it("has no empty strings in en or th dictionaries", () => {
    function findEmpty(obj: Record<string, unknown>, prefix = ""): string[] {
      const empties: string[] = [];
      for (const [k, v] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === "object" && !Array.isArray(v)) {
          empties.push(...findEmpty(v as Record<string, unknown>, fullKey));
        } else if (v === "" || v === undefined || v === null) {
          empties.push(fullKey);
        }
      }
      return empties;
    }

    expect(findEmpty(en)).toEqual([]);
    expect(findEmpty(th)).toEqual([]);
  });

  it("en and th have no duplicate keys in source files", () => {
    function findDuplicateKeysInFile(filePath: string): string[] {
      const content = fs.readFileSync(filePath, "utf-8");
      const duplicates: string[] = [];
      const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);

      function walk(node: ts.Node) {
        if (ts.isObjectLiteralExpression(node)) {
          const keys = new Set<string>();
          for (const prop of node.properties) {
            if (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop)) {
              const name = prop.name.getText(sourceFile);
              if (keys.has(name)) {
                duplicates.push(`${path.basename(filePath)}: duplicate key "${name}"`);
              } else {
                keys.add(name);
              }
            }
          }
        }
        ts.forEachChild(node, walk);
      }

      walk(sourceFile);
      return duplicates;
    }

    const enPath = path.resolve(__dirname, "en.ts");
    const thPath = path.resolve(__dirname, "th.ts");

    expect(findDuplicateKeysInFile(enPath)).toEqual([]);
    expect(findDuplicateKeysInFile(thPath)).toEqual([]);
  });

  it("contains all theme translation keys for APP_THEMES", () => {
    for (const theme of APP_THEMES) {
      const themeKey = `theme${theme.id.charAt(0).toUpperCase()}${theme.id.slice(1)}`;
      const fullKey = `settings.${themeKey}`;
      expect(enKeys.has(fullKey), `Missing EN theme key: ${fullKey}`).toBe(true);
      expect(thKeys.has(fullKey), `Missing TH theme key: ${fullKey}`).toBe(true);
    }
  });

  it("contains all font nameKey values", () => {
    for (const font of FONT_OPTIONS) {
      expect(enKeys.has(font.nameKey), `Missing EN font key: ${font.nameKey}`).toBe(true);
      expect(thKeys.has(font.nameKey), `Missing TH font key: ${font.nameKey}`).toBe(true);
    }
  });

  it("contains all appearance style nameKey and descKey values", () => {
    for (const style of APPEARANCE_STYLE_OPTIONS) {
      expect(enKeys.has(style.nameKey), `Missing EN style nameKey: ${style.nameKey}`).toBe(true);
      expect(thKeys.has(style.nameKey), `Missing TH style nameKey: ${style.nameKey}`).toBe(true);
      expect(enKeys.has(style.descKey), `Missing EN style descKey: ${style.descKey}`).toBe(true);
      expect(thKeys.has(style.descKey), `Missing TH style descKey: ${style.descKey}`).toBe(true);
    }
  });

  it("contains all icon category and icon pack keys", () => {
    const allCategories = [
      ...LUCIDE_ICON_CATEGORIES,
      ...TABLER_ICON_CATEGORIES,
      ...PHOSPHOR_ICON_CATEGORIES,
      ...PHOSPHOR_DUOTONE_ICON_CATEGORIES,
      ...REMIX_ICON_CATEGORIES,
      ...ICONOIR_ICON_CATEGORIES,
    ];
    for (const cat of allCategories) {
      expect(enKeys.has(cat.nameKey), `Missing EN icon category: ${cat.nameKey}`).toBe(true);
      expect(thKeys.has(cat.nameKey), `Missing TH icon category: ${cat.nameKey}`).toBe(true);
    }
    for (const pack of ICON_PACK_OPTIONS) {
      expect(enKeys.has(pack.nameKey), `Missing EN icon pack: ${pack.nameKey}`).toBe(true);
      expect(thKeys.has(pack.nameKey), `Missing TH icon pack: ${pack.nameKey}`).toBe(true);
      expect(enKeys.has(pack.descKey), `Missing EN icon pack: ${pack.descKey}`).toBe(true);
      expect(thKeys.has(pack.descKey), `Missing TH icon pack: ${pack.descKey}`).toBe(true);
    }
  });

  it("all literal t('...') calls across source code exist in translation dictionaries", () => {
    function getAllSourceFiles(dir: string): string[] {
      const files: string[] = [];
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== "node_modules" && entry.name !== ".git" && entry.name !== "dist") {
            files.push(...getAllSourceFiles(full));
          }
        } else if (entry.isFile() && (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx"))) {
          files.push(full);
        }
      }
      return files;
    }

    const srcDir = path.resolve(__dirname, "..");
    const allFiles = getAllSourceFiles(srcDir);
    const tCallRegex = /\bt\(\s*["']([^"'\n\r]+)["']\s*[,)]/g;

    const missingInEn: { key: string; file: string }[] = [];
    const missingInTh: { key: string; file: string }[] = [];

    for (const file of allFiles) {
      if (file.includes(path.join("src", "translation"))) continue;
      const content = fs.readFileSync(file, "utf-8");
      let match: RegExpExecArray | null;
      while ((match = tCallRegex.exec(content)) !== null) {
        const key = match[1].trim();
        if (!key || key.includes("${")) continue;

        if (!enKeys.has(key)) {
          missingInEn.push({ key, file: path.relative(srcDir, file) });
        }
        if (!thKeys.has(key)) {
          missingInTh.push({ key, file: path.relative(srcDir, file) });
        }
      }
    }

    expect(
      missingInEn,
      `Keys called with t(...) but missing in EN: ${JSON.stringify(missingInEn, null, 2)}`
    ).toEqual([]);
    expect(
      missingInTh,
      `Keys called with t(...) but missing in TH: ${JSON.stringify(missingInTh, null, 2)}`
    ).toEqual([]);
  });

  it("en and th have identical {placeholder} interpolation tokens for every key", () => {
    function flattenValues(obj: Record<string, unknown>, prefix = ""): Map<string, string> {
      const map = new Map<string, string>();
      for (const [k, v] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === "object" && !Array.isArray(v)) {
          for (const [nk, nv] of flattenValues(v as Record<string, unknown>, fullKey)) {
            map.set(nk, nv);
          }
        } else if (typeof v === "string") {
          map.set(fullKey, v);
        }
      }
      return map;
    }

    const extractPlaceholders = (text: string) =>
      [...new Set(Array.from(text.matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]))].sort();

    const enValues = flattenValues(en);
    const thValues = flattenValues(th);
    const mismatches: { key: string; en: string[]; th: string[] }[] = [];

    for (const [key, enText] of enValues.entries()) {
      const thText = thValues.get(key);
      if (typeof thText !== "string") continue;
      const enPh = extractPlaceholders(enText);
      const thPh = extractPlaceholders(thText);
      if (enPh.join(",") !== thPh.join(",")) {
        mismatches.push({ key, en: enPh, th: thPh });
      }
    }

    expect(
      mismatches,
      `Placeholder mismatches between EN and TH: ${JSON.stringify(mismatches, null, 2)}`
    ).toEqual([]);
  });

  it("UI components do not use inline isTh/language==='th' ternaries for Thai strings (LN-I18N-01)", () => {
    const ALLOWED_DATA_FILES = new Set([
      "translation/en.ts",
      "translation/th.ts",
      "lib/thaiKeyboardMapper.ts",
      "lib/spellChecker.ts",
      "lib/wrongLanguageDetector.ts",
      "lib/templates.ts",
      "lib/templateDefinitions.ts",
      "lib/canvas/canvasTemplates.ts",
      "lib/tips.ts",
      "lib/welcomeNote.ts",
      "lib/iconPacks.ts",
      "lib/geminiApi.ts",
      "lib/inkoPdfBridge.ts",
      "components/WhatsNewView.tsx",
      "components/editor/slashItems.tsx",
    ]);

    const srcDir = path.resolve(__dirname, "..");
    const violations: string[] = [];

    function scanDir(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== "node_modules" && entry.name !== ".git" && entry.name !== "dist") {
            scanDir(full);
          }
        } else if (
          /\.(ts|tsx)$/.test(entry.name) &&
          !/\.test\.(ts|tsx)$/.test(entry.name)
        ) {
          const rel = path.relative(srcDir, full).replace(/\\/g, "/");
          if (ALLOWED_DATA_FILES.has(rel)) continue;
          const code = fs.readFileSync(full, "utf-8");
          if (!/[\u0E00-\u0E7F]/.test(code)) continue;
          const sf = ts.createSourceFile(full, code, ts.ScriptTarget.Latest, true, full.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

          const visit = (node: ts.Node) => {
            if (ts.isConditionalExpression(node)) {
              const cond = node.condition.getText(sf);
              if (
                /\bisTh\b|\bisThai\b|language\s*===\s*["']th["']|lang\s*===\s*["']th["']/.test(cond) &&
                /[\u0E00-\u0E7F]/.test(node.whenTrue.getText(sf))
              ) {
                const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
                violations.push(`${rel}:${line}`);
                return;
              }
            }
            ts.forEachChild(node, visit);
          };
          visit(sf);
        }
      }
    }

    scanDir(srcDir);
    expect(
      violations,
      `Found inline Thai language ternaries outside translation dictionaries: ${violations.join(", ")}`
    ).toEqual([]);
  });
});
