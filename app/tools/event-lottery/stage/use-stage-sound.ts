import { useEffect, useRef, useState } from "react";
import type { LotteryEventState, StageDisplay } from "@/lib/event-lottery";
import { holdPoints } from "@/lib/event-lottery-motion.js";
import { createStageSound } from "./stage-sound.js";

// Audio only observes the stage. It cannot start, release or finish a draw.
export function useStageSound(state: LotteryEventState, display: StageDisplay, visible: number) {
  const [sound] = useState(() => createStageSound({ volume: 0.72 }));
  const [unlocked, setUnlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = display.phase === "drawing" || display.phase === "revealed" ? display.pendingReveal : null;
  const preview = display.phase === "preview" && display.rolling ? state.stagePreview : null;
  const enabled = state.soundEnabled && (pending?.soundEnabled ?? true);
  const id = pending?.drawId ?? preview?.shownAt;
  const theme = pending?.stageTheme ?? "classic";
  const started = Date.parse(pending?.startedAt ?? preview?.shownAt ?? "");
  const end = Date.parse(pending?.revealAt ?? preview?.revealAt ?? "");
  const semi = pending?.playMode === "semi";
  const waiting = !!pending?.waiting;
  const drawing = display.phase === "drawing" || !!preview;
  const total = pending?.winnerIds.length ?? 0;
  const simultaneous = pending?.revealMode === "simultaneous";
  const live = useRef(false);
  const reduced = useRef(false);

  useEffect(() => {
    const unsubscribe = sound.onStateChange((status: ReturnType<typeof sound.getStatus>) => {
      setUnlocked(status.unlocked);
      if (status.unlocked) setFailed(false);
    });
    return () => { unsubscribe(); sound.dispose(); };
  }, [sound]);

  useEffect(() => {
    sound.setEnabled(enabled);
  }, [enabled, sound]);

  // Called inside the existing shortcut handler so the first Space also advances.
  function enable() {
    if (!enabled || unlocked) return;
    void sound.unlock().then((ok: boolean) => setFailed(!ok)).catch(() => setFailed(true));
  }

  // A repeated broadcast must not restart a round; a new ID or mute cancels its tail.
  useEffect(() => {
    if (!enabled || !unlocked || !id) return;
    return () => { live.current = false; sound.stop(); };
  }, [enabled, unlocked, id, sound]);

  useEffect(() => {
    if (!enabled || !unlocked || !id || !drawing || (semi && !waiting)) return;
    const duration = Math.max(1, end - started);
    const hold = semi && theme in holdPoints ? holdPoints[theme as keyof typeof holdPoints] : 1;
    const quick = duration <= 600 || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    reduced.current = quick;
    let last = started;
    let timer: number;
    function frame() {
      const now = Date.now();
      const holding = waiting && now >= end;
      const progress = Math.min(1, Math.max(0, (now - started) / duration)) * hold;
      try {
        if (now - last > 250) {
          // Don't trigger H's beam while restoring a paused stage at exactly .855.
          sound.syncFrame(theme, Math.max(0, progress - 0.00001), { seek: true });
        }
        last = now;
        sound.syncFrame(theme, progress, { waiting: holding });
      } catch {
        clearInterval(timer);
        sound.stop();
      }
    }
    try {
      sound.startRound(theme, { semi, reduced: quick });
      live.current = true;
      if (quick) return;
      // The visual clock stops at a manual hold, but its suspense pulse continues.
      timer = window.setInterval(frame, 32);
      frame();
      return () => clearInterval(timer);
    } catch { sound.stop(); }
  }, [enabled, unlocked, id, drawing, started, end, theme, semi, waiting, sound]);

  useEffect(() => {
    if (drawing || !id || !live.current || !enabled || !unlocked || !total) return;
    const quick = reduced.current;
    function celebrate() {
      if (!sound.getStatus().unlocked || Date.now() - end > 900) return;
      try { sound.triggerReveal(theme, { winnerCount: total, reduced: quick }); } catch { sound.stop(); }
    }
    if (semi && !quick) {
      try { sound.syncFrame(theme, 1); } catch { sound.stop(); }
      const timer = setTimeout(celebrate, 260);
      return () => clearTimeout(timer);
    }
    celebrate();
  }, [id, drawing, enabled, unlocked, total, theme, end, semi, sound]);

  useEffect(() => {
    if (!id || !enabled || !unlocked || !live.current || reduced.current || !visible || total < 2) return;
    // One ping per visible wave. For a whole group, spread a bounded flourish
    // over the card entrance instead of scheduling hundreds of oscillators at once.
    function ping(index: number) {
      try { sound.triggerWinnerPing(theme, index, total); } catch { sound.stop(); }
    }
    if (!simultaneous) { ping(visible - 1); return; }
    const gap = theme === "classic" ? 80 : total > 20 ? 55 : 105;
    let last = -1;
    const timer = setInterval(() => {
      const elapsed = Date.now() - end;
      const index = Math.min(total - 1, Math.floor(elapsed / gap));
      if (index >= total - 1 || elapsed >= 3000) clearInterval(timer);
      if (index > last && elapsed < 3100) ping(elapsed >= 3000 ? total - 1 : index);
      last = index;
    }, 40);
    return () => clearInterval(timer);
  }, [id, enabled, unlocked, visible, total, simultaneous, theme, end, sound]);

  return { enable, needsUnlock: enabled && !unlocked, failed };
}
