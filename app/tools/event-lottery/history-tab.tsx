"use client";

import { useMemo, useState } from "react";
import { disqualifyWinner, formatLotteryTimestamp, winnersToRows, type LotteryEventState } from "@/lib/event-lottery";
import { downloadXlsx, type Notice } from "./console-shared";
import { HelpTooltip } from "./help-tooltip";
import type { EventLotterySyncMessage } from "./sync";
import { useArmedConfirm } from "./use-armed-confirm";

type HistoryTabProps = {
  /** 見 prizes-tab.tsx 的說明：元件保持掛載、只是不輸出 DOM，
   *  這樣「顯示/關閉 取消重抽按鈕」的開關狀態切分頁後不會被重置。 */
  active: boolean;
  state: LotteryEventState;
  commit: (next: LotteryEventState, message?: EventLotterySyncMessage) => void;
  showNotice: (text: string, tone?: Notice["tone"]) => void;
};

export function HistoryTab({ active, state, commit, showNotice }: HistoryTabProps) {
  const [showDisqualify, setShowDisqualify] = useState(false);
  const winnerConfirm = useArmedConfirm();

  const prizeNameById = useMemo(() => new Map(state.prizes.map((prize) => [prize.id, prize.name])), [state.prizes]);
  const sortedWinners = useMemo(() => [...state.winners].sort((a, b) => b.drawnAt.localeCompare(a.drawnAt)), [state.winners]);

  function handleDisqualify(winnerId: string) {
    winnerConfirm.confirm(winnerId, () => {
      try {
        commit(disqualifyWinner(state, winnerId), { type: "DISQUALIFY_WINNER", winnerId });
      } catch (error) {
        showNotice(error instanceof Error ? error.message : "操作失敗", "error");
      }
    });
  }

  function handleExportWinnersCsv() {
    downloadXlsx(winnersToRows(state), `歷史中獎名單_${Date.now()}.xlsx`, {
      sheetName: "歷史中獎名單",
      columns: [{ width: 20 }, { width: 22 }, { width: 14 }, { width: 12 }, { width: 14, text: true }, { width: 12 }],
    });
  }

  if (!active) return null;

  return (
      <section id="event-lottery-history" className="panel" aria-label="得獎紀錄">
      <div className="panel-header"><h2>歷史中獎紀錄</h2><span className="panel-meta">共 {state.winners.length} 筆</span></div>
      <div className="event-lottery-quick-actions">
        <HelpTooltip text="開啟後可對個別得獎者執行「取消重抽」，舞台會顯示感謝畫面 3 秒並歸還 1 個名額以供重抽。" label="說明：顯示/關閉 取消重抽按鈕">
          <button className="button button-small button-secondary" type="button" onClick={() => setShowDisqualify((current) => !current)}>顯示/關閉 取消重抽按鈕</button>
        </HelpTooltip>
        <HelpTooltip text="將目前所有歷史中獎紀錄（含時間、獎項、姓名、員工編號與狀態）匯出為 .xlsx 檔。" label="說明：匯出 Excel (.xlsx)">
          <button className="button button-small button-secondary" type="button" onClick={handleExportWinnersCsv} disabled={state.winners.length === 0}>匯出 Excel (.xlsx)</button>
        </HelpTooltip>
      </div>
      {sortedWinners.length === 0
        ? <p className="result-empty"><strong>還沒有得獎紀錄</strong>到「抽獎控制」開始第一輪抽選。</p>
        : <div className="csv-table-scroll"><table className="csv-table event-lottery-table">
            <thead><tr><th>抽取時間</th><th>獎項</th><th>部門</th><th>姓名</th><th>員工編號</th><th>狀態</th><th></th></tr></thead>
            <tbody>
              {sortedWinners.map((winner) => (
                <tr key={winner.id} className={winner.disqualified ? "event-lottery-row-disqualified" : undefined}>
                  <td>{formatLotteryTimestamp(winner.drawnAt)}</td>
                  <td>{prizeNameById.get(winner.prizeId) ?? "（已刪除的獎項）"}</td>
                  <td>{winner.department}</td>
                  <td>{winner.participantName}</td>
                  <td>{winner.employeeId}</td>
                  <td>{winner.disqualified ? "已取消重抽" : "得獎"}</td>
                  <td>{showDisqualify && !winner.disqualified && (
                    <HelpTooltip text="將此得獎者標記為已取消重抽（需按兩次確認），舞台會顯示感謝畫面 3 秒並歸還 1 個名額。" label={`說明：取消重抽「${winner.participantName}」`}>
                      <button className="button button-small button-danger" type="button" onClick={() => handleDisqualify(winner.id)}>{winnerConfirm.armedId === winner.id ? "確定？" : "取消重抽"}</button>
                    </HelpTooltip>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table></div>}
      </section>
  );
}
