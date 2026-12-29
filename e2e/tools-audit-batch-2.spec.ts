import { expect } from "@playwright/test";
import { ROSTERS_STORAGE_KEY } from "../lib/rosters";
import { download, png } from "./audit-files";
import { auditBatch, expectTextContrast } from "./tools-audit";

auditBatch(2, {
  "equity-chart": {
    keys: ["toolverse:equity-chart:v1"],
    async run(page) {
      await page.getByRole("textbox", { name: "名稱", exact: true }).first().fill("北極星");
      await page.getByRole("textbox", { name: "名稱", exact: true }).nth(1).focus();
      const chart = page.getByRole("group", { name: /股權架構圖$/ });
      await chart.getByRole("button", { name: "北極星" }).press("Enter");
      await expect(page.locator("tr.gantt-row-selected input").first()).toHaveValue("北極星");
      const svg = (await download(page, /^下載 SVG$/)).toString();
      expect(svg).toContain("北極星");
      expect(svg).not.toMatch(/tabindex=|role="button"/i);
    },
  },
  "operations-chart": {
    keys: ["toolverse:operations-chart:v1"],
    async run(page) {
      await page.getByRole("button", { name: "＋ 上游供應商" }).click();
      await page.locator('input[value="新供應商"]').fill("甲方供應");
      await expect(page.locator("svg text").filter({ hasText: "甲方供應" })).toBeVisible();
      const data = JSON.parse((await download(page, /下載備份 JSON/)).toString());
      expect(data.parties).toContainEqual(expect.objectContaining({ name: "甲方供應", side: "upstream" }));
    },
  },
  "random-groups": {
    keys: ["toolverse:groups:v1", ROSTERS_STORAGE_KEY],
    async run(page) {
      await page.getByLabel("參加者名單，一行一位").fill("甲\n乙\n丙\n丁");
      await page.getByRole("button", { name: /開始分組/ }).click();
      const groups = page.locator(".group-card");
      await expect(groups).toHaveCount(2);
      const members = groups.first().locator("li");
      await expect(members).toHaveCount(2);
      const locked = await members.allTextContents();
      await page.getByRole("button", { name: "鎖定第 1 組" }).click();
      await page.getByRole("button", { name: "重新分組" }).first().click();
      await expect(members).toHaveText(locked);
      await expect(groups.last().locator("li")).toHaveCount(2);
    },
  },
  "image-compressor": {
    keys: ["toolverse:image-compressor:v1"],
    async run(page) {
      await page.getByLabel("選擇要壓縮的圖片").setInputFiles(await png(page));
      await page.getByLabel("輸出格式").selectOption("webp");
      await page.getByRole("button", { name: "開始壓縮" }).click();
      await expect(page.getByText("1/1 完成")).toBeVisible();
      await expectTextContrast(page.locator(".compressor-item-done .compressor-item-info b"));
      expect((await download(page, /^下載$/)).toString("ascii", 8, 12)).toBe("WEBP");
    },
  },
});
