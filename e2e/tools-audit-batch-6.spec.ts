import { expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { EVENT_LOTTERY_STORAGE_KEY } from "../lib/event-lottery";
import { encodeWavPcm16 } from "../lib/wav";
import { download, png } from "./audit-files";
import { auditBatch, expectTextContrast } from "./tools-audit";

auditBatch(6, {
  "image-converter": {
    async run(page) {
      await page.getByLabel("選擇要轉換的圖片").setInputFiles([
        await png(page), { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("bad") },
      ]);
      await page.getByLabel("輸出格式").selectOption("jpeg");
      await page.getByRole("button", { name: "轉換成 JPG" }).click();
      await expect(page.getByRole("alert")).toContainText("轉換失敗");
      const pending = page.waitForEvent("download");
      await page.getByRole("link", { name: "下載", exact: true }).click();
      const jpeg = await readFile(await (await pending).path());
      expect(jpeg.subarray(0, 3)).toEqual(Buffer.from([255, 216, 255]));
      await page.getByLabel("輸出格式").selectOption("png");
      await expect(page.getByRole("link", { name: "下載", exact: true })).toHaveCount(0);
    },
  },
  "audio-trimmer": {
    async run(page) {
      const buffer = Buffer.from(encodeWavPcm16([new Float32Array(8000)], 8000));
      await page.getByLabel("選擇剪輯音訊檔").setInputFiles({ name: "test.wav", mimeType: "audio/wav", buffer });
      await page.getByLabel("開始（秒）").fill("0.2");
      await page.getByLabel("結束（秒）").fill("0.7");
      const wav = await download(page, /^下載 WAV$/);
      expect(wav.toString("ascii", 8, 12)).toBe("WAVE");
      expect(wav.readUInt32LE(40)).toBe(wav.length - 44);
      expect(wav.readUInt32LE(40) / wav.readUInt32LE(28)).toBeCloseTo(0.5, 3);
    },
  },
  calendar: {
    async run(page) {
      await page.getByLabel("跳到指定月份").fill("2026-12");
      await page.getByRole("button", { name: "下個月" }).click();
      const month = page.getByRole("grid", { name: "2027 年 1 月" });
      await expect(month.getByRole("row")).toHaveCount(6);
      await expect(month.getByRole("gridcell")).toHaveCount(42);
      await expect(month.getByRole("gridcell", { name: /1 月 1 日，星期五，開國紀念日/ })).toBeVisible();
      await page.getByRole("button", { name: "上個月" }).click();
      await expect(page.getByLabel("跳到指定月份")).toHaveValue("2026-12");
    },
  },
  "event-lottery": {
    keys: [EVENT_LOTTERY_STORAGE_KEY, "toolverse:event-lottery:console-tab:v1"],
    async run(page, blocked) {
      await page.getByLabel("新名單群組名稱").fill("巡檢組");
      await page.getByRole("button", { name: "＋ 新增群組" }).click();
      const roster = page.getByLabel("名單群組名稱：巡檢組");
      if (blocked) {
        await expect(page.getByRole("alert")).toContainText("這次變更未套用");
        await expect(roster).toHaveCount(0);
      } else {
        await expect(roster).toHaveValue("巡檢組");
        await page.getByLabel("姓名", { exact: true }).fill("測試人員");
        await page.getByLabel("員工編號", { exact: true }).fill("A007");
        await page.getByRole("button", { name: "＋ 新增", exact: true }).click();
      }
      await page.getByRole("tab", { name: "獎項管理" }).click();
      await page.getByLabel("獎項名稱", { exact: true }).fill("禮券");
      await expect(page.getByLabel("貼上獎項 CSV 內容")).toBeVisible();
      if (blocked) return;
      await page.getByRole("button", { name: "手動新增獎項" }).click();
      await expect(page.getByLabel("獎項名稱：禮券")).toBeVisible();
      await expectTextContrast(page.locator(".event-lottery-prize-name small, .event-lottery-prize-count, .event-lottery-prize-count strong"));
      await page.getByRole("tab", { name: "抽獎控制" }).click();
      await expect(page.locator(".event-lottery-draw-hint-warning")).toContainText("禮券");
      await expectTextContrast(page.locator(".event-lottery-draw-hint-warning > :is(span, small)"));
    },
  },
});
