"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

// The portal target is stable after hydration. No DOM access on the server.
const subscribe = () => () => {};
const getTarget = () => document.body;
const getServerTarget = () => null;

type ToastNotice = { id: number; text: string; tone: "info" | "error" };

export function useToast() {
  const sequence = useRef(0);
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const showNotice = useCallback((text: string, tone: ToastNotice["tone"] = "info") => {
    setNotice({ id: ++sequence.current, text, tone });
  }, []);
  const dismissNotice = useCallback(() => setNotice(null), []);
  return { notice, showNotice, dismissNotice };
}

// Keep both live regions mounted even when there is no visible notification.
export function Toast({ notice, dismiss }: { notice: ToastNotice | null; dismiss: () => void }) {
  const target = useSyncExternalStore(subscribe, getTarget, getServerTarget);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  if (!notice && hovered) setHovered(false);
  if (!notice && focused) setFocused(false);
  const paused = hovered || focused;
  const id = notice?.id;
  const error = notice?.tone === "error";
  const duration = error ? 8000 : 4000;
  const remaining = useRef(duration);

  useEffect(() => {
    remaining.current = duration;
  }, [id, duration]);

  useEffect(() => {
    if (id === undefined || paused) return;
    const start = performance.now();
    const timer = window.setTimeout(dismiss, remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - start));
    };
  }, [id, paused, dismiss]);

  useEffect(() => {
    if (!error) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [error, dismiss]);

  if (!target) return null;
  return createPortal(
    <div data-toast-region="" className={notice ? "toast" : "sr-only"} data-tone={notice?.tone}
      role={error ? "dialog" : undefined}
      aria-label={error ? "操作提醒" : undefined}
      onPointerEnter={event => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      {notice && <span aria-hidden="true">{error ? "!" : "i"}</span>}
      <div>
        {error && <strong className="toast-title">操作提醒</strong>}
        <div role="status" aria-atomic="true">{!error && notice?.text}</div>
        <div role="alert" aria-atomic="true">{error && notice?.text}</div>
      </div>
      {notice && <>
        <button type="button" aria-label={error ? undefined : "關閉提示"} onClick={dismiss}>
          {error ? "知道了" : "×"}
        </button>
        <div key={id} aria-hidden="true" className="toast-progress"
          style={{ animationDuration: duration + "ms", animationPlayState: paused ? "paused" : "running" }} />
      </>}
    </div>,
    target,
  );
}
