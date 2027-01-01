const { app, BrowserWindow, ipcMain, shell, Menu, dialog, nativeImage, nativeTheme, screen, clipboard, session, protocol, net, safeStorage, globalShortcut, Notification, webContents } = require("electron");
const { createSystemFixLanguageManager } = require("./systemFixLanguage");
const { scanWorkspaceTree, IGNORED_SCAN_FOLDERS } = require("./workspaceTreeScanner");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "luno-asset",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);
// Disable QUIC protocol to avoid ERR_QUIC_PROTOCOL_ERROR on restricted/corporate networks
app.commandLine.appendSwitch("disable-quic");

let autoUpdater = null;
let autoUpdaterLoaded = false;
let autoUpdaterEventsBound = false;

function getAutoUpdater() {
  if (!autoUpdaterLoaded) {
    autoUpdaterLoaded = true;
    try {
      const updaterModule = require("electron-updater");
      autoUpdater = updaterModule.autoUpdater;
    } catch (err) {
      console.warn("electron-updater module not available:", err);
      autoUpdater = null;
    }
  }
  if (autoUpdater && !autoUpdaterEventsBound) {
    autoUpdaterEventsBound = true;
    bindAutoUpdaterEvents(autoUpdater);
  }
  return autoUpdater;
}
const path = require("path");
const fs = require("fs");
const os = require("os");
const crypto = require("crypto");
const http = require("http");
const https = require("https");
const url = require("url");

// Prevent multiple Electron instances from locking user data cache and freezing
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const wins = BrowserWindow.getAllWindows();
    if (wins.length > 0) {
      const mainWin = wins[0];
      if (!mainWin.isVisible()) mainWin.show();
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.focus();
    }
  });
}

const configPath = path.join(app.getPath("userData"), "workspace-config.json");
const gdriveAuthPath = path.join(app.getPath("userData"), "gdrive-auth.json");
const windowAppearancePath = path.join(app.getPath("userData"), "window-appearance.json");
const DEFAULT_DARK_WINDOW_BG = "#16181d";
const DEFAULT_LIGHT_WINDOW_BG = "#ffffff";
const HEX_WINDOW_BG_RE = /^#[0-9a-fA-F]{6}$/;

let cachedWindowAppearance = null;
let hasLoadedWindowAppearance = false;
let windowAppearanceWriteTimer = null;

function sanitizeHexWindowBg(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return HEX_WINDOW_BG_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

function getSavedWindowAppearance() {
  if (hasLoadedWindowAppearance) return cachedWindowAppearance;
  hasLoadedWindowAppearance = true;
  try {
    if (fs.existsSync(windowAppearancePath)) {
      const parsed = JSON.parse(fs.readFileSync(windowAppearancePath, "utf8"));
      if (parsed && typeof parsed === "object") {
        cachedWindowAppearance = {
          colorScheme:
            parsed.colorScheme === "dark" || parsed.colorScheme === "light" || parsed.colorScheme === "system"
              ? parsed.colorScheme
              : "system",
          isDark: Boolean(parsed.isDark),
          backgroundColor: sanitizeHexWindowBg(parsed.backgroundColor),
          darkBackgroundColor: sanitizeHexWindowBg(parsed.darkBackgroundColor),
          lightBackgroundColor: sanitizeHexWindowBg(parsed.lightBackgroundColor),
        };
      }
    }
  } catch (err) {
    console.warn("Failed reading window-appearance.json:", err);
  }
  return cachedWindowAppearance;
}

function resolveStartupWindowBackgroundColor() {
  const saved = getSavedWindowAppearance();
  const osDark = Boolean(nativeTheme && nativeTheme.shouldUseDarkColors);

  if (saved?.colorScheme === "dark") {
    return saved.backgroundColor || saved.darkBackgroundColor || DEFAULT_DARK_WINDOW_BG;
  }
  if (saved?.colorScheme === "light") {
    return saved.backgroundColor || saved.lightBackgroundColor || DEFAULT_LIGHT_WINDOW_BG;
  }
  if (osDark) {
    return (
      saved?.darkBackgroundColor ||
      (saved?.isDark ? saved?.backgroundColor : null) ||
      DEFAULT_DARK_WINDOW_BG
    );
  }
  return (
    saved?.lightBackgroundColor ||
    (saved && !saved.isDark ? saved?.backgroundColor : null) ||
    DEFAULT_LIGHT_WINDOW_BG
  );
}

function persistWindowAppearanceAsync(nextState) {
  cachedWindowAppearance = nextState;
  hasLoadedWindowAppearance = true;
  if (windowAppearanceWriteTimer) {
    clearTimeout(windowAppearanceWriteTimer);
  }
  windowAppearanceWriteTimer = setTimeout(() => {
    windowAppearanceWriteTimer = null;
    fs.promises
      .writeFile(windowAppearancePath, JSON.stringify(nextState, null, 2), "utf8")
      .catch((err) => console.warn("Failed writing window-appearance.json:", err));
  }, 120);
}

function decryptSecretField(value) {
  if (!value || typeof value !== "string") return value;
  if (!value.startsWith("enc:")) return value;
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(Buffer.from(value.slice(4), "base64"));
    }
  } catch (err) {
    console.warn("Failed decrypting gdrive secret field:", err);
  }
  return "";
}

function encryptSecretField(value) {
  if (!value || typeof value !== "string") return value;
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return "enc:" + safeStorage.encryptString(value).toString("base64");
    }
  } catch (err) {
    console.warn("Failed encrypting gdrive secret field:", err);
  }
  return value;
}

function getSavedGdriveAuth() {
  try {
    if (fs.existsSync(gdriveAuthPath)) {
      const raw = fs.readFileSync(gdriveAuthPath, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (parsed.access_token) parsed.access_token = decryptSecretField(parsed.access_token);
        if (parsed.refresh_token) parsed.refresh_token = decryptSecretField(parsed.refresh_token);
        if (parsed.accessToken) parsed.accessToken = decryptSecretField(parsed.accessToken);
        if (parsed.refreshToken) parsed.refreshToken = decryptSecretField(parsed.refreshToken);
        if (parsed.tokenInfo && typeof parsed.tokenInfo === "object") {
          parsed.tokenInfo = { ...parsed.tokenInfo };
          if (parsed.tokenInfo.access_token) {
            parsed.tokenInfo.access_token = decryptSecretField(parsed.tokenInfo.access_token);
          }
          if (parsed.tokenInfo.refresh_token) {
            parsed.tokenInfo.refresh_token = decryptSecretField(parsed.tokenInfo.refresh_token);
          }
          if (parsed.tokenInfo.accessToken) {
            parsed.tokenInfo.accessToken = decryptSecretField(parsed.tokenInfo.accessToken);
          }
          if (parsed.tokenInfo.refreshToken) {
            parsed.tokenInfo.refreshToken = decryptSecretField(parsed.tokenInfo.refreshToken);
          }
        }
      }
      return parsed;
    }
  } catch (err) {
    console.warn("Failed reading gdrive-auth.json:", err);
  }
  return null;
}

function saveGdriveAuthData(data) {
  try {
    const existing = getSavedGdriveAuth() || {};
    const merged = { ...existing, ...(data || {}) };
    if (existing.tokenInfo && data?.tokenInfo && typeof data.tokenInfo === "object") {
      merged.tokenInfo = { ...existing.tokenInfo, ...data.tokenInfo };
    }
    const persisted = { ...merged };
    if (persisted.access_token) persisted.access_token = encryptSecretField(persisted.access_token);
    if (persisted.refresh_token) persisted.refresh_token = encryptSecretField(persisted.refresh_token);
    if (persisted.accessToken) persisted.accessToken = encryptSecretField(persisted.accessToken);
    if (persisted.refreshToken) persisted.refreshToken = encryptSecretField(persisted.refreshToken);
    if (persisted.tokenInfo && typeof persisted.tokenInfo === "object") {
      persisted.tokenInfo = { ...persisted.tokenInfo };
      if (persisted.tokenInfo.access_token) {
        persisted.tokenInfo.access_token = encryptSecretField(persisted.tokenInfo.access_token);
      }
      if (persisted.tokenInfo.refresh_token) {
        persisted.tokenInfo.refresh_token = encryptSecretField(persisted.tokenInfo.refresh_token);
      }
      if (persisted.tokenInfo.accessToken) {
        persisted.tokenInfo.accessToken = encryptSecretField(persisted.tokenInfo.accessToken);
      }
      if (persisted.tokenInfo.refreshToken) {
        persisted.tokenInfo.refreshToken = encryptSecretField(persisted.tokenInfo.refreshToken);
      }
    }
    fs.writeFileSync(gdriveAuthPath, JSON.stringify(persisted, null, 2), "utf8");
    return merged;
  } catch (err) {
    console.warn("Failed saving gdrive-auth.json:", err);
    return null;
  }
}

function clearGdriveAuthData() {
  try {
    if (fs.existsSync(gdriveAuthPath)) {
      fs.unlinkSync(gdriveAuthPath);
    }
    return true;
  } catch (err) {
    console.warn("Failed clearing gdrive-auth.json:", err);
    return false;
  }
}

async function fetchGoogleUserProfileFromMain(accessToken) {
  if (!accessToken) return null;
  try {
    let res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      res = await fetch("https://www.googleapis.com/userinfo/v2/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    }
    if (res.ok) {
      const data = await res.json();
      return {
        email: data.email || "user@google.com",
        name: data.name || data.given_name || "Google User",
        picture: data.picture,
      };
    }
  } catch (err) {
    console.warn("Main process failed to fetch Google user profile:", err);
  }
  return null;
}

async function resolveWorkspacesFolderId(accessToken) {
  if (!accessToken) return null;
  try {
    // 1. Search for root folder "Luno"
    const qRoot = "name = 'Luno' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
    const resRoot = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(qRoot)}&fields=files(id,name)&pageSize=5`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resRoot.ok) return null;
    const rootData = await resRoot.json();
    let rootId = rootData.files?.[0]?.id;
    if (!rootId) {
      const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: "Luno",
          mimeType: "application/vnd.google-apps.folder",
        }),
      });
      if (createRes.ok) {
        const cData = await createRes.json();
        rootId = cData.id;
      }
    }
    if (!rootId) return null;

    // 2. Search for "Workspaces" inside "Luno"
    const qWs = `'${rootId}' in parents and name = 'Workspaces' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const resWs = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(qWs)}&fields=files(id,name)&pageSize=5`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resWs.ok) return rootId;
    const wsData = await resWs.json();
    let workspacesId = wsData.files?.[0]?.id;
    if (!workspacesId) {
      const createWs = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: "Workspaces",
          parents: [rootId],
          mimeType: "application/vnd.google-apps.folder",
        }),
      });
      if (createWs.ok) {
        const cwData = await createWs.json();
        workspacesId = cwData.id;
      }
    }
    return workspacesId || rootId;
  } catch (err) {
    console.warn("Main process failed to resolve Workspaces folder ID:", err);
    return null;
  }
}

const DANGEROUS_EXTENSIONS = new Set([
  ".exe", ".bat", ".cmd", ".com", ".vbs", ".vbe", ".js", ".jse", ".wsf", ".wsh",
  ".ps1", ".ps1xml", ".ps2", ".psc1", ".psc2", ".msh", ".msh1", ".msh2",
  ".reg", ".hta", ".cpl", ".jar", ".scr", ".pif", ".msi", ".msp", ".mst",
  ".appx", ".appxbundle", ".msix", ".msixbundle", ".sh", ".bash",
  ".lnk", ".url", ".py", ".chm", ".iso", ".vhd", ".inf", ".scf", ".dll"
]);

const userApprovedPaths = new Set();

function registerApprovedPath(p) {
  if (p && typeof p === "string") {
    try {
      userApprovedPaths.add(path.resolve(p));
    } catch {
      /* ignore invalid path */
    }
  }
}

function resolveExistingRealPath(p) {
  const resolved = path.resolve(p);
  if (!fs.realpathSync || typeof fs.realpathSync.native !== "function") {
    return resolved;
  }
  let current = resolved;
  const tailSegments = [];
  for (let depth = 0; depth < 32; depth++) {
    try {
      if (fs.existsSync(current)) {
        const realBase = fs.realpathSync.native(current);
        return tailSegments.length > 0 ? path.join(realBase, ...tailSegments) : realBase;
      }
    } catch {
      break;
    }
    const parent = path.dirname(current);
    if (!parent || parent === current) break;
    tailSegments.unshift(path.basename(current));
    current = parent;
  }
  return resolved;
}

function isLexicalPathInsideRoot(normTarget, normRoot) {
  if (process.platform === "win32") {
    const t = normTarget.toLowerCase();
    const r = normRoot.toLowerCase();
    return t === r || t.startsWith(r.endsWith(path.sep) ? r : r + path.sep);
  }
  return normTarget === normRoot || normTarget.startsWith(normRoot.endsWith(path.sep) ? normRoot : normRoot + path.sep);
}

function isPathInsideRoot(targetPath, rootPath) {
  if (!targetPath || !rootPath || typeof targetPath !== "string" || typeof rootPath !== "string") return false;
  try {
    const normTarget = path.resolve(targetPath);
    const normRoot = path.resolve(rootPath);
    if (!isLexicalPathInsideRoot(normTarget, normRoot)) {
      return false;
    }
    const realTarget = resolveExistingRealPath(normTarget);
    const realRoot = resolveExistingRealPath(normRoot);
    return isLexicalPathInsideRoot(realTarget, realRoot);
  } catch {
    return false;
  }
}

function getAllowedWorkspaceRoots() {
  const roots = new Set();
  for (const wsPath of windowWorkspaceMap.values()) {
    if (wsPath) roots.add(wsPath);
  }
  try {
    const saved = getSavedWorkspaceData();
    if (saved?.folderPath) roots.add(saved.folderPath);
    for (const item of getRecentWorkspacesList()) {
      if (item?.folderPath) roots.add(item.folderPath);
    }
  } catch {
    /* ignore */
  }
  for (const approved of userApprovedPaths) {
    roots.add(approved);
  }
  try {
    roots.add(path.join(app.getPath("temp"), "luno-preview"));
  } catch {
    /* ignore */
  }
  return Array.from(roots);
}

function isPathAllowedForIpc(targetPath) {
  if (!targetPath || typeof targetPath !== "string" || isCriticalSystemPath(targetPath)) {
    return false;
  }
  const roots = getAllowedWorkspaceRoots();
  return roots.some((root) => isPathInsideRoot(targetPath, root));
}

const SENSITIVE_HOME_SUBPATHS = [
  ".ssh",
  ".gnupg",
  ".aws",
  ".azure",
  ".kube",
  ".docker",
  ".npmrc",
  ".netrc",
  ".git-credentials",
  path.join(".config", "gcloud"),
];

const POSIX_SYSTEM_ROOTS = [
  "/etc",
  "/var",
  "/usr",
  "/bin",
  "/sbin",
  "/lib",
  "/lib64",
  "/boot",
  "/proc",
  "/sys",
  "/dev",
  "/System",
  "/Library",
];

function isCriticalSystemPath(targetPath) {
  if (!targetPath || typeof targetPath !== "string") return true;
  if (targetPath.includes("\0")) return true;
  try {
    const resolved = path.resolve(targetPath);
    const root = path.parse(resolved).root;
    if (resolved === root || resolved === path.dirname(root)) return true;

    let lunoPreviewTempRoot = null;
    try {
      lunoPreviewTempRoot = path.join(app.getPath("temp"), "luno-preview");
    } catch {
      /* ignore */
    }
    if (lunoPreviewTempRoot && isLexicalPathInsideRoot(resolved, path.resolve(lunoPreviewTempRoot))) {
      return false;
    }

    const homedir = os.homedir();
    if (homedir) {
      const resolvedHome = path.resolve(homedir);
      if (resolved === resolvedHome || (process.platform === "win32" && resolved.toLowerCase() === resolvedHome.toLowerCase())) {
        return true;
      }
      for (const rel of SENSITIVE_HOME_SUBPATHS) {
        const sensitiveFull = path.join(resolvedHome, rel);
        if (isLexicalPathInsideRoot(resolved, sensitiveFull)) {
          return true;
        }
      }
    }

    const winDir = process.env.WINDIR || process.env.SYSTEMROOT;
    if (winDir && isLexicalPathInsideRoot(resolved, path.resolve(winDir))) return true;
    const progFiles = process.env.ProgramFiles;
    if (progFiles && isLexicalPathInsideRoot(resolved, path.resolve(progFiles))) return true;
    const progFilesX86 = process.env["ProgramFiles(x86)"];
    if (progFilesX86 && isLexicalPathInsideRoot(resolved, path.resolve(progFilesX86))) return true;
    const progW6432 = process.env.ProgramW6432;
    if (progW6432 && isLexicalPathInsideRoot(resolved, path.resolve(progW6432))) return true;
    const appData = process.env.APPDATA;
    if (appData && isLexicalPathInsideRoot(resolved, path.resolve(appData))) return true;
    const localAppData = process.env.LOCALAPPDATA;
    if (localAppData && isLexicalPathInsideRoot(resolved, path.resolve(localAppData))) return true;

    if (process.platform !== "win32") {
      for (const sysRoot of POSIX_SYSTEM_ROOTS) {
        if (isLexicalPathInsideRoot(resolved, sysRoot)) {
          return true;
        }
      }
    }

    return false;
  } catch {
    return true;
  }
}

function isStandardUserWorkspaceContainer(targetPath) {
  if (!targetPath || typeof targetPath !== "string") return false;
  try {
    const docs = app.getPath("documents");
    if (docs && isPathInsideRoot(targetPath, docs)) return true;
  } catch {}
  try {
    const desktop = app.getPath("desktop");
    if (desktop && isPathInsideRoot(targetPath, desktop)) return true;
  } catch {}
  return false;
}

function hasExistingLunoMetadata(folderPath) {
  try {
    return (
      fs.existsSync(path.join(folderPath, ".luno", "workspace.json")) ||
      fs.existsSync(path.join(folderPath, ".luno-settings.json"))
    );
  } catch {
    return false;
  }
}

function isAllowedWorkspaceRoot(folderPath) {
  if (!folderPath || typeof folderPath !== "string" || isCriticalSystemPath(folderPath)) {
    return false;
  }
  return (
    isPathAllowedForIpc(folderPath) ||
    isStandardUserWorkspaceContainer(folderPath) ||
    hasExistingLunoMetadata(folderPath)
  );
}

function detectSystemLanguage() {
  try {
    const locale = (app.getLocale() || "").toLowerCase();
    if (locale.startsWith("th")) {
      return "th";
    }
  } catch {}
  return "en";
}

let currentAppLanguage = detectSystemLanguage();

const WEBVIEW_TEXT_MENU_LABELS = {
  en: {
    cut: "Cut",
    copy: "Copy",
    paste: "Paste",
    selectAll: "Select All",
    addToDictionary: "Add to Dictionary",
  },
  th: {
    cut: "ตัด",
    copy: "คัดลอก",
    paste: "วาง",
    selectAll: "เลือกทั้งหมด",
    addToDictionary: "เพิ่มคำลงในพจนานุกรม",
  },
};

const DEFAULT_WORKSPACE_SETTINGS = {
  editorFontSize: 15,
  sidebarWidth: 280,
  confirmBeforeDelete: true,
  language: detectSystemLanguage(),
  fontFamily: "inter",
  editorFontFamily: "inter",
  theme: "emerald",
  appearanceStyle: "default",
  colorScheme: "system",
  autoSave: true,
  reopenTabs: true,
  onStartup: "home",
  checkUpdates: true,
  dateFormat: "YYYY-MM-DD",
  timeFormat: "24h",
  startWeekOn: "monday",
  enableAnimations: true,
  sendUsageData: false,
  trashRetentionDays: 30,
  autoEmptyTrash: true,
  defaultExtension: "md",
  newFilePattern: "untitled",
  defaultNoteTemplate: "blank",
  defaultTemplateMd: "blank",
  defaultTemplateTxt: "blank",
  defaultTemplateHtml: "blank",
  autoFolderIcons: true,
  interfaceScale: 100,
  iconPack: "lucide",
  folderIcons: {},
  fileIcons: {},
  editorWidth: "standard",
  lineHeight: "1.6",
  sidebarDensity: "comfortable",
  showGuideLines: true,
  tagColorStyle: "multicolor",
  accentHeadings: false,
  customAccentColor: "#26A295",
  showWordCount: true,
  autoPairBrackets: true,
  showCodeLineNumbers: false,
  highlightInlineCode: false,
  spellCheck: true,
  aiModel: "auto",
  storageMode: "local",
};

function ensureDefaultWorkspaceFolders(folderPath) {
  if (!folderPath || !fs.existsSync(folderPath)) return;
  try {
    const lunoDir = path.join(folderPath, ".luno");
    const attachmentsDir = path.join(folderPath, "attachments");
    if (!fs.existsSync(lunoDir)) {
      fs.mkdirSync(lunoDir, { recursive: true });
    }
    if (!fs.existsSync(attachmentsDir)) {
      fs.mkdirSync(attachmentsDir, { recursive: true });
    }
    const settingsFile = path.join(lunoDir, "settings.json");
    if (!fs.existsSync(settingsFile)) {
      fs.writeFileSync(settingsFile, JSON.stringify(DEFAULT_WORKSPACE_SETTINGS, null, 2), "utf8");
    }
    const workspaceFile = path.join(lunoDir, "workspace.json");
    if (!fs.existsSync(workspaceFile)) {
      const wsData = {
        id: "ws_" + crypto.randomUUID(),
        name: path.basename(folderPath),
        version: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      fs.writeFileSync(workspaceFile, JSON.stringify(wsData, null, 2), "utf8");
    }
    const lunoGitignore = path.join(lunoDir, ".gitignore");
    if (!fs.existsSync(lunoGitignore)) {
      fs.writeFileSync(lunoGitignore, "# Ignore local workspace configuration and session\nsettings.json\nsession.json\nrecent-files.json\n*.local\n", "utf8");
    }
  } catch (err) {
    console.warn("Failed ensuring default workspace folders:", err);
  }
}

const verifiedDefaultFoldersSet = new Set();

function getSavedWorkspaceData() {
  try {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, "utf8");
      const data = JSON.parse(raw);
      const currentVersion = app.getVersion();

      // Keep lastAppVersion updated across updates while preserving the open workspace
      if (data?.lastAppVersion !== currentVersion) {
        data.lastAppVersion = currentVersion;
        fs.writeFileSync(configPath, JSON.stringify(data, null, 2), "utf8");
      }

      if (data?.folderPath) {
        if (fs.existsSync(data.folderPath)) {
          if (!verifiedDefaultFoldersSet.has(data.folderPath)) {
            verifiedDefaultFoldersSet.add(data.folderPath);
            ensureDefaultWorkspaceFolders(data.folderPath);
          }
        } else {
          // Only reset if the directory no longer exists on local disk
          data.folderPath = null;
          data.folderName = null;
          fs.writeFileSync(configPath, JSON.stringify(data, null, 2), "utf8");
        }
      }
      return data;
    }
  } catch (err) {
    console.warn("Failed reading workspace config:", err);
  }
  return null;
}

function getRecentWorkspacesList() {
  try {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, "utf8");
      const data = JSON.parse(raw);
      return Array.isArray(data?.recentWorkspaces) ? data.recentWorkspaces : [];
    }
  } catch (err) {
    console.warn("Failed reading recent workspaces:", err);
  }
  return [];
}

function saveWorkspaceData(data) {
  try {
    let recent = getRecentWorkspacesList();
    if (data?.folderPath) {
      ensureDefaultWorkspaceFolders(data.folderPath);
      recent = recent.filter((r) => r.folderPath !== data.folderPath);
      recent.unshift({
        folderPath: data.folderPath,
        folderName: data.folderName || path.basename(data.folderPath),
        lastOpened: Date.now(),
      });
    }
    const toSave = {
      ...(data || {}),
      lastAppVersion: app.getVersion(),
      recentWorkspaces: recent.slice(0, 50),
    };
    fs.writeFileSync(configPath, JSON.stringify(toSave, null, 2), "utf8");
  } catch (err) {
    console.warn("Failed saving workspace config:", err);
  }
}

const windowWorkspaceMap = new Map(); // windowId -> folderPath (string | null)
const windowWatchers = new Map(); // windowId -> { folderPath, watcher, debounceTimer, stopped, isScanning, pendingRescan }
const windowShowCallbacksMap = new Map(); // windowId -> () => void
const prewarmedWorkspaceTreeMap = new Map(); // windowId -> { folderPath, startedAt, promise }

function normalizeWorkspacePathKey(folderPath) {
  if (!folderPath || typeof folderPath !== "string") return "";
  const resolved = path.resolve(folderPath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function stopWorkspaceWatcherForWindow(windowId) {
  const item = windowWatchers.get(windowId);
  if (item) {
    item.stopped = true;
    if (item.debounceTimer) clearTimeout(item.debounceTimer);
    if (item.watcher) {
      try {
        item.watcher.close();
      } catch {
        /* ignore */
      }
    }
    windowWatchers.delete(windowId);
  }
}

function startWorkspaceWatcher(folderPath, targetWindow) {
  if (!targetWindow || targetWindow.isDestroyed()) return;
  const windowId = targetWindow.id;
  if (!folderPath || !fs.existsSync(folderPath)) {
    stopWorkspaceWatcherForWindow(windowId);
    return;
  }

  const existingItem = windowWatchers.get(windowId);
  if (
    existingItem &&
    !existingItem.stopped &&
    existingItem.folderPath &&
    path.normalize(existingItem.folderPath).toLowerCase() === path.normalize(folderPath).toLowerCase()
  ) {
    return;
  }

  stopWorkspaceWatcherForWindow(windowId);

  try {
    const watcherItem = {
      folderPath,
      watcher: null,
      debounceTimer: null,
      stopped: false,
      isScanning: false,
      pendingRescan: false,
    };

    const runWatcherScan = async () => {
      if (watcherItem.stopped || targetWindow.isDestroyed()) return;
      if (watcherItem.isScanning) {
        watcherItem.pendingRescan = true;
        return;
      }
      watcherItem.isScanning = true;
      try {
        const tree = await scanWorkspaceTree(folderPath);
        if (
          !watcherItem.stopped &&
          !targetWindow.isDestroyed() &&
          windowWorkspaceMap.get(windowId) === folderPath
        ) {
          targetWindow.webContents.send("workspace-changed", {
            folderPath,
            ...tree,
          });
        }
      } catch (err) {
        console.warn("Failed scanning workspace on watch event:", folderPath, err);
      } finally {
        watcherItem.isScanning = false;
        if (watcherItem.pendingRescan && !watcherItem.stopped && !targetWindow.isDestroyed()) {
          watcherItem.pendingRescan = false;
          if (watcherItem.debounceTimer) clearTimeout(watcherItem.debounceTimer);
          watcherItem.debounceTimer = setTimeout(() => {
            watcherItem.debounceTimer = null;
            void runWatcherScan();
          }, 300);
        }
      }
    };

    const watcher = fs.watch(folderPath, { recursive: true }, (eventType, filename) => {
      if (!filename) return;
      const norm = filename.replace(/\\/g, "/").toLowerCase();
      const baseName = path.basename(norm);
      if (
        baseName.startsWith(".") ||
        baseName.startsWith("~$") ||
        baseName.endsWith(".tmp") ||
        baseName.endsWith(".swp") ||
        baseName.endsWith(".crdownload") ||
        baseName === "thumbs.db" ||
        baseName === "desktop.ini" ||
        baseName === "session.json"
      ) {
        return;
      }
      const parts = norm.split("/");
      if (parts.some((p) => p.startsWith(".") || IGNORED_SCAN_FOLDERS.has(p) || p === ".luno" || p === ".obsidian")) {
        return;
      }

      if (watcherItem.debounceTimer) clearTimeout(watcherItem.debounceTimer);
      watcherItem.debounceTimer = setTimeout(() => {
        watcherItem.debounceTimer = null;
        void runWatcherScan();
      }, 600);
    });

    watcher.on("error", (err) => {
      console.warn("Workspace watcher error:", folderPath, err);
      watcherItem.stopped = true;
      if (windowWatchers.get(windowId) === watcherItem) {
        windowWatchers.delete(windowId);
      }
    });

    watcherItem.watcher = watcher;
    windowWatchers.set(windowId, watcherItem);
  } catch (err) {
    console.warn("Failed starting workspace watcher:", folderPath, err);
  }
}

function findWindowWithWorkspace(folderPath) {
  if (!folderPath) return null;
  const targetNorm = path.normalize(folderPath).toLowerCase();
  for (const [winId, wsPath] of windowWorkspaceMap.entries()) {
    if (wsPath && path.normalize(wsPath).toLowerCase() === targetNorm) {
      const win = BrowserWindow.fromId(winId);
      if (win && !win.isDestroyed()) {
        return win;
      }
    }
  }
  return null;
}

function getAppIconPath() {
  const electronIco = path.join(__dirname, "icon.ico");
  if (fs.existsSync(electronIco)) return electronIco;
  const electronPng = path.join(__dirname, "luno-logo.png");
  if (fs.existsSync(electronPng)) return electronPng;
  const distIcon = path.join(__dirname, "../dist/luno-logo.png");
  if (fs.existsSync(distIcon)) return distIcon;
  const publicIcon = path.join(__dirname, "../public/luno-logo.png");
  if (fs.existsSync(publicIcon)) return publicIcon;
  return electronIco;
}

function getNativeAppIcon() {
  const iconPath = getAppIconPath();
  try {
    if (iconPath && fs.existsSync(iconPath)) {
      const img = nativeImage.createFromPath(iconPath);
      if (!img.isEmpty()) return img;
    }
  } catch {
    /* ignore */
  }
  return iconPath;
}

function createWindow(initialWorkspacePath = null) {
  const appIcon = getNativeAppIcon();
  const startupBackgroundColor = resolveStartupWindowBackgroundColor();
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 600,
    minHeight: 500,
    title: "Luno Note",
    icon: appIcon,
    backgroundColor: startupBackgroundColor,
    show: false,
    frame: false, // Custom React titlebar controls!
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      spellcheck: true,
      webviewTag: true,
    },
  });

  if (initialWorkspacePath) {
    windowWorkspaceMap.set(win.id, initialWorkspacePath);
  }

  // Remove default application menu so ALL shortcuts (Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+W, etc.) pass cleanly to React
  Menu.setApplicationMenu(null);

  // Prevent pinch-to-zoom from distorting the whole window layout
  try {
    win.webContents.setVisualZoomLevelLimits(1, 1);
  } catch {
    /* ignore */
  }

  const isDev = process.env.NODE_ENV === "development" || !app.isPackaged;
  let hasShownWindow = false;
  const showWindowOnce = () => {
    if (hasShownWindow || win.isDestroyed()) return;
    hasShownWindow = true;
    clearTimeout(showFallbackTimer);
    windowShowCallbacksMap.delete(win.id);
    win.show();
  };
  windowShowCallbacksMap.set(win.id, showWindowOnce);
  win.webContents.once("did-fail-load", showWindowOnce);
  // Reveal once renderer signals themed first frame (`app-ready-to-show`), with guaranteed safety fallback
  const showFallbackTimer = setTimeout(showWindowOnce, isDev ? 3500 : 1800);

  // Configure user-agent and security permission handlers immediately before loading renderer
  try {
    const winSession = win.webContents.session;
    const cleanUserAgent = win.webContents.userAgent.replace(/Electron\/\S+\s?/, "").replace(/luno-note(s)?\/\S+\s?/, "");
    win.webContents.setUserAgent(cleanUserAgent);

    // Grant clipboard-sanitized-write (app window only), media, and fullscreen permissions
    try {
      const isTrustedAppOrigin = (rawUrl) => {
        const target = String(rawUrl || "").trim().toLowerCase();
        return (
          target === "file://" ||
          target.startsWith("file:///") ||
          target.startsWith("http://localhost:") ||
          target.startsWith("http://127.0.0.1:")
        );
      };

      const isAppClipboardPermissionAllowed = (wc, originOrUrl = "") => {
        if (wc && typeof wc.getType === "function" && wc.getType() !== "window") {
          return false;
        }
        const wcUrl = wc && typeof wc.getURL === "function" ? wc.getURL() : "";
        if (wcUrl && !isTrustedAppOrigin(wcUrl)) {
          return false;
        }
        if (originOrUrl) {
          return isTrustedAppOrigin(originOrUrl);
        }
        return Boolean(wcUrl && isTrustedAppOrigin(wcUrl));
      };

      winSession.setPermissionRequestHandler((wc, permission, callback, details) => {
        if (
          permission === "media" ||
          permission === "fullscreen" ||
          permission === "automatic-fullscreen" ||
          permission === "pointerLock"
        ) {
          return callback(true);
        }
        if (permission === "clipboard-sanitized-write") {
          return callback(isAppClipboardPermissionAllowed(wc, details?.requestingUrl || ""));
        }
        callback(false);
      });

      winSession.setPermissionCheckHandler((wc, permission, requestingOrigin, details) => {
        if (
          permission === "media" ||
          permission === "fullscreen" ||
          permission === "automatic-fullscreen" ||
          permission === "pointerLock"
        ) {
          return true;
        }
        if (permission === "clipboard-sanitized-write") {
          return isAppClipboardPermissionAllowed(wc, requestingOrigin || details?.requestingUrl || "");
        }
        return false;
      });
    } catch (permErr) {
      console.warn("Could not set media permission handler:", permErr);
    }

    // Defer non-critical spellchecker dictionary setup until after page load starts
    setImmediate(() => {
      if (win.isDestroyed()) return;
      try {
        const availableLangs = winSession.availableSpellCheckerLanguages || [];
        const desiredLangs = ["en-US", "th", "th-TH"];
        const supportedLangs = desiredLangs.filter((l) => availableLangs.length === 0 || availableLangs.includes(l));
        if (supportedLangs.length > 0) {
          winSession.setSpellCheckerLanguages(supportedLangs);
        } else {
          winSession.setSpellCheckerLanguages(["en-US"]);
        }

        // Add custom words (like Luno) so Chromium does not mark them as misspelled
        try {
          winSession.addWordToSpellCheckerDictionary("Luno");
          winSession.addWordToSpellCheckerDictionary("luno");
          winSession.addWordToSpellCheckerDictionary("LUNO");
        } catch {
          /* ignore */
        }
      } catch (err) {
        console.warn("Could not set spellchecker languages:", err);
      }
    });
  } catch (err) {
    console.warn("Could not initialize window session:", err);
  }

  // Forward Chromium's native spell check suggestions to renderer
  win.webContents.on("context-menu", (_event, params) => {
    if (params.misspelledWord && ["luno", "luno-ai"].includes(params.misspelledWord.toLowerCase())) {
      return;
    }
    if (params.misspelledWord || (params.dictionarySuggestions && params.dictionarySuggestions.length > 0)) {
      win.webContents.send("native-spell-suggestions", {
        word: params.misspelledWord,
        suggestions: params.dictionarySuggestions || [],
      });
    }
  });

  win.on("closed", () => {
    clearTimeout(showFallbackTimer);
    windowShowCallbacksMap.delete(win.id);
    prewarmedWorkspaceTreeMap.delete(win.id);
    stopWorkspaceWatcherForWindow(win.id);
    windowWorkspaceMap.delete(win.id);
  });

  if (isDev) {
    const loadDevServer = () => {
      win.loadURL("http://localhost:8080").catch((err) => {
        console.warn("Dev server not ready yet, retrying...", err?.message || err);
        setTimeout(() => {
          if (!win.isDestroyed()) {
            loadDevServer();
          }
        }, 1000);
      });
    };
    loadDevServer();
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  // Pre-scan the saved workspace on the main thread in parallel while the renderer boots JS/React
  try {
    const prewarmFolder = initialWorkspacePath || getSavedWorkspaceData()?.folderPath || null;
    if (prewarmFolder && typeof prewarmFolder === "string" && isAllowedWorkspaceRoot(prewarmFolder)) {
      const targetWinId = win.id;
      const promise = fs.promises
        .access(prewarmFolder)
        .then(() => scanWorkspaceTree(prewarmFolder))
        .catch(() => null);
      prewarmedWorkspaceTreeMap.set(targetWinId, {
        folderPath: prewarmFolder,
        startedAt: Date.now(),
        promise,
      });
    }
  } catch {
    /* ignore prewarm errors */
  }

  // Open external links in user's default browser, but allow Google OAuth login popup
  win.webContents.setWindowOpenHandler(({ url, disposition, frameName }) => {
    try {
      if (
        url === "about:blank" ||
        !url ||
        url.startsWith("about:") ||
        disposition === "picture-in-picture" ||
        frameName === "Picture-in-Picture"
      ) {
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            width: 480,
            height: 270,
            minWidth: 280,
            minHeight: 160,
            alwaysOnTop: true,
            autoHideMenuBar: true,
            frame: true,
            minimizable: false,
            fullscreenable: false,
            icon: getAppIconPath(),
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
            },
          },
        };
      }
      const parsedUrl = new URL(url);
      if (
        (parsedUrl.hostname === "accounts.google.com" || parsedUrl.hostname.endsWith(".google.com")) &&
        (parsedUrl.pathname.includes("/o/oauth2/") || parsedUrl.pathname.includes("/gsi/"))
      ) {
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            width: 520,
            height: 650,
            autoHideMenuBar: true,
            icon: getAppIconPath(),
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
            },
          },
        };
      }
      if (["http:", "https:", "mailto:", "tel:"].includes(parsedUrl.protocol)) {
        shell.openExternal(url);
      }
    } catch {
      /* ignore invalid URLs */
    }
    return { action: "deny" };
  });

  // Guard against in-window navigations to external or unverified origins
  win.webContents.on("will-navigate", (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (isDev && parsed.origin === "http://localhost:8080") {
        return;
      }
      if (!isDev && parsed.protocol === "file:") {
        return;
      }
      event.preventDefault();
      if (["http:", "https:", "mailto:"].includes(parsed.protocol)) {
        shell.openExternal(targetUrl);
      }
    } catch {
      event.preventDefault();
    }
  });

  return win;
}

let ipcHandlersInitialized = false;

function setupIpcHandlers() {
  if (ipcHandlersInitialized) return;
  ipcHandlersInitialized = true;

  ipcMain.handle("get-gdrive-auth", () => {
    return getSavedGdriveAuth();
  });

  ipcMain.handle("save-gdrive-auth", (_event, data) => {
    return saveGdriveAuthData(data);
  });

  ipcMain.handle("clear-gdrive-auth", () => {
    return clearGdriveAuthData();
  });

  ipcMain.handle("google-fetch-profile", async (_event, accessToken) => {
    const profile = await fetchGoogleUserProfileFromMain(accessToken);
    if (profile) {
      saveGdriveAuthData({ profile });
    }
    return profile;
  });

  const getClipboardImagePayload = () => {
    try {
      // 1. Direct image from system clipboard (Snipping tool, PrintScreen, web browser "Copy Image", etc.)
      const img = clipboard.readImage();
      if (!img.isEmpty()) {
        const size = img.getSize();
        return {
          hasImage: true,
          dataUrl: img.toDataURL(),
          width: size.width,
          height: size.height,
        };
      }

      // 2. Copied image file from Windows File Explorer
      if (process.platform === "win32") {
        let filePath = "";
        try {
          const bufW = clipboard.readBuffer("FileNameW");
          if (bufW && bufW.length > 0) {
            filePath = bufW.toString("utf16le").replace(/\0.*$/, "").trim();
          }
        } catch {}
        if (!filePath) {
          try {
            const bufA = clipboard.readBuffer("FileName");
            if (bufA && bufA.length > 0) {
              filePath = bufA.toString("utf8").replace(/\0.*$/, "").trim();
            }
          } catch {}
        }
        if (!filePath) {
          try {
            const text = clipboard.readText().trim();
            if (/^[a-zA-Z]:\\.+\.(png|jpe?g|gif|webp|bmp|svg|ico|tiff?|avif)$/i.test(text)) {
              filePath = text;
            }
          } catch {}
        }

        if (filePath && fs.existsSync(filePath)) {
          const stat = fs.statSync(filePath);
          if (stat.isFile()) {
            const ext = path.extname(filePath).toLowerCase().replace(".", "");
            const imageExts = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "ico", "tif", "tiff", "avif"];
            if (imageExts.includes(ext)) {
              const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg"
                : ext === "png" ? "image/png"
                : ext === "webp" ? "image/webp"
                : ext === "gif" ? "image/gif"
                : ext === "svg" ? "image/svg+xml"
                : ext === "bmp" ? "image/bmp"
                : `image/${ext}`;
              const fileData = fs.readFileSync(filePath);
              const dataUrl = `data:${mime};base64,${fileData.toString("base64")}`;
              return {
                hasImage: true,
                dataUrl,
                fileName: path.basename(filePath),
                filePath,
              };
            }
          }
        }
      }
    } catch (err) {
      console.warn("getClipboardImagePayload error:", err);
    }
    return { hasImage: false, dataUrl: null };
  };

  ipcMain.handle("read-clipboard-image", async () => {
    return getClipboardImagePayload();
  });

  ipcMain.on("read-clipboard-image-sync", (event) => {
    event.returnValue = getClipboardImagePayload();
  });

  const unpackCredential = (bytes, key = 42) => {
    try {
      return bytes.map((c) => String.fromCharCode(c ^ key)).join("");
    } catch {
      return "";
    }
  };

  const DEFAULT_GOOGLE_CLIENT_ID = unpackCredential([29,24,29,18,31,31,24,19,30,18,26,19,7,90,88,64,67,91,67,89,66,65,28,76,30,24,78,30,18,31,78,77,30,78,19,71,69,75,26,28,92,90,78,89,88,4,75,90,90,89,4,77,69,69,77,70,79,95,89,79,88,73,69,68,94,79,68,94,4,73,69,71]);
  const DEFAULT_GOOGLE_CLIENT_SECRET = unpackCredential([109,101,105,121,122,114,7,71,114,75,25,117,31,99,70,93,123,103,80,101,66,122,78,120,98,26,27,95,95,126,67,96,73,79,97]);

  const KNOWN_GOOGLE_CLIENT_SECRETS = {
    [DEFAULT_GOOGLE_CLIENT_ID]: DEFAULT_GOOGLE_CLIENT_SECRET,
    [unpackCredential([18,30,25,19,30,27,26,26,24,31,18,24,7,76,89,79,65,70,92,65,79,73,27,76,91,68,24,67,88,26,18,69,75,89,91,66,30,73,71,70,70,69,71,70,67,4,75,90,90,89,4,77,69,69,77,70,79,95,89,79,88,73,69,68,94,79,68,94,4,73,69,71])]:
      unpackCredential([109,101,105,121,122,114,7,104,110,127,107,76,90,122,79,96,105,125,31,110,77,73,71,126,91,103,99,110,123,103,108,90,105,93,76]),
  };

  function resolveGoogleOAuthCredentials(payload) {
    let clientId = (typeof payload === "string" ? payload : payload?.clientId) || process.env.VITE_GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;
    if (!clientId || clientId === "undefined" || clientId === "null" || String(clientId).includes("placeholder")) {
      clientId = DEFAULT_GOOGLE_CLIENT_ID;
    }
    let clientSecret = (typeof payload === "object" && payload?.clientSecret ? payload.clientSecret : null) || process.env.VITE_GOOGLE_CLIENT_SECRET;
    if (!clientSecret || clientSecret === "undefined" || clientSecret === "null") {
      clientSecret = KNOWN_GOOGLE_CLIENT_SECRETS[clientId] || DEFAULT_GOOGLE_CLIENT_SECRET;
    }
    return { clientId, clientSecret };
  }

  let cachedLunoLogoDataUrl = "";
  function getLunoLogoDataUrl() {
    if (cachedLunoLogoDataUrl) return cachedLunoLogoDataUrl;
    const candidates = [
      path.join(__dirname, "luno-logo.png"),
      path.join(__dirname, "../dist/luno-logo.png"),
      path.join(__dirname, "../public/luno-logo.png"),
      path.join(__dirname, "../src/assets/luno-logo.png"),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        try {
          const buf = fs.readFileSync(c);
          cachedLunoLogoDataUrl = `data:image/png;base64,${buf.toString("base64")}`;
          return cachedLunoLogoDataUrl;
        } catch {}
      }
    }
    return "/luno-logo.png";
  }

  let currentSyncState = {
    status: "idle",
    lastSyncedAt: null,
    folderStructure: null,
  };

  ipcMain.handle("update-sync-state", async (_event, payload) => {
    if (payload) {
      currentSyncState = {
        ...currentSyncState,
        ...payload,
      };
    }
    return { ok: true };
  });

  ipcMain.handle("google-oauth-login", async (event, payload) => {
    const { clientId, clientSecret } = resolveGoogleOAuthCredentials(payload);

    return new Promise((resolve, reject) => {
      let isSettled = false;

      // 1. Generate PKCE code verifier and challenge (RFC 7636) + OAuth 2.0 state CSRF token
      const codeVerifier = crypto.randomBytes(32).toString("base64url");
      const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
      const oauthState = crypto.randomBytes(24).toString("base64url");
      const ALLOWED_SYNC_STATUSES = new Set(["synced", "idle", "syncing", "saving", "offline", "error"]);
      const sanitizeDriveFolderId = (id) => (id && typeof id === "string" && /^[A-Za-z0-9_-]+$/.test(id) ? id : null);

      const bringAppToFront = () => {
        try {
          const allWins = BrowserWindow.getAllWindows();
          for (const win of allWins) {
            if (!win.isDestroyed()) {
              if (win.isMinimized()) win.restore();
              win.setAlwaysOnTop(true);
              win.show();
              win.focus();
              win.moveTop();
              setTimeout(() => {
                try {
                  if (!win.isDestroyed()) {
                    win.setAlwaysOnTop(false);
                    win.focus();
                  }
                } catch {}
              }, 300);
            }
          }
          app.focus({ steal: true });
        } catch {}
      };

      const focusApp = () => {
        bringAppToFront();
      };

      const server = http.createServer(async (req, res) => {
        try {
          const parsedUrl = url.parse(req.url, true);

          if (parsedUrl.pathname === "/favicon.ico") {
            const icoPath = path.join(__dirname, "icon.ico");
            if (fs.existsSync(icoPath)) {
              res.writeHead(200, { "Content-Type": "image/x-icon", "Cache-Control": "public, max-age=86400" });
              res.end(fs.readFileSync(icoPath));
              return;
            }
            const altPath = path.join(__dirname, "../public/icon.ico");
            if (fs.existsSync(altPath)) {
              res.writeHead(200, { "Content-Type": "image/x-icon", "Cache-Control": "public, max-age=86400" });
              res.end(fs.readFileSync(altPath));
              return;
            }
            res.writeHead(404);
            res.end();
            return;
          }

          if (parsedUrl.pathname === "/luno-logo.png" || parsedUrl.pathname === "/favicon.png") {
            const candidates = [
              path.join(__dirname, "luno-logo.png"),
              path.join(__dirname, "../dist/luno-logo.png"),
              path.join(__dirname, "../public/luno-logo.png"),
              path.join(__dirname, "../src/assets/luno-logo.png"),
            ];
            for (const c of candidates) {
              if (fs.existsSync(c)) {
                res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" });
                res.end(fs.readFileSync(c));
                return;
              }
            }
            res.writeHead(404);
            res.end();
            return;
          }

          if (parsedUrl.pathname === "/sync-status") {
            const safeStatus = ALLOWED_SYNC_STATUSES.has(currentSyncState.status) ? currentSyncState.status : "synced";
            const rawFolderId = currentSyncState.folderStructure?.workspacesId || currentSyncState.folderStructure?.projectId || currentSyncState.folderStructure?.rootId || null;
            res.writeHead(200, {
              "Content-Type": "application/json",
              "Cache-Control": "no-cache",
              "X-Content-Type-Options": "nosniff",
              "X-Frame-Options": "DENY",
            });
            res.end(JSON.stringify({
              status: safeStatus,
              lastSyncedAt: Number(currentSyncState.lastSyncedAt) || Date.now(),
              folderId: sanitizeDriveFolderId(rawFolderId),
            }));
            return;
          }

          if (parsedUrl.pathname === "/focus" || parsedUrl.pathname === "/close-tab") {
            res.writeHead(200, {
              "Content-Type": "application/json",
              "X-Content-Type-Options": "nosniff",
              "X-Frame-Options": "DENY",
            });
            res.end(JSON.stringify({ ok: true }));
            focusApp();
            return;
          }

          if (parsedUrl.pathname === "/" || parsedUrl.pathname === "") {
            const queryCode = parsedUrl.query.code;
            const queryError = parsedUrl.query.error;
            const queryState = parsedUrl.query.state;

            if ((queryCode || queryError) && queryState !== oauthState) {
              res.writeHead(400, {
                "Content-Type": "text/plain; charset=utf-8",
                "X-Content-Type-Options": "nosniff",
                "X-Frame-Options": "DENY",
              });
              res.end("Invalid OAuth state parameter.");
              if (!isSettled) {
                isSettled = true;
                try { server.close(); } catch {}
                reject(new Error("OAuth state mismatch (potential CSRF blocked)"));
              }
              return;
            }

            if (queryError) {
              bringAppToFront();
              res.writeHead(200, {
                "Content-Type": "text/html; charset=utf-8",
                "X-Content-Type-Options": "nosniff",
                "X-Frame-Options": "DENY",
              });
              res.end(`<!DOCTYPE html><html><head><title>Luno Note</title><script>window.open('','_self','');window.close();</script></head><body style="margin:0;background:#0f172a;"><script>window.open('','_self','');window.close();</script></body></html>`);

              if (!isSettled) {
                isSettled = true;
                try { server.close(); } catch {}
                reject(new Error(String(queryError)));
              }
              return;
            }

            if (queryCode) {
              if (!isSettled) {
                isSettled = true;
                try {
                  const port = server.address().port;
                  const redirectUri = `http://127.0.0.1:${port}`;

                  // Exchange authorization code for tokens via PKCE
                  const tokenBody = {
                    client_id: clientId,
                    code: String(queryCode),
                    code_verifier: codeVerifier,
                    grant_type: "authorization_code",
                    redirect_uri: redirectUri,
                  };
                  if (clientSecret) {
                    tokenBody.client_secret = clientSecret;
                  }
                  const tokenParams = new URLSearchParams(tokenBody);

                  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: tokenParams.toString(),
                  });

                  if (!tokenRes.ok) {
                    const errText = await tokenRes.text();
                    try { server.close(); } catch {}
                    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
                    res.end(`Token exchange failed: ${errText}`);
                    reject(new Error(`Token exchange failed (${tokenRes.status}): ${errText}`));
                    return;
                  }

                  const tokenData = await tokenRes.json();

                  let userProfile = null;
                  if (tokenData.access_token) {
                    userProfile = await fetchGoogleUserProfileFromMain(tokenData.access_token);
                  }
                  const authToSave = {
                    tokenInfo: {
                      access_token: tokenData.access_token,
                      expires_at: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
                      refresh_token: tokenData.refresh_token,
                      scope: tokenData.scope,
                    },
                    profile: userProfile,
                    connected: true,
                    clientId,
                  };
                  saveGdriveAuthData(authToSave);

                  // Resolve target Google Drive Workspaces folder ID
                  let targetFolderId = currentSyncState.folderStructure?.workspacesId || currentSyncState.folderStructure?.projectId || currentSyncState.folderStructure?.rootId;
                  if (!targetFolderId && tokenData.access_token) {
                    targetFolderId = await resolveWorkspacesFolderId(tokenData.access_token);
                    if (targetFolderId) {
                      currentSyncState.folderStructure = {
                        ...(currentSyncState.folderStructure || {}),
                        workspacesId: targetFolderId,
                      };
                    }
                  }
                  const safeFolderId = sanitizeDriveFolderId(targetFolderId);
                  const safeDriveUrl = safeFolderId
                    ? `https://drive.google.com/drive/folders/${safeFolderId}`
                    : "https://drive.google.com";

                  const logoDataUrl = getLunoLogoDataUrl();
                  const safeEmail = (userProfile?.email || "Google User").replace(/[<>"'&]/g, "");
                  const safeSyncStatus = ALLOWED_SYNC_STATUSES.has(currentSyncState.status) ? currentSyncState.status : "synced";
                  const initialTime = currentSyncState.lastSyncedAt
                    ? new Date(currentSyncState.lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
                    : (() => {
                        const now = new Date();
                        const pad = (n) => String(n).padStart(2, "0");
                        return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
                      })();

                  const initialStatusMap = {
                    synced: "ซิงค์แล้ว",
                    idle: "พร้อมทำงาน",
                    syncing: "กำลังซิงค์...",
                    saving: "กำลังบันทึก...",
                    offline: "ออฟไลน์",
                    error: "เกิดข้อผิดพลาด",
                  };
                  const initialStatusText = initialStatusMap[safeSyncStatus] || "ซิงค์แล้ว";
                  const initialStatusColor = safeSyncStatus === "syncing" ? "#26A295" : (safeSyncStatus === "saving" ? "#f59e0b" : "#10b981");

                  // Serve the Google Drive Sync landing page matching Settings Data & Storage UI
                  res.writeHead(200, {
                    "Content-Type": "text/html; charset=utf-8",
                    "X-Content-Type-Options": "nosniff",
                    "X-Frame-Options": "DENY",
                  });
                  res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title id="doc-title">Google Drive Sync</title>
  <link rel="icon" type="image/png" href="${logoDataUrl}">
  <link rel="shortcut icon" href="${logoDataUrl}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Thai:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --border: rgba(226, 232, 240, 0.8);
      --card-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.03);
      --foreground: #0f172a;
      --muted-foreground: #64748b;
      --muted-box: rgba(241, 245, 249, 0.65);
      --muted-border: rgba(226, 232, 240, 0.75);
      --btn-bg: #26A295;
      --btn-hover: #1f8b7f;
      --badge-bg: rgba(16, 185, 129, 0.1);
      --badge-text: #059669;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0f131a;
        --card: #191d24;
        --border: rgba(39, 48, 63, 0.8);
        --card-shadow: 0 10px 30px -10px rgba(0, 0, 0, 0.5);
        --foreground: #f1f5f9;
        --muted-foreground: #8b97a8;
        --muted-box: rgba(34, 41, 56, 0.5);
        --muted-border: rgba(39, 48, 63, 0.7);
        --btn-bg: #26A295;
        --btn-hover: #2ea89b;
        --badge-bg: rgba(16, 185, 129, 0.15);
        --badge-text: #34d399;
      }
    }
    body {
      font-family: 'Inter', 'Noto Sans Thai', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 1.5rem;
      color: var(--foreground);
      -webkit-font-smoothing: antialiased;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      box-shadow: var(--card-shadow);
      width: 100%;
      max-width: 520px;
      padding: 28px 32px 26px 32px;
      text-align: center;
      animation: fadeIn 0.25s ease-out;
    }
    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .card-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 20px;
    }
    .group-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted-foreground);
    }
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 10px;
      border-radius: 9999px;
      background: var(--badge-bg);
      color: var(--badge-text);
      font-size: 11.5px;
      font-weight: 600;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.35; transform: scale(0.8); }
    }
    .pulse-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background-color: #10b981;
      display: inline-block;
      animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
    }
    .hero-flow {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      margin-bottom: 20px;
    }
    .icon-box {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      background: var(--muted-box);
      border: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .app-logo-img {
      width: 26px;
      height: 26px;
      object-fit: contain;
    }
    .flow-connector {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 64px;
    }
    .connector-line {
      position: absolute;
      top: 50%;
      left: 0;
      right: 0;
      border-top: 2px dashed #cbd5e1;
      transform: translateY(-50%);
    }
    @media (prefers-color-scheme: dark) {
      .connector-line { border-top-color: #334155; }
    }
    .check-badge {
      position: relative;
      z-index: 2;
      width: 22px;
      height: 22px;
      background: #10b981;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 6px rgba(16, 185, 129, 0.35);
    }
    .title {
      font-size: 18.5px;
      font-weight: 700;
      color: var(--foreground);
      margin-bottom: 6px;
      letter-spacing: -0.015em;
    }
    .subtitle {
      font-size: 12px;
      line-height: 1.55;
      color: var(--muted-foreground);
      margin-bottom: 22px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1.25fr;
      gap: 12px 18px;
      padding: 16px 20px;
      border-radius: 12px;
      background: var(--muted-box);
      border: 1px solid var(--muted-border);
      margin-bottom: 22px;
      text-align: left;
    }
    .info-cell {
      min-width: 0;
      position: relative;
    }
    .info-lbl {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted-foreground);
      display: block;
      margin-bottom: 3px;
    }
    .info-val {
      font-size: 12px;
      font-weight: 600;
      color: var(--foreground);
      display: block;
      line-height: 1.4;
    }
    .truncate {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .location-val {
      display: flex;
      align-items: center;
      gap: 4px;
      word-break: break-word;
    }
    .location-link {
      text-decoration: none !important;
      cursor: pointer;
      transition: color 0.15s ease;
      color: var(--foreground);
    }
    .location-link:hover,
    .location-link:focus,
    .location-link:active {
      text-decoration: none !important;
      color: var(--btn-bg);
    }
    .location-link:hover .ext-icon {
      opacity: 1;
    }
    .ext-icon {
      flex-shrink: 0;
      opacity: 0.6;
    }
    .state-synced {
      display: inline-block;
      color: var(--badge-text);
      transition: color 0.15s ease;
    }

    /* In-app styled tooltips (replacing native browser title tooltips) */
    .tooltip-container {
      position: relative;
      display: inline-flex;
      align-items: center;
      max-width: 100%;
      width: 100%;
    }
    .app-tooltip {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      background: var(--card);
      color: var(--foreground);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 500;
      line-height: 1.3;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.06);
      pointer-events: none;
      opacity: 0;
      visibility: hidden;
      transform: translateY(-2px);
      transition: opacity 0.15s ease, transform 0.15s ease, visibility 0.15s ease;
      z-index: 100;
    }
    @media (prefers-color-scheme: dark) {
      .app-tooltip {
        background: #1e242d;
        border-color: #334155;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.4);
        color: #f1f5f9;
      }
    }
    .tooltip-container:hover .app-tooltip {
      opacity: 1;
      visibility: visible;
      transform: translateY(0);
    }

    .action-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      background: var(--btn-bg);
      color: #ffffff;
      border: none;
      outline: none !important;
      border-radius: 12px;
      padding: 11px 24px;
      font-size: 13.5px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: all 0.15s ease;
      box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
      margin: 0;
      -webkit-tap-highlight-color: transparent;
      user-select: none;
    }
    .action-btn:focus,
    .action-btn:focus-visible,
    .action-btn:active {
      outline: none !important;
      box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
    }
    .action-btn:hover {
      background: var(--btn-hover);
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(38, 162, 149, 0.25);
    }
    .action-btn:active {
      transform: translateY(0);
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="card-top-bar">
      <div id="lbl-group" class="group-title">ซิงค์คลาวด์</div>
      <div class="status-badge">
        <span class="pulse-dot"></span>
        <span id="lbl-status">เชื่อมต่อแล้ว</span>
      </div>
    </div>

    <div class="hero-flow">
      <!-- Google Drive Icon matching Settings / Data & Storage -->
      <div class="icon-box">
        <svg viewBox="0 0 192 192" width="28" height="28" fill="none" xmlns="http://www.w3.org/2000/svg" style="display: block;">
          <defs>
            <clipPath id="gdrive_clip">
              <path d="M63.09 37c14.626-25.333 51.193-25.334 65.819 0l45.033 78c14.626 25.334-3.657 57.001-32.91 57.001H50.967c-29.253 0-47.536-31.667-32.91-57.001z"/>
            </clipPath>
            <linearGradient id="gdrive_b" x1="193.6" x2="103.09" y1="165.6" y2="111.21" gradientUnits="userSpaceOnUse">
              <stop offset="0.09" stop-color="#ffe921"/>
              <stop offset="1" stop-color="#fec700"/>
            </linearGradient>
            <linearGradient id="gdrive_c" x1="114.4" x2="15.53" y1="181.61" y2="121.8" gradientUnits="userSpaceOnUse">
              <stop offset="0.15" stop-color="#a9a8ff"/>
              <stop offset="0.33" stop-color="#6d97ff"/>
              <stop offset="0.48" stop-color="#3186ff"/>
            </linearGradient>
            <linearGradient id="gdrive_d" x1="128.88" x2="28.7" y1="37.88" y2="84.64" gradientUnits="userSpaceOnUse">
              <stop offset="0.55" stop-color="#0ebc5f"/>
              <stop offset="0.85" stop-color="#78c9ff"/>
            </linearGradient>
          </defs>
          <g clip-path="url(#gdrive_clip)">
            <path fill="url(#gdrive_b)" d="M206.905 172.02h-91.888l-19.015-32.934 45.944-79.578z"/>
            <path fill="url(#gdrive_c)" d="M-14.919 172.006 50.04 59.494v.002L31.032 92.422h38.02L115 172.004l-129.918.001z"/>
            <path fill="url(#gdrive_d)" d="M96.007-20.085 141.954 59.5l-19.011 32.928H31.048z"/>
          </g>
        </svg>
      </div>

      <!-- Connector with Checkmark Badge -->
      <div class="flow-connector">
        <div class="connector-line"></div>
        <div class="check-badge">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>
      </div>

      <!-- Luno Note Icon Box with Inlined Logo -->
      <div class="icon-box">
        <img src="${logoDataUrl}" width="26" height="26" alt="Luno Note" class="app-logo-img" />
      </div>
    </div>

    <h2 id="title" class="title">ซิงค์กับ Google Drive สำเร็จแล้ว!</h2>
    <p id="subtitle" class="subtitle">โน้ตของคุณถูกอัปเดตเรียบร้อยแล้ว<br>ทุกการเปลี่ยนแปลงถูกบันทึกและซิงค์ไปยัง Google Drive อัตโนมัติ</p>

    <!-- 2x2 Info Grid matching Settings / Data & Storage -->
    <div class="info-grid">
      <div class="info-cell">
        <span id="lbl-account" class="info-lbl">บัญชีผู้ใช้</span>
        <div class="tooltip-container">
          <span class="info-val truncate">${safeEmail}</span>
          <div class="app-tooltip">${safeEmail}</div>
        </div>
      </div>
      <div class="info-cell">
        <span id="lbl-location" class="info-lbl">ตำแหน่งจัดเก็บ</span>
        <div class="tooltip-container">
          <a id="link-location" href="${safeDriveUrl}" target="_blank" rel="noopener noreferrer" class="info-val location-val location-link">
            <span class="truncate">Luno / Workspaces</span>
            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="ext-icon">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
              <polyline points="15 3 21 3 21 9"></polyline>
              <line x1="10" y1="14" x2="21" y2="3"></line>
            </svg>
          </a>
          <div class="app-tooltip">Luno / Workspaces</div>
        </div>
      </div>
      <div class="info-cell">
        <span id="lbl-synced" class="info-lbl">ซิงค์ล่าสุด</span>
        <span id="val-synced" class="info-val">${initialTime}</span>
      </div>
      <div class="info-cell">
        <span id="lbl-sync-state" class="info-lbl">สถานะการซิงค์</span>
        <span id="val-sync-state" class="info-val state-synced" style="color: ${initialStatusColor};">${initialStatusText}</span>
      </div>
    </div>

    <button id="btn-back" class="action-btn">
      <span id="btn-text">กลับไปยัง Luno Note</span>
    </button>
  </div>

  <script>
    document.title = "Google Drive Sync";
    var isThai = (navigator.language || navigator.userLanguage || "").toLowerCase().startsWith("th");
    if (!isThai) {
      document.getElementById("lbl-group").textContent = "CLOUD SYNC";
      document.getElementById("lbl-status").textContent = "Connected";
      document.getElementById("title").textContent = "Synced with Google Drive Successfully!";
      document.getElementById("subtitle").innerHTML = "Your notes are now updated.<br>All changes are automatically saved and synced to Google Drive.";
      document.getElementById("lbl-account").textContent = "ACCOUNT";
      document.getElementById("lbl-location").textContent = "LOCATION";
      document.getElementById("lbl-synced").textContent = "LAST SYNCED";
      document.getElementById("lbl-sync-state").textContent = "SYNC STATE";
      var initialEnMap = {
        synced: "Synced",
        idle: "Idle",
        syncing: "Syncing...",
        saving: "Saving...",
        offline: "Offline",
        error: "Error"
      };
      var currStatus = "${safeSyncStatus}";
      document.getElementById("val-sync-state").textContent = initialEnMap[currStatus] || "Synced";
      document.getElementById("btn-text").textContent = "Return to Luno Note";
    }

    function updateSyncDisplay(status, lastSyncedAt, folderId) {
      if (lastSyncedAt) {
        var d = new Date(lastSyncedAt);
        var pad = function(n) { return String(n).padStart(2, "0"); };
        var timeStr = pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
        var elSynced = document.getElementById("val-synced");
        if (elSynced) elSynced.textContent = timeStr;
      }
      var elState = document.getElementById("val-sync-state");
      if (elState) {
        var stateMap = {
          synced: { text: isThai ? "ซิงค์แล้ว" : "Synced", color: "#10b981" },
          idle: { text: isThai ? "พร้อมทำงาน" : "Idle", color: "#10b981" },
          syncing: { text: isThai ? "กำลังซิงค์..." : "Syncing...", color: "#26A295" },
          saving: { text: isThai ? "กำลังบันทึก..." : "Saving...", color: "#f59e0b" },
          offline: { text: isThai ? "ออฟไลน์" : "Offline", color: "#94a3b8" },
          error: { text: isThai ? "เกิดข้อผิดพลาด" : "Error", color: "#ef4444" }
        };
        var conf = stateMap[status] || stateMap.synced;
        elState.textContent = conf.text;
        elState.style.color = conf.color;
      }
      if (folderId && /^[A-Za-z0-9_-]+$/.test(String(folderId))) {
        var link = document.getElementById("link-location");
        if (link) {
          link.href = "https://drive.google.com/drive/folders/" + folderId;
        }
      }
    }

    // Live sync status updates
    var pollInterval = setInterval(function() {
      fetch("/sync-status")
        .then(function(res) { return res.json(); })
        .then(function(data) {
          if (data) {
            updateSyncDisplay(data.status, data.lastSyncedAt, data.folderId);
          }
        })
        .catch(function() {});
    }, 1000);

    document.getElementById("btn-back").addEventListener("click", function() {
      clearInterval(pollInterval);
      var btn = document.getElementById("btn-back");
      var btnText = document.getElementById("btn-text");
      if (btn) btn.style.opacity = "0.85";
      if (btn) btn.style.pointerEvents = "none";
      if (btnText) {
        btnText.textContent = isThai ? "✓ สลับไปยัง Luno Note แล้ว (ปิดหน้านี้ได้ทันที)" : "✓ Switched to Luno Note (You may close this tab)";
      }

      fetch("/focus").catch(function() {});
      try {
        window.open("", "_self", "");
        window.close();
      } catch (e) {}
    });
  </script>
</body>
</html>`);

                  // Allow 30 seconds for the user to interact with the button before closing server
                  setTimeout(() => {
                    try { server.close(); } catch {}
                  }, 30000);

                  resolve({
                    access_token: tokenData.access_token,
                    expires_in: Number(tokenData.expires_in) || 3600,
                    refresh_token: tokenData.refresh_token,
                    scope: tokenData.scope,
                    profile: userProfile,
                  });
                } catch (exchangeErr) {
                  try { server.close(); } catch {}
                  reject(exchangeErr);
                }
              }
              return;
            }
          }
        } catch (err) {
          if (!isSettled) {
            isSettled = true;
            try { server.close(); } catch {}
            reject(err);
          }
        }
      });

      server.listen(0, "127.0.0.1", () => {
        const port = server.address().port;
        const redirectUri = `http://127.0.0.1:${port}`;
        const scope = encodeURIComponent(
          "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email"
        );
        const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(
          clientId
        )}&redirect_uri=${encodeURIComponent(
          redirectUri
        )}&response_type=code&scope=${scope}&code_challenge=${codeChallenge}&code_challenge_method=S256&state=${encodeURIComponent(
          oauthState
        )}&prompt=select_account%20consent&access_type=offline`;

        void shell.openExternal(authUrl);

        // Auto timeout after 3 minutes
        setTimeout(() => {
          if (!isSettled) {
            isSettled = true;
            try { server.close(); } catch {}
            reject(new Error("Google login timed out"));
          }
        }, 180000);
      });

      server.on("error", (err) => {
        if (!isSettled) {
          isSettled = true;
          reject(err);
        }
      });
    });
  });

  ipcMain.handle("google-oauth-refresh", async (event, payload) => {
    try {
      const refreshToken = typeof payload === "string" ? payload : (payload?.refreshToken || payload?.refresh_token);
      if (!refreshToken) {
        return { error: "No refresh token provided" };
      }
      const { clientId, clientSecret } = resolveGoogleOAuthCredentials(payload);

      const tokenBody = {
        client_id: clientId,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      };
      if (clientSecret) {
        tokenBody.client_secret = clientSecret;
      }
      const tokenParams = new URLSearchParams(tokenBody);

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenParams.toString(),
      });

      if (!tokenRes.ok) {
        const errText = await tokenRes.text();
        console.warn(`Token refresh failed (${tokenRes.status}): ${errText}`);
        return { error: `Token refresh failed (${tokenRes.status}): ${errText}` };
      }

      const tokenData = await tokenRes.json();
      const existing = getSavedGdriveAuth();
      let updatedProfile = existing?.profile || null;
      if (tokenData.access_token) {
        const freshProfile = await fetchGoogleUserProfileFromMain(tokenData.access_token);
        if (freshProfile) updatedProfile = freshProfile;
      }
      const tokenInfo = {
        access_token: tokenData.access_token,
        expires_at: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
        refresh_token: refreshToken,
        scope: tokenData.scope,
      };
      saveGdriveAuthData({ tokenInfo, profile: updatedProfile, connected: true });

      return {
        access_token: tokenData.access_token,
        expires_in: Number(tokenData.expires_in) || 3600,
        scope: tokenData.scope,
        profile: updatedProfile,
      };
    } catch (err) {
      console.warn("Google OAuth token refresh skipped (offline or network error):", err?.message || err);
      return { error: err?.message || "Token refresh failed" };
    }
  });

  ipcMain.handle("google-oauth-logout", async (_event, token) => {
    try {
      if (token && typeof token === "string") {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        }).catch(() => {});
      }
      clearGdriveAuthData();
      // Clear cookies for Google accounts so old accounts don't linger
      await session.defaultSession.clearStorageData({
        origins: ["https://accounts.google.com", "https://oauth2.googleapis.com"],
        storages: ["cookies"],
      }).catch(() => {});
      return true;
    } catch (err) {
      console.warn("Error during Google OAuth logout:", err);
      return false;
    }
  });

  ipcMain.handle("clear-browser-data", async (_event, options = {}) => {
    try {
      const partitionSession = session.fromPartition("persist:luno_webviewer");
      const storages = [];
      if (options.cookies) storages.push("cookies");
      if (options.storage) storages.push("localstorage", "indexdb", "websql", "serviceworkers");
      if (options.cache) storages.push("cachestorage", "shadercache");

      if (storages.length > 0) {
        await partitionSession.clearStorageData({ storages });
      }
      if (options.cache) {
        await partitionSession.clearCache();
      }
      if (options.auth) {
        await partitionSession.clearAuthCache();
      }
      return { success: true };
    } catch (err) {
      console.error("Failed to clear browser data:", err);
      return { success: false, error: err?.message };
    }
  });

  ipcMain.handle("open-external", async (event, url) => {
    try {
      if (url && typeof url === "string") {
        let clean = url.trim();
        // If it's a data: URI (like data:text/html), write to temp preview file and open in default browser
        if (clean.startsWith("data:text/html") || clean.startsWith("data:text/plain")) {
          const previewDir = path.join(app.getPath("temp"), "luno-preview");
          if (!fs.existsSync(previewDir)) {
            fs.mkdirSync(previewDir, { recursive: true });
          }
          const isHtml = clean.startsWith("data:text/html");
          const tempPath = path.join(previewDir, `preview-${Date.now()}.${isHtml ? "html" : "txt"}`);
          const commaIdx = clean.indexOf(",");
          const rawPayload = commaIdx >= 0 ? clean.slice(commaIdx + 1) : "";
          const content = decodeURIComponent(rawPayload);
          await fs.promises.writeFile(tempPath, content, "utf8");
          await shell.openPath(tempPath);
          return true;
        }

        // If it's a file:// URL or direct disk path, open with shell.openPath (which launches default browser for .html)
        if (clean.startsWith("file://")) {
          try {
            let filePath = clean.replace(/^file:\/\/\/?/, "");
            try {
              filePath = decodeURIComponent(filePath);
            } catch {}
            const normalized = path.normalize(filePath);
            if (!isPathAllowedForIpc(normalized)) {
              console.warn("Blocked opening file:// URL outside allowed workspace:", normalized);
              return false;
            }
            if (fs.existsSync(normalized)) {
              const ext = path.extname(normalized).toLowerCase();
              if (DANGEROUS_EXTENSIONS.has(ext)) {
                shell.showItemInFolder(normalized);
                return false;
              }
              await shell.openPath(normalized);
              return true;
            }
          } catch (e) {
            console.warn("Failed shell.openPath for file URL:", clean, e);
          }
        }

        if (/^[a-zA-Z]:[/\\]/.test(clean)) {
          const normalized = path.normalize(clean);
          if (!isPathAllowedForIpc(normalized)) {
            console.warn("Blocked opening disk path outside allowed workspace:", normalized);
            return false;
          }
          if (fs.existsSync(normalized)) {
            const ext = path.extname(normalized).toLowerCase();
            if (DANGEROUS_EXTENSIONS.has(ext)) {
              shell.showItemInFolder(normalized);
              return false;
            }
            await shell.openPath(normalized);
            return true;
          }
        }

        if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(clean)) {
          clean = "https://" + clean;
        }
        const parsed = new URL(clean);
        if (["http:", "https:", "mailto:", "tel:"].includes(parsed.protocol)) {
          await shell.openExternal(clean);
          return true;
        }
      }
    } catch (err) {
      console.warn("Failed opening external URL:", url, err);
    }
    return false;
  });

  ipcMain.handle("save-preview-file", async (_event, { fileName, content }) => {
    try {
      const previewDir = path.join(app.getPath("temp"), "luno-preview");
      if (!fs.existsSync(previewDir)) {
        fs.mkdirSync(previewDir, { recursive: true });
      }
      const safeName = (fileName || "index.html").replace(/[\\/:*?"<>|]/g, "_");
      const targetName = safeName.endsWith(".html") || safeName.endsWith(".htm") ? safeName : `${safeName}.html`;
      const tempPath = path.join(previewDir, targetName);
      await fs.promises.writeFile(tempPath, content || "", "utf8");
      return tempPath.replace(/\\/g, "/");
    } catch (err) {
      console.warn("Failed saving preview file:", err);
      return null;
    }
  });

  ipcMain.handle("open-path", async (_event, fullPath) => {
    try {
      if (fullPath && typeof fullPath === "string" && isPathAllowedForIpc(fullPath) && fs.existsSync(fullPath)) {
        const ext = path.extname(fullPath).toLowerCase();
        if (DANGEROUS_EXTENSIONS.has(ext)) {
          shell.showItemInFolder(fullPath);
          return false;
        }
        await shell.openPath(fullPath);
        return true;
      } else if (fullPath && !isPathAllowedForIpc(fullPath)) {
        console.warn("Blocked opening path outside allowed workspace:", fullPath);
      }
    } catch (err) {
      console.warn("Failed opening path:", fullPath, err);
    }
    return false;
  });

  ipcMain.handle("show-item-in-folder", async (_event, fullPath) => {
    try {
      if (fullPath && typeof fullPath === "string" && isPathAllowedForIpc(fullPath) && fs.existsSync(fullPath)) {
        shell.showItemInFolder(fullPath);
        return true;
      } else if (fullPath && !isPathAllowedForIpc(fullPath)) {
        console.warn("Blocked showing item in folder outside allowed workspace:", fullPath);
      }
    } catch (err) {
      console.warn("Failed showing item in folder:", fullPath, err);
    }
    return false;
  });

  ipcMain.handle("fetch-tts-audio", async (_event, { text, lang }) => {
    if (!text || !text.trim()) return null;
    const cleanText = text.trim();
    const shortLang = (lang || "th").split("-")[0];
    const https = require("https");

    return new Promise((resolve) => {
      const url = `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=${encodeURIComponent(shortLang)}&q=${encodeURIComponent(cleanText.slice(0, 200))}`;
      const req = https.get(
        url,
        {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          },
        },
        (res) => {
          if (res.statusCode !== 200) {
            return resolve(null);
          }
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            const buffer = Buffer.concat(chunks);
            resolve(`data:audio/mpeg;base64,${buffer.toString("base64")}`);
          });
        }
      );
      req.on("error", (err) => {
        console.warn("fetch-tts-audio error:", err);
        resolve(null);
      });
      req.setTimeout(6000, () => {
        req.destroy();
        resolve(null);
      });
    });
  });

  const ALLOWED_OLLAMA_ENDPOINTS = new Set(["/api/tags", "/api/chat", "/api/generate", "/api/version"]);

  function parseSafeOllamaOrigin(rawBaseUrl) {
    const candidate = typeof rawBaseUrl === "string" && rawBaseUrl.trim() ? rawBaseUrl.trim() : "http://localhost:11434";
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      if (parsed.username || parsed.password) return null;
      const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
      if (
        !host ||
        host === "0.0.0.0" ||
        host === "169.254.169.254" ||
        host.startsWith("169.254.") ||
        host.startsWith("fe80:") ||
        host === "metadata.google.internal" ||
        host.endsWith(".internal")
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  const activeOllamaStreamRequests = new Map();

  function executeOllamaProxyRequest(payload, options = {}) {
    const endpoint = typeof payload?.endpoint === "string" ? payload.endpoint.trim() : "";
    if (!ALLOWED_OLLAMA_ENDPOINTS.has(endpoint)) {
      return Promise.resolve({ ok: false, status: 400, error: "Invalid Ollama endpoint" });
    }

    const parsedOrigin = parseSafeOllamaOrigin(payload?.baseUrl);
    if (!parsedOrigin) {
      return Promise.resolve({ ok: false, status: 400, error: "Invalid or blocked Ollama server URL" });
    }

    const isPost = endpoint === "/api/chat" || endpoint === "/api/generate";
    const method = isPost ? "POST" : "GET";
    const isAssembledStreamChat =
      endpoint === "/api/chat" && payload?.body && typeof payload.body === "object" && payload.body.stream !== true;
    const forceStream = Boolean(options.onDelta && endpoint === "/api/chat");
    const outboundBody =
      isPost && payload?.body && typeof payload.body === "object"
        ? isAssembledStreamChat || forceStream
          ? { ...payload.body, stream: true }
          : payload.body
        : null;
    const bodyString = outboundBody ? JSON.stringify(outboundBody) : null;
    const rawTimeout = Number(payload?.timeoutMs);
    const timeoutMs =
      Number.isFinite(rawTimeout) && rawTimeout >= 1000 && rawTimeout <= 600000
        ? rawTimeout
        : isPost
        ? 300000
        : 6000;

    const targetUrl = new URL(endpoint, parsedOrigin.origin);
    const client = targetUrl.protocol === "https:" ? https : http;
    const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
    const streamId = typeof options.requestId === "string" ? options.requestId : "";

    return new Promise((resolve) => {
      let settled = false;
      const finish = (resPayload) => {
        if (settled) return;
        settled = true;
        if (streamId) activeOllamaStreamRequests.delete(streamId);
        resolve(resPayload);
      };

      const headers = { Accept: "application/json" };
      if (bodyString !== null) {
        headers["Content-Type"] = "application/json";
        headers["Content-Length"] = Buffer.byteLength(bodyString, "utf8");
      }

      const streamEntry = streamId ? { req: null, aborted: false } : null;
      if (streamEntry) {
        activeOllamaStreamRequests.set(streamId, streamEntry);
      }

      const req = client.request(
        targetUrl,
        {
          method,
          headers,
          timeout: timeoutMs,
          ...(targetUrl.hostname === "localhost" ? { family: 4 } : {}),
        },
        (res) => {
          const status = res.statusCode || 0;
          // Refuse redirects to prevent SSRF redirect chains
          if (status >= 300 && status < 400) {
            res.resume();
            return finish({ ok: false, status, error: "Redirects are not allowed for Ollama requests" });
          }

          if ((isAssembledStreamChat || forceStream) && status >= 200 && status < 300) {
            let buffer = "";
            let totalBytes = 0;
            let assembledContent = "";
            let lastMeta = null;
            let streamError = null;

            const handleLine = (line) => {
              if (streamEntry?.aborted) return;
              const trimmed = line.trim();
              if (!trimmed) return;
              try {
                const obj = JSON.parse(trimmed);
                if (obj.error) {
                  streamError = String(obj.error);
                  return;
                }
                const delta =
                  typeof obj?.message?.content === "string"
                    ? obj.message.content
                    : typeof obj?.response === "string"
                    ? obj.response
                    : "";
                if (delta) {
                  assembledContent += delta;
                  if (typeof options.onDelta === "function") {
                    options.onDelta(delta, typeof obj?.model === "string" ? obj.model : undefined);
                  }
                }
                lastMeta = obj;
              } catch {
                /* ignore partial JSON */
              }
            };

            res.on("data", (chunk) => {
              if (streamEntry?.aborted) return;
              totalBytes += chunk.length;
              if (totalBytes > MAX_RESPONSE_BYTES) {
                req.destroy(new Error("Response from Ollama exceeded maximum allowed size"));
                return;
              }
              buffer += chunk.toString("utf8");
              const lines = buffer.split("\n");
              buffer = lines.pop() || "";
              for (const line of lines) handleLine(line);
            });

            res.on("end", () => {
              if (streamEntry?.aborted) {
                return finish({ ok: false, status: 499, error: "ABORTED" });
              }
              if (buffer.trim()) handleLine(buffer);
              if (streamError) {
                return finish({ ok: false, status: 500, error: streamError });
              }
              finish({
                ok: true,
                status,
                data: {
                  ...(lastMeta && typeof lastMeta === "object" ? lastMeta : {}),
                  message: { role: "assistant", content: assembledContent },
                  done: true,
                },
              });
            });

            res.on("close", () => {
              if (streamEntry?.aborted) {
                finish({ ok: false, status: 499, error: "ABORTED" });
              } else if (!settled) {
                finish({ ok: false, status: 0, error: "Connection closed unexpectedly" });
              }
            });
            return;
          }

          const chunks = [];
          let totalBytes = 0;
          res.on("data", (chunk) => {
            totalBytes += chunk.length;
            if (totalBytes > MAX_RESPONSE_BYTES) {
              req.destroy(new Error("Response from Ollama exceeded maximum allowed size"));
              return;
            }
            chunks.push(chunk);
          });
          res.on("end", () => {
            const rawText = Buffer.concat(chunks).toString("utf8");
            let parsedData = null;
            try {
              parsedData = rawText ? JSON.parse(rawText) : null;
            } catch {
              parsedData = rawText;
            }
            if (status >= 200 && status < 300) {
              finish({ ok: true, status, data: parsedData });
            } else {
              const errMsg =
                (parsedData && typeof parsedData === "object" && parsedData.error) ||
                (typeof parsedData === "string" && parsedData.trim()) ||
                `HTTP ${status}`;
              finish({ ok: false, status, error: String(errMsg), data: parsedData });
            }
          });
        }
      );

      if (streamEntry) {
        streamEntry.req = req;
      }

      req.on("timeout", () => {
        req.destroy(new Error("ETIMEDOUT"));
      });

      req.on("error", (err) => {
        if (streamEntry?.aborted || err?.message === "ABORTED") {
          return finish({ ok: false, status: 499, error: "ABORTED" });
        }
        finish({
          ok: false,
          status: 0,
          error: err?.code ? `${err.code}: ${err.message || "Connection failed"}` : err?.message || "Connection failed",
        });
      });

      if (bodyString !== null) {
        req.write(bodyString);
      }
      req.end();
    });
  }

  ipcMain.handle("ollama-request", async (_event, payload) => {
    return executeOllamaProxyRequest(payload);
  });

  ipcMain.handle("ollama-stream-chat", async (event, payload) => {
    const requestId = typeof payload?.requestId === "string" ? payload.requestId.trim() : "";
    if (!requestId || requestId.length > 128) {
      return { ok: false, status: 400, error: "Invalid requestId" };
    }

    const result = await executeOllamaProxyRequest(payload, {
      requestId,
      onDelta: (delta, model) => {
        if (event.sender && !event.sender.isDestroyed()) {
          event.sender.send("ollama-chat-stream", { requestId, delta, model });
        }
      },
    });

    if (event.sender && !event.sender.isDestroyed()) {
      event.sender.send("ollama-chat-stream", {
        requestId,
        done: true,
        ...(result.ok ? {} : { error: result.error }),
      });
    }
    return result;
  });

  ipcMain.handle("ollama-abort-chat", async (_event, payload) => {
    const requestId = typeof payload?.requestId === "string" ? payload.requestId.trim() : "";
    if (!requestId) return { ok: false };
    const entry = activeOllamaStreamRequests.get(requestId);
    if (entry) {
      entry.aborted = true;
      activeOllamaStreamRequests.delete(requestId);
      try {
        entry.req?.destroy(new Error("ABORTED"));
      } catch {
        /* ignore */
      }
    }
    return { ok: true };
  });

  const { spawn: spawnChild, execFile: execFileChild } = require("child_process");
  const ALLOWED_OLLAMA_DOWNLOAD_HOSTS = new Set([
    "ollama.com",
    "www.ollama.com",
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
    "github-releases.githubusercontent.com",
  ]);
  const SAFE_OLLAMA_MODEL_NAME_RE = /^[a-zA-Z0-9._/-]+(:[a-zA-Z0-9._-]+)?$/;

  async function findLocalOllamaBinary() {
    const candidates = [];
    if (process.platform === "win32") {
      if (process.env.LOCALAPPDATA) {
        candidates.push(path.join(process.env.LOCALAPPDATA, "Programs", "Ollama", "ollama.exe"));
      }
      if (process.env.PROGRAMFILES) {
        candidates.push(path.join(process.env.PROGRAMFILES, "Ollama", "ollama.exe"));
      }
    } else if (process.platform === "darwin") {
      candidates.push(
        "/usr/local/bin/ollama",
        "/opt/homebrew/bin/ollama",
        "/Applications/Ollama.app/Contents/Resources/ollama"
      );
    } else {
      candidates.push("/usr/local/bin/ollama", "/usr/bin/ollama");
    }

    for (const candidatePath of candidates) {
      try {
        await fs.promises.access(candidatePath, fs.constants.F_OK);
        return candidatePath;
      } catch {
        // continue
      }
    }

    const locatorCmd = process.platform === "win32" ? "where.exe" : "which";
    return new Promise((resolve) => {
      execFileChild(
        locatorCmd,
        ["ollama"],
        { timeout: 3000, windowsHide: true, shell: false },
        (err, stdout) => {
          if (err || !stdout) return resolve(null);
          const firstLine = String(stdout)
            .split(/\r?\n/)
            .map((l) => l.trim())
            .find(Boolean);
          resolve(firstLine || null);
        }
      );
    });
  }

  function pingOllamaServer(parsedOrigin, timeoutMs = 1500) {
    return new Promise((resolve) => {
      const targetUrl = new URL("/api/version", parsedOrigin.origin);
      const client = targetUrl.protocol === "https:" ? https : http;
      const req = client.get(targetUrl, { timeout: timeoutMs }, (res) => {
        res.resume();
        resolve((res.statusCode || 0) >= 200 && (res.statusCode || 0) < 300);
      });
      req.on("timeout", () => {
        req.destroy();
        resolve(false);
      });
      req.on("error", () => resolve(false));
    });
  }

  async function waitForOllamaReady(parsedOrigin, maxAttempts = 20, delayMs = 500) {
    for (let i = 0; i < maxAttempts; i++) {
      const ok = await pingOllamaServer(parsedOrigin);
      if (ok) return true;
      await new Promise((r) => setTimeout(r, delayMs));
    }
    return false;
  }

  function sendOllamaProgress(webContentsTarget, payload) {
    try {
      if (webContentsTarget && !webContentsTarget.isDestroyed()) {
        webContentsTarget.send("ollama-setup-progress", payload);
      }
    } catch {
      /* ignore */
    }
  }

  async function startLocalOllamaDaemon(binPath, parsedOrigin) {
    if (await pingOllamaServer(parsedOrigin)) {
      return true;
    }
    try {
      const child = spawnChild(binPath, ["serve"], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        shell: false,
      });
      child.on("error", () => {});
      child.unref();
    } catch {
      return false;
    }
    return waitForOllamaReady(parsedOrigin, 20, 500);
  }

  function downloadOfficialOllamaInstaller(destPath, onProgress, maxRedirects = 5) {
    const startUrl = "https://ollama.com/download/OllamaSetup.exe";
    const downloadFromUrl = (targetUrl, redirectsLeft) =>
      new Promise((resolve, reject) => {
        let parsed;
        try {
          parsed = new URL(targetUrl);
        } catch {
          return reject(new Error("Invalid installer URL"));
        }
        if (parsed.protocol !== "https:" || !ALLOWED_OLLAMA_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase())) {
          return reject(new Error(`Blocked non-allowlisted download host: ${parsed.hostname}`));
        }

        const req = https.get(
          targetUrl,
          {
            headers: {
              "User-Agent": `Luno-Note/${app.getVersion ? app.getVersion() : "1.0.0"}`,
            },
            timeout: 30000,
          },
          (res) => {
            const status = res.statusCode || 0;
            if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
              res.resume();
              if (redirectsLeft <= 0) {
                return reject(new Error("Too many redirects while downloading Ollama installer"));
              }
              const nextUrl = new URL(res.headers.location, targetUrl).toString();
              downloadFromUrl(nextUrl, redirectsLeft - 1).then(resolve, reject);
              return;
            }

            if (status < 200 || status >= 300) {
              res.resume();
              return reject(new Error(`HTTP ${status} while downloading Ollama installer`));
            }

            const totalBytes = parseInt(res.headers["content-length"] || "0", 10) || 0;
            let receivedBytes = 0;
            let lastReportedPercent = -1;
            const fileStream = fs.createWriteStream(destPath);

            res.on("data", (chunk) => {
              receivedBytes += chunk.length;
              if (totalBytes > 0) {
                const pct = Math.min(99, Math.round((receivedBytes / totalBytes) * 100));
                if (pct !== lastReportedPercent) {
                  lastReportedPercent = pct;
                  onProgress(pct);
                }
              }
            });

            res.pipe(fileStream);

            fileStream.on("finish", () => {
              fileStream.close(() => resolve(true));
            });

            fileStream.on("error", (err) => {
              req.destroy();
              fs.promises.unlink(destPath).catch(() => {});
              reject(err);
            });
          }
        );

        req.on("timeout", () => {
          req.destroy(new Error("Installer download timed out"));
        });

        req.on("error", (err) => {
          fs.promises.unlink(destPath).catch(() => {});
          reject(err);
        });
      });

    return downloadFromUrl(startUrl, maxRedirects);
  }

  ipcMain.handle("ollama-check-system", async () => {
    const binPath = await findLocalOllamaBinary();
    return {
      installed: Boolean(binPath),
      platform: process.platform,
    };
  });

  ipcMain.handle("ollama-start-service", async (event, payload) => {
    const parsedOrigin = parseSafeOllamaOrigin(payload?.baseUrl);
    if (!parsedOrigin) {
      return { ok: false, error: "INVALID_URL" };
    }
    if (await pingOllamaServer(parsedOrigin)) {
      return { ok: true };
    }
    const binPath = await findLocalOllamaBinary();
    if (!binPath) {
      return { ok: false, error: "NOT_INSTALLED" };
    }
    sendOllamaProgress(event.sender, { stage: "starting", percent: 50 });
    const started = await startLocalOllamaDaemon(binPath, parsedOrigin);
    if (!started) {
      return { ok: false, error: "START_FAILED" };
    }
    return { ok: true };
  });

  let activeOllamaInstallPromise = null;
  const activeOllamaPullRequests = new Map();

  ipcMain.handle("ollama-install-system", async (event, payload) => {
    const parsedOrigin = parseSafeOllamaOrigin(payload?.baseUrl);
    if (!parsedOrigin) {
      return { ok: false, error: "INVALID_URL" };
    }

    if (activeOllamaInstallPromise) {
      return activeOllamaInstallPromise;
    }

    activeOllamaInstallPromise = (async () => {
      let binPath = await findLocalOllamaBinary();
      if (!binPath) {
        if (process.platform !== "win32") {
          shell.openExternal("https://ollama.com/download");
          return { ok: false, error: "MANUAL_INSTALL_OPENED" };
        }

        const tempInstallerPath = path.join(app.getPath("temp"), `LunoOllamaSetup-${Date.now()}.exe`);
        try {
          sendOllamaProgress(event.sender, { stage: "downloading", percent: 0 });
          await downloadOfficialOllamaInstaller(tempInstallerPath, (percent) => {
            sendOllamaProgress(event.sender, { stage: "downloading", percent });
          });

          sendOllamaProgress(event.sender, { stage: "installing", percent: 100 });
          await new Promise((resolve, reject) => {
            const installer = spawnChild(tempInstallerPath, ["/VERYSILENT", "/NORESTART"], {
              windowsHide: true,
              shell: false,
            });
            installer.on("error", reject);
            installer.on("close", (code) => {
              if (code === 0) resolve(true);
              else reject(new Error(`Installer exited with code ${code}`));
            });
          });
        } catch (err) {
          return { ok: false, error: err?.message || "INSTALL_FAILED" };
        } finally {
          fs.promises.unlink(tempInstallerPath).catch(() => {});
        }

        binPath = await findLocalOllamaBinary();
      }

      sendOllamaProgress(event.sender, { stage: "starting", percent: 100 });
      if (await pingOllamaServer(parsedOrigin)) {
        return { ok: true };
      }
      if (binPath) {
        const started = await startLocalOllamaDaemon(binPath, parsedOrigin);
        if (started) {
          return { ok: true };
        }
      }
      const readyAfterInstaller = await waitForOllamaReady(parsedOrigin, 20, 500);
      return readyAfterInstaller ? { ok: true } : { ok: false, error: "START_FAILED" };
    })();

    try {
      return await activeOllamaInstallPromise;
    } finally {
      activeOllamaInstallPromise = null;
    }
  });

  function isTransientOllamaPullError(errText) {
    const lower = String(errText || "").toLowerCase();
    return (
      lower.includes("max retries exceeded") ||
      lower.includes("context canceled") ||
      lower.includes("pull_incomplete") ||
      lower.includes("read tcp") ||
      lower.includes("wsarecv") ||
      lower.includes("eof") ||
      lower.includes("timeout") ||
      lower.includes("etimedout") ||
      lower.includes("stalled") ||
      lower.includes("reset") ||
      lower.includes("connection") ||
      lower.includes("tls") ||
      lower.includes("temporary") ||
      lower.includes("pull_failed")
    );
  }

  let activeConcurrentPullStreams = 0;
  const MAX_CONCURRENT_PULL_STREAMS = 1;
  const pendingPullQueue = [];
  const activeOllamaPullPromises = new Map();
  const activeOllamaPullStates = new Map();

  function broadcastOllamaProgress(fallbackSender, payload) {
    if (payload?.model && payload.stage !== "ready") {
      activeOllamaPullStates.set(payload.model, payload);
    }
    const wins = BrowserWindow.getAllWindows();
    if (wins.length > 0) {
      for (const win of wins) {
        if (win && !win.isDestroyed()) {
          sendOllamaProgress(win.webContents, payload);
        }
      }
    } else if (fallbackSender) {
      sendOllamaProgress(fallbackSender, payload);
    }
  }

  function acquirePullSlot(pullEntry) {
    if (pullEntry.canceled) return Promise.resolve(false);
    if (activeConcurrentPullStreams < MAX_CONCURRENT_PULL_STREAMS) {
      activeConcurrentPullStreams++;
      pullEntry.slotAcquired = true;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      pullEntry.waitingResolve = resolve;
      pendingPullQueue.push({ pullEntry, resolve });
    });
  }

  function releasePullSlot(pullEntry) {
    if (pullEntry) {
      if (!pullEntry.slotAcquired || pullEntry.slotReleased) return;
      pullEntry.slotReleased = true;
    }
    activeConcurrentPullStreams = Math.max(0, activeConcurrentPullStreams - 1);
    while (pendingPullQueue.length > 0 && activeConcurrentPullStreams < MAX_CONCURRENT_PULL_STREAMS) {
      const next = pendingPullQueue.shift();
      if (!next) break;
      next.pullEntry.waitingResolve = null;
      if (next.pullEntry.canceled) {
        next.resolve(false);
      } else {
        activeConcurrentPullStreams++;
        next.pullEntry.slotAcquired = true;
        next.resolve(true);
      }
    }
  }

  ipcMain.handle("ollama-get-active-pulls", async () => {
    return Array.from(activeOllamaPullStates.values());
  });

  ipcMain.handle("ollama-pull-model", async (event, payload) => {
    const modelName = typeof payload?.model === "string" ? payload.model.trim() : "";
    if (!modelName || !SAFE_OLLAMA_MODEL_NAME_RE.test(modelName)) {
      return { ok: false, error: "INVALID_MODEL_NAME" };
    }
    const parsedOrigin = parseSafeOllamaOrigin(payload?.baseUrl);
    if (!parsedOrigin) {
      return { ok: false, error: "INVALID_URL" };
    }

    const existingPromise = activeOllamaPullPromises.get(modelName);
    if (existingPromise) {
      return existingPromise;
    }

    const pullPromise = (async () => {
      const targetUrl = new URL("/api/pull", parsedOrigin.origin);
      const client = targetUrl.protocol === "https:" ? https : http;
      const bodyString = JSON.stringify({ model: modelName, stream: true });

      broadcastOllamaProgress(event.sender, {
        stage: "pulling",
        model: modelName,
        percent: 0,
      });

      const pullEntry = {
        req: null,
        canceled: false,
        slotAcquired: false,
        slotReleased: false,
        waitingResolve: null,
      };
      activeOllamaPullRequests.set(modelName, pullEntry);

      const gotSlot = await acquirePullSlot(pullEntry);
      if (!gotSlot || pullEntry.canceled) {
        activeOllamaPullRequests.delete(modelName);
        activeOllamaPullStates.delete(modelName);
        return { ok: false, canceled: true, error: "CANCELED" };
      }

      let maxPercent = 0;
      const layerTotals = new Map();
      const layerCompleted = new Map();

      const runSinglePullAttempt = () =>
        new Promise((resolve) => {
          if (pullEntry.canceled) {
            return resolve({ ok: false, canceled: true, error: "CANCELED" });
          }

          let settled = false;
          let stallTimer = null;
          const clearStallWatchdog = () => {
            if (stallTimer) {
              clearTimeout(stallTimer);
              stallTimer = null;
            }
          };
          const done = (resObj) => {
            if (settled) return;
            settled = true;
            clearStallWatchdog();
            resolve(resObj);
          };

          let lastByteAdvanceAt = Date.now();
          let lastSumCompleted = -1;

          const req = client.request(
            targetUrl,
            {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(bodyString, "utf8"),
              },
              timeout: 30 * 60 * 1000,
            },
            (res) => {
              const status = res.statusCode || 0;
              if (status < 200 || status >= 300) {
                res.resume();
                return done({ ok: false, error: `HTTP ${status}` });
              }

              let buffer = "";
              let pullError = null;
              let sawSuccessStatus = false;

              const processLine = (line) => {
                if (pullEntry.canceled) return;
                const trimmed = line.trim();
                if (!trimmed) return;
                try {
                  const obj = JSON.parse(trimmed);
                  if (obj.error) {
                    pullError = String(obj.error);
                    return;
                  }
                  const statusStr = typeof obj.status === "string" ? obj.status : "";
                  if (statusStr === "success") {
                    sawSuccessStatus = true;
                  }
                  if (statusStr.includes("verifying") || statusStr.includes("writing") || statusStr === "success") {
                    lastByteAdvanceAt = Date.now();
                  }
                  if (typeof obj.total === "number" && obj.total > 0 && typeof obj.completed === "number") {
                    const key = typeof obj.digest === "string" && obj.digest ? obj.digest : "__default__";
                    layerTotals.set(key, obj.total);
                    layerCompleted.set(key, Math.min(obj.total, obj.completed));

                    let sumTotal = 0;
                    let sumCompleted = 0;
                    for (const [k, tot] of layerTotals.entries()) {
                      sumTotal += tot;
                      sumCompleted += layerCompleted.get(k) || 0;
                    }

                    if (sumCompleted > lastSumCompleted) {
                      lastSumCompleted = sumCompleted;
                      lastByteAdvanceAt = Date.now();
                    }

                    const rawPct = sumTotal > 0 ? Math.min(99, Math.round((sumCompleted / sumTotal) * 100)) : 0;
                    const pct = Math.max(maxPercent, rawPct);
                    if (pct > maxPercent) {
                      maxPercent = pct;
                      broadcastOllamaProgress(event.sender, {
                        stage: "pulling",
                        model: modelName,
                        percent: pct,
                        statusText: statusStr,
                      });
                    }
                  }
                } catch {
                  /* ignore partial line */
                }
              };

              res.on("data", (chunk) => {
                if (pullEntry.canceled) return;
                buffer += chunk.toString("utf8");
                const lines = buffer.split("\n");
                buffer = lines.pop() || "";
                for (const line of lines) {
                  processLine(line);
                }
              });

              res.on("end", () => {
                if (pullEntry.canceled) {
                  return done({ ok: false, canceled: true, error: "CANCELED" });
                }
                if (buffer.trim()) {
                  processLine(buffer);
                }
                if (pullError) {
                  done({ ok: false, error: pullError });
                } else if (!sawSuccessStatus) {
                  done({ ok: false, error: "PULL_INCOMPLETE_EOF" });
                } else {
                  done({ ok: true, model: modelName });
                }
              });

              res.on("close", () => {
                if (pullEntry.canceled) {
                  done({ ok: false, canceled: true, error: "CANCELED" });
                } else if (!settled) {
                  done({ ok: false, error: "PULL_INCOMPLETE_EOF" });
                }
              });
            }
          );

          pullEntry.req = req;

          // Stall watchdog: only reset if completely silent for 180s (above Ollama's 32s internal retry backoff)
          const checkStall = () => {
            if (settled || pullEntry.canceled) return;
            if (Date.now() - lastByteAdvanceAt >= 180000) {
              try {
                req.destroy(new Error("STALLED_STREAM"));
              } catch {
                /* ignore */
              }
              done({ ok: false, error: "STALLED_STREAM" });
              return;
            }
            stallTimer = setTimeout(checkStall, 5000);
          };
          stallTimer = setTimeout(checkStall, 5000);

          req.on("timeout", () => {
            req.destroy(new Error("ETIMEDOUT"));
          });

          req.on("error", (err) => {
            if (pullEntry.canceled || err?.message === "CANCELED") {
              done({ ok: false, canceled: true, error: "CANCELED" });
            } else {
              done({ ok: false, error: err?.message || "PULL_FAILED" });
            }
          });

          req.write(bodyString);
          req.end();
        });

      const MAX_ATTEMPTS = 60;
      let lastResult = { ok: false, error: "PULL_FAILED" };
      try {
        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
          if (pullEntry.canceled) {
            return { ok: false, canceled: true, error: "CANCELED" };
          }
          if (!(await pingOllamaServer(parsedOrigin))) {
            const binPath = await findLocalOllamaBinary();
            if (binPath) {
              await startLocalOllamaDaemon(binPath, parsedOrigin);
            }
          }
          lastResult = await runSinglePullAttempt();
          if (lastResult.ok) {
            broadcastOllamaProgress(event.sender, {
              stage: "ready",
              model: modelName,
              percent: 100,
            });
            return lastResult;
          }
          if (lastResult.canceled || pullEntry.canceled) {
            return { ok: false, canceled: true, error: "CANCELED" };
          }
          if (!isTransientOllamaPullError(lastResult.error) || attempt === MAX_ATTEMPTS) {
            return lastResult;
          }
          await new Promise((r) => setTimeout(r, 3000));
        }
        return lastResult;
      } finally {
        releasePullSlot(pullEntry);
        activeOllamaPullRequests.delete(modelName);
        activeOllamaPullStates.delete(modelName);
        activeOllamaPullPromises.delete(modelName);
      }
    })();

    activeOllamaPullPromises.set(modelName, pullPromise);
    return pullPromise;
  });

  ipcMain.handle("ollama-cancel-pull", async (_event, payload) => {
    const modelName = typeof payload?.model === "string" ? payload.model.trim() : "";
    if (!modelName) return { ok: false, error: "INVALID_MODEL_NAME" };
    const entry = activeOllamaPullRequests.get(modelName);
    if (entry) {
      entry.canceled = true;
      activeOllamaPullRequests.delete(modelName);
      activeOllamaPullStates.delete(modelName);
      activeOllamaPullPromises.delete(modelName);
      if (typeof entry.waitingResolve === "function") {
        const wake = entry.waitingResolve;
        entry.waitingResolve = null;
        wake(false);
      }
      try {
        entry.req?.destroy(new Error("CANCELED"));
      } catch {
        /* ignore */
      }
      releasePullSlot(entry);
    }
    return { ok: true, canceled: true };
  });

  ipcMain.handle("ollama-delete-model", async (_event, payload) => {
    const modelName = typeof payload?.model === "string" ? payload.model.trim() : "";
    if (!modelName || !SAFE_OLLAMA_MODEL_NAME_RE.test(modelName)) {
      return { ok: false, error: "INVALID_MODEL_NAME" };
    }
    const parsedOrigin = parseSafeOllamaOrigin(payload?.baseUrl);
    if (!parsedOrigin) {
      return { ok: false, error: "INVALID_URL" };
    }

    const targetUrl = new URL("/api/delete", parsedOrigin.origin);
    const client = targetUrl.protocol === "https:" ? https : http;
    const bodyString = JSON.stringify({ model: modelName, name: modelName });

    return new Promise((resolve) => {
      const req = client.request(
        targetUrl,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(bodyString, "utf8"),
          },
          timeout: 15000,
        },
        (res) => {
          const status = res.statusCode || 0;
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            if (status >= 200 && status < 300) {
              resolve({ ok: true });
            } else {
              const rawText = Buffer.concat(chunks).toString("utf8");
              let errText = `HTTP ${status}`;
              try {
                const parsed = JSON.parse(rawText);
                if (parsed?.error) errText = String(parsed.error);
              } catch {
                if (rawText.trim()) errText = rawText.trim();
              }
              resolve({ ok: false, error: errText });
            }
          });
        }
      );
      req.on("timeout", () => req.destroy(new Error("ETIMEDOUT")));
      req.on("error", (err) => resolve({ ok: false, error: err?.message || "DELETE_FAILED" }));
      req.write(bodyString);
      req.end();
    });
  });

  ipcMain.on("window-minimize", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) win.minimize();
  });

  ipcMain.on("window-maximize", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      if (win.isMaximized()) {
        win.unmaximize();
      } else {
        win.maximize();
      }
    }
  });

  ipcMain.on("window-set-fullscreen", (event, flag) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      if (typeof flag === "boolean") {
        win.setFullScreen(flag);
      } else {
        win.setFullScreen(!win.isFullScreen());
      }
    }
  });

  ipcMain.handle("window-is-fullscreen", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return win && !win.isDestroyed() ? win.isFullScreen() : false;
  });

  ipcMain.on("window-snap", (event, boundsRatio) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return;
    try {
      const currentBounds = win.getBounds();
      const currentDisplay = screen.getDisplayMatching(currentBounds) || screen.getPrimaryDisplay();
      const workArea = currentDisplay.workArea;

      if (win.isMaximized()) {
        win.unmaximize();
      }

      const x = Math.round(workArea.x + workArea.width * (boundsRatio.xRatio || 0));
      const y = Math.round(workArea.y + workArea.height * (boundsRatio.yRatio || 0));
      const width = Math.round(workArea.width * (boundsRatio.wRatio || 1));
      const height = Math.round(workArea.height * (boundsRatio.hRatio || 1));

      win.setBounds({ x, y, width, height }, true);
    } catch (err) {
      console.warn("window-snap failed:", err);
    }
  });

  ipcMain.on("window-close", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) win.close();
  });

  ipcMain.on("app-ready-to-show", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return;
    const showFn = windowShowCallbacksMap.get(win.id);
    if (typeof showFn === "function") {
      showFn();
    } else if (!win.isVisible()) {
      win.show();
    }
  });

  ipcMain.on("sync-window-appearance", (event, payload) => {
    if (!payload || typeof payload !== "object") return;
    const bgHex = sanitizeHexWindowBg(payload.backgroundColor);
    if (!bgHex) return;
    const colorScheme =
      payload.colorScheme === "dark" || payload.colorScheme === "light" || payload.colorScheme === "system"
        ? payload.colorScheme
        : "system";
    const isDark = Boolean(payload.isDark);

    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed() && typeof win.setBackgroundColor === "function") {
      try {
        win.setBackgroundColor(bgHex);
      } catch {
        /* ignore */
      }
    }

    const prev = getSavedWindowAppearance() || {};
    const nextState = {
      colorScheme,
      isDark,
      backgroundColor: bgHex,
      darkBackgroundColor: isDark ? bgHex : prev.darkBackgroundColor || null,
      lightBackgroundColor: !isDark ? bgHex : prev.lightBackgroundColor || null,
    };

    if (
      prev.colorScheme === nextState.colorScheme &&
      prev.isDark === nextState.isDark &&
      prev.backgroundColor === nextState.backgroundColor &&
      prev.darkBackgroundColor === nextState.darkBackgroundColor &&
      prev.lightBackgroundColor === nextState.lightBackgroundColor
    ) {
      return;
    }

    persistWindowAppearanceAsync(nextState);
  });

  ipcMain.handle("window-is-maximized", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return !!win && !win.isDestroyed() && win.isMaximized();
  });

  ipcMain.handle("get-os-user-info", async () => {
    try {
      const userInfo = os.userInfo();
      return {
        username: userInfo.username || process.env.USERNAME || process.env.USER || "",
        homedir: "",
      };
    } catch {
      return {
        username: process.env.USERNAME || process.env.USER || "",
        homedir: "",
      };
    }
  });

  ipcMain.handle("get-saved-workspace", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const winWorkspacePath = win ? windowWorkspaceMap.get(win.id) : null;
    const recent = getRecentWorkspacesList();

    if (winWorkspacePath && fs.existsSync(winWorkspacePath)) {
      ensureDefaultWorkspaceFolders(winWorkspacePath);
      if (win) startWorkspaceWatcher(winWorkspacePath, win);
      return {
        folderPath: winWorkspacePath,
        folderName: path.basename(winWorkspacePath),
        recentWorkspaces: recent,
      };
    }

    // Initial window fallback: load default saved workspace from config
    const data = getSavedWorkspaceData() || {};
    if (data?.folderPath && fs.existsSync(data.folderPath)) {
      if (win) {
        windowWorkspaceMap.set(win.id, data.folderPath);
        startWorkspaceWatcher(data.folderPath, win);
      }
      return { ...data, recentWorkspaces: recent };
    }
    return { folderPath: null, folderName: null, recentWorkspaces: recent };
  });

  ipcMain.handle("get-recent-workspaces", () => {
    return getRecentWorkspacesList();
  });

  ipcMain.handle("scan-local-workspaces", async () => {
    const found = [];
    const seenPaths = new Set();

    function checkDir(dirPath) {
      if (!dirPath || seenPaths.has(dirPath)) return;
      seenPaths.add(dirPath);
      try {
        if (!fs.existsSync(dirPath)) return;
        const lunoFile = path.join(dirPath, ".luno", "workspace.json");
        if (fs.existsSync(lunoFile)) {
          try {
            const raw = fs.readFileSync(lunoFile, "utf8");
            const parsed = JSON.parse(raw);
            if (parsed?.id) {
              registerApprovedPath(dirPath);
              found.push({
                folderPath: dirPath,
                folderName: path.basename(dirPath),
                manifest: parsed,
              });
              return;
            }
          } catch {}
        }

        // Check subdirectories (1 level deep)
        const entries = fs.readdirSync(dirPath, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules") {
            const sub = path.join(dirPath, entry.name);
            const subLuno = path.join(sub, ".luno", "workspace.json");
            if (fs.existsSync(subLuno)) {
              try {
                const subRaw = fs.readFileSync(subLuno, "utf8");
                const subParsed = JSON.parse(subRaw);
                if (subParsed?.id) {
                  registerApprovedPath(sub);
                  found.push({
                    folderPath: sub,
                    folderName: entry.name,
                    manifest: subParsed,
                  });
                }
              } catch {}
            }
          }
        }
      } catch {
        // ignore
      }
    }

    // 1. Check recent workspaces and their parent directories
    const recents = getRecentWorkspacesList();
    for (const r of recents) {
      if (r?.folderPath) {
        checkDir(r.folderPath);
        const parent = path.dirname(r.folderPath);
        checkDir(parent);
      }
    }

    // 2. Check current saved workspace and its parent directory
    const saved = getSavedWorkspaceData();
    if (saved?.folderPath) {
      checkDir(saved.folderPath);
      const parent = path.dirname(saved.folderPath);
      checkDir(parent);
    }

    // 3. Check Documents and Documents/Luno
    try {
      const docs = app.getPath("documents");
      checkDir(path.join(docs, "Luno"));
      checkDir(path.join(docs, "Luno Notes"));
      checkDir(docs);
    } catch {}

    // 4. Check Desktop
    try {
      const desktop = app.getPath("desktop");
      checkDir(desktop);
    } catch {}

    return found;
  });

  ipcMain.handle("set-saved-workspace", (event, data) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    try {
      if (data?.folderPath) {
        if (!isAllowedWorkspaceRoot(data.folderPath)) {
          console.warn("Blocked setting unapproved or protected workspace root:", data.folderPath);
          return false;
        }
        saveWorkspaceData(data);
        if (win) {
          windowWorkspaceMap.set(win.id, data.folderPath);
          startWorkspaceWatcher(data.folderPath, win);
        }
      } else {
        if (win) {
          windowWorkspaceMap.set(win.id, null);
          stopWorkspaceWatcherForWindow(win.id);
        }
        let hasOtherWorkspace = false;
        for (const [id, ws] of windowWorkspaceMap.entries()) {
          if (id !== (win?.id ?? -1) && ws) {
            hasOtherWorkspace = true;
            break;
          }
        }
        if (!hasOtherWorkspace) {
          const recent = getRecentWorkspacesList();
          const toSave = {
            folderPath: null,
            folderName: null,
            recentWorkspaces: recent,
          };
          fs.writeFileSync(configPath, JSON.stringify(toSave, null, 2), "utf8");
        }
      }
      return true;
    } catch (err) {
      console.warn("Failed setting saved workspace:", err);
      return false;
    }
  });

  ipcMain.handle("read-workspace-tree", async (event, folderPath) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!folderPath || typeof folderPath !== "string" || !isAllowedWorkspaceRoot(folderPath)) {
      return { entries: [], folderPaths: [] };
    }
    try {
      await fs.promises.access(folderPath);
    } catch {
      return { entries: [], folderPaths: [] };
    }
    if (!verifiedDefaultFoldersSet.has(folderPath)) {
      verifiedDefaultFoldersSet.add(folderPath);
      ensureDefaultWorkspaceFolders(folderPath);
    }
    if (win) {
      windowWorkspaceMap.set(win.id, folderPath);
      startWorkspaceWatcher(folderPath, win);

      const prewarmed = prewarmedWorkspaceTreeMap.get(win.id);
      if (prewarmed) {
        prewarmedWorkspaceTreeMap.delete(win.id);
        const isMatchingPath =
          normalizeWorkspacePathKey(prewarmed.folderPath) === normalizeWorkspacePathKey(folderPath);
        const isFresh = Date.now() - prewarmed.startedAt < 10000;
        if (isMatchingPath && isFresh) {
          const cachedResult = await prewarmed.promise;
          if (cachedResult && Array.isArray(cachedResult.entries)) {
            return cachedResult;
          }
        }
      }
    }
    return await scanWorkspaceTree(folderPath);
  });

  ipcMain.handle("read-file-content", async (event, fullPath) => {
    try {
      if (fullPath && typeof fullPath === "string" && isPathAllowedForIpc(fullPath)) {
        const normalized = path.normalize(fullPath);
        if (fs.existsSync(normalized)) {
          return await fs.promises.readFile(normalized, "utf8");
        }
      } else if (fullPath) {
        console.warn("Blocked reading outside allowed workspace:", fullPath);
      }
    } catch (err) {
      console.warn("Failed reading file content:", fullPath, err);
    }
    return "";
  });

  ipcMain.handle("read-file-buffer", async (event, fullPath) => {
    try {
      if (!fullPath || typeof fullPath !== "string" || !isPathAllowedForIpc(fullPath)) {
        if (fullPath) console.warn("Blocked reading buffer outside allowed workspace:", fullPath);
        return null;
      }
      const normalized = path.normalize(fullPath);
      if (fs.existsSync(normalized)) {
        return await fs.promises.readFile(normalized);
      }
    } catch (err) {
      console.warn("Failed reading file buffer:", fullPath, err);
    }
    return null;
  });

  ipcMain.handle("read-file-base64", async (event, fullPath) => {
    try {
      if (!fullPath || typeof fullPath !== "string" || !isPathAllowedForIpc(fullPath)) {
        if (fullPath) console.warn("Blocked reading base64 outside allowed workspace:", fullPath);
        return "";
      }
      const normalized = path.normalize(fullPath);
      if (fs.existsSync(normalized)) {
        const buf = await fs.promises.readFile(normalized);
        return buf.toString("base64");
      }
    } catch (err) {
      console.warn("Failed reading file as base64:", fullPath, err);
    }
    return "";
  });

  ipcMain.handle("file-exists", (event, fullPath) => {
    try {
      if (fullPath && typeof fullPath === "string" && isPathAllowedForIpc(fullPath) && fs.existsSync(fullPath)) {
        return true;
      }
    } catch (err) {
      console.warn("Failed checking file existence:", fullPath, err);
    }
    return false;
  });

  ipcMain.handle("read-image-data-url", async (event, fullPath) => {
    try {
      if (!fullPath || typeof fullPath !== "string" || !isPathAllowedForIpc(fullPath)) {
        if (fullPath) console.warn("Blocked reading asset data URL outside allowed workspace:", fullPath);
        return "";
      }
      const normalized = path.normalize(fullPath);
      if (fs.existsSync(normalized)) {
        const ext = path.extname(normalized).toLowerCase();
        const mimeMap = {
          ".png": "image/png",
          ".jpg": "image/jpeg",
          ".jpeg": "image/jpeg",
          ".gif": "image/gif",
          ".webp": "image/webp",
          ".svg": "image/svg+xml",
          ".bmp": "image/bmp",
          ".ico": "image/x-icon",
          ".avif": "image/avif",
          ".tif": "image/tiff",
          ".tiff": "image/tiff",
          ".mp4": "video/mp4",
          ".m4v": "video/mp4",
          ".webm": "video/webm",
          ".mov": "video/quicktime",
          ".mkv": "video/x-matroska",
          ".avi": "video/x-msvideo",
          ".ogv": "video/ogg",
          ".mp3": "audio/mpeg",
          ".wav": "audio/wav",
          ".ogg": "audio/ogg",
          ".m4a": "audio/mp4",
          ".flac": "audio/flac",
          ".aac": "audio/aac",
          ".css": "text/css",
          ".js": "text/javascript",
          ".json": "application/json",
          ".txt": "text/plain",
          ".woff": "font/woff",
          ".woff2": "font/woff2",
          ".ttf": "font/ttf",
          ".otf": "font/otf",
        };
        const mimeType = mimeMap[ext] || "application/octet-stream";
        const buffer = await fs.promises.readFile(normalized);
        return `data:${mimeType};base64,${buffer.toString("base64")}`;
      }
    } catch (err) {
      console.warn("Failed reading image as data URL:", fullPath, err);
    }
    return "";
  });

  ipcMain.handle("write-file-content", async (event, arg1, arg2) => { const fullPath = typeof arg1 === "string" ? arg1 : arg1?.fullPath; const content = typeof arg1 === "string" ? arg2 : arg1?.content;
    try {
      if (!fullPath || typeof fullPath !== "string" || !isPathAllowedForIpc(fullPath)) {
        if (fullPath) console.warn("Blocked writing to unapproved or protected path:", fullPath);
        return false;
      }
      const normalizedPath = path.normalize(fullPath);
      const parentDir = path.dirname(normalizedPath);
      if (!fs.existsSync(parentDir)) {
        await fs.promises.mkdir(parentDir, { recursive: true });
      }
      await fs.promises.writeFile(normalizedPath, content || "", "utf8");
      return true;
    } catch (err) {
      console.warn("Failed writing file content:", fullPath, err);
      return false;
    }
  });

  ipcMain.handle("write-file-base64", async (event, data) => {
    const fullPath = data?.fullPath;
    try {
      const base64 = data?.base64 || data?.contentBase64;
      if (!fullPath || typeof fullPath !== "string" || !isPathAllowedForIpc(fullPath)) {
        console.warn("Blocked writing base64 to unapproved or protected path:", fullPath);
        return false;
      }
      if (!base64 || typeof base64 !== "string") {
        console.warn("write-file-base64: missing or invalid base64 data for:", fullPath);
        return false;
      }
      const normalizedPath = path.normalize(fullPath);
      const parentDir = path.dirname(normalizedPath);
      if (!fs.existsSync(parentDir)) {
        await fs.promises.mkdir(parentDir, { recursive: true });
      }
      const rawData = base64.includes(",") ? base64.split(",")[1] : base64;
      const buffer = Buffer.from(rawData, "base64");
      if (buffer.length === 0) {
        console.warn("write-file-base64: decoded buffer is empty for:", fullPath);
        return false;
      }
      await fs.promises.writeFile(normalizedPath, buffer);
      return true;
    } catch (err) {
      console.warn("Failed writing base64 file content:", fullPath, err);
      return false;
    }
  });

  ipcMain.handle("write-file-buffer", async (event, data) => {
    try {
      const fullPath = data?.fullPath;
      const arrayBuffer = data?.buffer;
      if (!fullPath || !arrayBuffer || !isPathAllowedForIpc(fullPath)) return false;
      const normalizedPath = path.normalize(fullPath);
      const parentDir = path.dirname(normalizedPath);
      if (!fs.existsSync(parentDir)) {
        await fs.promises.mkdir(parentDir, { recursive: true });
      }
      const buffer = Buffer.from(arrayBuffer);
      await fs.promises.writeFile(normalizedPath, buffer);
      return true;
    } catch (err) {
      console.warn("Failed writing buffer to file:", data?.fullPath, err);
      return false;
    }
  });

  ipcMain.handle("delete-file-or-folder", async (event, fullPath) => {
    try {
      if (fullPath && typeof fullPath === "string" && isPathAllowedForIpc(fullPath) && fs.existsSync(fullPath)) {
        await fs.promises.rm(fullPath, { recursive: true, force: true });
        return true;
      }
      if (fullPath && !isPathAllowedForIpc(fullPath)) {
        console.warn("Blocked deleting unapproved or protected path:", fullPath);
        return false;
      }
    } catch (err) {
      console.warn("Failed deleting file/folder:", fullPath, err);
      return false;
    }
    return false;
  });

  ipcMain.handle("read-directory-files", async (event, folderPath) => {
    try {
      if (
        folderPath &&
        typeof folderPath === "string" &&
        isPathAllowedForIpc(folderPath) &&
        fs.existsSync(folderPath)
      ) {
        const stat = await fs.promises.stat(folderPath);
        if (!stat.isDirectory()) return [];
        const files = await fs.promises.readdir(folderPath, { withFileTypes: true });
        return files
          .filter((f) => !(typeof f.isSymbolicLink === "function" && f.isSymbolicLink()))
          .map((f) => ({
            name: f.name,
            fullPath: path.join(folderPath, f.name),
            isDirectory: f.isDirectory(),
          }));
      } else if (folderPath && !isPathAllowedForIpc(folderPath)) {
        console.warn("Blocked reading directory files outside allowed workspace:", folderPath);
      }
    } catch (err) {
      console.warn("Failed reading directory files:", folderPath, err);
    }
    return [];
  });

  ipcMain.handle("create-workspace-folder", (event, { workspacePath, folderPath, folderName }) => {
    try {
      const cleanPath = (folderPath === "__opened_root__" ? "" : folderPath) || "";
      const targetDir = path.resolve(workspacePath, cleanPath, folderName || "Untitled");
      if (!isPathInsideRoot(targetDir, workspacePath) || !isPathAllowedForIpc(targetDir)) {
        console.warn("Blocked creating folder outside workspace:", targetDir);
        return false;
      }
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      return true;
    } catch (err) {
      console.warn("Failed creating workspace folder:", err);
      return false;
    }
  });

  ipcMain.handle("rename-file-or-folder", async (event, data) => {
    try {
      const src = data?.oldFullPath || data?.oldPath;
      const dst = data?.newFullPath || data?.newPath;
      if (src && dst && isPathAllowedForIpc(src) && isPathAllowedForIpc(dst) && fs.existsSync(src)) {
        const resolvedSrc = path.resolve(src);
        const resolvedDst = path.resolve(dst);
        if (resolvedSrc === resolvedDst) {
          return true;
        }
        // Prevent silently overwriting an existing file or folder.
        // Allow case-only renames on case-insensitive filesystems (Windows/macOS)
        // where resolvedDst points to the exact same inode as resolvedSrc.
        try {
          const [srcStat, dstStat] = await Promise.all([
            fs.promises.lstat(resolvedSrc, { bigint: true }),
            fs.promises.lstat(resolvedDst, { bigint: true }),
          ]);
          const isSameInode =
            srcStat.dev === dstStat.dev &&
            srcStat.ino === dstStat.ino &&
            srcStat.ino !== 0n;
          const isCaseOnlyRename =
            resolvedSrc.toLowerCase() === resolvedDst.toLowerCase() && isSameInode;
          if (!isCaseOnlyRename) {
            console.warn("Blocked renaming over existing target:", resolvedDst);
            return false;
          }
        } catch (statErr) {
          if (statErr?.code !== "ENOENT") {
            throw statErr;
          }
        }
        const parentDir = path.dirname(resolvedDst);
        if (!fs.existsSync(parentDir)) {
          await fs.promises.mkdir(parentDir, { recursive: true });
        }
        await fs.promises.rename(resolvedSrc, resolvedDst);
        return true;
      }
    } catch (err) {
      console.warn("Failed renaming file or folder:", data, err);
      return false;
    }
    return false;
  });

  ipcMain.handle("copy-file-or-folder", async (event, { sourceFullPath, targetFullPath }) => {
    try {
      if (isPathAllowedForIpc(sourceFullPath) && isPathAllowedForIpc(targetFullPath) && fs.existsSync(sourceFullPath)) {
        let finalTarget = targetFullPath;
        if (fs.existsSync(finalTarget)) {
          const parentDir = path.dirname(finalTarget);
          const stat = await fs.promises.stat(sourceFullPath);
          const isDir = stat.isDirectory();
          if (isDir) {
            const rawBase = path.basename(finalTarget);
            const rootBase = rawBase.replace(/-copy(-\d+)?$/, "");
            finalTarget = path.join(parentDir, `${rootBase}-copy`);
            let counter = 2;
            while (fs.existsSync(finalTarget)) {
              finalTarget = path.join(parentDir, `${rootBase}-copy-${counter}`);
              counter++;
            }
          } else {
            const ext = path.extname(finalTarget);
            const rawBase = path.basename(finalTarget, ext);
            const rootBase = rawBase.replace(/-copy(-\d+)?$/, "");
            finalTarget = path.join(parentDir, `${rootBase}-copy${ext}`);
            let counter = 2;
            while (fs.existsSync(finalTarget)) {
              finalTarget = path.join(parentDir, `${rootBase}-copy-${counter}${ext}`);
              counter++;
            }
          }
        }
        const parentDir = path.dirname(finalTarget);
        if (!fs.existsSync(parentDir)) {
          await fs.promises.mkdir(parentDir, { recursive: true });
        }
        await fs.promises.cp(sourceFullPath, finalTarget, { recursive: true });
        return true;
      }
    } catch (err) {
      console.warn("Failed copying file or folder:", sourceFullPath, targetFullPath, err);
      return false;
    }
    return false;
  });

  ipcMain.handle("select-workspace-dialog", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(win || undefined, {
      properties: ["openDirectory"],
      title: "Select Workspace Folder",
    });

    if (!result.canceled && result.filePaths.length > 0) {
      const folderPath = result.filePaths[0];
      registerApprovedPath(folderPath);
      const folderName = path.basename(folderPath);
      ensureDefaultWorkspaceFolders(folderPath);

      // Check if another window already has this workspace open
      const existingWin = findWindowWithWorkspace(folderPath);
      if (existingWin) {
        if (existingWin.isMinimized()) existingWin.restore();
        existingWin.focus();
        return { folderPath, folderName, openedInNewWindow: true, focusedExisting: true };
      }

      // Check if current window already has an open workspace
      const currentWs = win ? windowWorkspaceMap.get(win.id) : null;
      if (currentWs) {
        // Existing workspace was not closed -> Open in a NEW window!
        saveWorkspaceData({ folderPath, folderName });
        createWindow(folderPath);
        return { folderPath, folderName, openedInNewWindow: true };
      }

      // Current window has no workspace open (e.g. Launcher screen) -> Open in current window
      if (win) {
        windowWorkspaceMap.set(win.id, folderPath);
        startWorkspaceWatcher(folderPath, win);
      }
      const data = { folderPath, folderName, openedInNewWindow: false };
      saveWorkspaceData(data);
      return data;
    }
    return null;
  });

  ipcMain.handle("get-documents-path", () => {
    try {
      return app.getPath("documents");
    } catch {
      return "";
    }
  });

  ipcMain.handle("select-directory-dialog", async (event, title, defaultPath) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    let startPath = defaultPath;
    if (!startPath) {
      try {
        startPath = app.getPath("documents");
      } catch {}
    }
    const result = await dialog.showOpenDialog(win || undefined, {
      properties: ["openDirectory"],
      title: title || "Select Location",
      defaultPath: startPath || undefined,
    });
    if (!result.canceled && result.filePaths.length > 0) {
      registerApprovedPath(result.filePaths[0]);
      return result.filePaths[0];
    }
    return null;
  });

  ipcMain.handle("show-save-dialog", async (event, options) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showSaveDialog(win || undefined, {
      title: options?.title || "Save As",
      defaultPath: options?.defaultPath || "Untitled.md",
      filters: options?.filters || [
        { name: "Markdown Document (*.md)", extensions: ["md", "markdown"] },
        { name: "Plain Text Document (*.txt)", extensions: ["txt"] },
        { name: "HTML Document (*.html)", extensions: ["html", "htm"] },
        { name: "All Files (*.*)", extensions: ["*"] },
      ],
    });
    if (!result.canceled && result.filePath) {
      registerApprovedPath(result.filePath);
      return result.filePath;
    }
    return null;
  });

  ipcMain.handle("print-content", async (event, { html, title }) => {
    const callerWin = BrowserWindow.fromWebContents(event.sender);
    const tempFilePath = path.join(
      app.getPath("temp"),
      `luno_print_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.html`
    );

    let printWin = new BrowserWindow({
      show: false,
      title: title || "Print",
      parent: callerWin || undefined,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    printWin.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    printWin.webContents.on("will-navigate", (navEvent) => {
      navEvent.preventDefault();
    });

    try {
      await fs.promises.writeFile(tempFilePath, html, "utf-8");
      await printWin.loadFile(tempFilePath);

      // Brief delay to allow fonts and images to settle
      await new Promise((resolve) => setTimeout(resolve, 350));

      return await new Promise((resolve) => {
        printWin.webContents.print(
          {
            silent: false,
            printBackground: true,
          },
          (success, failureReason) => {
            try {
              printWin.close();
            } catch {}
            printWin = null;
            fs.promises.unlink(tempFilePath).catch(() => {});
            resolve({ success, failureReason });
          }
        );
      });
    } catch (err) {
      if (printWin) {
        try {
          printWin.close();
        } catch {}
      }
      fs.promises.unlink(tempFilePath).catch(() => {});
      return { success: false, error: err?.message || String(err) };
    }
  });

  ipcMain.handle("export-pdf", async (event, { html, title, defaultPath }) => {
    const callerWin = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showSaveDialog(callerWin || undefined, {
      title: "Export as PDF",
      defaultPath: defaultPath || "Untitled.pdf",
      filters: [
        { name: "PDF Document (*.pdf)", extensions: ["pdf"] },
        { name: "All Files (*.*)", extensions: ["*"] },
      ],
    });

    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }

    const targetPath = result.filePath;
    const tempFilePath = path.join(
      app.getPath("temp"),
      `luno_pdf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.html`
    );

    let printWin = new BrowserWindow({
      show: false,
      title: title || "Export PDF",
      parent: callerWin || undefined,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    printWin.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    printWin.webContents.on("will-navigate", (navEvent) => {
      navEvent.preventDefault();
    });

    try {
      await fs.promises.writeFile(tempFilePath, html, "utf-8");
      await printWin.loadFile(tempFilePath);

      // Wait for web fonts, images, and resources to be fully loaded and rendered
      try {
        await printWin.webContents.executeJavaScript(`
          (async () => {
            const waitFonts = async () => {
              if (!document.fonts) return;
              try {
                const bodyFont = getComputedStyle(document.body).fontFamily || "";
                const sample = ("กขค ABC abc 123 " + (document.body.innerText || "").slice(0, 600)).trim();
                const families = bodyFont
                  .split(",")
                  .map((s) => s.trim())
                  .filter((s) => s && !/^(sans-serif|serif|monospace|cursive|fantasy|system-ui|ui-monospace|-apple-system|BlinkMacSystemFont)$/i.test(s));
                const loads = [];
                for (const fam of families) {
                  for (const weight of ["400", "600", "700"]) {
                    loads.push(document.fonts.load(weight + " 16px " + fam, sample).catch(() => {}));
                  }
                }
                if (loads.length > 0) {
                  await Promise.all(loads);
                }
              } catch {}
              await document.fonts.ready;
            };

            await Promise.race([
              Promise.all([
                waitFonts(),
                Promise.all(
                  Array.from(document.images).map((img) => {
                    img.loading = "eager";
                    img.decoding = "sync";
                    if (img.complete) {
                      return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
                    }
                    return new Promise((resolve) => {
                      img.onload = () => {
                        if (img.decode) img.decode().catch(() => {}).then(resolve);
                        else resolve();
                      };
                      img.onerror = resolve;
                    });
                  })
                )
              ]),
              new Promise((r) => setTimeout(r, 6000))
            ]);
          })()
        `);
      } catch (resourceErr) {
        console.warn("PDF export resource wait warning:", resourceErr);
      }

      // Brief delay to allow rendering and images to settle
      await new Promise((resolve) => setTimeout(resolve, 350));

      const pdfBuffer = await printWin.webContents.printToPDF({
        printBackground: true,
        pageSize: "A4",
        margins: {
          top: 0.4,
          bottom: 0.4,
          left: 0.4,
          right: 0.4,
        },
      });

      await fs.promises.writeFile(targetPath, pdfBuffer);
      return { success: true, filePath: targetPath };
    } catch (err) {
      return { success: false, error: err?.message || String(err) };
    } finally {
      if (printWin) {
        try {
          printWin.close();
        } catch {}
      }
      fs.promises.unlink(tempFilePath).catch(() => {});
    }
  });

  ipcMain.handle("create-new-workspace", async (event, { parentPath, workspaceName, welcomeContent }) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    try {
      if (!parentPath || !workspaceName || typeof parentPath !== "string" || typeof workspaceName !== "string") return null;
      const cleanName = path.basename(workspaceName.trim());
      if (!cleanName || cleanName === "." || cleanName === "..") return null;
      if (!isAllowedWorkspaceRoot(parentPath)) {
        console.warn("Blocked creating workspace in unapproved parent directory:", parentPath);
        return null;
      }
      const targetPath = path.join(parentPath, cleanName);
      if (!isPathInsideRoot(targetPath, parentPath) || isCriticalSystemPath(targetPath)) {
        console.warn("Blocked creating workspace at invalid target path:", targetPath);
        return null;
      }
      if (!fs.existsSync(targetPath)) {
        fs.mkdirSync(targetPath, { recursive: true });
      }
      registerApprovedPath(targetPath);
      ensureDefaultWorkspaceFolders(targetPath);

      if (welcomeContent && typeof welcomeContent === "string") {
        const welcomeFilePath = path.join(targetPath, "Welcome.md");
        if (!fs.existsSync(welcomeFilePath)) {
          fs.writeFileSync(welcomeFilePath, welcomeContent, "utf8");
        }
      }

      const folderName = cleanName;
      const currentWs = win ? windowWorkspaceMap.get(win.id) : null;

      if (currentWs) {
        // Existing workspace was not closed -> Open new workspace in a NEW window!
        saveWorkspaceData({ folderPath: targetPath, folderName });
        createWindow(targetPath);
        return { folderPath: targetPath, folderName, openedInNewWindow: true };
      }

      if (win) {
        windowWorkspaceMap.set(win.id, targetPath);
        startWorkspaceWatcher(targetPath, win);
      }
      const data = { folderPath: targetPath, folderName, openedInNewWindow: false };
      saveWorkspaceData(data);
      return data;
    } catch (err) {
      console.warn("Failed creating new workspace:", err);
      return null;
    }
  });

  ipcMain.handle("open-workspace-in-new-window", async (_event, folderPath) => {
    if (!folderPath || typeof folderPath !== "string" || !isAllowedWorkspaceRoot(folderPath) || !fs.existsSync(folderPath)) return false;
    ensureDefaultWorkspaceFolders(folderPath);
    const existingWin = findWindowWithWorkspace(folderPath);
    if (existingWin) {
      if (existingWin.isMinimized()) existingWin.restore();
      existingWin.focus();
      return true;
    }
    saveWorkspaceData({ folderPath, folderName: path.basename(folderPath) });
    createWindow(folderPath);
    return true;
  });

  ipcMain.handle("get-native-keyboard-language", async (event) => {
    const senderWin = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getFocusedWindow();
    if (systemFixLanguageManager && typeof systemFixLanguageManager.getKeyboardLanguage === "function") {
      try {
        const liveLang = await systemFixLanguageManager.getKeyboardLanguage(senderWin);
        if (liveLang === "th" || liveLang === "en") {
          currentNativeKeyboardLang = liveLang;
          return liveLang;
        }
      } catch {
        /* fallback to cached currentNativeKeyboardLang */
      }
    }
    return currentNativeKeyboardLang;
  });

  ipcMain.handle("switch-keyboard-layout", async (event, targetLang) => {
    if (targetLang !== "th" && targetLang !== "en") return false;
    if (!systemFixLanguageManager) return false;
    const senderWin = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getFocusedWindow();
    const switched = await systemFixLanguageManager.switchKeyboardLayout(targetLang, senderWin);
    if (switched) {
      currentNativeKeyboardLang = targetLang;
      if (senderWin && !senderWin.isDestroyed()) {
        senderWin.webContents.send("native-keyboard-language-changed", targetLang);
      }
    }
    return switched;
  });

  const defaultFixLanguageStatus = () => ({
    enabled: false,
    registered: false,
    shortcut: "CommandOrControl+Shift+L",
    platform: process.platform,
    backgroundHelperSupported: false,
    backgroundHelperEnabled: false,
    backgroundHelperRunning: false,
    backgroundHelperAutoStart: false,
    switchKeyboardLayout: false,
    mode: "disabled",
  });

  ipcMain.handle("configure-global-fix-language", async (_event, config) => {
    if (config && (config.language === "th" || config.language === "en")) {
      currentAppLanguage = config.language;
    }
    if (!systemFixLanguageManager) return defaultFixLanguageStatus();
    return await systemFixLanguageManager.configure(config);
  });

  ipcMain.handle("get-global-fix-language-status", async () => {
    if (!systemFixLanguageManager) return defaultFixLanguageStatus();
    return await systemFixLanguageManager.getStatus();
  });

  ipcMain.handle("restart-global-fix-language-helper", async () => {
    if (!systemFixLanguageManager) return defaultFixLanguageStatus();
    return await systemFixLanguageManager.restartBackgroundHelper();
  });

  try { ipcMain.removeHandler("read-clipboard-text"); } catch {}
  ipcMain.handle("read-clipboard-text", async () => {
    try {
      const text = clipboard.readText();
      if (text && text.trim()) return text;
      const bookmark = clipboard.readBookmark();
      if (bookmark?.url) return bookmark.url.trim();
      const html = clipboard.readHTML();
      if (html) {
        const clean = html.replace(/<[^>]+>/g, "").trim();
        if (clean) return clean;
      }
      return "";
    } catch (e) {
      console.warn("read-clipboard-text error:", e);
      return "";
    }
  });

  try { ipcMain.removeHandler("read-clipboard-html"); } catch {}
  ipcMain.handle("read-clipboard-html", async () => {
    try {
      return clipboard.readHTML() || "";
    } catch (e) {
      console.warn("read-clipboard-html error:", e);
      return "";
    }
  });

  try { ipcMain.removeHandler("write-clipboard-text"); } catch {}
  ipcMain.handle("write-clipboard-text", async (_event, text) => {
    try {
      clipboard.writeText(text || "");
      return true;
    } catch (e) {
      console.warn("write-clipboard-text error:", e);
      return false;
    }
  });

  try { ipcMain.removeHandler("write-clipboard-image"); } catch {}
  ipcMain.handle("write-clipboard-image", async (_event, dataUrl) => {
    try {
      if (!dataUrl || typeof dataUrl !== "string") return false;
      const trimmedDataUrl = dataUrl.trim();
      if (!/^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+$/i.test(trimmedDataUrl)) {
        console.warn("write-clipboard-image: rejected invalid image dataUrl format");
        return false;
      }
      const img = nativeImage.createFromDataURL(trimmedDataUrl);
      if (!img.isEmpty()) {
        clipboard.write({
          image: img,
          html: `<img src="${trimmedDataUrl}" alt="QR Code" />`,
        });
        return true;
      }
      return false;
    } catch (e) {
      console.warn("write-clipboard-image error:", e);
      return false;
    }
  });

  ipcMain.handle("get-app-version", () => {
    return app.getVersion();
  });

  ipcMain.handle("check-for-updates", async () => {
    if (activeUpdateCheckPromise) {
      return activeUpdateCheckPromise;
    }

    activeUpdateCheckPromise = (async () => {
      const curVersion = app.getVersion();
      const updater = getAutoUpdater();
      if (!app.isPackaged) {
        if (process.env.NODE_ENV === "development" && updater) {
          isCheckingForUpdatesInIpc = true;
          try {
            const result = await updater.checkForUpdates();
            const remoteVersion = result?.updateInfo?.version;
            const isNewer = isNewerVersion(remoteVersion, curVersion);
            return {
              success: true,
              isDev: true,
              isUpdateAvailable: isNewer,
              updateInfo: isNewer ? result?.updateInfo : null,
              currentVersion: curVersion,
            };
          } catch {
            return {
              success: true,
              isDev: true,
              isUpdateAvailable: false,
              message: "Running in development mode",
              currentVersion: curVersion,
            };
          } finally {
            isCheckingForUpdatesInIpc = false;
          }
        }
        return {
          success: true,
          isDev: true,
          isUpdateAvailable: false,
          message: "Running in development mode",
          currentVersion: curVersion,
        };
      }

      isCheckingForUpdatesInIpc = true;
      fallbackUpdateInfo = null;
      let primaryErr = null;

      try {
        if (updater) {
          ensureAutoUpdaterFeedConfigured();
          const result = await updater.checkForUpdates();
          const remoteVersion = result?.updateInfo?.version;
          if (remoteVersion) {
            const isNewer = isNewerVersion(remoteVersion, curVersion);
            return {
              success: true,
              isUpdateAvailable: isNewer,
              updateInfo: isNewer ? result.updateInfo : null,
              currentVersion: curVersion,
            };
          }
        } else {
          primaryErr = new Error("Auto-updater module not available");
        }
      } catch (err) {
        primaryErr = err;
        console.warn("autoUpdater.checkForUpdates failed, trying GitHub fallback:", err?.message || err);
      } finally {
        isCheckingForUpdatesInIpc = false;
      }

      // Fallback: check GitHub latest.yml / Releases API directly so transient
      // electron-updater GitHubProvider failures (e.g. releases.atom/HTML redirect/net.request)
      // never break update detection.
      try {
        const fallback = await fetchLatestGitHubReleaseFallback(curVersion);
        if (fallback && fallback.version) {
          const isNewer = isNewerVersion(fallback.version, curVersion);
          if (isNewer) {
            fallbackUpdateInfo = fallback;
          }
          return {
            success: true,
            isUpdateAvailable: isNewer,
            updateInfo: isNewer ? fallback : null,
            currentVersion: curVersion,
          };
        }
      } catch (fallbackErr) {
        console.warn("GitHub release fallback check failed:", fallbackErr?.message || fallbackErr);
        const errMsg = primaryErr?.message || fallbackErr?.message || String(primaryErr || fallbackErr);
        return { success: false, error: errMsg, currentVersion: curVersion };
      }

      return {
        success: false,
        error: primaryErr?.message || "Failed to check for updates",
        currentVersion: curVersion,
      };
    })();

    try {
      return await activeUpdateCheckPromise;
    } finally {
      activeUpdateCheckPromise = null;
    }
  });

  ipcMain.handle("download-update", async () => {
    const openFallbackDownload = () => {
      const targetUrl = fallbackUpdateInfo?.downloadUrl || fallbackUpdateInfo?.releaseUrl;
      if (isAllowedGitHubUpdateUrl(targetUrl)) {
        shell.openExternal(targetUrl);
        return { success: true, openedExternally: true };
      }
      return null;
    };

    const updater = getAutoUpdater();
    if (!updater) {
      const opened = openFallbackDownload();
      if (opened) return opened;
      return { success: false, error: "Auto-updater module not available" };
    }
    try {
      await updater.downloadUpdate();
      return { success: true };
    } catch (err) {
      const msg = err?.message || String(err);
      // If update was discovered via fallback, prime autoUpdater once and retry download
      if (msg.includes("Please check update first") || fallbackUpdateInfo) {
        try {
          ensureAutoUpdaterFeedConfigured();
          isCheckingForUpdatesInIpc = true;
          try {
            await updater.checkForUpdates();
          } finally {
            isCheckingForUpdatesInIpc = false;
          }
          await updater.downloadUpdate();
          return { success: true };
        } catch (retryErr) {
          console.warn("downloadUpdate retry failed:", retryErr?.message || retryErr);
          const opened = openFallbackDownload();
          if (opened) return opened;
          return { success: false, error: retryErr?.message || String(retryErr) };
        }
      }
      console.warn("downloadUpdate error:", err);
      return { success: false, error: msg };
    }
  });

  ipcMain.handle("quit-and-install-update", () => {
    const updater = getAutoUpdater();
    if (!updater) return false;
    try {
      updater.quitAndInstall(false, true);
      return true;
    } catch (err) {
      console.warn("quitAndInstall error:", err);
      return false;
    }
  });
}

const GITHUB_UPDATE_OWNER = "phanuwatla";
const GITHUB_UPDATE_REPO = "luno-note";
const ALLOWED_GITHUB_UPDATE_HOSTS = new Set([
  "github.com",
  "api.github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "github-releases.githubusercontent.com",
]);

let isCheckingForUpdatesInIpc = false;
let activeUpdateCheckPromise = null;
let fallbackUpdateInfo = null;
let feedUrlConfigured = false;

function isAllowedGitHubUpdateUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && ALLOWED_GITHUB_UPDATE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function ensureAutoUpdaterFeedConfigured() {
  if (!autoUpdater || feedUrlConfigured) return;
  try {
    const curVer = app.getVersion ? app.getVersion() : "1.0.0";
    autoUpdater.requestHeaders = {
      ...(autoUpdater.requestHeaders || {}),
      "User-Agent": `Luno-Note/${curVer}`,
    };
    if (app.isPackaged) {
      const appUpdateYmlPath = path.join(process.resourcesPath || "", "app-update.yml");
      if (!fs.existsSync(appUpdateYmlPath)) {
        autoUpdater.setFeedURL({
          provider: "github",
          owner: GITHUB_UPDATE_OWNER,
          repo: GITHUB_UPDATE_REPO,
          releaseType: "release",
        });
      }
    }
    feedUrlConfigured = true;
  } catch (err) {
    console.warn("ensureAutoUpdaterFeedConfigured warning:", err);
  }
}

function fetchHttpsText(targetUrl, headers = {}, maxRedirects = 5, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    if (!isAllowedGitHubUpdateUrl(targetUrl)) {
      reject(new Error(`Blocked non-GitHub update URL: ${targetUrl}`));
      return;
    }
    const req = https.get(targetUrl, { headers, timeout: timeoutMs }, (res) => {
      const status = res.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
        res.resume();
        if (maxRedirects <= 0) {
          reject(new Error("Too many redirects while checking for updates"));
          return;
        }
        const nextUrl = new URL(res.headers.location, targetUrl).toString();
        fetchHttpsText(nextUrl, headers, maxRedirects - 1, timeoutMs).then(resolve, reject);
        return;
      }
      if (status < 200 || status >= 300) {
        res.resume();
        reject(new Error(`HTTP ${status} from ${targetUrl}`));
        return;
      }
      const chunks = [];
      let totalBytes = 0;
      const MAX_BYTES = 1024 * 1024;
      res.on("data", (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_BYTES) {
          req.destroy(new Error("Update metadata response too large"));
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        resolve(Buffer.concat(chunks).toString("utf8"));
      });
    });
    req.on("timeout", () => {
      req.destroy(new Error("ETIMEDOUT: Update check timed out"));
    });
    req.on("error", reject);
  });
}

function parseLatestYml(yamlText) {
  if (!yamlText || typeof yamlText !== "string") return null;
  const versionMatch = yamlText.match(/^version:\s*['"]?([^'"\r\n]+)['"]?/m);
  const pathMatch = yamlText.match(/^path:\s*['"]?([^'"\r\n]+)['"]?/m);
  const releaseDateMatch = yamlText.match(/^releaseDate:\s*['"]?([^'"\r\n]+)['"]?/m);
  const version = versionMatch?.[1]?.trim();
  if (!version) return null;
  return {
    version,
    path: pathMatch?.[1]?.trim() || "",
    releaseDate: releaseDateMatch?.[1]?.trim() || undefined,
  };
}

async function fetchLatestGitHubReleaseFallback(curVersion) {
  const userAgent = `Luno-Note/${curVersion || "1.0.0"}`;
  const latestYmlUrl = `https://github.com/${GITHUB_UPDATE_OWNER}/${GITHUB_UPDATE_REPO}/releases/latest/download/latest.yml`;
  let lastError = null;

  // Strategy 1: Direct latest.yml download (not subject to GitHub REST API rate limits)
  try {
    const yamlText = await fetchHttpsText(latestYmlUrl, {
      "User-Agent": userAgent,
      Accept: "text/yaml, text/plain, */*",
    });
    const parsed = parseLatestYml(yamlText);
    if (parsed && parsed.version) {
      const tag = parsed.version.startsWith("v") ? parsed.version : `v${parsed.version}`;
      const releaseUrl = `https://github.com/${GITHUB_UPDATE_OWNER}/${GITHUB_UPDATE_REPO}/releases/tag/${tag}`;
      const downloadUrl = parsed.path
        ? `https://github.com/${GITHUB_UPDATE_OWNER}/${GITHUB_UPDATE_REPO}/releases/download/${tag}/${encodeURIComponent(parsed.path)}`
        : releaseUrl;
      return {
        version: parsed.version,
        releaseDate: parsed.releaseDate,
        releaseUrl,
        downloadUrl,
        isFallback: true,
      };
    }
  } catch (err) {
    lastError = err;
  }

  // Strategy 2: Official GitHub Releases REST API
  const apiUrl = `https://api.github.com/repos/${GITHUB_UPDATE_OWNER}/${GITHUB_UPDATE_REPO}/releases/latest`;
  try {
    const jsonText = await fetchHttpsText(apiUrl, {
      "User-Agent": userAgent,
      Accept: "application/vnd.github+json",
    });
    const data = JSON.parse(jsonText);
    const rawTag = data?.tag_name || data?.name;
    if (rawTag) {
      const cleanVersion = String(rawTag).replace(/^v/i, "").trim();
      const exeAsset = Array.isArray(data?.assets)
        ? data.assets.find((a) => typeof a?.name === "string" && a.name.toLowerCase().endsWith(".exe"))
        : null;
      return {
        version: cleanVersion,
        releaseDate: data?.published_at || data?.created_at,
        releaseNotes: typeof data?.body === "string" ? data.body : undefined,
        releaseUrl: data?.html_url || `https://github.com/${GITHUB_UPDATE_OWNER}/${GITHUB_UPDATE_REPO}/releases/latest`,
        downloadUrl: exeAsset?.browser_download_url || data?.html_url,
        isFallback: true,
      };
    }
  } catch (err) {
    lastError = err;
  }

  throw lastError || new Error("Unable to fetch latest release metadata from GitHub");
}

function isNewerVersion(remoteVersion, currentVersion) {
  if (!remoteVersion || !currentVersion) return false;
  const clean = (v) => String(v).replace(/^v/i, "").trim();
  const vRemote = clean(remoteVersion);
  const vCurrent = clean(currentVersion);
  if (!vRemote || !vCurrent || vRemote === vCurrent) return false;

  const remoteParts = vRemote.split(/[-+]/)[0].split(".").map((p) => parseInt(p, 10) || 0);
  const currentParts = vCurrent.split(/[-+]/)[0].split(".").map((p) => parseInt(p, 10) || 0);

  const maxLen = Math.max(remoteParts.length, currentParts.length);
  for (let i = 0; i < maxLen; i++) {
    const r = remoteParts[i] ?? 0;
    const c = currentParts[i] ?? 0;
    if (r > c) return true;
    if (r < c) return false;
  }
  return false;
}

function sendUpdateStatusToWindows(channel, payload) {
  BrowserWindow.getAllWindows().forEach((win) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  });
}

function bindAutoUpdaterEvents(updater) {
  if (!updater) return;
  try {
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = true;

    updater.on("checking-for-update", () => {
      sendUpdateStatusToWindows("update-checking");
    });

    updater.on("update-available", (info) => {
      if (isCheckingForUpdatesInIpc) return;
      const curVersion = app.getVersion();
      if (!isNewerVersion(info?.version, curVersion)) {
        sendUpdateStatusToWindows("update-not-available", {
          version: info?.version,
          currentVersion: curVersion,
        });
        return;
      }
      sendUpdateStatusToWindows("update-available", {
        version: info?.version,
        releaseDate: info?.releaseDate,
        releaseNotes: info?.releaseNotes,
        files: info?.files,
      });
    });

    updater.on("update-not-available", (info) => {
      if (isCheckingForUpdatesInIpc) return;
      sendUpdateStatusToWindows("update-not-available", {
        version: info?.version,
        currentVersion: app.getVersion(),
      });
    });

    updater.on("error", (err) => {
      console.warn("autoUpdater error event:", err);
      if (isCheckingForUpdatesInIpc) return;
      sendUpdateStatusToWindows("update-error", {
        message: err?.message || String(err),
      });
    });

    updater.on("download-progress", (progressObj) => {
      sendUpdateStatusToWindows("update-download-progress", {
        percent: Math.round(progressObj?.percent || 0),
        bytesPerSecond: progressObj?.bytesPerSecond || 0,
        transferred: progressObj?.transferred || 0,
        total: progressObj?.total || 0,
      });
    });

    updater.on("update-downloaded", (info) => {
      sendUpdateStatusToWindows("update-downloaded", {
        version: info?.version,
        releaseNotes: info?.releaseNotes,
      });
    });
  } catch (updaterErr) {
    console.warn("Error initializing autoUpdater events:", updaterErr);
  }
}

let currentNativeKeyboardLang = "en";
try {
  if (app.getLocale && app.getLocale().toLowerCase().startsWith("th")) {
    currentNativeKeyboardLang = "th";
  }
} catch {}
let isAppQuitting = false;
let systemFixLanguageManager = null;

app.whenReady().then(() => {
  if (process.platform === "win32" && typeof app.setAppUserModelId === "function") {
    try {
      // Use a distinct AppUserModelId in dev mode so Windows Taskbar displays the live
      // `electron/icon.ico` instead of borrowing the icon from an older installed shortcut.
      app.setAppUserModelId(app.isPackaged ? "com.luno.note" : "com.luno.note.dev");
    } catch {
      /* ignore app user model id errors */
    }
  }

  const sourceHelperExe = app.isPackaged
    ? path.join(process.resourcesPath, "LunoFixLang.exe")
    : path.join(__dirname, "bin", "LunoFixLang.exe");

  systemFixLanguageManager = createSystemFixLanguageManager({
    BrowserWindow,
    webContents,
    globalShortcut,
    clipboard,
    Notification,
    getAppIcon: getNativeAppIcon,
    userDataPath: app.getPath("userData"),
    sourceExePath: sourceHelperExe,
    lunoAppPath: app.isPackaged ? process.execPath : "",
    lunoPid: process.pid,
    onKeyboardLanguageChanged: (lang, targetWin) => {
      if (lang !== "th" && lang !== "en") return;
      currentNativeKeyboardLang = lang;
      if (targetWin && !targetWin.isDestroyed()) {
        targetWin.webContents.send("native-keyboard-language-changed", lang);
        return;
      }
      BrowserWindow.getAllWindows().forEach((w) => {
        if (!w.isDestroyed()) {
          w.webContents.send("native-keyboard-language-changed", lang);
        }
      });
    },
  });
  try {
    const assetMimeTypes = {
      ".mp4": "video/mp4",
      ".m4v": "video/mp4",
      ".mov": "video/quicktime",
      ".webm": "video/webm",
      ".mkv": "video/x-matroska",
      ".avi": "video/x-msvideo",
      ".ogv": "video/ogg",
      ".mp3": "audio/mpeg",
      ".wav": "audio/wav",
      ".ogg": "audio/ogg",
      ".opus": "audio/ogg",
      ".m4a": "audio/mp4",
      ".aac": "audio/aac",
      ".flac": "audio/flac",
      ".pdf": "application/pdf",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".webp": "image/webp",
      ".svg": "image/svg+xml",
    };

    const createNodeFileWebStream = (filePath, start, end) => {
      const stream = fs.createReadStream(filePath, { start, end });
      return new ReadableStream({
        start(controller) {
          stream.on("data", (chunk) => {
            try {
              controller.enqueue(chunk);
            } catch {
              stream.destroy();
            }
          });
          stream.on("end", () => {
            try {
              controller.close();
            } catch {}
          });
          stream.on("error", (streamErr) => {
            try {
              controller.error(streamErr);
            } catch {}
          });
        },
        cancel() {
          stream.destroy();
        },
      });
    };

    protocol.handle("luno-asset", async (request) => {
      try {
        let rawPath = request.url.replace(/^luno-asset:\/\//i, "");
        if (/^local\//i.test(rawPath)) {
          rawPath = rawPath.slice("local".length);
        }
        let decodedPath = decodeURIComponent(rawPath);
        if (/^\/[a-zA-Z]:[\\/]/.test(decodedPath)) {
          decodedPath = decodedPath.slice(1);
        } else if (process.platform === "win32" && /^[a-zA-Z]\/.+/.test(decodedPath)) {
          // Recover Windows drive letters if Chromium normalized a triple-slash standard URL into `c/...`
          decodedPath = `${decodedPath[0].toUpperCase()}:${decodedPath.slice(1)}`;
        }
        if (!isPathAllowedForIpc(decodedPath)) {
          console.warn("Blocked luno-asset access outside workspace:", decodedPath);
          return new Response("Forbidden", { status: 403 });
        }
        const normPath = path.normalize(decodedPath);
        let stat;
        try {
          stat = await fs.promises.stat(normPath);
        } catch {
          return new Response("Not Found", { status: 404 });
        }
        if (!stat.isFile()) {
          return new Response("Not Found", { status: 404 });
        }

        const totalSize = stat.size;
        const ext = path.extname(normPath).toLowerCase();
        const contentType = assetMimeTypes[ext] || "application/octet-stream";
        const rangeHeader = request.headers.get("range");

        if (rangeHeader) {
          const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
          if (!match) {
            return new Response("Range Not Satisfiable", {
              status: 416,
              headers: { "Content-Range": `bytes */${totalSize}` },
            });
          }
          let start = match[1] ? Number.parseInt(match[1], 10) : 0;
          let end = match[2] ? Number.parseInt(match[2], 10) : totalSize - 1;
          if (!match[1] && match[2]) {
            const suffixLen = Number.parseInt(match[2], 10);
            start = Math.max(0, totalSize - suffixLen);
            end = totalSize - 1;
          }
          if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
            return new Response("Range Not Satisfiable", {
              status: 416,
              headers: { "Content-Range": `bytes */${totalSize}` },
            });
          }
          end = Math.min(end, totalSize - 1);
          const chunkSize = end - start + 1;
          return new Response(createNodeFileWebStream(normPath, start, end), {
            status: 206,
            headers: {
              "Content-Type": contentType,
              "Content-Length": String(chunkSize),
              "Content-Range": `bytes ${start}-${end}/${totalSize}`,
              "Accept-Ranges": "bytes",
            },
          });
        }

        if (totalSize === 0) {
          return new Response(new Uint8Array(0), {
            status: 200,
            headers: {
              "Content-Type": contentType,
              "Content-Length": "0",
              "Accept-Ranges": "bytes",
            },
          });
        }

        return new Response(createNodeFileWebStream(normPath, 0, totalSize - 1), {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "Content-Length": String(totalSize),
            "Accept-Ranges": "bytes",
          },
        });
      } catch (err) {
        console.warn("Failed resolving luno-asset URL:", request.url, err);
        return new Response("Not Found", { status: 404 });
      }
    });
  } catch (err) {
    console.warn("Failed registering luno-asset protocol handler:", err);
  }

  if (app.setAboutPanelOptions) {
    try {
      app.setAboutPanelOptions({
        applicationName: "Luno Note",
        applicationVersion: app.getVersion ? app.getVersion() : "1.6.5",
        copyright: "Copyright © 2026 phanuwatla",
        authors: ["phanuwatla"],
        website: "https://github.com/phanuwatla",
      });
    } catch {
      /* ignore */
    }
  }

  app.on("browser-window-created", (event, window) => {
    try {
      window.setIcon(getNativeAppIcon());
    } catch {
      /* ignore */
    }
    systemFixLanguageManager?.attachWindowMessageHook(window);
  });

  const canvasWebviewIds = new Set();
  const pendingWebviewCanvasFlags = new Map();

  const buildCleanChromeUserAgent = (rawUa) => {
    const fallback =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";
    if (!rawUa || typeof rawUa !== "string") return fallback;
    const cleaned = rawUa
      .replace(/Electron\/\S+\s?/gi, "")
      .replace(/luno[- ]?notes?\/\S+\s?/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    return cleaned || fallback;
  };

  const AUTH_REDIRECT_QUERY_KEYS = [
    "continue",
    "followup",
    "redirect_uri",
    "return_to",
    "next",
  ];

  const isSensitiveHostOrPath = (host, pathname) =>
    host === "aistudio.google.com" ||
    host === "makersuite.google.com" ||
    host === "console.cloud.google.com" ||
    host === "console.developers.google.com" ||
    (host.endsWith(".google.com") && pathname.includes("/app/apikey")) ||
    host === "platform.openai.com" ||
    host === "console.anthropic.com" ||
    host === "console.groq.com" ||
    host === "openrouter.ai" ||
    (host === "huggingface.co" && pathname.includes("/settings/tokens"));

  const isSensitiveWebUrl = (rawUrl, depth = 0) => {
    if (!rawUrl || typeof rawUrl !== "string" || depth > 2) return false;
    try {
      const trimmed = rawUrl.trim();
      if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return false;
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      const pathname = parsed.pathname.toLowerCase();
      if (isSensitiveHostOrPath(host, pathname)) {
        return true;
      }
      if (
        host === "accounts.google.com" ||
        (host.endsWith(".google.com") &&
          (pathname.includes("/o/oauth2/") || pathname.includes("/gsi/")))
      ) {
        for (const key of AUTH_REDIRECT_QUERY_KEYS) {
          const target = parsed.searchParams.get(key);
          if (target && isSensitiveWebUrl(target, depth + 1)) {
            return true;
          }
        }
      }
      return false;
    } catch {
      return false;
    }
  };

  const isGoogleAuthPopupUrl = (rawUrl) => {
    if (!rawUrl || typeof rawUrl !== "string") return false;
    try {
      const trimmed = rawUrl.trim();
      if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return false;
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      const pathname = parsed.pathname.toLowerCase();
      if (host === "accounts.google.com") {
        return true;
      }
      return (
        host.endsWith(".google.com") &&
        (pathname.includes("/o/oauth2/") ||
          pathname.includes("/gsi/") ||
          pathname.includes("/servicelogin") ||
          pathname.includes("/accountchooser"))
      );
    } catch {
      return false;
    }
  };

  // Configure the Luno Browser webview partition with Electron's clean Chromium User-Agent
  // (removing Electron/app tokens, matching createWindow) without forging browser brand headers.
  try {
    const webViewerSession = session.fromPartition("persist:luno_webviewer");
    const cleanWebViewerUa = buildCleanChromeUserAgent(
      webViewerSession.getUserAgent() || app.userAgentFallback
    );
    webViewerSession.setUserAgent(cleanWebViewerUa);
  } catch (sessionErr) {
    console.warn("Could not configure webviewer session user agent:", sessionErr);
  }

  app.on("web-contents-created", (event, contents) => {
    try {
      const ua = contents.userAgent;
      if (ua) {
        contents.setUserAgent(buildCleanChromeUserAgent(ua));
      }
    } catch {
      /* ignore */
    }

    contents.on("will-attach-webview", (_waEvent, webPreferences, params) => {
      delete webPreferences.preload;
      delete webPreferences.preloadURL;
      webPreferences.nodeIntegration = false;
      webPreferences.nodeIntegrationInWorker = false;
      webPreferences.nodeIntegrationInSubFrames = false;
      webPreferences.contextIsolation = true;
      webPreferences.allowRunningInsecureContent = false;
      webPreferences.plugins = true;

      const queue = pendingWebviewCanvasFlags.get(contents.id) || [];
      queue.push(
        Boolean(
          params &&
            typeof params.webpreferences === "string" &&
            params.webpreferences.includes("lunoCanvasPreview=1")
        )
      );
      pendingWebviewCanvasFlags.set(contents.id, queue);
    });

    contents.on("did-attach-webview", (_daEvent, guestContents) => {
      const queue = pendingWebviewCanvasFlags.get(contents.id);
      const isCanvasWebview = queue && queue.length > 0 ? Boolean(queue.shift()) : false;
      if (queue && queue.length === 0) {
        pendingWebviewCanvasFlags.delete(contents.id);
      }
      if (!guestContents) return;
      if (isCanvasWebview) {
        canvasWebviewIds.add(guestContents.id);
        guestContents.once("destroyed", () => {
          canvasWebviewIds.delete(guestContents.id);
        });
      } else {
        try {
          guestContents.setZoomFactor(0.9);
        } catch {}
      }
    });

    if (contents.getType() === "webview") {
      systemFixLanguageManager?.attachWebViewShortcut(contents);

      contents.on("context-menu", (_ctxEvent, params) => {
        try {
          if (!params || !params.isEditable) return;
          const labels = WEBVIEW_TEXT_MENU_LABELS[currentAppLanguage] || WEBVIEW_TEXT_MENU_LABELS.en;
          const editFlags = params.editFlags || {};
          const template = [];

          if (params.misspelledWord && Array.isArray(params.dictionarySuggestions) && params.dictionarySuggestions.length > 0) {
            for (const suggestion of params.dictionarySuggestions.slice(0, 5)) {
              template.push({
                label: suggestion,
                click: () => {
                  if (!contents.isDestroyed()) {
                    contents.replaceMisspelling(suggestion);
                  }
                },
              });
            }
            template.push({
              label: labels.addToDictionary,
              click: () => {
                if (!contents.isDestroyed()) {
                  contents.session.addWordToSpellCheckerDictionary(params.misspelledWord);
                }
              },
            });
            template.push({ type: "separator" });
          }

          template.push(
            {
              label: labels.cut,
              accelerator: "CmdOrCtrl+X",
              enabled: Boolean(editFlags.canCut),
              click: () => {
                if (!contents.isDestroyed()) contents.cut();
              },
            },
            {
              label: labels.copy,
              accelerator: "CmdOrCtrl+C",
              enabled: Boolean(editFlags.canCopy),
              click: () => {
                if (!contents.isDestroyed()) contents.copy();
              },
            },
            {
              label: labels.paste,
              accelerator: "CmdOrCtrl+V",
              enabled: Boolean(editFlags.canPaste),
              click: () => {
                if (!contents.isDestroyed()) contents.paste();
              },
            },
            { type: "separator" },
            {
              label: labels.selectAll,
              accelerator: "CmdOrCtrl+A",
              enabled: Boolean(editFlags.canSelectAll),
              click: () => {
                if (!contents.isDestroyed()) contents.selectAll();
              },
            }
          );

          const menu = Menu.buildFromTemplate(template);
          const hostWin =
            (contents.hostWebContents && BrowserWindow.fromWebContents(contents.hostWebContents)) ||
            BrowserWindow.getFocusedWindow();
          menu.popup({ window: hostWin || undefined });
        } catch {
          /* ignore webview context menu errors */
        }
      });

      contents.on("will-navigate", (event, targetUrl) => {
        try {
          if (!targetUrl || typeof targetUrl !== "string") {
            event.preventDefault();
            return;
          }
          const lowerUrl = targetUrl.trim().toLowerCase();
          if (lowerUrl.startsWith("javascript:") || lowerUrl.startsWith("vbscript:")) {
            event.preventDefault();
            return;
          }
          if (lowerUrl.startsWith("file:")) {
            let localPath = "";
            try {
              localPath = url.fileURLToPath(targetUrl);
            } catch {
              localPath = decodeURIComponent(targetUrl.replace(/^file:\/\/\/?/i, ""));
            }
            if (!localPath || !isPathAllowedForIpc(localPath)) {
              console.warn("Blocked webview navigation to unauthorized local file:", targetUrl);
              event.preventDefault();
              return;
            }
          }
          if (isSensitiveWebUrl(targetUrl)) {
            event.preventDefault();
            shell.openExternal(targetUrl);
          }
        } catch {
          /* ignore */
        }
      });

      contents.on("did-start-navigation", () => {
        if (canvasWebviewIds.has(contents.id)) return;
        try {
          contents.setZoomFactor(0.9);
        } catch {}
      });

      contents.on("did-navigate", () => {
        if (canvasWebviewIds.has(contents.id)) return;
        try {
          contents.setZoomFactor(0.9);
        } catch {}
      });

      contents.on("did-frame-finish-load", () => {
        if (canvasWebviewIds.has(contents.id)) return;
        try {
          contents.setZoomFactor(0.9);
        } catch {}
      });

      contents.on("dom-ready", () => {
        if (canvasWebviewIds.has(contents.id)) return;
        try {
          contents.setZoomFactor(0.9);
        } catch {}
      });

      contents.setWindowOpenHandler(({ url: targetUrl }) => {
        try {
          if (targetUrl && (targetUrl.startsWith("http://") || targetUrl.startsWith("https://"))) {
            if (isSensitiveWebUrl(targetUrl)) {
              shell.openExternal(targetUrl);
              return { action: "deny" };
            }
            if (isGoogleAuthPopupUrl(targetUrl)) {
              return {
                action: "allow",
                overrideBrowserWindowOptions: {
                  width: 520,
                  height: 680,
                  autoHideMenuBar: true,
                  icon: getAppIconPath(),
                  webPreferences: {
                    nodeIntegration: false,
                    contextIsolation: true,
                    sandbox: true,
                    partition: "persist:luno_webviewer",
                  },
                },
              };
            }
            contents.loadURL(targetUrl);
          }
        } catch {
          /* ignore */
        }
        return { action: "deny" };
      });

      contents.on("did-create-window", (childWindow) => {
        try {
          const childContents = childWindow.webContents;
          childContents.setUserAgent(buildCleanChromeUserAgent(childContents.userAgent));

          childContents.on("will-navigate", (navEvent, targetUrl) => {
            try {
              const lowerUrl = String(targetUrl || "").trim().toLowerCase();
              if (
                !lowerUrl ||
                lowerUrl.startsWith("javascript:") ||
                lowerUrl.startsWith("vbscript:") ||
                lowerUrl.startsWith("file:")
              ) {
                navEvent.preventDefault();
                return;
              }
              if (isSensitiveWebUrl(targetUrl)) {
                navEvent.preventDefault();
                shell.openExternal(targetUrl);
                if (!childWindow.isDestroyed()) {
                  childWindow.close();
                }
              }
            } catch {
              navEvent.preventDefault();
            }
          });

          childContents.setWindowOpenHandler(({ url: popupUrl }) => {
            try {
              if (popupUrl && (popupUrl.startsWith("http://") || popupUrl.startsWith("https://"))) {
                if (isSensitiveWebUrl(popupUrl)) {
                  shell.openExternal(popupUrl);
                } else if (isGoogleAuthPopupUrl(popupUrl)) {
                  childContents.loadURL(popupUrl);
                }
              }
            } catch {
              /* ignore */
            }
            return { action: "deny" };
          });
        } catch {
          /* ignore */
        }
      });
    }
  });

  setupIpcHandlers();

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("before-quit", () => {
  isAppQuitting = true;
});

app.on("will-quit", () => {
  isAppQuitting = true;
  systemFixLanguageManager?.dispose();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
