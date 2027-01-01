const { contextBridge, ipcRenderer, webFrame, clipboard, nativeImage, webUtils } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  isElectron: true,
  minimize: () => ipcRenderer.send("window-minimize"),
  maximize: () => ipcRenderer.send("window-maximize"),
  setFullScreen: (flag) => ipcRenderer.send("window-set-fullscreen", flag),
  isFullScreen: () => ipcRenderer.invoke("window-is-fullscreen"),
  snapWindow: (boundsRatio) => ipcRenderer.send("window-snap", boundsRatio),
  close: () => ipcRenderer.send("window-close"),
  syncWindowAppearance: (payload) => ipcRenderer.send("sync-window-appearance", payload),
  notifyAppReady: () => ipcRenderer.send("app-ready-to-show"),
  isMaximized: () => ipcRenderer.invoke("window-is-maximized"),
  setZoomFactor: (factor) => {
    try {
      webFrame.setZoomFactor(factor);
    } catch (e) {
      console.warn("setZoomFactor failed", e);
    }
  },
  getZoomFactor: () => {
    try {
      return webFrame.getZoomFactor();
    } catch {
      return 1;
    }
  },
  resetZoom: () => {
    try {
      webFrame.setZoomFactor(1);
      webFrame.setZoomLevel(0);
    } catch (e) {
      console.warn("resetZoom failed", e);
    }
  },
  getSavedWorkspace: () => ipcRenderer.invoke("get-saved-workspace"),
  getRecentWorkspaces: () => ipcRenderer.invoke("get-recent-workspaces"),
  scanLocalWorkspaces: () => ipcRenderer.invoke("scan-local-workspaces"),
  setSavedWorkspace: (data) => ipcRenderer.invoke("set-saved-workspace", data),
  getDocumentsPath: () => ipcRenderer.invoke("get-documents-path"),
  selectWorkspaceDialog: () => ipcRenderer.invoke("select-workspace-dialog"),
  selectDirectoryDialog: (title, defaultPath) => ipcRenderer.invoke("select-directory-dialog", title, defaultPath),
  showSaveDialog: (options) => ipcRenderer.invoke("show-save-dialog", options),
  printContent: (options) => ipcRenderer.invoke("print-content", options),
  exportPdf: (options) => ipcRenderer.invoke("export-pdf", options),
  createNewWorkspace: (data) => ipcRenderer.invoke("create-new-workspace", data),
  openWorkspaceInNewWindow: (folderPath) => ipcRenderer.invoke("open-workspace-in-new-window", folderPath),
  readWorkspaceTree: (folderPath) => ipcRenderer.invoke("read-workspace-tree", folderPath),
  readDirectoryFiles: (folderPath) => ipcRenderer.invoke("read-directory-files", folderPath),
  readFileContent: (fullPath) => ipcRenderer.invoke("read-file-content", fullPath),
  readFileBase64: (fullPath) => ipcRenderer.invoke("read-file-base64", fullPath),
  fileExists: (fullPath) => ipcRenderer.invoke("file-exists", fullPath),
  readImageDataUrl: (fullPath) => ipcRenderer.invoke("read-image-data-url", fullPath),
  readFileBuffer: (fullPath) => ipcRenderer.invoke("read-file-buffer", fullPath),
  getPathForFile: (file) => {
    try {
      if (webUtils && typeof webUtils.getPathForFile === "function") {
        return webUtils.getPathForFile(file);
      }
    } catch {}
    return file?.path || "";
  },
  writeFileContent: (data, content) => ipcRenderer.invoke("write-file-content", typeof data === "string" ? { fullPath: data, content } : data),
  writeFileBase64: (data) => ipcRenderer.invoke("write-file-base64", data),
  writeFileBuffer: (data) => ipcRenderer.invoke("write-file-buffer", data),
  deleteFileOrFolder: (fullPath) => ipcRenderer.invoke("delete-file-or-folder", fullPath),
  deleteFile: (fullPath) => ipcRenderer.invoke("delete-file-or-folder", fullPath),
  createWorkspaceFolder: (data) => ipcRenderer.invoke("create-workspace-folder", data),
  renameFileOrFolder: (data) => ipcRenderer.invoke("rename-file-or-folder", data),
  copyFileOrFolder: (data) => ipcRenderer.invoke("copy-file-or-folder", data),
  savePreviewFile: (data) => ipcRenderer.invoke("save-preview-file", data),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
  clearBrowserData: (options) => ipcRenderer.invoke("clear-browser-data", options),
  openPath: (fullPath) => ipcRenderer.invoke("open-path", fullPath),
  showItemInFolder: (fullPath) => ipcRenderer.invoke("show-item-in-folder", fullPath),
  getGdriveAuth: () => ipcRenderer.invoke("get-gdrive-auth"),
  saveGdriveAuth: (data) => ipcRenderer.invoke("save-gdrive-auth", data),
  clearGdriveAuth: () => ipcRenderer.invoke("clear-gdrive-auth"),
  googleFetchProfile: (token) => ipcRenderer.invoke("google-fetch-profile", token),
  readClipboardText: async () => {
    try {
      if (clipboard && typeof clipboard.readText === "function") {
        const val = clipboard.readText();
        if (val) return val;
      }
    } catch {}
    try {
      return await ipcRenderer.invoke("read-clipboard-text");
    } catch (e) {
      console.warn("readClipboardText error:", e);
      return "";
    }
  },
  readClipboardHtml: async () => {
    try {
      if (clipboard && typeof clipboard.readHTML === "function") {
        const val = clipboard.readHTML();
        if (val) return val;
      }
    } catch {}
    try {
      return await ipcRenderer.invoke("read-clipboard-html");
    } catch (e) {
      console.warn("readClipboardHtml error:", e);
      return "";
    }
  },
  writeClipboardText: async (text) => {
    try {
      if (clipboard && typeof clipboard.writeText === "function") {
        clipboard.writeText(text || "");
      }
    } catch {}
    try {
      return await ipcRenderer.invoke("write-clipboard-text", text);
    } catch (e) {
      console.warn("writeClipboardText error:", e);
      return false;
    }
  },
  writeClipboardImage: async (dataUrl) => {
    try {
      if (clipboard && typeof clipboard.writeImage === "function" && nativeImage) {
        const img = nativeImage.createFromDataURL(dataUrl);
        if (!img.isEmpty()) {
          clipboard.writeImage(img);
        }
      }
    } catch {}
    try {
      return await ipcRenderer.invoke("write-clipboard-image", dataUrl);
    } catch (e) {
      console.warn("writeClipboardImage error:", e);
      return false;
    }
  },
  readClipboardImage: () => ipcRenderer.invoke("read-clipboard-image"),
  hasClipboardImage: () => {
    try {
      const res = ipcRenderer.sendSync("read-clipboard-image-sync");
      return !!res?.hasImage;
    } catch {
      try {
        return !clipboard.readImage().isEmpty();
      } catch {
        return false;
      }
    }
  },
  readClipboardImageSync: () => {
    try {
      const res = ipcRenderer.sendSync("read-clipboard-image-sync");
      if (res && typeof res === "object") {
        return res;
      }
    } catch (e) {
      console.warn("ipc read-clipboard-image-sync failed:", e);
    }
    try {
      const img = clipboard.readImage();
      if (!img.isEmpty()) {
        const size = img.getSize();
        return { hasImage: true, dataUrl: img.toDataURL(), width: size.width, height: size.height };
      }
    } catch (e) {
      console.warn("readClipboardImageSync fallback error:", e);
    }
    return { hasImage: false, dataUrl: null };
  },
  googleOAuthLogin: (payload) => ipcRenderer.invoke("google-oauth-login", payload),
  googleOAuthRefresh: (payload) => ipcRenderer.invoke("google-oauth-refresh", payload),
  googleOAuthLogout: (token) => ipcRenderer.invoke("google-oauth-logout", token),
  updateSyncState: (payload) => ipcRenderer.invoke("update-sync-state", payload),
  fetchTtsAudio: (data) => ipcRenderer.invoke("fetch-tts-audio", data),
  ollamaRequest: (payload) => ipcRenderer.invoke("ollama-request", payload),
  ollamaStreamChat: (payload) => ipcRenderer.invoke("ollama-stream-chat", payload),
  ollamaAbortChat: (payload) => ipcRenderer.invoke("ollama-abort-chat", payload),
  onOllamaChatStream: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("ollama-chat-stream", subscription);
    return () => ipcRenderer.removeListener("ollama-chat-stream", subscription);
  },
  ollamaCheckSystem: () => ipcRenderer.invoke("ollama-check-system"),
  ollamaStartService: (payload) => ipcRenderer.invoke("ollama-start-service", payload),
  ollamaInstallSystem: (payload) => ipcRenderer.invoke("ollama-install-system", payload),
  ollamaPullModel: (payload) => ipcRenderer.invoke("ollama-pull-model", payload),
  ollamaGetActivePulls: () => ipcRenderer.invoke("ollama-get-active-pulls"),
  ollamaCancelPull: (payload) => ipcRenderer.invoke("ollama-cancel-pull", payload),
  ollamaDeleteModel: (payload) => ipcRenderer.invoke("ollama-delete-model", payload),
  onOllamaSetupProgress: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("ollama-setup-progress", subscription);
    return () => ipcRenderer.removeListener("ollama-setup-progress", subscription);
  },
  getOsUserInfo: () => ipcRenderer.invoke("get-os-user-info"),
  onWorkspaceChanged: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("workspace-changed", subscription);
    return () => ipcRenderer.removeListener("workspace-changed", subscription);
  },
  onNativeSpellSuggestions: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("native-spell-suggestions", subscription);
    return () => ipcRenderer.removeListener("native-spell-suggestions", subscription);
  },
  getNativeKeyboardLanguage: () => ipcRenderer.invoke("get-native-keyboard-language"),
  switchKeyboardLayout: (targetLang) => ipcRenderer.invoke("switch-keyboard-layout", targetLang),
  configureGlobalFixLanguage: (config) => ipcRenderer.invoke("configure-global-fix-language", config),
  getGlobalFixLanguageStatus: () => ipcRenderer.invoke("get-global-fix-language-status"),
  restartGlobalFixLanguageHelper: () => ipcRenderer.invoke("restart-global-fix-language-helper"),
  onTriggerFixLanguage: (callback) => {
    const subscription = () => callback();
    ipcRenderer.on("trigger-fix-language", subscription);
    return () => ipcRenderer.removeListener("trigger-fix-language", subscription);
  },
  onFixLanguageFeedback: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("fix-language-feedback", subscription);
    return () => ipcRenderer.removeListener("fix-language-feedback", subscription);
  },
  onNativeKeyboardLanguageChanged: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("native-keyboard-language-changed", subscription);
    return () => ipcRenderer.removeListener("native-keyboard-language-changed", subscription);
  },
  getAppVersion: () => ipcRenderer.invoke("get-app-version"),
  checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
  downloadUpdate: () => ipcRenderer.invoke("download-update"),
  quitAndInstallUpdate: () => ipcRenderer.invoke("quit-and-install-update"),
  onUpdateChecking: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("update-checking", subscription);
    return () => ipcRenderer.removeListener("update-checking", subscription);
  },
  onUpdateAvailable: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("update-available", subscription);
    return () => ipcRenderer.removeListener("update-available", subscription);
  },
  onUpdateNotAvailable: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("update-not-available", subscription);
    return () => ipcRenderer.removeListener("update-not-available", subscription);
  },
  onUpdateError: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("update-error", subscription);
    return () => ipcRenderer.removeListener("update-error", subscription);
  },
  onUpdateDownloadProgress: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("update-download-progress", subscription);
    return () => ipcRenderer.removeListener("update-download-progress", subscription);
  },
  onUpdateDownloaded: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on("update-downloaded", subscription);
    return () => ipcRenderer.removeListener("update-downloaded", subscription);
  },
});
