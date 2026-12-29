import { expect, test } from "@playwright/test";
import { download } from "./audit-files";
import { auditBatch } from "./tools-audit";

function csv(text: string) {
  return { name: "sample.csv", mimeType: "text/csv", buffer: Buffer.from(text) };
}

auditBatch(5, {
  "text-compare": {
    async run(page) {
      await page.getByLabel("原始版本").fill("abc");
      await page.getByLabel("新版本").fill("axc");
      await expect(page.getByRole("table", { name: "並排差異" })).toContainText("axc");
      await page.getByRole("button", { name: "逐字" }).click();
      await expect(page.locator(".diff-mark-remove")).toHaveText("b");
      await expect(page.locator(".diff-mark-add")).toHaveText("x");
    },
  },
  "document-to-markdown": {
    async run(page) {
      const input = page.getByLabel("選擇要轉換的文件");
      await input.setInputFiles({ name: "bad.txt", mimeType: "text/plain", buffer: Buffer.from("bad") });
      await expect(page.getByRole("alert").filter({ hasText: "不支援" })).toBeVisible();
      await input.setInputFiles(csv("城市,數量\n桃園,42"));
      const output = page.getByLabel("Markdown 結果");
      await expect(output).toHaveValue(/桃園.*42/, { timeout: 10000 });
      await output.fill("# 校訂稿");
      expect((await download(page, /下載 Markdown/)).toString()).toBe("# 校訂稿");
    },
  },
  "markdown-editor": {
    keys: ["toolverse:markdown-editor:v1"],
    async run(page, blocked) {
      if (blocked) await expect(page.getByRole("alert").filter({ hasText: "無法儲存本機草稿" })).toBeVisible();
      const editor = page.getByLabel("Markdown 內容");
      await editor.fill("# 巡檢草稿\n\n**標記**");
      await expect(page.getByRole("heading", { name: "巡檢草稿" })).toBeVisible();
      await expect(page.locator(".markdown-preview strong")).toHaveText("標記");
      await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async () => { throw new DOMException("Denied", "NotAllowedError"); } },
      }));
      await page.getByRole("button", { name: "複製 HTML" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "無法複製 HTML" })).toBeVisible();
      expect((await download(page, /下載 \.md/)).toString()).toBe(await editor.inputValue());
    },
  },
  "csv-editor": {
    async run(page) {
      await page.getByLabel("貼上 CSV 內容").fill("姓名,姓名,分數\n乙,B,10\n甲,A,2");
      await page.getByRole("button", { name: "建立表格" }).click();
      await page.getByLabel("依第 3 欄排序").click();
      await expect(page.getByLabel("第 2 列第 1 欄")).toHaveValue("甲");
      await page.getByLabel("第 2 列第 2 欄").fill("A1");
      const rows = JSON.parse((await download(page, /下載 JSON/)).toString());
      expect(rows).toEqual([{ 姓名: "甲", "姓名 (2)": "A1", 分數: "2" }, { 姓名: "乙", "姓名 (2)": "B", 分數: "10" }]);
    },
  },
});

test("Markdown · 清空後重載仍維持空白", async ({ page }) => {
  await page.goto("/tools/markdown-editor");
  await page.getByRole("button", { name: "清空" }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("toolverse:markdown-editor:v1"))).toBe("");
  await page.reload();
  await expect(page.getByLabel("Markdown 內容")).toHaveValue("");
});

for (const fail of [true, false]) {
  test(`CSV · 遲到的舊檔${fail ? "錯誤" : "內容"}不影響新貼上的表格`, async ({ page }) => {
    await page.goto("/tools/csv-editor");
    await page.evaluate(reject => {
      File.prototype.arrayBuffer = () => new Promise((resolve, failRead) => {
        window.addEventListener("finish-read", () => {
          if (reject) failRead(new Error("old"));
          else resolve(new TextEncoder().encode("舊檔,old").buffer);
        }, { once: true });
      });
    }, fail);
    await page.getByLabel("選擇 CSV 檔案").setInputFiles(csv("舊檔,old"));
    await page.getByLabel("貼上 CSV 內容").fill("新表格,new");
    await page.getByRole("button", { name: "建立表格" }).click();
    await page.evaluate(async () => {
      window.dispatchEvent(new Event("finish-read"));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await expect(page.getByLabel("第 1 列第 1 欄")).toHaveValue("新表格");
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  });
}

test("文件轉 Markdown · 同檔名的兩次轉換只顯示第二份結果", async ({ page }) => {
  await page.goto("/tools/document-to-markdown");
  await page.evaluate(() => {
    const send = Worker.prototype.postMessage;
    const pending: (() => void)[] = [];
    Worker.prototype.postMessage = function (data, options) {
      const settings = Array.isArray(options) ? { transfer: options } : options;
      pending.push(() => send.call(this, data, settings));
      document.body.dataset.queued = String(pending.length);
      if (pending.length === 2) pending.forEach(post => post());
    };
  });
  const input = page.getByLabel("選擇要轉換的文件");
  await input.setInputFiles(csv("城市,數量\n台中,1"));
  await expect(page.locator("body")).toHaveAttribute("data-queued", "1");
  await input.setInputFiles(csv("城市,數量\n台南,2"));
  await expect(page.getByLabel("Markdown 結果")).toHaveValue(/台南/, { timeout: 10000 });
});
