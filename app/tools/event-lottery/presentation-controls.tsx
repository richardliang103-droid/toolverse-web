"use client";

import { MAX_DRAW_COUNT_PER_ROUND, revealPlan, type LotteryEventState, type StageTheme, type RevealMode } from "@/lib/event-lottery";

type Props = {
  state: LotteryEventState;
  commit: (next: LotteryEventState) => void;
  disabled?: boolean;
  count?: number;
};

export function PresentationControls({ state, commit, disabled = false, count }: Props) {
  const waves = revealPlan(count ?? 0, state.revealMode, state.batchSize);
  const sequence = waves.length > 8
    ? `${waves[0]} 人 × ${waves.length - 1} 次 → ${waves[waves.length - 1]} 人`
    : waves.map(size => `${size} 人`).join(" → ");
  return (
    <fieldset className="lottery-presentation" disabled={disabled}>
      <legend>前台演出</legend>
      <div className="event-lottery-inline-form">
        <label className="number-field">舞台主題
          <select className="key-input" id="stage-theme" value={state.stageTheme} onChange={e => commit({...state, stageTheme: e.target.value as StageTheme})}>
            <option value="classic">經典舞台</option><option value="A">A · 星際姓名矩陣</option>
            <option value="B">B · 黑金典藏卡牌</option><option value="C">C · 透明樂透機</option>
          </select>
        </label>
        <label className="number-field">播放模式
          <select className="key-input" id="play-mode" value={state.playMode} onChange={e => commit({...state, playMode: e.target.value === "semi" ? "semi" : "auto"})}>
            <option value="auto">全自動 · 按一次</option><option value="semi">半自動 · 再按揭曉</option>
          </select>
        </label>
        <label className="number-field">揭曉方式
          <select className="key-input" id="reveal-mode" value={state.revealMode} onChange={e => commit({...state, revealMode: e.target.value as RevealMode})}>
            <option value="simultaneous">一次公布</option><option value="sequential">逐一公布</option><option value="batch">分批公布</option>
          </select>
        </label>
        {state.revealMode === "batch" && <label className="number-field">每批人數
          <select id="batch-size" className="key-input" value={state.batchSize} onChange={e => commit({...state, batchSize: Number(e.target.value)})}>
            {Array.from({length: Math.min(MAX_DRAW_COUNT_PER_ROUND, Math.max(20, count ?? 0, state.batchSize)) - 1}, (_, i) => <option key={i} value={i+2}>{i+2} 人</option>)}
          </select>
        </label>}
      </div>
      <p aria-live="polite">{waves.length > 0 ? <><strong>本輪 {count} 人：{sequence}</strong>　</> : ""}
        {state.revealMode === "batch" && (waves.length === 1 ? "不超過每批人數，本輪一次公布。" : "同一批一起出現，最後一批只公布剩餘人數。")}
        {state.revealMode === "sequential" && "每次公布一人。"}
        {state.playMode === "auto" ? "開始後自動播完。" : "開始後再按一次揭曉全輪。"}
      </p>
    </fieldset>
  );
}
