"use client";

import { useRef } from "react";
import { leadInMs } from "@/lib/event-lottery-motion.js";
import { MAX_DRAW_COUNT_PER_ROUND, STAGE_THEMES, revealPlan, type LotteryEventState, type Presentation } from "@/lib/event-lottery";

type Props = {
  state: LotteryEventState;
  disabled?: boolean;
  count?: number;
  prefix?: string;
} & (
  | { commit: (next: LotteryEventState) => void; scope?: undefined }
  | { scope: string; overrides: Partial<Presentation>; change: (value: Partial<Presentation>) => void }
);

const playback = {auto: "全自動", semi: "半自動"};
const reveal = {simultaneous: "一次公布", sequential: "逐一公布", batch: "分批公布"};

/** 活動設定改預設值；指定獎項時只寫入逐欄差異。 */
export function PresentationControls(props: Props) {
  const { state, disabled, count, prefix = "" } = props;
  const pointerSelect = useRef<HTMLSelectElement | null>(null);
  const local = props.scope !== undefined;
  const overrides = local ? props.overrides : {};
  const show = {...state, ...overrides};
  const lead = leadInMs(show.stageTheme, state.animationDurationMs, show.playMode === "semi");
  const waves = revealPlan(count ?? 0, show.revealMode, show.batchSize);
  const sequence = waves.length > 8
    ? `${waves[0]} 人 × ${waves.length - 1} 次 → ${waves[waves.length - 1]} 人`
    : waves.map(size => `${size} 人`).join(" → ");

  function field(key: keyof Presentation, id: string, label: string, choices: Record<string, string>) {
    const selected = local ? overrides[key] ?? "" : show[key];
    function update(raw: string) {
      const value = key === "batchSize" ? Number(raw) : raw;
      if (props.scope === undefined) {
        props.commit({...state, [key]: value});
      } else {
        const next = {...overrides, [key]: value};
        if (!raw) delete next[key];
        props.change(next);
      }
    }
    return <label className="number-field">{label}
      <select id={prefix + id} className="key-input" value={selected}
        onPointerDown={e => { pointerSelect.current = e.currentTarget; }}
        onKeyDownCapture={() => { pointerSelect.current = null; }}
        onBlur={() => { pointerSelect.current = null; }}
        onChange={e => {
          update(e.currentTarget.value);
          if (pointerSelect.current === e.currentTarget && !e.currentTarget.closest('[role="dialog"], dialog')) e.currentTarget.blur();
          pointerSelect.current = null;
        }}
        onKeyDown={key === "stageTheme" ? event => {
          if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.nativeEvent.isComposing) return;
          if (/^[1-9jm]$/i.test(event.key)) {
            event.preventDefault();
            update("ABCDEFGHI"[Number(event.key) - 1] ?? event.key.toUpperCase());
          }
        } : undefined} title={key === "stageTheme" ? "聚焦後按 1–9 選擇 A–I，或按 J、M" : undefined}>
        {local && <option value="">沿用 · {choices[state[key]]}</option>}
        {Object.entries(choices).map(([value, title]) => <option value={value} key={value}>{title}</option>)}
      </select>
    </label>;
  }

  return <fieldset className="lottery-presentation" disabled={disabled}>
    <legend>{local ? props.scope : "前台演出 · 活動預設"}</legend>
    <div className="event-lottery-inline-form">
      {field("stageTheme", "stage-theme", "舞台主題", STAGE_THEMES)}
      {field("playMode", "play-mode", "播放模式", playback)}
      {field("revealMode", "reveal-mode", "揭曉方式", reveal)}
      {show.revealMode === "batch" && field("batchSize", "batch-size", "每批人數", Object.fromEntries(
        Array.from({length: Math.min(MAX_DRAW_COUNT_PER_ROUND, Math.max(20, count ?? 0, state.batchSize, show.batchSize)) - 1}, (_, i) => [i + 2, `${i + 2} 人`])
      ))}
      {props.scope !== undefined && Object.keys(overrides).length > 0 && <button type="button" className="button button-small button-secondary" onClick={() => props.change({})}>全部沿用活動設定</button>}
    </div>
    <p aria-live="polite">{waves.length > 0 && <><strong>本輪 {count} 人：{sequence}</strong>　</>}
      {show.revealMode === "batch" && (waves.length === 1 ? "不超過每批人數，本輪一次公布。" : "同一批一起出現，最後一批只公布剩餘人數。")}
      {show.revealMode === "sequential" && "每次公布一人。"}
      {show.playMode === "auto" ? "開始後自動播完。" : "開始後再按一次揭曉全輪。"}
      {["H", "I", "J", "M"].includes(show.stageTheme) && `一般動態下，約 ${Number((lead / 1000).toFixed(1))} 秒後${show.playMode === "semi" ? "等待揭曉" : "揭曉"}。`}
      {show.stageTheme === "G" && "光牆為候選姓名抽樣展示，熄燈不代表淘汰。"}
    </p>
  </fieldset>;
}
