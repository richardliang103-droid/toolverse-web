"use client";

import { useEffect, useState } from "react";
import {
  buildEliminationBracket,
  buildRoundRobinSchedule,
  eliminationPlayedMatchCount,
  ensureTournamentTeams,
  layoutEliminationBracket,
  parseTournamentTeams,
  shuffleTeamOrder,
  type BracketEntrant,
  type BracketLayout,
  type EliminationBracket,
  type RoundRobinRound,
  type TournamentFormat,
} from "@/lib/tournament";

type EliminationResult = { format: "elimination"; bracket: EliminationBracket; layout: BracketLayout };
type RoundRobinResult = { format: "round-robin"; rounds: RoundRobinRound[]; teamCount: number };
type TournamentResult = EliminationResult | RoundRobinResult;

type EntrantLabel = { text: string; muted: boolean };

function entrantLabels(entrant: BracketEntrant): EntrantLabel {
  if (entrant.kind === "team") return { text: entrant.name, muted: false };
  if (entrant.kind === "bye") return { text: "輪空", muted: true };
  return { text: "待定", muted: true };
}

function SvgLabel({ label, x, y, fontSize, maxWidth }: { label: EntrantLabel; x: number; y: number; fontSize: number; maxWidth: number }) {
  let units = 0;
  for (const character of label.text) units += character.charCodeAt(0) > 0x2e7f ? 1 : 0.56;
  const squeezed = units * fontSize > maxWidth;
  return (
    <text
      x={x}
      y={y}
      dominantBaseline="middle"
      fontSize={fontSize}
      fontWeight={label.muted ? 500 : 700}
      fontStyle={label.muted ? "italic" : undefined}
      fill={label.muted ? "#64707f" : "#101628"}
      {...(squeezed ? { textLength: maxWidth, lengthAdjust: "spacingAndGlyphs" as const } : {})}
    >{label.text}</text>
  );
}

function EliminationSvg({ bracket, layout }: { bracket: EliminationBracket; layout: BracketLayout }) {
  const matchById = new Map(
    bracket.rounds.flatMap((round) => round.matches.map((match) => [match.id, match] as const)),
  );
  const boxWidth = layout.boxes[0]?.w ?? 190;
  const fontSize = layout.compact ? 11 : 13;
  return (
    <svg
      className="bracket-svg"
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      role="img"
      aria-label="淘汰賽對戰圖"
    >
      {layout.columns.map((column) => (
        <text
          key={column.round}
          x={column.x + boxWidth / 2}
          y={20}
          textAnchor="middle"
          fontSize={14}
          fontWeight={800}
          fill="#101628"
        >{column.label}</text>
      ))}
      {layout.connectors.map((path, index) => (
        <path key={index} d={path} fill="none" stroke="#8a94a3" strokeWidth={1.4} />
      ))}
      {layout.boxes.map((box) => {
        const match = matchById.get(box.matchId);
        if (!match) return null;
        const maxTextWidth = box.w - 42;
        return (
          <g key={box.matchId}>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={4} fill="#fff" stroke="#101628" strokeWidth={1.4} />
            <line x1={box.x} y1={box.y + box.h / 2} x2={box.x + box.w} y2={box.y + box.h / 2} stroke="#b9c1cc" strokeWidth={1} />
            <line x1={box.x + box.w - 30} y1={box.y} x2={box.x + box.w - 30} y2={box.y + box.h} stroke="#b9c1cc" strokeWidth={1} />
            <SvgLabel label={entrantLabels(match.home)} x={box.x + 8} y={box.y + box.h * 0.27} fontSize={fontSize} maxWidth={maxTextWidth} />
            <SvgLabel label={entrantLabels(match.away)} x={box.x + 8} y={box.y + box.h * 0.77} fontSize={fontSize} maxWidth={maxTextWidth} />
          </g>
        );
      })}
    </svg>
  );
}

export function TournamentBracketTool() {
  const [raw, setRaw] = useState("");
  const [format, setFormat] = useState<TournamentFormat>("elimination");
  const [title, setTitle] = useState("");
  const [result, setResult] = useState<TournamentResult | null>(null);
  const [error, setError] = useState("");

  // 淘汰賽的列印版面是橫式：只要畫面上是淘汰賽結果，就讓整頁 @page 用 A4 橫式。
  // 用動態 style 而不用 CSS named page——Chrome 在 named page 之後會多印一張空白頁，
  // 而動態 @page 對不支援 named page 的瀏覽器也有效（按鈕或 Ctrl+P 都一致）。
  const eliminationActive = result?.format === "elimination";
  useEffect(() => {
    if (!eliminationActive) return;
    const style = document.createElement("style");
    style.textContent = "@page { size: A4 landscape; margin: 0; }";
    document.head.appendChild(style);
    return () => style.remove();
  }, [eliminationActive]);

  function buildResult(teams: string[], nextFormat: TournamentFormat): TournamentResult {
    if (nextFormat === "elimination") {
      const bracket = buildEliminationBracket(teams);
      return { format: "elimination", bracket, layout: layoutEliminationBracket(bracket) };
    }
    return { format: "round-robin", rounds: buildRoundRobinSchedule(teams), teamCount: teams.length };
  }

  function changeFormat(next: TournamentFormat) {
    if (next === format) return;
    setFormat(next);
    setResult(null);
    setError("");
  }

  function handleGenerate() {
    setError("");
    try {
      const teams = ensureTournamentTeams(parseTournamentTeams(raw));
      setResult(buildResult(teams, format));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "產生賽程表時發生錯誤");
    }
  }

  function drawLots() {
    setError("");
    try {
      const teams = ensureTournamentTeams(parseTournamentTeams(raw));
      const shuffled = shuffleTeamOrder(teams);
      setRaw(shuffled.join("\n"));
      setResult(buildResult(shuffled, format));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "抽籤時發生錯誤");
    }
  }

  const resultMeta = !result
    ? "尚未產生"
    : result.format === "elimination"
      ? `${result.bracket.teamCount} 隊 · 單淘汰${result.bracket.byeCount > 0 ? ` · ${result.bracket.byeCount} 隊輪空` : ""}`
      : `${result.teamCount} 隊 · 循環賽 · ${result.rounds.length} 輪`;

  // 淘汰賽的 @page 橫式已由上面的 effect 掛好；列印按鈕直接呼叫即可。
  function printResult() {
    if (!result) return;
    window.print();
  }

  const roundRobinTotalMatches =
    result?.format === "round-robin"
      ? result.rounds.reduce((total, round) => total + round.matches.length, 0)
      : 0;

  return (
    <section className="workspace tournament-workspace" aria-label="賽程表產生器">
      <div className="panel no-print">
        <div className="panel-header">
          <h2>賽程設定</h2>
          <span className="panel-meta">{resultMeta}</span>
        </div>
        <label className="field-label" htmlFor="tournament-title">比賽名稱（選填）
          <input
            id="tournament-title"
            className="key-input"
            type="text"
            value={title}
            maxLength={80}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例：尾牙趣味競賽"
          />
        </label>
        <label className="field-label tournament-teams-label" htmlFor="tournament-teams">隊伍名單（一行一隊，2–32 隊）
          <textarea
            id="tournament-teams"
            className="participant-input participant-input-compact"
            value={raw}
            onChange={(event) => setRaw(event.target.value)}
            placeholder={"紅隊\n藍隊\n黃隊\n綠隊"}
            spellCheck={false}
          />
        </label>
        <div className="flow-mode-toggle" role="group" aria-label="賽制">
          <button
            type="button"
            className={`button button-small ${format === "elimination" ? "button-blue" : "button-secondary"}`}
            aria-pressed={format === "elimination"}
            onClick={() => changeFormat("elimination")}
          >單淘汰賽</button>
          <button
            type="button"
            className={`button button-small ${format === "round-robin" ? "button-blue" : "button-secondary"}`}
            aria-pressed={format === "round-robin"}
            onClick={() => changeFormat("round-robin")}
          >循環賽</button>
        </div>
        <div className="tournament-actions">
          <button className="button button-blue draw-button" type="button" onClick={handleGenerate}>產生賽程表</button>
          <button className="button button-secondary" type="button" onClick={drawLots}>隨機抽籤</button>
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
        <p className="key-note">
          {format === "elimination"
            ? "隊伍數不是 2、4、8、16、32 時會自動補輪空：輪空平均分散在第一輪不同場次，該隊直接晉級下一輪；隊名不可重複、最多 24 字。"
            : "每隊與其他每隊各打一場；奇數隊時每輪會有一隊輪空。隊名不可重複、最多 24 字。"}
        </p>
      </div>

      <div className="panel panel-tinted tournament-results-panel">
        <div className="panel-header">
          <h2>{result?.format === "round-robin" ? "循環賽賽程" : "淘汰賽對戰圖"}</h2>
          <span className="panel-meta">{resultMeta}</span>
        </div>

        {!result ? (
          <div className="result-stage">
            <div className="result-empty">
              <strong>貼上隊伍名單，再產生賽程表</strong>
              一行一隊（2–32 隊），選單淘汰賽或循環賽。可用「隨機抽籤」打亂順序；淘汰賽的輪空會自動補上並直接晉級。
            </div>
          </div>
        ) : (
          <>
            <div className="print-toolbar no-print">
              <button className="button button-blue" type="button" onClick={printResult}>
                {result.format === "elimination" ? "列印／存成 PDF（A4 橫式）" : "列印／存成 PDF（A4）"}
              </button>
              <button className="button button-small button-secondary" type="button" onClick={drawLots}>重新抽籤</button>
              <span className="print-toolbar-meta">
                {result.format === "elimination"
                  ? `共 ${eliminationPlayedMatchCount(result.bracket)} 場`
                  : `${result.rounds.length} 輪 · 共 ${roundRobinTotalMatches} 場`}
              </span>
            </div>

            {result.format === "elimination" ? (
              <div className="print-area print-area-landscape">
                <div className="print-sheet print-sheet-landscape bracket-sheet">
                  <header className="bracket-sheet-head">
                    <div>
                      <h2>{title.trim() || "淘汰賽賽程表"}</h2>
                      <p>
                        {result.bracket.teamCount} 隊單淘汰
                        {result.bracket.byeCount > 0 ? ` · ${result.bracket.byeCount} 隊輪空直接晉級` : ""}
                        {` · 共 ${eliminationPlayedMatchCount(result.bracket)} 場`}
                      </p>
                    </div>
                    <span>分數寫在每場右側格子</span>
                  </header>
                  <EliminationSvg bracket={result.bracket} layout={result.layout} />
                </div>
              </div>
            ) : (
              <div className="print-area">
                <div className="print-sheet print-sheet-flow bracket-sheet">
                  <header className="rr-head">
                    <h2>{title.trim() || "循環賽賽程表"}</h2>
                    <p>{result.teamCount} 隊循環賽 · {result.rounds.length} 輪 · 共 {roundRobinTotalMatches} 場 · 每對戰一次</p>
                  </header>
                  <div className="rr-rounds">
                    {result.rounds.map((round) => (
                      <section className="rr-round print-flow-block" key={round.round}>
                        <header className="rr-round-head">
                          <strong>第 {round.round} 輪</strong>
                          {round.byes.length > 0 && <span>輪空：{round.byes.join("、")}</span>}
                        </header>
                        <ul className="rr-matches">
                          {round.matches.map((match, index) => (
                            <li key={index}>
                              <span className="rr-team">{match.home}</span>
                              <span className="rr-score" aria-label="比分空白欄"><i /><i /></span>
                              <span className="rr-team rr-team-away">{match.away}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                  <footer className="rr-foot">左邊主隊對右邊客隊，比數寫在中間兩格。</footer>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
