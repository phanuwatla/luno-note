export interface StickyFolderTreeNode<TChild = unknown> {
  path: string;
  children: readonly TChild[];
  notes: readonly unknown[];
}

export interface StickyFolderRect {
  headerTop: number;
  headerHeight: number;
  subtreeBottom: number;
}

export interface StickyFolderEntry<T extends StickyFolderTreeNode<T>> {
  node: T;
  depth: number;
  height: number;
  stickyTop: number;
  pushOffset: number;
}

export interface ComputeStickyFoldersResult<T extends StickyFolderTreeNode<T>> {
  entries: StickyFolderEntry<T>[];
  totalHeight: number;
}

const STICKY_BOUNDARY_EPSILON = 0.05;

export function computeStickyFolders<T extends StickyFolderTreeNode<T>>(params: {
  rootChildren: readonly T[];
  startDepth: number;
  openFolders: ReadonlySet<string>;
  scrollTop: number;
  containerHeight: number;
  measureNode: (path: string) => StickyFolderRect | null;
  maxViewportRatio?: number;
}): ComputeStickyFoldersResult<T> {
  const {
    rootChildren,
    startDepth,
    openFolders,
    scrollTop,
    containerHeight,
    measureNode,
    maxViewportRatio = 0.45,
  } = params;

  if (scrollTop <= 0 || rootChildren.length === 0) {
    return { entries: [], totalHeight: 0 };
  }

  const entries: StickyFolderEntry<T>[] = [];
  let accumulatedHeight = 0;

  const findActiveChild = (
    siblings: readonly T[],
    thresholdTop: number
  ): { node: T; rect: StickyFolderRect } | null => {
    const openSiblings: T[] = [];
    for (let i = 0; i < siblings.length; i++) {
      const child = siblings[i];
      if (
        openFolders.has(child.path) &&
        (child.notes.length > 0 || child.children.length > 0)
      ) {
        openSiblings.push(child);
      }
    }

    if (openSiblings.length === 0) {
      return null;
    }

    let lo = 0;
    let hi = openSiblings.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const candidate = openSiblings[mid];
      const rect = measureNode(candidate.path);

      if (!rect || rect.headerHeight <= 0) {
        // Fallback linear scan if a sibling has no layout rect yet
        for (let i = lo; i <= hi; i++) {
          const fallbackNode = openSiblings[i];
          const fallbackRect = measureNode(fallbackNode.path);
          if (!fallbackRect || fallbackRect.headerHeight <= 0) continue;
          if (
            fallbackRect.headerTop < thresholdTop - STICKY_BOUNDARY_EPSILON &&
            fallbackRect.subtreeBottom > thresholdTop + STICKY_BOUNDARY_EPSILON
          ) {
            return { node: fallbackNode, rect: fallbackRect };
          }
        }
        return null;
      }

      if (rect.subtreeBottom <= thresholdTop + STICKY_BOUNDARY_EPSILON) {
        lo = mid + 1;
      } else if (rect.headerTop >= thresholdTop - STICKY_BOUNDARY_EPSILON) {
        hi = mid - 1;
      } else {
        return { node: candidate, rect };
      }
    }

    return null;
  };

  let currentSiblings: readonly T[] = rootChildren;
  let currentDepth = startDepth;

  while (currentSiblings.length > 0) {
    const match = findActiveChild(currentSiblings, accumulatedHeight);
    if (!match) break;

    const { node, rect } = match;
    const headerHeight = rect.headerHeight;

    if (containerHeight > 0) {
      if (containerHeight < headerHeight * 1.5) {
        break;
      }
      const maxStickyHeight = Math.max(
        headerHeight,
        Math.floor(containerHeight * maxViewportRatio)
      );
      if (entries.length > 0 && accumulatedHeight + headerHeight > maxStickyHeight) {
        break;
      }
    }

    const remainingSpace = rect.subtreeBottom - accumulatedHeight;
    if (remainingSpace <= STICKY_BOUNDARY_EPSILON) {
      break;
    }

    const pushOffset =
      remainingSpace < headerHeight ? remainingSpace - headerHeight : 0;
    const visibleHeight = Math.max(0, headerHeight + pushOffset);

    entries.push({
      node,
      depth: currentDepth,
      height: headerHeight,
      stickyTop: accumulatedHeight,
      pushOffset,
    });

    accumulatedHeight += visibleHeight;

    // Stop descending once the active folder is being pushed upward out of view
    if (pushOffset < 0) {
      break;
    }

    currentSiblings = node.children;
    currentDepth += 1;
  }

  return {
    entries,
    totalHeight: accumulatedHeight,
  };
}

export function areStickyResultsEqual<T extends StickyFolderTreeNode<T>>(
  prev: ComputeStickyFoldersResult<T>,
  next: ComputeStickyFoldersResult<T>
): boolean {
  if (Math.abs(prev.totalHeight - next.totalHeight) > STICKY_BOUNDARY_EPSILON) {
    return false;
  }
  if (prev.entries.length !== next.entries.length) {
    return false;
  }
  for (let i = 0; i < prev.entries.length; i++) {
    const a = prev.entries[i];
    const b = next.entries[i];
    if (
      a.node !== b.node ||
      a.depth !== b.depth ||
      Math.abs(a.height - b.height) > STICKY_BOUNDARY_EPSILON ||
      Math.abs(a.stickyTop - b.stickyTop) > STICKY_BOUNDARY_EPSILON ||
      Math.abs(a.pushOffset - b.pushOffset) > STICKY_BOUNDARY_EPSILON
    ) {
      return false;
    }
  }
  return true;
}
