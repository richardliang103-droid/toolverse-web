"use client";

import { useState } from "react";
import { buildRaffleTickets, paginateRaffleTickets, type RaffleTicket } from "@/lib/raffle";

type RaffleResult = {
  title: string;
  tickets: RaffleTicket[];
  pages: RaffleTicket[][];
  showName: boolean;
  showPhone: boolean;
};

export function RaffleTicketsTool() {
  const [title, setTitle] = useState("尾牙抽獎");
  const [startText, setStartText] = useState("1");
  const [countText, setCountText] = useState("40");
  const [showName, setShowName] = useState(true);
  const [showPhone, setShowPhone] = useState(false);
  const [result, setResult] = useState<RaffleResult | null>(null);
  const [error, setError] = useState("");

  function handleGenerate() {
    setError("");
    try {
      const start = Number(startText.trim());
      const count = Number(countText.trim());
      const tickets = buildRaffleTickets(start, count);
      setResult({
        title: title.trim() || "抽獎券",
        tickets,
        pages: paginateRaffleTickets(tickets),
        showName,
        showPhone,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "產生抽獎券時發生錯誤");
    }
  }

  const resultMeta = !result
    ? "尚未產生"
    : `${result.tickets[0].label}–${result.tickets[result.tickets.length - 1].label} · ${result.tickets.length} 張`;

  return (
    <section className="workspace raffle-workspace" aria-label="抽獎券產生器">
      <div className="panel no-print">
        <div className="panel-header">
          <h2>抽獎券設定</h2>
          <span className="panel-meta">{result ? `${result.pages.length} 頁` : "每頁 8 張"}</span>
        </div>
        <label className="field-label" htmlFor="raffle-title">活動名稱
          <input
            id="raffle-title"
            className="key-input"
            type="text"
            value={title}
            maxLength={40}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例：尾牙抽獎"
          />
        </label>
        <div className="raffle-number-fields">
          <label className="field-label" htmlFor="raffle-start">起始號碼
            <input
              id="raffle-start"
              className="key-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={99999}
              value={startText}
              onChange={(event) => setStartText(event.target.value)}
            />
          </label>
          <label className="field-label" htmlFor="raffle-count">張數
            <input
              id="raffle-count"
              className="key-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              value={countText}
              onChange={(event) => setCountText(event.target.value)}
            />
          </label>
        </div>
        <div className="raffle-field-options">
          <label className="check-row" htmlFor="raffle-show-name">
            <input id="raffle-show-name" type="checkbox" checked={showName} onChange={(event) => setShowName(event.target.checked)} />
            <span>印姓名欄</span>
          </label>
          <label className="check-row" htmlFor="raffle-show-phone">
            <input id="raffle-show-phone" type="checkbox" checked={showPhone} onChange={(event) => setShowPhone(event.target.checked)} />
            <span>印電話欄</span>
          </label>
        </div>
        <button className="button button-blue draw-button" type="button" onClick={handleGenerate}>產生抽獎券</button>
        {error && <p className="error-message" role="alert">{error}</p>}
        <p className="key-note">
          連號、存根同號，每張右側是撕下來的存根；最多 500 張（1–99999 號）。號碼自動補零到整段最大號的位數（至少 3 位），全部在本機計算。
        </p>
      </div>

      <div className="panel panel-tinted raffle-results-panel">
        <div className="panel-header">
          <h2>抽獎券預覽</h2>
          <span className="panel-meta">{resultMeta}</span>
        </div>

        {!result ? (
          <div className="result-stage">
            <div className="result-empty">
              <strong>填好號碼範圍與張數，再產生抽獎券</strong>
              每頁 8 張 A4，沿虛線剪開；左邊是抽獎聯、右邊是存根。可選擇加印姓名、電話欄位。
            </div>
          </div>
        ) : (
          <>
            <div className="print-toolbar no-print">
              <button className="button button-blue" type="button" onClick={() => window.print()}>列印／存成 PDF（A4）</button>
              <span className="print-toolbar-meta">{result.tickets.length} 張 · {result.pages.length} 頁（每頁 8 張）</span>
            </div>
            <div className="print-area">
              {result.pages.map((pageTickets, pageIndex) => (
                <div className="print-sheet print-sheet-portrait raffle-page" key={`raffle-page-${pageIndex}`}>
                  {pageTickets.map((ticket) => (
                    <article className="raffle-ticket" key={ticket.index}>
                      <div className="raffle-main">
                        <div className="raffle-ticket-head">
                          <span className="raffle-title">{result.title}</span>
                          <span className="raffle-kind">抽獎聯</span>
                        </div>
                        <div className="raffle-number">{ticket.label}</div>
                        {(result.showName || result.showPhone) && (
                          <div className="raffle-fields">
                            {result.showName && <span className="raffle-field">姓名：<i /></span>}
                            {result.showPhone && <span className="raffle-field">電話：<i /></span>}
                          </div>
                        )}
                      </div>
                      <div className="raffle-cut" aria-hidden="true">✂</div>
                      <div className="raffle-stub">
                        <span className="raffle-stub-title">{result.title}</span>
                        <strong className="raffle-stub-number">{ticket.label}</strong>
                        <span className="raffle-stub-kind">存根</span>
                      </div>
                    </article>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
