import React, { useEffect, useRef, useState } from "react";

interface SplitResizerProps {
  onResize: (delta: number, totalDelta: number) => void;
  onResizeStart?: () => void;
  onResizeEnd?: () => void;
  onDoubleClick?: () => void;
  onKeyResize?: (delta: number) => void;
  ariaLabel?: string;
  ariaValueMin?: number;
  ariaValueMax?: number;
  ariaValueNow?: number;
  className?: string;
  indicatorClassName?: string;
  align?: "center" | "right";
  width?: number;
}

/**
 * Draggable vertical separator handle shared between split panes and the resizable sidebar.
 */
export default function SplitResizer({
  onResize,
  onResizeStart,
  onResizeEnd,
  onDoubleClick,
  onKeyResize,
  ariaLabel,
  ariaValueMin,
  ariaValueMax,
  ariaValueNow,
  className,
  indicatorClassName,
  align = "center",
  width = 5,
}: SplitResizerProps) {
  const dragging = useRef(false);
  const startX = useRef(0);
  const lastX = useRef(0);
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;
  const onResizeStartRef = useRef(onResizeStart);
  onResizeStartRef.current = onResizeStart;
  const onResizeEndRef = useRef(onResizeEnd);
  onResizeEndRef.current = onResizeEnd;
  const cleanupRef = useRef<(() => void) | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    cleanupRef.current?.();

    dragging.current = true;
    startX.current = e.clientX;
    lastX.current = e.clientX;
    setIsDragging(true);

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    onResizeStartRef.current?.();

    const onMouseMove = (ev: MouseEvent) => {
      if (!dragging.current) return;
      const delta = ev.clientX - lastX.current;
      const totalDelta = ev.clientX - startX.current;
      lastX.current = ev.clientX;
      onResizeRef.current(delta, totalDelta);
    };

    const finishDrag = () => {
      if (!dragging.current) return;
      dragging.current = false;
      setIsDragging(false);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", finishDrag);
      window.removeEventListener("blur", finishDrag);
      cleanupRef.current = null;
      onResizeEndRef.current?.();
    };

    cleanupRef.current = finishDrag;
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", finishDrag);
    window.addEventListener("blur", finishDrag);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onKeyResize) return;
    const step = e.shiftKey ? 32 : 16;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onKeyResize(-step);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onKeyResize(step);
    }
  };

  return (
    <>
      {isDragging && (
        <div
          className="fixed inset-0 z-30 cursor-col-resize select-none"
          aria-hidden="true"
        />
      )}
      <div
        style={{ width, cursor: "col-resize", background: "transparent" }}
        className={
          className ??
          "group relative z-10 -ml-px flex-shrink-0 flex-grow-0 transition-colors duration-100 focus:outline-none"
        }
        onMouseDown={onMouseDown}
        onDoubleClick={onDoubleClick}
        onKeyDown={handleKeyDown}
        role="separator"
        aria-orientation="vertical"
        aria-label={ariaLabel}
        aria-valuemin={ariaValueMin}
        aria-valuemax={ariaValueMax}
        aria-valuenow={ariaValueNow}
        tabIndex={onKeyResize ? 0 : -1}
      >
        <div
          className={
            indicatorClassName ??
            `${align === "right" ? "ml-auto" : "mx-auto"} h-full w-[2px] rounded transition-colors duration-150 ${
              isDragging
                ? "bg-primary"
                : "bg-transparent group-hover:bg-primary/50 group-focus-visible:bg-primary"
            }`
          }
        />
      </div>
    </>
  );
}
