import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  splitFileName,
  getExistingFileNamesInFolder,
  hasFileNameCollision,
  hasFolderNameCollision,
  resolveUniqueFileNameInSet,
  resolveUniqueFileNameAsync,
  resolveUniqueFolderNameAsync,
  isNumberedCollisionVariant,
} from "./fileNameCollision";

describe("fileNameCollision", () => {
  const sampleNotes = [
    { id: "1", folderPath: "", fileName: "Meeting.md" },
    { id: "2", folderPath: "", fileName: "Meeting-1.md" },
    { id: "3", folderPath: "work", fileName: "Meeting.md" },
    { id: "4", folderPath: "work", fileName: "Draft.txt" },
  ];

  it("splits file names into base and extension", () => {
    expect(splitFileName("Meeting.md")).toEqual({ base: "Meeting", ext: ".md" });
    expect(splitFileName("archive.tar.gz")).toEqual({ base: "archive.tar", ext: ".gz" });
    expect(splitFileName("README")).toEqual({ base: "README", ext: "" });
    expect(splitFileName(".gitignore")).toEqual({ base: ".gitignore", ext: "" });
  });

  it("detects case-insensitive collisions in the same folder while excluding the current note", () => {
    expect(hasFileNameCollision("", "meeting.md", sampleNotes)).toBe(true);
    expect(hasFileNameCollision("", "MEETING.MD", sampleNotes, "4")).toBe(true);
    // Case-only rename of the same note should not collide with itself
    expect(hasFileNameCollision("", "meeting.md", sampleNotes, "1")).toBe(false);
    // Different folder should not collide
    expect(hasFileNameCollision("personal", "Meeting.md", sampleNotes)).toBe(false);
    expect(hasFileNameCollision("work", "draft.txt", sampleNotes, "3")).toBe(true);
  });

  it("detects folder name collisions case-insensitively in the same parent folder", () => {
    const folders = ["Work", "Work/Projects", "Personal"];
    expect(hasFolderNameCollision("", "work", folders)).toBe(true);
    expect(hasFolderNameCollision("", "work", folders, "Work")).toBe(false);
    expect(hasFolderNameCollision("Work", "projects", folders)).toBe(true);
    expect(hasFolderNameCollision("Personal", "projects", folders)).toBe(false);
  });

  it("resolves unique file names without overwriting existing entries", () => {
    const existing = getExistingFileNamesInFolder("", sampleNotes);
    expect(resolveUniqueFileNameInSet("Notes.md", existing)).toBe("Notes.md");
    expect(resolveUniqueFileNameInSet("Meeting.md", existing)).toBe("Meeting-2.md");
    expect(resolveUniqueFileNameInSet("meeting.md", existing)).toBe("meeting-2.md");
  });

  it("resolves unique file names asynchronously against disk/state checker", async () => {
    const diskFiles = new Set(["report.md", "report-1.md", "report-2.md"]);
    const resolved = await resolveUniqueFileNameAsync("Report.md", async (candidate) =>
      diskFiles.has(candidate.toLowerCase())
    );
    expect(resolved).toBe("Report-3.md");
  });

  it("resolves unique folder names asynchronously", async () => {
    const folders = new Set(["archive", "archive-1"]);
    const resolved = await resolveUniqueFolderNameAsync("Archive", (candidate) =>
      folders.has(candidate.toLowerCase())
    );
    expect(resolved).toBe("Archive-2");
  });

  it("recognizes numbered and copy collision variants for Editor H1 auto-rename guard", () => {
    expect(isNumberedCollisionVariant("Meeting-1.md", "Meeting.md")).toBe(true);
    expect(isNumberedCollisionVariant("meeting-12.MD", "Meeting.md")).toBe(true);
    expect(isNumberedCollisionVariant("Meeting-copy.md", "Meeting.md")).toBe(true);
    expect(isNumberedCollisionVariant("Meeting-copy-2.md", "Meeting.md")).toBe(true);
    expect(isNumberedCollisionVariant("Meeting-1.txt", "Meeting.md")).toBe(false);
    expect(isNumberedCollisionVariant("Meeting Notes.md", "Meeting.md")).toBe(false);
    expect(isNumberedCollisionVariant("Untitled.md", "Meeting.md")).toBe(false);
  });

  it("enforces overwrite guard in electron/main.js rename-file-or-folder handler", () => {
    const mainJsPath = path.resolve(process.cwd(), "electron/main.js");
    const mainJs = fs.readFileSync(mainJsPath, "utf8");
    const handlerStart = mainJs.indexOf('ipcMain.handle("rename-file-or-folder"');
    expect(handlerStart).toBeGreaterThan(-1);
    const handlerSlice = mainJs.slice(handlerStart, handlerStart + 1800);
    expect(handlerSlice).toContain("fs.promises.lstat");
    expect(handlerSlice).toContain("Blocked renaming over existing target");
  });
});
