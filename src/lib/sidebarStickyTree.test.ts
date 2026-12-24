import { describe, expect, it } from "vitest";
import {
  areStickyResultsEqual,
  computeStickyFolders,
  type StickyFolderRect,
  type StickyFolderTreeNode,
} from "./sidebarStickyTree";

interface MockFolderNode extends StickyFolderTreeNode<MockFolderNode> {
  name: string;
  children: MockFolderNode[];
  notes: string[];
}

function makeFolder(
  path: string,
  notes: string[] = [],
  children: MockFolderNode[] = []
): MockFolderNode {
  const name = path.split("/").pop() || path;
  return { name, path, notes, children };
}

function createVirtualMeasure(
  layout: Record<string, { top: number; headerHeight: number; subtreeBottom: number }>,
  scrollTop: number
): (path: string) => StickyFolderRect | null {
  return (path: string) => {
    const entry = layout[path];
    if (!entry) return null;
    return {
      headerTop: entry.top - scrollTop,
      headerHeight: entry.headerHeight,
      subtreeBottom: entry.subtreeBottom - scrollTop,
    };
  };
}

describe("computeStickyFolders", () => {
  const deepFolder = makeFolder("FolderA/SubA1", ["d1", "d2", "d3", "d4", "d5"]);
  const folderA = makeFolder("FolderA", ["a1", "a2"], [deepFolder]);
  const folderB = makeFolder("FolderB", ["b1", "b2", "b3", "b4", "b5"]);
  const emptyFolder = makeFolder("EmptyFolder", [], []);
  const collapsedFolder = makeFolder("CollapsedFolder", ["c1", "c2"]);
  const rootChildren = [folderA, emptyFolder, collapsedFolder, folderB];

  // Layout positions in document coordinates (row height = 30px):
  // Root notes: 0..30
  // FolderA: header 30..60, notes a1..a2 (60..120), SubA1 header 120..150, d1..d5 (150..300) => subtree 30..300
  // EmptyFolder: header 300..330 => subtree 300..330
  // CollapsedFolder: header 330..360 => subtree 330..360
  // FolderB: header 360..390, b1..b5 (390..540) => subtree 360..540
  const layout = {
    FolderA: { top: 30, headerHeight: 30, subtreeBottom: 300 },
    "FolderA/SubA1": { top: 120, headerHeight: 30, subtreeBottom: 300 },
    EmptyFolder: { top: 300, headerHeight: 30, subtreeBottom: 330 },
    CollapsedFolder: { top: 330, headerHeight: 30, subtreeBottom: 360 },
    FolderB: { top: 360, headerHeight: 30, subtreeBottom: 540 },
  };

  const openFolders = new Set(["__opened_root__", "FolderA", "FolderA/SubA1", "EmptyFolder", "FolderB"]);

  it("returns empty list when not scrolled or before first open folder hits top", () => {
    const atTop = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 0,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 0),
    });
    expect(atTop.entries).toEqual([]);
    expect(atTop.totalHeight).toBe(0);

    const beforeFolderA = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 25,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 25),
    });
    expect(beforeFolderA.entries).toEqual([]);
    expect(beforeFolderA.totalHeight).toBe(0);

    const exactTouch = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 30,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 30),
    });
    expect(exactTouch.entries).toEqual([]);
    expect(exactTouch.totalHeight).toBe(0);
  });

  it("sticks an open folder once it scrolls past the top and stacks nested open subfolders", () => {
    // Scroll inside FolderA before SubA1 reaches FolderA's bottom (scrollTop = 50 -> SubA1 at y = 70)
    const insideA = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 50,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 50),
    });
    expect(insideA.entries.map((e) => e.node.path)).toEqual(["FolderA"]);
    expect(insideA.entries[0]).toMatchObject({
      depth: 1,
      height: 30,
      stickyTop: 0,
      pushOffset: 0,
    });
    expect(insideA.totalHeight).toBe(30);

    // Scroll further so SubA1 bumps into FolderA (SubA1 top=120; at scrollTop=100 headerTop=20 < 30)
    const insideSubA1 = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 100,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 100),
    });
    expect(insideSubA1.entries.map((e) => e.node.path)).toEqual(["FolderA", "FolderA/SubA1"]);
    expect(insideSubA1.entries[0]).toMatchObject({ depth: 1, stickyTop: 0, pushOffset: 0 });
    expect(insideSubA1.entries[1]).toMatchObject({ depth: 2, stickyTop: 30, pushOffset: 0 });
    expect(insideSubA1.totalHeight).toBe(60);
  });

  it("smoothly pushes nested child and then parent upward when reaching end of subtree", () => {
    // Both SubA1 and FolderA end at y = 300.
    // At scrollTop = 255: subtreeBottom = 45.
    // FolderA fits at 0..30 (remaining 45 >= 30).
    // SubA1 has remaining 45 - 30 = 15 < 30 => pushOffset = -15, totalHeight = 45.
    const pushingSub = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 255,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 255),
    });
    expect(pushingSub.entries.map((e) => e.node.path)).toEqual(["FolderA", "FolderA/SubA1"]);
    expect(pushingSub.entries[0].pushOffset).toBe(0);
    expect(pushingSub.entries[1].pushOffset).toBe(-15);
    expect(pushingSub.totalHeight).toBe(45);

    // At scrollTop = 270: subtreeBottom = 30. SubA1 gone, FolderA still at 0..30.
    const subGone = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 270,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 270),
    });
    expect(subGone.entries.map((e) => e.node.path)).toEqual(["FolderA"]);
    expect(subGone.entries[0].pushOffset).toBe(0);
    expect(subGone.totalHeight).toBe(30);

    // At scrollTop = 285: subtreeBottom = 15. FolderA pushed halfway out (-15).
    const pushingParent = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 285,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 285),
    });
    expect(pushingParent.entries.map((e) => e.node.path)).toEqual(["FolderA"]);
    expect(pushingParent.entries[0].pushOffset).toBe(-15);
    expect(pushingParent.totalHeight).toBe(15);
  });

  it("ignores empty open folders and collapsed folders, then sticks the next open folder", () => {
    // At scrollTop = 310 (scrolling past EmptyFolder) -> nothing sticky
    const pastEmpty = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 310,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 310),
    });
    expect(pastEmpty.entries).toEqual([]);

    // At scrollTop = 340 (scrolling past CollapsedFolder) -> nothing sticky
    const pastCollapsed = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 340,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 340),
    });
    expect(pastCollapsed.entries).toEqual([]);

    // At scrollTop = 370 (scrolling inside FolderB) -> FolderB sticks!
    const insideB = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 370,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 370),
    });
    expect(insideB.entries.map((e) => e.node.path)).toEqual(["FolderB"]);
    expect(insideB.entries[0]).toMatchObject({ depth: 1, stickyTop: 0, pushOffset: 0 });
    expect(insideB.totalHeight).toBe(30);
  });

  it("caps sticky stack height relative to viewport height so content remains scrollable", () => {
    // Viewport height = 100px -> maxViewportRatio 0.45 => 45px -> allows only 1 row (30px), not 2 (60px)
    const capped = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 150,
      containerHeight: 100,
      measureNode: createVirtualMeasure(layout, 150),
    });
    expect(capped.entries.map((e) => e.node.path)).toEqual(["FolderA"]);
    expect(capped.totalHeight).toBe(30);

    // Extremely short viewport (< 1.5x headerHeight) disables sticky headers completely
    const tiny = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 150,
      containerHeight: 40,
      measureNode: createVirtualMeasure(layout, 150),
    });
    expect(tiny.entries).toEqual([]);
    expect(tiny.totalHeight).toBe(0);
  });

  it("compares sticky results accurately for shallow equality bailout", () => {
    const first = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 160,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 160),
    });
    const second = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 180,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 180),
    });
    const pushed = computeStickyFolders({
      rootChildren,
      startDepth: 1,
      openFolders,
      scrollTop: 255,
      containerHeight: 400,
      measureNode: createVirtualMeasure(layout, 255),
    });

    expect(areStickyResultsEqual(first, second)).toBe(true);
    expect(areStickyResultsEqual(first, pushed)).toBe(false);
  });
});
