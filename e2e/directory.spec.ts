import { expect, test } from "@playwright/test";

test("窄螢幕篩選、清除、收藏與工具標題", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const search = page.locator("#tool-search");
  const cards = page.locator("#tools .compact-tool");
  const total = await cards.count();
  expect(total).toBeGreaterThan(1);
  await search.fill("zz_no_tool_zz");
  await expect(cards).toHaveCount(0);
  await expect(page.locator(".directory-summary strong")).toHaveText("0");
  await page.locator(".directory-summary button").click();
  await expect(search).toBeFocused();
  await expect(cards).toHaveCount(total);
  const link = page.locator('#tools a[href="/tools/text-cleaner"]');
  const star = link.locator("..").getByRole("button");
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  const symbol = await link.locator(".compact-tool-icon").innerText();
  await link.click();
  const title = page.getByRole("heading", { level: 1, name: "文字清理", exact: true });
  await expect(title.locator(".compact-tool-icon")).toHaveText(symbol);
  await expect(title.locator(".compact-tool-icon")).toHaveCSS("animation-name", "none");
});
