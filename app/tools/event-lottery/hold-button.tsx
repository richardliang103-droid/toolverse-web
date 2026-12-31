"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

/** 預設長按時間（毫秒）：短於 1 秒容易誤觸，超過 2 秒會變成等待。 */
export const DEFAULT_HOLD_DURATION_MS = 1200;

type HoldPhase = "idle" | "holding";

type ActiveInput =
  | { kind: "pointer"; pointerId: number }
  | { kind: "key"; key: "Enter" | " " };

export interface HoldButtonProps
  extends Omit<ComponentProps<"button">, "onClick" | "type" | "children"> {
  /** 按鈕顯示的文字，同時說明動作與長按操作方式（例如「長按刪除」）。 */
  children: ReactNode;
  /** 長按填滿時執行一次。單純短按或連點不會觸發。 */
  onHold: () => void;
  /** 按下前的前置檢查；回傳 false 時直接中止，不開始填色。 */
  onBeforeHold?: () => boolean;
  /** 需按住的毫秒數，預設 1200ms，與 CSS `--hold-duration` 同步。 */
  durationMs?: number;
}

/**
 * 純長按確認按鈕（用於不可復原的刪除／重置操作）：
 * - 必須持續按住達 `durationMs`（預設 1.2 秒）直到填色完成才執行 `onHold`。
 * - 單純點擊、提早放開或連點多次都不會執行，徹底移除兩段式點擊刪除。
 * - 移出按鈕、手指捲動、切換視窗、移開焦點或按 Escape 都會中止長按。
 */
export function HoldButton({
  children,
  onHold,
  onBeforeHold,
  durationMs = DEFAULT_HOLD_DURATION_MS,
  className = "button button-danger",
  disabled,
  style,
  onBlur,
  onContextMenu,
  onKeyDown,
  onKeyUp,
  onPointerCancel,
  onPointerDown,
  onPointerLeave,
  onPointerMove,
  onPointerUp,
  ...buttonProps
}: HoldButtonProps) {
  const [phase, setPhase] = useState<HoldPhase>("idle");
  const [hint, setHint] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const phaseRef = useRef<HoldPhase>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeInputRef = useRef<ActiveInput | null>(null);
  const completedDuringPressRef = useRef(false);
  const onHoldRef = useRef(onHold);
  const onBeforeHoldRef = useRef(onBeforeHold);

  useEffect(() => {
    onHoldRef.current = onHold;
    onBeforeHoldRef.current = onBeforeHold;
  }, [onHold, onBeforeHold]);

  const setHoldPhase = useCallback((next: HoldPhase) => {
    phaseRef.current = next;
    if (buttonRef.current) {
      buttonRef.current.dataset.holdState = next;
    }
    setPhase(next);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const announceEarlyRelease = useCallback(() => {
    if (hintTimerRef.current !== null) clearTimeout(hintTimerRef.current);
    setHint("請持續長按直到填滿以確認操作");
    hintTimerRef.current = setTimeout(() => {
      hintTimerRef.current = null;
      setHint("");
    }, 1500);
  }, []);

  const cancelHold = useCallback(() => {
    clearTimer();
    activeInputRef.current = null;
    completedDuringPressRef.current = false;
    setHoldPhase("idle");
  }, [clearTimer, setHoldPhase]);

  const startHolding = useCallback((input: ActiveInput) => {
    if (onBeforeHoldRef.current && !onBeforeHoldRef.current()) return;
    clearTimer();
    if (hintTimerRef.current !== null) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setHint("");
    completedDuringPressRef.current = false;
    activeInputRef.current = input;
    setHoldPhase("holding");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      completedDuringPressRef.current = true;
      setHoldPhase("idle");
      if (onBeforeHoldRef.current && !onBeforeHoldRef.current()) return;
      onHoldRef.current();
    }, durationMs);
  }, [clearTimer, durationMs, setHoldPhase]);

  useEffect(() => {
    return () => {
      clearTimer();
      if (hintTimerRef.current !== null) clearTimeout(hintTimerRef.current);
    };
  }, [clearTimer]);

  useEffect(() => {
    if (!disabled) return;
    clearTimer();
    activeInputRef.current = null;
    completedDuringPressRef.current = false;
    phaseRef.current = "idle";
    if (buttonRef.current) {
      buttonRef.current.dataset.holdState = "idle";
    }
  }, [disabled, clearTimer]);

  const visiblePhase: HoldPhase = disabled ? "idle" : phase;

  useEffect(() => {
    if (visiblePhase === "idle") return;

    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancelHold();
      }
    }

    function handleWindowPointerEnd(event: globalThis.PointerEvent) {
      const active = activeInputRef.current;
      if (active?.kind === "pointer" && active.pointerId === event.pointerId) {
        if (buttonRef.current && event.target instanceof Node && buttonRef.current.contains(event.target)) {
          return;
        }
        cancelHold();
      }
    }

    function handleWindowBlur() {
      cancelHold();
    }

    function handleVisibilityChange() {
      if (document.hidden) cancelHold();
    }

    window.addEventListener("keydown", handleWindowKeyDown, true);
    window.addEventListener("pointerup", handleWindowPointerEnd);
    window.addEventListener("pointercancel", handleWindowPointerEnd);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown, true);
      window.removeEventListener("pointerup", handleWindowPointerEnd);
      window.removeEventListener("pointercancel", handleWindowPointerEnd);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [visiblePhase, cancelHold]);

  function isInsideButton(clientX: number, clientY: number) {
    const button = buttonRef.current;
    if (!button) return false;
    const rect = button.getBoundingClientRect();
    return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    onPointerDown?.(event);
    if (event.defaultPrevented || disabled) return;
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    if (phaseRef.current !== "idle") return;

    startHolding({ kind: "pointer", pointerId: event.pointerId });
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    onPointerMove?.(event);
    if (activeInputRef.current?.kind === "pointer" && activeInputRef.current.pointerId === event.pointerId) {
      if (!isInsideButton(event.clientX, event.clientY)) {
        cancelHold();
      }
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>) {
    onPointerUp?.(event);
    if (disabled) return;

    if (completedDuringPressRef.current) {
      completedDuringPressRef.current = false;
      activeInputRef.current = null;
      return;
    }

    if (activeInputRef.current?.kind === "pointer" && activeInputRef.current.pointerId === event.pointerId) {
      const releasedEarly = phaseRef.current === "holding" && isInsideButton(event.clientX, event.clientY);
      cancelHold();
      if (releasedEarly) announceEarlyRelease();
    }
  }

  function handlePointerLeave(event: PointerEvent<HTMLButtonElement>) {
    onPointerLeave?.(event);
    if (activeInputRef.current?.kind === "pointer" && activeInputRef.current.pointerId === event.pointerId) {
      cancelHold();
    }
  }

  function handlePointerCancel(event: PointerEvent<HTMLButtonElement>) {
    onPointerCancel?.(event);
    if (activeInputRef.current?.kind === "pointer" && activeInputRef.current.pointerId === event.pointerId) {
      cancelHold();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || disabled) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "Enter" && event.key !== " ") return;

    event.preventDefault();
    if (event.repeat) return;
    if (phaseRef.current !== "idle") return;

    startHolding({ kind: "key", key: event.key });
  }

  function handleKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
    onKeyUp?.(event);
    if (event.key !== "Enter" && event.key !== " ") return;

    if (completedDuringPressRef.current) {
      completedDuringPressRef.current = false;
      activeInputRef.current = null;
      return;
    }

    if (activeInputRef.current?.kind === "key" && activeInputRef.current.key === event.key) {
      const releasedEarly = phaseRef.current === "holding";
      cancelHold();
      if (releasedEarly) announceEarlyRelease();
    }
  }

  function handleBlur(event: React.FocusEvent<HTMLButtonElement>) {
    onBlur?.(event);
    if (phaseRef.current !== "idle") {
      cancelHold();
    }
  }

  function handleContextMenu(event: React.MouseEvent<HTMLButtonElement>) {
    onContextMenu?.(event);
    if (phaseRef.current === "holding") {
      event.preventDefault();
    }
  }

  const mergedStyle = {
    "--hold-duration": `${durationMs}ms`,
    ...style,
  } as CSSProperties;

  return (
    <>
      <button
        {...buttonProps}
        ref={buttonRef}
        type="button"
        disabled={disabled}
        className={`${className} event-lottery-hold`}
        data-hold-state={visiblePhase}
        style={mergedStyle}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerCancel}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={handleBlur}
        onContextMenu={handleContextMenu}
      >
        <span className="event-lottery-hold-label">{children}</span>
      </button>
      <output className="event-lottery-hold-status">{disabled ? "" : hint}</output>
    </>
  );
}
