import { expect } from "@playwright/test";
import { checkPrint } from "./audit-print";
import { auditBatch } from "./tools-audit";

auditBatch(9, {
  "raffle-tickets": {
    async run(page) {
      const generate = page.getByRole("button", { name: "產生抽獎券" });
      await page.getByLabel("起始號碼").fill("99999");
      await page.getByLabel("張數").fill("9");
      await generate.click();
      await expect(page.getByRole("alert").filter({ hasText: "99999" })).toBeVisible();
      await page.getByLabel("起始號碼").fill("98");
      await page.getByLabel("印電話欄").check();
      await generate.click();
      const labels = Array.from({ length: 9 }, (_, i) => String(98 + i).padStart(3, "0"));
      await expect(page.locator(".raffle-number")).toHaveText(labels);
      await expect(page.locator(".raffle-stub-number")).toHaveText(labels);
      await expect(page.locator(".raffle-page").first().locator(".raffle-ticket")).toHaveCount(8);
      await expect(page.locator(".raffle-field").filter({ hasText: "電話" })).toHaveCount(9);
      await checkPrint(page, 2);
    },
  },
});
