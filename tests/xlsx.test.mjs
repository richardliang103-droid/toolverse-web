import assert from "node:assert/strict";
import test from "node:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { buildXlsx, columnIndex, columnLetter, isXlsxBytes, parseXlsx } from "../lib/xlsx.ts";
import { parseParticipantsCsv } from "../lib/event-lottery.ts";

function zipText(files) {
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
}

/** 模擬 Excel 自己存出來的檔案：sharedStrings + 數字欄 + 跳格欄（r 參照有空缺）。 */
function excelLikeXlsx() {
  return zipText({
    "[Content_Types].xml": '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    "xl/workbook.xml": '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="人員名單" sheetId="1" r:id="rId7"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="4" uniqueCount="4">'
      + "<si><t>部門</t></si>"
      + "<si><r><t>法金</t></r><r><t>資訊部</t></r></si>"
      + "<si><t>姓名</t></si>"
      + "<si><t xml:space=\"preserve\">梁O強 &amp; 同仁</t></si>"
      + "</sst>",
    "xl/worksheets/sheet1.xml": '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
      + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>2</v></c><c r="C1" t="inlineStr"><is><t>員工編號</t></is></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>99999</v></c></row>'
      + '<row r="3"><c r="B3" t="inlineStr"><is><t>只有姓名</t></is></c></row>'
      + "</sheetData></worksheet>",
  });
}

test("xlsx：欄位字母與序號互轉", () => {
  assert.equal(columnLetter(0), "A");
  assert.equal(columnLetter(25), "Z");
  assert.equal(columnLetter(26), "AA");
  assert.equal(columnLetter(701), "ZZ");
  assert.equal(columnLetter(702), "AAA");
  for (const index of [0, 1, 25, 26, 27, 51, 52, 701, 702, 1000]) {
    assert.equal(columnIndex(columnLetter(index)), index);
  }
});

test("xlsx：buildXlsx → parseXlsx 往返保留中文、逗號、換行、引號、空欄與數字", () => {
  const rows = [
    ["部門", "姓名", "員工編號"],
    ["法金資訊部", "梁O強", "00123"],
    ["含,逗號", "換\n行", '有"引號"與 & < >'],
    ["", "只有姓名", ""],
  ];
  const bytes = buildXlsx({
    name: "人員名單",
    rows,
    columns: [{ width: 16 }, { width: 14 }, { width: 14, text: true }],
  });
  assert.ok(bytes instanceof Uint8Array);
  assert.ok(isXlsxBytes(bytes));
  assert.deepEqual(parseXlsx(bytes), rows);
});

test("xlsx：產出的封裝以 Excel 原生結構存員工編號欄的文字格式與欄寬", () => {
  const bytes = buildXlsx({
    name: "人員名單",
    rows: [["部門", "姓名", "員工編號"], ["法金資訊部", "梁O強", "00123"]],
    columns: [{ width: 16 }, { width: 14 }, { width: 14, text: true }],
  });
  const files = unzipSync(bytes);
  for (const required of ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml"]) {
    assert.ok(files[required], `缺少 ${required}`);
  }
  const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
  assert.match(sheet, /<col min="3" max="3" width="14" customWidth="1" style="1"\/>/);
  assert.match(sheet, /<c r="C2" s="1" t="inlineStr"><is><t xml:space="preserve">00123<\/t><\/is><\/c>/);
  const workbook = strFromU8(files["xl/workbook.xml"]);
  assert.match(workbook, /<sheet name="人員名單" sheetId="1" r:id="rId1"\/>/);
  // 樣式表要含 numFmtId="49"（Excel 內建文字格式），否則 Excel 仍會把 00123 變成 123。
  assert.match(strFromU8(files["xl/styles.xml"]), /<xf numFmtId="49" [^>]*applyNumberFormat="1"\/>/);
});

test("xlsx：解析 Excel 自己存的檔案（sharedStrings、多段 rich text、跳格與數字欄）", () => {
  const rows = parseXlsx(excelLikeXlsx());
  assert.deepEqual(rows, [
    ["部門", "姓名", "員工編號"],
    ["法金資訊部", "梁O強 & 同仁", "99999"],
    ["", "只有姓名"],
  ]);
});

test("xlsx：範本轉出的 CSV 文字能直接被現有參加者 CSV parser 讀回", () => {
  const rows = [["部門", "姓名", "員工編號"], ["法金資訊部", "梁O強", "00123"]];
  const csvText = "\uFEFF" + rows.map((row) => row.join(",")).join("\r\n");
  const { rows: participants } = parseParticipantsCsv(csvText);
  assert.deepEqual(participants, [{ name: "梁O強", employeeId: "00123", department: "法金資訊部" }]);
});

test("xlsx：非 zip 位元組與壞檔丟出清楚錯誤，不被當成 xlsx 硬解", () => {
  assert.equal(isXlsxBytes(strToU8("部門,姓名,員工編號")), false);
  assert.throws(() => parseXlsx(strToU8("部門,姓名,員工編號")), /不是有效的 Excel/);
});
