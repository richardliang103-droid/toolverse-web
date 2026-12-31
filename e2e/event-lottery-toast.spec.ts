import { expect, test } from "@playwright/test";

test("控制台捲動後仍看得到提示，可關閉且會自動消失", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/tools/event-lottery", { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "名單與參加者" }).click();
  const add = page.getByRole("button", { name: "＋ 新增", exact: true });
  await add.click();
  const toast = page.locator(".event-lottery-toast");
  await expect(toast.getByRole("alert")).toHaveText("請輸入姓名");
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect(toast).toBeInViewport({ ratio: 1 });
  await toast.getByRole("button", { name: "關閉提示" }).click();
  await expect(toast).toBeHidden();

  await page.getByLabel("姓名", { exact: true }).fill("小明");
  await page.getByLabel("員工編號", { exact: true }).fill("A001");
  await add.click();
  await expect(toast.getByRole("status")).toContainText("小明");
  await expect(toast).toBeHidden({ timeout: 6500 });
});
