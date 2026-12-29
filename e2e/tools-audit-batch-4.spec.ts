import { expect, test } from "@playwright/test";
import { crc32 } from "node:zlib";
import { unzipSync } from "fflate";
import { download, png } from "./audit-files";
import { auditBatch } from "./tools-audit";

const broken = { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("bad") };

function addComment(image: Buffer) {
  // 在 PNG 的 IHDR 後插入帶校驗值的文字註記，清除後應逐位元組還原。
  const text = Buffer.from("tEXtComment\0private-note");
  const chunk = Buffer.alloc(text.length + 8);
  chunk.writeUInt32BE(text.length - 4);
  text.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(text), text.length + 4);
  return Buffer.concat([image.subarray(0, 33), chunk, image.subarray(33)]);
}

auditBatch(4, {
  "exif-cleaner": {
    async run(page) {
      const image = await png(page);
      await page.getByLabel("選擇要清除隱私資訊的照片").setInputFiles([
        broken, { ...image, buffer: addComment(image.buffer) },
      ]);
      await expect(page.getByRole("alert").filter({ hasText: "JPG" })).toBeVisible();
      await expect(page.getByText(/移除了 文字註記/)).toBeVisible();
      expect(await download(page, /^下載$/)).toEqual(image.buffer);
    },
  },
  "chinese-converter": {
    keys: ["toolverse:chinese-converter:v1"],
    async run(page) {
      const source = page.getByLabel("要轉換的文字");
      const output = page.getByLabel("轉換後的文字");
      await source.fill("软件");
      await expect(output).toHaveValue("軟體");
      await page.getByRole("button", { name: /交換/ }).click();
      await expect(source).toHaveValue("軟體");
      await expect(output).toHaveValue("软件");
    },
  },
  "favicon-generator": {
    keys: ["toolverse:favicon-generator:v1"],
    async run(page) {
      const preview = page.getByRole("img", { name: "512px 預覽" });
      await expect(preview).toBeVisible();
      const initial = await preview.getAttribute("src");
      await page.getByLabel(/文字或 emoji/).fill("星");
      await page.getByRole("button", { name: "方形" }).click();
      await expect(preview).not.toHaveAttribute("src", initial!);
      const files = unzipSync(await download(page, /下載全套 ZIP/));
      expect(Object.values(files).map(bytes => Buffer.from(bytes).readUInt32BE(16)).sort((a, b) => a - b))
        .toEqual([16, 32, 48, 180, 192, 512]);
    },
  },
  "image-crop": {
    async run(page) {
      await page.getByLabel("選擇要裁切的圖片").setInputFiles(await png(page));
      await page.getByRole("button", { name: "1:1", exact: true }).click();
      const output = await download(page, /下載裁切結果/);
      expect(output.readUInt32BE(16)).toBe(output.readUInt32BE(20));
      expect(output.readUInt32BE(16)).toBeGreaterThan(0);
      expect(output.readUInt32BE(16)).toBeLessThanOrEqual(64);
    },
  },
});

test("圖片壓縮 · 個別檔案解碼失敗可被讀屏軟體辨識", async ({ page }) => {
  await page.goto("/tools/image-compressor");
  await page.getByLabel("選擇要壓縮的圖片").setInputFiles(broken);
  await page.getByRole("button", { name: "開始壓縮" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /無法解碼|壓縮失敗/ })).toBeVisible();
});
