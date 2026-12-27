import { createServer } from "node:http";
import { test, expect } from "@playwright/test";

test("窄螢幕的搜尋面板會捲動到所選項目，中文選字不會跳頁", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "搜尋工具", exact: true }).click();
  const input = page.locator("#palette-input");
  await input.press("ArrowUp");
  const selected = page.locator('.palette-option[aria-selected="true"]');
  await expect(selected).toBeInViewport();
  await expect.poll(() => page.locator("#palette-results").evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await input.fill("ＰＤＦ");
  const allowed = await input.evaluate(el => el.dispatchEvent(new KeyboardEvent("keydown", {
    key: "Enter", isComposing: true, bubbles: true, cancelable: true,
  })));
  expect(allowed).toBe(true);
  await expect(input).toBeVisible();
  await input.press("Escape");
  await expect(input).toBeHidden();
});

test("題庫尚未填完時重新整理仍保留進度，但不能開局", async ({ page }) => {
  await page.goto("/tools/live-quiz");
  await page.getByRole("button", { name: /新題/ }).click();
  const question = page.getByLabel("題目", { exact: true });
  await question.fill("還在編輯的題目");
  await page.reload();
  await expect(question).toHaveValue("還在編輯的題目");
  await page.getByRole("button", { name: "單人試玩" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "請填妥" })).toBeVisible();
});

test("禁用本機儲存仍可編輯，顯示未儲存提示", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() { throw new DOMException("Unavailable", "SecurityError"); },
    });
  });
  await page.goto("/tools/markdown-editor");
  await expect(page.getByText(/無法儲存本機草稿/)).toBeVisible();
  await page.locator("#markdown-input").fill("# 本機編輯");
  await expect(page.getByRole("heading", { name: "本機編輯" })).toBeVisible();
});

test("表格可跨頁編輯原始列，JSON 保留同名欄與最後一列", async ({ page }) => {
  await page.goto("/tools/csv-editor");
  const csv = "姓名,姓名\n" + Array.from({ length: 301 }, (_, i) => "A" + i + ",B" + i).join("\n");
  await page.getByLabel("選擇 CSV 檔案").setInputFiles({
    name: "names.csv", mimeType: "text/csv", buffer: Buffer.from(csv),
  });
  await page.getByRole("button", { name: "下一頁" }).click();
  await page.getByLabel("第 302 列第 2 欄", { exact: true }).fill("尾列");
  await page.getByRole("button", { name: "上一頁" }).click();
  await expect(page.getByLabel("第 2 列第 2 欄", { exact: true })).toHaveValue("B0");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "下載 JSON" }).click();
  const stream = await (await download).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(data).toHaveLength(301);
  expect(data[300]).toEqual({ 姓名: "A300", "姓名 (2)": "尾列" });
});

test("活動連結不進導覽快取，離線不顯示工具箱入口", async ({ page, context, browserName, request }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const route = "/tools/live-quiz?join=demo";
  await page.goto(route);
  await expect(page.getByRole("button", { name: "加入房間" })).toBeVisible();
  await expect(page.getByRole("link")).toHaveCount(0);
  expect(await page.evaluate(async () => !!(await caches.match(location.href)))).toBe(false);
  if (browserName === "webkit") {
    // WebKit's offline emulation can abort navigation before worker dispatch.
    // Serve the built worker unchanged and drop the upstream connection instead.
    const sw = await request.get("/sw.js");
    expect(sw.ok()).toBe(true);
    const script = await sw.text();
    const server = createServer((req, res) => {
      if (req.url === "/sw.js") {
        res.writeHead(200, { "Content-Type": "application/javascript" });
        res.end(script);
      } else if (req.url === "/" || req.url === "/offline") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end("<!doctype html><title>Worker host</title>");
      } else {
        req.socket.destroy();
      }
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw Error("Missing test port");
      const origin = "http://127.0.0.1:" + address.port;
      await page.goto(origin + "/");
      await page.evaluate(async () => {
        await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
      });
      await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
      await page.goto(origin + "/tools/live-quiz?join=offline", { waitUntil: "domcontentloaded" });
    } finally {
      server.close();
      server.closeAllConnections();
    }
  } else {
    await context.setOffline(true);
    await page.goto("/tools/live-quiz?join=offline", { waitUntil: "domcontentloaded" });
  }
  await expect(page.getByRole("heading", { name: "目前無法連線" })).toBeVisible();
  await expect(page.getByRole("link")).toHaveCount(0);
});
