import { useEffect, useState } from "react";

export type AgentCursorScope = "split" | "main";

export type AgentCursorMode =
  | "pointing"
  | "clicking"
  | "scanning"
  | "typing"
  | "scrolling"
  | "done";

export interface AgentCursorRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface AgentCursorState {
  agentModeEnabled: boolean;
  visible: boolean;
  yielded: boolean;
  scope: AgentCursorScope;
  mode: AgentCursorMode;
  x: number;
  y: number;
  label: string;
  clicking: boolean;
  targetRect: AgentCursorRect | null;
}

const INITIAL_STATE: AgentCursorState = {
  agentModeEnabled: false,
  visible: false,
  yielded: false,
  scope: "split",
  mode: "pointing",
  x: 24,
  y: 24,
  label: "",
  clicking: false,
  targetRect: null,
};

const AUTO_FADE_MS = 2200;
const AUTO_YIELD_MS = 1400;

class AgentCursorController {
  private state: AgentCursorState = { ...INITIAL_STATE };
  private listeners = new Set<(state: AgentCursorState) => void>();
  private fadeTimer: ReturnType<typeof setTimeout> | null = null;
  private clickTimer: ReturnType<typeof setTimeout> | null = null;
  private yieldTimer: ReturnType<typeof setTimeout> | null = null;
  private sequenceTimers: Array<ReturnType<typeof setTimeout>> = [];
  private manualAgentModeEnabled = false;
  private activeAutoAgentTurns = 0;
  private autoAgentFadeHold = false;

  getState(): AgentCursorState {
    return this.state;
  }

  private computeEffectiveAgentMode(): boolean {
    return (
      this.manualAgentModeEnabled ||
      this.activeAutoAgentTurns > 0 ||
      this.autoAgentFadeHold
    );
  }

  isAgentModeEnabled(): boolean {
    return this.state.agentModeEnabled;
  }

  setAgentModeEnabled(enabled: boolean): void {
    this.manualAgentModeEnabled = enabled;
    if (!enabled) {
      this.autoAgentFadeHold = false;
      const effective = this.computeEffectiveAgentMode();
      if (!effective) {
        if (this.fadeTimer) clearTimeout(this.fadeTimer);
        if (this.clickTimer) clearTimeout(this.clickTimer);
        if (this.yieldTimer) clearTimeout(this.yieldTimer);
        this.clearSequenceTimers();
        if (this.state.agentModeEnabled || this.state.visible) {
          this.state = { ...INITIAL_STATE, agentModeEnabled: false };
          this.emit();
        }
        return;
      }
    }
    const nextEnabled = this.computeEffectiveAgentMode();
    if (this.state.agentModeEnabled === nextEnabled) return;
    this.state = { ...this.state, agentModeEnabled: nextEnabled };
    this.emit();
  }

  /**
   * Temporarily activates the non-intrusive Agent cursor for an auto-detected
   * Agent turn when manual Agent mode is OFF. Returns an idempotent release function
   * that lets any final click/status fade complete naturally before disabling.
   */
  beginAutoAgentTurn(): () => void {
    this.activeAutoAgentTurns += 1;
    this.autoAgentFadeHold = false;
    const nextEnabled = this.computeEffectiveAgentMode();
    if (this.state.agentModeEnabled !== nextEnabled) {
      this.state = { ...this.state, agentModeEnabled: nextEnabled };
      this.emit();
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.activeAutoAgentTurns = Math.max(0, this.activeAutoAgentTurns - 1);
      if (this.activeAutoAgentTurns === 0 && !this.manualAgentModeEnabled) {
        if (this.state.visible) {
          // Keep cursor enabled briefly so the final click animation / auto-fade finishes cleanly
          this.autoAgentFadeHold = true;
        } else {
          this.autoAgentFadeHold = false;
          if (this.state.agentModeEnabled) {
            this.state = { ...this.state, agentModeEnabled: false };
            this.emit();
          }
        }
      }
    };
  }

  subscribe(listener: (state: AgentCursorState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private clearSequenceTimers(): void {
    for (const t of this.sequenceTimers) {
      clearTimeout(t);
    }
    this.sequenceTimers = [];
  }

  private scheduleFade(delayMs: number = AUTO_FADE_MS): void {
    if (this.fadeTimer) clearTimeout(this.fadeTimer);
    this.fadeTimer = setTimeout(() => {
      if (this.state.visible) {
        this.autoAgentFadeHold = false;
        this.state = {
          ...this.state,
          visible: false,
          clicking: false,
          targetRect: null,
          agentModeEnabled: this.computeEffectiveAgentMode(),
        };
        this.emit();
      }
    }, delayMs);
  }

  private resolveScopeContainer(preferredScope: AgentCursorScope): {
    scope: AgentCursorScope;
    container: HTMLElement | null;
  } {
    if (typeof document === "undefined") {
      return { scope: preferredScope, container: null };
    }
    let effectiveScope: AgentCursorScope = preferredScope;
    let container = document.querySelector<HTMLElement>(`[data-agent-scope="${effectiveScope}"]`);
    if (!container && effectiveScope === "split") {
      effectiveScope = "main";
      container = document.querySelector<HTMLElement>('[data-agent-scope="main"]');
    }
    return { scope: effectiveScope, container };
  }

  moveToPoint(options: {
    x: number;
    y: number;
    label: string;
    scope?: AgentCursorScope;
    mode?: AgentCursorMode;
    targetRect?: AgentCursorRect | null;
    click?: boolean;
    keepSequence?: boolean;
  }): void {
    if (!options.keepSequence) {
      this.clearSequenceTimers();
    }
    const scope = options.scope ?? "split";
    const mode: AgentCursorMode = options.mode ?? (options.click ? "clicking" : "pointing");
    this.state = {
      ...this.state,
      visible: true,
      yielded: false,
      scope,
      mode,
      x: Math.max(12, Math.round(options.x)),
      y: Math.max(12, Math.round(options.y)),
      label: options.label,
      clicking: Boolean(options.click),
      targetRect: options.targetRect ?? null,
    };
    this.emit();
    this.scheduleFade(mode === "done" ? 2600 : AUTO_FADE_MS);

    if (options.click) {
      if (this.clickTimer) clearTimeout(this.clickTimer);
      this.clickTimer = setTimeout(() => {
        if (this.state.clicking) {
          this.state = { ...this.state, clicking: false };
          this.emit();
        }
      }, 480);
    }
  }

  moveToSelector(options: {
    selector: string;
    label: string;
    scope?: AgentCursorScope;
    mode?: AgentCursorMode;
    click?: boolean;
    keepSequence?: boolean;
    requireTargetMatch?: boolean;
  }): boolean {
    const { scope: effectiveScope, container } = this.resolveScopeContainer(options.scope ?? "split");
    if (!container) return false;

    const containerRect = container.getBoundingClientRect();
    if (containerRect.width <= 0 || containerRect.height <= 0) {
      return false;
    }

    const scopedSelector = options.selector.replace(
      /\[data-agent-scope="(?:split|main)"\]/g,
      `[data-agent-scope="${effectiveScope}"]`
    );
    const target = container.querySelector<HTMLElement>(scopedSelector) ?? null;

    if (target && target !== container) {
      const rect = target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const relLeft = Math.max(0, Math.round(rect.left - (containerRect.left + (container.clientLeft || 0))));
        const relTop = Math.max(0, Math.round(rect.top - (containerRect.top + (container.clientTop || 0))));
        const clampedX = Math.min(
          containerRect.width - 150,
          relLeft + Math.min(rect.width * 0.45, 110)
        );
        const clampedY = Math.min(
          containerRect.height - 48,
          relTop + Math.min(rect.height * 0.5, 36)
        );
        this.moveToPoint({
          x: Math.max(18, clampedX),
          y: Math.max(18, clampedY),
          label: options.label,
          scope: effectiveScope,
          mode: options.mode,
          click: options.click,
          keepSequence: options.keepSequence,
          targetRect: {
            left: relLeft,
            top: relTop,
            width: Math.round(Math.min(rect.width, containerRect.width - relLeft)),
            height: Math.round(Math.min(rect.height, containerRect.height - relTop)),
          },
        });
        return true;
      }
    }

    if (options.requireTargetMatch) {
      return false;
    }

    const fallbackX = Math.max(28, Math.min(containerRect.width * 0.42, containerRect.width - 170));
    const fallbackY = Math.max(36, Math.min(containerRect.height * 0.28, 160));
    this.moveToPoint({
      x: fallbackX,
      y: fallbackY,
      label: options.label,
      scope: effectiveScope,
      mode: options.mode,
      click: options.click,
      keepSequence: options.keepSequence,
      targetRect: null,
    });
    return true;
  }

  /**
   * Locates a specific heading, checklist item, or text paragraph inside the pane's editor
   * and spotlights that exact line without ever stealing keyboard focus.
   */
  moveToTextInEditor(options: {
    query: string;
    label: string;
    scope?: AgentCursorScope;
    mode?: AgentCursorMode;
    click?: boolean;
  }): boolean {
    const { scope: effectiveScope, container } = this.resolveScopeContainer(options.scope ?? "split");
    if (!container) return false;

    const cleanQuery = (options.query || "").replace(/^#+\s*/, "").trim().toLowerCase();
    const containerRect = container.getBoundingClientRect();
    if (containerRect.width <= 0 || containerRect.height <= 0) return false;

    if (cleanQuery) {
      const candidates = container.querySelectorAll<HTMLElement>(
        ".ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror li, .ProseMirror p"
      );
      for (const el of Array.from(candidates)) {
        const text = (el.textContent || "").trim().toLowerCase();
        if (!text || !text.includes(cleanQuery)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const relLeft = Math.max(0, Math.round(rect.left - (containerRect.left + (container.clientLeft || 0))));
        const relTop = Math.max(0, Math.round(rect.top - (containerRect.top + (container.clientTop || 0))));
        if (relTop > containerRect.height || relTop + rect.height < 0) continue;
        this.moveToPoint({
          x: Math.max(20, Math.min(containerRect.width - 160, relLeft + Math.min(rect.width * 0.35, 120))),
          y: Math.max(18, Math.min(containerRect.height - 44, relTop + Math.min(rect.height * 0.5, 22))),
          label: options.label,
          scope: effectiveScope,
          mode: options.mode ?? "clicking",
          click: options.click ?? true,
          targetRect: {
            left: relLeft,
            top: relTop,
            width: Math.round(Math.min(rect.width, containerRect.width - relLeft)),
            height: Math.round(Math.min(rect.height, containerRect.height - relTop)),
          },
        });
        return true;
      }
    }

    return this.moveToSelector({
      selector: ".ProseMirror, textarea",
      label: options.label,
      scope: effectiveScope,
      mode: options.mode ?? "pointing",
      click: options.click,
    });
  }

  /**
   * Schedules cursor movement after React mounts/updates a pane (e.g. right after
   * opening Split View so `[data-agent-scope="split"]` is present in the DOM).
   */
  moveToSelectorAfterPaint(options: {
    selector: string;
    label: string;
    scope?: AgentCursorScope;
    mode?: AgentCursorMode;
    click?: boolean;
    delayMs?: number;
    requireTargetMatch?: boolean;
  }): void {
    this.clearSequenceTimers();
    const firstDelay = options.delayMs ?? 140;
    const t1 = setTimeout(() => {
      this.moveToSelector({
        selector: options.selector,
        label: options.label,
        scope: options.scope,
        mode: options.mode,
        click: options.click,
        requireTargetMatch: options.requireTargetMatch,
        keepSequence: true,
      });
    }, firstDelay);
    this.sequenceTimers.push(t1);
  }

  markDone(label?: string): void {
    if (!this.state.visible) return;
    this.clearSequenceTimers();
    this.state = {
      ...this.state,
      mode: "done",
      clicking: false,
      label: label || this.state.label,
    };
    this.emit();
    this.scheduleFade(2200);
  }

  notifyUserActivity(): void {
    if (!this.state.visible) return;
    if (!this.state.yielded) {
      this.state = { ...this.state, yielded: true };
      this.emit();
    }
    if (this.yieldTimer) clearTimeout(this.yieldTimer);
    this.yieldTimer = setTimeout(() => {
      if (this.state.yielded) {
        this.state = { ...this.state, yielded: false };
        this.emit();
      }
    }, AUTO_YIELD_MS);
  }

  hide(): void {
    if (this.fadeTimer) clearTimeout(this.fadeTimer);
    if (this.clickTimer) clearTimeout(this.clickTimer);
    if (this.yieldTimer) clearTimeout(this.yieldTimer);
    this.clearSequenceTimers();
    this.autoAgentFadeHold = false;
    this.state = { ...INITIAL_STATE, agentModeEnabled: this.computeEffectiveAgentMode() };
    this.emit();
  }
}

export const agentCursorController = new AgentCursorController();

/**
 * Subscribes to the shared non-intrusive Agent cursor state for a given pane scope
 * and attaches scoped user-activity listeners so Auto-Yield triggers only when
 * the user actively interacts inside that working pane (never from clicking Luno AI controls).
 */
export function useAgentCursor(scope: AgentCursorScope): AgentCursorState {
  const [state, setState] = useState<AgentCursorState>(() => agentCursorController.getState());

  useEffect(() => {
    return agentCursorController.subscribe(setState);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !state.visible || state.scope !== scope) {
      return;
    }
    const scopeRoot = document.querySelector<HTMLElement>(`[data-agent-scope="${scope}"]`);
    if (!scopeRoot) return;

    let lastMouseX: number | null = null;
    let lastMouseY: number | null = null;

    const isInsideLunoAiChat = (target: EventTarget | null): boolean =>
      target instanceof Element && Boolean(target.closest('[data-luno-ai-view="true"]'));

    const handleKeyOrClick = (event: Event) => {
      if (isInsideLunoAiChat(event.target)) return;
      agentCursorController.notifyUserActivity();
    };

    const handleMouseMove = (event: MouseEvent) => {
      if (isInsideLunoAiChat(event.target)) return;
      if (lastMouseX === null || lastMouseY === null) {
        lastMouseX = event.clientX;
        lastMouseY = event.clientY;
        return;
      }
      const dist = Math.hypot(event.clientX - lastMouseX, event.clientY - lastMouseY);
      if (dist >= 18) {
        lastMouseX = event.clientX;
        lastMouseY = event.clientY;
        agentCursorController.notifyUserActivity();
      }
    };

    scopeRoot.addEventListener("keydown", handleKeyOrClick, { passive: true });
    scopeRoot.addEventListener("pointerdown", handleKeyOrClick, { passive: true });
    scopeRoot.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      scopeRoot.removeEventListener("keydown", handleKeyOrClick);
      scopeRoot.removeEventListener("pointerdown", handleKeyOrClick);
      scopeRoot.removeEventListener("mousemove", handleMouseMove);
    };
  }, [state.visible, state.scope, scope]);

  return state;
}
