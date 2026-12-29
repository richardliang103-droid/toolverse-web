import { expect } from "@playwright/test";
import { checkPrint } from "./audit-print";
import { auditBatch } from "./tools-audit";

auditBatch(8, {
  "expense-splitter": {
    keys: ["toolverse:expense-splitter:v1"],
    async run(page) {
      const person = page.getByLabel("參加者名稱");
      await person.fill("選字中");
      await person.dispatchEvent("keydown", { key: "Enter", isComposing: true });
      await expect(person).toHaveValue("選字中");
      for (const name of ["甲", "乙"]) {
        await person.fill(name);
        await person.press("Enter");
      }
      await page.getByRole("button", { name: "＋ 新增支出" }).click();
      await page.getByLabel("金額（元）").fill("500");
      const result = page.locator(".split-settlement-list li");
      await expect(result.locator("strong")).toHaveText(["乙", "甲"]);
      await expect(result.locator("b")).toHaveText("NT$250");
      await page.getByRole("button", { name: "清空重來" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "再按一次" })).toBeVisible();
      await page.getByLabel("金額（元）").fill("600");
      await expect(result.locator("b")).toHaveText("NT$300");
      await expect(page.getByRole("button", { name: "清空重來" })).toBeVisible();
    },
  },
  bingo: {
    keys: ["toolverse:bingo:v1"],
    async run(page) {
      await page.getByLabel("卡片張數").fill("3");
      await page.getByRole("button", { name: "產生賓果卡" }).click();
      const cards = page.getByRole("grid");
      await expect(cards).toHaveCount(3);
      await expect(cards.first().getByRole("row")).toHaveCount(5);
      await expect(cards.first().getByRole("gridcell").nth(12)).toHaveText("免費");
      await expect(page.getByRole("gridcell")).toHaveCount(75);
      await checkPrint(page, 2);
      await page.getByRole("tab", { name: "大螢幕叫號機" }).click();
      const draw = page.getByRole("button", { name: "抽下一個" });
      await draw.click();
      await draw.click();
      const history = page.locator(".bingo-history-list li");
      await expect(history).toHaveCount(2);
      expect(new Set(await history.allTextContents()).size).toBe(2);
    },
  },
  "secret-santa": {
    keys: ["toolverse:secret-santa:v1"],
    async run(page) {
      const names = page.getByLabel(/參加者名單/);
      const generate = page.getByRole("button", { name: "產生專屬連結" });
      await names.fill("小雨\n小風");
      await generate.click();
      await expect(page.getByRole("alert").filter({ hasText: "至少需要 3 位" })).toBeVisible();
      await names.fill("小雨\n小風\n小雪");
      await generate.click();
      await expect(page.locator(".santa-link-input")).toHaveCount(3);
      const link = new URL(await page.getByLabel("小雨 的專屬連結").inputValue());
      expect(link.origin + link.pathname).toBe(page.url());
      expect(link.search).toBe("");
      expect(link.hash).toMatch(/^#gift=./);
      await page.goto(link.href);
      const recipient = page.locator(".santa-reveal-result strong");
      await expect(recipient).toHaveCount(0);
      await page.getByRole("button", { name: "點我揭曉送禮對象" }).click();
      await expect(recipient).toHaveText(/^(小風|小雪)$/);
    },
  },
  "tournament-bracket": {
    async run(page) {
      await page.getByLabel(/隊伍名單/).fill("甲隊\n乙隊\n丙隊\n丁隊");
      const generate = page.getByRole("button", { name: "產生賽程表" });
      await generate.click();
      await expect(page.getByRole("img", { name: "淘汰賽對戰圖" })).toContainText("丙隊");
      await checkPrint(page, 1, true);
      await page.getByRole("button", { name: "循環賽" }).click();
      await generate.click();
      await expect(page.locator(".rr-round")).toHaveCount(3);
      const matches = page.locator(".rr-matches li");
      await expect(matches).toHaveCount(6);
      const pairs = await matches.evaluateAll(rows => rows.map(row =>
        Array.from(row.querySelectorAll(".rr-team"), team => team.textContent).sort().join("-")));
      expect(new Set(pairs).size).toBe(6);
      await checkPrint(page, 1);
    },
  },
});
