import { describe, it, expect, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_MAX_WORKSPACE_ENTRIES,
  DEFAULT_MAX_WORKSPACE_DEPTH,
  scanWorkspaceTree,
} = require("../../electron/workspaceTreeScanner.js") as {
  DEFAULT_MAX_WORKSPACE_ENTRIES: number;
  DEFAULT_MAX_WORKSPACE_DEPTH: number;
  scanWorkspaceTree: (
    rootDir: string,
    options?: { maxEntries?: number; maxDepth?: number; fileBatchSize?: number }
  ) => Promise<{
    entries: Array<{
      fileName: string;
      folderPath: string;
      relativePath: string;
      fullPath: string;
      content: string;
      contentFormat: string;
      fileType?: string;
      fileSize: number;
      createdAt: number;
      updatedAt: number;
    }>;
    folderPaths: string[];
  }>;
};

describe("Electron workspaceTreeScanner", () => {
  const tempDirs: string[] = [];

  function makeTempDir(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        /* ignore cleanup errors */
      }
    }
  });

  it("scans workspaces exceeding 1,000 files without truncating later folders or files", async () => {
    const root = makeTempDir("luno-scan-large-");
    const mediaCacheDir = path.join(root, "Chapter 1", "cache", "audio");
    const laterChapterDir = path.join(root, "Chapter 9", "Script");
    const thaiDir = path.join(root, "บทบรรยายฉบับปรับปรุง");

    fs.mkdirSync(mediaCacheDir, { recursive: true });
    fs.mkdirSync(laterChapterDir, { recursive: true });
    fs.mkdirSync(thaiDir, { recursive: true });

    // Create 1,120 files inside Chapter 1/cache/audio (exceeding the legacy 1,000-file cap)
    for (let i = 0; i < 1120; i++) {
      fs.writeFileSync(path.join(mediaCacheDir, `clip_${String(i).padStart(4, "0")}.wav`), "riff");
    }
    fs.writeFileSync(path.join(laterChapterDir, "Chapter9.md"), "# Chapter 9");
    fs.writeFileSync(path.join(thaiDir, "บทที่ 9.md"), "# บทที่ 9");
    fs.writeFileSync(path.join(root, "Meta Prompt Guide.md"), "# Guide");

    const result = await scanWorkspaceTree(root);

    expect(DEFAULT_MAX_WORKSPACE_ENTRIES).toBeGreaterThanOrEqual(50000);
    expect(result.entries).toHaveLength(1123);
    expect(result.folderPaths).toContain("Chapter 9");
    expect(result.folderPaths).toContain("Chapter 9/Script");
    expect(result.folderPaths).toContain("บทบรรยายฉบับปรับปรุง");

    const byRel = new Map(result.entries.map((e) => [e.relativePath, e]));
    expect(byRel.get("Meta Prompt Guide.md")?.content).toBe("# Guide");
    expect(byRel.get("Chapter 9/Script/Chapter9.md")?.content).toBe("# Chapter 9");
    expect(byRel.get("บทบรรยายฉบับปรับปรุง/บทที่ 9.md")?.content).toBe("# บทที่ 9");
  });

  it("scans folders nested deeper than 10 levels cleanly", async () => {
    const root = makeTempDir("luno-scan-depth-");
    let current = root;
    const segments: string[] = [];
    for (let level = 1; level <= 12; level++) {
      const seg = `L${level}`;
      segments.push(seg);
      current = path.join(current, seg);
    }
    fs.mkdirSync(current, { recursive: true });
    fs.writeFileSync(path.join(current, "deep-note.md"), "# Deep Note");

    const result = await scanWorkspaceTree(root);
    const expectedFolder = segments.join("/");

    expect(DEFAULT_MAX_WORKSPACE_DEPTH).toBeGreaterThanOrEqual(32);
    expect(result.folderPaths).toContain(expectedFolder);
    expect(result.entries.some((e) => e.relativePath === `${expectedFolder}/deep-note.md`)).toBe(true);
  });

  it("traverses breadth-first so root files and sibling folders are found before deep subfolders fill a cap", async () => {
    const root = makeTempDir("luno-scan-bfs-");
    const deepDir = path.join(root, "A-Folder", "sub1", "sub2");
    const siblingDir = path.join(root, "Z-Folder");
    fs.mkdirSync(deepDir, { recursive: true });
    fs.mkdirSync(siblingDir, { recursive: true });

    for (let i = 0; i < 20; i++) {
      fs.writeFileSync(path.join(deepDir, `deep_${i}.wav`), "x");
    }
    fs.writeFileSync(path.join(root, "RootNote.md"), "# Root");
    fs.writeFileSync(path.join(siblingDir, "SiblingNote.md"), "# Sibling");

    const result = await scanWorkspaceTree(root, { maxEntries: 5 });

    expect(result.folderPaths).toContain("A-Folder");
    expect(result.folderPaths).toContain("Z-Folder");
    expect(result.entries.some((e) => e.relativePath === "RootNote.md")).toBe(true);
    expect(result.entries.some((e) => e.relativePath === "Z-Folder/SiblingNote.md")).toBe(true);
  });

  it("skips ignored directories, hidden/temp files, and directory junctions escaping the root", async () => {
    const root = makeTempDir("luno-scan-filter-");
    const outsideDir = makeTempDir("luno-scan-outside-");

    fs.mkdirSync(path.join(root, "node_modules", "pkg"), { recursive: true });
    fs.mkdirSync(path.join(root, "attachments"), { recursive: true });
    fs.mkdirSync(path.join(root, "attachment"), { recursive: true });
    fs.mkdirSync(path.join(root, ".luno"), { recursive: true });

    fs.writeFileSync(path.join(root, "node_modules", "pkg", "index.js"), "module.exports = {};");
    fs.writeFileSync(path.join(root, "attachments", "img.png"), "png");
    fs.writeFileSync(path.join(root, "attachment", "img2.png"), "png");
    fs.writeFileSync(path.join(root, ".luno", "settings.json"), "{}");
    fs.writeFileSync(path.join(root, ".hidden.md"), "secret");
    fs.writeFileSync(path.join(root, "~$temp.md"), "lock");
    fs.writeFileSync(path.join(root, "draft.tmp"), "tmp");
    fs.writeFileSync(path.join(root, "Thumbs.db"), "thumb");
    fs.writeFileSync(path.join(root, "release"), "regular extensionless file");
    fs.writeFileSync(path.join(root, "Visible.md"), "# Visible");
    fs.writeFileSync(path.join(outsideDir, "escaped.md"), "# Should not be read");

    // Test directory junction / symlink confinement
    const linkPath = path.join(root, "linked-outside");
    let linkCreated = false;
    try {
      fs.symlinkSync(outsideDir, linkPath, process.platform === "win32" ? "junction" : "dir");
      linkCreated = true;
    } catch {
      /* ignore if environment disallows symlink creation */
    }

    const result = await scanWorkspaceTree(root);
    const relPaths = result.entries.map((e) => e.relativePath);

    expect(relPaths).toContain("Visible.md");
    expect(relPaths).toContain("release");
    expect(relPaths).not.toContain("node_modules/pkg/index.js");
    expect(relPaths).not.toContain("attachments/img.png");
    expect(relPaths).not.toContain("attachment/img2.png");
    expect(relPaths).not.toContain(".luno/settings.json");
    expect(relPaths).not.toContain(".hidden.md");
    expect(relPaths).not.toContain("~$temp.md");
    expect(relPaths).not.toContain("draft.tmp");
    expect(relPaths).not.toContain("Thumbs.db");
    if (linkCreated) {
      expect(relPaths).not.toContain("linked-outside/escaped.md");
      expect(result.folderPaths).not.toContain("linked-outside");
    }
  });

  it("removes legacy low file caps from electron/main.js and src/pages/Index.tsx", () => {
    const mainJs = fs.readFileSync(path.resolve(process.cwd(), "electron/main.js"), "utf8");
    const indexTsx = fs.readFileSync(path.resolve(process.cwd(), "src/pages/Index.tsx"), "utf8");

    expect(mainJs).toContain('require("./workspaceTreeScanner")');
    expect(mainJs).not.toContain("const MAX_ENTRIES = 1000");
    expect(indexTsx).not.toContain("const MAX_FILES = 2500");
  });
});
