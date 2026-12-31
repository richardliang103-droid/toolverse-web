"use client";

import { draftStorage } from "@/components/draft-storage";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BINGO_COLUMN_LETTERS,
  BINGO_FREE_LABEL,
  BINGO_MAX_CARDS,
  BINGO_WORD_PRESETS,
  bingoWordPool,
  bingoWordSourceLabel,
  buildBingoCallPool,
  drawBingoCall,
  generateBingoCards,
  paginateBingoCards,
  remainingBingoCalls,
  resolveDrawnCalls,
  type BingoCard,
  type BingoMode,
  type BingoPresetId,
} from "@/lib/bingo";

const STORAGE_KEY = "toolverse:bingo:v1";
const DEFAULT_COUNT = 12;

type StoredBingo = {
  mode: BingoMode;
  preset: BingoPresetId;
  wordsRaw: string;
  count: number;
  cards: BingoCard[];
  drawn: string[];
};

function sanitizeStoredBingo(value: unknown): StoredBingo {
  const data = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const mode: BingoMode = data.mode === "words" ? "words" : "numbers";
  const preset: BingoPresetId =
    data.preset === "weiya" || data.preset === "guonian" || data.preset === "custom" ? data.preset : "weiya";
  const countValue = Math.round(Number(data.count));
  const count = Number.isFinite(countValue) && countValue >= 1 ? Math.min(countValue, BINGO_MAX_CARDS) : DEFAULT_COUNT;

  const cards: BingoCard[] = [];
  if (Array.isArray(data.cards)) {
    for (const item of data.cards) {
      if (typeof item !== "object" || item === null) continue;
      const record = item as Record<string, unknown>;
      const cells = Array.isArray(record.cells)
        ? record.cells.filter((cell): cell is string => typeof cell === "string").map((cell) => cell.slice(0, 24))
        : [];
      if (cells.length !== 25) continue;
      cards.push({ id: `bingo-card-${cards.length + 1}`, cells });
      if (cards.length >= BINGO_MAX_CARDS) break;
    }
  }
  const drawn = Array.isArray(data.drawn)
    ? data.drawn.filter((key): key is string => typeof key === "string" && key.length > 0 && key.length <= 40).slice(0, 120)
    : [];
  return {
    mode,
    preset,
    wordsRaw: typeof data.wordsRaw === "string" ? data.wordsRaw.slice(0, 4000) : "",
    count,
    cards,
    drawn,
  };
}

export function BingoGeneratorTool() {
  const callerRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<BingoMode>("numbers");
  const [preset, setPreset] = useState<BingoPresetId>("weiya");
  const [wordsRaw, setWordsRaw] = useState("");
  const [count, setCount] = useState(DEFAULT_COUNT);
  const [cards, setCards] = useState<BingoCard[]>([]);
  const [drawnKeys, setDrawnKeys] = useState<string[]>([]);
  const [tab, setTab] = useState<"cards" | "caller">("cards");
  const [error, setError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [projector, setProjector] = useState(false);

  useEffect(() => {
    try {
      const saved = draftStorage.getItem(STORAGE_KEY);
      if (saved) {
        const data = sanitizeStoredBingo(JSON.parse(saved));
        // 還原此裝置的題庫、卡片與叫號進度需要一次性的 client hydration。
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMode(data.mode);
        setPreset(data.preset);
        setWordsRaw(data.wordsRaw);
        setCount(data.count);
        setCards(data.cards);
        setDrawnKeys(data.drawn);
      }
    } catch {
      draftStorage.removeItem(STORAGE_KEY);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    draftStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, preset, wordsRaw, count, cards, drawn: drawnKeys }));
  }, [hydrated, mode, preset, wordsRaw, count, cards, drawnKeys]);

  useEffect(() => {
    if (!projector) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setProjector(false);
    }
    function onFullscreenChange() {
      if (!document.fullscreenElement) setProjector(false);
    }
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, [projector]);

  const words = useMemo(
    () => (mode === "words" ? bingoWordPool(preset, wordsRaw) : []),
    [mode, preset, wordsRaw],
  );
  const callPool = useMemo(() => buildBingoCallPool(mode, words), [mode, words]);
  const drawnItems = useMemo(() => resolveDrawnCalls(callPool, drawnKeys), [callPool, drawnKeys]);
  const remaining = remainingBingoCalls(callPool, drawnKeys);
  const currentCall = drawnItems.length > 0 ? drawnItems[drawnItems.length - 1] : null;
  const pages = useMemo(() => paginateBingoCards(cards), [cards]);

  function resetRound() {
    setCards([]);
    setDrawnKeys([]);
    setError("");
  }

  function changeMode(next: BingoMode) {
    if (next === mode) return;
    setMode(next);
    resetRound();
  }

  function changePreset(next: BingoPresetId) {
    if (next === preset) return;
    setPreset(next);
    resetRound();
  }

  function changeWordsRaw(value: string) {
    setWordsRaw(value);
    setCards([]);
    setDrawnKeys([]);
    setError("");
  }

  function handleGenerate() {
    setError("");
    try {
      setCards(generateBingoCards(mode, words, count));
      setTab("cards");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "產生賓果卡時發生錯誤");
    }
  }

  function drawNext() {
    const item = drawBingoCall(callPool, drawnKeys);
    if (!item) return;
    setDrawnKeys((previous) => [...previous, item.key]);
  }

  function resetCaller() {
    setDrawnKeys([]);
  }

  function enterProjector() {
    if (callPool.length === 0) return;
    setProjector(true);
    const request = callerRef.current?.requestFullscreen?.();
    if (request) void request.catch(() => undefined); // 瀏覽器拒絕全螢幕時仍以全視窗覆蓋層顯示
  }

  function exitProjector() {
    setProjector(false);
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
  }

  function printCards() {
    if (cards.length === 0) return;
    window.print();
  }

  const poolSummary =
    mode === "numbers"
      ? "數字 1–75 · B／I／N／G／O"
      : `${bingoWordSourceLabel(preset)} · ${words.length} 個字詞`;

  return (
    <section className="workspace bingo-workspace" aria-label="賓果卡與叫號機">
      <div className="panel no-print">
        <div className="panel-header">
          <h2>賓果設定</h2>
          <span className="panel-meta">{poolSummary}</span>
        </div>
        <div className="flow-mode-toggle" role="group" aria-label="題庫類型">
          <button
            type="button"
            className={`button button-small ${mode === "numbers" ? "button-blue" : "button-secondary"}`}
            aria-pressed={mode === "numbers"}
            onClick={() => changeMode("numbers")}
          >數字 1–75</button>
          <button
            type="button"
            className={`button button-small ${mode === "words" ? "button-blue" : "button-secondary"}`}
            aria-pressed={mode === "words"}
            onClick={() => changeMode("words")}
          >字詞賓果</button>
        </div>
        {mode === "words" && (
          <div className="bingo-words">
            <label className="field-label" htmlFor="bingo-preset">字詞題庫
              <select
                id="bingo-preset"
                className="key-input"
                value={preset}
                onChange={(event) => changePreset(event.target.value as BingoPresetId)}
              >
                {BINGO_WORD_PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}（{item.words.length} 個詞）</option>
                ))}
                <option value="custom">自訂字詞</option>
              </select>
            </label>
            {preset === "custom" ? (
              <>
                <label className="field-label bingo-words-label" htmlFor="bingo-words">自訂字詞（至少 24 個，一行一個或用逗號、頓號分隔）
                  <textarea
                    id="bingo-words"
                    className="participant-input participant-input-compact bingo-words-input"
                    value={wordsRaw}
                    onChange={(event) => changeWordsRaw(event.target.value)}
                    placeholder={"尾牙\n紅包\n抽獎\n…"}
                    spellCheck={false}
                  />
                </label>
                <p className="key-note">
                  目前 {words.length} 個不同字詞；{words.length >= 24 ? "可以產生卡片。" : "還差 " + (24 - words.length) + " 個才夠產生卡片。"}（叫號機可先用現有字詞）
                </p>
              </>
            ) : (
              <p className="key-note">{words.length} 個題庫字詞；每張卡隨機抽 24 個排進格子，叫號池就是整個題庫。</p>
            )}
          </div>
        )}
        <div className="bingo-count-row">
          <label className="number-field" htmlFor="bingo-count">卡片張數
            <input
              id="bingo-count"
              className="number-input"
              type="number"
              min={1}
              max={BINGO_MAX_CARDS}
              value={count}
              onChange={(event) => {
                const next = Math.round(Number(event.target.value));
                setCount(Number.isFinite(next) && next >= 1 ? Math.min(next, BINGO_MAX_CARDS) : 1);
              }}
            />
          </label>
          <span className="groups-forecast">最多 {BINGO_MAX_CARDS} 張 · 每頁 2 張</span>
        </div>
        <button className="button button-blue draw-button" type="button" onClick={handleGenerate}>產生賓果卡</button>
        {error && <p className="error-message" role="alert">{error}</p>}
        <p className="key-note">
          數字題庫固定 1–75（B／I／N／G／O 各 15 個）；卡片與叫號都用 Web Crypto 安全亂數，設定與叫號進度只留在你的瀏覽器。
        </p>
      </div>

      <div className="panel panel-tinted bingo-results-panel">
        <div className="panel-header">
          <h2>{tab === "cards" ? "賓果卡預覽" : "大螢幕叫號機"}</h2>
          <span className="panel-meta">
            {tab === "cards"
              ? cards.length > 0 ? `${cards.length} 張卡` : "尚未產生"
              : `已叫 ${drawnItems.length} / ${callPool.length}`}
          </span>
        </div>

        <div className="bingo-tabs segmented-tabs no-print" role="tablist" aria-label="賓果模式">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "cards"}
            className={`button button-small ${tab === "cards" ? "button-blue" : "button-secondary"}`}
            onClick={() => setTab("cards")}
          >A4 賓果卡</button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "caller"}
            className={`button button-small ${tab === "caller" ? "button-blue" : "button-secondary"}`}
            onClick={() => setTab("caller")}
          >大螢幕叫號機</button>
        </div>

        {tab === "cards" && (
          cards.length === 0 ? (
            <div className="result-stage">
              <div className="result-empty">
                <strong>先選題庫，再產生賓果卡</strong>
                選好數字或字詞、張數，按「產生賓果卡」就能預覽 A4 卡片；每頁兩張，沿虛線剪開。
              </div>
            </div>
          ) : (
            <>
              <div className="print-toolbar no-print">
                <button className="button button-blue" type="button" onClick={printCards}>列印／存成 PDF（A4）</button>
                <span className="print-toolbar-meta">{cards.length} 張 · {pages.length} 頁（每頁 2 張）</span>
              </div>
              <div className="print-area bingo-print-area">
                {pages.map((pageCards, pageIndex) => (
                  <div className="print-sheet print-sheet-portrait bingo-page" key={`bingo-page-${pageIndex}`}>
                    {pageCards.map((card, cardIndex) => {
                      const cardNumber = String(pageIndex * 2 + cardIndex + 1).padStart(2, "0");
                      return (
                        <article className="bingo-card" key={card.id}>
                          <header className="bingo-card-head">
                            <strong>{mode === "numbers" ? "數字賓果" : preset === "custom" ? "自訂字詞賓果" : `${bingoWordSourceLabel(preset)}字詞賓果`}</strong>
                            <span>No. {cardNumber}</span>
                          </header>
                          {mode === "numbers" && (
                            <div className="bingo-letters" aria-hidden="true">
                              {BINGO_COLUMN_LETTERS.map((letter) => <span key={letter}>{letter}</span>)}
                            </div>
                          )}
                          <div className="bingo-grid" role="grid" aria-label={`第 ${pageIndex * 2 + cardIndex + 1} 張賓果卡`}>
                            {BINGO_COLUMN_LETTERS.map((_, row) => (
                              <div className="bingo-row" role="row" key={row}>
                                {card.cells.slice(row * 5, row * 5 + 5).map((cell, column) => (
                                  <span
                                    role="gridcell"
                                    className={`bingo-cell${cell === BINGO_FREE_LABEL ? " bingo-cell-free" : ""}${mode === "words" ? " bingo-cell-word" : ""}`}
                                    key={column}
                                  >{cell}</span>
                                ))}
                              </div>
                            ))}
                          </div>
                          <footer className="bingo-card-foot">連成一線就賓果！</footer>
                        </article>
                      );
                    })}
                  </div>
                ))}
              </div>
            </>
          )
        )}

        {tab === "caller" && (
          <div className={`bingo-caller${projector ? " bingo-caller-projector" : ""}`} ref={callerRef}>
            {projector && (
              <div className="bingo-caller-bar">
                <span>{callPool.length} 個 · 已叫 {drawnItems.length} · 剩餘 {remaining}</span>
                <div className="bingo-caller-bar-actions">
                  <button className="button button-small button-blue" type="button" onClick={drawNext} disabled={remaining === 0}>抽下一個</button>
                  <button className="button button-small button-secondary" type="button" onClick={exitProjector}>離開投影（Esc）</button>
                </div>
              </div>
            )}
            <div className="bingo-caller-stats">
              <span>已叫 {drawnItems.length} / {callPool.length}</span>
              <span>剩餘 {remaining}</span>
              <span>題庫：{poolSummary}</span>
            </div>
            <div className="bingo-call-stage" aria-live="polite">
              {currentCall ? (
                <>
                  <small>剛抽出</small>
                  <span key={currentCall.key} className="bingo-pulse" aria-hidden="true" />
                  <strong key={`call-${currentCall.key}`}>{currentCall.label}</strong>
                </>
              ) : (
                <p>{callPool.length === 0 ? "字詞池是空的，請先輸入字詞或切換題目。" : "準備好就按「抽下一個」"}</p>
              )}
            </div>
            {!projector && (
              <div className="result-actions bingo-caller-actions">
                <button className="button button-blue" type="button" onClick={drawNext} disabled={remaining === 0}>
                  {remaining === 0 && callPool.length > 0 ? "全部叫完" : "抽下一個"}
                </button>
                <button className="button button-secondary" type="button" onClick={enterProjector} disabled={callPool.length === 0}>全螢幕投影</button>
                <button className="button button-secondary" type="button" onClick={resetCaller} disabled={drawnItems.length === 0}>重設叫號</button>
              </div>
            )}
            {drawnItems.length > 0 && (
              <div className="bingo-history">
                <h3>已叫出的{mode === "numbers" ? "號碼" : "字詞"}（最新在上）</h3>
                <ol className="bingo-history-list">
                  {[...drawnItems].reverse().map((item) => <li key={item.key}>{item.label}</li>)}
                </ol>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
