import { expect, test } from "@playwright/test";

const names = "Alice\nBen\nChris\nDana\nEva\nFord";

test("賓果連抽更新號碼，減少動態效果時直接顯示", async ({ page }) => {
  await page.goto("/tools/bingo");
  await page.getByRole("tab", { name: "大螢幕叫號機" }).click();
  const draw = page.getByRole("button", { name: "抽下一個" });
  const result = page.locator(".bingo-call-stage strong");
  await draw.click();
  await expect(result).toHaveCSS("animation-name", "draw-bounce");
  const first = await result.innerText();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await draw.click();
  await expect(result).not.toHaveText(first);
  await expect(result).toHaveCSS("animation-name", "none");
  await expect(page.locator(".bingo-history-list li")).toHaveCount(2);
});

test("重新發牌保留鎖定組", async ({ page }) => {
  await page.goto("/tools/random-groups");
  await page.locator("#group-members").fill(names);
  await page.getByRole("button", { name: /開始分組/ }).click();
  const first = page.locator(".group-card").first();
  await expect(first).toHaveCSS("animation-name", "draw-deal");
  const members = await first.locator("ol").innerText();
  await first.getByRole("button").click();
  await page.getByRole("button", { name: "重新分組" }).first().click();
  await expect(first.locator("ol")).toHaveText(members, { useInnerText: true });
  await expect(first).toHaveCSS("animation-name", "none");
});

test("專屬連結只在按下揭曉後開盒", async ({ page }) => {
  await page.goto("/tools/secret-santa");
  await page.locator("#santa-names").fill(names);
  await page.getByRole("button", { name: "產生專屬連結" }).click();
  await page.goto(await page.locator(".santa-link-input").first().inputValue());
  const reveal = page.getByRole("button", { name: "點我揭曉送禮對象" });
  await expect(reveal).toBeVisible();
  await expect(page.locator(".santa-reveal-result")).toHaveCount(0);
  await reveal.click();
  await expect(page.locator(".santa-box i")).toHaveCSS("animation-name", "draw-open");
  await expect(page.locator(".santa-reveal-result strong")).toHaveText(/^(Ben|Chris|Dana|Eva|Ford)$/);
});

test("轉盤停下後顯示得獎者與光芒", async ({ page }) => {
  await page.goto("/tools/lottery");
  await page.locator("#participants").fill(names);
  await page.getByRole("button", { name: "開始抽選" }).click();
  await expect(page.locator(".winner-item")).toBeVisible({ timeout: 12000 });
  const wheel = page.locator(".lottery-wheel-shell");
  expect(await wheel.evaluate(el => getComputedStyle(el, "::after").animationName)).toBe("draw-rays");
});
