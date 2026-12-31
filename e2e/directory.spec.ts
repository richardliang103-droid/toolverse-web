import { expect, test, type Page } from "@playwright/test";

async function openDirectory(page: Page) {
  await page.goto("/");
  // HTML 先到時快捷鍵和拖放事件還沒綁好。本機設定完成初始化後才操作。
  await expect(page.locator(".personal-privacy-toggle input")).toBeEnabled();
}

test("窄螢幕篩選、清除、收藏與工具標題", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openDirectory(page);
  const search = page.locator("#tool-search");
  const cards = page.locator("#tools .compact-tool");
  const total = await cards.count();
  expect(total).toBeGreaterThan(1);
  await search.fill("zz_no_tool_zz");
  await expect(cards).toHaveCount(0);
  await expect(page.locator(".toolbox")).toBeHidden();
  await expect(page.locator(".directory-summary strong")).toHaveText("0");
  await page.locator(".directory-summary button").click();
  await expect(search).toBeFocused();
  await expect(cards).toHaveCount(total);
  await expect(page.locator(".toolbox")).toBeVisible();
  const link = page.locator('#tools a[href="/tools/text-cleaner"]');
  const star = link.locator("..").getByRole("button");
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "我的工具" }).click();
  const personal = page.getByRole("dialog", { name: "你的工具" });
  await expect(personal.getByRole("link", { name: /文字清理/ })).toBeVisible();
  await expect(personal.locator(".personal-workspace-panel .panel-meta")).toHaveText(/\d+ 個項目/);
  await personal.getByRole("button", { name: "關閉" }).click();
  const symbol = await link.locator(".compact-tool-icon svg").innerHTML();
  await link.click();
  const title = page.getByRole("heading", { level: 1, name: "文字清理", exact: true });
  await expect(title.locator(".compact-tool-icon svg")).toBeVisible();
  expect(await title.locator(".compact-tool-icon svg").innerHTML()).toEqual(symbol);
  await expect(title.locator(".compact-tool-icon")).toHaveCSS("animation-name", "none");
});

test("文具隨游標移動，鍵盤選取時與文字分類同步", async ({ page, isMobile }) => {
  test.skip(isMobile, "觸控有獨立的篩選測試");
  await openDirectory(page);
  const picture = page.getByRole("button", { name: "選擇圖片工具" });
  const chip = page.getByRole("button", { name: "圖片", exact: true });
  const tools = page.locator("#tools .compact-tool");
  const total = await tools.count();
  const tilt = () => page.locator(".stationery.lifted").evaluate((item) =>
    new DOMMatrixReadOnly(getComputedStyle(item).transform).b,
  );
  await picture.hover({ position: { x: 8, y: 40 } });
  await expect(page.locator(".toolbox text")).toHaveText("圖片");
  await expect.poll(tilt).toBeLessThan(0);
  const width = await picture.evaluate((target) => target.clientWidth);
  await picture.hover({ position: { x: width - 8, y: 40 } });
  await expect.poll(tilt).toBeGreaterThan(0);
  await expect(tools).toHaveCount(total);
  await page.mouse.move(0, 0);
  await picture.press("Space");
  await expect(picture).toHaveAttribute("aria-pressed", "true");
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(tools.filter({ hasText: "圖片去背" })).toHaveCount(1);
  await expect(tools.filter({ hasText: "甘特圖" })).toHaveCount(0);
  await chip.click();
  await expect(picture).toHaveAttribute("aria-pressed", "false");
  await expect(tools).toHaveCount(total);

  // 換選另一件文具後，游標還在上方時應繼續跟隨傾斜。
  const ticket = page.getByRole("button", { name: "選擇抽選分組工具" });
  await picture.click();
  await ticket.click();
  await expect(ticket).toHaveAttribute("aria-pressed", "true");
  await ticket.hover({ position: { x: 8, y: 40 } });
  await expect(page.locator(".stationery.lifted")).toHaveCount(1);
  await expect.poll(tilt).toBeLessThan(0);
});

test.describe("觸控與減少動態效果", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 720 } });

  test("點選文具即可篩選，切換清單時保留條件且不產生橫向捲動", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openDirectory(page);
    const chart = page.getByRole("button", { name: "選擇圖表工具" });
    await chart.tap();
    await expect(page.locator(".toolbox text")).toHaveText("圖表");
    await expect(page.locator(".stationery.selected")).toHaveCSS("transform", "none");
    await page.getByRole("button", { name: "清單檢視" }).tap();
    await expect(chart).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".is-list .compact-tool").filter({ hasText: "甘特圖" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await chart.tap();
    await expect(page.getByRole("button", { name: "全部工具" })).toHaveAttribute("aria-pressed", "true");
  });
});

test("關閉智慧入口或搜尋面板保留首頁條件，首頁按 Escape 才清除", async ({ page }) => {
  await openDirectory(page);
  const search = page.getByRole("searchbox", { name: "搜尋工具" });
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await search.fill("PDF");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("combobox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("PDF");
  await page.getByRole("button", { name: /幫我找工具/ }).click();
  const intake = page.getByRole("textbox", { name: /貼上文字/ });
  await expect(intake).toBeFocused();
  await intake.fill("https://example.org");
  await expect(page.getByRole("button", { name: /QR Code 產生器/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("PDF");
  await search.press("Enter");
  await expect(page.locator("#tools .compact-tool").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
});

test("檔案放到首頁時開啟本機工具推薦", async ({ page }) => {
  await openDirectory(page);
  const transfer = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["%PDF-1.4"], "document.pdf", { type: "application/pdf" }));
    return data;
  });
  await page.locator("main").dispatchEvent("drop", { dataTransfer: transfer });
  const intake = page.getByRole("dialog", { name: /不確定要用哪個工具/ });
  await expect(intake.getByRole("button", { name: /PDF 合併與取頁/ })).toBeVisible();
});

test("在文字框反白並拖出面板不會誤關，直接點背景才關閉", async ({ page }) => {
  await openDirectory(page);
  for (const [trigger, field] of [
    [page.getByRole("button", { name: /幫我找工具/ }), page.getByRole("textbox", { name: /貼上文字/ })],
    [page.getByRole("button", { name: "搜尋工具", exact: true }), page.getByRole("combobox")],
  ]) {
    await trigger.click();
    await field.fill("文字清理");
    await field.hover({ position: { x: 48, y: 20 } });
    await page.mouse.down();
    await page.mouse.move(4, 4, { steps: 4 });
    await page.mouse.up();
    await expect(field).toBeVisible();
    await expect(field).toHaveValue("文字清理");
    await page.mouse.click(4, 4);
    await expect(field).toBeHidden();
  }
});

test("在我的工具另開分頁後仍可繼續操作原面板", async ({ page }) => {
  await openDirectory(page);
  await page.getByRole("button", { name: "我的工具" }).click();
  const link = page.getByRole("dialog").getByRole("link", { name: /管理與備份/ });
  await link.click({ modifiers: ["ControlOrMeta"] });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/workspace#backup$/);
});
