import { expect, test } from "@playwright/test";
import { createEmptyEventState, createPrize, EVENT_LOTTERY_STORAGE_KEY } from "../lib/event-lottery";

test("控制台捲動後仍看得到提示，可關閉且會自動消失", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/tools/event-lottery", { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "名單與參加者" }).click();
  const add = page.getByRole("button", { name: "＋ 新增", exact: true });
  await add.click();
  const toast = page.locator(".toast");
  await expect(toast.getByRole("alert")).toHaveText("請輸入姓名");
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect(toast).toBeInViewport({ ratio: 1 });
  await toast.getByRole("button", { name: "知道了" }).click();
  await expect(toast).toBeHidden();

  await page.getByLabel("姓名", { exact: true }).fill("小明");
  await page.getByLabel("員工編號", { exact: true }).fill("A001");
  await add.click();
  await expect(toast.getByRole("status")).toContainText("小明");
  // Layout changes can put the pointer over the toast, which pauses dismissal.
  await page.mouse.move(0, 0);
  await expect(toast).toBeHidden({ timeout: 6500 });
});

test("通知更新保留朗讀區、滑鼠停留與鍵盤焦點", async ({ page }) => {
  await page.goto("/tools/event-lottery");
  await page.getByRole("tab", { name: "名單與參加者" }).click();
  await page.clock.install();
  const region = page.locator("[data-toast-region]");
  const live = await region.locator('[role="alert"]').elementHandle();
  const add = page.getByRole("button", { name: "＋ 新增", exact: true });
  await add.click();
  await region.hover();
  await page.getByLabel("姓名", { exact: true }).fill("小明");
  await add.evaluate(button => (button as HTMLButtonElement).click());
  expect(await live?.textContent()).toContain("員工編號");
  await page.clock.fastForward(9000);
  const close = region.getByRole("button", { name: "知道了" });
  await close.focus();
  await page.mouse.move(0, 0);
  await add.evaluate(button => (button as HTMLButtonElement).click());
  await page.clock.fastForward(9000);
  await expect(close).toBeFocused();
  await close.blur();
  await page.clock.fastForward(8100);
  await expect(close).toBeHidden();
  expect(await live?.evaluate(node => node.isConnected)).toBe(true);
});

test("群組只提供長按刪除，抽獎操作列按鈕切齊", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const state = createEmptyEventState();
  state.prizes = [createPrize({ name: "測試獎項", totalCount: 1, order: 0 })];
  await page.addInitScript(([key, data]) => localStorage.setItem(key, data),
    [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(state)]);
  await page.goto("/tools/event-lottery");
  await page.getByRole("tab", { name: "名單與參加者" }).click();
  const actions = page.locator(".event-lottery-roster-upload-actions");
  await expect(actions.first().getByText("長按刪除群組")).toBeVisible();
  await expect(actions.getByText("長按清空")).toHaveCount(0);
  await page.getByRole("tab", { name: "抽獎控制" }).click();
  const top = (name: string) => page.getByRole("button", { name, exact: true })
    .evaluate(button => button.getBoundingClientRect().top);
  expect(await top("強制開始抽獎")).toBe(await top("同步顯示於前台"));
});

test("操作提醒暫停快捷鍵，焦點在原按鈕時 Escape 可關閉並恢復轉送", async ({ page }) => {
  await page.goto("/tools/event-lottery");
  await page.getByRole("tab", { name: "名單與參加者" }).click();
  const add = page.getByRole("button", { name: "＋ 新增", exact: true });
  const status = page.locator(".event-lottery-focus");
  const warning = page.getByRole("dialog", { name: "操作提醒" });
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(warning).toBeVisible();
  await expect(add).toBeFocused();
  await expect(status).toContainText("快捷鍵暫停");
  await page.keyboard.press("Escape");
  await expect(warning).toBeHidden();
  await expect(add).toBeFocused();
  await expect(status).toContainText("按 → 轉送下一步");
});
