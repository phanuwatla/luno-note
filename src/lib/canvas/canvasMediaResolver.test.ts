import { describe, it, expect, vi, afterEach } from "vitest";
import type { Note } from "@/hooks/useNotes";
import { videoLocalCache } from "@/components/editor/VideoNodeView";
import {
  evictMediaCacheEntries,
  resolveFilePreviewMeta,
  resolveFileMediaSrc,
  resolveFileBinaryData,
  resolveFileTextContent,
  toLunoAssetUrl,
} from "./canvasMediaResolver";

function makeNote(partial: Partial<Note>): Note {
  return {
    id: partial.id || "n-1",
    title: partial.title || "Untitled",
    content: partial.content ?? "",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...partial,
  };
}

describe("canvasMediaResolver", () => {
  const originalElectronAPI = window.electronAPI;

  afterEach(() => {
    window.electronAPI = originalElectronAPI;
    vi.restoreAllMocks();
  });

  it("classifies every previewable file extension and note format accurately", () => {
    expect(resolveFilePreviewMeta("photo.avif").kind).toBe("image");
    expect(resolveFilePreviewMeta("scan.tiff").kind).toBe("image");
    expect(resolveFilePreviewMeta("voice.mp3").kind).toBe("audio");
    expect(resolveFilePreviewMeta("song.flac").kind).toBe("audio");
    expect(resolveFilePreviewMeta("audio_note_1.webm").kind).toBe("audio");
    expect(resolveFilePreviewMeta("clip.mp4").kind).toBe("video");
    expect(resolveFilePreviewMeta("screen.mov").kind).toBe("video");
    expect(resolveFilePreviewMeta("manual.pdf").kind).toBe("pdf");
    expect(resolveFilePreviewMeta("board.canvas").kind).toBe("canvas");
    expect(resolveFilePreviewMeta("landing.html").kind).toBe("html");
    expect(resolveFilePreviewMeta("theme.css")).toEqual({ kind: "code", codeLanguage: "css" });
    expect(resolveFilePreviewMeta("app.js")).toEqual({ kind: "code", codeLanguage: "javascript" });
    expect(resolveFilePreviewMeta("schema.ts")).toEqual({ kind: "code", codeLanguage: "typescript" });
    expect(resolveFilePreviewMeta("config.json")).toEqual({ kind: "code", codeLanguage: "json" });
    expect(resolveFilePreviewMeta("script.py")).toEqual({ kind: "code", codeLanguage: "python" });
    expect(resolveFilePreviewMeta("data.csv").kind).toBe("plain");
    expect(resolveFilePreviewMeta("notes.txt").kind).toBe("plain");
    expect(resolveFilePreviewMeta("README.md").kind).toBe("markdown");
    expect(resolveFilePreviewMeta("report.docx").kind).toBe("docx");
    expect(resolveFilePreviewMeta("archive.zip").kind).toBe("binary");

    expect(
      resolveFilePreviewMeta("note", makeNote({ fileName: "spec.md", contentFormat: "markdown" })).kind
    ).toBe("markdown");
    expect(
      resolveFilePreviewMeta("recording.webm", makeNote({ fileName: "recording.webm", fileType: "video" })).kind
    ).toBe("video");
  });

  it("resolves Electron binary data and text content cleanly for PDF, DOCX, and lazy text files", async () => {
    const samplePdf = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]); // %PDF-1.7
    window.electronAPI = {
      getSavedWorkspace: vi.fn().mockResolvedValue({ folderPath: "E:/ws", folderName: "ws" }),
      readFileBuffer: vi.fn().mockResolvedValue(samplePdf.buffer),
      readFileContent: vi.fn().mockResolvedValue("# Hydrated Markdown"),
    };

    const bytes = await resolveFileBinaryData({
      nodeFile: "docs/guide.pdf",
      matchedNote: makeNote({ fileName: "guide.pdf", folderPath: "docs", fileType: "binary" }),
    });
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(Array.from(bytes || [])).toEqual([37, 80, 68, 70, 45, 49, 46, 55]);

    const txt = await resolveFileTextContent({
      nodeFile: "large-note.md",
      matchedNote: makeNote({ fileName: "large-note.md", content: "" }),
    });
    expect(txt).toBe("# Hydrated Markdown");
  });

  it("resolves direct media URLs without requiring IPC", async () => {
    const res = await resolveFileMediaSrc({
      mediaKind: "audio",
      nodeFile: "voice.mp3",
      matchedNote: makeNote({
        fileName: "voice.mp3",
        content: "data:audio/mp3;base64,SUQz",
        fileType: "audio",
      }),
    });
    expect(res.src).toBe("data:audio/mp3;base64,SUQz");
    expect(res.detectedKind).toBe("audio");
  });

  it("prefers range-streamed luno-asset URLs for verified Electron videos and supports cache eviction / buffer fallback", async () => {
    const sampleMp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
    const fileExistsMock = vi.fn().mockResolvedValue(true);
    const readFileBufferMock = vi.fn().mockResolvedValue(sampleMp4.buffer);
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:recovered-video");

    window.electronAPI = {
      getSavedWorkspace: vi.fn().mockResolvedValue({ folderPath: "C:/Users/Test/Workspace" }),
      fileExists: fileExistsMock,
      readFileBuffer: readFileBufferMock,
    };

    const videoNote = makeNote({
      id: "vid-1",
      fileName: "demo 4k.mp4",
      folderPath: "Testing Files",
      fullPath: "C:\\Users\\Test\\Workspace\\Testing Files\\demo 4k.mp4",
      fileType: "binary",
    } as Partial<Note>);

    const streamed = await resolveFileMediaSrc({
      mediaKind: "video",
      nodeFile: "Testing Files/demo 4k.mp4",
      matchedNote: videoNote,
    });
    expect(streamed.src).toBe(toLunoAssetUrl("C:\\Users\\Test\\Workspace\\Testing Files\\demo 4k.mp4"));
    expect(streamed.src).toContain("luno-asset://local/C:/Users/Test/Workspace/Testing%20Files/demo%204k.mp4");
    expect(readFileBufferMock).not.toHaveBeenCalled();

    // Evict cached luno-asset URL and recover via readFileBuffer blob fallback
    evictMediaCacheEntries({
      mediaKind: "video",
      nodeFile: "Testing Files/demo 4k.mp4",
      matchedNote: videoNote,
      failedSrc: streamed.src,
    });

    const recovered = await resolveFileMediaSrc({
      mediaKind: "video",
      nodeFile: "Testing Files/demo 4k.mp4",
      matchedNote: videoNote,
      bypassCache: true,
      preferBufferFallback: true,
    });
    expect(readFileBufferMock).toHaveBeenCalled();
    expect(createObjectUrlSpy).toHaveBeenCalled();
    expect(recovered.src).toBe("blob:recovered-video");
    videoLocalCache.clear();
  });
});
