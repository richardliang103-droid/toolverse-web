"use client";

import { memo, useEffect, useRef, useState } from "react";
import { candidatePool, resolvePresentation, type LotteryEventState } from "@/lib/event-lottery";

export const ThemeScene = memo(function ThemeScene({state}: {state: LotteryEventState}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const backdrop = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stopped = false;
    let cleanup: (() => void) | null = null;
    const pending = state.pendingReveal;
    const theme = pending?.stageTheme ?? resolvePresentation(state, state.activePrizeId).stageTheme;
    void import("./theme-renderer.js").then(({mountTheme}) => {
      if (stopped || !canvas.current || !backdrop.current) return;
      // Reconstruct the eligible pool as it stood before this round. Never highlight a chosen name.
      const ids = new Set(pending?.winnerIds);
      const round = theme === "H" || theme === "J" ? state.winners.filter(w => ids.has(w.id)) : [];
      const sealedNames = new Set(round.map(w => w.participantName));
      const pool = (theme === "A" || theme === "G" || theme === "H") && state.activePrizeId
        ? candidatePool({...state, winners: state.winners.filter(w => !ids.has(w.id))}, state.activePrizeId)
            .filter(p => !sealedNames.has(p.name)).map(p => p.name)
        : [];
      cleanup = mountTheme(canvas.current, backdrop.current, theme, pool,
        pending ? Date.parse(pending.startedAt) : 0, pending ? Date.parse(pending.revealAt) : 0,
        pending?.waiting ?? false, pending?.winnerIds.length ?? 1, pending?.playMode === "semi",
        theme === "J" && round.length === 1 ? round[0].participantName : "");
      setFailed(!cleanup);
    }).catch(() => { if (!stopped) setFailed(true); });
    return () => { stopped = true; cleanup?.(); };
  }, [state]);
  return <div className="lottery-theme-scene" aria-hidden="true">
    <canvas ref={backdrop} /><canvas ref={canvas} />
    {failed && <strong>{state.pendingReveal ? "抽獎中" : "準備抽獎"}</strong>}
  </div>;
});
