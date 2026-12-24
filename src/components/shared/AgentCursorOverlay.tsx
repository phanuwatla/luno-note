import { AnimatePresence, motion } from "framer-motion";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { useAgentCursor, type AgentCursorScope } from "@/hooks/useAgentCursor";
import { useTranslation } from "@/hooks/useTranslation";
import { LUNO_INSTANT_TRANSITION, LUNO_SPRING_SOFT, useAnimationsEnabled } from "@/lib/motion";

export interface AgentCursorOverlayProps {
  scope: AgentCursorScope;
}

/**
 * Scoped, non-blocking virtual cursor overlay for Luno Agent.
 * Strictly `pointer-events-none` and `aria-hidden` so it never steals focus
 * from the user's active editor caret, shows real element spotlights & activity modes,
 * and obeys Auto-Yield when the user works inside the same pane.
 */
export function AgentCursorOverlay({ scope }: AgentCursorOverlayProps) {
  const appSettingsCtx = useAppSettingsSafe();
  const settings = appSettingsCtx?.settings;
  const animationsEnabled = useAnimationsEnabled();
  const { t } = useTranslation();
  const cursor = useAgentCursor(scope);

  const cursorEnabled =
    cursor.agentModeEnabled &&
    (settings?.aiAgentCursorEnabled ?? true) &&
    settings?.aiAgentWorkspacePolicy !== "minimal";

  const isVisibleInScope = cursorEnabled && cursor.visible && cursor.scope === scope;
  const labelText = cursor.label || t("lunoAi.agentCursorDefaultLabel");
  const transition = animationsEnabled ? LUNO_SPRING_SOFT : LUNO_INSTANT_TRANSITION;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-30"
    >
      <AnimatePresence>
        {/* Subtle dedicated Split-Pane active frame so the user knows Agent owns the right pane */}
        {isVisibleInScope && scope === "split" && !cursor.yielded && (
          <motion.div
            key="agent-split-pane-aura"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 ring-2 ring-inset ring-primary/25"
          />
        )}

        {/* Precise element spotlight around targeted omnibox, heading, button, or input */}
        {isVisibleInScope && cursor.targetRect && (
          <motion.div
            key="agent-target-highlight"
            initial={{
              opacity: 0,
              x: cursor.targetRect.left,
              y: cursor.targetRect.top,
              width: cursor.targetRect.width,
              height: cursor.targetRect.height,
            }}
            animate={{
              opacity: cursor.yielded ? 0.15 : 1,
              x: cursor.targetRect.left,
              y: cursor.targetRect.top,
              width: cursor.targetRect.width,
              height: cursor.targetRect.height,
            }}
            exit={{ opacity: 0 }}
            transition={animationsEnabled ? { duration: 0.18, ease: [0.22, 1, 0.36, 1] } : LUNO_INSTANT_TRANSITION}
            className="box-border absolute top-0 left-0 rounded-lg border-2 border-primary/65 bg-primary/[0.08] shadow-sm"
          />
        )}

        {isVisibleInScope && (
          <motion.div
            key="agent-virtual-cursor"
            initial={{
              opacity: 0,
              scale: 0.86,
              x: Math.max(4, cursor.x - 46),
              y: Math.max(4, cursor.y - 31),
            }}
            animate={{
              opacity: cursor.yielded ? 0.2 : 1,
              scale: cursor.clicking ? 0.9 : 1,
              x: cursor.x - 4,
              y: cursor.y - 3,
            }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={transition}
            className="absolute top-0 left-0 flex items-start gap-1.5"
          >
            <div className="relative flex items-center justify-center">
              {cursor.clicking && (
                <motion.span
                  initial={{ scale: 0.45, opacity: 0.9 }}
                  animate={{ scale: 2.5, opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="absolute w-6 h-6 rounded-full border-2 border-primary"
                />
              )}
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                className="drop-shadow-md text-primary"
              >
                <path
                  d="M4.5 3.5L19.5 11.2L12.6 13.4L10.2 20.3L4.5 3.5Z"
                  fill="currentColor"
                  stroke="hsl(var(--card))"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div className="mt-3 max-w-[240px] truncate rounded-full border border-primary/35 bg-card/95 px-2.5 py-1 text-xs font-semibold text-foreground shadow-md backdrop-blur-sm">
              {cursor.yielded ? t("lunoAi.agentStatusYielded") : labelText}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
