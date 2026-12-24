import { Note } from "@/hooks/useNotes";
import { getAllKnownLocalManifests, getLocalWorkspaceManifest } from "./workspaceIdentity";
import { getWelcomeNoteContent, WELCOME_NOTE_FILENAME } from "./welcomeNote";
import { safeSetLocalStorageItem } from "./storageUtils";

export interface DrivePermissionDetail {
  inherited?: boolean;
  inheritedFrom?: string;
}

export interface DrivePermission {
  id: string;
  type: string;
  role: string;
  permissionDetails?: DrivePermissionDetail[];
}

export interface DriveShortcutDetails {
  targetId?: string;
  targetMimeType?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  size?: string;
  parents?: string[];
  trashed?: boolean;
  webContentLink?: string;
  webViewLink?: string;
  shared?: boolean;
  permissions?: DrivePermission[];
  shortcutDetails?: DriveShortcutDetails;
}

export interface DriveFolderEntry extends DriveFileItem {
  folderPath: string;
}

export interface DriveWorkspaceTree {
  files: (DriveFileItem & { folderPath?: string })[];
  folders: DriveFolderEntry[];
}

export interface DriveReconcileResult {
  trashedFiles: number;
  trashedFolders: number;
  renamedItems: number;
}

export interface WorkspaceMediaSyncResult {
  scanned: boolean;
  hadErrors: boolean;
  folders: string[];
  allFiles: string[];
  uploadedMediaFiles: string[];
  uploadedMediaIdsByRelLower?: Record<string, string>;
  folderIdsByRelLower?: Record<string, string>;
}

export const IGNORED_DRIVE_SYNC_FOLDERS = new Set([
  "cache",
  ".cache",
  "tmp",
  "temp",
  "node_modules",
  ".git",
  ".github",
  ".vscode",
  ".idea",
  "dist",
  "dist-desktop",
  "build",
  "build-installer",
  "release",
  "coverage",
  "__pycache__",
  "venv",
  ".venv",
  ".next",
  ".nuxt",
  ".output",
  ".turbo",
  ".svelte-kit",
  "target",
  "bin",
  "obj",
]);

export function isIgnoredDriveSyncPath(pathStr?: string | null): boolean {
  const norm = normalizeDriveRelativePath(pathStr);
  if (!norm) return false;
  const segments = norm.split("/").filter(Boolean);
  return segments.some((seg) => {
    const lower = seg.toLowerCase();
    return seg.startsWith(".") || IGNORED_DRIVE_SYNC_FOLDERS.has(lower);
  });
}

export function isIgnoredDriveSyncFileName(fileName: string): boolean {
  const lower = (fileName || "").trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.startsWith(".") ||
    lower.startsWith("~$") ||
    lower.endsWith(".tmp") ||
    lower.endsWith(".swp") ||
    lower.endsWith(".crswap") ||
    lower.endsWith(".crdownload") ||
    lower.endsWith(".peaks") ||
    lower === "thumbs.db" ||
    lower === "desktop.ini"
  );
}

export function normalizeDriveRelativePath(pathStr?: string | null): string {
  return (pathStr || "")
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .trim()
    .normalize("NFC");
}

export function normalizeDrivePathKey(pathStr?: string | null): string {
  return normalizeDriveRelativePath(pathStr).toLowerCase();
}

export interface LunoFolderStructure {
  rootId: string;
  workspacesId?: string;
  projectId: string;
  notesId?: string;
  attachmentsId: string;
  lunoMetaId: string;
}

const BASE_URL = "https://www.googleapis.com/drive/v3";
const UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3";

export async function fetchWithRetry(url: string, options: RequestInit, maxRetries = 4): Promise<Response> {
  let attempt = 0;
  while (true) {
    try {
      const res = await fetch(url, options);
      // Google Drive returns 403 for userRateLimitExceeded / rateLimitExceeded and 429 for rate limit
      if (res.status === 429 || res.status === 403 || res.status === 500 || res.status === 502 || res.status === 503) {
        if (attempt < maxRetries) {
          attempt++;
          const delay = Math.min(800 * Math.pow(2, attempt) + Math.random() * 200, 8000);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
      }
      return res;
    } catch (err) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        throw err;
      }
      if (attempt < maxRetries) {
        attempt++;
        const delay = Math.min(800 * Math.pow(2, attempt) + Math.random() * 200, 8000);
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      throw err;
    }
  }
}

const getFolderStructureCacheKey = (projectName?: string) => {
  const clean = (projectName || "Workspace").trim().toLowerCase();
  return `luno_gdrive_folder_ids_${clean}`;
};

const inMemoryFolderStructureCache = new Map<string, string>();

export function getCachedFolderStructure(projectName?: string): LunoFolderStructure | null {
  try {
    const key = getFolderStructureCacheKey(projectName);
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(key) : inMemoryFolderStructureCache.get(key);
    return raw ? (JSON.parse(raw) as LunoFolderStructure) : null;
  } catch {
    return null;
  }
}

export function cacheFolderStructure(structure: LunoFolderStructure, projectName?: string): void {
  try {
    const key = getFolderStructureCacheKey(projectName);
    const str = JSON.stringify(structure);
    if (typeof localStorage !== "undefined") {
      safeSetLocalStorageItem(key, str);
    }
    inMemoryFolderStructureCache.set(key, str);
  } catch {
    // ignore
  }
}

// Helper to move all items from a duplicate folder into primary folder, then trash the duplicate
export async function mergeAndTrashDuplicateFolder(
  token: string,
  targetFolderId: string,
  duplicateFolderId: string
): Promise<void> {
  if (!targetFolderId || !duplicateFolderId || targetFolderId === duplicateFolderId) return;
  try {
    const q = `'${duplicateFolderId}' in parents and trashed = false`;
    const res = await fetch(`${BASE_URL}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1000`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      const files = (data.files || []) as DriveFileItem[];
      for (const file of files) {
        try {
          await fetch(
            `${BASE_URL}/files/${file.id}?addParents=${targetFolderId}&removeParents=${duplicateFolderId}&fields=id`,
            {
              method: "PATCH",
              headers: { Authorization: `Bearer ${token}` },
            }
          );
        } catch {
          // ignore individual item move errors
        }
      }
    }
    await trashDriveFile(token, duplicateFolderId);
  } catch (err) {
    console.warn(`Failed to merge duplicate folder ${duplicateFolderId}:`, err);
  }
}

// Find a folder by name inside a parent folder (deduplicates if multiple found)
async function findFolder(token: string, folderName: string, parentId?: string): Promise<string | null> {
  const escapedName = folderName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  let q = `name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  if (parentId) {
    q += ` and '${parentId}' in parents`;
  }
  const url = `${BASE_URL}/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&pageSize=10`;

  const res = await fetchWithRetry(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.ok) {
    const data = await res.json();
    const files: DriveFileItem[] = data.files || [];
    if (files.length > 0) {
      const primaryId = files[0].id;
      if (files.length > 1) {
        for (let i = 1; i < files.length; i++) {
          void mergeAndTrashDuplicateFolder(token, primaryId, files[i].id);
        }
      }
      return primaryId;
    }
  }

  // Case-insensitive search fallback if exact match query found 0 items
  if (parentId) {
    try {
      const qAll = `'${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
      const resAll = await fetchWithRetry(`${BASE_URL}/files?q=${encodeURIComponent(qAll)}&fields=files(id,name,modifiedTime)&pageSize=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resAll.ok) {
        const dataAll = await resAll.json();
        const filesAll: DriveFileItem[] = dataAll.files || [];
        const matches = filesAll.filter((f) => f.name.toLowerCase() === folderName.toLowerCase());
        if (matches.length > 0) {
          const primaryId = matches[0].id;
          if (matches.length > 1) {
            for (let i = 1; i < matches.length; i++) {
              void mergeAndTrashDuplicateFolder(token, primaryId, matches[i].id);
            }
          }
          return primaryId;
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
}

// Create a folder on Google Drive
async function createFolder(token: string, folderName: string, parentId?: string): Promise<string> {
  const metadata: any = {
    name: folderName,
    mimeType: "application/vnd.google-apps.folder",
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const res = await fetchWithRetry(`${BASE_URL}/files?fields=id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(metadata),
  });

  if (!res.ok) {
    throw new Error(`Failed to create folder ${folderName} (${res.status})`);
  }

  const data = await res.json();
  return data.id as string;
}

const lunoFolderCreationPromises = new Map<string, Promise<LunoFolderStructure>>();

// Get or create Luno folder hierarchy: Luno/Workspaces/[Workspace]/ (notes directly inside Workspace/, attachments/, .luno/)
export async function ensureLunoFolderStructure(token: string, projectName: string = "Workspace"): Promise<LunoFolderStructure> {
  const cleanProjectName = projectName.trim() || "Workspace";
  const lockKey = `${token.slice(-10)}:${cleanProjectName.toLowerCase()}`;
  if (lunoFolderCreationPromises.has(lockKey)) {
    return await lunoFolderCreationPromises.get(lockKey)!;
  }

  const promise = (async () => {
    const cached = getCachedFolderStructure(cleanProjectName);
    if (cached && cached.projectId) {
      // Verify cached root still exists AND folder name matches cleanProjectName
      try {
        const res = await fetch(`${BASE_URL}/files/${cached.projectId}?fields=id,name,trashed`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const file = await res.json();
          if (!file.trashed && file.name.toLowerCase() === cleanProjectName.toLowerCase()) {
            return cached;
          }
        }
      } catch {
        // cache invalid, re-fetch
      }
    }

    // 1. Root Luno/ folder — strictly confined to My Drive root ('root' in parents) for privacy
    let rootId = await findFolder(token, "Luno", "root");
    if (!rootId) {
      rootId = await createFolder(token, "Luno", "root");
    }

    // 2. Intermediate Workspaces/ folder inside Luno/ (Luno/Workspaces/)
    let workspacesId = await findFolder(token, "Workspaces", rootId);
    if (!workspacesId) {
      workspacesId = await createFolder(token, "Workspaces", rootId);
    }

    // 3. Auto-migrate any legacy workspace folders sitting directly in Luno/ into Luno/Workspaces/
    try {
      const qDirectFolders = `'${rootId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
      const resDirect = await fetch(`${BASE_URL}/files?q=${encodeURIComponent(qDirectFolders)}&fields=files(id,name)&pageSize=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resDirect.ok) {
        const dataDirect = await resDirect.json();
        const directFolders = (dataDirect.files || []) as DriveFileItem[];
        for (const df of directFolders) {
          if (df.id !== workspacesId && df.name.toLowerCase() !== "workspaces") {
            const existingInWorkspaces = await findFolder(token, df.name, workspacesId);
            if (existingInWorkspaces && existingInWorkspaces !== df.id) {
              await mergeAndTrashDuplicateFolder(token, existingInWorkspaces, df.id);
            } else {
              await fetch(`${BASE_URL}/files/${df.id}?addParents=${workspacesId}&removeParents=${rootId}&fields=id,parents`, {
                method: "PATCH",
                headers: { Authorization: `Bearer ${token}` },
              });
            }
          }
        }
      }
    } catch (migErr) {
      console.warn("Workspace folder migration error:", migErr);
    }

    // 4. Project Workspace folder inside Luno/Workspaces/ (e.g. Luno/Workspaces/NOTES+/)
    let projectId = await findFolder(token, cleanProjectName, workspacesId);
    if (!projectId) {
      projectId = await createFolder(token, cleanProjectName, workspacesId);
    }

    // 5. System Subfolders inside Luno/Workspaces/[Workspace]/
    let attachmentsId = await findFolder(token, "attachments", projectId);
    if (!attachmentsId) {
      attachmentsId = await findFolder(token, "Attachments", projectId);
    }
    if (!attachmentsId) {
      attachmentsId = await createFolder(token, "attachments", projectId);
    }

    let lunoMetaId = await findFolder(token, ".luno", projectId);
    if (!lunoMetaId) {
      lunoMetaId = await createFolder(token, ".luno", projectId);
    }

    const structure: LunoFolderStructure = {
      rootId,
      workspacesId,
      projectId,
      attachmentsId,
      lunoMetaId,
    };
    cacheFolderStructure(structure, cleanProjectName);

    // Clean any legacy "My Luno Project" folder strictly inside Luno/ or Luno/Workspaces/ (never outside Luno/)
    try {
      const legacyId = await findFolder(token, "My Luno Project", workspacesId);
      if (legacyId && legacyId !== projectId) {
        void mergeAndTrashDuplicateFolder(token, projectId, legacyId);
      }
      const legacyInRootId = await findFolder(token, "My Luno Project", rootId);
      if (legacyInRootId && legacyInRootId !== projectId) {
        void mergeAndTrashDuplicateFolder(token, projectId, legacyInRootId);
      }
    } catch {
      // ignore legacy cleanup error
    }

    return structure;
  })();

  lunoFolderCreationPromises.set(lockKey, promise);
  try {
    return await promise;
  } finally {
    lunoFolderCreationPromises.delete(lockKey);
  }
}

// Cache folder paths to avoid redundant Drive queries
const folderPathCache = new Map<string, string>();
const singleFolderPromises = new Map<string, Promise<string>>();

export function clearFolderPathCache(): void {
  folderPathCache.clear();
  singleFolderPromises.clear();
}

// Atomically ensure a single folder segment exists under parentId without race conditions
export async function ensureSingleFolder(
  token: string,
  parentId: string,
  folderName: string
): Promise<string> {
  const cleanName = folderName.trim();
  const lockKey = `${parentId}:${cleanName.toLowerCase()}`;

  if (folderPathCache.has(lockKey)) {
    return folderPathCache.get(lockKey)!;
  }
  if (singleFolderPromises.has(lockKey)) {
    return await singleFolderPromises.get(lockKey)!;
  }

  const promise = (async () => {
    // 1. Search if folder already exists on Google Drive
    const cleanSegment = cleanName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const q = `'${parentId}' in parents and name = '${cleanSegment}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const searchUrl = `${BASE_URL}/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&pageSize=10`;

    try {
      const res = await fetchWithRetry(searchUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const data = await res.json();
        const files: DriveFileItem[] = data.files || [];
        if (files.length > 0) {
          files.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
          const primaryId = files[0].id;
          if (files.length > 1) {
            for (let i = 1; i < files.length; i++) {
              void mergeAndTrashDuplicateFolder(token, primaryId, files[i].id);
            }
          }
          folderPathCache.set(lockKey, primaryId);
          return primaryId;
        }
      }
    } catch {
      // ignore search error
    }

    // Case-insensitive search fallback
    try {
      const qAll = `'${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
      const resAll = await fetchWithRetry(`${BASE_URL}/files?q=${encodeURIComponent(qAll)}&fields=files(id,name,modifiedTime)&pageSize=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resAll.ok) {
        const dataAll = await resAll.json();
        const filesAll: DriveFileItem[] = dataAll.files || [];
        const matches = filesAll.filter((f) => f.name.toLowerCase() === cleanName.toLowerCase());
        if (matches.length > 0) {
          matches.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
          const primaryId = matches[0].id;
          if (matches.length > 1) {
            for (let i = 1; i < matches.length; i++) {
              void mergeAndTrashDuplicateFolder(token, primaryId, matches[i].id);
            }
          }
          folderPathCache.set(lockKey, primaryId);
          return primaryId;
        }
      }
    } catch {
      // ignore
    }

    // 2. Folder does not exist, create it
    const createdId = await createFolder(token, cleanName, parentId);
    folderPathCache.set(lockKey, createdId);
    return createdId;
  })();

  singleFolderPromises.set(lockKey, promise);
  try {
    return await promise;
  } finally {
    singleFolderPromises.delete(lockKey);
  }
}

// Ensure nested subfolder path exists on Google Drive (e.g. "Projects/Luno")
export async function ensureDriveFolderPath(
  token: string,
  baseFolderId: string,
  folderPath: string
): Promise<string> {
  const normalized = folderPath.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim();
  if (!normalized) return baseFolderId;

  const fullCacheKey = `${baseFolderId}:${normalized.toLowerCase()}`;
  if (folderPathCache.has(fullCacheKey)) {
    return folderPathCache.get(fullCacheKey)!;
  }

  const segments = normalized.split("/").filter(Boolean);
  let currentParentId = baseFolderId;

  for (const segment of segments) {
    currentParentId = await ensureSingleFolder(token, currentParentId, segment);
  }

  folderPathCache.set(fullCacheKey, currentParentId);
  return currentParentId;
}

// List all non-trashed direct children inside a Drive folder with pagination
export async function listDriveChildren(
  token: string,
  parentId: string,
  fields = "files(id,name,mimeType,modifiedTime,size,parents,webContentLink,webViewLink)"
): Promise<DriveFileItem[]> {
  const allItems: DriveFileItem[] = [];
  let pageToken: string | undefined;

  do {
    const q = `'${parentId}' in parents and trashed = false`;
    const params = new URLSearchParams({
      q,
      fields: `nextPageToken,${fields}`,
      pageSize: "1000",
    });
    if (pageToken) {
      params.set("pageToken", pageToken);
    }
    const url = `${BASE_URL}/files?${params.toString()}`;
    const res = await fetchWithRetry(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw new Error(`Failed to list Google Drive folder ${parentId} (${res.status})`);
    }

    const data = await res.json();
    const items: DriveFileItem[] = data.files || [];
    allItems.push(...items);
    pageToken = data.nextPageToken || undefined;
  } while (pageToken);

  return allItems;
}

// Find an existing folder segment inside parentId without creating it
async function findSingleFolderInParent(
  token: string,
  parentId: string,
  folderName: string
): Promise<DriveFileItem | null> {
  const cleanName = folderName.trim();
  if (!cleanName) return null;

  const escapedName = cleanName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const q = `'${parentId}' in parents and name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const res = await fetchWithRetry(
    `${BASE_URL}/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,modifiedTime,parents)&pageSize=10`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (res.ok) {
    const data = await res.json();
    const files: DriveFileItem[] = data.files || [];
    if (files.length > 0) {
      files.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
      return files[0];
    }
  }

  // Case-insensitive fallback inside parentId
  const children = await listDriveChildren(token, parentId, "files(id,name,mimeType,modifiedTime,parents)");
  const matches = children.filter(
    (c) =>
      c.mimeType === "application/vnd.google-apps.folder" &&
      c.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (matches.length === 0) return null;
  matches.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
  return matches[0];
}

// Find an existing nested folder on Google Drive by relative path WITHOUT creating missing segments
export async function findDriveFolderByPath(
  token: string,
  baseFolderId: string,
  folderPath: string
): Promise<DriveFileItem | null> {
  const normalized = normalizeDriveRelativePath(folderPath);
  if (!normalized) {
    return {
      id: baseFolderId,
      name: "",
      mimeType: "application/vnd.google-apps.folder",
      modifiedTime: new Date(0).toISOString(),
    };
  }

  const segments = normalized.split("/").filter(Boolean);
  let currentParentId = baseFolderId;
  let currentFolder: DriveFileItem | null = null;

  for (const segment of segments) {
    currentFolder = await findSingleFolderInParent(token, currentParentId, segment);
    if (!currentFolder) return null;
    currentParentId = currentFolder.id;
  }

  return currentFolder;
}

// Find existing non-folder files matching fileName inside parentFolderId (case-insensitive)
export async function findDriveFilesByNameInFolder(
  token: string,
  parentFolderId: string,
  fileName: string
): Promise<DriveFileItem[]> {
  const cleanName = fileName.trim();
  if (!cleanName) return [];

  const matchesById = new Map<string, DriveFileItem>();

  try {
    const escapedName = cleanName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const q = `'${parentFolderId}' in parents and name = '${escapedName}' and mimeType != 'application/vnd.google-apps.folder' and trashed = false`;
    const res = await fetchWithRetry(
      `${BASE_URL}/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,modifiedTime,parents)&pageSize=20`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      const data = await res.json();
      for (const f of (data.files || []) as DriveFileItem[]) {
        matchesById.set(f.id, f);
      }
    }
  } catch {
    // fallback to full listing below
  }

  if (matchesById.size === 0) {
    const children = await listDriveChildren(
      token,
      parentFolderId,
      "files(id,name,mimeType,modifiedTime,parents)"
    );
    for (const c of children) {
      if (
        c.mimeType !== "application/vnd.google-apps.folder" &&
        c.name.toLowerCase() === cleanName.toLowerCase()
      ) {
        matchesById.set(c.id, c);
      }
    }
  }

  return Array.from(matchesById.values()).sort(
    (a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime()
  );
}

// Find existing non-folder files on Google Drive by relative folderPath + fileName WITHOUT creating folders
export async function findDriveFilesByPath(
  token: string,
  baseFolderId: string,
  folderPath: string | undefined,
  fileName: string
): Promise<DriveFileItem[]> {
  const cleanName = fileName.trim();
  if (!cleanName) return [];

  const normFolder = normalizeDriveRelativePath(folderPath);
  let targetParentId = baseFolderId;
  if (normFolder) {
    const folder = await findDriveFolderByPath(token, baseFolderId, normFolder);
    if (!folder) return [];
    targetParentId = folder.id;
  }

  return await findDriveFilesByNameInFolder(token, targetParentId, cleanName);
}

// List all workspace files and folders recursively (excluding system & cache/temp folders, using parallel batches)
export async function listDriveWorkspaceTree(
  token: string,
  projectFolderId: string
): Promise<DriveWorkspaceTree> {
  const files: (DriveFileItem & { folderPath?: string })[] = [];
  const folders: DriveFolderEntry[] = [];
  const CONCURRENCY = 6;

  async function scanFolder(folderId: string, currentPath: string): Promise<void> {
    const items = await listDriveChildren(
      token,
      folderId,
      "files(id,name,mimeType,modifiedTime,size,parents,webContentLink,webViewLink,shared,shortcutDetails(targetId,targetMimeType),permissions(id,type,role,permissionDetails(inherited,inheritedFrom)))"
    );

    const childDirs: Array<{ id: string; subPath: string }> = [];

    for (const item of items) {
      if (item.mimeType === "application/vnd.google-apps.folder") {
        const lname = item.name.toLowerCase();
        if (!currentPath && (lname === "attachments" || lname === ".luno")) continue;
        if (item.name.startsWith(".") || IGNORED_DRIVE_SYNC_FOLDERS.has(lname)) continue;
        const subPath = currentPath ? `${currentPath}/${item.name}` : item.name;
        folders.push({
          ...item,
          folderPath: subPath,
        });
        childDirs.push({ id: item.id, subPath });
      } else {
        if (isIgnoredDriveSyncFileName(item.name)) continue;
        files.push({
          ...item,
          folderPath: currentPath || undefined,
        });
      }
    }

    for (let i = 0; i < childDirs.length; i += CONCURRENCY) {
      const batch = childDirs.slice(i, i + CONCURRENCY);
      await Promise.all(batch.map((dir) => scanFolder(dir.id, dir.subPath)));
    }
  }

  await scanFolder(projectFolderId, "");
  return { files, folders };
}

// List all files in Luno/Notes/ folder recursively including subfolders
export async function listDriveNoteFiles(
  token: string,
  notesFolderId: string
): Promise<(DriveFileItem & { folderPath?: string })[]> {
  try {
    const tree = await listDriveWorkspaceTree(token, notesFolderId);
    return tree.files;
  } catch {
    return [];
  }
}

// Read raw file content from Google Drive
export async function fetchDriveFileContent(token: string, driveFileId: string): Promise<string> {
  const res = await fetchWithRetry(`${BASE_URL}/files/${driveFileId}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw new Error(`Failed to download file content (${res.status})`);
  }

  return await res.text();
}

// Export a native Google Docs/Sheets/Slides/Drawing file as UTF-8 text (e.g. text/markdown or text/plain)
export async function exportDriveGoogleFileText(
  token: string,
  driveFileId: string,
  exportMimeType: string
): Promise<string> {
  const url = `${BASE_URL}/files/${driveFileId}/export?mimeType=${encodeURIComponent(exportMimeType)}`;
  const res = await fetchWithRetry(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Failed to export Google Workspace file (${res.status})`);
  }
  return await res.text();
}

// Export a native Google Workspace file as raw binary bytes (e.g. .xlsx, .pptx, .png, .pdf)
export async function exportDriveGoogleFileBytes(
  token: string,
  driveFileId: string,
  exportMimeType: string
): Promise<Uint8Array<ArrayBuffer>> {
  const url = `${BASE_URL}/files/${driveFileId}/export?mimeType=${encodeURIComponent(exportMimeType)}`;
  const res = await fetchWithRetry(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Failed to export Google Workspace file bytes (${res.status})`);
  }
  const arrayBuffer = await res.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

export const BINARY_IMAGE_EXT_SET = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico", ".tiff", ".tif", ".avif",
  ".mp4", ".webm", ".mov", ".mkv", ".avi",
  ".mp3", ".wav", ".ogg", ".m4a", ".flac", ".aac",
  ".pdf", ".zip", ".tar", ".gz", ".7z", ".rar",
  ".docx", ".xlsx", ".pptx", ".epub",
]);

const singleNoteUploadPromises = new Map<string, Promise<DriveFileItem>>();

// Create or update a .md note file on Google Drive in appropriate subfolder
export async function uploadDriveNoteFile(
  token: string,
  notesFolderId: string,
  fileName: string,
  content: string,
  driveFileId?: string,
  folderPath?: string
): Promise<DriveFileItem> {
  const dotIndex = fileName.lastIndexOf(".");
  const ext = dotIndex > 0 ? fileName.slice(dotIndex).toLowerCase() : "";

  if (BINARY_IMAGE_EXT_SET.has(ext)) {
    throw new Error(`Cannot upload binary/image file ${fileName} via text note uploader`);
  }

  const cleanName = ext === ".md" || ext === ".txt" || ext === ".html" || ext === ".htm" || ext === ".canvas" ? fileName : (ext ? fileName : `${fileName}.md`);
  const mimeType = cleanName.endsWith(".canvas") ? "application/json" : cleanName.endsWith(".html") || cleanName.endsWith(".htm") ? "text/html" : cleanName.endsWith(".txt") ? "text/plain" : "text/markdown";

  let targetFolderId = notesFolderId;
  if (folderPath && folderPath.trim()) {
    targetFolderId = await ensureDriveFolderPath(token, notesFolderId, folderPath);
  }

  const lockKey = `${targetFolderId}:${cleanName.toLowerCase()}`;
  if (singleNoteUploadPromises.has(lockKey)) {
    return await singleNoteUploadPromises.get(lockKey)!;
  }

  const uploadPromise = (async () => {
    let targetDriveId = driveFileId;
    let needsAddTargetParent = false;
    let parentsToRemove: string[] = [];

    // Verify targetDriveId is still alive and not trashed; if it lives in another folder, move it in-place
    if (targetDriveId) {
      try {
        const resCheck = await fetchWithRetry(`${BASE_URL}/files/${targetDriveId}?fields=id,trashed,parents`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resCheck.ok) {
          const fileCheck = await resCheck.json();
          if (fileCheck.trashed) {
            targetDriveId = undefined;
          } else {
            const currentParents: string[] = Array.isArray(fileCheck.parents) ? fileCheck.parents : [];
            if (!currentParents.includes(targetFolderId)) {
              needsAddTargetParent = true;
              parentsToRemove = currentParents.filter((p) => p !== targetFolderId);
            }
          }
        } else {
          targetDriveId = undefined;
        }
      } catch {
        targetDriveId = undefined;
      }
    }

    // If no valid driveFileId is provided, check if a file with cleanName already exists on Drive in targetFolderId
    if (!targetDriveId) {
      try {
        const escapedName = cleanName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
        const q = `'${targetFolderId}' in parents and name = '${escapedName}' and trashed = false`;
        const searchUrl = `${BASE_URL}/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&pageSize=10`;
        const res = await fetchWithRetry(searchUrl, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          const files: DriveFileItem[] = data.files || [];
          if (files.length > 0) {
            files.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
            targetDriveId = files[0].id;
            if (files.length > 1) {
              for (let i = 1; i < files.length; i++) {
                void trashDriveFile(token, files[i].id);
              }
            }
          }
        }

        if (!targetDriveId) {
          const qAll = `'${targetFolderId}' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false`;
          const searchUrlAll = `${BASE_URL}/files?q=${encodeURIComponent(qAll)}&fields=files(id,name,modifiedTime)&pageSize=100`;
          const resAll = await fetchWithRetry(searchUrlAll, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (resAll.ok) {
            const dataAll = await resAll.json();
            const filesAll: DriveFileItem[] = dataAll.files || [];
            const matches = filesAll.filter((f) => f.name.toLowerCase() === cleanName.toLowerCase());
            if (matches.length > 0) {
              matches.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
              targetDriveId = matches[0].id;
              if (matches.length > 1) {
                for (let i = 1; i < matches.length; i++) {
                  void trashDriveFile(token, matches[i].id);
                }
              }
            }
          }
        }
      } catch {
        // Ignore search errors, will fallback to creation
      }
    }

    const metadata: Record<string, unknown> = {
      name: cleanName,
      mimeType,
    };

    const boundary = "-------314159265358979323846";
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    let url: string;
    let method: string;

    if (targetDriveId) {
      // Update existing file via PATCH (moves parents atomically if folder changed, NO DUPLICATES)
      const patchParams = new URLSearchParams({
        uploadType: "multipart",
        fields: "id,name,mimeType,modifiedTime,size",
      });
      if (needsAddTargetParent) {
        patchParams.set("addParents", targetFolderId);
      }
      if (parentsToRemove.length > 0) {
        patchParams.set("removeParents", parentsToRemove.join(","));
      }
      url = `${UPLOAD_URL}/files/${targetDriveId}?${patchParams.toString()}`;
      method = "PATCH";
    } else {
      // Create new file via POST
      metadata.parents = [targetFolderId];
      url = `${UPLOAD_URL}/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size`;
      method = "POST";
    }

    const multipartRequestBody =
      delimiter +
      "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
      JSON.stringify(metadata) +
      delimiter +
      `Content-Type: ${mimeType}; charset=UTF-8\r\n\r\n` +
      content +
      closeDelimiter;

    let res = await fetchWithRetry(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartRequestBody,
    });

    // If PATCH failed because file was deleted or trashed on Drive, fallback to creating fresh with POST
    if (!res.ok && targetDriveId && (res.status === 404 || res.status === 400 || res.status === 410)) {
      metadata.parents = [targetFolderId];
      const postRequestBody =
        delimiter +
        "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
        JSON.stringify(metadata) +
        delimiter +
        `Content-Type: ${mimeType}; charset=UTF-8\r\n\r\n` +
        content +
        closeDelimiter;

      res = await fetchWithRetry(`${UPLOAD_URL}/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body: postRequestBody,
      });
    }

    if (!res.ok) {
      throw new Error(`Failed to upload note to Drive (${res.status})`);
    }

    const uploaded = (await res.json()) as DriveFileItem;

    // Proactively clean any duplicate copies with the same name in targetFolderId
    try {
      const escapedName = cleanName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      const qDupes = `'${targetFolderId}' in parents and name = '${escapedName}' and trashed = false`;
      const resDupes = await fetch(`${BASE_URL}/files?q=${encodeURIComponent(qDupes)}&fields=files(id,name,modifiedTime)&pageSize=10`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resDupes.ok) {
        const dData = await resDupes.json();
        const dFiles: DriveFileItem[] = dData.files || [];
        if (dFiles.length > 1) {
          for (const df of dFiles) {
            if (df.id !== uploaded.id) {
              void trashDriveFile(token, df.id);
            }
          }
        }
      }
    } catch {
      // Ignore background cleanup errors
    }

    return uploaded;
  })();

  singleNoteUploadPromises.set(lockKey, uploadPromise);
  try {
    return await uploadPromise;
  } finally {
    singleNoteUploadPromises.delete(lockKey);
  }
}

function getMimeTypeFromFileName(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".bmp")) return "image/bmp";
  if (lower.endsWith(".ico")) return "image/x-icon";
  if (lower.endsWith(".avif")) return "image/avif";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".mkv")) return "video/x-matroska";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".flac")) return "audio/flac";
  if (lower.endsWith(".zip")) return "application/zip";
  if (lower.endsWith(".json")) return "application/json";
  return "application/octet-stream";
}

// Upload attachment file (Image, PDF, etc.) to Luno/Attachments/ or target folder
export async function uploadDriveAttachmentFile(
  token: string,
  targetFolderId: string,
  file: File | Blob | ArrayBuffer | Uint8Array | string,
  fileName: string,
  driveFileId?: string
): Promise<DriveFileItem> {
  let fileBytes: Uint8Array;
  let detectedType = getMimeTypeFromFileName(fileName);

  if (file instanceof Uint8Array) {
    fileBytes = file;
  } else if (file instanceof ArrayBuffer) {
    fileBytes = new Uint8Array(file);
  } else if (typeof (file as any)?.arrayBuffer === "function") {
    const ab = await (file as Blob).arrayBuffer();
    fileBytes = new Uint8Array(ab);
    if ((file as Blob).type) detectedType = (file as Blob).type;
  } else if (typeof file === "string") {
    // If base64 or data URL
    if (file.startsWith("data:")) {
      const commaIdx = file.indexOf(",");
      const b64 = commaIdx > 0 ? file.slice(commaIdx + 1) : file;
      try {
        const cleanB64 = b64.replace(/[\r\n\s]/g, "");
        const bin = atob(cleanB64);
        const len = bin.length;
        fileBytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) fileBytes[i] = bin.charCodeAt(i);
      } catch {
        fileBytes = new TextEncoder().encode(file);
      }
    } else {
      // Raw base64 string from Electron readFileBase64 or plain string
      try {
        const cleanB64 = file.replace(/[\r\n\s]/g, "");
        const bin = atob(cleanB64);
        const len = bin.length;
        fileBytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) fileBytes[i] = bin.charCodeAt(i);
      } catch {
        fileBytes = new TextEncoder().encode(file);
      }
    }
  } else {
    fileBytes = new Uint8Array(0);
  }

  let targetDriveId = driveFileId;
  let needsAddTargetParent = false;
  let parentsToRemove: string[] = [];

  // Verify targetDriveId is still alive and not trashed; if moved to a different folder, move in-place
  if (targetDriveId) {
    try {
      const resCheck = await fetchWithRetry(`${BASE_URL}/files/${targetDriveId}?fields=id,trashed,parents`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resCheck.ok) {
        const fileCheck = await resCheck.json();
        if (fileCheck.trashed) {
          targetDriveId = undefined;
        } else {
          const currentParents: string[] = Array.isArray(fileCheck.parents) ? fileCheck.parents : [];
          if (!currentParents.includes(targetFolderId)) {
            needsAddTargetParent = true;
            parentsToRemove = currentParents.filter((p) => p !== targetFolderId);
          }
        }
      } else {
        targetDriveId = undefined;
      }
    } catch {
      targetDriveId = undefined;
    }
  }

  // If no valid driveFileId, search if a file with fileName already exists in targetFolderId
  if (!targetDriveId) {
    try {
      const escapedName = fileName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      const q = `'${targetFolderId}' in parents and name = '${escapedName}' and trashed = false`;
      const searchUrl = `${BASE_URL}/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&pageSize=10`;
      const resSearch = await fetchWithRetry(searchUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resSearch.ok) {
        const data = await resSearch.json();
        const files: DriveFileItem[] = data.files || [];
        if (files.length > 0) {
          files.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
          targetDriveId = files[0].id;
          if (files.length > 1) {
            for (let i = 1; i < files.length; i++) {
              void trashDriveFile(token, files[i].id);
            }
          }
        }
      }
    } catch {
      // ignore search error
    }
  }

  const metadata: Record<string, unknown> = {
    name: fileName,
  };

  const boundary = "-------314159265358979323846";
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  let url: string;
  let method: string;

  if (targetDriveId) {
    const patchParams = new URLSearchParams({
      uploadType: "multipart",
      fields: "id,name,mimeType,modifiedTime,size,webContentLink,webViewLink",
    });
    if (needsAddTargetParent) {
      patchParams.set("addParents", targetFolderId);
    }
    if (parentsToRemove.length > 0) {
      patchParams.set("removeParents", parentsToRemove.join(","));
    }
    url = `${UPLOAD_URL}/files/${targetDriveId}?${patchParams.toString()}`;
    method = "PATCH";
  } else {
    metadata.parents = [targetFolderId];
    url = `${UPLOAD_URL}/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webContentLink,webViewLink`;
    method = "POST";
  }

  const metaPart =
    delimiter +
    "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
    JSON.stringify(metadata) +
    delimiter +
    `Content-Type: ${detectedType}\r\n\r\n`;

  const encoder = new TextEncoder();
  const metaBytes = encoder.encode(metaPart);
  const closeBytes = encoder.encode(closeDelimiter);

  const fullBody = new Uint8Array(metaBytes.length + fileBytes.length + closeBytes.length);
  fullBody.set(metaBytes, 0);
  fullBody.set(fileBytes, metaBytes.length);
  fullBody.set(closeBytes, metaBytes.length + fileBytes.length);

  let res = await fetchWithRetry(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: fullBody,
  });

  // If PATCH failed because attachment file or parent folder was deleted on Drive, fallback to POST
  if (!res.ok && targetDriveId && (res.status === 404 || res.status === 400 || res.status === 410)) {
    metadata.parents = [targetFolderId];
    const newMetaPart =
      delimiter +
      "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
      JSON.stringify(metadata) +
      delimiter +
      `Content-Type: ${detectedType}\r\n\r\n`;
    const newMetaBytes = encoder.encode(newMetaPart);
    const newFullBody = new Uint8Array(newMetaBytes.length + fileBytes.length + closeBytes.length);
    newFullBody.set(newMetaBytes, 0);
    newFullBody.set(fileBytes, newMetaBytes.length);
    newFullBody.set(closeBytes, newMetaBytes.length + fileBytes.length);

    res = await fetchWithRetry(
      `${UPLOAD_URL}/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webContentLink,webViewLink`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body: newFullBody,
      }
    );
  }

  if (!res.ok) {
    throw new Error(`Failed to upload attachment to Drive (${res.status})`);
  }

  const uploadedFile = (await res.json()) as DriveFileItem;

  // Keep workspace attachments private by default. Public sharing permissions
  // should only be granted explicitly when the user invokes the Share Link flow.
  return uploadedFile;
}

const PRIVATE_LUNO_META_FILES = new Set(["settings.json", "session.json", "recent-files.json"]);

function shouldSkipLunoMetaSync(fileName: string): boolean {
  const lower = (fileName || "").trim().toLowerCase();
  return PRIVATE_LUNO_META_FILES.has(lower) || lower.endsWith(".local");
}

// Upload all local files in attachments/ directory to Google Drive attachments/ folder
/**
 * Syncs portable metadata files inside local .luno/ folder (e.g. workspace.json, favorites.json)
 * to Google Drive's .luno folder, excluding machine-local secrets/session files.
 */
export async function syncLocalLunoMetaToDrive(
  token: string,
  lunoMetaFolderId: string,
  targetElectronPath?: string | null,
  rootDirHandle?: FileSystemDirectoryHandle | null
): Promise<void> {
  try {
    const electronAPI = window.electronAPI;

    // 1. Electron Desktop
    if (electronAPI?.readDirectoryFiles && electronAPI?.readFileContent && targetElectronPath) {
      const metaDir = `${targetElectronPath}/.luno`;
      const files: Array<{ name: string; fullPath: string; isDirectory: boolean }> =
        await electronAPI.readDirectoryFiles(metaDir);

      for (const f of files) {
        if (!f.isDirectory && !shouldSkipLunoMetaSync(f.name)) {
          try {
            const content = await electronAPI.readFileContent(f.fullPath);
            if (content !== null && content !== undefined) {
              await uploadDriveNoteFile(token, lunoMetaFolderId, f.name, content);
            }
          } catch (err) {
            console.warn(`Failed syncing .luno/${f.name} to Drive:`, err);
          }
        }
      }
      return;
    }

    // 2. Web File System Access API
    if (rootDirHandle) {
      try {
        const metaDir = await rootDirHandle.getDirectoryHandle(".luno", { create: true });
        const iterator =
          typeof (metaDir as any).entries === "function"
            ? (metaDir as any).entries()
            : (metaDir as unknown as AsyncIterable<[string, FileSystemHandle]>);

        for await (const [name, handle] of iterator) {
          if (handle.kind === "file" && !shouldSkipLunoMetaSync(name)) {
            try {
              const fileHandle = handle as FileSystemFileHandle;
              const file = await fileHandle.getFile();
              const text = await file.text();
              await uploadDriveNoteFile(token, lunoMetaFolderId, name, text);
            } catch (err) {
              console.warn(`Failed syncing Web FS .luno/${name} to Drive:`, err);
            }
          }
        }
      } catch (err) {
        console.warn("Could not read Web FS .luno folder:", err);
      }
      return;
    }

    // 3. Fallback: upload workspace.json from local manifest
    const manifest = await getLocalWorkspaceManifest();
    if (manifest) {
      await uploadDriveNoteFile(token, lunoMetaFolderId, "workspace.json", JSON.stringify(manifest, null, 2));
    }
  } catch (err) {
    console.warn("Error in syncLocalLunoMetaToDrive:", err);
  }
}

export async function syncLocalAttachmentsToDrive(
  token: string,
  attachmentsFolderId: string,
  rootDirHandle?: FileSystemDirectoryHandle | null,
  targetElectronPath?: string | null,
  options?: { pruneRemote?: boolean; protectedLowerNames?: Iterable<string> }
): Promise<{
  success: boolean;
  trashedCount: number;
  syncedAttachmentsByLowerName: Record<string, string>;
}> {
  let trashedCount = 0;
  const syncedAttachmentsByLowerName: Record<string, string> = {};
  const protectedLowerSet = new Set<string>();
  if (options?.protectedLowerNames) {
    for (const name of options.protectedLowerNames) {
      if (name) protectedLowerSet.add(name.toLowerCase());
    }
  }
  try {
    const electronAPI = window.electronAPI;
    const remoteItems = await listDriveChildren(
      token,
      attachmentsFolderId,
      "files(id,name,mimeType,modifiedTime)"
    );
    const existingByLower = new Map<string, DriveFileItem>();
    for (const f of remoteItems) {
      const lower = f.name.toLowerCase();
      if (!existingByLower.has(lower)) {
        existingByLower.set(lower, f);
      }
    }
    const existingNames = new Set<string>(existingByLower.keys());
    const localNames = new Map<string, string>();
    let scannedLocal = false;
    let hadUploadError = false;

    // 1. Electron Desktop
    if (electronAPI?.readDirectoryFiles && electronAPI?.readFileBase64 && targetElectronPath) {
      const attachDir = `${targetElectronPath}/attachments`;
      let attachDirExists = true;
      if (electronAPI.fileExists) {
        const wsExists = await electronAPI.fileExists(targetElectronPath);
        if (!wsExists) {
          return { success: false, trashedCount: 0, syncedAttachmentsByLowerName };
        }
        attachDirExists = Boolean(await electronAPI.fileExists(attachDir));
      }

      if (attachDirExists) {
        const files: Array<{ name: string; fullPath: string; isDirectory: boolean }> =
          await electronAPI.readDirectoryFiles(attachDir);
        scannedLocal = true;

        for (const f of files) {
          if (f.isDirectory) continue;
          const lower = f.name.toLowerCase();
          if (
            lower.startsWith(".") ||
            lower.endsWith(".tmp") ||
            lower.endsWith(".swp") ||
            lower.endsWith(".crswap") ||
            lower.endsWith(".crdownload") ||
            lower === "thumbs.db" ||
            lower === "desktop.ini"
          ) {
            continue;
          }
          localNames.set(lower, f.name);
          if (!existingNames.has(lower)) {
            try {
              const base64 = await electronAPI.readFileBase64(f.fullPath);
              if (base64) {
                const byteCharacters = atob(base64);
                const byteNumbers = new Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                  byteNumbers[i] = byteCharacters.charCodeAt(i);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray]);
                const uploaded = await uploadDriveAttachmentFile(token, attachmentsFolderId, blob, f.name);
                syncedAttachmentsByLowerName[lower] = uploaded.id;
              }
            } catch (err) {
              hadUploadError = true;
              console.warn(`Failed to sync Electron attachment ${f.name} to Drive:`, err);
            }
          } else {
            const existing = existingByLower.get(lower);
            if (existing?.id) {
              syncedAttachmentsByLowerName[lower] = existing.id;
            }
          }
        }
      } else {
        scannedLocal = true;
      }
    } else if (rootDirHandle) {
      // 2. Web File System Access API
      try {
        const attachmentsDir = await rootDirHandle.getDirectoryHandle("attachments", { create: false });
        scannedLocal = true;
        const iterator =
          typeof (attachmentsDir as any).entries === "function"
            ? (attachmentsDir as any).entries()
            : (attachmentsDir as unknown as AsyncIterable<[string, FileSystemHandle]>);

        for await (const [name, handle] of iterator) {
          if (handle.kind !== "file") continue;
          const lower = name.toLowerCase();
          if (
            lower.startsWith(".") ||
            lower.endsWith(".tmp") ||
            lower.endsWith(".swp") ||
            lower.endsWith(".crswap") ||
            lower === "thumbs.db" ||
            lower === "desktop.ini"
          ) {
            continue;
          }
          localNames.set(lower, name);
          if (!existingNames.has(lower)) {
            try {
              const fileHandle = handle as FileSystemFileHandle;
              const file = await fileHandle.getFile();
              const uploaded = await uploadDriveAttachmentFile(token, attachmentsFolderId, file, name);
              syncedAttachmentsByLowerName[lower] = uploaded.id;
            } catch (err) {
              hadUploadError = true;
              console.warn(`Failed to sync attachment ${name} to Drive:`, err);
            }
          } else {
            const existing = existingByLower.get(lower);
            if (existing?.id) {
              syncedAttachmentsByLowerName[lower] = existing.id;
            }
          }
        }
      } catch (err: any) {
        if (err?.name === "NotFoundError") {
          scannedLocal = true;
        } else {
          return { success: false, trashedCount: 0, syncedAttachmentsByLowerName };
        }
      }
    }

    // Reconcile remote attachments/ folder against local attachments/ so deleted attachments are trashed on Drive
    if (options?.pruneRemote !== false && scannedLocal && !hadUploadError) {
      const sortedRemote = [...remoteItems].sort(
        (a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime()
      );
      const keptLower = new Set<string>();
      for (const remote of sortedRemote) {
        const lower = remote.name.toLowerCase();
        const desiredName = localNames.get(lower);
        const isProtected = protectedLowerSet.has(lower);
        if ((!desiredName && !isProtected) || keptLower.has(lower)) {
          await trashDriveFile(token, remote.id);
          trashedCount++;
        } else {
          keptLower.add(lower);
          syncedAttachmentsByLowerName[lower] = remote.id;
          if (desiredName && remote.name !== desiredName) {
            await renameDriveItemExact(token, remote.id, desiredName);
          }
        }
      }
    } else {
      for (const [lower, item] of existingByLower.entries()) {
        if (!syncedAttachmentsByLowerName[lower]) {
          syncedAttachmentsByLowerName[lower] = item.id;
        }
      }
    }

    return { success: !hadUploadError, trashedCount, syncedAttachmentsByLowerName };
  } catch {
    return { success: false, trashedCount, syncedAttachmentsByLowerName };
  }
}

/**
 * Recursively scans the entire workspace directory on disk (excluding .luno, .git, node_modules, dist, attachments)
 * 1. Ensures every subfolder exists on Google Drive (including empty folders like Chapter 3/Generate Artwork)
 * 2. Uploads all media/binary files directly into their respective Google Drive subfolders
 * 3. Returns discovered local folders/files and scan status for strict mirror reconciliation
 */
export async function syncWorkspaceMediaAndFoldersToDrive(
  token: string,
  projectId: string,
  targetElectronPath?: string | null,
  rootDirHandle?: FileSystemDirectoryHandle | null,
  options?: { skipUploadRelPathsLower?: Set<string>; knownFolderIdsByRelLower?: Record<string, string> }
): Promise<WorkspaceMediaSyncResult> {
  const uploadedMediaIdsByRelLower: Record<string, string> = {};
  const folderIdsByRelLower: Record<string, string> = {};
  const skipUploadLower = options?.skipUploadRelPathsLower;
  const knownFolders = options?.knownFolderIdsByRelLower;
  const result: WorkspaceMediaSyncResult = {
    scanned: false,
    hadErrors: false,
    folders: [],
    allFiles: [],
    uploadedMediaFiles: [],
    uploadedMediaIdsByRelLower,
    folderIdsByRelLower,
  };
  try {
    const electronAPI = window.electronAPI;
    const isIgnoredDiskFile = (lowerName: string) => isIgnoredDriveSyncFileName(lowerName);

    // 1. Electron Desktop Environment
    if (electronAPI?.readDirectoryFiles && electronAPI?.readFileBase64 && targetElectronPath) {
      if (electronAPI.fileExists) {
        const wsExists = await electronAPI.fileExists(targetElectronPath);
        if (!wsExists) {
          result.hadErrors = true;
          return result;
        }
      }

      const discoveredFolders = new Set<string>();
      const discoveredAllFiles = new Set<string>();
      const discoveredFiles: Array<{ name: string; fullPath: string; relFolderPath: string; relPath: string }> = [];

      const scanDisk = async (dir: string, rel: string) => {
        try {
          const items: Array<{ name: string; fullPath: string; isDirectory: boolean }> =
            await electronAPI.readDirectoryFiles(dir);
          for (const item of items) {
            const lname = item.name.toLowerCase();
            if (lname.startsWith(".") || lname === "attachments" || IGNORED_DRIVE_SYNC_FOLDERS.has(lname)) {
              continue;
            }

            if (item.isDirectory) {
              const subRel = rel ? `${rel}/${item.name}` : item.name;
              discoveredFolders.add(subRel);
              await scanDisk(item.fullPath, subRel);
            } else {
              if (isIgnoredDiskFile(lname)) continue;
              const relPath = rel ? `${rel}/${item.name}` : item.name;
              discoveredAllFiles.add(relPath);
              const dotIdx = lname.lastIndexOf(".");
              const ext = dotIdx >= 0 ? lname.slice(dotIdx) : "";
              if (BINARY_IMAGE_EXT_SET.has(ext)) {
                discoveredFiles.push({
                  name: item.name,
                  fullPath: item.fullPath,
                  relFolderPath: rel,
                  relPath,
                });
              }
            }
          }
        } catch (err) {
          result.hadErrors = true;
          console.warn("[GDrive] Error scanning disk folder:", dir, err);
        }
      };

      await scanDisk(targetElectronPath, "");
      result.scanned = !result.hadErrors;
      result.folders = Array.from(discoveredFolders);
      result.allFiles = Array.from(discoveredAllFiles);

      // 1. Ensure all discovered subfolders exist on Google Drive (sorted by depth shallowest-first)
      const sortedFolders = Array.from(discoveredFolders).sort((a, b) => {
        const depthA = a.split("/").length;
        const depthB = b.split("/").length;
        if (depthA !== depthB) return depthA - depthB;
        return a.localeCompare(b);
      });

      const folderIdMap = new Map<string, string>();
      folderIdMap.set("", projectId);

      for (const relFp of sortedFolders) {
        try {
          const lowerKey = normalizeDrivePathKey(relFp);
          const knownId = knownFolders?.[lowerKey];
          if (knownId) {
            folderIdMap.set(relFp, knownId);
            folderIdsByRelLower[lowerKey] = knownId;
            continue;
          }
          const folderId = await ensureDriveFolderPath(token, projectId, relFp);
          folderIdMap.set(relFp, folderId);
          folderIdsByRelLower[lowerKey] = folderId;
        } catch (err) {
          result.hadErrors = true;
          console.warn(`[GDrive] Failed to ensure folder ${relFp}:`, err);
        }
      }

      // 2. Upload all discovered media files into their respective Google Drive folders
      const CHUNK_SIZE = 3;
      for (let i = 0; i < discoveredFiles.length; i += CHUNK_SIZE) {
        const chunk = discoveredFiles.slice(i, i + CHUNK_SIZE);
        await Promise.all(
          chunk.map(async (fileItem) => {
            try {
              const lowerRel = normalizeDriveRelativePath(fileItem.relPath).toLowerCase();
              if (skipUploadLower?.has(lowerRel)) {
                result.uploadedMediaFiles.push(fileItem.relPath);
                return;
              }
              let targetFolderId = folderIdMap.get(fileItem.relFolderPath);
              if (!targetFolderId) {
                targetFolderId = await ensureDriveFolderPath(token, projectId, fileItem.relFolderPath);
                folderIdMap.set(fileItem.relFolderPath, targetFolderId);
              }

              const base64 = await electronAPI.readFileBase64(fileItem.fullPath);
              if (!base64) return;

              const byteCharacters = atob(base64.replace(/[\r\n\s]/g, ""));
              const byteNumbers = new Array(byteCharacters.length);
              for (let k = 0; k < byteCharacters.length; k++) {
                byteNumbers[k] = byteCharacters.charCodeAt(k);
              }
              const byteArray = new Uint8Array(byteNumbers);
              const blob = new Blob([byteArray]);

              const uploaded = await uploadDriveAttachmentFile(token, targetFolderId, blob, fileItem.name);
              uploadedMediaIdsByRelLower[lowerRel] = uploaded.id;
              result.uploadedMediaFiles.push(fileItem.relPath);
            } catch (fileErr) {
              result.hadErrors = true;
              console.warn(`[GDrive] Failed uploading media file ${fileItem.name}:`, fileErr);
            }
          })
        );
        if (i + CHUNK_SIZE < discoveredFiles.length) {
          await new Promise((r) => setTimeout(r, 200));
        }
      }
      return result;
    }

    // 2. Web File System Access API
    if (rootDirHandle) {
      const discoveredFolders = new Set<string>();
      const discoveredAllFiles = new Set<string>();
      const discoveredFiles: Array<{ name: string; file: File; relFolderPath: string; relPath: string }> = [];

      const scanWebFs = async (dirHandle: FileSystemDirectoryHandle, rel: string) => {
        try {
          const iterator =
            typeof (dirHandle as any).entries === "function"
              ? (dirHandle as any).entries()
              : (dirHandle as unknown as AsyncIterable<[string, FileSystemHandle]>);

          for await (const [name, handle] of iterator) {
            const lname = name.toLowerCase();
            if (lname.startsWith(".") || lname === "attachments" || IGNORED_DRIVE_SYNC_FOLDERS.has(lname)) {
              continue;
            }

            if (handle.kind === "directory") {
              const subRel = rel ? `${rel}/${name}` : name;
              discoveredFolders.add(subRel);
              await scanWebFs(handle as FileSystemDirectoryHandle, subRel);
            } else if (handle.kind === "file") {
              if (isIgnoredDiskFile(lname)) continue;
              const relPath = rel ? `${rel}/${name}` : name;
              discoveredAllFiles.add(relPath);
              const dotIdx = lname.lastIndexOf(".");
              const ext = dotIdx >= 0 ? lname.slice(dotIdx) : "";
              if (BINARY_IMAGE_EXT_SET.has(ext)) {
                const file = await (handle as FileSystemFileHandle).getFile();
                discoveredFiles.push({
                  name,
                  file,
                  relFolderPath: rel,
                  relPath,
                });
              }
            }
          }
        } catch (err) {
          result.hadErrors = true;
          console.warn("[GDrive] Error scanning Web FS folder:", rel, err);
        }
      };

      await scanWebFs(rootDirHandle, "");
      result.scanned = !result.hadErrors;
      result.folders = Array.from(discoveredFolders);
      result.allFiles = Array.from(discoveredAllFiles);

      const sortedFolders = Array.from(discoveredFolders).sort((a, b) => {
        const depthA = a.split("/").length;
        const depthB = b.split("/").length;
        if (depthA !== depthB) return depthA - depthB;
        return a.localeCompare(b);
      });

      const folderIdMap = new Map<string, string>();
      folderIdMap.set("", projectId);

      for (const relFp of sortedFolders) {
        try {
          const lowerKey = normalizeDrivePathKey(relFp);
          const knownId = knownFolders?.[lowerKey];
          if (knownId) {
            folderIdMap.set(relFp, knownId);
            folderIdsByRelLower[lowerKey] = knownId;
            continue;
          }
          const folderId = await ensureDriveFolderPath(token, projectId, relFp);
          folderIdMap.set(relFp, folderId);
          folderIdsByRelLower[lowerKey] = folderId;
        } catch (err) {
          result.hadErrors = true;
          console.warn(`[GDrive] Failed to ensure Web FS folder ${relFp}:`, err);
        }
      }

      for (const fileItem of discoveredFiles) {
        try {
          const lowerRel = normalizeDriveRelativePath(fileItem.relPath).toLowerCase();
          if (skipUploadLower?.has(lowerRel)) {
            result.uploadedMediaFiles.push(fileItem.relPath);
            continue;
          }
          let targetFolderId = folderIdMap.get(fileItem.relFolderPath);
          if (!targetFolderId) {
            targetFolderId = await ensureDriveFolderPath(token, projectId, fileItem.relFolderPath);
            folderIdMap.set(fileItem.relFolderPath, targetFolderId);
          }
          const uploaded = await uploadDriveAttachmentFile(token, targetFolderId, fileItem.file, fileItem.name);
          uploadedMediaIdsByRelLower[lowerRel] = uploaded.id;
          result.uploadedMediaFiles.push(fileItem.relPath);
        } catch (fileErr) {
          result.hadErrors = true;
          console.warn(`[GDrive] Failed uploading Web FS media file ${fileItem.name}:`, fileErr);
        }
      }
    }
  } catch (err) {
    result.hadErrors = true;
    console.warn("[GDrive] syncWorkspaceMediaAndFoldersToDrive error:", err);
  }
  return result;
}

// Download missing attachment files from Google Drive attachments/ folder into local attachments/ directory
export async function syncDriveAttachmentsToLocal(
  token: string,
  attachmentsFolderId: string,
  rootDirHandle?: FileSystemDirectoryHandle | null,
  targetElectronPath?: string | null,
  options?: { skipAttachmentIdsByLowerName?: Record<string, string> }
): Promise<{ downloadedNames: string[]; hadErrors: boolean }> {
  const downloadedNames: string[] = [];
  let hadErrors = false;
  try {
    const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
    const electronWsPath = targetElectronPath || null;

    if (!rootDirHandle && !electronWsPath) return { downloadedNames, hadErrors };

    const driveFiles = await listDriveChildren(
      token,
      attachmentsFolderId,
      "files(id,name,mimeType)"
    );
    const skipIds = options?.skipAttachmentIdsByLowerName;
    const isSafeAttachmentName = (name: string) =>
      Boolean(name) &&
      !name.startsWith(".") &&
      !name.includes("/") &&
      !name.includes("\\") &&
      !name.includes("\0") &&
      name !== "." &&
      name !== "..";

    // 1. Electron Desktop mode
    if (electronWsPath && electronAPI?.readDirectoryFiles && (electronAPI?.writeFileBase64 || electronAPI?.writeFileBuffer)) {
      const attachmentsPath = `${electronWsPath}/attachments`;
      let existingEntries: Array<{ name: string }> = [];
      try {
        existingEntries = (await electronAPI.readDirectoryFiles(attachmentsPath)) || [];
      } catch {
        existingEntries = [];
      }
      const existingNames = new Set(existingEntries.map((e) => e.name.toLowerCase()));

      for (const item of driveFiles) {
        if (item.mimeType?.startsWith("application/vnd.google-apps.")) continue;
        if (!isSafeAttachmentName(item.name)) continue;
        const lower = item.name.toLowerCase();
        if (existingNames.has(lower)) continue;
        if (skipIds && skipIds[lower] === item.id) continue;
        try {
          const fileRes = await fetchWithRetry(`${BASE_URL}/files/${item.id}?alt=media`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (fileRes.ok) {
            const arrayBuffer = await fileRes.arrayBuffer();
            const bytes = new Uint8Array(arrayBuffer);
            const fullPath = `${attachmentsPath}/${item.name}`;
            let written = false;
            if (electronAPI.writeFileBuffer) {
              written = Boolean(await electronAPI.writeFileBuffer({ fullPath, buffer: bytes }));
            } else if (bytes.length > 0 && electronAPI.writeFileBase64) {
              let binaryStr = "";
              const CHUNK = 8192;
              for (let i = 0; i < bytes.length; i += CHUNK) {
                binaryStr += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
              }
              const b64 = btoa(binaryStr);
              written = Boolean(await electronAPI.writeFileBase64({ fullPath, base64: b64 }));
            } else if (electronAPI.writeFileContent) {
              written = Boolean(await electronAPI.writeFileContent({ fullPath, content: "" }));
            }
            if (written) {
              downloadedNames.push(item.name);
              existingNames.add(lower);
            }
          } else {
            hadErrors = true;
          }
        } catch (err) {
          hadErrors = true;
          console.warn(`Failed to download attachment ${item.name} from Drive (Electron):`, err);
        }
      }
    }

    // 2. Web File System Access API mode
    if (rootDirHandle) {
      const attachmentsDir = await rootDirHandle.getDirectoryHandle("attachments", { create: true });
      for (const item of driveFiles) {
        if (item.mimeType?.startsWith("application/vnd.google-apps.")) continue;
        if (!isSafeAttachmentName(item.name)) continue;
        const lower = item.name.toLowerCase();
        if (skipIds && skipIds[lower] === item.id) continue;
        try {
          await attachmentsDir.getFileHandle(item.name, { create: false });
        } catch {
          try {
            const fileRes = await fetchWithRetry(`${BASE_URL}/files/${item.id}?alt=media`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (fileRes.ok) {
              const blob = await fileRes.blob();
              const localHandle = await attachmentsDir.getFileHandle(item.name, { create: true });
              const writable = await localHandle.createWritable();
              await writable.write(blob);
              await writable.close();
              downloadedNames.push(item.name);
            } else {
              hadErrors = true;
            }
          } catch (err) {
            hadErrors = true;
            console.warn(`Failed to download attachment ${item.name} from Drive:`, err);
          }
        }
      }
    }
  } catch {
    hadErrors = true;
  }
  return { downloadedNames, hadErrors };
}

// Rename any Drive file or folder to exactName without forcing a .md suffix
export async function renameDriveItemExact(
  token: string,
  driveItemId: string,
  exactName: string
): Promise<DriveFileItem> {
  const cleanName = exactName.trim();
  const res = await fetchWithRetry(`${BASE_URL}/files/${driveItemId}?fields=id,name,mimeType,modifiedTime,parents`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name: cleanName }),
  });

  if (!res.ok) {
    throw new Error(`Failed to rename Drive item (${res.status})`);
  }

  return (await res.json()) as DriveFileItem;
}

// Rename file on Google Drive without changing ID
export async function renameDriveFile(token: string, driveFileId: string, newFileName: string): Promise<DriveFileItem> {
  const trimmed = newFileName.trim();
  const hasExtension = /\.[a-zA-Z0-9]{1,10}$/.test(trimmed);
  const cleanName = hasExtension ? trimmed : `${trimmed}.md`;

  return await renameDriveItemExact(token, driveFileId, cleanName);
}

// Move a Drive file or folder to a new parent folder (and optionally rename it atomically)
export async function moveDriveItem(
  token: string,
  driveItemId: string,
  targetParentId: string,
  options?: { newName?: string; currentParents?: string[] }
): Promise<DriveFileItem> {
  let existingParents = options?.currentParents;
  if (!existingParents) {
    const checkRes = await fetchWithRetry(`${BASE_URL}/files/${driveItemId}?fields=id,trashed,parents`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!checkRes.ok) {
      throw new Error(`Failed to inspect Drive item before move (${checkRes.status})`);
    }
    const checkData = await checkRes.json();
    if (checkData.trashed) {
      throw new Error(`Cannot move trashed Drive item (${driveItemId})`);
    }
    existingParents = Array.isArray(checkData.parents) ? checkData.parents : [];
  }

  const removeParents = existingParents.filter((p) => p !== targetParentId);
  const params = new URLSearchParams({
    fields: "id,name,mimeType,modifiedTime,parents",
  });
  if (!existingParents.includes(targetParentId)) {
    params.set("addParents", targetParentId);
  }
  if (removeParents.length > 0) {
    params.set("removeParents", removeParents.join(","));
  }

  const body: Record<string, string> = {};
  if (options?.newName && options.newName.trim()) {
    body.name = options.newName.trim();
  }

  const res = await fetchWithRetry(`${BASE_URL}/files/${driveItemId}?${params.toString()}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Failed to move Drive item (${res.status})`);
  }

  return (await res.json()) as DriveFileItem;
}

// Move file to Google Drive Trash (soft delete with recovery path)
export async function trashDriveFile(token: string, driveFileId: string): Promise<void> {
  const res = await fetchWithRetry(`${BASE_URL}/files/${driveFileId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ trashed: true }),
  });

  if (!res.ok && res.status !== 404) {
    throw new Error(`Failed to move Drive file to Trash (${res.status})`);
  }
}

/**
 * Restores a previously trashed Google Drive file or folder from Trash (`trashed: false`),
 * keeping its original Drive ID, webViewLink, and sharing permissions intact when still present.
 */
export async function untrashDriveFile(token: string, driveFileId: string): Promise<boolean> {
  if (!driveFileId) return false;
  try {
    const res = await fetchWithRetry(`${BASE_URL}/files/${driveFileId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ trashed: false }),
    });
    return res.ok;
  } catch (err) {
    console.warn(`Failed to untrash Drive item ${driveFileId}:`, err);
    return false;
  }
}

/**
 * Reconciles Google Drive workspace folder against the authoritative local workspace tree:
 * - Moves any remote files and folders not present locally to Google Drive Trash
 * - Preserves protected root system folders (`attachments`, `.luno`)
 * - Aligns exact filename/folder casing when renamed case-only locally
 */
export async function reconcileDriveWorkspace(
  token: string,
  projectFolderId: string,
  expected: {
    folderPaths: Iterable<string>;
    filePaths: Iterable<string>;
  }
): Promise<DriveReconcileResult> {
  const expectedFolderByLower = new Map<string, string>();
  const expectedFileByLower = new Map<string, string>();

  const registerFolderChain = (rawFolderPath: string) => {
    const norm = normalizeDriveRelativePath(rawFolderPath);
    if (!norm) return;
    const parts = norm.split("/").filter(Boolean);
    if (parts.length === 0) return;
    const firstLower = parts[0].toLowerCase();
    if (firstLower === "attachments" || firstLower === ".luno") return;

    let cur = "";
    for (const part of parts) {
      cur = cur ? `${cur}/${part}` : part;
      const lowerKey = cur.toLowerCase();
      if (!expectedFolderByLower.has(lowerKey)) {
        expectedFolderByLower.set(lowerKey, part);
      }
    }
  };

  for (const fp of expected.folderPaths) {
    registerFolderChain(fp);
  }

  for (const filePath of expected.filePaths) {
    const norm = normalizeDriveRelativePath(filePath);
    if (!norm) continue;
    const parts = norm.split("/").filter(Boolean);
    if (parts.length === 0) continue;
    const firstLower = parts[0].toLowerCase();
    if (firstLower === "attachments" || firstLower === ".luno") continue;

    if (parts.length > 1) {
      registerFolderChain(parts.slice(0, -1).join("/"));
    }
    const fileName = parts[parts.length - 1];
    expectedFileByLower.set(norm.toLowerCase(), fileName);
  }

  let trashedFiles = 0;
  let trashedFolders = 0;
  let renamedItems = 0;

  async function reconcileFolder(folderId: string, currentPath: string): Promise<void> {
    const items = await listDriveChildren(
      token,
      folderId,
      "files(id,name,mimeType,modifiedTime)"
    );

    // Sort newest first so if duplicate names exist in the same Drive folder we keep the newest and trash extras
    items.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());

    const keptFolders = new Set<string>();
    const keptFiles = new Set<string>();

    for (const item of items) {
      const isFolder = item.mimeType === "application/vnd.google-apps.folder";
      const lname = item.name.toLowerCase();

      // Never delete or rename protected system root folders or ignored cache/build folders
      if (!currentPath && isFolder && (lname === "attachments" || lname === ".luno")) {
        continue;
      }
      if (isFolder && (item.name.startsWith(".") || IGNORED_DRIVE_SYNC_FOLDERS.has(lname))) {
        continue;
      }
      if (!isFolder && isIgnoredDriveSyncFileName(item.name)) {
        continue;
      }

      const relPath = currentPath ? `${currentPath}/${item.name}` : item.name;
      const lowerRel = relPath.toLowerCase();

      if (isFolder) {
        const expectedSegmentName = expectedFolderByLower.get(lowerRel);
        if (!expectedSegmentName || keptFolders.has(lowerRel)) {
          await trashDriveFile(token, item.id);
          trashedFolders++;
        } else {
          keptFolders.add(lowerRel);
          if (item.name !== expectedSegmentName) {
            await renameDriveItemExact(token, item.id, expectedSegmentName);
            renamedItems++;
          }
          await reconcileFolder(item.id, relPath);
        }
      } else {
        const expectedFileName = expectedFileByLower.get(lowerRel);
        if (!expectedFileName || keptFiles.has(lowerRel)) {
          await trashDriveFile(token, item.id);
          trashedFiles++;
        } else {
          keptFiles.add(lowerRel);
          if (item.name !== expectedFileName) {
            await renameDriveItemExact(token, item.id, expectedFileName);
            renamedItems++;
          }
        }
      }
    }
  }

  await reconcileFolder(projectFolderId, "");

  if (trashedFolders > 0 || renamedItems > 0) {
    clearFolderPathCache();
  }

  return { trashedFiles, trashedFolders, renamedItems };
}

// Helper to clean duplicate folders recursively under parentFolderId
async function cleanDuplicateFoldersRecursively(token: string, parentFolderId: string): Promise<number> {
  let trashed = 0;
  try {
    const q = `'${parentFolderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const res = await fetch(`${BASE_URL}/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&pageSize=1000`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      const subfolders = (data.files || []) as DriveFileItem[];
      const byName = new Map<string, DriveFileItem[]>();

      for (const f of subfolders) {
        const lower = f.name.toLowerCase();
        if (!byName.has(lower)) byName.set(lower, []);
        byName.get(lower)!.push(f);
      }

      for (const [, group] of byName) {
        let primary = group[0];
        if (group.length > 1) {
          group.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
          primary = group[0];
          for (let i = 1; i < group.length; i++) {
            await mergeAndTrashDuplicateFolder(token, primary.id, group[i].id);
            trashed++;
          }
        }
        // Recursively clean children folders
        trashed += await cleanDuplicateFoldersRecursively(token, primary.id);
      }
    }
  } catch (err) {
    console.warn("Recursive folder clean error:", err);
  }
  return trashed;
}

// Clean up duplicate files and folders in Luno/Workspace/ (Merge duplicate folders, keep newest files)
export async function cleanDriveDuplicates(token: string, notesFolderId: string, parentFolderId?: string): Promise<number> {
  try {
    let trashedCount = 0;

    // 1. Clean duplicate subfolders recursively inside notesFolderId (Workspace/)
    trashedCount += await cleanDuplicateFoldersRecursively(token, notesFolderId);

    // 2. Clean duplicate files inside notes/ (by relative path and name) and trash corrupted binary .md files
    const files = await listDriveNoteFiles(token, notesFolderId);
    const filesByPathAndName = new Map<string, DriveFileItem[]>();

    for (const f of files) {
      // Trash any accidental *.jpg.md, *.png.md files created in the past
      if (/\.(png|jpe?g|gif|webp|svg|bmp|ico|pdf|mp4|mp3|zip)\.md$/i.test(f.name)) {
        await trashDriveFile(token, f.id);
        trashedCount++;
        continue;
      }

      const isGoogleNative = typeof f.mimeType === "string" && f.mimeType.startsWith("application/vnd.google-apps.");
      const pathKey = `${normalizeDrivePathKey(f.folderPath)}/${normalizeDrivePathKey(f.name)}::${isGoogleNative ? "gapp" : "file"}`;
      if (!filesByPathAndName.has(pathKey)) {
        filesByPathAndName.set(pathKey, []);
      }
      filesByPathAndName.get(pathKey)!.push(f);
    }

    for (const [, group] of filesByPathAndName) {
      if (group.length > 1) {
        group.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
        for (let i = 1; i < group.length; i++) {
          await trashDriveFile(token, group[i].id);
          trashedCount++;
        }
      }
    }

    // 3. Clean duplicate folders inside parentFolderId if provided (e.g. Luno/ root)
    if (parentFolderId) {
      trashedCount += await cleanDuplicateFoldersRecursively(token, parentFolderId);

      // If active workspace is different from legacy "My Luno Project", merge & trash legacy folder
      try {
        const qLegacy = `'${parentFolderId}' in parents and name = 'My Luno Project' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
        const resLegacy = await fetch(`${BASE_URL}/files?q=${encodeURIComponent(qLegacy)}&fields=files(id,name)`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resLegacy.ok) {
          const dataLegacy = await resLegacy.json();
          const legacyFolders = (dataLegacy.files || []) as DriveFileItem[];
          for (const lf of legacyFolders) {
            if (lf.id !== notesFolderId) {
              await mergeAndTrashDuplicateFolder(token, notesFolderId, lf.id);
              trashedCount++;
            }
          }
        }
      } catch (err) {
        console.warn("Legacy folder cleanup error:", err);
      }
    }

    return trashedCount;
  } catch (err) {
    console.warn("Error cleaning Drive duplicates:", err);
    return 0;
  }
}

/**
 * Ensure Luno/ and Luno/Workspaces/ exist without creating any workspace folder.
 * Also cleans any dummy folders named "Default", "Google Drive", or "My Luno Project".
 */
export async function ensureWorkspacesRootOnly(token: string): Promise<string> {
  let rootId = await findFolder(token, "Luno", "root");
  if (!rootId) {
    rootId = await createFolder(token, "Luno", "root");
  }

  let workspacesId = await findFolder(token, "Workspaces", rootId);
  if (!workspacesId) {
    workspacesId = await createFolder(token, "Workspaces", rootId);
  }

  // Clean any erroneous/dummy folders named "Default", "Google Drive", or "My Luno Project" inside Workspaces/
  try {
    const qDummy = `'${workspacesId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const resDummy = await fetch(`${BASE_URL}/files?q=${encodeURIComponent(qDummy)}&fields=files(id,name)&pageSize=100`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resDummy.ok) {
      const dataDummy = await resDummy.json();
      const dummyFolders = (dataDummy.files || []) as DriveFileItem[];
      for (const df of dummyFolders) {
        const lower = df.name.toLowerCase().trim();
        if (lower === "default" || lower === "google drive" || lower === "my luno project") {
          void trashDriveFile(token, df.id);
        }
      }
    }
  } catch (err) {
    console.warn("Dummy folder clean error:", err);
  }

  return workspacesId;
}

/**
 * List all workspaces inside Luno/Workspaces/ on Google Drive.
 * For each workspace, reads .luno/workspace.json or generates one if not present.
 */
export async function listCloudWorkspaces(token: string): Promise<Array<{
  folderId: string;
  name: string;
  workspaceId: string;
  modifiedTime: string;
}>> {
  // 1. Ensure Luno/Workspaces hierarchy exists without creating any dummy workspace folder
  const workspacesFolderId = await ensureWorkspacesRootOnly(token);

  // 2. Query all folders inside Luno/Workspaces/
  const q = `'${workspacesFolderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const url = `${BASE_URL}/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&pageSize=100`;

  const res = await fetchWithRetry(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw new Error(`Failed to list cloud workspaces (${res.status})`);
  }

  const data = await res.json();
  const folderList: DriveFileItem[] = data.files || [];
  const localManifests = await getAllKnownLocalManifests();

  const results: Array<{
    folderId: string;
    name: string;
    workspaceId: string;
    modifiedTime: string;
  }> = [];

  for (const folder of folderList) {
    const lowerName = folder.name.toLowerCase().trim();
    if (
      folder.name === ".luno" ||
      folder.name === "attachments" ||
      folder.name === "Workspaces" ||
      lowerName === "default" ||
      lowerName === "google drive" ||
      lowerName === "my luno project"
    ) {
      continue;
    }

    let wsId = "";
    try {
      // Find .luno inside this workspace folder
      const lunoMetaId = await findFolder(token, ".luno", folder.id);
      if (lunoMetaId) {
        const qManifest = `'${lunoMetaId}' in parents and name = 'workspace.json' and trashed = false`;
        const resManifest = await fetch(`${BASE_URL}/files?q=${encodeURIComponent(qManifest)}&fields=files(id,name)&pageSize=1`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resManifest.ok) {
          const dataManifest = await resManifest.json();
          const manifestFile = dataManifest.files?.[0];
          if (manifestFile) {
            const raw = await fetchDriveFileContent(token, manifestFile.id);
            const parsed = JSON.parse(raw);
            if (parsed?.id) {
              wsId = parsed.id;
            }
          }
        }
      }
    } catch {
      // Ignore read error
    }

    if (!wsId) {
      // If workspace.json does not exist yet on Drive, create it
      try {
        let metaId = await findFolder(token, ".luno", folder.id);
        if (!metaId) {
          metaId = await createFolder(token, ".luno", folder.id);
        }
        wsId = `ws_${crypto.randomUUID()}`;
        const manifest = {
          id: wsId,
          name: folder.name,
          version: 1,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await uploadDriveNoteFile(token, metaId, "workspace.json", JSON.stringify(manifest, null, 2));
      } catch {
        wsId = `ws_${folder.id.slice(0, 12)}`;
      }
    }

    results.push({
      folderId: folder.id,
      name: folder.name,
      workspaceId: wsId,
      modifiedTime: folder.modifiedTime,
    });
  }

  return results.sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime());
}

/**
 * Create a new workspace inside Luno/Workspaces/[workspaceName]
 */
export async function createCloudWorkspace(
  token: string,
  workspaceName: string,
  welcomeContent?: string | null
): Promise<{ folderId: string; workspaceId: string; name: string }> {
  const cleanName = workspaceName.trim() || "Workspace";
  const structure = await ensureLunoFolderStructure(token, cleanName);
  const projectId = structure.projectId;
  const lunoMetaId = structure.lunoMetaId;

  // Create .luno/workspace.json
  const workspaceId = `ws_${crypto.randomUUID()}`;
  const manifest = {
    id: workspaceId,
    name: cleanName,
    version: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await uploadDriveNoteFile(token, lunoMetaId, "workspace.json", JSON.stringify(manifest, null, 2));

  // Create Welcome.md if requested
  const contentToUpload = welcomeContent === undefined
    ? getWelcomeNoteContent("en", cleanName)
    : welcomeContent;

  if (contentToUpload) {
    await uploadDriveNoteFile(
      token,
      projectId,
      WELCOME_NOTE_FILENAME,
      contentToUpload
    );
  }

  return {
    folderId: projectId,
    workspaceId,
    name: cleanName,
  };
}

export interface DriveItemPublicShareInfo {
  hasAuthoritativePermissions: boolean;
  isPubliclyShared: boolean;
  isDirectlyShared: boolean;
  shareLink?: string;
}

/**
 * Inspects a Drive item's `permissions` payload to determine whether public link sharing (`type: "anyone"`)
 * is enabled directly on the item or inherited from a parent folder.
 */
export function getDriveItemPublicShareInfo(
  item: Pick<DriveFileItem, "id" | "mimeType" | "webViewLink" | "shared" | "permissions">
): DriveItemPublicShareInfo {
  if (!Array.isArray(item.permissions)) {
    return {
      hasAuthoritativePermissions: false,
      isPubliclyShared: false,
      isDirectlyShared: false,
    };
  }

  const anyonePerms = item.permissions.filter((p) => p?.type === "anyone");
  if (anyonePerms.length === 0) {
    return {
      hasAuthoritativePermissions: true,
      isPubliclyShared: false,
      isDirectlyShared: false,
    };
  }

  const isDirectlyShared = anyonePerms.some((perm) => {
    if (!Array.isArray(perm.permissionDetails) || perm.permissionDetails.length === 0) {
      return true;
    }
    return perm.permissionDetails.some((detail) => !detail?.inherited);
  });

  const isFolder = item.mimeType === "application/vnd.google-apps.folder";
  const shareLink =
    item.webViewLink ||
    (isFolder
      ? `https://drive.google.com/drive/folders/${item.id}?usp=sharing`
      : `https://drive.google.com/file/d/${item.id}/view?usp=sharing`);

  return {
    hasAuthoritativePermissions: true,
    isPubliclyShared: true,
    isDirectlyShared,
    shareLink,
  };
}

export interface DriveWorkspaceShareSnapshot {
  hasAuthoritativePermissions: boolean;
  files: Record<string, { driveId: string; shareLink: string }>;
  folders: Record<string, { driveId: string; shareLink: string }>;
}

/**
 * Queries the workspace Drive tree (including the workspace root folder) to discover
 * directly publicly shared files and folders.
 */
export async function fetchWorkspaceDriveShareStatus(
  token: string,
  projectFolderId: string
): Promise<DriveWorkspaceShareSnapshot> {
  const files: Record<string, { driveId: string; shareLink: string }> = {};
  const folders: Record<string, { driveId: string; shareLink: string }> = {};
  let hasAuthoritativePermissions = false;

  // 1. Check workspace root folder permissions
  try {
    const rootRes = await fetchWithRetry(
      `${BASE_URL}/files/${projectFolderId}?fields=id,mimeType,webViewLink,shared,permissions(id,type,role,permissionDetails(inherited,inheritedFrom))`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (rootRes.ok) {
      const rootData = (await rootRes.json()) as DriveFileItem;
      const rootInfo = getDriveItemPublicShareInfo({
        ...rootData,
        id: rootData.id || projectFolderId,
        mimeType: rootData.mimeType || "application/vnd.google-apps.folder",
      });
      if (rootInfo.hasAuthoritativePermissions) {
        hasAuthoritativePermissions = true;
      }
      if (rootInfo.isDirectlyShared && rootInfo.shareLink) {
        folders["__opened_root__"] = {
          driveId: projectFolderId,
          shareLink: rootInfo.shareLink,
        };
      }
    }
  } catch (err) {
    console.warn("Could not inspect root workspace folder share status:", err);
  }

  // 2. Scan workspace files and subfolders
  const tree = await listDriveWorkspaceTree(token, projectFolderId);
  for (const folder of tree.folders) {
    const info = getDriveItemPublicShareInfo(folder);
    if (info.hasAuthoritativePermissions) {
      hasAuthoritativePermissions = true;
    }
    if (info.isDirectlyShared && info.shareLink) {
      const normPath = normalizeDriveRelativePath(folder.folderPath);
      if (normPath) {
        folders[normPath] = {
          driveId: folder.id,
          shareLink: info.shareLink,
        };
      }
    }
  }

  for (const file of tree.files) {
    const info = getDriveItemPublicShareInfo(file);
    if (info.hasAuthoritativePermissions) {
      hasAuthoritativePermissions = true;
    }
    if (info.isDirectlyShared && info.shareLink) {
      const folderPart = normalizeDriveRelativePath(file.folderPath);
      const relPath = folderPart ? `${folderPart}/${file.name}` : file.name;
      if (relPath) {
        files[relPath] = {
          driveId: file.id,
          shareLink: info.shareLink,
        };
      }
    }
  }

  return { hasAuthoritativePermissions, files, folders };
}

async function createDrivePublicShareLink(
  token: string,
  itemId: string,
  kind: "file" | "folder"
): Promise<string> {
  // 1. Create permission 'anyone with link' has 'reader' role
  try {
    const permUrl = `${BASE_URL}/files/${itemId}/permissions`;
    const permRes = await fetchWithRetry(permUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        role: "reader",
        type: "anyone",
        allowFileDiscovery: false,
      }),
    });
    if (!permRes.ok && permRes.status !== 409) {
      console.warn(`Google Drive share permission response (${permRes.status}) for ${kind} ${itemId}`);
    }
  } catch (err) {
    console.warn("Could not create public reader permission (might already exist):", err);
  }

  // 2. Fetch webViewLink
  try {
    const getUrl = `${BASE_URL}/files/${itemId}?fields=webViewLink,webContentLink,name,mimeType`;
    const res = await fetchWithRetry(getUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.ok) {
      const data = await res.json();
      if (data.webViewLink) {
        return data.webViewLink;
      }
    }
  } catch (err) {
    console.warn(`Could not fetch ${kind} webViewLink:`, err);
  }

  // Default fallback share link
  return kind === "folder"
    ? `https://drive.google.com/drive/folders/${itemId}?usp=sharing`
    : `https://drive.google.com/file/d/${itemId}/view?usp=sharing`;
}

/**
 * Enables public view permission (anyone with link can view) and returns the shareable webViewLink for a Google Drive file.
 */
export async function getDriveFileShareLink(token: string, fileId: string): Promise<string> {
  return createDrivePublicShareLink(token, fileId, "file");
}

/**
 * Enables public view permission (anyone with link can view) and returns the shareable webViewLink for a Google Drive folder.
 */
export async function getDriveFolderShareLink(token: string, folderId: string): Promise<string> {
  return createDrivePublicShareLink(token, folderId, "folder");
}

/**
 * Checks if a Google Drive file or folder has public view permissions enabled.
 */
export async function checkDriveFileShareStatus(token: string, fileId: string): Promise<{ isShared: boolean; shareLink?: string; permissionId?: string }> {
  try {
    const permUrl = `${BASE_URL}/files/${fileId}/permissions?fields=permissions(id,type,role)`;
    const res = await fetchWithRetry(permUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      const anyonePerm = (data.permissions || []).find((p: any) => p.type === "anyone");
      if (anyonePerm) {
        const shareLink = `https://drive.google.com/file/d/${fileId}/view?usp=sharing`;
        return { isShared: true, shareLink, permissionId: anyonePerm.id };
      }
    }
  } catch (err) {
    console.warn("Could not check drive file permissions:", err);
  }
  return { isShared: false };
}

/**
 * Revokes public view permission for a Google Drive file or folder, making it private again.
 */
export async function revokeDriveFileShare(token: string, fileId: string): Promise<boolean> {
  try {
    const permUrl = `${BASE_URL}/files/${fileId}/permissions?fields=permissions(id,type,role)`;
    const res = await fetchWithRetry(permUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      const anyonePerms = (data.permissions || []).filter((p: any) => p.type === "anyone");
      for (const perm of anyonePerms) {
        await fetchWithRetry(`${BASE_URL}/files/${fileId}/permissions/${perm.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      return true;
    }
  } catch (err) {
    console.warn("Could not revoke drive file permissions:", err);
  }
  return false;
}

/**
 * Revokes public view permission for a Google Drive folder, making it private again.
 */
export async function revokeDriveFolderShare(token: string, folderId: string): Promise<boolean> {
  return revokeDriveFileShare(token, folderId);
}
