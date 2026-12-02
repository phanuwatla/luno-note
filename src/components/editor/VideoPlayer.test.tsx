import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, fireEvent, act } from "@testing-library/react";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import VideoPlayer from "./VideoPlayer";
import { VideoNodeView, videoLocalCache } from "./VideoNodeView";

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <AppSettingsProvider>
      <TooltipProvider>{ui}</TooltipProvider>
    </AppSettingsProvider>
  );
}

describe("VideoPlayer & VideoNodeView readiness and font hygiene", () => {
  beforeEach(() => {
    videoLocalCache.clear();
    vi.restoreAllMocks();
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("clears loading overlay when video starts playing or timeupdate fires", () => {
    const onReady = vi.fn();
    const { container } = renderWithProviders(
      <VideoPlayer src="blob:http://localhost/test-play" title="demo.mp4" onReady={onReady} />
    );

    const wrapper = container.querySelector('[data-video-player="true"]') as HTMLElement;
    const video = container.querySelector("video") as HTMLVideoElement;
    expect(wrapper).toBeTruthy();
    expect(video).toBeTruthy();
    expect(wrapper.getAttribute("data-video-loading")).toBe("true");
    expect(container.querySelector('[data-video-loading-placeholder="true"]')).toBeTruthy();

    Object.defineProperty(video, "readyState", { configurable: true, get: () => 1 });
    fireEvent.play(video);

    expect(wrapper.getAttribute("data-video-loading")).toBeNull();
    expect(container.querySelector('[data-video-loading-placeholder="true"]')).toBeNull();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("clears loading overlay via metadata fallback when readyState === 1 already exists on mount", () => {
    vi.useFakeTimers();
    const onReady = vi.fn();

    // Ensure any newly created video reports readyState === 1 before effect runs
    const origReadyState = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "readyState");
    Object.defineProperty(HTMLMediaElement.prototype, "readyState", {
      configurable: true,
      get: () => 1,
    });

    try {
      const { container } = renderWithProviders(
        <VideoPlayer src="https://example.com/clip.mp4" title="clip.mp4" onReady={onReady} />
      );

      const wrapper = container.querySelector('[data-video-player="true"]') as HTMLElement;
      expect(wrapper.getAttribute("data-video-loading")).toBe("true");

      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(wrapper.getAttribute("data-video-loading")).toBeNull();
      expect(onReady).toHaveBeenCalledTimes(1);
    } finally {
      if (origReadyState) {
        Object.defineProperty(HTMLMediaElement.prototype, "readyState", origReadyState);
      } else {
        delete (HTMLMediaElement.prototype as { readyState?: number }).readyState;
      }
    }
  });

  it("clears loading overlay when suspend fires on local blob/luno-asset videos with metadata", () => {
    const onReady = vi.fn();
    const { container } = renderWithProviders(
      <VideoPlayer src="luno-asset://local/C:/vault/clip.mp4" title="clip.mp4" onReady={onReady} />
    );

    const video = container.querySelector("video") as HTMLVideoElement;
    expect(video.getAttribute("preload")).toBe("auto");

    Object.defineProperty(video, "readyState", { configurable: true, get: () => 1 });
    fireEvent(video, new Event("suspend"));

    const wrapper = container.querySelector('[data-video-player="true"]') as HTMLElement;
    expect(wrapper.getAttribute("data-video-loading")).toBeNull();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("does not reset ready state when autoPlay or initialTime props update without src change", () => {
    const { container, rerender } = renderWithProviders(
      <VideoPlayer src="blob:http://localhost/stable" title="stable.mp4" autoPlay={false} initialTime={0} />
    );

    const video = container.querySelector("video") as HTMLVideoElement;
    fireEvent.loadedData(video);

    const wrapper = container.querySelector('[data-video-player="true"]') as HTMLElement;
    expect(wrapper.getAttribute("data-video-loading")).toBeNull();

    rerender(
      <AppSettingsProvider>
        <TooltipProvider>
          <VideoPlayer src="blob:http://localhost/stable" title="stable.mp4" autoPlay={true} initialTime={12} />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    expect(wrapper.getAttribute("data-video-loading")).toBeNull();
  });

  it("re-attaches listeners and keeps readiness across portal fullscreen toggle", async () => {
    const { container } = renderWithProviders(
      <VideoPlayer src="blob:http://localhost/fs-test" title="fs.mp4" />
    );

    const inlineWrapper = container.querySelector('[data-video-player="true"]') as HTMLElement;
    const inlineVideo = container.querySelector("video") as HTMLVideoElement;
    // Force portal fallback by rejecting native requestFullscreen
    inlineWrapper.requestFullscreen = vi.fn().mockRejectedValue(new Error("no native fs"));

    fireEvent.loadedData(inlineVideo);
    fireEvent.play(inlineVideo);
    expect(inlineWrapper.getAttribute("data-video-loading")).toBeNull();

    // Enter fullscreen via keyboard shortcut 'f'
    await act(async () => {
      fireEvent.keyDown(inlineWrapper, { key: "f" });
    });

    const portalWrapper = document.body.querySelector('[data-video-player="true"]') as HTMLElement;
    const portalVideo = portalWrapper?.querySelector("video") as HTMLVideoElement;
    expect(portalWrapper).toBeTruthy();
    expect(portalVideo).toBeTruthy();

    // New portal <video> still has active listeners (e.g. timeupdate / ended)
    Object.defineProperty(portalVideo, "duration", { configurable: true, get: () => 60 });
    Object.defineProperty(portalVideo, "currentTime", { configurable: true, value: 15, writable: true });
    fireEvent.loadedMetadata(portalVideo);
    fireEvent.timeUpdate(portalVideo);
    expect(portalWrapper.textContent).toContain("00:15");
  });

  it("uses system interface font (--app-font-family) on video preview messages even inside .ProseMirror", () => {
    videoLocalCache.set("attachments/sample.mp4", "blob:http://localhost/cached-sample");

    const mockNode: React.ComponentProps<typeof VideoNodeView>["node"] = {
      attrs: {
        src: "attachments/sample.mp4",
        title: "sample.mp4",
        width: null,
        textAlign: null,
        "data-relative-src": "attachments/sample.mp4",
      },
    } as unknown as React.ComponentProps<typeof VideoNodeView>["node"];

    const { container } = renderWithProviders(
      <div className="ProseMirror" style={{ fontFamily: "var(--editor-font-family)" }}>
        <VideoNodeView
          node={mockNode}
          updateAttributes={vi.fn()}
          selected={false}
          deleteNode={vi.fn()}
          editor={{} as unknown as React.ComponentProps<typeof VideoNodeView>["editor"]}
          getPos={() => 0}
          decorations={[] as unknown as React.ComponentProps<typeof VideoNodeView>["decorations"]}
          innerDecorations={{} as unknown as React.ComponentProps<typeof VideoNodeView>["innerDecorations"]}
          extension={{} as unknown as React.ComponentProps<typeof VideoNodeView>["extension"]}
          HTMLAttributes={{}}
          view={{} as unknown as React.ComponentProps<typeof VideoNodeView>["view"]}
        />
      </div>
    );

    const playerWrapper = container.querySelector('[data-video-player="true"]') as HTMLElement;
    const video = container.querySelector("video") as HTMLVideoElement;
    const placeholder = container.querySelector('[data-video-loading-placeholder="true"]') as HTMLElement;

    // Cached blob URL is used immediately on first render instead of unresolved relative path
    expect(video.getAttribute("src")).toBe("blob:http://localhost/cached-sample");
    expect(placeholder).toBeTruthy();
    expect(playerWrapper.style.fontFamily).toBe("var(--app-font-family, sans-serif)");
  });

  it("uses system interface font (--app-font-family) on VideoPlayer error preview card", () => {
    const { container } = renderWithProviders(
      <div className="ProseMirror" style={{ fontFamily: "var(--editor-font-family)" }}>
        <VideoPlayer src="https://example.com/broken.mp4" title="broken.mp4" />
      </div>
    );

    const video = container.querySelector("video") as HTMLVideoElement;
    fireEvent.error(video);

    const errorCard = container.querySelector(".ProseMirror > div") as HTMLElement;
    expect(errorCard).toBeTruthy();
    expect(errorCard.style.fontFamily).toBe("var(--app-font-family, sans-serif)");
  });
});
