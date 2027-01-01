import { createServer } from "node:http";
import { test, expect } from "@playwright/test";

test("從工具頁加入書籤可取得各尺寸圖示與主畫面圖示", async ({ page, request }) => {
  await page.goto("/tools/qr-code");
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute("sizes", "any");
  await expect(page.locator('link[rel="icon"][type="image/x-icon"]')).toHaveAttribute("href", /\/favicon\.ico$/);

  // 有些書籤管理器直接讀取根目錄的 ICO，略過 HTML 的圖示宣告。
  const response = await request.get("/favicon.ico");
  expect(response.ok()).toBe(true);
  const ico = await response.body();
  expect(ico.readUInt16LE(2)).toBe(1);
  const count = ico.readUInt16LE(4);
  expect(Array.from({ length: count }, (_, i) => ico[6 + i * 16])).toEqual([16, 32, 48]);

  const images = await page.evaluate(async () => {
    const links = document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]');
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!;
    const { icons } = await (await fetch(manifest.href)).json();
    const urls = [...Array.from(links, link => link.href), ...icons.map((icon: { src: string }) => icon.src)];
    return Promise.all(urls.map(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return [new URL(image.src).pathname, image.naturalWidth, image.naturalHeight];
    }));
  });
  expect(images).toEqual(expect.arrayContaining([
    ["/favicon.png", 64, 64], ["/apple-touch-icon.png", 180, 180],
    ["/icon-192.png", 192, 192], ["/icon-512.png", 512, 512],
  ]));
});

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

test("清單檢視的長搜尋詞會在空結果提示內換行", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".personal-privacy-toggle input")).toBeEnabled();
  await page.getByRole("button", { name: "清單檢視" }).click();
  await page.getByRole("searchbox", { name: "搜尋工具" }).fill("z".repeat(110));
  await expect(page.locator(".is-list .directory-empty")).toBeVisible();
  // WebKit 會把未斷行的關鍵字當成清單欄位的最小寬度。
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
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

test("尾牙控制台與舞台同步，關閉再開及匯入備份可復原活動", async ({ page, context }) => {
  await page.goto("/tools/event-lottery");
  const settings = page.getByRole("tab", { name: "活動設定" });
  await settings.click();
  const input = page.locator("#event-title");
  const openStage = async () => {
    const opened = context.waitForEvent("page");
    await page.getByRole("link", { name: /開啟舞台展示/ }).click();
    const stage = await opened;
    await expect(stage.locator("h1")).toBeVisible();
    return stage;
  };
  const setTitle = async (title: string) => {
    await input.fill(title);
    await input.press("Enter");
  };
  const original = "彩排 A";
  const stage = await openStage();
  await setTitle(original);
  await expect(stage.locator("h1")).toHaveText(original);
  const saved = page.waitForEvent("download");
  await page.getByRole("button", {name: "📦 匯出備份", exact: true}).click();
  const download = await saved;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  expect(JSON.parse(buffer.toString("utf8")).state.eventTitle).toBe(original);

  await stage.close();
  await page.reload();
  await settings.click();
  await expect(input).toHaveValue(original);
  const reopened = await openStage();
  await expect(reopened.locator("h1")).toHaveText(original);
  await setTitle("彩排 B");
  await expect(reopened.locator("h1")).toHaveText("彩排 B");
  await page.getByLabel("匯入活動備份 JSON", {exact:true}).setInputFiles({
    name: "rehearsal.json", mimeType: "application/json", buffer,
  });
  await expect(reopened.locator("h1")).toHaveText(original);
  await expect(input).toHaveValue(original);
});

test("月曆預設純白配色，可切換星夜配色、週月檢視並保存本機備忘", async ({ page }) => {
  await page.goto("/tools/calendar");
  const stage = page.locator(".cal-stage");
  await expect(stage).toHaveAttribute("data-cal-skin", "white");
  await expect(stage).not.toContainText("就是今天");
  await expect(stage).not.toContainText("沒有國定假日或備忘");
  await expect(page.locator("main > .cal-footnote:last-child a")).toHaveAttribute("href", "https://data.gov.tw/dataset/14718");
  if ((page.viewportSize()?.width ?? 0) >= 1000) {
    const hero = await page.locator(".cal-hero").boundingBox();
    const tray = await page.locator(".cal-tray-wrap").boundingBox();
    expect(hero!.x + hero!.width).toBeLessThan(tray!.x);
  }
  await expect(page.getByRole("gridcell")).toHaveCount(42);

  await page.getByRole("button", { name: "週曆", exact: true }).click();
  await expect(page.getByRole("gridcell")).toHaveCount(7);
  await page.getByRole("button", { name: "月曆", exact: true }).click();
  await expect(page.getByRole("gridcell")).toHaveCount(42);

  await page.getByRole("button", { name: "星夜" }).click();
  await expect(stage).toHaveAttribute("data-cal-skin", "aurora");

  await page.getByRole("button", { name: "新增當日備忘" }).click();
  await page.getByLabel("事項").fill("牙醫回診");
  await page.getByLabel("地點（選填）").fill("信義診所");
  await page.getByRole("button", { name: "加入備忘" }).click();
  await expect(page.getByText("牙醫回診")).toBeVisible();

  await page.reload();
  await expect(stage).toHaveAttribute("data-cal-skin", "aurora");
  await expect(page.getByText("牙醫回診")).toBeVisible();

  await page.getByRole("button", { name: "刪除備忘 牙醫回診" }).click();
  await expect(page.getByText("牙醫回診")).toHaveCount(0);
  await page.getByRole("button", { name: "純白" }).click();
  await expect(stage).toHaveAttribute("data-cal-skin", "white");
});

