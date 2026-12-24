import { describe, expect, it, vi, afterEach } from "vitest";
import {
  fetchWorkspaceDriveShareStatus,
  getDriveFileShareLink,
  getDriveFolderShareLink,
  getDriveItemPublicShareInfo,
  revokeDriveFolderShare,
  untrashDriveFile,
} from "./googleDriveApi";

describe("Google Drive folder & file sharing API", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("enables public reader permission and returns Drive webViewLink for a folder", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/files/folder-123/permissions") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        expect(body).toEqual({ role: "reader", type: "anyone", allowFileDiscovery: false });
        return new Response(JSON.stringify({ id: "anyoneWithLink" }), { status: 200 });
      }
      if (url.includes("/files/folder-123?fields=")) {
        return new Response(
          JSON.stringify({
            webViewLink: "https://drive.google.com/drive/folders/folder-123?usp=sharing",
          }),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const link = await getDriveFolderShareLink("token-abc", "folder-123");
    expect(link).toBe("https://drive.google.com/drive/folders/folder-123?usp=sharing");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back to canonical Drive folder/file share URLs when webViewLink is omitted", async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({}), { status: 200 })) as unknown as typeof fetch;

    const folderLink = await getDriveFolderShareLink("token-abc", "folder-fallback");
    expect(folderLink).toBe("https://drive.google.com/drive/folders/folder-fallback?usp=sharing");

    const fileLink = await getDriveFileShareLink("token-abc", "file-fallback");
    expect(fileLink).toBe("https://drive.google.com/file/d/file-fallback/view?usp=sharing");
  });

  it("revokes public anyone permissions on a folder", async () => {
    const deletedUrls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/files/folder-99/permissions?fields=")) {
        return new Response(
          JSON.stringify({
            permissions: [
              { id: "owner-1", type: "user", role: "owner" },
              { id: "anyone-1", type: "anyone", role: "reader" },
            ],
          }),
          { status: 200 }
        );
      }
      if (init?.method === "DELETE") {
        deletedUrls.push(url);
        return new Response(null, { status: 204 });
      }
      return new Response("Not found", { status: 404 });
    }) as unknown as typeof fetch;

    const ok = await revokeDriveFolderShare("token-abc", "folder-99");
    expect(ok).toBe(true);
    expect(deletedUrls).toEqual(["https://www.googleapis.com/drive/v3/files/folder-99/permissions/anyone-1"]);
  });

  it("classifies direct vs inherited public permissions accurately", () => {
    // Missing permissions field -> non-authoritative
    expect(
      getDriveItemPublicShareInfo({
        id: "f1",
        mimeType: "text/markdown",
      })
    ).toEqual({
      hasAuthoritativePermissions: false,
      isPubliclyShared: false,
      isDirectlyShared: false,
    });

    // Direct anyone permission
    expect(
      getDriveItemPublicShareInfo({
        id: "f2",
        mimeType: "application/vnd.google-apps.folder",
        permissions: [
          { id: "anyoneWithLink", type: "anyone", role: "reader", permissionDetails: [{ inherited: false }] },
        ],
      })
    ).toEqual({
      hasAuthoritativePermissions: true,
      isPubliclyShared: true,
      isDirectlyShared: true,
      shareLink: "https://drive.google.com/drive/folders/f2?usp=sharing",
    });

    // Inherited-only anyone permission (e.g. file inside a shared folder)
    expect(
      getDriveItemPublicShareInfo({
        id: "f3",
        mimeType: "text/markdown",
        permissions: [
          {
            id: "anyoneWithLink",
            type: "anyone",
            role: "reader",
            permissionDetails: [{ inherited: true, inheritedFrom: "f2" }],
          },
        ],
      })
    ).toEqual({
      hasAuthoritativePermissions: true,
      isPubliclyShared: true,
      isDirectlyShared: false,
      shareLink: "https://drive.google.com/file/d/f3/view?usp=sharing",
    });
  });

  it("discovers directly shared folders and files in fetchWorkspaceDriveShareStatus", async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/drive/v3/files/proj-root") {
        return new Response(
          JSON.stringify({
            id: "proj-root",
            mimeType: "application/vnd.google-apps.folder",
            permissions: [{ id: "owner", type: "user", role: "owner" }],
          }),
          { status: 200 }
        );
      }
      if (url.pathname === "/drive/v3/files") {
        const q = url.searchParams.get("q") || "";
        if (q.includes("'proj-root' in parents")) {
          return new Response(
            JSON.stringify({
              files: [
                {
                  id: "dir-docs",
                  name: "Docs",
                  mimeType: "application/vnd.google-apps.folder",
                  modifiedTime: "2026-01-01T00:00:00Z",
                  webViewLink: "https://drive.google.com/drive/folders/dir-docs?usp=sharing",
                  permissions: [
                    { id: "p-any", type: "anyone", role: "reader", permissionDetails: [{ inherited: false }] },
                  ],
                },
                {
                  id: "file-root",
                  name: "Public.md",
                  mimeType: "text/markdown",
                  modifiedTime: "2026-01-01T00:00:00Z",
                  webViewLink: "https://drive.google.com/file/d/file-root/view?usp=sharing",
                  permissions: [
                    { id: "p-any-file", type: "anyone", role: "reader", permissionDetails: [{ inherited: false }] },
                  ],
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (q.includes("'dir-docs' in parents")) {
          return new Response(
            JSON.stringify({
              files: [
                {
                  id: "file-child-inherited",
                  name: "Inside.md",
                  mimeType: "text/markdown",
                  modifiedTime: "2026-01-01T00:00:00Z",
                  permissions: [
                    {
                      id: "p-any",
                      type: "anyone",
                      role: "reader",
                      permissionDetails: [{ inherited: true, inheritedFrom: "dir-docs" }],
                    },
                  ],
                },
              ],
            }),
            { status: 200 }
          );
        }
      }
      return new Response(JSON.stringify({ files: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    const snapshot = await fetchWorkspaceDriveShareStatus("token-abc", "proj-root");
    expect(snapshot.hasAuthoritativePermissions).toBe(true);
    expect(snapshot.folders).toEqual({
      Docs: {
        driveId: "dir-docs",
        shareLink: "https://drive.google.com/drive/folders/dir-docs?usp=sharing",
      },
    });
    expect(snapshot.files).toEqual({
      "Public.md": {
        driveId: "file-root",
        shareLink: "https://drive.google.com/file/d/file-root/view?usp=sharing",
      },
    });
    // Inherited-only child is NOT marked as a directly shared file entry
    expect(snapshot.files["Docs/Inside.md"]).toBeUndefined();
  });

  it("untrashes a Drive file or folder with PATCH trashed=false and handles 404 gracefully", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(init?.method).toBe("PATCH");
      expect(JSON.parse(String(init?.body))).toEqual({ trashed: false });
      if (url.endsWith("/files/file-ok")) {
        return new Response(JSON.stringify({ id: "file-ok", trashed: false }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(await untrashDriveFile("token-abc", "file-ok")).toBe(true);
    expect(await untrashDriveFile("token-abc", "file-missing")).toBe(false);
  });
});
