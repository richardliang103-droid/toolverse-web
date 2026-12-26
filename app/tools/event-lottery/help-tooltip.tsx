"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

type HelpTooltipProps = {
  /** 簡短清楚的操作說明文字。 */
  text: string;
  /** 給螢幕閱讀器識別的觸發器標籤，例如「說明：匯出備份」。 */
  label?: string;
  /** 舞台深色背景下使用高對比深色氣泡樣式。 */
  dark?: boolean;
  /** 當此生命週期鍵改變時，自動重設並關閉已開啟（釘選／懸停／聚焦）的氣泡。 */
  lifecycleKey?: string | number | boolean;
  /** 若提供子元素，會將控制項與 ? 觸發器包在同一個群組內避免換行分離。 */
  children?: ReactNode;
};

type BubblePosition = {
  top: number;
  left: number;
  placement: "top" | "bottom";
};

type HelpTooltipTriggerProps = {
  text: string;
  label: string;
  dark: boolean;
  lifecycleKey?: string | number | boolean;
};

type ActiveTooltipController = {
  id: string;
  close: () => void;
};

let activeTooltip: ActiveTooltipController | null = null;

function HelpTooltipTrigger({ text, label, dark, lifecycleKey }: HelpTooltipTriggerProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<BubblePosition | null>(null);
  const [prevLifecycleKey, setPrevLifecycleKey] = useState(lifecycleKey);

  // Reset open/position state during render without remounting the button so a
  // stationary pointer over the trigger does not fire a synthetic mouseenter.
  if (prevLifecycleKey !== lifecycleKey) {
    setPrevLifecycleKey(lifecycleKey);
    if (hovered) setHovered(false);
    if (focused) setFocused(false);
    if (pinned) setPinned(false);
    if (pos !== null) setPos(null);
  }

  const tooltipId = useId();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLSpanElement>(null);

  const isOpen = hovered || focused || pinned;

  const closeAll = useCallback(() => {
    if (activeTooltip?.id === tooltipId) {
      activeTooltip = null;
    }
    setPinned(false);
    setHovered(false);
    setFocused(false);
    setPos(null);
  }, [tooltipId]);

  const claimActive = useCallback(() => {
    if (activeTooltip && activeTooltip.id !== tooltipId) {
      activeTooltip.close();
    }
    activeTooltip = { id: tooltipId, close: closeAll };
  }, [tooltipId, closeAll]);

  useEffect(() => {
    if (!isOpen && activeTooltip?.id === tooltipId) {
      activeTooltip = null;
    }
  }, [isOpen, tooltipId]);

  useEffect(() => {
    return () => {
      if (activeTooltip?.id === tooltipId) {
        activeTooltip = null;
      }
    };
  }, [tooltipId]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const bubble = bubbleRef.current;
    if (!trigger || !bubble) return;

    const rect = trigger.getBoundingClientRect();
    const bRect = bubble.getBoundingClientRect();
    const margin = 8;
    const gap = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const spaceAbove = rect.top - margin;
    const spaceBelow = vh - rect.bottom - margin;
    const placement: "top" | "bottom" =
      spaceAbove >= bRect.height + gap || spaceAbove >= spaceBelow ? "top" : "bottom";
    const rawTop = placement === "top" ? rect.top - bRect.height - gap : rect.bottom + gap;
    const top = Math.max(margin, Math.min(rawTop, vh - bRect.height - margin));

    const rawLeft = rect.left + rect.width / 2 - bRect.width / 2;
    const left = Math.max(margin, Math.min(rawLeft, vw - bRect.width - margin));

    setPos((prev) =>
      prev && prev.top === top && prev.left === left && prev.placement === placement
        ? prev
        : { top, left, placement },
    );
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      updatePosition();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isOpen, text, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (wrapRef.current && event.target instanceof Node && !wrapRef.current.contains(event.target)) {
        closeAll();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeAll();
      }
    }

    function handleViewportChange() {
      updatePosition();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen, closeAll, updatePosition]);

  return (
    <span ref={wrapRef} className={`event-lottery-help-anchor${dark ? " event-lottery-help-anchor-dark" : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className="event-lottery-help-trigger"
        aria-label={label}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        onMouseEnter={() => {
          claimActive();
          setHovered(true);
        }}
        onMouseLeave={() => {
          setHovered(false);
          if (!focused && !pinned) setPos(null);
        }}
        onFocus={() => {
          claimActive();
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
          if (!hovered && !pinned) setPos(null);
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (pinned) {
            closeAll();
          } else {
            claimActive();
            setPinned(true);
          }
        }}
      >
        <span aria-hidden="true">?</span>
      </button>
      {isOpen && (
        <span
          ref={bubbleRef}
          id={tooltipId}
          role="tooltip"
          className="event-lottery-help-bubble"
          data-placement={pos?.placement ?? "top"}
          data-dark={dark ? "true" : undefined}
          style={pos ? { top: `${pos.top}px`, left: `${pos.left}px`, visibility: "visible" } : { visibility: "hidden" }}
        >
          {text}
        </span>
      )}
    </span>
  );
}

export function HelpTooltip({ text, label = "操作說明", dark = false, lifecycleKey, children }: HelpTooltipProps) {
  const trigger = (
    <HelpTooltipTrigger
      text={text}
      label={label}
      dark={dark}
      lifecycleKey={lifecycleKey}
    />
  );

  if (children === undefined) return trigger;

  return (
    <span className="event-lottery-help-group">
      {children}
      {trigger}
    </span>
  );
}
