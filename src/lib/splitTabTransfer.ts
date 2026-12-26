export type TabPaneId = "main" | "right";

export const LUNO_TAB_DRAG_MIME = "application/x-luno-tab";

export interface TabDragPayload {
  tabId: string;
  sourcePane: TabPaneId;
  sourceIndex: number;
}

export interface TwoPaneTabState {
  mainTabIds: string[];
  mainActiveTabId: string | null;
  rightTabIds: string[];
  rightActiveTabId: string | null;
}

type DragListener = (drag: TabDragPayload | null) => void;

let activeTabDrag: TabDragPayload | null = null;
const dragListeners = new Set<DragListener>();

export function setActiveTabDrag(payload: TabDragPayload | null): void {
  activeTabDrag = payload;
  dragListeners.forEach((listener) => listener(payload));
}

export function getActiveTabDrag(): TabDragPayload | null {
  return activeTabDrag;
}

export function clearActiveTabDrag(): void {
  if (activeTabDrag === null) return;
  activeTabDrag = null;
  dragListeners.forEach((listener) => listener(null));
}

export function subscribeActiveTabDrag(listener: DragListener): () => void {
  dragListeners.add(listener);
  return () => {
    dragListeners.delete(listener);
  };
}

export function serializeTabDragPayload(payload: TabDragPayload): string {
  return JSON.stringify(payload);
}

export function parseTabDragPayload(raw: string | null | undefined): TabDragPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TabDragPayload>;
    if (
      typeof parsed?.tabId === "string" &&
      parsed.tabId.length > 0 &&
      (parsed.sourcePane === "main" || parsed.sourcePane === "right") &&
      typeof parsed.sourceIndex === "number" &&
      Number.isFinite(parsed.sourceIndex)
    ) {
      return {
        tabId: parsed.tabId,
        sourcePane: parsed.sourcePane,
        sourceIndex: parsed.sourceIndex,
      };
    }
  } catch {
    // ignore malformed payloads
  }
  return null;
}

export function hasTabDragData(dataTransfer: DataTransfer | null | undefined): boolean {
  if (activeTabDrag !== null) return true;
  if (!dataTransfer?.types) return false;
  return Array.from(dataTransfer.types).includes(LUNO_TAB_DRAG_MIME);
}

export function readTabDragPayload(dataTransfer: DataTransfer | null | undefined): TabDragPayload | null {
  if (dataTransfer) {
    try {
      const parsed = parseTabDragPayload(dataTransfer.getData(LUNO_TAB_DRAG_MIME));
      if (parsed) return parsed;
    } catch {
      // ignore dataTransfer read restrictions
    }
  }
  return activeTabDrag;
}

function clampInsertIndex(length: number, targetIndex?: number): number {
  if (typeof targetIndex !== "number" || !Number.isFinite(targetIndex)) {
    return length;
  }
  return Math.max(0, Math.min(length, Math.floor(targetIndex)));
}

function insertUniqueAt(list: string[], tabId: string, targetIndex?: number): string[] {
  const without = list.filter((id) => id !== tabId);
  const idx = clampInsertIndex(without.length, targetIndex);
  const next = [...without];
  next.splice(idx, 0, tabId);
  return next;
}

function pickFallbackActive(
  previousList: string[],
  nextList: string[],
  removedTabId: string,
  previousActive: string | null
): string | null {
  if (nextList.length === 0) return null;
  if (previousActive && previousActive !== removedTabId && nextList.includes(previousActive)) {
    return previousActive;
  }
  const removedIdx = previousList.indexOf(removedTabId);
  if (removedIdx === -1) return nextList[0];
  return nextList[Math.min(removedIdx, nextList.length - 1)];
}

export function reorderPaneTabIds(tabIds: string[], fromIndex: number, toIndex: number): string[] {
  if (
    fromIndex < 0 ||
    fromIndex >= tabIds.length ||
    toIndex < 0 ||
    toIndex >= tabIds.length ||
    fromIndex === toIndex
  ) {
    return tabIds;
  }
  const next = [...tabIds];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Moves a tab across split panes (or reorders within the same pane).
 * - If the source pane becomes empty after moving a tab to the other pane,
 *   the split closes cleanly and the remaining tabs live in the main pane.
 */
export function moveTabBetweenPanes(
  state: TwoPaneTabState,
  params: {
    tabId: string;
    sourcePane: TabPaneId;
    targetPane: TabPaneId;
    targetIndex?: number;
  }
): TwoPaneTabState {
  const { tabId, sourcePane, targetPane, targetIndex } = params;
  if (!tabId) return state;

  if (sourcePane === targetPane) {
    if (sourcePane === "main") {
      const currentIdx = state.mainTabIds.indexOf(tabId);
      if (currentIdx === -1) return state;
      const clampedTarget = clampInsertIndex(state.mainTabIds.length - 1, targetIndex);
      return {
        ...state,
        mainTabIds: reorderPaneTabIds(state.mainTabIds, currentIdx, clampedTarget),
      };
    }
    const currentIdx = state.rightTabIds.indexOf(tabId);
    if (currentIdx === -1) return state;
    const clampedTarget = clampInsertIndex(state.rightTabIds.length - 1, targetIndex);
    return {
      ...state,
      rightTabIds: reorderPaneTabIds(state.rightTabIds, currentIdx, clampedTarget),
    };
  }

  if (sourcePane === "main" && targetPane === "right") {
    const nextMain = state.mainTabIds.filter((id) => id !== tabId);
    const nextRight = insertUniqueAt(state.rightTabIds, tabId, targetIndex);

    // If the main pane became empty, promote the merged right tabs back to single-pane mode.
    if (nextMain.length === 0) {
      return {
        mainTabIds: nextRight,
        mainActiveTabId: tabId,
        rightTabIds: [],
        rightActiveTabId: null,
      };
    }

    return {
      mainTabIds: nextMain,
      mainActiveTabId: pickFallbackActive(state.mainTabIds, nextMain, tabId, state.mainActiveTabId),
      rightTabIds: nextRight,
      rightActiveTabId: tabId,
    };
  }

  // sourcePane === "right" && targetPane === "main"
  const nextRight = state.rightTabIds.filter((id) => id !== tabId);
  const nextMain = insertUniqueAt(state.mainTabIds, tabId, targetIndex);

  return {
    mainTabIds: nextMain,
    mainActiveTabId: tabId,
    rightTabIds: nextRight,
    rightActiveTabId: pickFallbackActive(state.rightTabIds, nextRight, tabId, state.rightActiveTabId),
  };
}

/**
 * Splits a tab into the opposite pane (invoked by the Split button or context menu).
 * - From "main": moves tab to "right" (if main has another tab or right already has tabs).
 * - From "right": moves tab back to "main" (closing split cleanly if right becomes empty).
 */
export function splitTabFromPane(
  state: TwoPaneTabState,
  tabId: string,
  sourcePane: TabPaneId
): TwoPaneTabState {
  if (sourcePane === "right") {
    return moveTabBetweenPanes(state, {
      tabId,
      sourcePane: "right",
      targetPane: "main",
    });
  }

  // Cannot split when there is only 1 total tab in the workspace.
  const otherMainTabs = state.mainTabIds.filter((id) => id !== tabId);
  if (otherMainTabs.length === 0 && state.rightTabIds.length === 0) {
    return state;
  }

  return moveTabBetweenPanes(state, {
    tabId,
    sourcePane: "main",
    targetPane: "right",
  });
}

/**
 * Opens or focuses a specific tab directly inside the right split pane
 * (used by external split openers such as Luno AI, Web links, Relations split click, or New Split Tab).
 * Deduplicates from the main pane only when the main pane still retains at least one other tab.
 */
export function openTabInSplitPane(state: TwoPaneTabState, tabId: string): TwoPaneTabState {
  if (!tabId) return state;

  const isInMain = state.mainTabIds.includes(tabId);
  const otherMainTabs = state.mainTabIds.filter((id) => id !== tabId);

  if (isInMain && otherMainTabs.length > 0) {
    const nextRight = state.rightTabIds.includes(tabId)
      ? state.rightTabIds
      : [...state.rightTabIds, tabId];
    return {
      mainTabIds: otherMainTabs,
      mainActiveTabId: pickFallbackActive(state.mainTabIds, otherMainTabs, tabId, state.mainActiveTabId),
      rightTabIds: nextRight,
      rightActiveTabId: tabId,
    };
  }

  // If it's the sole tab on main and right is empty, do not open duplicate identical panes.
  if (isInMain && otherMainTabs.length === 0 && state.rightTabIds.length === 0) {
    return state;
  }

  const nextRight = state.rightTabIds.includes(tabId)
    ? state.rightTabIds
    : [...state.rightTabIds, tabId];

  return {
    ...state,
    rightTabIds: nextRight,
    rightActiveTabId: tabId,
  };
}

/**
 * Closes a single tab inside the right split pane without affecting main pane tabs.
 */
export function closeTabInSplitPane(state: TwoPaneTabState, tabId: string): TwoPaneTabState {
  if (!state.rightTabIds.includes(tabId)) {
    if (state.rightActiveTabId === tabId) {
      return { ...state, rightActiveTabId: state.rightTabIds[0] ?? null };
    }
    return state;
  }
  const nextRight = state.rightTabIds.filter((id) => id !== tabId);
  return {
    ...state,
    rightTabIds: nextRight,
    rightActiveTabId: pickFallbackActive(state.rightTabIds, nextRight, tabId, state.rightActiveTabId),
  };
}

/**
 * Closes the right split pane and merges its remaining tabs back into the main pane.
 */
export function closeSplitPaneAndMergeTabs(state: TwoPaneTabState): TwoPaneTabState {
  if (state.rightTabIds.length === 0 && state.rightActiveTabId === null) {
    return state;
  }
  const mergedMain = [...state.mainTabIds];
  for (const id of state.rightTabIds) {
    if (!mergedMain.includes(id)) {
      mergedMain.push(id);
    }
  }
  return {
    mainTabIds: mergedMain,
    mainActiveTabId: state.mainActiveTabId ?? state.rightActiveTabId ?? mergedMain[0] ?? null,
    rightTabIds: [],
    rightActiveTabId: null,
  };
}

/**
 * Filters right split pane tabs (e.g., when notes are deleted or switching to compact layout).
 */
export function filterSplitPaneTabs(
  state: TwoPaneTabState,
  predicate: (tabId: string) => boolean
): TwoPaneTabState {
  const nextRight = state.rightTabIds.filter(predicate);
  const unchanged =
    nextRight.length === state.rightTabIds.length &&
    nextRight.every((id, i) => id === state.rightTabIds[i]);
  if (unchanged && (state.rightActiveTabId === null || nextRight.includes(state.rightActiveTabId))) {
    return state;
  }
  const nextActive =
    state.rightActiveTabId && nextRight.includes(state.rightActiveTabId)
      ? state.rightActiveTabId
      : nextRight[0] ?? null;
  return {
    ...state,
    rightTabIds: nextRight,
    rightActiveTabId: nextActive,
  };
}
