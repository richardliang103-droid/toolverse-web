import { expect, test, type Page } from "@playwright/test";
import { download, png } from "./audit-files";
import { auditBatch } from "./tools-audit";

const srt = "1\n00:00:01,000 --> 00:00:02,500\n海邊";

auditBatch(7, {
  "subtitle-editor": {
    async run(page) {
      await page.getByLabel("貼上字幕內容").fill(srt);
      await page.getByLabel("第 1 段字幕文字").fill("分享風景");
      await page.getByLabel("偏移秒數").fill("0.5");
      await page.getByRole("button", { name: "套用偏移" }).click();
      const output = (await download(page, /下載 \.vtt/)).toString();
      expect(output).toContain("WEBVTT");
      expect(output).toContain("00:00:01.500 --> 00:00:03.000");
      expect(output).toContain("分享風景");
    },
  },
  "quote-builder": {
    keys: ["toolverse:quote-builder:v1"],
    async run(page) {
      await page.getByRole("button", { name: "清空重來" }).click();
      await page.getByLabel("第 1 個品項的品名").fill("樣品");
      await page.getByLabel("第 1 個品項的數量").fill("2");
      await page.getByLabel("第 1 個品項的單價").fill("100");
      const total = page.locator(".quote-summary-total dd");
      await expect(total).toHaveText("NT$ 210");
      await page.getByRole("radio", { name: /^含稅報價/ }).check();
      await expect(total).toHaveText("NT$ 200");
      expect((await download(page, /下載 SVG/)).toString()).toContain("樣品");
    },
  },
  "screenshot-beautifier": {
    async run(page) {
      await page.getByLabel("選擇要美化的截圖").setInputFiles(await png(page));
      await page.getByRole("button", { name: "1:1", exact: true }).click();
      await page.getByLabel(/留白：/).fill("12");
      await expect(page.getByRole("img", { name: "美化後的截圖預覽" })).toBeVisible();
      const output = await download(page, /下載美化結果/);
      expect(output.readUInt32BE(16)).toBe(output.readUInt32BE(20));
      expect(output.readUInt32BE(16)).toBeGreaterThan(96);
    },
  },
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
      await expect(page.getByRole("alert")).toContainText("再按一次");
      await page.getByLabel("金額（元）").fill("600");
      await expect(result.locator("b")).toHaveText("NT$300");
      await expect(page.getByRole("button", { name: "清空重來" })).toBeVisible();
    },
  },
});

async function deferFile(page: Page, name: string, label: string, text: string, reject: boolean) {
  await page.evaluate(({ text, reject }) => {
    File.prototype.text = () => new Promise((resolve, fail) => {
      window.addEventListener("finish-file", () => {
        if (reject) fail(new Error("old"));
        else resolve(text);
      }, { once: true });
    });
  }, { text, reject });
  await page.getByLabel(label).setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
}

async function finishFile(page: Page) {
  await page.evaluate(async () => {
    window.dispatchEvent(new Event("finish-file"));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

for (const reject of [false, true]) {
  test(`字幕 · 延遲讀檔${reject ? "失敗" : "成功"}不影響新貼上的字幕`, async ({ page }) => {
    await page.goto("/tools/subtitle-editor");
    await deferFile(page, "old.srt", "選擇字幕檔", srt.replace("海邊", "舊字幕"), reject);
    await page.getByLabel("貼上字幕內容").fill(srt);
    await finishFile(page);
    await expect(page.getByLabel("第 1 段字幕文字")).toHaveValue("海邊");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test(`報價 · 延遲讀檔${reject ? "失敗" : "成功"}不影響新標題`, async ({ page }) => {
    await page.goto("/tools/quote-builder");
    await deferFile(page, "old.json", "匯入 JSON 檔", '{"title":"舊報價"}', reject);
    await page.getByLabel("報價單標題").fill("新報價");
    await finishFile(page);
    await expect(page.getByLabel("報價單標題")).toHaveValue("新報價");
    await expect(page.locator(".gantt-notice")).toHaveCount(0);
  });
}
