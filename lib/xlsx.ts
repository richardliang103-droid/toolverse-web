import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

/**
 * 最小可用的 .xlsx 讀寫：只處理「一個工作表、字串／數字儲存格」。
 *
 * 為什麼不用 CSV 給 Excel：
 * - 雙擊開啟 Excel 時，Excel 靠 BOM 猜編碼；但同一檔案再放 `sep=,` 宣告列時，
 *   部分 Excel 版本會忽略 BOM，中文直接變亂碼（見 lib/csv.ts 的說明）。
 * - 沒有 `sep=,` 時，Windows 地區設定不是逗號的機器會把整列塞在同一欄。
 * - 員工編號若被 Excel 當成數字，長編號會被轉成科學記號或吃掉前導零。
 * 真正的 .xlsx 是含編碼宣告的 XML，沒有上述任何猜測，所以範本與匯出都用它。
 */

export type XlsxCell = string | number;

export type XlsxColumn = {
  /** 欄寬（Excel 字元數）。 */
  width?: number;
  /** 這欄用文字格式，避免 Excel 把員工編號等內容轉成數字或科學記號。 */
  text?: boolean;
};

export type XlsxSheet = {
  name: string;
  rows: XlsxCell[][];
  columns?: XlsxColumn[];
};

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const CONTENT_TYPES_NS = "http://schemas.openxmlformats.org/package/2006/content-types";

// 兩種 cellXfs：0 = 一般，1 = 文字格式（numFmtId 49 是 Excel 內建的 "@"）。
const STYLES_XML = `${XML_DECLARATION}<styleSheet xmlns="${MAIN_NS}">`
  + '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
  + "</styleSheet>";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function decodeXml(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (match, code: string) => {
    if (code === "amp") return "&";
    if (code === "lt") return "<";
    if (code === "gt") return ">";
    if (code === "quot") return '"';
    if (code === "apos") return "'";
    const point = code.startsWith("#x") ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
    return Number.isFinite(point) ? String.fromCodePoint(point) : match;
  });
}

/** 0-based 欄序號 → Excel 欄名（0 → A、26 → AA）。 */
export function columnLetter(index: number): string {
  let remaining = index + 1;
  let letters = "";
  while (remaining > 0) {
    const mod = (remaining - 1) % 26;
    letters = String.fromCharCode(65 + mod) + letters;
    remaining = Math.floor((remaining - 1) / 26);
  }
  return letters;
}

/** Excel 欄名 → 0-based 欄序號（A → 0、AA → 26）。 */
export function columnIndex(letters: string): number {
  let index = 0;
  for (const char of letters.toUpperCase()) {
    index = index * 26 + (char.charCodeAt(0) - 64);
  }
  return index - 1;
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\[\]:*?/\\]/g, " ").trim().slice(0, 31);
  return cleaned || "Sheet1";
}

function sheetXml(sheet: XlsxSheet): string {
  const columns = sheet.columns ?? [];
  const cols = columns.length > 0
    ? `<cols>${columns.map((column, index) => {
      const width = column.width ?? 14;
      const style = column.text ? ' style="1"' : "";
      return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"${style}/>`;
    }).join("")}</cols>`
    : "";
  const rows = sheet.rows.map((row, rowIndex) => {
    const cells = row.map((cell, colIndex) => {
      const ref = `${columnLetter(colIndex)}${rowIndex + 1}`;
      const style = columns[colIndex]?.text ? ' s="1"' : "";
      if (typeof cell === "number" && Number.isFinite(cell)) {
        return `<c r="${ref}"${style}><v>${cell}</v></c>`;
      }
      const text = cell === null || cell === undefined ? "" : String(cell);
      return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;
    }).join("");
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join("");
  return `${XML_DECLARATION}<worksheet xmlns="${MAIN_NS}">${cols}<sheetData>${rows}</sheetData></worksheet>`;
}

/** 產生一份最小可用的 .xlsx（單一工作表）。 */
export function buildXlsx(sheet: XlsxSheet): Uint8Array {
  const name = escapeXml(sanitizeSheetName(sheet.name));
  const workbook = `${XML_DECLARATION}<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">`
    + `<sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets>`
    + "</workbook>";
  const workbookRels = `${XML_DECLARATION}<Relationships xmlns="${PKG_REL_NS}">`
    + `<Relationship Id="rId1" Type="${REL_NS}/worksheet" Target="worksheets/sheet1.xml"/>`
    + `<Relationship Id="rId2" Type="${REL_NS}/styles" Target="styles.xml"/>`
    + "</Relationships>";
  const rootRels = `${XML_DECLARATION}<Relationships xmlns="${PKG_REL_NS}">`
    + `<Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/>`
    + "</Relationships>";
  const contentTypes = `${XML_DECLARATION}<Types xmlns="${CONTENT_TYPES_NS}">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + "</Types>";
  return zipSync({
    "[Content_Types].xml": strToU8(contentTypes),
    "_rels/.rels": strToU8(rootRels),
    "xl/workbook.xml": strToU8(workbook),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRels),
    "xl/styles.xml": strToU8(STYLES_XML),
    "xl/worksheets/sheet1.xml": strToU8(sheetXml(sheet)),
  });
}

/** ZIP 開頭的 .xlsx（PK\x03\x04）。 */
export function isXlsxBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

function textRuns(xml: string): string {
  let text = "";
  for (const match of xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
    text += decodeXml(match[1]);
  }
  return text;
}

function resolveFirstSheetPath(files: Record<string, Uint8Array>, read: (name: string) => string | null): string | null {
  const workbook = read("xl/workbook.xml");
  const rels = read("xl/_rels/workbook.xml.rels");
  if (workbook && rels) {
    const sheetTag = workbook.match(/<sheet\b[^>]*>/)?.[0] ?? "";
    const relationshipId = sheetTag.match(/\br:id="([^"]+)"/)?.[1];
    if (relationshipId) {
      for (const match of rels.matchAll(/<Relationship\b[^>]*>/g)) {
        const tag = match[0];
        if (!tag.includes(`Id="${relationshipId}"`)) continue;
        const target = tag.match(/\bTarget="([^"]+)"/)?.[1];
        if (!target) continue;
        const path = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
        if (files[path]) return path;
      }
    }
  }
  const fallback = Object.keys(files)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))[0];
  return fallback ?? null;
}

/** 解析 .xlsx 第一個工作表為字串二維陣列；空白欄補成空字串，欄位依 Excel 的 r 參照定位。 */
export function parseXlsx(bytes: Uint8Array): string[][] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error("不是有效的 Excel（.xlsx）檔案");
  }
  const read = (name: string): string | null => (files[name] ? strFromU8(files[name]) : null);

  const sharedStrings: string[] = [];
  const sharedXml = read("xl/sharedStrings.xml");
  if (sharedXml) {
    for (const match of sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      sharedStrings.push(textRuns(match[1]));
    }
  }

  const sheetPath = resolveFirstSheetPath(files, read);
  const sheet = sheetPath ? read(sheetPath) : null;
  if (!sheet) throw new Error("Excel 檔中找不到工作表");

  const rows: string[][] = [];
  for (const rowMatch of sheet.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const inner = rowMatch[1] ?? "";
    const row: string[] = [];
    let nextIndex = 0;
    for (const cellMatch of inner.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1] ?? "";
      const body = cellMatch[2] ?? "";
      const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1];
      const index = ref ? columnIndex(ref) : nextIndex;
      nextIndex = index + 1;
      const type = attrs.match(/\bt="([^"]+)"/)?.[1] ?? "";
      let value = "";
      if (type === "inlineStr") {
        value = textRuns(body);
      } else {
        const raw = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
        if (raw !== undefined) {
          value = type === "s" ? (sharedStrings[Number(raw)] ?? "") : decodeXml(raw);
        }
      }
      while (row.length < index) row.push("");
      row[index] = value;
    }
    rows.push(row);
  }
  while (rows.length > 0 && rows[rows.length - 1].every((cell) => cell.trim() === "")) rows.pop();
  return rows;
}
