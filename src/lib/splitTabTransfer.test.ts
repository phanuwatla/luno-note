import { describe, it, expect, afterEach } from "vitest";
import {
  type TwoPaneTabState,
  clearActiveTabDrag,
  closeSplitPaneAndMergeTabs,
  closeTabInSplitPane,
  filterSplitPaneTabs,
  getActiveTabDrag,
  moveTabBetweenPanes,
  openTabInSplitPane,
  parseTabDragPayload,
  reorderPaneTabIds,
  serializeTabDragPayload,
  setActiveTabDrag,
  splitTabFromPane,
} from "./splitTabTransfer";

describe("splitTabTransfer state transitions", () => {
  afterEach(() => {
    clearActiveTabDrag();
  });

  it("moves a tab from main pane to right pane at a specific index and selects neighbor on main", () => {
    const initial: TwoPaneTabState = {
      mainTabIds: ["home", "templates", "note-a"],
      mainActiveTabId: "templates",
      rightTabIds: ["web:yt", "note-b"],
      rightActiveTabId: "web:yt",
    };

    const next = moveTabBetweenPanes(initial, {
      tabId: "templates",
      sourcePane: "main",
      targetPane: "right",
      targetIndex: 1,
    });

    expect(next.mainTabIds).toEqual(["home", "note-a"]);
    expect(next.mainActiveTabId).toBe("note-a");
    expect(next.rightTabIds).toEqual(["web:yt", "templates", "note-b"]);
    expect(next.rightActiveTabId).toBe("templates");
  });

  it("moves a tab from right pane back to main pane at start, middle, or end", () => {
    const initial: TwoPaneTabState = {
      mainTabIds: ["home", "note-a"],
      mainActiveTabId: "home",
      rightTabIds: ["web:yt", "templates"],
      rightActiveTabId: "web:yt",
    };

    const next = moveTabBetweenPanes(initial, {
      tabId: "web:yt",
      sourcePane: "right",
      targetPane: "main",
      targetIndex: 1,
    });

    expect(next.mainTabIds).toEqual(["home", "web:yt", "note-a"]);
    expect(next.mainActiveTabId).toBe("web:yt");
    expect(next.rightTabIds).toEqual(["templates"]);
    expect(next.rightActiveTabId).toBe("templates");
  });

  it("closes split cleanly when moving the last tab from right pane to main pane", () => {
    const initial: TwoPaneTabState = {
      mainTabIds: ["home", "templates"],
      mainActiveTabId: "home",
      rightTabIds: ["web:yt"],
      rightActiveTabId: "web:yt",
    };

    const next = moveTabBetweenPanes(initial, {
      tabId: "web:yt",
      sourcePane: "right",
      targetPane: "main",
      targetIndex: 0,
    });

    expect(next.mainTabIds).toEqual(["web:yt", "home", "templates"]);
    expect(next.mainActiveTabId).toBe("web:yt");
    expect(next.rightTabIds).toEqual([]);
    expect(next.rightActiveTabId).toBeNull();
  });

  it("promotes merged tabs to main pane and closes split when moving the last tab from main to right", () => {
    const initial: TwoPaneTabState = {
      mainTabIds: ["home"],
      mainActiveTabId: "home",
      rightTabIds: ["templates", "web:yt"],
      rightActiveTabId: "templates",
    };

    const next = moveTabBetweenPanes(initial, {
      tabId: "home",
      sourcePane: "main",
      targetPane: "right",
      targetIndex: 1,
    });

    expect(next.mainTabIds).toEqual(["templates", "home", "web:yt"]);
    expect(next.mainActiveTabId).toBe("home");
    expect(next.rightTabIds).toEqual([]);
    expect(next.rightActiveTabId).toBeNull();
  });

  it("handles splitting tabs in both directions via splitTabFromPane without duplicating tabs", () => {
    const singlePane: TwoPaneTabState = {
      mainTabIds: ["home", "templates"],
      mainActiveTabId: "templates",
      rightTabIds: [],
      rightActiveTabId: null,
    };

    const opened = splitTabFromPane(singlePane, "templates", "main");
    expect(opened.mainTabIds).toEqual(["home"]);
    expect(opened.mainActiveTabId).toBe("home");
    expect(opened.rightTabIds).toEqual(["templates"]);
    expect(opened.rightActiveTabId).toBe("templates");

    const returned = splitTabFromPane(opened, "templates", "right");
    expect(returned.mainTabIds).toEqual(["home", "templates"]);
    expect(returned.mainActiveTabId).toBe("templates");
    expect(returned.rightTabIds).toEqual([]);
    expect(returned.rightActiveTabId).toBeNull();
  });

  it("merges right split tabs into main pane on closeSplitPaneAndMergeTabs without duplicates", () => {
    const state: TwoPaneTabState = {
      mainTabIds: ["home", "note-a"],
      mainActiveTabId: "note-a",
      rightTabIds: ["templates", "web:yt"],
      rightActiveTabId: "web:yt",
    };

    const merged = closeSplitPaneAndMergeTabs(state);
    expect(merged.mainTabIds).toEqual(["home", "note-a", "templates", "web:yt"]);
    expect(merged.mainActiveTabId).toBe("note-a");
    expect(merged.rightTabIds).toEqual([]);
    expect(merged.rightActiveTabId).toBeNull();
  });

  it("reorders tabs within a pane, closes individual right tabs, opens directly in split, and filters deleted tabs", () => {
    expect(reorderPaneTabIds(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);

    const opened = openTabInSplitPane(
      {
        mainTabIds: ["home", "note-a"],
        mainActiveTabId: "home",
        rightTabIds: [],
        rightActiveTabId: null,
      },
      "note-a"
    );
    expect(opened.mainTabIds).toEqual(["home"]);
    expect(opened.rightTabIds).toEqual(["note-a"]);
    expect(opened.rightActiveTabId).toBe("note-a");

    const withTwoRight = openTabInSplitPane(opened, "web:1");
    expect(withTwoRight.rightTabIds).toEqual(["note-a", "web:1"]);
    expect(withTwoRight.rightActiveTabId).toBe("web:1");

    const afterClose = closeTabInSplitPane(withTwoRight, "web:1");
    expect(afterClose.rightTabIds).toEqual(["note-a"]);
    expect(afterClose.rightActiveTabId).toBe("note-a");

    const afterFilter = filterSplitPaneTabs(afterClose, (id) => id !== "note-a");
    expect(afterFilter.rightTabIds).toEqual([]);
    expect(afterFilter.rightActiveTabId).toBeNull();
  });

  it("serializes, parses, and tracks active tab drag payloads safely", () => {
    const payload = { tabId: "note-1", sourcePane: "main" as const, sourceIndex: 2 };
    expect(parseTabDragPayload(serializeTabDragPayload(payload))).toEqual(payload);
    expect(parseTabDragPayload("not-json")).toBeNull();
    expect(parseTabDragPayload(JSON.stringify({ tabId: "", sourcePane: "main", sourceIndex: 0 }))).toBeNull();

    setActiveTabDrag(payload);
    expect(getActiveTabDrag()).toEqual(payload);
    clearActiveTabDrag();
    expect(getActiveTabDrag()).toBeNull();
  });
});
