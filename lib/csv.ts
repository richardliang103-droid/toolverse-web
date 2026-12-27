export type CsvDelimiter = "," | ";" | "\t";

// Excel 在使用者的 Windows 地區設定「清單分隔符號」不是逗號時，直接雙擊開啟
// CSV 會整列塞進同一欄——這是造成「下載下來編輯，重新打開欄位全部合併在一起」
// 最常見的原因，跟檔案內容本身無關。在檔案第一列放一個 Excel 認得的 `sep=X`
// 宣告列，可以強制 Excel 用指定分隔符號開啟，不受使用者當下的地區設定影響。
const SEP_DIRECTIVE = /^sep=([,;\t])(?:\r\n?|\n)/i;

/** 去掉 BOM，並在偵測到 `sep=X` 宣告列時一併去掉那一列，避免它被誤判成資料列；
 *  宣告的分隔符號一併回傳，讓呼叫端可以直接採用，不需要再用啟發式猜一次。 */
function stripBomAndSepDirective(text: string): { delimiter: CsvDelimiter | null; rest: string } {
  const withoutBom = text.replace(/^﻿/, "");
  const match = withoutBom.match(SEP_DIRECTIVE);
  if (!match) return { delimiter: null, rest: withoutBom };
  const char = match[1];
  const delimiter: CsvDelimiter | null = char === "," || char === ";" || char === "\t" ? char : null;
  return { delimiter, rest: withoutBom.slice(match[0].length) };
}

/** 從前幾行猜分隔符：優先採用 `sep=X` 宣告，否則從逗號、分號、Tab 取出現最穩定的一個。 */
export function detectDelimiter(text: string): CsvDelimiter {
  const { delimiter: declared, rest } = stripBomAndSepDirective(text);
  if (declared) return declared;
  // Sample logical records so quoted commas and line breaks do not vote.
  const candidates: CsvDelimiter[] = [",", ";", "\t"];
  const samples = candidates.map(() => [] as number[]);
  let counts = [0, 0, 0];
  let quoted = false;
  let fieldStart = true;
  let hasData = false;
  for (let i = 0; i <= rest.length && samples[0].length < 10; i++) {
    const c = rest[i];
    if (quoted) {
      if (c === '"') {
        if (rest[i + 1] === '"') i++;
        else quoted = false;
      }
      continue;
    }
    if (c === "\n" || c === "\r" || c === undefined) {
      if (hasData) counts.forEach((count, j) => samples[j].push(count));
      counts = [0, 0, 0];
      fieldStart = true;
      hasData = false;
      continue;
    }
    if (c === '"' && fieldStart) quoted = true;
    const index = candidates.indexOf(c as CsvDelimiter);
    fieldStart = index >= 0;
    if (fieldStart) counts[index]++;
    if (fieldStart || c.trim()) hasData = true;
  }
  let best: CsvDelimiter = ",";
  let bestScore = 0;
  samples.forEach((sample, index) => {
    const positive = sample.filter((n) => n > 0);
    if (!positive.length) return;
    const freq = new Map<number, number>();
    for (const n of positive) freq.set(n, (freq.get(n) ?? 0) + 1);
    // Rank by coverage, then consistency, then column count.
    const score = positive.length * 1000 + Math.max(...freq.values()) * 10 + Math.min(9, Math.min(...positive));
    if (score > bestScore) { bestScore = score; best = candidates[index]; }
  });
  return best;
}

/** 解析 CSV／TSV：支援引號欄位、欄內分隔符與換行、"" 跳脫、BOM、`sep=X` 宣告列。 */
export function parseDelimited(text: string, delimiter: CsvDelimiter = ",", maxCells = Infinity): string[][] {
  const { rest: source } = stripBomAndSepDirective(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quotedField = false;
  let width = 0;
  function finishRow() {
    if (row.length || field !== "" || quotedField) {
      row.push(field);
      width = Math.max(width, row.length);
      if ((rows.length + 1) * width > maxCells) throw new Error("表格補齊後超過可編輯的儲存格上限，請先拆分檔案。");
      rows.push(row);
    }
    row = [];
    field = "";
    quotedField = false;
  }
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') { field += '"'; i += 1; } else inQuotes = false;
      } else field += char;
      continue;
    }
    if (char === '"' && !field && !quotedField) { inQuotes = true; quotedField = true; continue; }
    if (char === delimiter) { row.push(field); field = ""; quotedField = false; continue; }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      finishRow();
      continue;
    }
    field += char;
  }
  finishRow();
  for (const item of rows) while (item.length < width) item.push("");
  return rows;
}

function encodeField(value: string, delimiter: CsvDelimiter): string {
  return value.includes(delimiter) || /["\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** 序列化為 CSV 文字（含 BOM 讓 Excel 以 UTF-8 開啟）。 */
export function toDelimitedText(rows: string[][], delimiter: CsvDelimiter = ","): string {
  return `﻿${rows.map((row) => row.map((field) => row.length === 1 && field === "" ? '""' : encodeField(field, delimiter)).join(delimiter)).join("\r\n")}`;
}

/** 轉 JSON：首列為欄名時輸出物件陣列，否則輸出二維陣列。 */
export function toJsonText(rows: string[][], headerRow: boolean): string {
  if (!headerRow || rows.length === 0) return JSON.stringify(rows, null, 2);
  // Reserve original labels before numbering duplicates or blank columns.
  const used = new Set<string>();
  const next = new Map<string, number>();
  const reserved = new Set(rows[0].map((name) => name.trim()).filter(Boolean));
  const headers = rows[0].map((name, index) => {
    const base = name.trim() || `欄位${index + 1}`;
    let key = base;
    let n = next.get(base) ?? 2;
    while (used.has(key) || (key !== name.trim() && reserved.has(key))) {
      key = `${base} (${n++})`;
    }
    next.set(base, n);
    used.add(key);
    return key;
  });
  const records = rows.slice(1).map((row) => Object.fromEntries(headers.map((name, index) => [name, row[index] ?? ""])));
  return JSON.stringify(records, null, 2);
}

/** 依某欄排序（數字欄用數值比較，其餘用 zh 排序）；headerRow 時首列固定。 */
export function sortRows(rows: string[][], column: number, direction: "asc" | "desc", headerRow: boolean): string[][] {
  const head = headerRow ? rows.slice(0, 1) : [];
  const body = headerRow ? rows.slice(1) : [...rows];
  const numeric = body.length > 0 && body.every((row) => row[column]?.trim() === "" || Number.isFinite(Number(row[column])));
  const collator = new Intl.Collator("zh-Hant");
  body.sort((a, b) => {
    const left = a[column] ?? "";
    const right = b[column] ?? "";
    const compared = numeric ? Number(left || 0) - Number(right || 0) : collator.compare(left, right);
    return direction === "asc" ? compared : -compared;
  });
  return [...head, ...body];
}
