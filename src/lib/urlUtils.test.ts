import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  isSensitiveWebUrl,
  isGoogleUnsupportedBrowserUrl,
  openExternalUrl,
  buildLunoAssetUrl,
  extractLunoAssetPath,
} from "./urlUtils";

describe("urlUtils - isSensitiveWebUrl", () => {
  it("identifies Google AI Studio as sensitive", () => {
    expect(isSensitiveWebUrl("https://aistudio.google.com/app/apikey")).toBe(true);
    expect(isSensitiveWebUrl("https://aistudio.google.com/")).toBe(true);
    expect(isSensitiveWebUrl("https://makersuite.google.com/app/apikey")).toBe(true);
  });

  it("identifies Google Cloud Console as sensitive", () => {
    expect(isSensitiveWebUrl("https://console.cloud.google.com/projectcreate")).toBe(true);
    expect(isSensitiveWebUrl("https://console.cloud.google.com/")).toBe(true);
    expect(isSensitiveWebUrl("https://console.developers.google.com/apis/credentials")).toBe(true);
  });

  it("identifies Google auth URLs targeting sensitive AI or Cloud portals as sensitive", () => {
    expect(
      isSensitiveWebUrl(
        "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Faistudio.google.com%2Fapp%2Fapikey"
      )
    ).toBe(true);
    expect(
      isSensitiveWebUrl(
        "https://accounts.google.com/v3/signin/identifier?continue=https%3A%2F%2Fconsole.cloud.google.com%2F"
      )
    ).toBe(true);
    expect(
      isSensitiveWebUrl(
        "https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=https%3A%2F%2Fplatform.openai.com%2Fauth%2Fcallback"
      )
    ).toBe(true);
    expect(
      isSensitiveWebUrl(
        "https://accounts.google.com/AccountChooser?continue=https%3A%2F%2Faccounts.google.com%2FServiceLogin%3Fcontinue%3Dhttps%253A%252F%252Faistudio.google.com%252F"
      )
    ).toBe(true);
  });

  it("allows basic Google services and standard Google sign-in flows inside Luno Browser", () => {
    expect(isSensitiveWebUrl("https://www.google.com")).toBe(false);
    expect(isSensitiveWebUrl("https://www.youtube.com")).toBe(false);
    expect(isSensitiveWebUrl("https://drive.google.com/drive/folders/12345")).toBe(false);
    expect(isSensitiveWebUrl("https://docs.google.com/document/u/0/")).toBe(false);
    expect(isSensitiveWebUrl("https://mail.google.com/mail/u/0/")).toBe(false);
    expect(isSensitiveWebUrl("https://myaccount.google.com/")).toBe(false);
    expect(isSensitiveWebUrl("https://accounts.google.com/signin")).toBe(false);
    expect(
      isSensitiveWebUrl(
        "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2Fsignin"
      )
    ).toBe(false);
    expect(
      isSensitiveWebUrl(
        "https://accounts.google.com/ServiceLogin?service=wise&continue=https%3A%2F%2Fdrive.google.com%2F"
      )
    ).toBe(false);
    expect(
      isSensitiveWebUrl(
        "https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=https%3A%2F%2Fwww.youtube.com%2Fsignin"
      )
    ).toBe(false);
    expect(isSensitiveWebUrl("https://accounts.google.com/gsi/select")).toBe(false);
  });

  it("identifies AI provider console and key portals as sensitive", () => {
    expect(isSensitiveWebUrl("https://platform.openai.com/api-keys")).toBe(true);
    expect(isSensitiveWebUrl("https://console.anthropic.com/settings/keys")).toBe(true);
    expect(isSensitiveWebUrl("https://console.groq.com/keys")).toBe(true);
    expect(isSensitiveWebUrl("https://openrouter.ai/keys")).toBe(true);
    expect(isSensitiveWebUrl("https://huggingface.co/settings/tokens")).toBe(true);
  });

  it("returns false for regular web URLs", () => {
    expect(isSensitiveWebUrl("https://www.google.com/search?q=test")).toBe(false);
    expect(isSensitiveWebUrl("https://github.com")).toBe(false);
    expect(isSensitiveWebUrl("https://wikipedia.org")).toBe(false);
    expect(isSensitiveWebUrl("https://developer.mozilla.org")).toBe(false);
  });

  it("returns false for invalid or empty URLs", () => {
    expect(isSensitiveWebUrl("")).toBe(false);
    expect(isSensitiveWebUrl("not a url")).toBe(false);
    expect(isSensitiveWebUrl("file:///C:/path/file.html")).toBe(false);
  });
});

describe("urlUtils - isGoogleUnsupportedBrowserUrl", () => {
  it("detects Google Accounts rejected and disallowed_useragent URLs", () => {
    expect(
      isGoogleUnsupportedBrowserUrl("https://accounts.google.com/v3/signin/rejected?flowName=GlifWebSignIn")
    ).toBe(true);
    expect(
      isGoogleUnsupportedBrowserUrl("https://accounts.google.com/signin/v2/rejected")
    ).toBe(true);
    expect(
      isGoogleUnsupportedBrowserUrl("https://accounts.google.com/o/oauth2/auth?error=disallowed_useragent")
    ).toBe(true);
  });

  it("returns false for normal Google sign-in and non-Google URLs", () => {
    expect(isGoogleUnsupportedBrowserUrl("https://accounts.google.com/v3/signin/identifier")).toBe(false);
    expect(isGoogleUnsupportedBrowserUrl("https://www.youtube.com/")).toBe(false);
    expect(isGoogleUnsupportedBrowserUrl("https://sso.kku.ac.th/login")).toBe(false);
    expect(isGoogleUnsupportedBrowserUrl("")).toBe(false);
  });
});

describe("urlUtils - openExternalUrl", () => {
  const winWithElectron = window as unknown as {
    electronAPI?: { openExternal?: (url: string) => Promise<boolean> };
  };
  const originalElectron = winWithElectron.electronAPI;
  const originalOpen = window.open;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    winWithElectron.electronAPI = originalElectron;
    window.open = originalOpen;
  });

  it("calls electronAPI.openExternal when available", () => {
    const mockOpenExternal = vi.fn().mockResolvedValue(true);
    winWithElectron.electronAPI = { openExternal: mockOpenExternal };

    openExternalUrl("https://aistudio.google.com/app/apikey");
    expect(mockOpenExternal).toHaveBeenCalledWith("https://aistudio.google.com/app/apikey");
  });

  it("falls back to window.open when electronAPI is absent", () => {
    delete winWithElectron.electronAPI;
    const mockWindowOpen = vi.fn();
    window.open = mockWindowOpen;

    openExternalUrl("https://aistudio.google.com/app/apikey");
    expect(mockWindowOpen).toHaveBeenCalledWith("https://aistudio.google.com/app/apikey", "_blank", "noopener,noreferrer");
  });
});

describe("urlUtils - luno-asset URL helpers", () => {
  it("encodes workspace asset URLs with local host so Windows drive colons are preserved by Chromium GURL", () => {
    const winUrl = buildLunoAssetUrl("C:\\Users\\LENOVO\\phanuwatla's workspace\\Testing Files\\video 1#final?.mp4");
    expect(winUrl).toBe(
      "luno-asset://local/C:/Users/LENOVO/phanuwatla's%20workspace/Testing%20Files/video%201%23final%3F.mp4"
    );
    expect(new URL(winUrl).host).toBe("local");
    expect(extractLunoAssetPath(winUrl)).toBe(
      "C:/Users/LENOVO/phanuwatla's workspace/Testing Files/video 1#final?.mp4"
    );

    const posixUrl = buildLunoAssetUrl("/Users/alice/notes/clip.mp4");
    expect(posixUrl).toBe("luno-asset://local/Users/alice/notes/clip.mp4");
    expect(extractLunoAssetPath(posixUrl)).toBe("/Users/alice/notes/clip.mp4");
  });

  it("extracts paths from legacy triple-slash luno-asset URLs", () => {
    expect(extractLunoAssetPath("luno-asset:///C:/workspace/clip%201.mp4")).toBe("C:/workspace/clip 1.mp4");
    expect(extractLunoAssetPath("luno-asset:///Users/alice/clip.mp4")).toBe("/Users/alice/clip.mp4");
  });
});
