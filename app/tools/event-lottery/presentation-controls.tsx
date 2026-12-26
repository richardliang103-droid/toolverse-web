"use client";

import { useCallback, useEffect, useRef, type KeyboardEvent } from "react";
import { leadInMs } from "@/lib/event-lottery-motion.js";
import { MAX_DRAW_COUNT_PER_ROUND, STAGE_THEMES, revealPlan, type LotteryEventState, type Presentation } from "@/lib/event-lottery";
import { HelpTooltip } from "./help-tooltip";

const THEME_SHORTCUT_KEYS = ["classic", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "M"] as const;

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

/** 在獨立 hook 中管理 1–12 主題快捷鍵緩衝，避免在 render 期間讀寫 refs 或回寫過期 state。 */
function useThemeShortcut({
  enabled,
  state,
  scope,
  overrides,
  onSelect,
}: {
  enabled: boolean;
  state: LotteryEventState;
  scope: string | undefined;
  overrides: Partial<Presentation>;
  onSelect: (theme: string) => void;
}) {
  const digitsRef = useRef("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  const clearBuffer = useCallback(() => {
    digitsRef.current = "";
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearBuffer, [clearBuffer, enabled, state, scope, overrides]);

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLSelectElement>) => {
    if (!enabled) {
      clearBuffer();
      return;
    }
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.nativeEvent.isComposing) return;
    if (!/^[0-9]$/.test(event.key)) return;

    event.preventDefault();
    if (digitsRef.current === "1" && /^[012]$/.test(event.key)) {
      const targetTheme = THEME_SHORTCUT_KEYS[Number(`1${event.key}`) - 1];
      clearBuffer();
      if (targetTheme) onSelectRef.current(targetTheme);
      return;
    }

    clearBuffer();
    if (event.key === "1") {
      digitsRef.current = "1";
      timerRef.current = setTimeout(() => {
        clearBuffer();
        onSelectRef.current("classic");
      }, 260);
      return;
    }

    if (event.key !== "0") {
      const targetTheme = THEME_SHORTCUT_KEYS[Number(event.key) - 1];
      if (targetTheme) onSelectRef.current(targetTheme);
    }
  }, [clearBuffer, enabled]);

  return { clearBuffer, handleKeyDown };
}

function PresentationField({
  id,
  label,
  value,
  choices,
  inheritLabel,
  helpText,
  onSelect,
  onKeyDown,
  onBlur,
  onBeforeChange,
}: {
  id: string;
  label: string;
  value: string | number;
  choices: Record<string, string>;
  inheritLabel?: string;
  helpText?: string;
  onSelect: (raw: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLSelectElement>) => void;
  onBlur?: () => void;
  onBeforeChange?: () => void;
}) {
  const pointerTriggeredRef = useRef(false);

  return <div className="number-field">
    <span className="event-lottery-help-label-row">
      <label htmlFor={id}>{label}</label>
      {helpText && <HelpTooltip text={helpText} label={`說明：${label}`} />}
    </span>
    <select id={id} className="key-input" value={value}
      onPointerDown={() => { pointerTriggeredRef.current = true; }}
      onKeyDownCapture={() => { pointerTriggeredRef.current = false; }}
      onBlur={() => {
        pointerTriggeredRef.current = false;
        onBlur?.();
      }}
      onChange={e => {
        onBeforeChange?.();
        onSelect(e.currentTarget.value);
        if (pointerTriggeredRef.current && !e.currentTarget.closest('[role="dialog"], dialog')) e.currentTarget.blur();
        pointerTriggeredRef.current = false;
      }}
      onKeyDown={onKeyDown}>
      {inheritLabel !== undefined && <option value="">{inheritLabel}</option>}
      {Object.entries(choices).map(([optionValue, optionTitle]) => <option value={optionValue} key={optionValue}>{optionTitle}</option>)}
    </select>
  </div>;
}

/** 活動設定改預設值；指定獎項時只寫入逐欄差異。 */
export function PresentationControls(props: Props) {
  const { state, disabled, count, prefix = "" } = props;
  const local = props.scope !== undefined;
  const overrides = local ? props.overrides : {};
  const show = {...state, ...overrides};
  const lead = leadInMs(show.stageTheme, state.animationDurationMs, show.playMode === "semi");
  const waves = revealPlan(count ?? 0, show.revealMode, show.batchSize);
  const sequence = waves.length > 8
    ? `${waves[0]} 人 × ${waves.length - 1} 次 → ${waves[waves.length - 1]} 人`
    : waves.map(size => `${size} 人`).join(" → ");

  function updateField(key: keyof Presentation, raw: string) {
    const value = key === "batchSize" ? Number(raw) : raw;
    if (props.scope === undefined) {
      props.commit({...state, [key]: value});
    } else {
      const next = {...overrides, [key]: value};
      if (!raw) delete next[key];
      props.change(next);
    }
  }

  const { clearBuffer, handleKeyDown } = useThemeShortcut({
    enabled: !disabled,
    state,
    scope: props.scope,
    overrides,
    onSelect: theme => updateField("stageTheme", theme),
  });

  const batchChoices = Object.fromEntries(
    Array.from({length: Math.min(MAX_DRAW_COUNT_PER_ROUND, Math.max(20, count ?? 0, state.batchSize, show.batchSize)) - 1}, (_, i) => [i + 2, `${i + 2} 人`])
  );

  return <fieldset className="lottery-presentation" disabled={disabled}>
    <legend>{local ? props.scope : "前台演出 · 活動預設"}</legend>
    <div className="event-lottery-inline-form">
      <PresentationField
        id={`${prefix}stage-theme`}
        label="舞台主題"
        value={local ? overrides.stageTheme ?? "" : show.stageTheme}
        choices={STAGE_THEMES}
        inheritLabel={local ? `沿用 · ${STAGE_THEMES[state.stageTheme]}` : undefined}
        helpText="選擇舞台視覺與音效風格；選單聚焦時可按 1–9 或快速輸入 10–12 選擇對應主題。"
        onSelect={raw => updateField("stageTheme", raw)}
        onKeyDown={handleKeyDown}
        onBlur={clearBuffer}
        onBeforeChange={clearBuffer}
      />
      <PresentationField
        id={`${prefix}play-mode`}
        label="播放模式"
        value={local ? overrides.playMode ?? "" : show.playMode}
        choices={playback}
        inheritLabel={local ? `沿用 · ${playback[state.playMode]}` : undefined}
        helpText="全自動：開始後自動播完並揭曉；半自動：動畫結束後暫停，需再按一次「揭曉本輪」才公布名單。"
        onSelect={raw => updateField("playMode", raw)}
      />
      <PresentationField
        id={`${prefix}reveal-mode`}
        label="揭曉方式"
        value={local ? overrides.revealMode ?? "" : show.revealMode}
        choices={reveal}
        inheritLabel={local ? `沿用 · ${reveal[state.revealMode]}` : undefined}
        helpText="一次公布：同時顯示所有得獎者；逐一公布：每次揭曉 1 人；分批公布：依「每批人數」分波揭曉。"
        onSelect={raw => updateField("revealMode", raw)}
      />
      {show.revealMode === "batch" && (
        <PresentationField
          id={`${prefix}batch-size`}
          label="每批人數"
          value={local ? overrides.batchSize ?? "" : show.batchSize}
          choices={batchChoices}
          inheritLabel={local ? `沿用 · ${state.batchSize} 人` : undefined}
          helpText="設定分批公布時每一波同時揭曉的人數，最後一批只公布剩餘人數。"
          onSelect={raw => updateField("batchSize", raw)}
        />
      )}
      {props.scope !== undefined && Object.keys(overrides).length > 0 && (
        <HelpTooltip text="清除此獎項的自訂演出設定，全部改回沿用「活動設定」的全域預設值。" label="說明：全部沿用活動設定">
          <button type="button" className="button button-small button-secondary" onClick={() => props.change({})}>全部沿用活動設定</button>
        </HelpTooltip>
      )}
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
