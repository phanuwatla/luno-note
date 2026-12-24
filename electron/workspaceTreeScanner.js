const fs = require("fs");
const path = require("path");

const DEFAULT_MAX_WORKSPACE_ENTRIES = 50000;
const DEFAULT_MAX_WORKSPACE_DEPTH = 32;
const DEFAULT_FILE_BATCH_SIZE = 24;
const MAX_INLINE_TEXT_FILE_BYTES = 2 * 1024 * 1024;

const IMAGE_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico", ".avif", ".tif", ".tiff",
]);

const TEXT_EXTS = new Set([
  ".md", ".markdown", ".txt", ".text", ".rtf", ".log",
  ".html", ".htm", ".css", ".scss", ".sass", ".less",
  ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx",
  ".json", ".json5", ".canvas", ".yaml", ".yml", ".toml", ".xml", ".csv", ".tsv",
  ".ini", ".cfg", ".conf", ".config", ".env",
  ".py", ".rb", ".go", ".rs", ".java", ".c", ".cpp", ".cc", ".cxx", ".h", ".hpp", ".cs", ".php", ".swift", ".kt", ".kts",
  ".sh", ".bash", ".zsh", ".fish", ".sql", ".r", ".scala", ".lua", ".vim", ".dart", ".graphql", ".gql", ".vue", ".svelte",
]);

const IGNORED_SCAN_FOLDERS = new Set([
  "node_modules",
  "dist",
  "dist-desktop",
  "build",
  "build-installer",
  "release",
  "src-tauri",
  "target",
  ".git",
  ".github",
  ".vscode",
  ".idea",
  "coverage",
  "bin",
  "obj",
  "tmp",
  "temp",
  ".cache",
  ".next",
  ".nuxt",
  "attachments",
  ".attachments",
  "attachment",
  ".attachment",
  "assets",
  ".luno",
]);

function isLexicalPathInsideRoot(normTarget, normRoot) {
  if (process.platform === "win32") {
    const t = normTarget.toLowerCase();
    const r = normRoot.toLowerCase();
    return t === r || t.startsWith(r.endsWith(path.sep) ? r : r + path.sep);
  }
  return normTarget === normRoot || normTarget.startsWith(normRoot.endsWith(path.sep) ? normRoot : normRoot + path.sep);
}

function normalizeRealPathKey(targetPath) {
  return process.platform === "win32" ? targetPath.toLowerCase() : targetPath;
}

function shouldSkipEntryName(name, lowerName) {
  return (
    name.startsWith(".") ||
    name.startsWith("~$") ||
    lowerName.endsWith(".tmp") ||
    lowerName.endsWith(".swp") ||
    lowerName.endsWith(".crdownload") ||
    lowerName === "thumbs.db" ||
    lowerName === "desktop.ini"
  );
}

/**
 * Non-blocking, symlink-safe breadth-first workspace scanner.
 * Traverses shallow folders/files before deep subfolders so large nested caches
 * cannot starve sibling folders or top-level notes.
 */
async function scanWorkspaceTree(rootDir, options = {}) {
  const entries = [];
  const folderPathsSet = new Set();

  if (!rootDir || typeof rootDir !== "string") {
    return { entries, folderPaths: [] };
  }

  const maxEntries =
    typeof options.maxEntries === "number" && Number.isFinite(options.maxEntries) && options.maxEntries > 0
      ? Math.floor(options.maxEntries)
      : DEFAULT_MAX_WORKSPACE_ENTRIES;
  const maxDepth =
    typeof options.maxDepth === "number" && Number.isFinite(options.maxDepth) && options.maxDepth >= 0
      ? Math.floor(options.maxDepth)
      : DEFAULT_MAX_WORKSPACE_DEPTH;
  const fileBatchSize =
    typeof options.fileBatchSize === "number" && Number.isFinite(options.fileBatchSize) && options.fileBatchSize > 0
      ? Math.floor(options.fileBatchSize)
      : DEFAULT_FILE_BATCH_SIZE;

  const normRoot = path.resolve(rootDir);
  let realRoot;
  try {
    realRoot = await fs.promises.realpath(normRoot);
  } catch {
    return { entries, folderPaths: [] };
  }

  const visitedRealDirs = new Set([normalizeRealPathKey(realRoot)]);
  const queue = [{ currentDir: normRoot, relativePath: "", depth: 0 }];
  let queueIdx = 0;

  while (queueIdx < queue.length && entries.length < maxEntries) {
    const { currentDir, relativePath, depth } = queue[queueIdx++];
    if (depth > maxDepth) continue;

    let dirents;
    try {
      dirents = await fs.promises.readdir(currentDir, { withFileTypes: true });
    } catch {
      continue;
    }

    dirents.sort((a, b) => a.name.localeCompare(b.name));

    const dirCandidates = [];
    const fileCandidates = [];

    for (const file of dirents) {
      const name = file.name;
      const lowerName = name.toLowerCase();
      if (shouldSkipEntryName(name, lowerName)) {
        continue;
      }

      if (typeof file.isSymbolicLink === "function" && file.isSymbolicLink()) {
        continue;
      }

      const fullPath = path.resolve(currentDir, name);
      if (!isLexicalPathInsideRoot(fullPath, normRoot)) {
        continue;
      }

      const relFilePath = relativePath ? `${relativePath}/${name}` : name;

      if (file.isDirectory()) {
        if (IGNORED_SCAN_FOLDERS.has(lowerName)) {
          continue;
        }
        dirCandidates.push({ fullPath, relFilePath });
      } else if (file.isFile()) {
        fileCandidates.push({ name, fullPath, relFilePath });
      }
    }

    for (let i = 0; i < dirCandidates.length; i += fileBatchSize) {
      const batch = dirCandidates.slice(i, i + fileBatchSize);
      const verifiedDirs = await Promise.all(
        batch.map(async (candidate) => {
          try {
            const stat = await fs.promises.lstat(candidate.fullPath);
            if (stat.isSymbolicLink() || !stat.isDirectory()) return null;
            const realDir = await fs.promises.realpath(candidate.fullPath);
            if (!isLexicalPathInsideRoot(realDir, realRoot)) return null;
            return { ...candidate, realKey: normalizeRealPathKey(realDir) };
          } catch {
            return null;
          }
        })
      );

      for (const dirItem of verifiedDirs) {
        if (!dirItem || visitedRealDirs.has(dirItem.realKey)) continue;
        visitedRealDirs.add(dirItem.realKey);
        folderPathsSet.add(dirItem.relFilePath);
        if (depth + 1 <= maxDepth) {
          queue.push({
            currentDir: dirItem.fullPath,
            relativePath: dirItem.relFilePath,
            depth: depth + 1,
          });
        }
      }
    }

    for (let i = 0; i < fileCandidates.length && entries.length < maxEntries; i += fileBatchSize) {
      const remaining = maxEntries - entries.length;
      const batch = fileCandidates.slice(i, i + Math.min(fileBatchSize, remaining));
      const scannedFiles = await Promise.all(
        batch.map(async ({ name, fullPath, relFilePath }) => {
          let stat;
          try {
            stat = await fs.promises.lstat(fullPath);
            if (stat.isSymbolicLink() || !stat.isFile()) {
              return null;
            }
          } catch {
            return null;
          }

          const ext = path.extname(name).toLowerCase();
          const size = stat.size || 0;
          const createdAt = stat.birthtimeMs || stat.ctimeMs || stat.mtimeMs || Date.now();
          const updatedAt = stat.mtimeMs || Date.now();
          let fileType;
          let contentFormat = "plain";
          let content = "";

          if (IMAGE_EXTS.has(ext)) {
            fileType = "image";
          } else if (TEXT_EXTS.has(ext) || ext === "") {
            contentFormat =
              ext === ".md" || ext === ".markdown" || ext === ""
                ? "markdown"
                : ext === ".canvas"
                  ? "canvas"
                  : ext === ".html" || ext === ".htm"
                    ? "html"
                    : ext === ".css"
                      ? "css"
                      : ext === ".js" || ext === ".mjs" || ext === ".cjs"
                        ? "javascript"
                        : "plain";
            // Only read content for files <= 2MB to prevent renderer/main process blocking
            if (size <= MAX_INLINE_TEXT_FILE_BYTES) {
              try {
                content = await fs.promises.readFile(fullPath, "utf8");
              } catch {
                content = "";
              }
            }
          } else {
            fileType = "binary";
          }

          return {
            fileName: name,
            folderPath: relativePath,
            relativePath: relFilePath,
            fullPath,
            content,
            contentFormat,
            fileType,
            fileSize: size,
            createdAt,
            updatedAt,
          };
        })
      );

      for (const item of scannedFiles) {
        if (item) {
          entries.push(item);
        }
      }
    }
  }

  entries.sort((a, b) => {
    const folderCmp = a.folderPath.localeCompare(b.folderPath);
    if (folderCmp !== 0) return folderCmp;
    return a.fileName.localeCompare(b.fileName);
  });

  return {
    entries,
    folderPaths: Array.from(folderPathsSet).sort((a, b) => a.localeCompare(b)),
  };
}

module.exports = {
  DEFAULT_MAX_WORKSPACE_ENTRIES,
  DEFAULT_MAX_WORKSPACE_DEPTH,
  IMAGE_EXTS,
  TEXT_EXTS,
  IGNORED_SCAN_FOLDERS,
  scanWorkspaceTree,
};
