import { describe, it, expect } from "vitest";
import {
  ACTIVE_CLOUD_WORKSPACE_STORAGE_KEY,
  WORKSPACE_CLOSED_STORAGE_KEY,
  calculateWorkspaceStatus,
  generateWorkspaceId,
  markCloudWorkspaceActive,
  markLocalWorkspaceActive,
  markWorkspaceClosed,
  resolveStartupCloudWorkspaceName,
  WorkspaceManifest,
} from "./workspaceIdentity";

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe("workspaceIdentity", () => {
  it("generates a unique workspace ID with ws_ prefix", () => {
    const id1 = generateWorkspaceId();
    const id2 = generateWorkspaceId();
    expect(id1.startsWith("ws_")).toBe(true);
    expect(id2.startsWith("ws_")).toBe(true);
    expect(id1).not.toBe(id2);
  });

  describe("calculateWorkspaceStatus", () => {
    it("returns 'cloud_only' when no local workspace manifest exists", () => {
      const status = calculateWorkspaceStatus("ws_12345", null);
      expect(status).toBe("cloud_only");
    });

    it("returns 'cloud_only' when local workspace has a different workspace ID", () => {
      const localManifest: WorkspaceManifest = {
        id: "ws_local_999",
        name: "University",
      };
      // Same name, different ID -> must be cloud_only!
      const status = calculateWorkspaceStatus("ws_cloud_111", localManifest);
      expect(status).toBe("cloud_only");
    });

    it("returns 'connected' when local and cloud have matching workspace ID and are in-sync", () => {
      const localManifest: WorkspaceManifest = {
        id: "ws_matching_123",
        name: "University",
      };
      const status = calculateWorkspaceStatus("ws_matching_123", localManifest);
      expect(status).toBe("connected");
    });

    it("returns 'differs' when matching ID has un-synced/divergent differences", () => {
      const localManifest: WorkspaceManifest = {
        id: "ws_matching_123",
        name: "University",
      };
      const status = calculateWorkspaceStatus("ws_matching_123", localManifest, {
        isDiffering: true,
      });
      expect(status).toBe("differs");
    });
  });

  describe("startup cloud workspace resolution", () => {
    it("returns null on restart after closing a workspace even when Google Drive sync is still connected", () => {
      const storage = createMemoryStorage({
        luno_last_workspace_name: "My Notes",
        [ACTIVE_CLOUD_WORKSPACE_STORAGE_KEY]: "My Notes",
      });

      markWorkspaceClosed(storage);

      expect(storage.getItem(WORKSPACE_CLOSED_STORAGE_KEY)).toBe("true");
      expect(storage.getItem(ACTIVE_CLOUD_WORKSPACE_STORAGE_KEY)).toBeNull();
      expect(storage.getItem("luno_last_workspace_name")).toBeNull();
      expect(
        resolveStartupCloudWorkspaceName({
          storageMode: "gdrive",
          isGoogleDriveConnected: true,
          storage,
        })
      ).toBeNull();
    });

    it("returns null when no cloud workspace name was persisted (never fabricates 'Google Drive')", () => {
      const storage = createMemoryStorage();

      expect(
        resolveStartupCloudWorkspaceName({
          storageMode: "gdrive",
          isGoogleDriveConnected: true,
          storage,
        })
      ).toBeNull();
    });

    it("restores an active cloud workspace on restart when it was not closed", () => {
      const storage = createMemoryStorage();

      markCloudWorkspaceActive("Research Cloud", storage);

      expect(storage.getItem(WORKSPACE_CLOSED_STORAGE_KEY)).toBeNull();
      expect(
        resolveStartupCloudWorkspaceName({
          storageMode: "gdrive",
          isGoogleDriveConnected: true,
          storage,
        })
      ).toBe("Research Cloud");
    });

    it("clears closed flag when opening a cloud workspace after a previous close", () => {
      const storage = createMemoryStorage();

      markWorkspaceClosed(storage);
      markCloudWorkspaceActive("Google Drive", storage);

      expect(
        resolveStartupCloudWorkspaceName({
          storageMode: "gdrive",
          isGoogleDriveConnected: true,
          storage,
        })
      ).toBe("Google Drive");
    });

    it("preserves backward compatibility for legacy active cloud workspaces with luno_last_workspace_name", () => {
      const storage = createMemoryStorage({
        luno_last_workspace_name: "Legacy Cloud Vault",
      });

      expect(
        resolveStartupCloudWorkspaceName({
          storageMode: "gdrive",
          isGoogleDriveConnected: true,
          storage,
        })
      ).toBe("Legacy Cloud Vault");
    });

    it("clears both closed and active-cloud markers when opening a local workspace", () => {
      const storage = createMemoryStorage({
        [WORKSPACE_CLOSED_STORAGE_KEY]: "true",
        [ACTIVE_CLOUD_WORKSPACE_STORAGE_KEY]: "Old Cloud",
      });

      markLocalWorkspaceActive(storage);

      expect(storage.getItem(WORKSPACE_CLOSED_STORAGE_KEY)).toBeNull();
      expect(storage.getItem(ACTIVE_CLOUD_WORKSPACE_STORAGE_KEY)).toBeNull();
    });

    it("returns null when storageMode is local or Google Drive is disconnected", () => {
      const storage = createMemoryStorage();
      markCloudWorkspaceActive("Research Cloud", storage);

      expect(
        resolveStartupCloudWorkspaceName({
          storageMode: "local",
          isGoogleDriveConnected: true,
          storage,
        })
      ).toBeNull();

      expect(
        resolveStartupCloudWorkspaceName({
          storageMode: "gdrive",
          isGoogleDriveConnected: false,
          storage,
        })
      ).toBeNull();
    });
  });
});
