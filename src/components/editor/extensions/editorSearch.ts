import { Extension, type Editor as CoreEditor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { getFoldableChildPositions, headingTogglePluginKey } from "@/lib/headingToggle";
import { getScrollBehavior } from "@/lib/motion";

export interface EditorSearchMatch {
  from: number;
  to: number;
}

export interface EditorSearchStats {
  total: number;
  current: number;
}

export interface EditorSearchOptionsFlags {
  matchCase?: boolean;
  wholeWord?: boolean;
}

export interface EditorSearchPluginState {
  query: string;
  matchCase: boolean;
  wholeWord: boolean;
  matches: EditorSearchMatch[];
  currentIndex: number;
  decorations: DecorationSet;
}

export interface EditorSearchOptions {
  onStatsChange?: (stats: EditorSearchStats) => void;
}

type EditorSearchMeta =
  | { type: "setQuery"; query: string; preferredIndex?: number; matchCase?: boolean; wholeWord?: boolean }
  | { type: "setOptions"; matchCase?: boolean; wholeWord?: boolean }
  | { type: "next" }
  | { type: "prev" }
  | { type: "clear" };

export const editorSearchPluginKey = new PluginKey<EditorSearchPluginState>("editorSearch");

export const MAX_EDITOR_SEARCH_MATCHES = 2000;
const MAX_PREFILL_SELECTION_LENGTH = 200;
const WORD_CHAR_RE = /[\p{L}\p{N}_]/u;

const EMPTY_SEARCH_STATE: EditorSearchPluginState = {
  query: "",
  matchCase: false,
  wholeWord: false,
  matches: [],
  currentIndex: -1,
  decorations: DecorationSet.empty,
};

/**
 * Scans every textblock in the ProseMirror document for literal matches of `query`
 * (optionally case-sensitive and/or whole-word), supporting matches that span across
 * inline marks (e.g. bold, italic, highlight, links) without crossing hard breaks or
 * inline atom nodes.
 */
export function findDocumentSearchMatches(
  doc: PMNode,
  query: string,
  maxMatches: number = MAX_EDITOR_SEARCH_MATCHES,
  options?: EditorSearchOptionsFlags
): EditorSearchMatch[] {
  const trimmed = query.trim();
  if (!trimmed || maxMatches <= 0) return [];

  const matchCase = Boolean(options?.matchCase);
  const wholeWord = Boolean(options?.wholeWord);
  const needle = matchCase ? trimmed : trimmed.toLowerCase();
  const matches: EditorSearchMatch[] = [];

  doc.descendants((node, pos) => {
    if (matches.length >= maxMatches) return false;
    if (!node.isTextblock) return true;

    let blockText = "";
    const posMap: number[] = [];

    node.forEach((child, offset) => {
      const childPos = pos + 1 + offset;
      if (child.isText && child.text) {
        const text = child.text;
        blockText += text;
        for (let i = 0; i < text.length; i++) {
          posMap.push(childPos + i);
        }
      } else {
        // Non-text inline leaf (e.g. hardBreak, inline atom): act as a boundary
        blockText += "\uFFFC";
        posMap.push(-1);
      }
    });

    if (!blockText) return false;

    const searchBlockText = matchCase ? blockText : blockText.toLowerCase();
    const hasLengthDrift = !matchCase && searchBlockText.length !== blockText.length;

    let lowerToOrigMap: number[] | null = null;
    if (hasLengthDrift) {
      lowerToOrigMap = [];
      for (let i = 0; i < blockText.length; i++) {
        const lowerChar = blockText[i].toLowerCase();
        for (let j = 0; j < lowerChar.length; j++) {
          lowerToOrigMap.push(i);
        }
      }
    }

    let searchFrom = 0;
    while (searchFrom <= searchBlockText.length - needle.length) {
      const idx = searchBlockText.indexOf(needle, searchFrom);
      if (idx === -1) break;

      const origStartIdx = lowerToOrigMap ? lowerToOrigMap[idx] : idx;
      const origEndIdx = lowerToOrigMap
        ? lowerToOrigMap[idx + needle.length - 1]
        : idx + needle.length - 1;

      if (
        origStartIdx !== undefined &&
        origEndIdx !== undefined &&
        origStartIdx >= 0 &&
        origEndIdx < posMap.length
      ) {
        let crossesBoundary = false;
        for (let k = origStartIdx; k <= origEndIdx; k++) {
          if (posMap[k] < 0) {
            crossesBoundary = true;
            break;
          }
        }

        let passesWholeWord = true;
        if (wholeWord && !crossesBoundary) {
          const prevChar = origStartIdx > 0 ? blockText[origStartIdx - 1] : "";
          const nextChar = origEndIdx + 1 < blockText.length ? blockText[origEndIdx + 1] : "";
          if ((prevChar && WORD_CHAR_RE.test(prevChar)) || (nextChar && WORD_CHAR_RE.test(nextChar))) {
            passesWholeWord = false;
          }
        }

        if (!crossesBoundary && passesWholeWord) {
          const from = posMap[origStartIdx];
          const to = posMap[origEndIdx] + 1;
          if (from >= 0 && to > from && to <= doc.content.size) {
            matches.push({ from, to });
            if (matches.length >= maxMatches) break;
          }
        }
      }

      searchFrom = idx + Math.max(1, needle.length);
    }

    return false;
  });

  return matches;
}

export function buildEditorSearchDecorations(
  doc: PMNode,
  matches: EditorSearchMatch[],
  currentIndex: number
): DecorationSet {
  if (matches.length === 0) return DecorationSet.empty;

  const decorations: Decoration[] = [];
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    if (match.from < 0 || match.to > doc.content.size || match.from >= match.to) continue;
    decorations.push(
      Decoration.inline(match.from, match.to, {
        class:
          i === currentIndex
            ? "luno-editor-search-match luno-editor-search-match-current"
            : "luno-editor-search-match",
      })
    );
  }

  return DecorationSet.create(doc, decorations);
}

/**
 * Unfolds any folded headings whose hidden scope contains `pos` so that
 * navigating to a match inside a collapsed section reveals it automatically.
 */
export function unfoldHeadingsContainingPos(editor: CoreEditor, pos: number): boolean {
  if (!editor || editor.isDestroyed) return false;

  const headingState = headingTogglePluginKey.getState(editor.state);
  if (!headingState || headingState.foldedPositions.size === 0) return false;

  const headingsToUnfold: number[] = [];
  for (const hPos of headingState.foldedPositions) {
    const headingNode = editor.state.doc.nodeAt(hPos);
    if (!headingNode || headingNode.type.name !== "heading") continue;
    const level = (headingNode.attrs?.level as number) || 1;
    const ranges = getFoldableChildPositions(editor.state.doc, hPos, level);
    if (ranges.some((r) => pos >= r.from && pos <= r.to)) {
      headingsToUnfold.push(hPos);
    }
  }

  if (headingsToUnfold.length === 0) return false;

  for (const hPos of headingsToUnfold) {
    const tr = editor.state.tr
      .setMeta("addToHistory", false)
      .setMeta(headingTogglePluginKey, { toggleAt: hPos });
    editor.view.dispatch(tr);
  }
  return true;
}

/**
 * Smoothly scrolls the active highlighted match into the vertical center of
 * the editor scroll container without stealing focus from the search input.
 */
export function scrollEditorSearchMatchIntoView(
  editor: CoreEditor | null,
  scrollContainer: HTMLElement | null,
  match: EditorSearchMatch | null
): void {
  if (!editor || editor.isDestroyed || !match) return;

  unfoldHeadingsContainingPos(editor, match.from);

  const performScroll = () => {
    if (editor.isDestroyed) return;
    const dom = editor.view?.dom;
    if (!dom) return;

    const currentEl = dom.querySelector<HTMLElement>(".luno-editor-search-match-current");
    const behavior = getScrollBehavior();

    if (currentEl) {
      if (scrollContainer) {
        const containerRect = scrollContainer.getBoundingClientRect();
        const elRect = currentEl.getBoundingClientRect();
        if (containerRect.height > 0) {
          const padding = Math.min(64, containerRect.height * 0.2);
          const isOutside =
            elRect.top < containerRect.top + padding ||
            elRect.bottom > containerRect.bottom - padding;
          if (isOutside) {
            const targetTop =
              scrollContainer.scrollTop +
              (elRect.top - containerRect.top) -
              containerRect.height / 2 +
              elRect.height / 2;
            const clampedTop = Math.max(0, targetTop);
            if (typeof scrollContainer.scrollTo === "function") {
              scrollContainer.scrollTo({ top: clampedTop, behavior });
            } else {
              scrollContainer.scrollTop = clampedTop;
            }
          }
          return;
        }
      }
      currentEl.scrollIntoView?.({ block: "center", behavior });
      return;
    }

    try {
      const coords = editor.view.coordsAtPos(match.from);
      if (scrollContainer && coords) {
        const containerRect = scrollContainer.getBoundingClientRect();
        if (containerRect.height > 0) {
          const targetTop =
            scrollContainer.scrollTop +
            (coords.top - containerRect.top) -
            containerRect.height / 2;
          const clampedTop = Math.max(0, targetTop);
          if (typeof scrollContainer.scrollTo === "function") {
            scrollContainer.scrollTo({ top: clampedTop, behavior });
          } else {
            scrollContainer.scrollTop = clampedTop;
          }
        }
      }
    } catch {
      // Ignore layout measurement failures when unmounted or in jsdom
    }
  };

  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(performScroll);
  } else {
    performScroll();
  }
}

export function getEditorSearchState(editor: CoreEditor | null): EditorSearchPluginState | undefined {
  if (!editor || editor.isDestroyed) return undefined;
  return editorSearchPluginKey.getState(editor.state);
}

export function getSelectedEditorSearchText(editor: CoreEditor | null): string {
  if (!editor || editor.isDestroyed) return "";
  const { from, to, empty } = editor.state.selection;
  if (empty || to <= from) return "";
  const raw = editor.state.doc.textBetween(from, to, "\n", "\n");
  if (!raw || raw.includes("\n")) return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_PREFILL_SELECTION_LENGTH) return "";
  return trimmed;
}

function readSearchResult(editor: CoreEditor): {
  stats: EditorSearchStats;
  activeMatch: EditorSearchMatch | null;
} {
  const state = editorSearchPluginKey.getState(editor.state);
  if (!state || state.matches.length === 0) {
    return { stats: { total: 0, current: -1 }, activeMatch: null };
  }
  const activeMatch =
    state.currentIndex >= 0 && state.currentIndex < state.matches.length
      ? state.matches[state.currentIndex]
      : null;
  return {
    stats: { total: state.matches.length, current: state.currentIndex },
    activeMatch,
  };
}

export function setEditorSearchQuery(
  editor: CoreEditor | null,
  query: string,
  options?: EditorSearchOptionsFlags
): { stats: EditorSearchStats; activeMatch: EditorSearchMatch | null } {
  if (!editor || editor.isDestroyed) {
    return { stats: { total: 0, current: -1 }, activeMatch: null };
  }
  const tr = editor.state.tr
    .setMeta("addToHistory", false)
    .setMeta(editorSearchPluginKey, {
      type: "setQuery",
      query,
      matchCase: options?.matchCase,
      wholeWord: options?.wholeWord,
    } satisfies EditorSearchMeta);
  editor.view.dispatch(tr);
  return readSearchResult(editor);
}

export function setEditorSearchOptions(
  editor: CoreEditor | null,
  options: EditorSearchOptionsFlags
): { stats: EditorSearchStats; activeMatch: EditorSearchMatch | null } {
  if (!editor || editor.isDestroyed) {
    return { stats: { total: 0, current: -1 }, activeMatch: null };
  }
  const tr = editor.state.tr
    .setMeta("addToHistory", false)
    .setMeta(editorSearchPluginKey, {
      type: "setOptions",
      matchCase: options.matchCase,
      wholeWord: options.wholeWord,
    } satisfies EditorSearchMeta);
  editor.view.dispatch(tr);
  return readSearchResult(editor);
}

export function replaceCurrentEditorSearchMatch(
  editor: CoreEditor | null,
  replacement: string
): { replaced: boolean; stats: EditorSearchStats; activeMatch: EditorSearchMatch | null } {
  if (!editor || editor.isDestroyed || !editor.isEditable) {
    return { replaced: false, stats: { total: 0, current: -1 }, activeMatch: null };
  }
  const state = editorSearchPluginKey.getState(editor.state);
  if (!state || state.matches.length === 0) {
    return { replaced: false, stats: { total: 0, current: -1 }, activeMatch: null };
  }
  const idx =
    state.currentIndex >= 0 && state.currentIndex < state.matches.length
      ? state.currentIndex
      : 0;
  const match = state.matches[idx];
  if (!match || match.from < 0 || match.to > editor.state.doc.content.size) {
    return { replaced: false, ...readSearchResult(editor) };
  }

  unfoldHeadingsContainingPos(editor, match.from);
  const tr = editor.state.tr.insertText(replacement, match.from, match.to);
  editor.view.dispatch(tr);
  return { replaced: true, ...readSearchResult(editor) };
}

export function replaceAllEditorSearchMatches(
  editor: CoreEditor | null,
  replacement: string
): { replacedCount: number; stats: EditorSearchStats } {
  if (!editor || editor.isDestroyed || !editor.isEditable) {
    return { replacedCount: 0, stats: { total: 0, current: -1 } };
  }
  const state = editorSearchPluginKey.getState(editor.state);
  if (!state || state.matches.length === 0) {
    return { replacedCount: 0, stats: { total: 0, current: -1 } };
  }

  const matchesDesc = [...state.matches].sort((a, b) => b.from - a.from);
  for (const m of matchesDesc) {
    unfoldHeadingsContainingPos(editor, m.from);
  }

  const tr = editor.state.tr;
  let replacedCount = 0;
  for (const m of matchesDesc) {
    if (m.from >= 0 && m.to <= tr.doc.content.size && m.from < m.to) {
      tr.insertText(replacement, m.from, m.to);
      replacedCount += 1;
    }
  }
  if (replacedCount > 0) {
    editor.view.dispatch(tr);
  }
  return { replacedCount, stats: readSearchResult(editor).stats };
}

export function findNextEditorSearchMatch(
  editor: CoreEditor | null
): { stats: EditorSearchStats; activeMatch: EditorSearchMatch | null } {
  if (!editor || editor.isDestroyed) {
    return { stats: { total: 0, current: -1 }, activeMatch: null };
  }
  const tr = editor.state.tr
    .setMeta("addToHistory", false)
    .setMeta(editorSearchPluginKey, { type: "next" } satisfies EditorSearchMeta);
  editor.view.dispatch(tr);
  return readSearchResult(editor);
}

export function findPrevEditorSearchMatch(
  editor: CoreEditor | null
): { stats: EditorSearchStats; activeMatch: EditorSearchMatch | null } {
  if (!editor || editor.isDestroyed) {
    return { stats: { total: 0, current: -1 }, activeMatch: null };
  }
  const tr = editor.state.tr
    .setMeta("addToHistory", false)
    .setMeta(editorSearchPluginKey, { type: "prev" } satisfies EditorSearchMeta);
  editor.view.dispatch(tr);
  return readSearchResult(editor);
}

export function clearEditorSearch(editor: CoreEditor | null): void {
  if (!editor || editor.isDestroyed) return;
  const current = editorSearchPluginKey.getState(editor.state);
  if (!current || (!current.query && current.matches.length === 0)) return;
  const tr = editor.state.tr
    .setMeta("addToHistory", false)
    .setMeta(editorSearchPluginKey, { type: "clear" } satisfies EditorSearchMeta);
  editor.view.dispatch(tr);
}

export const EditorSearch = Extension.create<EditorSearchOptions>({
  name: "editorSearch",

  addOptions() {
    return {
      onStatsChange: undefined,
    };
  },

  addProseMirrorPlugins() {
    const extensionOptions = this.options;

    return [
      new Plugin<EditorSearchPluginState>({
        key: editorSearchPluginKey,
        state: {
          init() {
            return EMPTY_SEARCH_STATE;
          },
          apply(tr, prevState) {
            const meta = tr.getMeta(editorSearchPluginKey) as EditorSearchMeta | undefined;

            if (meta?.type === "clear") {
              return {
                ...EMPTY_SEARCH_STATE,
                matchCase: prevState.matchCase,
                wholeWord: prevState.wholeWord,
              };
            }

            if (meta?.type === "setOptions") {
              const nextMatchCase = meta.matchCase !== undefined ? Boolean(meta.matchCase) : prevState.matchCase;
              const nextWholeWord = meta.wholeWord !== undefined ? Boolean(meta.wholeWord) : prevState.wholeWord;
              if (!prevState.query.trim()) {
                return {
                  ...EMPTY_SEARCH_STATE,
                  matchCase: nextMatchCase,
                  wholeWord: nextWholeWord,
                };
              }
              const matches = findDocumentSearchMatches(tr.doc, prevState.query, MAX_EDITOR_SEARCH_MATCHES, {
                matchCase: nextMatchCase,
                wholeWord: nextWholeWord,
              });
              if (matches.length === 0) {
                return {
                  query: prevState.query,
                  matchCase: nextMatchCase,
                  wholeWord: nextWholeWord,
                  matches: [],
                  currentIndex: -1,
                  decorations: DecorationSet.empty,
                };
              }
              const cursorPos = tr.selection.from;
              const nearestIdx = matches.findIndex((m) => m.from >= cursorPos);
              const currentIndex = nearestIdx !== -1 ? nearestIdx : 0;
              return {
                query: prevState.query,
                matchCase: nextMatchCase,
                wholeWord: nextWholeWord,
                matches,
                currentIndex,
                decorations: buildEditorSearchDecorations(tr.doc, matches, currentIndex),
              };
            }

            if (meta?.type === "setQuery") {
              const nextQuery = String(meta.query ?? "");
              const nextMatchCase = meta.matchCase !== undefined ? Boolean(meta.matchCase) : prevState.matchCase;
              const nextWholeWord = meta.wholeWord !== undefined ? Boolean(meta.wholeWord) : prevState.wholeWord;
              if (!nextQuery.trim()) {
                return {
                  ...EMPTY_SEARCH_STATE,
                  matchCase: nextMatchCase,
                  wholeWord: nextWholeWord,
                };
              }
              const matches = findDocumentSearchMatches(tr.doc, nextQuery, MAX_EDITOR_SEARCH_MATCHES, {
                matchCase: nextMatchCase,
                wholeWord: nextWholeWord,
              });
              if (matches.length === 0) {
                return {
                  query: nextQuery,
                  matchCase: nextMatchCase,
                  wholeWord: nextWholeWord,
                  matches: [],
                  currentIndex: -1,
                  decorations: DecorationSet.empty,
                };
              }

              let currentIndex = 0;
              const sameQueryAndOptions =
                prevState.query.trim().toLowerCase() === nextQuery.trim().toLowerCase() &&
                prevState.matchCase === nextMatchCase &&
                prevState.wholeWord === nextWholeWord;
              if (
                typeof meta.preferredIndex === "number" &&
                meta.preferredIndex >= 0 &&
                meta.preferredIndex < matches.length
              ) {
                currentIndex = meta.preferredIndex;
              } else if (
                sameQueryAndOptions &&
                prevState.currentIndex >= 0 &&
                prevState.currentIndex < matches.length
              ) {
                currentIndex = prevState.currentIndex;
              } else {
                const cursorPos = tr.selection.from;
                const nearestIdx = matches.findIndex((m) => m.from >= cursorPos);
                currentIndex = nearestIdx !== -1 ? nearestIdx : 0;
              }

              return {
                query: nextQuery,
                matchCase: nextMatchCase,
                wholeWord: nextWholeWord,
                matches,
                currentIndex,
                decorations: buildEditorSearchDecorations(tr.doc, matches, currentIndex),
              };
            }

            if (meta?.type === "next") {
              if (prevState.matches.length === 0) return prevState;
              const currentIndex = (prevState.currentIndex + 1) % prevState.matches.length;
              return {
                ...prevState,
                currentIndex,
                decorations: buildEditorSearchDecorations(tr.doc, prevState.matches, currentIndex),
              };
            }

            if (meta?.type === "prev") {
              if (prevState.matches.length === 0) return prevState;
              const currentIndex =
                prevState.currentIndex <= 0
                  ? prevState.matches.length - 1
                  : prevState.currentIndex - 1;
              return {
                ...prevState,
                currentIndex,
                decorations: buildEditorSearchDecorations(tr.doc, prevState.matches, currentIndex),
              };
            }

            if (tr.docChanged) {
              if (!prevState.query.trim()) {
                return prevState;
              }
              const matches = findDocumentSearchMatches(tr.doc, prevState.query, MAX_EDITOR_SEARCH_MATCHES, {
                matchCase: prevState.matchCase,
                wholeWord: prevState.wholeWord,
              });
              const currentIndex =
                matches.length === 0
                  ? -1
                  : Math.min(Math.max(prevState.currentIndex, 0), matches.length - 1);
              return {
                query: prevState.query,
                matchCase: prevState.matchCase,
                wholeWord: prevState.wholeWord,
                matches,
                currentIndex,
                decorations: buildEditorSearchDecorations(tr.doc, matches, currentIndex),
              };
            }

            return prevState;
          },
        },
        view() {
          return {
            update(view, prevEditorState) {
              if (!extensionOptions.onStatsChange) return;
              const prev = editorSearchPluginKey.getState(prevEditorState);
              const next = editorSearchPluginKey.getState(view.state);
              if (!next) return;
              const prevTotal = prev?.matches.length ?? 0;
              const prevCurrent = prev?.currentIndex ?? -1;
              const nextTotal = next.matches.length;
              const nextCurrent = next.currentIndex;
              if (prevTotal !== nextTotal || prevCurrent !== nextCurrent) {
                extensionOptions.onStatsChange({
                  total: nextTotal,
                  current: nextCurrent,
                });
              }
            },
          };
        },
        props: {
          decorations(state) {
            return editorSearchPluginKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});

export default EditorSearch;
