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

/** 進入「再按一次」狀態後的防誤觸緩衝（毫秒），避免快速連點兩下直接誤刪。 */
const DOUBLE_PRESS_GUARD_MS = 300;

type HoldPhase = "idle" | "holding" | "armed";

type ActiveInput =
  | { kind: "pointer"; pointerId: number }
  | { kind: "key"; key: "Enter" | " " };

export interface HoldButtonProps
  extends Omit<ComponentProps<"button">, "onClick" | "type" | "children"> {
  /** 平常顯示的文字，同時說明動作與操作方式（例如「長按刪除」）。 */
  children: ReactNode;
  /** 提早放開後顯示的二次確認文字（例如「再按一次刪除」）。 */
  again: string;
  /** 長按填滿，或在二次確認狀態下再次按下時呼叫一次。 */
  onHold: () => void;
  /** 按下前的前置檢查；回傳 false 時直接中止，不開始填色也不進入二次確認。 */
  onBeforeHold?: () => boolean;
  /** 需按住的毫秒數，預設 1200ms，與 CSS `--hold-duration` 同步。 */
  durationMs?: number;
}

/**
 * 長按確認按鈕（用於不可復原的刪除／重置操作）：
 * - 按住達 `durationMs`（預設 1.2 秒）填滿後才執行 `onHold`。
 * - 提早放開（短按）不會執行，而是切換成第二段提示文字 `again` 並由相鄰的
 *   `<output>` 播報給螢幕閱讀器，供無法持續長按的使用者再按一次確認。
 * - 移出按鈕、捲動、切換視窗、移開焦點或按 Escape 都會中止長按或收回確認詢問。
 * - 兩段文字共用同一個 grid cell，按鈕寬度固定為較長者，切換時版面不抖動。
 */
export function HoldButton({
  children,
  again,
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
  const buttonRef = useRef<HTMLButtonElement>(null);
  const phaseRef = useRef<HoldPhase>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeInputRef = useRef<ActiveInput | null>(null);
  const pendingConfirmRef = useRef<ActiveInput | null>(null);
  const armedAtRef = useRef(0);
  const completedDuringPressRef = useRef(false);
  const ignoreNextClickRef = useRef(false);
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

  const cancelAll = useCallback(() => {
    clearTimer();
    activeInputRef.current = null;
    pendingConfirmRef.current = null;
    completedDuringPressRef.current = false;
    setHoldPhase("idle");
  }, [clearTimer, setHoldPhase]);

  const triggerAction = useCallback(() => {
    if (onBeforeHoldRef.current && !onBeforeHoldRef.current()) {
      cancelAll();
      return;
    }
    clearTimer();
    activeInputRef.current = null;
    pendingConfirmRef.current = null;
    setHoldPhase("idle");
    onHoldRef.current();
  }, [cancelAll, clearTimer, setHoldPhase]);

  const startHolding = useCallback((input: ActiveInput) => {
    if (onBeforeHoldRef.current && !onBeforeHoldRef.current()) return;
    clearTimer();
    completedDuringPressRef.current = false;
    pendingConfirmRef.current = null;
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

  const enterArmed = useCallback(() => {
    clearTimer();
    activeInputRef.current = null;
    pendingConfirmRef.current = null;
    armedAtRef.current = Date.now();
    setHoldPhase("armed");
  }, [clearTimer, setHoldPhase]);

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  useEffect(() => {
    if (!disabled) return;
    clearTimer();
    activeInputRef.current = null;
    pendingConfirmRef.current = null;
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
        cancelAll();
      }
    }

    function handleDocumentPointerDown(event: globalThis.PointerEvent) {
      if (
        phaseRef.current === "armed" &&
        buttonRef.current &&
        event.target instanceof Node &&
        !buttonRef.current.contains(event.target)
      ) {
        cancelAll();
      }
    }

    function handleWindowPointerEnd(event: globalThis.PointerEvent) {
      const active = activeInputRef.current;
      if (active?.kind === "pointer" && active.pointerId === event.pointerId) {
        if (buttonRef.current && event.target instanceof Node && buttonRef.current.contains(event.target)) {
          return;
        }
        cancelAll();
      }
      const pending = pendingConfirmRef.current;
      if (pending?.kind === "pointer" && pending.pointerId === event.pointerId) {
        pendingConfirmRef.current = null;
      }
    }

    function handleWindowBlur() {
      cancelAll();
    }

    function handleVisibilityChange() {
      if (document.hidden) cancelAll();
    }

    window.addEventListener("keydown", handleWindowKeyDown, true);
    document.addEventListener("pointerdown", handleDocumentPointerDown, true);
    window.addEventListener("pointerup", handleWindowPointerEnd);
    window.addEventListener("pointercancel", handleWindowPointerEnd);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown, true);
      document.removeEventListener("pointerdown", handleDocumentPointerDown, true);
      window.removeEventListener("pointerup", handleWindowPointerEnd);
      window.removeEventListener("pointercancel", handleWindowPointerEnd);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [visiblePhase, cancelAll]);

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

    completedDuringPressRef.current = false;

    if (phaseRef.current === "armed") {
      if (Date.now() - armedAtRef.current < DOUBLE_PRESS_GUARD_MS || (event.pointerType === "mouse" && event.detail > 1)) {
        ignoreNextClickRef.current = true;
        return;
      }
      pendingConfirmRef.current = { kind: "pointer", pointerId: event.pointerId };
      return;
    }

    if (phaseRef.current === "idle") {
      startHolding({ kind: "pointer", pointerId: event.pointerId });
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    onPointerMove?.(event);
    if (activeInputRef.current?.kind === "pointer" && activeInputRef.current.pointerId === event.pointerId) {
      if (!isInsideButton(event.clientX, event.clientY)) {
        cancelAll();
      }
      return;
    }
    if (pendingConfirmRef.current?.kind === "pointer" && pendingConfirmRef.current.pointerId === event.pointerId) {
      if (!isInsideButton(event.clientX, event.clientY)) {
        pendingConfirmRef.current = null;
      }
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>) {
    onPointerUp?.(event);
    if (disabled) return;

    if (completedDuringPressRef.current) {
      completedDuringPressRef.current = false;
      activeInputRef.current = null;
      ignoreNextClickRef.current = true;
      return;
    }

    if (activeInputRef.current?.kind === "pointer" && activeInputRef.current.pointerId === event.pointerId) {
      ignoreNextClickRef.current = true;
      if (phaseRef.current === "holding" && isInsideButton(event.clientX, event.clientY)) {
        enterArmed();
      } else {
        cancelAll();
      }
      return;
    }

    if (pendingConfirmRef.current?.kind === "pointer" && pendingConfirmRef.current.pointerId === event.pointerId) {
      pendingConfirmRef.current = null;
      ignoreNextClickRef.current = true;
      if (phaseRef.current === "armed" && isInsideButton(event.clientX, event.clientY)) {
        triggerAction();
      }
    }
  }

  function handlePointerLeave(event: PointerEvent<HTMLButtonElement>) {
    onPointerLeave?.(event);
    if (activeInputRef.current?.kind === "pointer" && activeInputRef.current.pointerId === event.pointerId) {
      cancelAll();
    }
    if (pendingConfirmRef.current?.kind === "pointer" && pendingConfirmRef.current.pointerId === event.pointerId) {
      pendingConfirmRef.current = null;
    }
  }

  function handlePointerCancel(event: PointerEvent<HTMLButtonElement>) {
    onPointerCancel?.(event);
    if (activeInputRef.current?.kind === "pointer" && activeInputRef.current.pointerId === event.pointerId) {
      cancelAll();
    }
    if (pendingConfirmRef.current?.kind === "pointer" && pendingConfirmRef.current.pointerId === event.pointerId) {
      pendingConfirmRef.current = null;
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || disabled) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "Enter" && event.key !== " ") return;

    event.preventDefault();
    if (event.repeat) return;

    completedDuringPressRef.current = false;

    if (phaseRef.current === "armed") {
      if (Date.now() - armedAtRef.current < DOUBLE_PRESS_GUARD_MS) return;
      pendingConfirmRef.current = { kind: "key", key: event.key };
      return;
    }

    if (phaseRef.current === "idle") {
      startHolding({ kind: "key", key: event.key });
    }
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
      if (phaseRef.current === "holding") {
        enterArmed();
      } else {
        cancelAll();
      }
      return;
    }

    if (pendingConfirmRef.current?.kind === "key" && pendingConfirmRef.current.key === event.key) {
      pendingConfirmRef.current = null;
      if (phaseRef.current === "armed") {
        triggerAction();
      }
    }
  }

  function handleClick() {
    if (ignoreNextClickRef.current) {
      ignoreNextClickRef.current = false;
      return;
    }
    if (disabled) return;
    // 給語音控制、螢幕閱讀器或程式化 .click() 等沒有 pointerdown／keydown 的互動路徑。
    if (phaseRef.current === "idle") {
      if (onBeforeHoldRef.current && !onBeforeHoldRef.current()) return;
      enterArmed();
    } else if (phaseRef.current === "armed") {
      if (Date.now() - armedAtRef.current < DOUBLE_PRESS_GUARD_MS) return;
      triggerAction();
    }
  }

  function handleBlur(event: React.FocusEvent<HTMLButtonElement>) {
    onBlur?.(event);
    if (phaseRef.current !== "idle") {
      cancelAll();
    }
  }

  function handleContextMenu(event: React.MouseEvent<HTMLButtonElement>) {
    onContextMenu?.(event);
    if (phaseRef.current === "holding") {
      event.preventDefault();
    }
  }

  const isArmed = visiblePhase === "armed";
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
        onClick={handleClick}
        onBlur={handleBlur}
        onContextMenu={handleContextMenu}
      >
        <span className="event-lottery-hold-label" data-hidden={isArmed ? "true" : undefined} aria-hidden={isArmed || undefined}>
          {children}
        </span>
        <span className="event-lottery-hold-label" data-hidden={!isArmed ? "true" : undefined} aria-hidden={!isArmed || undefined}>
          {again}
        </span>
      </button>
      <output className="event-lottery-hold-status">{isArmed ? again : ""}</output>
    </>
  );
}
