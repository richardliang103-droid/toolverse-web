import { expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { encodeWavPcm16 } from "../lib/wav";
import { download, png } from "./audit-files";
import { auditBatch } from "./tools-audit";

auditBatch(6, {
  "image-converter": {
    async run(page) {
      await page.getByLabel("選擇要轉換的圖片").setInputFiles([
        await png(page), { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("bad") },
      ]);
      await page.getByLabel("輸出格式").selectOption("jpeg");
      await page.getByRole("button", { name: "轉換成 JPG" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "轉換失敗" })).toBeVisible();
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
    keys: ["toolverse:calendar:skin", "toolverse:calendar:memos"],
    async run(page) {
      await page.getByLabel("跳到指定月份").fill("2026-12");
      await page.getByRole("button", { name: "下個月" }).click();
      const month = page.getByRole("grid", { name: "2027 年 1 月" });
      await expect(month.getByRole("row")).toHaveCount(6);
      await expect(month.getByRole("gridcell")).toHaveCount(42);
      await month.getByRole("gridcell", { name: /1 月 1 日.*開國紀念日/ }).click();
      await page.getByRole("button", { name: "星夜" }).click();
      await expect(page.getByRole("button", { name: "星夜" })).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: "新增當日備忘" }).click();
      await page.getByLabel("事項", { exact: true }).fill("元旦聚會");
      await page.getByRole("button", { name: "加入備忘" }).click();
      await expect(page.getByRole("button", { name: "刪除備忘 元旦聚會" })).toBeVisible();
      await page.getByRole("button", { name: "週曆", exact: true }).click();
      await expect(month.getByRole("row")).toHaveCount(1);
      await expect(month.getByRole("gridcell")).toHaveCount(7);
      await page.getByRole("button", { name: "月曆", exact: true }).click();
      await page.getByRole("button", { name: "上個月" }).click();
      await expect(page.getByLabel("跳到指定月份")).toHaveValue("2026-12");
    },
  },
  "live-quiz": {
    keys: ["toolverse:quiz:draft:1"],
    async run(page) {
      await page.getByLabel("計分模式").selectOption("fixed");
      await page.getByLabel("題目", { exact: true }).fill("哪個選項是本機測試答案？");
      await page.getByLabel("選項 A", { exact: true }).fill("本機答案");
      await page.getByLabel("A 設為正解").check();
      await page.getByRole("button", { name: "單人試玩" }).click();
      await page.getByRole("button", { name: /本機答案/ }).click();
      await expect(page.getByRole("heading", { name: /答對了.*1000 分/ })).toBeVisible();
      await page.getByRole("button", { name: /下一題/ }).click();
      await expect(page.locator(".lq-question")).not.toHaveText("哪個選項是本機測試答案？");
      await expect(page.locator(".lq-answer").first()).toBeEnabled();
    },
  },
});
