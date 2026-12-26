"use client";

import { HelpTooltip } from "./help-tooltip";
import { PresentationControls } from "./presentation-controls";

import { useRef } from "react";
import { MAX_TITLE_LENGTH, totalParticipantCount, type LotteryEventState } from "@/lib/event-lottery";
import { resizeImageToDataUrl, type Notice } from "./console-shared";
import { useArmedConfirm } from "./use-armed-confirm";
import type { useRemoteSession } from "./use-remote-session";

type SettingsTabProps = {
  /** 見 prizes-tab.tsx 的說明：元件保持掛載，只是不輸出 DOM。 */
  active: boolean;
  drawLocked: boolean;
  state: LotteryEventState;
  commit: (next: LotteryEventState) => void;
  showNotice: (text: string, tone?: Notice["tone"]) => void;
  /** 大標題的草稿留在控制台：它有一個 effect 會在活動狀態變更（跨分頁同步、
   *  匯入備份）時把輸入框同步回最新標題，那個 effect 屬於控制台的生命週期。 */
  eventTitleDraft: string;
  onEventTitleDraftChange: (value: string) => void;
  onUpdateEventTitle: () => void;
  availableCount: number;
  /** useRemoteSession() 的回傳值；手機遙控面板只是把它呈現出來。 */
  remote: ReturnType<typeof useRemoteSession>;
};

export function SettingsTab({
  active, drawLocked, state, commit, showNotice,
  eventTitleDraft, onEventTitleDraftChange, onUpdateEventTitle, availableCount, remote,
}: SettingsTabProps) {
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const backgroundConfirm = useArmedConfirm();

  async function handleBackgroundImage(file: File) {
    try {
      const dataUrl = await resizeImageToDataUrl(file, 800, 0.7);
      commit({ ...state, backgroundImageDataUrl: dataUrl });
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "圖片處理失敗", "error");
    }
  }

  function handleResetBackground() {
    backgroundConfirm.confirm("reset-background", () => commit({ ...state, backgroundImageDataUrl: null }));
  }

  if (!active) return null;

  return (
      <>
      <div className="panel event-lottery-settings-panel">
        <div className="panel-header"><h2>活動設定</h2><span className="panel-meta">共 {totalParticipantCount(state.participants)} 人 · 可抽 {availableCount} 人</span></div>
        <label className="event-lottery-field" htmlFor="event-title">前台大標題
          <div className="event-lottery-title-editor">
            <input id="event-title" className="key-input" type="text" value={eventTitleDraft} maxLength={MAX_TITLE_LENGTH} onChange={(event) => onEventTitleDraftChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") onUpdateEventTitle(); }} />
            <HelpTooltip text="儲存並同步更新前台舞台上方顯示的活動大標題（留空會恢復預設標題）。" label="說明：更新前台大標題">
              <button className="button button-small button-blue" type="button" onClick={onUpdateEventTitle}>更新</button>
            </HelpTooltip>
          </div>
        </label>
        <PresentationControls state={state} commit={commit} disabled={drawLocked} />
        <div className="form-controls">
          <label className="number-field" htmlFor="animation-duration">抽獎動畫時間
            <input id="animation-duration" className="number-input" type="number" min={1} max={60} step={1} value={Math.round(state.animationDurationMs / 1000)} onChange={(event) => commit({ ...state, animationDurationMs: Math.min(60000, Math.max(1000, (Math.round(Number(event.target.value)) || 3) * 1000)) })} />
            <span className="event-lottery-field-suffix">秒</span>
          </label>
          <div className="event-lottery-sound-control">
            <span>音效開關</span>
            <label className="check-row"><input type="checkbox" checked={state.soundEnabled} onChange={(event) => commit({ ...state, soundEnabled: event.target.checked })} />開啟音效</label>
            <HelpTooltip text="在新分頁開啟獨立音效試聽室，可預先試聽各主題的抽選與揭曉音效（不會影響目前活動狀態）。" label="說明：試聽主題音效">
              <a href="/lottery-sound-studio.html" target="_blank" rel="noopener noreferrer">試聽 12 款主題音效 ↗</a>
            </HelpTooltip>
            <span className="panel-meta">若瀏覽器限制自動播放，遙控前先在舞台點背景或進全螢幕一次。</span>
          </div>
          <div className="event-lottery-sound-control">
            <span>前台抽獎按鈕</span>
            <label className="check-row"><input type="checkbox" checked={state.stageButtonVisible} onChange={(event) => commit({ ...state, stageButtonVisible: event.target.checked })} />在舞台畫面顯示</label>
            <span className="panel-meta">關閉後仍可用鍵盤、簡報筆或手機遙控操作</span>
          </div>
        </div>
        <div className="event-lottery-background-row">
          <span className="panel-meta">前台背景</span>
          <HelpTooltip text="上傳自訂舞台背景圖（會自動縮放壓縮，僅存於本機瀏覽器）。" label="說明：上傳背景圖片">
            <button className="button button-small button-secondary" type="button" onClick={() => backgroundInputRef.current?.click()}>{state.backgroundImageDataUrl ? "更換背景圖片" : "上傳背景圖片"}</button>
          </HelpTooltip>
          <HelpTooltip text="移除自訂背景圖並恢復預設深色舞台背景（需按兩次確認）。" label="說明：還原預設背景">
            <button className="button button-small button-secondary" type="button" onClick={handleResetBackground}>{backgroundConfirm.armedId === "reset-background" ? "再按一次還原預設" : "還原預設"}</button>
          </HelpTooltip>
          <input ref={backgroundInputRef} className="file-input" type="file" accept="image/*" aria-label="上傳舞台背景圖片" onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleBackgroundImage(file); event.target.value = ""; }} />
        </div>
      </div>

      {!remote.supabaseConfigured ? (
        <div className="panel event-lottery-remote-panel event-lottery-remote-panel-collapsed" aria-label="手機遙控">
          <span className="panel-meta">📱 手機遙控（選填功能，不影響本機抽獎）：尚未設定手機遙控服務</span>
        </div>
      ) : (
      <div className="panel event-lottery-remote-panel" aria-label="手機遙控">
        <div className="panel-header"><h2>手機遙控</h2><span className="panel-meta">選填功能，不影響本機抽獎</span></div>
        {!remote.session && (
          <div className="event-lottery-quick-actions">
            <HelpTooltip text="建立臨時遙控連線並產生 QR Code，供手機掃描後遠端控制舞台下一輪或揭曉。" label="說明：啟用手機遙控">
              <button className="button button-blue" type="button" onClick={remote.enable} disabled={remote.busy}>{remote.busy ? "啟用中…" : "啟用手機遙控"}</button>
            </HelpTooltip>
          </div>
        )}
        {remote.session && (
          <div className="event-lottery-remote-qr">
            {remote.qrDataUrl && !remote.paired && <img src={remote.qrDataUrl} alt="手機遙控配對 QR Code，用手機相機掃描後直接進入遙控頁" />}
            <div className="event-lottery-remote-qr-meta">
              {!remote.paired && <p>{remote.qrDataUrl ? "等待手機掃描…" : "已建立 session；控制台重新整理過就無法再顯示 QR Code，請撤銷後重新啟用"}</p>}
              {remote.paired && <p><strong>{remote.pairedStale ? "手機可能已離線" : "已配對"}</strong></p>}
              <p>Session 到期時間：{new Date(remote.session.expiresAt).toLocaleString("zh-TW", { hour12: false })}</p>
              <div className="event-lottery-quick-actions">
                <HelpTooltip text="立即中斷目前的手機配對與連線金鑰，已掃描的手機將無法再操作。" label="說明：撤銷手機遙控">
                  <button className="button button-small button-danger" type="button" onClick={remote.revoke} disabled={remote.busy}>撤銷手機遙控</button>
                </HelpTooltip>
              </div>
            </div>
          </div>
        )}
        {remote.notice && <p className={`gantt-notice gantt-notice-${remote.notice.tone}`} role={remote.notice.tone === "error" ? "alert" : "status"}>{remote.notice.text}</p>}
      </div>
      )}
      </>
  );
}
