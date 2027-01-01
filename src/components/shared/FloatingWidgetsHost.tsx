import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import type { FloatingClockExternalCommand } from "@/components/FloatingClock";

const FloatingCalculator = lazy(() => import("@/components/FloatingCalculator"));
const FloatingClock = lazy(() => import("@/components/FloatingClock"));
const FloatingTranslator = lazy(() => import("@/components/FloatingTranslator"));
const FloatingAudioRecorder = lazy(() => import("@/components/FloatingAudioRecorder"));

export interface FloatingWidgetsHostProps {
  rootDirHandle?: FileSystemDirectoryHandle | null;
}

type FloatingWidgetKey = "calculator" | "clock" | "translator" | "audio";

/**
 * Single root-level host for all 4 floating utility widgets (LN-ARCH-02 / H-07).
 * Mounted once inside Index.tsx so Split View never duplicates floating widgets
 * and tab switching preserves active timers, calculations, translations, and recordings.
 * Each widget chunk is lazy-loaded on first open and kept mounted afterwards to preserve state.
 */
export function FloatingWidgetsHost({ rootDirHandle }: FloatingWidgetsHostProps) {
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [clockOpen, setClockOpen] = useState(false);
  const [translatorOpen, setTranslatorOpen] = useState(false);
  const [audioRecorderOpen, setAudioRecorderOpen] = useState(false);

  const [mountedWidgets, setMountedWidgets] = useState<Record<FloatingWidgetKey, boolean>>({
    calculator: false,
    clock: false,
    translator: false,
    audio: false,
  });

  const markWidgetMounted = useCallback((key: FloatingWidgetKey) => {
    setMountedWidgets((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const [translatorInitialText, setTranslatorInitialText] = useState("");
  const [clockExternalCommand, setClockExternalCommand] = useState<FloatingClockExternalCommand | null>(null);
  const clockCommandCounterRef = useRef(0);
  const targetPaneIdRef = useRef<string | undefined>(undefined);

  // Maintain stacking order strictly inside floating z-index layer (40..49)
  const [stackOrder, setStackOrder] = useState<FloatingWidgetKey[]>([
    "calculator",
    "clock",
    "translator",
    "audio",
  ]);

  const bringToFront = useCallback((key: FloatingWidgetKey) => {
    setStackOrder((prev) => [...prev.filter((k) => k !== key), key]);
  }, []);

  const zIndexFor = useCallback(
    (key: FloatingWidgetKey) => {
      const idx = stackOrder.indexOf(key);
      return 41 + (idx >= 0 ? idx : 0);
    },
    [stackOrder],
  );

  useEffect(() => {
    const handleToggleCalc = () => {
      setCalculatorOpen((prev) => {
        const next = !prev;
        if (next) {
          markWidgetMounted("calculator");
          bringToFront("calculator");
        }
        return next;
      });
    };

    const handleToggleClock = () => {
      setClockOpen((prev) => {
        const next = !prev;
        if (next) {
          markWidgetMounted("clock");
          bringToFront("clock");
        }
        return next;
      });
    };

    const handleToggleTranslator = (e: Event) => {
      const detail = (e as CustomEvent<{ initialText?: string; forceOpen?: boolean; paneId?: string }>).detail;
      if (detail?.paneId) {
        targetPaneIdRef.current = detail.paneId;
      }
      if (detail?.forceOpen) {
        if (typeof detail.initialText === "string") {
          setTranslatorInitialText(detail.initialText);
        }
        markWidgetMounted("translator");
        bringToFront("translator");
        setTranslatorOpen(true);
        return;
      }
      setTranslatorOpen((prev) => {
        const next = !prev;
        if (next) {
          if (typeof detail?.initialText === "string") {
            setTranslatorInitialText(detail.initialText);
          } else {
            setTranslatorInitialText("");
          }
          markWidgetMounted("translator");
          bringToFront("translator");
        }
        return next;
      });
    };

    const handleToggleAudioRecorder = (e: Event) => {
      const detail = (e as CustomEvent<{ paneId?: string }>).detail;
      if (detail?.paneId) {
        targetPaneIdRef.current = detail.paneId;
      }
      setAudioRecorderOpen((prev) => {
        const next = !prev;
        if (next) {
          markWidgetMounted("audio");
          bringToFront("audio");
        }
        return next;
      });
    };

    const handleStartClockTimer = (e: Event) => {
      const detail = (
        e as CustomEvent<{ mode?: "timer" | "pomodoro"; minutes?: number; autoStart?: boolean }>
      ).detail;
      const mode = detail?.mode === "pomodoro" ? "pomodoro" : "timer";
      const minutes =
        typeof detail?.minutes === "number" && Number.isFinite(detail.minutes)
          ? Math.min(180, Math.max(1, Math.round(detail.minutes)))
          : 25;
      clockCommandCounterRef.current += 1;
      setClockExternalCommand({
        id: clockCommandCounterRef.current,
        mode,
        minutes,
        autoStart: detail?.autoStart !== false,
      });
      markWidgetMounted("clock");
      setClockOpen(true);
      bringToFront("clock");
    };

    window.addEventListener("app:toggle-calculator", handleToggleCalc);
    window.addEventListener("app:toggle-clock", handleToggleClock);
    window.addEventListener("app:start-clock-timer", handleStartClockTimer);
    window.addEventListener("app:toggle-translator", handleToggleTranslator);
    window.addEventListener("app:toggle-audio-recorder", handleToggleAudioRecorder);

    return () => {
      window.removeEventListener("app:toggle-calculator", handleToggleCalc);
      window.removeEventListener("app:toggle-clock", handleToggleClock);
      window.removeEventListener("app:start-clock-timer", handleStartClockTimer);
      window.removeEventListener("app:toggle-translator", handleToggleTranslator);
      window.removeEventListener("app:toggle-audio-recorder", handleToggleAudioRecorder);
    };
  }, [bringToFront, markWidgetMounted]);

  const handleInsertTranslation = useCallback((text: string) => {
    if (!text) return;
    window.dispatchEvent(
      new CustomEvent("luno:insert-translation", {
        detail: { text, paneId: targetPaneIdRef.current },
      }),
    );
  }, []);

  const handleInsertAudio = useCallback(
    (audioData: { src: string; title: string; relativeSrc?: string; blob?: Blob }) => {
      window.dispatchEvent(
        new CustomEvent("luno:insert-audio", {
          detail: { ...audioData, paneId: targetPaneIdRef.current },
        }),
      );
    },
    [],
  );

  return (
    <Suspense fallback={null}>
      {mountedWidgets.calculator && (
        <FloatingCalculator
          isOpen={calculatorOpen}
          onClose={() => setCalculatorOpen(false)}
          zIndex={zIndexFor("calculator")}
          onFocusWindow={() => bringToFront("calculator")}
        />
      )}

      {mountedWidgets.clock && (
        <FloatingClock
          isOpen={clockOpen}
          onClose={() => setClockOpen(false)}
          zIndex={zIndexFor("clock")}
          onFocusWindow={() => bringToFront("clock")}
          externalCommand={clockExternalCommand}
        />
      )}

      {mountedWidgets.translator && (
        <FloatingTranslator
          isOpen={translatorOpen}
          onClose={() => setTranslatorOpen(false)}
          initialText={translatorInitialText}
          onInsertTranslation={handleInsertTranslation}
          zIndex={zIndexFor("translator")}
          onFocusWindow={() => bringToFront("translator")}
        />
      )}

      {mountedWidgets.audio && (
        <FloatingAudioRecorder
          isOpen={audioRecorderOpen}
          onClose={() => setAudioRecorderOpen(false)}
          zIndex={zIndexFor("audio")}
          onFocusWindow={() => bringToFront("audio")}
          rootDirHandle={rootDirHandle}
          onInsertAudio={handleInsertAudio}
        />
      )}
    </Suspense>
  );
}

export default FloatingWidgetsHost;
