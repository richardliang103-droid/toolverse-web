"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { detectDelimiter, parseDelimited, sortRows, toDelimitedText, toJsonText, type CsvDelimiter } from "@/lib/csv";
import { decodeTextBytes, encodingLabel, type DetectedTextEncoding, type TextEncodingPreference } from "@/lib/text-encoding";

const MAX_CELLS = 2_000_000;
const MAX_VISIBLE_CELLS = 3000;
const MAX_COLUMNS = 1000;
const MAX_SIZE = 10 * 1024 * 1024;

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CsvEditorTool() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const readId = useRef(0);
  const [page, setPage] = useState(0);
  const [raw, setRaw] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [headerRow, setHeaderRow] = useState(true);
  const [delimiter, setDelimiter] = useState<CsvDelimiter>(",");
  const [sortState, setSortState] = useState<{ column: number; direction: "asc" | "desc" } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [encodingPreference, setEncodingPreference] = useState<TextEncodingPreference>("auto");
  const [detectedEncoding, setDetectedEncoding] = useState<DetectedTextEncoding | null>(null);

  function loadText(text: string) {
    setError("");
    const detected = detectDelimiter(text);
    let parsed: string[][];
    try {
      parsed = parseDelimited(text, detected, MAX_CELLS);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "無法解析表格");
      return;
    }
    if (parsed[0]?.length > MAX_COLUMNS) { setError("表格超過 1,000 欄，請先拆分檔案。"); return; }
    setPage(0);
    setCopied(false);
    if (parsed.length === 0) { setError("內容是空的，或無法解析成表格"); return; }
    setDelimiter(detected);
    setRows(parsed);
    setSortState(null);
  }

  function onInput(text: string) {
    readId.current++;
    setError("");
    setRaw(text);
    setDetectedEncoding(null);
  }

  function onPickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const id = ++readId.current;
    if (file.size > MAX_SIZE) { setError("檔案超過 10 MB 上限"); return; }
    void file.arrayBuffer().then((buffer) => {
      if (id !== readId.current) return;
      const decoded = decodeTextBytes(new Uint8Array(buffer), encodingPreference);
      setDetectedEncoding(decoded.encoding);
      setRaw("");
      loadText(decoded.text);
    }).catch(() => { if (id === readId.current) setError("無法讀取檔案，請確認編碼設定或改用 UTF-8 CSV"); });
  }

  function updateCell(rowIndex: number, colIndex: number, value: string) {
    setSortState(null);
    setRows((previous) => previous.map((row, at) => (at === rowIndex ? row.map((cell, col) => (col === colIndex ? value : cell)) : row)));
  }

  function addRow() {
    setPage(Math.floor(rows.length / pageSize));
    setRows((previous) => [...previous, previous[0]?.map(() => "") ?? [""]]);
  }

  function addColumn() {
    setPage(0);
    setRows((previous) => (previous.length === 0 ? [[""]] : previous.map((row) => [...row, ""])));
  }

  function deleteRow(index: number) {
    setRows((previous) => previous.filter((_, at) => at !== index));
  }

  function deleteColumn(index: number) {
    setSortState(null);
    setPage(0);
    setRows((previous) => previous.map((row) => row.filter((_, at) => at !== index)).filter((row) => row.length > 0));
  }

  function applySort(column: number) {
    const direction = sortState?.column === column && sortState.direction === "asc" ? "desc" : "asc";
    setPage(0);
    setSortState({ column, direction });
    setRows((previous) => sortRows(previous, column, direction, headerRow));
  }

  async function copyCsv() {
    try {
      await navigator.clipboard.writeText(toDelimitedText(rows, delimiter));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch { setError("無法複製到剪貼簿，請改用下載"); }
  }

  const columnCount = rows[0]?.length ?? 0;
  const pageSize = Math.max(1, Math.min(300, Math.floor(MAX_VISIBLE_CELLS / Math.max(1, columnCount))));
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const currentPage = Math.min(lastPage, page);
  const offset = currentPage * pageSize;
  const visibleRows = rows.slice(offset, offset + pageSize);

  return <section className="workspace csv-workspace page-shell" aria-label="CSV 編輯器">
    <div className="panel csv-panel">
      <div className="panel-header"><h2>CSV／TSV 表格</h2><span className="panel-meta">{rows.length > 0 ? `${rows.length} 列 × ${columnCount} 欄 · 分隔符 ${delimiter === "\t" ? "Tab" : delimiter}` : "不上傳、本機處理"}</span></div>
      {rows.length === 0 && (
        <>
          <label className="sr-only" htmlFor="csv-input">貼上 CSV 內容</label>
          <textarea id="csv-input" className="participant-input csv-paste" value={raw} onChange={(event) => {
            const text = event.target.value;
            onInput(text);
            if ((event.nativeEvent as InputEvent).inputType === "insertFromPaste" && text.trim()) loadText(text);
          }} placeholder={"貼上 CSV 或 TSV 內容（會自動偵測逗號、分號、Tab）…\n\n姓名,部門,分機\n小明,行銷,120\n小美,工程,241"} spellCheck={false} />
          <div className="csv-import-toolbar">
            <button className="button button-small button-secondary" type="button" disabled={!raw.trim()} onClick={() => loadText(raw)}>建立表格</button>
            <button className="button button-small button-blue" type="button" onClick={() => fileRef.current?.click()}>開啟 CSV 檔案</button>
            <label className="encoding-field" htmlFor="csv-encoding">檔案編碼
              <select id="csv-encoding" value={encodingPreference} onChange={(event) => setEncodingPreference(event.target.value as TextEncodingPreference)}>
                <option value="auto">自動辨識</option>
                <option value="utf-8">UTF-8</option>
                <option value="big5">Big5／ANSI 繁中</option>
                <option value="windows-1252">ANSI 西文</option>
              </select>
            </label>
          </div>
          <p className="key-note csv-encoding-note">自動支援 UTF-8 BOM、UTF-16 與常見 Big5／ANSI 繁中檔案。{detectedEncoding && `本次讀取：${encodingLabel(detectedEncoding)}`}</p>
          <input ref={fileRef} className="file-input" type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" onChange={onPickFile} aria-label="選擇 CSV 檔案" />
        </>
      )}
      {rows.length > 0 && (
        <>
          <div className="csv-actions">
            <label className="check-row"><input type="checkbox" checked={headerRow} onChange={(event) => { setHeaderRow(event.target.checked); setSortState(null); }} />首列是欄位名稱</label>
            <button className="button button-small button-secondary" type="button" disabled={(rows.length + 1) * columnCount > MAX_CELLS} onClick={addRow}>＋ 列</button>
            <button className="button button-small button-secondary" type="button" disabled={columnCount >= MAX_COLUMNS || (columnCount + 1) * rows.length > MAX_CELLS} onClick={addColumn}>＋ 欄</button>
            <button className="button button-small button-blue" type="button" onClick={() => downloadBlob(new Blob([toDelimitedText(rows, delimiter)], { type: "text/csv;charset=utf-8" }), "toolverse-表格.csv")}>下載 CSV</button>
            <button className="button button-small button-secondary" type="button" onClick={() => downloadBlob(new Blob([toJsonText(rows, headerRow)], { type: "application/json;charset=utf-8" }), "toolverse-表格.json")}>下載 JSON</button>
            <button className="button button-small button-secondary" type="button" onClick={copyCsv}>{copied ? "已複製 ✓" : "複製 CSV"}</button>
            <button className="button button-small button-secondary" type="button" onClick={() => { setRows([]); setRaw(""); setSortState(null); }}>關閉表格</button>
          </div>
          {lastPage > 0 && (
            <nav className="csv-actions" aria-label="表格分頁">
              <button type="button" className="button button-small button-secondary" disabled={!currentPage} onClick={() => setPage(0)}>第一頁</button>
              <button type="button" className="button button-small button-secondary" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>上一頁</button>
              <span role="status">第 {offset + 1}–{offset + visibleRows.length} 列，共 {rows.length} 列 · 匯出全部</span>
              <button type="button" className="button button-small button-secondary" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>下一頁</button>
              <button type="button" className="button button-small button-secondary" disabled={currentPage === lastPage} onClick={() => setPage(lastPage)}>最後一頁</button>
            </nav>
          )}
          <div className="csv-table-scroll">
            <table className="csv-table">
              <thead>
                <tr>
                  <th className="csv-corner" aria-hidden="true" />
                  {rows[0].map((_, colIndex) => (
                    <th key={colIndex}>
                      <span className="csv-col-tools">
                        <button className="csv-sort" type="button" title="排序" aria-label={`依第 ${colIndex + 1} 欄排序`} onClick={() => applySort(colIndex)}>
                          {sortState?.column === colIndex ? (sortState.direction === "asc" ? "▲" : "▼") : "⇅"}
                        </button>
                        <button className="gantt-row-delete" type="button" title="刪除整欄" aria-label={`刪除第 ${colIndex + 1} 欄`} onClick={() => deleteColumn(colIndex)}>✕</button>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row, at) => {
                  const rowIndex = offset + at;
                  return (
                  <tr key={rowIndex} className={headerRow && rowIndex === 0 ? "csv-header-row" : undefined}>
                    <td className="csv-row-tools">
                      <button className="gantt-row-delete" type="button" title="刪除整列" aria-label={`刪除第 ${rowIndex + 1} 列`} onClick={() => deleteRow(rowIndex)}>✕</button>
                    </td>
                    {row.map((cell, colIndex) => (
                      <td key={colIndex}>
                        <input className="csv-cell" aria-label={`第 ${rowIndex + 1} 列第 ${colIndex + 1} 欄`} value={cell} onChange={(event) => updateCell(rowIndex, colIndex, event.target.value)} />
                      </td>
                    ))}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {error && <p className="error-message" role="alert">{error}</p>}
    </div>
  </section>;
}
