"use client";

import { downloadBlob } from "@/lib/download";
import { toDelimitedText } from "@/lib/csv";
import { MAX_IMAGE_DATA_URL_LENGTH } from "@/lib/event-lottery";
import { buildXlsx, isXlsxBytes, parseXlsx, type XlsxCell, type XlsxColumn } from "@/lib/xlsx";
import { decodeTextBytes, type DecodedText, type TextEncodingPreference } from "@/lib/text-encoding";

/**
 * 控制台各分頁共用的小工具：CSV 範本／讀檔解碼／圖片縮圖，以及畫面提示的型別。
 * 這些原本都是 event-lottery-console.tsx 的模組層函式；分頁拆成獨立元件後，
 * 若還留在 console 裡會造成「console 匯入分頁、分頁又回頭匯入 console」的
 * 循環相依，所以集中到這個沒有任何 UI 相依的模組。
 */

/** 畫面上方的提示訊息（綠色資訊／紅色錯誤）。 */
export type Notice = { text: string; tone: "info" | "error" };

/**
 * CSV 匯入格式容易猜錯，提供範例檔案讓使用者照著填。
 *
 * 範本改為 Excel 原生 .xlsx，不再下載 CSV：CSV 交給 Excel 雙擊開啟時，Excel 靠
 * UTF-8 BOM 判斷編碼，但只要檔案同時有 `sep=,` 宣告列，部分 Excel 版本（含 Mac）
 * 會忽略 BOM，中文就變亂碼；拿掉 `sep=,` 又會讓非逗號地區設定的電腦把整列併成
 * 一欄。.xlsx 自帶編碼宣告，兩個問題都不存在，還能讓員工編號欄固定為文字格式。
 */
export const PARTICIPANT_TEMPLATE_ROWS: XlsxCell[][] = [
  ["部門", "姓名", "員工編號"],
  ["法金資訊部", "梁O強", "99999"],
];
export const PRIZE_TEMPLATE_ROWS: XlsxCell[][] = [
  ["抽獎順序", "獎項", "數量"],
  ["1", "頭獎 台積電1張", "1"],
  ["2", "二獎 歐洲機票1張", "1"],
  ["3", "參加獎 電影票", "10"],
];
/** 範本欄寬；員工編號欄（第 3 欄）用文字格式，避免 Excel 吃掉前導零或轉科學記號。 */
export const PARTICIPANT_TEMPLATE_COLUMNS: XlsxColumn[] = [{ width: 16 }, { width: 14 }, { width: 14, text: true }];
export const PRIZE_TEMPLATE_COLUMNS: XlsxColumn[] = [{ width: 10 }, { width: 24 }, { width: 8 }];

/** 下載 .xlsx（範本與各項匯出共用）。 */
export function downloadXlsx(rows: XlsxCell[][], filename: string, options: { sheetName?: string; columns?: XlsxColumn[] } = {}) {
  const bytes = buildXlsx({ name: options.sheetName ?? "Sheet1", rows, columns: options.columns });
  downloadBlob(
    new Blob([bytes as unknown as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    filename,
  );
}

/** 讀檔並解碼：.xlsx 先解析成表格再轉成 CSV 文字餵給既有 parser，其餘照舊
 *  信任 BOM，沒有 BOM 時先試 UTF-8，失敗才落回 Big5／Windows-1252 的啟發式
 *  判斷（見 lib/text-encoding.ts，跟 CSV 編輯器／隨機分組共用同一套邏輯）。 */
export async function readTableFile(file: File, preference: TextEncodingPreference): Promise<DecodedText> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.xlsx$/i.test(file.name) || isXlsxBytes(bytes)) {
    return { text: toDelimitedText(parseXlsx(bytes)), encoding: "utf-8", source: "manual" };
  }
  return decodeTextBytes(bytes, preference);
}

type DecodedUploadImage = {
  width: number;
  height: number;
  draw: (context: CanvasRenderingContext2D, width: number, height: number) => void;
  close: () => void;
};

/** 解碼上傳圖片，保留透明通道供縮圖使用。 */
async function decodeUploadImage(file: File): Promise<DecodedUploadImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (context, width, height) => context.drawImage(bitmap, 0, 0, width, height),
        close: () => bitmap.close(),
      };
    } catch {
      // Safari 與部分圖片格式不支援 createImageBitmap；退回原版的 Image 解碼流程。
    }
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("圖片解碼失敗"));
      element.src = objectUrl;
    });
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      draw: (context, width, height) => context.drawImage(image, 0, 0, width, height),
      close: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

/** 圖片上傳一律先縮圖再存進 localStorage：避免單張圖片就把容量塞爆。 */
export async function resizeImageToDataUrl(file: File, maxWidth = 800, quality = 0.7): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("請選擇圖片檔案");
  if (file.size > 15 * 1024 * 1024) throw new Error("圖片檔案過大，上限 15MB");
  const image = await decodeUploadImage(file);
  try {
    // 同時限制長邊，避免直式大圖在檢查透明度時配置過大的像素陣列。
    const scale = Math.min(1, maxWidth / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("這個瀏覽器不支援圖片處理");
    image.draw(context, canvas.width, canvas.height);

    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let format = "image/jpeg";
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 255) {
        format = "image/webp";
        break;
      }
    }

    // 不支援 WebP 編碼時，Canvas 回傳 PNG。PNG 不受品質參數影響，改縮尺寸。
    for (;;) {
      let currentQuality = quality;
      let dataUrl = canvas.toDataURL(format, currentQuality);
      while (dataUrl.length > MAX_IMAGE_DATA_URL_LENGTH && currentQuality > 0.3 && !dataUrl.startsWith("data:image/png")) {
        currentQuality = Math.max(0.3, currentQuality - 0.15);
        dataUrl = canvas.toDataURL(format, currentQuality);
      }
      if (dataUrl === "data:,") throw new Error("圖片編碼失敗");
      if (dataUrl.length <= MAX_IMAGE_DATA_URL_LENGTH) return dataUrl;
      if (Math.max(canvas.width, canvas.height) <= 256) throw new Error("圖片處理後仍太大，請換一張較小的圖片");
      canvas.width = Math.max(1, Math.floor(canvas.width * 0.8));
      canvas.height = Math.max(1, Math.floor(canvas.height * 0.8));
      image.draw(context, canvas.width, canvas.height);
    }
  } finally {
    image.close();
  }
}
