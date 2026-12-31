"use client";

import { ImportDialog, useImportDialog } from "./import-dialog";

import { PresentationControls } from "./presentation-controls";

import type { MouseEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  advanceStateRevision,
  canDeleteParticipant,
  canDeleteRoster,
  createEmptyEventState,
  createParticipant,
  createRoster,
  eventBackupFileName,
  exportEventBackup,
  findDuplicateEmployeeId,
  findNextDrawablePrize,
  MAX_NAME_LENGTH,
  MAX_TITLE_LENGTH,
  MAX_PARTICIPANTS,
  MAX_ROSTERS,
  mergeParticipantsFromCsv,
  parseEventBackup,
  parseParticipantsCsv,
  pendingRevealCompleteAt,
  readyToReveal,
  remainingSlots,
  resolveStageShortcut,
  resetEventDraws,
  stagePreviewCompleteAt,
  totalParticipantCount,
  type EventParticipant,
  type EventPrize,
  type Presentation,
  type LotteryEventState,
} from "@/lib/event-lottery";
import { downloadBlob } from "@/lib/download";
import { encodingLabel, type DetectedTextEncoding, type TextEncodingPreference } from "@/lib/text-encoding";
import { clearStageAction, prepareStage, previewPrizeWinnersAction, revealDraw, startDraw } from "./actions";
import { downloadXlsx, PARTICIPANT_TEMPLATE_COLUMNS, PARTICIPANT_TEMPLATE_ROWS, readTableFile, type Notice } from "./console-shared";
import { DrawTab } from "./draw-tab";
import { HelpTooltip } from "./help-tooltip";
import { HoldButton } from "./hold-button";
import { HistoryTab } from "./history-tab";
import { PrizesTab } from "./prizes-tab";
import { SettingsTab } from "./settings-tab";
import { lastFinishedDraw, loadEventState, saveEventState, useEventLotterySync, withEventLotteryLock, type EventLotterySyncMessage } from "./sync";
import { useRemoteSession } from "./use-remote-session";


/** 舞台沒有回報 DRAW_FINISHED（例如舞台分頁根本沒開）時，控制台最多等理論播完
 *  時間之後再加這麼多毫秒就自動解鎖，避免永久鎖死。 */
const DRAW_LOCK_FALLBACK_MARGIN_MS = 8000;

/** 參加者表格一次只渲染一頁：全量名單上限 5000 人，整表塞進一頁會讓畫面過長
 *  也拖慢渲染，分頁同時解決版面與效能問題。 */
const PARTICIPANT_PAGE_SIZE = 50;

/** 控制台分頁狀態存進 localStorage，重新整理後停留在原本查看的分頁。 */
const CONSOLE_TAB_STORAGE_KEY = "toolverse:event-lottery:console-tab:v1";

type TabId = "settings" | "roster" | "prizes" | "draw" | "history";
const TABS: Array<{ id: TabId; label: string }> = [
  { id: "settings", label: "活動設定" },
  { id: "roster", label: "名單與參加者" },
  { id: "prizes", label: "獎項管理" },
  { id: "draw", label: "抽獎控制" },
  { id: "history", label: "得獎紀錄" },
];

function ConsoleToast({ notice, dismiss }: { notice: Notice; dismiss: () => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const error = notice.tone === "error";

  useEffect(() => {
    if (hovered || focused) return;
    const timer = window.setTimeout(dismiss, error ? 8000 : 4000);
    return () => window.clearTimeout(timer);
  }, [dismiss, error, hovered, focused]);

  return (
    <div className="event-lottery-toast" data-tone={notice.tone}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      <span aria-hidden="true">{error ? "!" : "i"}</span>
      <p role={error ? "alert" : "status"}>{notice.text}</p>
      <button type="button" aria-label="關閉提示" onClick={dismiss}>×</button>
    </div>
  );
}

function ConsoleFocus({ dialogOpen }: { dialogOpen: boolean }) {
  const [focus, setFocus] = useState<"away" | "paused" | "button" | "active">("away");
  useEffect(() => {
    function update() {
      const el = document.activeElement;
      if (document.hidden || !document.hasFocus()) setFocus("away");
      else if (el?.closest("input, textarea, select, [contenteditable]")) setFocus("paused");
      else if (el?.closest('button, a, [role="button"]')) setFocus("button");
      else setFocus("active");
    }
    update();
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    document.addEventListener("visibilitychange", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      document.removeEventListener("visibilitychange", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
    };
  }, []);
  const status = focus === "away" ? "away" : dialogOpen ? "paused" : focus;
  return (
    <span role="status" className="event-lottery-focus" data-state={status === "button" ? "active" : status}>
      {status === "away" ? "後台未取得焦點" : status === "paused" ? "目前在後台 · 快捷鍵暫停"
        : status === "button" ? "目前在後台 · 按 → 轉送下一步" : "目前在後台 · 快捷鍵轉送舞台"}
    </span>
  );
}

export function EventLotteryConsole() {
  const [state, setState] = useState<LotteryEventState>(() => createEmptyEventState());
  const [hydrated, setHydrated] = useState(false);
  const [eventTitleDraft, setEventTitleDraft] = useState(() => createEmptyEventState().eventTitle);
  const noticeId = useRef(0);
  const [notice, setNotice] = useState<(Notice & { id: number }) | null>(null);
  const dismissNotice = useCallback(() => setNotice(null), []);

  // 控制台改回分頁切換：同一時間只渲染一個分頁的內容，避免單頁把所有面板都
  // 攤開造成又長又亂的捲動；上次停留的分頁存在 localStorage，重新整理後不用
  // 重新找路。
  const [activeTab, setActiveTab] = useState<TabId>("roster");
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSOLE_TAB_STORAGE_KEY);
      // 還原上次停留的分頁需要一次性的 client hydration，不是由 render 推導的新 state。
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved && TABS.some((tab) => tab.id === saved)) setActiveTab(saved as TabId);
    } catch {
      /* localStorage 不可用就停留在預設分頁 */
    }
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem(CONSOLE_TAB_STORAGE_KEY, activeTab); } catch { /* 存不進去不影響切分頁本身 */ }
  }, [activeTab]);

  // 舞台把某一輪（drawId）完全揭曉完畢後會回報 DRAW_FINISHED；控制台以此為準解鎖
  // 下一輪，而不是單純猜測動畫應該播完的時間到了（背景分頁的計時器可能被瀏覽器
  // 節流，導致舞台實際播完的時間比預期晚）。
  const [ackedDrawIds, setAckedDrawIds] = useState<ReadonlySet<string>>(() => new Set());

  const [nowTick, setNowTick] = useState(() => Date.now());
  const projection = useRef<Window | null>(null);
  function openProjection(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const href = event.currentTarget.href;
    const previous = projection.current;
    if (previous && !previous.closed) {
      try {
        if (previous.location.href === href) {
          previous.focus();
          event.preventDefault();
          return;
        }
      } catch { /* Never navigate a window the presenter has taken elsewhere. */ }
    }
    const popup = window.open("", "_blank", "popup,width=1280,height=720,resizable=yes");
    if (!popup) return; // Preserve the normal link when popups are blocked.
    popup.opener = null;
    popup.location.replace(href);
    projection.current = popup;
    event.preventDefault();
  }

  const acknowledge = useCallback((drawId: string) => {
    setAckedDrawIds(current => current.has(drawId) ? current : new Set(current).add(drawId));
  }, []);

  const restoreCompletion = useCallback((snapshot: LotteryEventState) => {
    const pending = snapshot.pendingReveal;
    if (pending && Date.now() >= pendingRevealCompleteAt(pending) && lastFinishedDraw() === pending.drawId) {
      acknowledge(pending.drawId);
    }
  }, [acknowledge]);

  const post = useEventLotterySync((message) => {
    if (message.type === "DRAW_ERROR") return; // 舞台端的暫時性提示，控制台不需要重新讀取狀態
    if (message.type === "DRAW_FINISHED") {
      acknowledge(message.drawId);
      return;
    }
    const latest = loadEventState();
    setNowTick(Date.now());
    restoreCompletion(latest);
    setState(latest);
  });

  // ---- 簡報筆／鍵盤快捷鍵：焦點在控制台分頁時轉送給舞台 ----
  // 活動現場通常用簡報筆（PageDown／→）在舞台頁推進；但需要重抽、準備舞台或
  // 同步顯示時會切到控制台，若之後忘了點回舞台分頁，簡報筆按鍵就只會送到控制台，
  // 舞台看起來「卡住」。這裡把同樣的按鍵轉給舞台分頁執行同一套 handleAdvance／
  // handleBack（舞台仍是唯一執行抽選的地方，控制台不自己算）。輸入框、選單、
  // 可編輯區或對話框開著時不攔截，避免打字／操作被搶走。
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.shiftKey) return;
      if ((event.key === "Enter" || event.key === " ") && event.target instanceof Element && event.target.closest('button, a, [role="button"]')) {
        if (event.repeat) event.preventDefault();
        return;
      }
      if (event.repeat || document.querySelector("dialog[open]")) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && (target.isContentEditable || target.closest("input, textarea, select, [contenteditable]"))) return;
      if (document.querySelector('[role="dialog"]')) return;
      const shortcut = resolveStageShortcut(event.key);
      if (!shortcut) return;
      event.preventDefault();
      post({ type: shortcut === "advance" ? "STAGE_ADVANCE" : "STAGE_BACK" });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [post]);

  useEffect(() => {
    // 還原活動狀態需要一次性的 client hydration。
    const storedState = loadEventState();
    // 這是把瀏覽器 localStorage 的外部狀態載入 React；不是由 render 推導的新 state。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(storedState);
    restoreCompletion(storedState);
    setEventTitleDraft(storedState.eventTitle);
    setHydrated(true);
  }, [restoreCompletion]);

  useEffect(() => {
    if (hydrated) {
      // 同步跨分頁／匯入備份後的標題，避免輸入框仍顯示舊草稿。
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEventTitleDraft(state.eventTitle);
    }
  }, [hydrated, state.eventTitle]);

  function showNotice(text: string, tone: Notice["tone"] = "info") {
    setNotice({ text, tone, id: ++noticeId.current });
  }

  function handleUpdateEventTitle() {
    const title = eventTitleDraft.trim().slice(0, MAX_TITLE_LENGTH) || "🎊 歡樂公司尾牙 🎊";
    setEventTitleDraft(title);
    commit({ ...state, eventTitle: title });
  }

  /** 儲存失敗（例如 localStorage 容量不足）時整個操作要中止：不更新畫面、不廣播，
   *  避免其他分頁被通知了一個其實沒有真的落地的變更。 */
  function commit(next: LotteryEventState, message: EventLotterySyncMessage = { type: "STATE_UPDATED" }) {
    // next 是以目前這個元件手上的 state 為底改出來的；如果另一個分頁已經在
    // 我們拿到這份快照之後寫入新的變更（例如舞台剛抽出的得獎紀錄），這裡的
    // next 其實是根據舊資料算出來的，直接寫進去會把那筆更新悄悄蓋掉，只留下
    // 一個往前跳的 revision 製造出「有同步」的假象。偵測到版本對不上就放棄
    // 這次寫入、換成最新狀態，讓使用者看得到發生了什麼事、可以重新操作一次，
    // 而不是無聲無息遺失資料。讀取版本、比對、寫入這整段包進
    // withEventLotteryLock，確保跟另一個分頁的讀改寫不會交錯——呼叫端不需要
    // await 這個函式，UI 更新一樣透過 setState 反應，不影響既有的呼叫方式。
    void withEventLotteryLock(() => {
      const latest = loadEventState();
      if (latest.stateRevision !== state.stateRevision) {
        setState(latest);
        showNotice("偵測到另一個分頁剛更新了狀態，這次變更未套用，畫面已同步成最新狀態，請重新操作一次", "error");
        return;
      }
      const versioned = advanceStateRevision(next);
      if (!saveEventState(versioned)) {
        showNotice("儲存失敗，可能是瀏覽器儲存空間不足，這次變更未套用，請刪減圖片或紀錄後再試", "error");
        return;
      }
      setState(versioned);
      post(message);
    });
  }

  // ---- 手機遙控（optional enhancement，Supabase 沒設定或連不上都不影響上面的本機抽獎） ----
  // 整段配對邏輯在 ./use-remote-session，面板 UI 在 ./settings-tab（直接吃整個
  // remote 物件）；控制台這裡只取狀態列與「重置系統資料」會用到的幾個值。
  const remote = useRemoteSession();
  const {
    supabaseConfigured,
    session: remoteSession,
    paired: remotePaired,
    pairedStale: remotePairedStale,
    revoke: handleRevokeRemote,
  } = remote;

  // 抽選揭曉時間到了之前，畫面需要每隔一小段時間重新算一次「現在是否該解鎖」；
  // 沒有進行中的揭曉、或這一輪已經被舞台回報播完時，完全不跑計時器。
  useEffect(() => {
    const pending = state.pendingReveal;
    const noticeUntil = state.stageNotice ? Date.parse(state.stageNotice.until) : 0;
    const previewCompleteAt = state.stagePreview ? stagePreviewCompleteAt(state.stagePreview) : 0;
    if ((!pending || ackedDrawIds.has(pending.drawId))
      && (!noticeUntil || Date.now() >= noticeUntil)
      && (!previewCompleteAt || Date.now() >= previewCompleteAt)) return;
    const interval = setInterval(() => setNowTick(Date.now()), 250);
    return () => clearInterval(interval);
    // 刻意只依賴 drawId／revealAt／previewRevealAt 這些原始值，不用整個物件：其他跟
    // 這一輪無關的變更（重新讀取狀態等）不該讓這個計時器重新啟動。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.pendingReveal?.drawId, state.pendingReveal?.revealAt, state.stageNotice?.until, state.stagePreview?.revealAt, ackedDrawIds]);

  // 解鎖優先看舞台的 DRAW_FINISHED 回報；如果舞台分頁根本沒開、或訊息漏接，
  // 用「理論播完時間 + 安全緩衝」當備援，避免控制台永遠鎖死。
  const pendingReveal = state.pendingReveal;
  const revealReady = readyToReveal(pendingReveal, nowTick);
  const pendingAcked = pendingReveal !== null && ackedDrawIds.has(pendingReveal.drawId);
  const noticeLocked = state.stageNotice !== null && nowTick < Date.parse(state.stageNotice.until);
  const previewLocked = state.stagePreview !== null && nowTick < stagePreviewCompleteAt(state.stagePreview);
  const drawLocked = noticeLocked || previewLocked || (pendingReveal !== null && !pendingAcked && nowTick < pendingRevealCompleteAt(pendingReveal) + DRAW_LOCK_FALLBACK_MARGIN_MS);

  // ---- 活動設定 ----
  const backupInputRef = useRef<HTMLInputElement>(null);
  function handleExportBackup() {
    downloadBlob(new Blob([exportEventBackup(state)], { type: "application/json;charset=utf-8" }), eventBackupFileName(state));
  }

  async function handleImportBackup(file: File) {
    try {
      const text = await file.text();
      const imported = parseEventBackup(JSON.parse(text));
      commit(imported);
      showNotice("已匯入活動備份");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "匯入失敗，請確認是本工具匯出的備份檔", "error");
    }
  }

  function handleClearAllData() {
    // 重置整個活動時也撤銷手機 session；否則手機可能仍保有一條有效的遠端
    // 配對，下一次活動重建前台狀態後會意外繼續收到舊遙控器命令。
    if (remoteSession) void handleRevokeRemote();
    commit(createEmptyEventState());
    showNotice("已清除所有資料");
  }

  // ---- 名單群組 ----
  const [newRosterName, setNewRosterName] = useState("");

  function handleAddRoster() {
    const name = newRosterName.trim();
    if (!name) return;
    if (state.rosters.length >= MAX_ROSTERS) { showNotice(`最多只能建立 ${MAX_ROSTERS} 個名單群組`, "error"); return; }
    commit({ ...state, rosters: [...state.rosters, createRoster(name)] });
    setNewRosterName("");
  }

  function handleRenameRoster(id: string, name: string) {
    const trimmed = name.trim().slice(0, MAX_NAME_LENGTH);
    if (!trimmed) return;
    commit({ ...state, rosters: state.rosters.map((roster) => (roster.id === id ? { ...roster, name: trimmed } : roster)) });
  }

  function checkDeleteRoster(id: string) {
    if (!canDeleteRoster(state, id)) {
      showNotice("這個名單群組裡有成員已經有得獎紀錄，無法整組刪除；請先個別停用不再需要的人，得獎者無法刪除", "error");
      return false;
    }
    return true;
  }

  function handleDeleteRoster(id: string) {
    if (!checkDeleteRoster(id)) return;
    const remainingRosterIds = state.rosters.filter((roster) => roster.id !== id).map((roster) => roster.id);
    commit({
      ...state,
      rosters: state.rosters.filter((roster) => roster.id !== id),
      participants: state.participants.filter((participant) => participant.rosterId !== id),
      prizes: state.prizes.map((prize) => {
        if (prize.eligibleRosterIds.length === 0) return prize;
        const eligibleRosterIds = prize.eligibleRosterIds.filter((rid) => rid !== id);
        return { ...prize, eligibleRosterIds: eligibleRosterIds.length > 0 ? eligibleRosterIds : remainingRosterIds };
      }),
    });
  }

  // ---- 參加者管理 ----
  const [manualName, setManualName] = useState("");
  const [manualEmployeeId, setManualEmployeeId] = useState("");
  const [manualDepartment, setManualDepartment] = useState("");
  const [manualRosterId, setManualRosterId] = useState("");
  const [participantFilterRosterId, setParticipantFilterRosterId] = useState<string>("all");
  const [csvRosterId, setCsvRosterId] = useState("");
  const [participantCsvEncoding, setParticipantCsvEncoding] = useState<TextEncodingPreference>("auto");
  const [participantCsvDetectedEncoding, setParticipantCsvDetectedEncoding] = useState<DetectedTextEncoding | null>(null);
  const [participantCsvFile, setParticipantCsvFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState("");
  const csvFileInputRef = useRef<HTMLInputElement>(null);
  const [participantPage, setParticipantPage] = useState(1);

  const firstRosterId = state.rosters[0]?.id ?? "";
  const effectiveManualRosterId = state.rosters.some((roster) => roster.id === manualRosterId) ? manualRosterId : firstRosterId;
  const effectiveCsvRosterId = state.rosters.some((roster) => roster.id === csvRosterId) ? csvRosterId : firstRosterId;

  function addParticipantToRoster(rosterId: string, values: { name: string; employeeId: string; department: string }): boolean {
    const name = values.name.trim();
    const employeeId = values.employeeId.trim();
    if (!name) { showNotice("請輸入姓名", "error"); return false; }
    if (!employeeId) { showNotice("姓名與員工編號為必填欄位", "error"); return false; }
    if (!state.rosters.some((roster) => roster.id === rosterId)) { showNotice("請先建立至少一個名單群組", "error"); return false; }
    const duplicate = findDuplicateEmployeeId(state.participants, employeeId);
    if (duplicate && !window.confirm(`員工編號「${employeeId}」已存在於「${duplicate.name}」的名單中，是否仍要新增？`)) return false;
    if (state.participants.length >= MAX_PARTICIPANTS) { showNotice(`最多只能有 ${MAX_PARTICIPANTS} 位參加者`, "error"); return false; }
    commit({ ...state, participants: [...state.participants, createParticipant({ name, employeeId, department: values.department, rosterId })] });
    showNotice(`已新增「${name}」`);
    return true;
  }

  function handleAddParticipant() {
    if (!addParticipantToRoster(effectiveManualRosterId, { name: manualName, employeeId: manualEmployeeId, department: manualDepartment })) return;
    setManualName(""); setManualEmployeeId(""); setManualDepartment("");
  }

  function handleToggleActive(id: string) {
    commit({ ...state, participants: state.participants.map((participant) => (participant.id === id ? { ...participant, active: !participant.active } : participant)) });
  }

  function checkDeleteParticipant(id: string) {
    if (!canDeleteParticipant(state, id)) {
      showNotice("這位參加者已經有得獎紀錄，無法刪除；如果不想讓他繼續抽選，請改為停用", "error");
      return false;
    }
    return true;
  }

  function handleDeleteParticipant(id: string) {
    if (!checkDeleteParticipant(id)) return;
    commit({ ...state, participants: state.participants.filter((participant) => participant.id !== id) });
  }

  const importDialog = useImportDialog();

  function applyParticipantCsv(text: string, rosterId = effectiveCsvRosterId) {
    if (!rosterId) { importDialog.setError("請先選擇要匯入到哪個名單群組"); return; }
    const { rows, warnings } = parseParticipantsCsv(text);
    if (rows.length === 0) { importDialog.setError("這份 CSV 沒有可用的資料列"); return; }
    const duplicateRows = rows.filter((row) => Boolean(row.employeeId && state.participants.some((participant) => participant.employeeId === row.employeeId)));
    if (duplicateRows.length > 0) {
      const sameRosterCount = duplicateRows.filter((row) => state.participants.some((participant) => participant.employeeId === row.employeeId && participant.rosterId === rosterId)).length;
      const otherRosterCount = duplicateRows.length - sameRosterCount;
      const details = [
        sameRosterCount > 0 ? `同一名單會更新 ${sameRosterCount} 筆姓名／部門並重新啟用` : "",
        otherRosterCount > 0 ? `${otherRosterCount} 筆跨名單重複在確認後會新增` : "",
      ].filter(Boolean).join("；");
      if (!window.confirm(`發現 ${duplicateRows.length} 筆已存在的員工編號。\n${details}\n\n確定要繼續匯入嗎？`)) {
        importDialog.setError("已取消 CSV 匯入");
        return;
      }
    }
    const result = mergeParticipantsFromCsv(state.participants, rows, rosterId, {
      updateExistingInRoster: duplicateRows.length > 0,
      allowCrossRosterDuplicates: duplicateRows.length > 0,
    });
    commit({ ...state, participants: result.participants });
    importDialog.ref.current?.close();
    const messages = [`已匯入 ${result.added} 位${result.updated > 0 ? `，更新 ${result.updated} 位` : ""}`];
    if (warnings.length > 0) messages.push(...warnings);
    if (result.skipped.length > 0) messages.push(`略過 ${result.skipped.length} 位重複員工編號：${result.skipped.slice(0, 5).join("、")}${result.skipped.length > 5 ? "…" : ""}`);
    showNotice(messages.join("；"), result.skipped.length > 0 || warnings.length > 0 ? "error" : "info");
    setCsvText("");
  }

  async function handleCsvFile(file: File, rosterId = effectiveCsvRosterId, preference: TextEncodingPreference = participantCsvEncoding) {
    try {
      const decoded = await readTableFile(file, preference);
      setParticipantCsvDetectedEncoding(decoded.encoding);
      applyParticipantCsv(decoded.text, rosterId);
    } catch {
      importDialog.setError("讀取名單檔案失敗，請確認是 CSV 或 .xlsx 檔");
    }
  }

  async function uploadParticipantCsv() {
    if (!participantCsvFile) { showNotice("請先選擇 CSV 或 Excel 檔案", "error"); return; }
    await handleCsvFile(participantCsvFile);
    setParticipantCsvFile(null);
    if (csvFileInputRef.current) csvFileInputRef.current.value = "";
  }

  function checkClearRoster(id: string) {
    const hasHistory = state.participants.some((participant) => participant.rosterId === id && !canDeleteParticipant(state, participant.id));
    if (hasHistory) {
      showNotice("這個名單含有得獎歷史，為保留紀錄不能整組清空；請逐一停用其他人員", "error");
      return false;
    }
    return true;
  }

  function clearRoster(id: string) {
    if (!checkClearRoster(id)) return;
    commit({ ...state, participants: state.participants.filter((participant) => participant.rosterId !== id) });
  }

  const rosterById = useMemo(() => new Map(state.rosters.map((roster) => [roster.id, roster])), [state.rosters]);
  const visibleParticipants = useMemo(
    () => (participantFilterRosterId === "all" ? state.participants : state.participants.filter((participant) => participant.rosterId === participantFilterRosterId)),
    [state.participants, participantFilterRosterId],
  );
  const participantTotalPages = Math.max(1, Math.ceil(visibleParticipants.length / PARTICIPANT_PAGE_SIZE));
  const participantPageClamped = Math.min(Math.max(1, participantPage), participantTotalPages);
  const paginatedParticipants = visibleParticipants.slice((participantPageClamped - 1) * PARTICIPANT_PAGE_SIZE, participantPageClamped * PARTICIPANT_PAGE_SIZE);
  const [remainingRosterFilter, setRemainingRosterFilter] = useState("all");
  const [remainingSearch, setRemainingSearch] = useState("");
  const [remainingPage, setRemainingPage] = useState(1);
  const [showRemainingRoster, setShowRemainingRoster] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const availableParticipants = useMemo(
    () => state.participants.filter((participant) => participant.active && !state.winners.some((winner) => !winner.disqualified && winner.participantId === participant.id)),
    [state.participants, state.winners],
  );
  const remainingParticipants = useMemo(() => {
    const query = remainingSearch.trim().toLowerCase();
    return availableParticipants.filter((participant) => {
      if (remainingRosterFilter !== "all" && participant.rosterId !== remainingRosterFilter) return false;
      if (!query) return true;
      return [participant.name, participant.employeeId, participant.department].some((value) => value.toLowerCase().includes(query));
    });
  }, [availableParticipants, remainingRosterFilter, remainingSearch]);
  const remainingTotalPages = Math.max(1, Math.ceil(remainingParticipants.length / PARTICIPANT_PAGE_SIZE));
  const remainingPageClamped = Math.min(Math.max(1, remainingPage), remainingTotalPages);
  const paginatedRemainingParticipants = remainingParticipants.slice((remainingPageClamped - 1) * PARTICIPANT_PAGE_SIZE, remainingPageClamped * PARTICIPANT_PAGE_SIZE);

  // ---- 獎項管理 ----
  // 新增表單、CSV 匯入、拖曳排序這些只有獎項分頁會用到的狀態與 handler 都住在
  // ./prizes-tab；控制台這裡只保留「逐項編輯」的 modal，因為它跟其他 modal 一起
  // 渲染在最後面，維持既有的 DOM 順序與堆疊行為。
  const [editingPrizeId, setEditingPrizeId] = useState<string | null>(null);
  const [editingPrizeDraft, setEditingPrizeDraft] = useState<{ presentation: Partial<Presentation>; name: string; totalCount: number; eligibleRosterIds: string[]; allowRepeatWinners: boolean } | null>(null);

  const orderedPrizes = useMemo(() => [...state.prizes].sort((a, b) => a.order - b.order), [state.prizes]);
  const editingPrize = editingPrizeId ? state.prizes.find((prize) => prize.id === editingPrizeId) ?? null : null;
  const allRosterIds = useMemo(() => state.rosters.map((roster) => roster.id), [state.rosters]);
  // 這三個是「一直顯示在分頁上方的狀態列」要用的，跟抽獎控制分頁各自算各自的
  // （都是從 state 直接推導的純函式，不是共享狀態），所以分頁拆出去之後這裡
  // 仍然要保留一份。
  const remainingPrizes = orderedPrizes.filter((prize) => remainingSlots(prize) > 0);
  const remainingPrizeSlots = remainingPrizes.reduce((sum, prize) => sum + remainingSlots(prize), 0);
  const nextAvailablePrize = findNextDrawablePrize(state);

  function handleUpdatePrize(id: string, patch: Partial<EventPrize>) {
    commit({ ...state, prizes: state.prizes.map((prize) => (prize.id === id ? { ...prize, ...patch } : prize)) });
  }

  function openPrizeEditor(prize: EventPrize) {
    setEditingPrizeId(prize.id);
    setEditingPrizeDraft({
      presentation: prize.presentation ?? {},
      name: prize.name,
      totalCount: prize.totalCount,
      eligibleRosterIds: prize.eligibleRosterIds.length > 0 ? [...prize.eligibleRosterIds] : [...allRosterIds],
      allowRepeatWinners: prize.allowRepeatWinners,
    });
  }

  function closePrizeEditor() {
    setEditingPrizeId(null);
    setEditingPrizeDraft(null);
  }

  function savePrizeEditor() {
    if (!editingPrizeId || !editingPrizeDraft) return;
    const prize = state.prizes.find((item) => item.id === editingPrizeId);
    if (!prize) { closePrizeEditor(); return; }
    const name = editingPrizeDraft.name.trim().slice(0, MAX_NAME_LENGTH);
    if (!name) { showNotice("請輸入獎項名稱", "error"); return; }
    const eligibleRosterIds = [...new Set(editingPrizeDraft.eligibleRosterIds.filter((id) => state.rosters.some((roster) => roster.id === id)))];
    if (state.rosters.length > 0 && eligibleRosterIds.length === 0) { showNotice("最少必須選擇一個抽獎對象名單", "error"); return; }
    handleUpdatePrize(editingPrizeId, {
      name,
      totalCount: Math.max(prize.drawnCount, Math.round(editingPrizeDraft.totalCount) || prize.totalCount),
      eligibleRosterIds,
      allowRepeatWinners: editingPrizeDraft.allowRepeatWinners,
      presentation: editingPrizeDraft.presentation,
    });
    closePrizeEditor();
  }

  // ---- 抽獎控制 ----
  // 抽獎控制分頁自己管理「選了哪個獎項」與相關衍生值（見 ./draw-tab）；控制台
  // 只保留真正需要 post／setState 的三個動作，因為那些要同步到其他分頁。
  // DrawTab 的 disabled 與 guard 是 UX；控制台 callback 才是跨入口共用的操作邊界。
  async function handlePrepareStage(prize: EventPrize) {
    if (drawLocked) return;
    const result = await prepareStage(prize.id, post, state.stageDrawCount);
    if (!result.ok) { showNotice(result.reason, "error"); return; }
    setState(result.state);
    showNotice(`舞台已準備顯示「${prize.name}」`);
  }

  // 未來若新增快捷鍵或其他控制元件直接呼叫這個 callback，也不能繞過播放中的鎖定。
  async function handleStartDraw(prize: EventPrize) {
    if (drawLocked) return;
    const result = await startDraw(prize.id, state.stageDrawCount, post);
    if (!result.ok) { showNotice(result.reason, "error"); return; }
    setNotice(null);
    setState(result.state);
  }

  async function handleReveal() {
    if (!revealReady || !pendingReveal) return;
    const result = await revealDraw(pendingReveal.drawId, post);
    if (result.ok) setState(result.state);
    else showNotice(result.reason, "error");
  }

  async function handleClearStage() {
    const result = await clearStageAction(post);
    if (!result.ok) { showNotice(result.reason, "error"); return; }
    setState(result.state);
  }

  function handleResetEvent() {
    commit(resetEventDraws(state), { type: "RESET_EVENT" });
  }

  // ---- 得獎紀錄 ----
  // 清單、匯出與「取消重抽」都在 ./history-tab；這裡只留跨分頁共用的舞台預覽切換。
  async function handleShowPrizeWinners(prizeId: string) {
    if (state.stagePreview?.prizeId === prizeId) {
      const result = await clearStageAction(post);
      if (!result.ok) { showNotice(result.reason, "error"); return; }
      setState(result.state);
      showNotice("已停止顯示這個獎項的名單");
      return;
    }
    if (drawLocked) return;
    const result = await previewPrizeWinnersAction(prizeId, post);
    if (!result.ok) { showNotice(result.reason, "error"); return; }
    setState(result.state);
    showNotice("已將這個獎項的歷史得獎名單重新顯示於舞台");
  }

  function handleExportRemainingCsv() {
    const rows = [["部門", "姓名", "員工編號", "名單組別"], ...remainingParticipants.map((participant) => [
      participant.department,
      participant.name,
      participant.employeeId,
      rosterById.get(participant.rosterId)?.name ?? "",
    ])];
    downloadXlsx(rows, `尚可抽人員名單-${Date.now()}.xlsx`, {
      sheetName: "尚可抽人員名單",
      columns: [{ width: 16 }, { width: 14 }, { width: 14, text: true }, { width: 16 }],
    });
  }

  /** 名單群組卡片只留名稱、人數與清空／刪除——CSV 上傳與手動新增人員統一在下面
   *  的「參加者管理」區塊做，不要讓同一件事有兩個入口。 */
  function renderRosterCards() {
    return (
      <div className="event-lottery-subsection">
        <h3>人員名單</h3>
        {state.rosters.length === 0
          ? <p className="result-empty"><strong>還沒有名單群組</strong>請先建立至少一個群組，才能加入參加者。</p>
          : <div className="event-lottery-roster-upload-grid">
          {state.rosters.map((roster) => {
            const memberCount = state.participants.filter((participant) => participant.rosterId === roster.id).length;
            return (
              <div className="event-lottery-roster-upload-card" key={roster.id}>
                <div className="event-lottery-roster-upload-heading">
                  <input key={`${roster.id}:${roster.name}`} className="key-input" type="text" defaultValue={roster.name} maxLength={MAX_NAME_LENGTH} onBlur={(event) => handleRenameRoster(roster.id, event.target.value)} aria-label={`名單群組名稱：${roster.name}`} />
                  <span className="panel-meta">({memberCount}人)</span>
                </div>
                <div className="event-lottery-roster-upload-actions">
                  <HelpTooltip text="移除此群組內所有參加者（需長按確認；若群組內已有得獎紀錄，為保留歷史無法整組清空）。" label={`說明：清空「${roster.name}」`}>
                    <HoldButton className="button button-small button-danger" onBeforeHold={() => checkClearRoster(roster.id)} onHold={() => clearRoster(roster.id)}>長按清空</HoldButton>
                  </HelpTooltip>
                  <HelpTooltip text="刪除此名單群組及其成員（需長按確認）；已有得獎紀錄的群組無法刪除。" label={`說明：刪除「${roster.name}」`}>
                    <HoldButton className="button button-small button-danger" onBeforeHold={() => checkDeleteRoster(roster.id)} onHold={() => handleDeleteRoster(roster.id)}>長按刪除群組</HoldButton>
                  </HelpTooltip>
                </div>
              </div>
            );
          })}
        </div>}
        <HelpTooltip text="下載含範例欄位的 .xlsx 範本檔（部門、姓名、員工編號），填寫後可直接於下方匯入。" label="說明：下載人員名單範例">
          <button className="button button-small button-secondary" type="button" onClick={() => downloadXlsx(PARTICIPANT_TEMPLATE_ROWS, "人員名單範例.xlsx", { sheetName: "人員名單", columns: PARTICIPANT_TEMPLATE_COLUMNS })}>📥 下載人員名單範例 (Excel)</button>
        </HelpTooltip>
      </div>
    );
  }

  /** 頁面頂部永遠可見的狀態列：不管在哪個分頁，都能一眼看到目前獎項進度、
   *  前台鎖定狀態與手機遙控連線情形，不必特地切到「抽獎控制」分頁才看得到。 */
  function renderStatusBar() {
    const remoteStatusLabel = !supabaseConfigured
      ? "遙控未設定"
      : !remoteSession
        ? "遙控未啟用"
        : remotePaired
          ? (remotePairedStale ? "遙控可能離線" : "遙控已配對")
          : "等待手機配對";
    return (
      <div className="event-lottery-status-bar">
        <ConsoleFocus dialogOpen={showHelp || showRemainingRoster || Boolean(editingPrize && editingPrizeDraft)} />
        <span className="event-lottery-status-item">
          🎁 {remainingPrizes.length > 0 ? <>剩餘 <strong>{remainingPrizes.length}</strong> 項獎項／<strong>{remainingPrizeSlots}</strong> 個名額</> : "所有獎項已抽完"}
        </span>
        <span className="event-lottery-status-item">
          👉 {nextAvailablePrize ? <>下一個：<strong>{nextAvailablePrize.name}</strong>（剩 {remainingSlots(nextAvailablePrize)}）</> : "—"}
        </span>
        <span className={`event-lottery-status-item ${drawLocked ? "event-lottery-status-locked" : "event-lottery-status-ready"}`}>
          {revealReady ? "等待揭曉本輪" : drawLocked ? "🔒 前台播放中，請稍候" : "🔓 可以抽獎"}
        </span>
        <span className="event-lottery-status-item">📱 {remoteStatusLabel}</span>
        <HelpTooltip text="把舞台移到投影螢幕，點右上角進入全螢幕。舞台按 F 可切換全螢幕，Esc 可退出。" label="說明：開啟舞台展示">
          <a className="button button-small button-blue" href="/tools/event-lottery/stage" target="_blank" rel="noopener"
            onClick={openProjection}>開啟舞台展示（獨立視窗）↗</a>
        </HelpTooltip>
      </div>
    );
  }

  /** 分頁切換超過頁數上限的小控制條，參加者表格與尚可抽名單彈窗共用同一種樣式。 */
  function renderPager(page: number, totalPages: number, totalCount: number, onChange: (next: number) => void) {
    if (totalPages <= 1) return null;
    return (
      <div className="event-lottery-pager">
        <button className="button button-small button-secondary" type="button" onClick={() => onChange(page - 1)} disabled={page <= 1}>← 上一頁</button>
        <span className="panel-meta">第 {page}／{totalPages} 頁，共 {totalCount} 筆</span>
        <button className="button button-small button-secondary" type="button" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>下一頁 →</button>
      </div>
    );
  }

  if (!hydrated) {
    return <section className="workspace event-lottery-console page-shell event-lottery-full-width" aria-label="活動抽獎控制台"><div className="panel"><p className="result-empty">載入中…</p></div></section>;
  }

  return (
    <section className="workspace event-lottery-console page-shell event-lottery-full-width" aria-label="活動抽獎控制台"
      onClickCapture={event => {
        if (event.detail === 0 || !(event.target instanceof Element)) return;
        const button = event.target.closest("button");
        if (button && button === document.activeElement && !button.closest('[role="dialog"], dialog') &&
          button.closest(".event-lottery-tabs, .event-lottery-quick-actions, .lottery-presentation")) button.blur();
      }}>
      <header className="event-lottery-admin-header">
        <h1>抽獎系統控制面板</h1>
        <div className="event-lottery-quick-actions">
          <button className="button button-small button-secondary" type="button" onClick={() => setShowHelp(true)}>📖 系統操作說明</button>
          <HelpTooltip text="將活動設定、名單、獎項圖片、得獎紀錄與背景圖打包為 .json 檔下載，可用於跨電腦轉移或還原。" label="說明：匯出備份">
            <button className="button button-small button-blue" type="button" onClick={handleExportBackup}>📦 匯出備份</button>
          </HelpTooltip>
          <HelpTooltip text="選取先前匯出的 .json 備份檔，立即還原當時的完整活動設定、名單與已抽獎進度（會覆蓋目前資料）。" label="說明：匯入備份">
            <button className="button button-small button-secondary" type="button" onClick={() => backupInputRef.current?.click()}>📥 匯入備份</button>
          </HelpTooltip>
          <HelpTooltip text="清除所有名單、獎項、得獎紀錄與設定並恢復預設值（需長按確認，操作不可復原）。" label="說明：重置系統資料">
            <HoldButton className="button button-small button-danger" onHold={handleClearAllData}>長按重置系統資料</HoldButton>
          </HelpTooltip>
          <input ref={backupInputRef} className="file-input" type="file" accept="application/json,.json" aria-label="匯入活動備份 JSON" onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleImportBackup(file); event.target.value = ""; }} />
        </div>
      </header>

      {notice && <ConsoleToast key={notice.id} notice={notice} dismiss={dismissNotice} />}

      {renderStatusBar()}

      <div className="event-lottery-tabs" role="tablist" aria-label="控制台分頁">
        {TABS.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} className={`button button-small ${activeTab === tab.id ? "button-blue" : "button-secondary"}`} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>
        ))}
      </div>

      <SettingsTab
        active={activeTab === "settings"}
        drawLocked={drawLocked}
        state={state}
        commit={commit}
        showNotice={showNotice}
        eventTitleDraft={eventTitleDraft}
        onEventTitleDraftChange={setEventTitleDraft}
        onUpdateEventTitle={handleUpdateEventTitle}
        availableCount={availableParticipants.length}
        remote={remote}
      />

      {activeTab === "roster" && (
          <section id="event-lottery-rosters" className="panel" aria-label="名單與參加者">
          <div className="panel-header"><h2>名單與參加者</h2><span className="panel-meta">共 {totalParticipantCount(state.participants)} 人 · 可抽 {availableParticipants.length} 人</span></div>
          <div className="event-lottery-stat-badges">
            <span className="event-lottery-stat-badge">總人數: {totalParticipantCount(state.participants)}</span>
            <HelpTooltip text="開啟尚可抽人員明細視窗，可依名單群組篩選、搜尋人員或匯出 Excel。" label="說明：查看尚可抽人員">
              <button className="event-lottery-stat-badge event-lottery-stat-badge-clickable" type="button" onClick={() => setShowRemainingRoster(true)} title="點擊查看剩餘名單明細">尚可抽: {availableParticipants.length}</button>
            </HelpTooltip>
          </div>
          <div className="event-lottery-group-breakdown">
            {state.rosters.map((roster) => <span className="event-lottery-group-badge" key={roster.id}>{roster.name}: {availableParticipants.filter((participant) => participant.rosterId === roster.id).length}</span>)}
          </div>
          <div className="event-lottery-inline-form">
            <input className="key-input" type="text" aria-label="新名單群組名稱" placeholder="新名單群組名稱，例如：內場員工" value={newRosterName} maxLength={MAX_NAME_LENGTH} onChange={(event) => setNewRosterName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") handleAddRoster(); }} />
            <HelpTooltip text="建立新的名單群組，可將不同身分的參加者分開管理並指定給特定獎項（僅存於本機）。" label="說明：新增群組">
              <button className="button button-small button-blue" type="button" onClick={handleAddRoster} disabled={!newRosterName.trim() || state.rosters.length >= MAX_ROSTERS}>＋ 新增群組</button>
            </HelpTooltip>
          </div>
          {renderRosterCards()}

          <div className="event-lottery-subsection">
            <div className="event-import-heading">
              <h3>手動新增參加者</h3>
              <ImportDialog dialog={importDialog} subject="參加者">
                <p className="lottery-panel-note">欄位：部門,姓名,員工編號（可含標題列，也支援自訂欄位順序）。可上傳 CSV 或 .xlsx 範本檔；CSV 會自動辨識 UTF-8／Big5／Windows-1252 編碼。重複員工編號會先確認；同一名單會更新，跨名單則依確認結果新增。{participantCsvDetectedEncoding && <span>本次讀取：{encodingLabel(participantCsvDetectedEncoding)}</span>}</p>
                <div className="event-lottery-inline-form">
                  <select className="key-input" value={effectiveCsvRosterId} onChange={(event) => setCsvRosterId(event.target.value)} aria-label="CSV 匯入到哪個名單群組">
                    {state.rosters.map((roster) => <option key={roster.id} value={roster.id}>{roster.name}</option>)}
                  </select>
                  <select className="key-input" value={participantCsvEncoding} onChange={(event) => setParticipantCsvEncoding(event.target.value as TextEncodingPreference)} aria-label="CSV 編碼">
                    <option value="auto">自動偵測</option>
                    <option value="utf-8">UTF-8</option>
                    <option value="big5">Big5／ANSI 繁中</option>
                    <option value="windows-1252">Windows-1252／ANSI 西文</option>
                  </select>
                  <HelpTooltip text="從本機選擇 .csv 或 .xlsx 參加者名單檔（尚未匯入，需再按「上傳」才會寫入）。" label="說明：選擇參加者檔案">
                    <button className="button button-small button-secondary" type="button" onClick={() => csvFileInputRef.current?.click()} disabled={state.rosters.length === 0}>選擇 CSV／Excel 檔案</button>
                  </HelpTooltip>
                  <input ref={csvFileInputRef} className="file-input" type="file" accept="text/csv,.csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="選擇參加者 CSV 或 Excel 檔案" onChange={(event) => setParticipantCsvFile(event.target.files?.[0] ?? null)} />
                  <span className="panel-meta" title={participantCsvFile?.name}>{participantCsvFile?.name ?? "尚未選擇檔案"}</span>
                  <HelpTooltip text="將選取的 CSV／Excel 匯入上方指定群組；重複員工編號會先詢問是否更新或跨組新增。" label="說明：上傳參加者名單">
                    <button className="button button-small button-blue" type="button" onClick={() => void importDialog.run(uploadParticipantCsv)} disabled={!participantCsvFile || state.rosters.length === 0}>上傳</button>
                  </HelpTooltip>
                  <HelpTooltip text="下載含範例欄位的 .xlsx 範本檔（部門、姓名、員工編號），填寫後可直接選檔匯入。" label="說明：下載人員名單範例 (CSV 區塊)">
                    <button className="button button-small button-secondary" type="button" onClick={() => downloadXlsx(PARTICIPANT_TEMPLATE_ROWS, "人員名單範例.xlsx", { sheetName: "人員名單", columns: PARTICIPANT_TEMPLATE_COLUMNS })}>📥 下載人員名單範例 (Excel)</button>
                  </HelpTooltip>
                </div>
                <textarea className="participant-input" aria-label="貼上參加者 CSV 內容" placeholder={"或直接貼上 CSV 內容\n部門,姓名,員工編號\n業務部,小明,E001"} value={csvText} onChange={(event) => setCsvText(event.target.value)} />
                <HelpTooltip text="解析上方文字框的 CSV 內容並匯入指定名單群組；若員工編號重複會先詢問是否更新或跨組新增。" label="說明：匯入貼上的參加者內容">
                  <button className="button button-small button-secondary" type="button" onClick={() => applyParticipantCsv(csvText)} disabled={!csvText.trim() || state.rosters.length === 0}>匯入貼上的內容</button>
                </HelpTooltip>
              </ImportDialog>
            </div>
            <div className="event-lottery-inline-form">
              <input className="key-input" type="text" aria-label="部門（可空白）" placeholder="部門（可空白）" value={manualDepartment} maxLength={MAX_NAME_LENGTH} onChange={(event) => setManualDepartment(event.target.value)} />
              <input className="key-input" type="text" aria-label="姓名" placeholder="姓名 *" value={manualName} maxLength={MAX_NAME_LENGTH} onChange={(event) => setManualName(event.target.value)} />
              <input className="key-input" type="text" aria-label="員工編號" placeholder="員工編號 *" value={manualEmployeeId} maxLength={MAX_NAME_LENGTH} onChange={(event) => setManualEmployeeId(event.target.value)} />
              <select className="key-input" value={effectiveManualRosterId} onChange={(event) => setManualRosterId(event.target.value)} aria-label="加入名單群組">
                {state.rosters.map((roster) => <option key={roster.id} value={roster.id}>{roster.name}</option>)}
              </select>
              <HelpTooltip text="將單筆參加者加入所選名單群組（姓名與員工編號為必填）；若員工編號重複會先跳出確認。" label="說明：新增參加者">
                <button className="button button-small button-blue" type="button" onClick={handleAddParticipant} disabled={state.rosters.length === 0}>＋ 新增</button>
              </HelpTooltip>
            </div>
          </div>

          <div className="event-lottery-subsection">
            <div className="event-lottery-inline-form">
              <span className="panel-meta">篩選群組</span>
              <select className="key-input" value={participantFilterRosterId} onChange={(event) => setParticipantFilterRosterId(event.target.value)} aria-label="篩選顯示的名單群組">
                <option value="all">全部群組</option>
                {state.rosters.map((roster) => <option key={roster.id} value={roster.id}>{roster.name}</option>)}
              </select>
              <HelpTooltip text="查看目前仍具抽獎資格的人員清單，支援依名單篩選、搜尋與匯出 Excel。" label="說明：尚可抽人員明細">
                <button className="button button-small button-secondary" type="button" onClick={() => setShowRemainingRoster(true)}>📋 尚可抽人員明細</button>
              </HelpTooltip>
            </div>
            {visibleParticipants.length === 0
              ? <p className="result-empty"><strong>還沒有參加者</strong>用上方表單新增，或匯入 CSV。</p>
              : <>
                <div className="csv-table-scroll"><table className="csv-table event-lottery-table">
                  <thead><tr><th>部門</th><th>姓名</th><th>員工編號</th><th>名單群組</th><th><span className="event-lottery-help-label-row"><span>狀態</span><HelpTooltip text="點擊人員的「有效／已停用」按鈕可暫時排除或恢復其抽獎資格（不會刪除資料）。" label="說明：參加者狀態切換" /></span></th><th><span className="event-lottery-help-label-row"><span>操作</span><HelpTooltip text="移除未曾得獎的參加者（需長按確認）；已有得獎紀錄者無法刪除，請改為停用。" label="說明：刪除參加者" /></span></th></tr></thead>
                  <tbody>
                    {paginatedParticipants.map((participant: EventParticipant) => (
                      <tr key={participant.id}>
                        <td>{participant.department}</td>
                        <td>{participant.name}</td>
                        <td>{participant.employeeId}</td>
                        <td>{rosterById.get(participant.rosterId)?.name ?? "—"}</td>
                        <td><button className="button button-small button-secondary" type="button" onClick={() => handleToggleActive(participant.id)}>{participant.active ? "有效" : "已停用"}</button></td>
                        <td><HoldButton className="button button-small button-danger" onBeforeHold={() => checkDeleteParticipant(participant.id)} onHold={() => handleDeleteParticipant(participant.id)}>長按刪除</HoldButton></td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
                {renderPager(participantPageClamped, participantTotalPages, visibleParticipants.length, setParticipantPage)}
                </>}
          </div>
          </section>
      )}

      <DrawTab
        active={activeTab === "draw"}
        state={state}
        commit={commit}
        showNotice={showNotice}
        drawLocked={drawLocked}
        noticeLocked={noticeLocked}
        previewLocked={previewLocked}
        onPrepareStage={handlePrepareStage}
        onStartDraw={handleStartDraw}
        revealReady={revealReady}
        onReveal={handleReveal}
        onClearStage={handleClearStage}
        onResetEvent={handleResetEvent}
      />

      <PrizesTab
        active={activeTab === "prizes"}
        state={state}
        commit={commit}
        showNotice={showNotice}
        drawLocked={drawLocked}
        onEditPrize={openPrizeEditor}
        onUpdatePrize={handleUpdatePrize}
        onShowPrizeWinners={handleShowPrizeWinners}
      />

      <HistoryTab
        active={activeTab === "history"}
        state={state}
        commit={commit}
        showNotice={showNotice}
      />

      {showRemainingRoster && (
        <div className="event-lottery-modal-backdrop" role="presentation" onClick={() => setShowRemainingRoster(false)}>
          <section className="event-lottery-modal" role="dialog" aria-modal="true" aria-labelledby="remaining-roster-title" onClick={(event) => event.stopPropagation()}>
            <div className="event-lottery-modal-header">
              <h2 id="remaining-roster-title">📋 尚可抽人員明細</h2>
              <button className="button button-small button-secondary" type="button" onClick={() => setShowRemainingRoster(false)} aria-label="關閉尚可抽人員明細">×</button>
            </div>
            <div className="event-lottery-inline-form">
              <select className="key-input" value={remainingRosterFilter} onChange={(event) => setRemainingRosterFilter(event.target.value)} aria-label="篩選名單">
                <option value="all">全部名單</option>
                {state.rosters.map((roster) => <option key={roster.id} value={roster.id}>{roster.name}</option>)}
              </select>
              <input className="key-input" type="search" aria-label="搜尋姓名或員工編號" placeholder="搜尋姓名或員工編號…" value={remainingSearch} onChange={(event) => setRemainingSearch(event.target.value)} />
              <HelpTooltip text="將目前篩選後的尚可抽人員名單匯出為 .xlsx 檔。" label="說明：匯出尚可抽人員名單">
                <button className="button button-small button-secondary" type="button" onClick={handleExportRemainingCsv}>匯出 Excel (.xlsx)</button>
              </HelpTooltip>
            </div>
            <p className="panel-meta">顯示 {remainingParticipants.length} 人</p>
            <div className="csv-table-scroll">
              <table className="csv-table event-lottery-table">
                <thead><tr><th>部門</th><th>姓名</th><th>員工編號</th><th>名單組別</th></tr></thead>
                <tbody>
                  {paginatedRemainingParticipants.map((participant) => (
                    <tr key={participant.id}>
                      <td>{participant.department}</td>
                      <td>{participant.name}</td>
                      <td>{participant.employeeId}</td>
                      <td>{rosterById.get(participant.rosterId)?.name ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {renderPager(remainingPageClamped, remainingTotalPages, remainingParticipants.length, setRemainingPage)}
          </section>
        </div>
      )}

      {editingPrize && editingPrizeDraft && (
        <div className="event-lottery-modal-backdrop" role="presentation" onClick={closePrizeEditor}>
          <section className="event-lottery-modal event-lottery-prize-edit-modal" role="dialog" aria-modal="true" aria-labelledby="event-lottery-edit-prize-title" onClick={(event) => event.stopPropagation()}>
            <div className="event-lottery-modal-header">
              <h2 id="event-lottery-edit-prize-title">編輯獎項</h2>
              <button className="button button-small button-secondary" type="button" onClick={closePrizeEditor} aria-label="關閉編輯獎項">×</button>
            </div>
            <label className="event-lottery-edit-field">名稱
              <input className="key-input" type="text" value={editingPrizeDraft.name} maxLength={MAX_NAME_LENGTH} onChange={(event) => setEditingPrizeDraft((current) => current ? { ...current, name: event.target.value } : current)} />
            </label>
            <label className="event-lottery-edit-field">數量
              <input className="number-input" type="number" min={editingPrize.drawnCount || 1} value={editingPrizeDraft.totalCount} onChange={(event) => setEditingPrizeDraft((current) => current ? { ...current, totalCount: Math.max(editingPrize.drawnCount, Math.round(Number(event.target.value)) || current.totalCount) } : current)} />
            </label>
            <fieldset className="event-lottery-roster-checks">
              <legend>對象名單</legend>
              {state.rosters.map((roster) => (
                <label className="check-row" key={roster.id}>
                  <input
                    type="checkbox"
                    checked={editingPrizeDraft.eligibleRosterIds.includes(roster.id)}
                    onChange={(event) => setEditingPrizeDraft((current) => {
                      if (!current) return current;
                      const next = event.target.checked
                        ? [...current.eligibleRosterIds.filter((id) => id !== roster.id), roster.id]
                        : current.eligibleRosterIds.filter((id) => id !== roster.id);
                      if (next.length === 0 && state.rosters.length > 0) {
                        showNotice("最少必須選擇一個抽獎對象名單", "error");
                        return current;
                      }
                      return { ...current, eligibleRosterIds: next };
                    })}
                  />
                  {roster.name}
                </label>
              ))}
            </fieldset>
            <PresentationControls state={state} prefix="edit-" scope="此獎項演出" count={editingPrizeDraft.totalCount}
              overrides={editingPrizeDraft.presentation} disabled={drawLocked}
              change={presentation => setEditingPrizeDraft(current => current ? {...current, presentation} : current)} />
            <HelpTooltip text="勾選後，抽此獎項時不會排除先前已得獎的人員。" label="說明：允許全員重抽">
              <label className="check-row event-lottery-edit-repeat"><input type="checkbox" checked={editingPrizeDraft.allowRepeatWinners} onChange={(event) => setEditingPrizeDraft((current) => current ? { ...current, allowRepeatWinners: event.target.checked } : current)} />🚩 允許全員重抽(不排除已中獎者)</label>
            </HelpTooltip>
            <div className="event-lottery-quick-actions event-lottery-edit-actions">
              <button className="button button-danger" type="button" onClick={closePrizeEditor}>取消</button>
              <button className="button button-blue" type="button" onClick={savePrizeEditor}>儲存變更</button>
            </div>
          </section>
        </div>
      )}

      {showHelp && (
        <div className="event-lottery-modal-backdrop" role="presentation" onClick={() => setShowHelp(false)}>
          <section className="event-lottery-modal event-lottery-help-modal" role="dialog" aria-modal="true" aria-labelledby="event-lottery-help-title" onClick={(event) => event.stopPropagation()}>
            <div className="event-lottery-modal-header">
              <h2 id="event-lottery-help-title">📖 抽獎系統操作說明</h2>
              <button className="button button-small button-secondary" type="button" onClick={() => setShowHelp(false)} aria-label="關閉操作說明">×</button>
            </div>
            <h3>一、事前準備 (資料匯入)</h3>
            <p>1. <strong>匯入人員名單</strong>：切到「名單與參加者」分頁上傳名單（預設提供 A/B/C 三組名單）。建議直接下載 <strong>Excel 範例檔（.xlsx）</strong>，填好後原檔上傳即可，不會有 Excel 亂碼或欄位合併的問題；也可上傳 CSV，編碼會自動辨識 UTF-8／Big5／Windows-1252，也可以手動指定。</p>
            <p>2. <strong>設定獎項與圖片</strong>：切到「獎項管理」分頁手動新增獎項，或批次匯入 CSV／Excel 檔。您可以直接在獎項表格中點選名稱進行<strong>快速修改</strong>，也可以從資料夾將圖片直接<strong>拖曳</strong>進入表格的「圖片(可拖曳)」欄位。</p>
            <p>3. <strong>獎項排序</strong>：在獎項清單中，按住獎項左側的「☰」符號上下拖曳，即可調整抽獎順序；系統會自動存檔，也可以在新增時指定接在第幾項後。</p>
            <h3>二、抽獎設定與同步</h3>
            <p>1. <strong>設定前台演出</strong>：在「活動設定」選預設主題；「獎項管理」新增或編輯時可指定各獎項的演出，也可以在「抽獎控制」選好獎項後調整。未指定的欄位會沿用活動設定。全自動按一次開始，半自動在顯示「等待揭曉」後再按一次。主題選單取得焦點時可按 1–9 或快速輸入 10–12 選擇對應主題；焦點在按鈕上時，Enter／空白鍵操作該按鈕。得獎名單只抽一次；逐一是每次公布一人，分批則依每批人數公布，例如抽 3 人、每批 2 人就是 2 人 → 1 人。要分輪抽選請調整「本輪抽出人數」。</p>
            <p>2. <strong>開啟舞台</strong>：點「開啟舞台展示」，將獨立視窗移到投影幕。點舞台右上角或在舞台按 F 進入全螢幕，右上角按鈕會隱藏。回到舞台按 F 或 Esc 退出。音效在「活動設定」開關，遙控前請先點舞台背景或進入全螢幕，讓瀏覽器允許播放聲音。</p>
            <p>3. <strong>準備與揭曉</strong>：在「抽獎控制」選獎項及本輪人數，點「同步顯示於前台」只會展示獎品。確認後再開始。主題特效期間收起獎品，揭曉時獎品會輕擺後定格，方便合照。開啟系統「減少動態」時省略擺動。</p>
            <p>4. <strong>鍵盤與簡報筆</strong>：空白鍵、Enter、→ 或 PageDown 執行下一步。待機時先準備獎項，再按一次開始。←、PageUp 或 Backspace 清除舞台顯示，不會刪除紀錄。舞台未全螢幕時 Esc 也能清除。點背景不會抽獎。舞台下方的操作按鈕可在「活動設定」隱藏。</p>
            <p>5. <strong>目前在後台</strong>：看狀態列確認鍵盤焦點。後台會把抽獎快捷鍵轉送給已開啟的舞台，輸入、選單或對話框中暫停轉送。點後台空白處即可恢復。按鈕取得焦點時，空白鍵和 Enter 操作該按鈕。後台的「？」可點開說明，按 Esc 關閉提示；若沒有提示或對話框，後台的 Esc 會送出清除指令。</p>
            <h3>三、突發狀況與歷史紀錄</h3>
            <p>1. <strong>取消重抽</strong>：若有人不在現場或要捐出來重抽，請在「歷史中獎紀錄」點選<strong>顯示/關閉 取消重抽按鈕</strong>後，持續長按該名旁邊的<strong>長按取消重抽</strong>直到填滿確認。前台會顯示「感謝無私奉獻」3 秒，保留取消重抽的歷史紀錄並歸還一個獎項名額，隨後自動切換至重抽 1 人的畫面！</p>
            <p>2. <strong>重新顯示名單</strong>：若不小心切到了其他畫面，可隨時在「獎項管理」分頁的獎項表格點擊<strong>👁️</strong>（顯示名單）按鈕，前台會播放預覽並顯示該獎項的得獎名單，不會再抽一次。</p>
            <p>3. <strong>大量名單</strong>：全部揭曉後，若名單超出可見範圍，舞台會稍停再往返捲動。開啟「減少動態」時不會自動捲動。</p>
            <h3>四、系統備份與還原</h3>
            <p>1. <strong>匯出備份</strong>：下載 JSON，包含活動設定、名單、獎項與圖片、背景和得獎紀錄。換電腦前請先匯出，並妥善保管檔案。</p>
            <p>2. <strong>匯入備份</strong>：選取有效的 JSON 後會覆蓋目前資料，建議先匯出現況。</p>
            <p>3. <strong>重置系統資料</strong>：持續長按直到填滿確認會清空活動資料與設定。只想清除得獎紀錄時，請改用「抽獎控制」的「長按重置抽獎進度」。</p>
          </section>
        </div>
      )}
    </section>
  );
}
