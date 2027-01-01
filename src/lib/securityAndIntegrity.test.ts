import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { savePdfAnnotationSidecar, loadPdfAnnotationSidecar } from "@/lib/inkoPdfBridge";
import { generateQrCodeSvg } from "@/lib/qrCode";
import { parseEncryptedEnvelope, isLockableTextFile } from "@/lib/noteCrypto";
import {
  APP_THEMES,
  APPEARANCE_STYLE_OPTIONS,
  DEFAULT_SETTINGS,
  FONT_OPTIONS,
  TOOLBAR_PRESETS,
  VALID_APPEARANCE_STYLE_TONES,
  sanitizeWorkspaceSettingsPayload,
} from "@/hooks/useAppSettings";
import {
  buildLunoAiLiveContext,
  formatLunoAiLiveContextForPrompt,
  getAvailableAppOptionsCatalog,
} from "@/lib/lunoAiContext";
import {
  FORBIDDEN_SETTING_KEYS,
  SAFE_TIER0_SETTING_KEYS,
  SENSITIVE_TIER1_SETTING_KEYS,
  validateAndClassifyAiActions,
} from "@/lib/lunoAiActions";
import { ICON_PACK_OPTIONS } from "@/lib/iconPacks";
import { NOTE_TEMPLATE_METADATA } from "@/lib/templates";
import { SYSTEM_TAB_IDS } from "@/lib/systemTabs";
import { generatePdfHtml } from "@/lib/pdfExportGenerator";
import { generateDocHtml } from "@/lib/docExportGenerator";
import { docxToHtml } from "@/lib/docxUtils";

describe("Security & Data Integrity Regression Guards", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("C-04: PDF bookmark saves never overwrite PDF annotations in localStorage", async () => {
    const params = {
      noteId: "note-pdf-1",
      fileName: "report.pdf",
      folderPath: "docs",
      filePath: "/workspace/docs/report.pdf",
    };

    const canvasData = JSON.stringify({ pages: { "1": { strokes: [{ id: "s1" }] } } });
    const bookmarks = [{ id: "bm-1", page: 1, title: "Intro", createdAt: new Date().toISOString() }];

    await savePdfAnnotationSidecar({
      ...params,
      canvasData,
      bookmarks,
      addHistoryVersion: false,
    });

    const allKeys = Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i) || "");
    const annotationKeys = allKeys.filter((k) => k.startsWith("luno-pdf-annotations:"));
    const bookmarkKeys = allKeys.filter((k) => k.startsWith("luno-pdf-bookmarks:"));

    expect(annotationKeys.length).toBeGreaterThan(0);
    expect(bookmarkKeys.length).toBeGreaterThan(0);

    const loaded = await loadPdfAnnotationSidecar(params);
    expect(loaded).not.toBeNull();
    expect(loaded!.canvasData).toBe(canvasData);
    expect(loaded!.bookmarks).toEqual(bookmarks);
  });

  it("C-01: QR SVG generator rejects XSS payloads in color and numeric parameters", () => {
    const svg = generateQrCodeSvg("https://example.com", {
      foregroundColor: '" onload="alert(1)" fill="',
      backgroundColor: 'white"><script>alert(1)</script><rect fill="',
      size: ('300" onload="alert(1)' as unknown) as number,
      margin: (-999 as unknown) as number,
    });

    expect(svg).toContain("<svg");
    expect(svg).toContain('width="300"');
    expect(svg).not.toContain("onload");
    expect(svg).not.toContain("<script");
  });

  it("H-09: parseEncryptedEnvelope clamps PBKDF2 iterations within safe bounds", () => {
    const hugeEnvelope = JSON.stringify({
      luno_locked: true,
      version: 2,
      alg: "AES-GCM",
      kdf: "PBKDF2-SHA256",
      iterations: 999_999_999,
      salt: "AAAAAAAAAAAAAAAAAAAAAA==",
      iv: "AAAAAAAAAAAAAAAA",
      ciphertext: "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    });
    const parsedHuge = parseEncryptedEnvelope(hugeEnvelope);
    expect(parsedHuge).not.toBeNull();
    expect(parsedHuge!.iterations).toBeLessThanOrEqual(2_000_000);

    const tinyEnvelope = JSON.stringify({
      luno_locked: true,
      version: 2,
      alg: "AES-GCM",
      kdf: "PBKDF2-SHA256",
      iterations: 1,
      salt: "AAAAAAAAAAAAAAAAAAAAAA==",
      iv: "AAAAAAAAAAAAAAAA",
      ciphertext: "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    });
    const parsedTiny = parseEncryptedEnvelope(tinyEnvelope);
    expect(parsedTiny).not.toBeNull();
    expect(parsedTiny!.iterations).toBeGreaterThanOrEqual(100_000);
  });

  it("C-03: sanitizeWorkspaceSettingsPayload strips local secrets and personal credentials", () => {
    const payload = sanitizeWorkspaceSettingsPayload({
      theme: "emerald",
      userName: "Alice",
      geminiApiKey: "AIza-secret-key",
      pollinationsApiKey: "sk_secret_pollinations",
      googleDriveClientId: "client-id-secret",
      ollamaBaseUrl: "http://192.168.1.50:11434",
      aiMemoryNotes: ["Always summarize concisely"],
    } as Parameters<typeof sanitizeWorkspaceSettingsPayload>[0] & { ollamaBaseUrl?: string }) as Record<string, unknown>;

    expect(payload.userName).toBeUndefined();
    expect(payload.geminiApiKey).toBeUndefined();
    expect(payload.pollinationsApiKey).toBeUndefined();
    expect(payload.googleDriveClientId).toBeUndefined();
    expect(payload.ollamaBaseUrl).toBeUndefined();
    expect(payload.aiMemoryNotes).toBeUndefined();
    expect(payload.theme).toBe("emerald");
  });

  it("LN-SEC-02: PDF and DOC export generators sanitize bodyHtml and reject CSS injection in theme/font options", () => {
    const maliciousBody =
      '<p>Safe paragraph</p><script>window.__pwned = true;</script><img src="x" onerror="alert(1)" /><iframe src="file:///etc/passwd"></iframe>';
    const pdfHtml = generatePdfHtml({
      title: "Test Note",
      bodyHtml: maliciousBody,
      customAccentColor: "#0d9488; } body { background: url(javascript:alert(1))",
      editorFontFamily: "inter'; } </style><script>alert(1)</script>",
    });
    expect(pdfHtml).toContain("Safe paragraph");
    expect(pdfHtml).not.toContain("<script");
    expect(pdfHtml).not.toContain("<iframe");
    expect(pdfHtml).not.toContain("onerror");
    expect(pdfHtml).not.toContain("javascript:alert");

    const docHtml = generateDocHtml({
      title: "Test Note",
      bodyHtml: maliciousBody,
      customAccentColor: "red; }</style><script>alert(1)</script>",
      editorFontFamily: "sarabun';}</style><script>alert(1)</script>",
    });
    expect(docHtml).toContain("Safe paragraph");
    expect(docHtml).not.toContain("<script");
    expect(docHtml).not.toContain("<iframe");
    expect(docHtml).not.toContain("onerror");
  });

  it("LN-SEC-02: docxToHtml sanitizes HTML returned from Mammoth before storing in notes", async () => {
    const win = window as unknown as {
      mammoth?: { convertToHtml: (opts: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }> };
    };
    const prevMammoth = win.mammoth;
    win.mammoth = {
      convertToHtml: async () => ({
        value: '<p>Imported DOCX</p><script>alert("xss")</script><a href="javascript:alert(1)" onclick="evil()">Link</a>',
      }),
    };
    try {
      const dummyFile = {
        arrayBuffer: async () => new ArrayBuffer(8),
      } as unknown as File;
      const sanitized = await docxToHtml(dummyFile);
      expect(sanitized).toContain("<p>Imported DOCX</p>");
      expect(sanitized).not.toContain("<script");
      expect(sanitized).not.toContain("javascript:");
      expect(sanitized).not.toContain("onclick");
    } finally {
      win.mammoth = prevMammoth;
    }
  });

  it("LN-SEC-01 & LN-PERF-02: Electron main process enforces symlink-aware confinement, OAuth state CSRF, and lazy mammoth loading", () => {
    const mainJsPath = path.resolve(process.cwd(), "electron/main.js");
    const mainJs = fs.readFileSync(mainJsPath, "utf8");

    expect(mainJs).toContain("resolveExistingRealPath");
    expect(mainJs).toContain("isAllowedWorkspaceRoot");
    expect(mainJs).toContain("oauthState");
    expect(mainJs).toContain("queryState !== oauthState");
    expect(mainJs).toContain("if (/^local\\//i.test(rawPath))");
    expect(mainJs).toContain('if (!fullPath || typeof fullPath !== "string" || !isPathAllowedForIpc(fullPath))');

    const mainTsxPath = path.resolve(process.cwd(), "src/main.tsx");
    const mainTsx = fs.readFileSync(mainTsxPath, "utf8");
    expect(mainTsx).not.toContain("mammoth.browser.min.js");
  });

  it("LN-TEST-01: package.json retains required development, test, and Electron build scripts", () => {
    const pkgPath = path.resolve(process.cwd(), "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));

    expect(pkg.scripts).toBeDefined();
    expect(pkg.scripts.dev).toBe("vite");
    expect(pkg.scripts.build).toBe("vite build");
    expect(pkg.scripts.test).toBe("vitest run");
    expect(pkg.scripts["helper:build"]).toContain("scripts/build-fix-language-helper.mjs");
    expect(pkg.scripts["electron:dev"]).toContain("concurrently");
    expect(pkg.scripts["electron:dev"]).toContain("electron .");
    expect(pkg.scripts["electron:build"]).toContain("electron-builder");
    expect(pkg.build?.appId).toBe("com.luno.note");
    expect(pkg.devDependencies?.electron).toBeDefined();
    expect(pkg.devDependencies?.vite).toBeDefined();
    expect(pkg.devDependencies?.vitest).toBeDefined();
  });

  it("LN-SEC-02: JSON Canvas parser rejects dangerous protocols & traversal paths and escapes SVG exports", async () => {
    const schema = await import("./canvas/canvasSchema");
    const exporter = await import("./canvas/canvasExporter");

    expect(schema.sanitizeCanvasLinkUrl("javascript:alert(1)")).toBe("");
    expect(schema.sanitizeCanvasLinkUrl("data:text/html,<script>1</script>")).toBe("");
    expect(schema.sanitizeCanvasLinkUrl("https://luno.example/page")).toBe("https://luno.example/page");
    expect(schema.sanitizeCanvasColor("red; background-image: url(evil)")).toBeUndefined();
    expect(schema.sanitizeCanvasFilePath("../../../etc/passwd")).toBe("");

    const svg = exporter.generateCanvasSvg({
      nodes: [{ id: "1", type: "text", x: 0, y: 0, width: 200, height: 100, text: '<img src=x onerror="alert(1)">' }],
      edges: [],
    });
    expect(svg).not.toContain("<img");
    expect(svg).toContain("&lt;img");
  });

  it("LN-LOCK-01: every file type creatable in Luno Note dialogs and CreateNoteOptions is lockable with PIN", () => {
    const extractNewFileDialogExts = (filePath: string, selectId: string): string[] => {
      const src = fs.readFileSync(path.resolve(process.cwd(), filePath), "utf8");
      const idIdx = src.indexOf(`id="${selectId}"`);
      expect(idIdx).toBeGreaterThan(-1);
      const block = src.slice(idIdx, idIdx + 1200);
      const selectEnd = block.indexOf("</Select>");
      expect(selectEnd).toBeGreaterThan(-1);
      const selectBlock = block.slice(0, selectEnd);
      const matches = Array.from(selectBlock.matchAll(/<SelectItem\s+value="([^"]+)"/g)).map((m) => m[1]);
      expect(matches.length).toBeGreaterThan(0);
      return matches;
    };

    const sidebarExts = extractNewFileDialogExts("src/components/Sidebar.tsx", "new-file-ext");
    const editorExts = extractNewFileDialogExts("src/components/Editor.tsx", "new-file-ext-editor");
    expect(new Set(sidebarExts)).toEqual(new Set(editorExts));

    for (const ext of new Set([...sidebarExts, ...editorExts])) {
      expect(
        isLockableTextFile(`example.${ext}`),
        `Creatable file extension ".${ext}" must be lockable via isLockableTextFile (LN-LOCK-01)`
      ).toBe(true);
    }

    // Also verify all contentFormat union members in CreateNoteOptions are lockable
    const fileHandlesSrc = fs.readFileSync(path.resolve(process.cwd(), "src/lib/fileHandles.ts"), "utf8");
    const optionsMatch = fileHandlesSrc.match(/export type CreateNoteOptions = \{[\s\S]*?contentFormat\?:\s*([^;]+);/);
    expect(optionsMatch).not.toBeNull();
    const formats = Array.from(optionsMatch![1].matchAll(/"([^"]+)"/g)).map((m) => m[1]);
    expect(formats.length).toBeGreaterThan(0);
    for (const fmt of formats) {
      expect(
        isLockableTextFile(undefined, undefined, fmt),
        `Creatable contentFormat "${fmt}" must be lockable via isLockableTextFile (LN-LOCK-01)`
      ).toBe(true);
    }

    // Verify Editor history cleanup wipes Canvas session undo/redo cache on lock/relock
    const editorSessionSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/editorSessionState.ts"),
      "utf8"
    );
    expect(editorSessionSrc).toContain("clearCanvasHistorySession(noteId)");
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/Editor.tsx"), "utf8");
    expect(editorSrc).toContain('from "@/lib/editorSessionState"');
    expect(editorSrc).toContain("clearNoteEditorHistory");
  });

  it("LN-SEC-02: Luno AI live context and action engine strictly isolate secrets and PIN-locked notes", () => {
    const secretSettings = {
      ...DEFAULT_SETTINGS,
      userName: "SafeUser",
      geminiApiKey: "AIzaSySecretGuardKey123",
      pollinationsApiKey: "sk_pollinations_secret_guard_999",
      googleDriveClientId: "secret-drive-client-id",
      ollamaBaseUrl: "http://10.0.0.9:11434",
    };
    const lockedNote = {
      id: "pin-locked-1",
      title: "VaultSecret",
      fileName: "VaultSecret.md",
      content: "PLAINTEXT_SHOULD_NEVER_LEAK",
      isLocked: true,
      isDecrypted: true,
      tags: ["hidden-tag"],
      createdAt: 1,
      updatedAt: 2,
    };

    const snap = buildLunoAiLiveContext({
      settings: secretSettings,
      notes: [lockedNote],
      activeNote: lockedNote,
      openedFolderName: "C:\\Users\\Private\\Notes",
    });
    const serialized = `${JSON.stringify(snap)}\n${formatLunoAiLiveContextForPrompt(snap, "full")}`;
    expect(serialized).not.toContain("AIzaSySecretGuardKey123");
    expect(serialized).not.toContain("sk_pollinations_secret_guard_999");
    expect(serialized).not.toContain("secret-drive-client-id");
    expect(serialized).not.toContain("10.0.0.9");
    expect(serialized).not.toContain("PLAINTEXT_SHOULD_NEVER_LEAK");
    expect(serialized).not.toContain("hidden-tag");
    expect(serialized).not.toContain("C:\\Users\\Private");

    // Ensure every forbidden key is hard-blocked (Tier 2)
    for (const forbidden of [
      "geminiApiKey",
      "pollinationsApiKey",
      "googleDriveClientId",
      "ollamaBaseUrl",
      "aiConfirmAllActions",
    ]) {
      expect(FORBIDDEN_SETTING_KEYS.has(forbidden)).toBe(true);
    }
    const blocked = validateAndClassifyAiActions(
      [
        { type: "update_settings", payload: { geminiApiKey: "evil" } },
        { type: "move_note_to_trash", payload: { noteId: "pin-locked-1" } },
      ],
      { settings: secretSettings, notes: [lockedNote] }
    );
    expect(blocked).toHaveLength(2);
    expect(blocked.every((a) => a.tier === 2 && a.status === "blocked")).toBe(true);
  });

  it("LN-AI-01: every AppSettings key, customization catalog, and system tab stays continuously synced with Luno AI", () => {
    const allSettingKeys = Object.keys(DEFAULT_SETTINGS);
    for (const key of allSettingKeys) {
      const inSafe = SAFE_TIER0_SETTING_KEYS.has(key);
      const inSensitive = SENSITIVE_TIER1_SETTING_KEYS.has(key);
      const inForbidden = FORBIDDEN_SETTING_KEYS.has(key);
      const bucketCount = Number(inSafe) + Number(inSensitive) + Number(inForbidden);

      expect(
        bucketCount,
        `AppSettings key "${key}" must be classified in EXACTLY ONE Luno AI security bucket (SAFE_TIER0_SETTING_KEYS, SENSITIVE_TIER1_SETTING_KEYS, or FORBIDDEN_SETTING_KEYS) and synced with lunoAiContext.ts & lunoKnowledge.ts (LN-AI-01)`
      ).toBe(1);
    }

    // Dynamic options catalog must always reflect live source-of-truth registries
    const catalog = getAvailableAppOptionsCatalog();
    expect(catalog.themes).toHaveLength(APP_THEMES.length);
    expect(catalog.appearanceStyles).toHaveLength(APPEARANCE_STYLE_OPTIONS.length);
    expect(catalog.appearanceStyleTones).toHaveLength(VALID_APPEARANCE_STYLE_TONES.length);
    expect(catalog.fonts).toHaveLength(FONT_OPTIONS.length);
    expect(catalog.iconPacks).toHaveLength(ICON_PACK_OPTIONS.length);
    expect(catalog.toolbarPresets).toHaveLength(TOOLBAR_PRESETS.length);
    expect(catalog.templates).toHaveLength(Object.keys(NOTE_TEMPLATE_METADATA).length);

    // Every non-AI system tab must be reachable via open_app_view
    for (const tabId of SYSTEM_TAB_IDS) {
      if (tabId === "luno-ai") continue;
      const result = validateAndClassifyAiActions(
        [{ type: "open_app_view", payload: { view: tabId } }],
        { settings: DEFAULT_SETTINGS, notes: [] }
      );
      expect(
        result.length,
        `System tab "${tabId}" must be supported by Luno AI open_app_view (LN-AI-01)`
      ).toBe(1);
      expect(result[0].status).not.toBe("blocked");
    }
  });

  it("LN-ICON-01 & LN-PERF-01: all non-test UI source files use pack-aware icons via AppIcon/iconPacks (zero direct icon-pack imports outside iconRegistries.ts)", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const directPackImportRe =
      /from\s+["'](?:lucide-react|@tabler\/icons-react|@phosphor-icons\/react|@remixicon\/react|iconoir-react(?:\/(?:regular|solid))?)["']/;
    const wildcardPackImportRe =
      /import\s+\*\s+as\s+\w+\s+from\s+["'](?:lucide-react|@tabler\/icons-react|@phosphor-icons\/react|@remixicon\/react|iconoir-react(?:\/(?:regular|solid))?)["']/;

    const directImportViolations: string[] = [];
    const wildcardViolations: string[] = [];

    const walk = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          walk(fullPath);
          continue;
        }
        if (!/\.(ts|tsx)$/.test(ent.name)) continue;
        if (ent.name.includes(".test.")) continue;

        const relPath = path.relative(srcRoot, fullPath).replace(/\\/g, "/");
        const content = fs.readFileSync(fullPath, "utf8");

        if (wildcardPackImportRe.test(content)) {
          wildcardViolations.push(relPath);
        }
        if (relPath !== "lib/iconRegistries.ts" && directPackImportRe.test(content)) {
          directImportViolations.push(relPath);
        }
      }
    };

    walk(srcRoot);

    expect(
      wildcardViolations,
      `Wildcard icon-pack imports are forbidden (LN-PERF-01): ${wildcardViolations.join(", ")}`
    ).toEqual([]);
    expect(
      directImportViolations,
      `Direct icon-pack imports bypass the user's Icon Pack setting (LN-ICON-01). Import from "@/components/shared/AppIcon" or register new icons in src/lib/iconRegistries.ts + src/lib/iconPacks.ts + src/components/shared/AppIcon.tsx instead: ${directImportViolations.join(", ")}`
    ).toEqual([]);
  });
});
