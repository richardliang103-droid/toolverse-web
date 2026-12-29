import { expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { download } from "./audit-files";
import { auditBatch } from "./tools-audit";

async function pdf(width: number) {
  const doc = await PDFDocument.create();
  doc.addPage([width, 200]);
  return { name: width + ".pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) };
}

auditBatch(3, {
  "qr-code": {
    keys: ["toolverse:qr-code:v1"],
    async run(page) {
      const preview = page.getByRole("img", { name: "QR Code 預覽" });
      await expect(preview).toBeVisible();
      const original = await preview.getAttribute("src");
      await page.getByRole("button", { name: "Wi-Fi 分享" }).click();
      await page.getByLabel(/Wi-Fi 名稱/).fill("TestNet");
      await page.getByLabel("密碼", { exact: true }).fill("sample-only");
      await expect(page.locator("#qr-text")).toHaveValue(/S:TestNet;P:sample-only/);
      await expect(preview).not.toHaveAttribute("src", original!);
      await expect(page.locator(".qr-preview")).toHaveCSS("background-color", "rgb(255, 255, 255)");
      expect((await download(page, /^下載 SVG$/)).toString()).toContain("<path");
      await page.locator("#qr-dark").fill("#ffffff");
      await expect(page.getByRole("alert").filter({ hasText: "前景應比背景深" })).toBeVisible();
    },
  },
  "countdown-timer": {
    keys: ["toolverse:countdown-timer:v1"],
    async run(page) {
      await page.getByRole("button", { name: "1 分鐘" }).click();
      const clock = page.locator(".timer-display");
      await expect(clock).toHaveText("01:00");
      await page.getByRole("button", { name: "開始" }).click();
      await expect(clock).toHaveText(/^00:5\d$/);
      await page.getByRole("button", { name: "暫停" }).click();
      await expect(page.getByRole("button", { name: "繼續" })).toBeVisible();
      await page.getByRole("button", { name: "重設" }).click();
      await expect(clock).toHaveText("01:00");
    },
  },
  "pdf-toolkit": {
    async run(page) {
      await page.getByLabel("選擇要合併的 PDF").setInputFiles([await pdf(100), await pdf(150)]);
      await page.getByRole("button", { name: "往上移" }).last().click();
      const merged = await PDFDocument.load(await download(page, /合併並下載/));
      expect(merged.getPages().map(p => p.getWidth())).toEqual([150, 100]);
      await expect(page.getByRole("status")).toContainText("共 2 頁");
    },
  },
  "text-cleaner": {
    keys: ["toolverse:text-cleaner:v1"],
    async run(page) {
      await page.getByLabel("要清理的文字").fill("  ＡＢＣ \nＡＢＣ\n\n 台灣 ");
      for (const name of ["全形轉半形", "移除空白行", "移除重複行"]) await page.getByLabel(name).check();
      await expect(page.getByLabel("清理後的文字")).toHaveValue("ABC\n台灣");
      expect((await download(page, /下載 \.txt/)).toString().trim()).toBe("ABC\n台灣");
    },
  },
});
