import { agentCursorController, type AgentCursorScope } from "@/hooks/useAgentCursor";
import type { ValidatedAiAction } from "@/lib/lunoAiActions";

export const MAX_AGENT_STEPS = 8;

export type LunoAgentPhase =
  | "idle"
  | "planning"
  | "acting"
  | "observing"
  | "waiting_confirmation"
  | "completed"
  | "aborted"
  | "error";

export interface LunoAgentStep {
  id: string;
  index: number;
  label: string;
  kind: string;
  status: "pending" | "running" | "done" | "skipped" | "aborted";
}

export interface LunoAgentRunState {
  runId: string | null;
  phase: LunoAgentPhase;
  steps: LunoAgentStep[];
  currentStepIndex: number;
  maxSteps: number;
  error?: string;
}

const INITIAL_RUN_STATE: LunoAgentRunState = {
  runId: null,
  phase: "idle",
  steps: [],
  currentStepIndex: 0,
  maxSteps: MAX_AGENT_STEPS,
};

/**
 * Patches the body of a specific Markdown heading section without rewriting
 * unrelated parts of the note.
 */
export function patchMarkdownSection(
  content: string,
  sectionHeading: string,
  replacementBody: string
): { updated: string; matched: boolean } {
  const target = sectionHeading.replace(/^#+\s*/, "").trim().toLowerCase();
  if (!target) return { updated: content, matched: false };

  const lines = (content || "").split(/\r?\n/);
  const headingRe = /^(#{1,6})\s+(.+?)\s*$/;
  let startIdx = -1;
  let startLevel = 0;

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(headingRe);
    if (!match) continue;
    const level = match[1].length;
    const title = match[2].trim().toLowerCase();
    if (title === target || title.includes(target)) {
      startIdx = i;
      startLevel = level;
      break;
    }
  }

  if (startIdx === -1) {
    return { updated: content, matched: false };
  }

  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    const match = lines[i].match(headingRe);
    if (match && match[1].length <= startLevel) {
      endIdx = i;
      break;
    }
  }

  const normalizedBody = replacementBody.replace(/\r\n/g, "\n").trimEnd();
  const nextLines = [
    ...lines.slice(0, startIdx + 1),
    ...(normalizedBody ? normalizedBody.split("\n") : []),
    ...lines.slice(endIdx),
  ];

  return { updated: nextLines.join("\n"), matched: true };
}

/**
 * Toggles or sets a Markdown checklist task (`- [ ]` / `- [x]`) matching `taskQuery`.
 */
export function toggleMarkdownTaskItem(
  content: string,
  taskQuery: string,
  completed?: boolean
): { updated: string; matched: boolean } {
  const query = taskQuery.trim().toLowerCase();
  if (!query) return { updated: content, matched: false };

  const lines = (content || "").split(/\r?\n/);
  const taskRe = /^(\s*[-*+]\s+\[)([ xX])(\]\s+)(.+)$/;
  let matched = false;

  const nextLines = lines.map((line) => {
    if (matched) return line;
    const m = line.match(taskRe);
    if (!m) return line;
    if (!m[4].toLowerCase().includes(query)) return line;

    matched = true;
    const isCurrentlyChecked = m[2].toLowerCase() === "x";
    const nextChecked = typeof completed === "boolean" ? completed : !isCurrentlyChecked;
    return `${m[1]}${nextChecked ? "x" : " "}${m[3]}${m[4]}`;
  });

  return { updated: nextLines.join("\n"), matched };
}

/**
 * Resolves which pane scope and DOM target the non-intrusive Agent cursor
 * should point to for a given action, honoring `aiAgentWorkspacePolicy`.
 */
export function resolveAgentCursorTargetForAction(
  action: ValidatedAiAction,
  policy: "split-only" | "follow-active" | "minimal"
): { scope: AgentCursorScope; selector: string } | null {
  if (policy === "minimal") return null;

  const isSplitPreferred =
    policy === "split-only" ||
    action.kind === "open_split_view" ||
    action.kind === "open_web_url" ||
    action.kind === "open_note";

  const scope: AgentCursorScope = isSplitPreferred ? "split" : "main";

  switch (action.kind) {
    case "open_split_view":
    case "open_note":
    case "open_web_url":
      return { scope, selector: `[data-agent-scope="${scope}"]` };
    case "append_to_note":
    case "propose_note_edit":
    case "patch_note_section":
    case "toggle_note_task_item":
    case "add_wikilinks_to_note":
      return { scope, selector: `[data-agent-scope="${scope}"] .ProseMirror, [data-agent-scope="${scope}"] textarea, [data-agent-scope="${scope}"]` };
    default:
      return { scope, selector: `[data-agent-scope="${scope}"]` };
  }
}

class LunoAgentRunner {
  private state: LunoAgentRunState = { ...INITIAL_RUN_STATE };
  private listeners = new Set<(state: LunoAgentRunState) => void>();
  private abortController: AbortController | null = null;
  private stepCounter = 0;

  getState(): LunoAgentRunState {
    return this.state;
  }

  subscribe(listener: (state: LunoAgentRunState) => void): () => void {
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

  startRun(maxSteps: number = MAX_AGENT_STEPS): AbortSignal {
    if (this.abortController) {
      this.abortController.abort();
    }
    this.abortController = new AbortController();
    this.stepCounter = 0;
    this.state = {
      runId: `agent_${Date.now()}`,
      phase: "planning",
      steps: [],
      currentStepIndex: 0,
      maxSteps: Math.min(Math.max(1, maxSteps), MAX_AGENT_STEPS),
    };
    this.emit();
    return this.abortController.signal;
  }

  setPhase(phase: LunoAgentPhase, error?: string): void {
    this.state = { ...this.state, phase, error };
    this.emit();
  }

  pushStep(kind: string, label: string): LunoAgentStep | null {
    if (this.state.steps.length >= this.state.maxSteps) {
      return null;
    }
    this.stepCounter += 1;
    const step: LunoAgentStep = {
      id: `step_${this.stepCounter}`,
      index: this.state.steps.length + 1,
      kind,
      label,
      status: "running",
    };
    const nextSteps = this.state.steps.map((s) =>
      s.status === "running" ? { ...s, status: "done" as const } : s
    );
    nextSteps.push(step);
    this.state = {
      ...this.state,
      phase: "acting",
      steps: nextSteps,
      currentStepIndex: step.index,
    };
    this.emit();
    return step;
  }

  finishStep(stepId: string, status: "done" | "skipped" | "aborted" = "done"): void {
    this.state = {
      ...this.state,
      steps: this.state.steps.map((s) => (s.id === stepId ? { ...s, status } : s)),
    };
    this.emit();
  }

  complete(): void {
    this.state = {
      ...this.state,
      phase: "completed",
      steps: this.state.steps.map((s) => (s.status === "running" ? { ...s, status: "done" } : s)),
    };
    this.emit();
    // Do NOT call agentCursorController.hide() here — allow the Ghost Cursor's
    // click animation and status pill to remain visible briefly and auto-fade naturally.
  }

  abort(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.state = {
      ...this.state,
      phase: "aborted",
      steps: this.state.steps.map((s) =>
        s.status === "running" || s.status === "pending" ? { ...s, status: "aborted" } : s
      ),
    };
    this.emit();
    agentCursorController.hide();
  }

  reset(): void {
    this.abortController = null;
    this.state = { ...INITIAL_RUN_STATE };
    this.emit();
    agentCursorController.hide();
  }
}

export const lunoAgentRunner = new LunoAgentRunner();
