import { expect, test } from "@playwright/test";
import { ROSTERS_STORAGE_KEY } from "../lib/rosters";
import { auditBatch, expectTextContrast } from "./tools-audit";

auditBatch(1, {
  lottery: {
    keys: ["toolverse:lottery:v1", ROSTERS_STORAGE_KEY],
    async run(page) {
      const draw = page.getByRole("button", { name: "開始抽選" });
      await draw.click();
      await expect(page.getByRole("alert").filter({ hasText: "參加者" })).toBeVisible();
      await page.getByLabel("參加者名單，一行一位").fill("小青\n小青");
      await draw.click();
      await expect(page.locator(".history li")).toHaveText("小青");
      await expect(page.getByText("共 1 人 · 可抽 0 人")).toBeVisible();
    },
  },
  "background-remover": {
    async run(page) {
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: /把圖片拖到這裡/ }).press("Enter");
      await (await chooser).setFiles({ name: "wrong.txt", mimeType: "text/plain", buffer: Buffer.from("test") });
      await expect(page.getByRole("alert").filter({ hasText: "只支援" })).toBeVisible();
      await page.getByRole("button", { name: "remove.bg API" }).click();
      await expect(page.getByLabel("remove.bg API 金鑰")).toHaveValue("");
      await expect(page.locator(".privacy-badge.uploads")).toContainText("會上傳");
    },
  },
  "ai-flowchart": {
    async run(page) {
      await page.getByLabel("流程需求").fill("送出申請後交由主管審核，再歸檔");
      await page.getByRole("button", { name: "OpenAI" }).click();
      await page.getByRole("button", { name: /用 AI 產生/ }).click();
      await expect(page.getByRole("alert").filter({ hasText: "OpenAI API 金鑰" })).toBeVisible();
      await page.getByRole("button", { name: "先看範例" }).click();
      const svg = page.locator(".flowchart-canvas svg");
      await expect(svg).toBeVisible();
      await expect(svg).toContainText("主管審核");
      await expect(svg.locator("foreignObject")).toHaveCount(0);
      await expectTextContrast(page.locator(".validation-card > span"));
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    },
  },
  gantt: {
    keys: ["toolverse:gantt:v1"],
    async run(page) {
      await expect(page.getByRole("textbox", { name: "群組名稱" }).first()).toBeVisible();
      await page.getByRole("button", { name: /新增任務/ }).click();
      await page.locator("#gantt-edit-name").fill("驗收里程碑");
      const close = page.getByRole("button", { name: "關閉編輯" });
      await close.hover();
      await expectTextContrast(close);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("gridcell", { name: "驗收里程碑" })).toBeVisible();
      await expectTextContrast(page.locator(".gantt-row-selected .gantt-cell-dim:visible"));
    },
  },
});

test("lottery · 舊名單還原後若只能讀取，仍保留原始備份", async ({ page }) => {
  const legacy = "hermes-tools:lottery:v1";
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ raw: "甲\n乙" }));
    Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  }, legacy);
  await page.goto("/tools/lottery");
  await expect(page.getByLabel("參加者名單，一行一位")).toHaveValue("甲\n乙");
  await page.getByRole("button", { name: "＋ 存目前名單" }).click();
  await expect(page.getByText("共 2 人 · 可抽 2 人")).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), legacy)).toContain("甲");
});
