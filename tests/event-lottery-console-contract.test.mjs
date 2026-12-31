import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = new URL("..", import.meta.url);

async function source(relativePath) {
  return readFile(fileURLToPath(new URL(relativePath, root)), "utf8");
}

test("event lottery loads its stylesheet once from the route layout and keeps its utility selector scoped", async () => {
  const [layout, consolePage, stagePage, remotePage, styles, settingsTab] = await Promise.all([
    source("app/tools/event-lottery/layout.tsx"),
    source("app/tools/event-lottery/page.tsx"),
    source("app/tools/event-lottery/stage/page.tsx"),
    source("app/tools/event-lottery/remote/page.tsx"),
    source("app/tools/event-lottery/event-lottery.css"),
    source("app/tools/event-lottery/settings-tab.tsx"),
  ]);

  assert.match(layout, /import "\.\/event-lottery\.css";/);
  for (const page of [consolePage, stagePage, remotePage]) {
    assert.doesNotMatch(page, /event-lottery\.css/);
  }
  assert.match(styles, /^\.event-lottery-field-suffix \{/m);
  assert.doesNotMatch(styles, /^\.field-suffix \{/m);
  assert.match(settingsTab, /className="event-lottery-field-suffix"/);
});

test("event lottery keeps tab state mounted and guards draw operations at the controller boundary", async () => {
  const [consoleSource, stageSource, prizesSource] = await Promise.all([
    source("app/tools/event-lottery/event-lottery-console.tsx"),
    source("app/tools/event-lottery/stage/event-lottery-stage.tsx"),
    source("app/tools/event-lottery/prizes-tab.tsx"),
  ]);
  const children = [
    ["settings", "SettingsTab", "app/tools/event-lottery/settings-tab.tsx"],
    ["prizes", "PrizesTab", "app/tools/event-lottery/prizes-tab.tsx"],
    ["draw", "DrawTab", "app/tools/event-lottery/draw-tab.tsx"],
    ["history", "HistoryTab", "app/tools/event-lottery/history-tab.tsx"],
  ];

  for (const [tabId, component, path] of children) {
    assert.match(consoleSource, new RegExp(`<${component}\\s+[\\s\\S]*?active=\\{activeTab === "${tabId}"\\}`));
    const childSource = await source(path);
    const firstHook = childSource.search(/\buse(?:State|Ref|Memo)\s*(?:<[^>]*>)?\(/);
    const guard = childSource.indexOf("if (!active) return null;");
    assert.ok(firstHook >= 0 && guard > firstHook, `${component} must keep its local state mounted before hiding inactive content`);
  }

  for (const handler of ["handlePrepareStage", "handleStartDraw"]) {
    assert.match(consoleSource, new RegExp(`async function ${handler}\\(prize: EventPrize\\) \\{\\n    if \\(drawLocked\\) return;`));
  }

  const previewHandlerStart = consoleSource.indexOf("async function handleShowPrizeWinners");
  const previewHandlerEnd = consoleSource.indexOf("\n  }\n\n  function handleExportRemainingCsv", previewHandlerStart);
  const previewHandler = consoleSource.slice(previewHandlerStart, previewHandlerEnd);
  const stopPreview = previewHandler.indexOf("if (state.stagePreview?.prizeId === prizeId)");
  const lockGuard = previewHandler.indexOf("if (drawLocked) return;");
  const startPreview = previewHandler.indexOf("previewPrizeWinnersAction");
  assert.ok(stopPreview >= 0 && lockGuard > stopPreview && startPreview > lockGuard, "stopping an active preview must remain available, while starting one is lock-guarded");
  assert.match(prizesSource, /drawLocked: boolean;/);
  assert.match(prizesSource, /disabled=\{state\.stagePreview\?\.prizeId !== prize\.id && \(drawLocked \|\| !state\.winners\.some/);

  assert.match(stageSource, /stagePreviewCompleteAt\(state\.stagePreview\)/);
  assert.match(stageSource, /state\.stagePreview\?\.revealAt/);
  assert.match(stageSource, /const completeAt = pending \? pendingRevealCompleteAt\(pending\) : noticeUntil \|\| previewCompleteAt;/);
});

test("控制台聚焦時簡報筆按鍵轉送舞台執行（後台操作後不必先點回前台）", async () => {
  const [consoleSource, stageSource, syncSource, lotterySource] = await Promise.all([
    source("app/tools/event-lottery/event-lottery-console.tsx"),
    source("app/tools/event-lottery/stage/event-lottery-stage.tsx"),
    source("app/tools/event-lottery/sync.ts"),
    source("lib/event-lottery.ts"),
  ]);
  assert.match(lotterySource, /export function resolveStageShortcut\(key: string\): "advance" \| "back" \| null/);
  assert.match(syncSource, /\| \{ type: "STAGE_ADVANCE" \}\s*\n\s*\| \{ type: "STAGE_BACK" \};/);
  // 控制台只發訊號、不自己抽；輸入框／對話框開著時不攔截
  assert.match(consoleSource, /resolveStageShortcut\(event\.key\)/);
  assert.match(consoleSource, /post\(\{ type: shortcut === "advance" \? "STAGE_ADVANCE" : "STAGE_BACK" \}\)/);
  assert.match(consoleSource, /target\.closest\("input, textarea, select, \[contenteditable\]"\)/);
  assert.match(consoleSource, /document\.querySelector\('\[role="dialog"\]'\)/);
  // 舞台收到轉送訊息後走跟鍵盤相同的 handleAdvance／handleBack
  assert.match(stageSource, /if \(message\.type === "STAGE_ADVANCE"\) \{[\s\S]{0,120}handleAdvance\(\);/);
  assert.match(stageSource, /if \(message\.type === "STAGE_BACK"\) \{[\s\S]{0,120}handleBack\(\);/);
  assert.match(stageSource, /const shortcut = resolveStageShortcut\(event\.key\);/);
});

test("舞台揭曉動畫與全螢幕背景：一次抽出不再搶先彈出最後一位、逐個抽出不再延遲、背景維持 cover 不拼貼", async () => {
  const [stageSource, stylesSource] = await Promise.all([
    source("app/tools/event-lottery/stage/event-lottery-stage.tsx"),
    source("app/tools/event-lottery/event-lottery.css"),
  ]);
  // 一次抽出：只留 CSS animation，index 延遲只在整批同時掛載（同時抽出／歷史預覽）時套用
  assert.doesNotMatch(stageSource, /gsap/);
  assert.ok(stageSource.includes("const staggerRevealCards = display.phase === \"preview\""));
  assert.ok(stageSource.includes("display.pendingReveal.revealMode === \"simultaneous\""));
  assert.ok(stageSource.includes("style={staggerRevealCards ? { animationDelay: `${Math.min(index * 0.08, 3)}s` } : undefined}"));
  // 全螢幕只能用 background-color；寫 background  shorthand 會把 background-size 重設 auto、repeat 變 repeat → 背景圖被切格重複
  assert.ok(stylesSource.includes(".event-lottery-stage:fullscreen { background-color: #05070d; }"));
  assert.ok(stylesSource.includes(".event-lottery-stage-has-image { background-size: cover; background-position: center; background-repeat: no-repeat; }"));
});

test("stage and standalone studio ship the same sound engine for every theme", async () => {
  const { STAGE_THEMES } = await import("../lib/event-lottery.ts");
  const { SOUND_THEMES, createStageSound } = await import("../app/tools/event-lottery/stage/stage-sound.js");
  const studio = await source("public/lottery-sound-studio.html");
  const engine = await source("app/tools/event-lottery/stage/stage-sound.js");
  assert.deepEqual(Object.keys(SOUND_THEMES).sort(), Object.keys(STAGE_THEMES).sort());
  assert.ok(studio.includes(engine.trim().replaceAll("export ", "")));
  const studioThemes = [...studio.matchAll(/\{ id: "(\w+)", num: (\d+), name:/g)].map(m => [m[1], Number(m[2])]);
  assert.deepEqual(studioThemes.map(([id]) => id).sort(), Object.keys(SOUND_THEMES).sort());
  assert.deepEqual(studioThemes, Object.keys(STAGE_THEMES).map((id, i) => [id, i + 1]));
  const sound = createStageSound();
  assert.equal(await sound.unlock(), false);
  sound.setEnabled(false);
  sound.startRound("H");
  sound.syncFrame("H", 1);
  sound.triggerReveal("H");
  sound.dispose();
  assert.equal(sound.getStatus().unlocked, false);
  assert.match(engine, /if \(p >= 0\.71\)/);
  assert.match(engine, /if \(p >= 0\.74\)/);
  assert.match(engine, /if \(p >= 0\.885\)/);
  assert.match(studio, /id: "H", num: 9,[\s\S]*?dur: 4400/);
});

test("stage sound UI removed, presentation shortcuts 1-12, and stationary prize photo after effects", async () => {
  const [stageSource, cinemaCss, useSoundSource, settingsSource, controlsSource, rendererSource, festivalSource] = await Promise.all([
    source("app/tools/event-lottery/stage/event-lottery-stage.tsx"),
    source("app/tools/event-lottery/stage/cinema.css"),
    source("app/tools/event-lottery/stage/use-stage-sound.ts"),
    source("app/tools/event-lottery/settings-tab.tsx"),
    source("app/tools/event-lottery/presentation-controls.tsx"),
    source("app/tools/event-lottery/stage/theme-renderer.js"),
    source("app/tools/event-lottery/stage/festival-scenes.js"),
  ]);

  assert.doesNotMatch(stageSource, /event-lottery-stage-unlock/);
  assert.doesNotMatch(cinemaCss, /event-lottery-stage-unlock/);
  assert.doesNotMatch(useSoundSource, /needsUnlock/);
  assert.match(stageSource, /onPointerDownCapture=\{audio\.enable\}/);
  assert.match(settingsSource, /若瀏覽器限制自動播放，遙控前先在舞台點背景或進全螢幕一次/);

  assert.match(controlsSource, /THEME_SHORTCUT_KEYS/);
  assert.match(controlsSource, /1–9 或快速輸入 10–12/);

  assert.doesNotMatch(rendererSource, /prizeTexture|emerge\(/);
  assert.doesNotMatch(festivalSource, /\bpaint\(/);
  assert.doesNotMatch(festivalSource, /\bA\(null\)/);
  assert.match(stageSource, /cinema === "results" \? "cinema-still" : "cinema-float"/);
  assert.equal(stageSource.match(/className="cinema-art"/g)?.length, 1);
  assert.match(cinemaCss, /prize-settle 2.4s ease-in-out/);
  assert.match(cinemaCss, /--stage-bars/);
});

test("shared HelpTooltip component, styles, and representative control bindings preserve original actions", async () => {
  const [
    helpSource,
    stylesSource,
    consoleSource,
    settingsSource,
    drawSource,
    prizesSource,
    historySource,
    controlsSource,
    stageSource,
  ] = await Promise.all([
    source("app/tools/event-lottery/help-tooltip.tsx"),
    source("app/tools/event-lottery/event-lottery.css"),
    source("app/tools/event-lottery/event-lottery-console.tsx"),
    source("app/tools/event-lottery/settings-tab.tsx"),
    source("app/tools/event-lottery/draw-tab.tsx"),
    source("app/tools/event-lottery/prizes-tab.tsx"),
    source("app/tools/event-lottery/history-tab.tsx"),
    source("app/tools/event-lottery/presentation-controls.tsx"),
    source("app/tools/event-lottery/stage/event-lottery-stage.tsx"),
  ]);

  // 共用說明元件具備 hover / focus / click-touch / Escape / 視窗邊界定位與可及性語意
  assert.match(helpSource, /export function HelpTooltip\(/);
  assert.match(helpSource, /lifecycleKey\?:\s*string \| number \| boolean;/);
  assert.match(helpSource, /<HelpTooltipTrigger[\s\S]*?lifecycleKey=\{lifecycleKey\}/);
  assert.match(helpSource, /prevLifecycleKey !== lifecycleKey/);
  assert.match(helpSource, /setHovered\(false\)/);
  assert.match(helpSource, /setFocused\(false\)/);
  assert.match(helpSource, /setPinned\(false\)/);
  assert.match(helpSource, /onMouseEnter=/);
  assert.match(helpSource, /onMouseLeave=/);
  assert.match(helpSource, /onFocus=/);
  assert.match(helpSource, /onBlur=/);
  assert.match(helpSource, /onClick=/);
  assert.match(helpSource, /pointerdown/);
  assert.match(helpSource, /event\.key === "Escape"/);
  assert.match(helpSource, /getBoundingClientRect\(\)/);
  assert.match(helpSource, /role="tooltip"/);
  assert.match(helpSource, /aria-describedby=\{isOpen \? tooltipId : undefined\}/);
  assert.match(helpSource, /aria-expanded=\{isOpen\}/);

  // 共用樣式存在且氣泡採 fixed 防裁切、pointer-events: none 不阻擋相鄰按鈕
  assert.match(stylesSource, /^\.event-lottery-help-trigger \{/m);
  assert.match(stylesSource, /^\.event-lottery-help-bubble \{/m);
  assert.match(stylesSource, /position:\s*fixed;/);
  assert.match(stylesSource, /pointer-events:\s*none;/);

  // 代表性控制有綁定 HelpTooltip，且原始按鈕文字與行為保留
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?📦 匯出備份[\s\S]*?<\/HelpTooltip>/);
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?📥 匯入備份[\s\S]*?<\/HelpTooltip>/);
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?重置系統資料[\s\S]*?<\/HelpTooltip>/);
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?開啟舞台展示（獨立視窗）↗[\s\S]*?<\/HelpTooltip>/);
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?＋ 新增群組[\s\S]*?<\/HelpTooltip>/);
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?＋ 新增[\s\S]*?<\/HelpTooltip>/);
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?選擇 CSV／Excel 檔案[\s\S]*?<\/HelpTooltip>/);
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?📥 下載人員名單範例 \(Excel\)[\s\S]*?<\/HelpTooltip>/);
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?匯入貼上的內容[\s\S]*?<\/HelpTooltip>/);
  assert.match(consoleSource, /<HelpTooltip[\s\S]*?>[\s\S]*?📋 尚可抽人員明細[\s\S]*?<\/HelpTooltip>/);

  assert.match(settingsSource, /<HelpTooltip[\s\S]*?>[\s\S]*?更新[\s\S]*?<\/HelpTooltip>/);
  assert.match(settingsSource, /<HelpTooltip[\s\S]*?>[\s\S]*?試聽 12 款主題音效 ↗[\s\S]*?<\/HelpTooltip>/);
  assert.match(settingsSource, /<HelpTooltip[\s\S]*?>[\s\S]*?上傳背景圖片[\s\S]*?<\/HelpTooltip>/);
  assert.match(settingsSource, /<HelpTooltip[\s\S]*?>[\s\S]*?啟用手機遙控[\s\S]*?<\/HelpTooltip>/);

  assert.match(drawSource, /<HelpTooltip[\s\S]*?>[\s\S]*?同步顯示於前台[\s\S]*?<\/HelpTooltip>/);
  assert.match(drawSource, /<HelpTooltip[\s\S]*?>[\s\S]*?揭曉本輪[\s\S]*?<\/HelpTooltip>/);
  assert.match(drawSource, /<HelpTooltip[\s\S]*?>[\s\S]*?強制開始抽獎[\s\S]*?<\/HelpTooltip>/);
  assert.match(drawSource, /<HelpTooltip[\s\S]*?>[\s\S]*?清除舞台顯示[\s\S]*?<\/HelpTooltip>/);
  assert.match(drawSource, /<HelpTooltip[\s\S]*?>[\s\S]*?重置抽獎進度[\s\S]*?<\/HelpTooltip>/);

  assert.match(prizesSource, /<HelpTooltip[\s\S]*?>[\s\S]*?全員重抽[\s\S]*?<\/HelpTooltip>/);
  assert.match(prizesSource, /<HelpTooltip[\s\S]*?>[\s\S]*?手動新增獎項[\s\S]*?<\/HelpTooltip>/);
  assert.match(prizesSource, /<HelpTooltip[\s\S]*?>[\s\S]*?選擇獎項 CSV／Excel[\s\S]*?<\/HelpTooltip>/);
  assert.match(prizesSource, /<HelpTooltip[\s\S]*?>[\s\S]*?上傳獎項清單[\s\S]*?<\/HelpTooltip>/);
  assert.match(prizesSource, /<HelpTooltip[\s\S]*?>[\s\S]*?📥 下載獎品項目清單範例 \(Excel\)[\s\S]*?<\/HelpTooltip>/);
  assert.match(prizesSource, /<HelpTooltip[\s\S]*?>[\s\S]*?onEditPrize\(prize\)[\s\S]*?<\/HelpTooltip>/);
  assert.match(prizesSource, /<HelpTooltip[\s\S]*?>[\s\S]*?onShowPrizeWinners\(prize\.id\)[\s\S]*?<\/HelpTooltip>/);
  assert.match(prizesSource, /<HelpTooltip[\s\S]*?>[\s\S]*?handleDeletePrize\(prize\.id\)[\s\S]*?<\/HelpTooltip>/);

  assert.match(historySource, /<HelpTooltip[\s\S]*?>[\s\S]*?顯示\/關閉 取消重抽按鈕[\s\S]*?<\/HelpTooltip>/);
  assert.match(historySource, /<HelpTooltip[\s\S]*?>[\s\S]*?匯出 Excel \(\.xlsx\)[\s\S]*?<\/HelpTooltip>/);
  assert.match(historySource, /<HelpTooltip[\s\S]*?>[\s\S]*?取消重抽[\s\S]*?<\/HelpTooltip>/);

  assert.match(controlsSource, /<HelpTooltip text=\{helpText\}/);
  assert.match(controlsSource, /<HelpTooltip[\s\S]*?>[\s\S]*?全部沿用活動設定[\s\S]*?<\/HelpTooltip>/);

  // label 不得包住 HelpTooltip（避免巢狀 label / button）
  assert.doesNotMatch(controlsSource, /<label\b[^>]*>(?:(?!<\/label>)[\s\S])*?<HelpTooltip/);
  assert.doesNotMatch(prizesSource, /<label\b[^>]*>(?:(?!<\/label>)[\s\S])*?<HelpTooltip/);

  assert.match(consoleSource, /目前在後台/);
  assert.doesNotMatch(stageSource, /HelpTooltip|helpLifecycleKey/);
  assert.ok(stylesSource.includes(".event-lottery-stage:fullscreen .event-lottery-stage-top-actions"));
  assert.match(stageSource, /aria-label="全螢幕顯示"/);
  assert.match(stageSource, /void toggleFullscreen\(\);/);
});

test("destructive delete/reset controls use HoldButton with accessible fallback and scoped styles", async () => {
  const [holdSource, stylesSource, consoleSource, settingsSource, drawSource, prizesSource, historySource] = await Promise.all([
    source("app/tools/event-lottery/hold-button.tsx"),
    source("app/tools/event-lottery/event-lottery.css"),
    source("app/tools/event-lottery/event-lottery-console.tsx"),
    source("app/tools/event-lottery/settings-tab.tsx"),
    source("app/tools/event-lottery/draw-tab.tsx"),
    source("app/tools/event-lottery/prizes-tab.tsx"),
    source("app/tools/event-lottery/history-tab.tsx"),
  ]);

  // 共用 HoldButton 結構與行為契約
  assert.match(holdSource, /export function HoldButton\(/);
  assert.match(holdSource, /className="event-lottery-hold-label"/);
  assert.match(holdSource, /<output className="event-lottery-hold-status">/);
  assert.match(holdSource, /data-hold-state=\{visiblePhase\}/);
  assert.match(holdSource, /event\.key === "Escape"/);
  assert.match(holdSource, /onBeforeHold\?: \(\) => boolean;/);

  // 樣式契約：雙標籤同格不抖動、減少動態與強制色彩覆蓋
  assert.match(stylesSource, /^\.button\.event-lottery-hold \{/m);
  assert.match(stylesSource, /^\.event-lottery-hold-label \{/m);
  assert.match(stylesSource, /^\.event-lottery-hold-status \{/m);
  assert.match(stylesSource, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.button\.event-lottery-hold::before/);
  assert.match(stylesSource, /@media \(forced-colors: active\)[\s\S]*?\.button\.event-lottery-hold::before/);

  // 舊的兩段式 useArmedConfirm 已全面由 HoldButton 取代，且 onClickCapture 不會誤清武裝焦點
  for (const fileSource of [consoleSource, settingsSource, drawSource, prizesSource, historySource]) {
    assert.doesNotMatch(fileSource, /useArmedConfirm/);
    assert.match(fileSource, /<HoldButton\b/);
  }
  assert.match(consoleSource, /button\.dataset\.holdState !== "armed"/);
});

