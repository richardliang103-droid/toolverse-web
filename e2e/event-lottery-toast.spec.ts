import { expect, test } from "@playwright/test";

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
  await toast.getByRole("button", { name: "關閉提示" }).click();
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
  const close = region.getByRole("button", { name: "關閉提示" });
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
