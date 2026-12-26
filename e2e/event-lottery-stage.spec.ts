import { expect, test } from "@playwright/test";
import {
  createEmptyEventState, createParticipant, createPrize, EVENT_LOTTERY_STORAGE_KEY, prepareStagePrize,
} from "../lib/event-lottery";

test("stage: keyboard ownership, semi-auto reload and one reveal per batch", async ({ page, context }) => {
  const state = createEmptyEventState();
  state.soundEnabled = false;
  state.animationDurationMs = 1200;
  state.participants = Array.from({ length: 5 }, (_, i) =>
    createParticipant({ name: `測試人員 ${i}`, rosterId: state.rosters[0].id }));
  const prize = createPrize({ name: "測試禮券", totalCount: 3, order: 0,
    presentation: { stageTheme: "F", playMode: "semi", revealMode: "batch", batchSize: 2 } });
  state.prizes = [prize];
  const url = "/tools/event-lottery";
  const errors: string[] = [];
  await page.goto(url);
  await page.locator(".event-lottery-admin-header").waitFor();
  await page.evaluate(([key, value]) => localStorage.setItem(key, value),
    [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(prepareStagePrize(state, prize.id))]);
  await page.reload();
  const stage = await context.newPage();
  stage.on("pageerror", error => errors.push(error.message));
  await stage.goto(`${url}/stage`);
  const main = stage.locator(".event-lottery-stage");
  const go = stage.locator(".event-lottery-stage-advance-button");
  const names = stage.locator(".event-lottery-stage-winner-name");
  const snapshot = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), EVENT_LOTTERY_STORAGE_KEY);
  await expect(main).toHaveAttribute("data-theme-stage", "F");
  await stage.locator(".event-lottery-stage-fullscreen").press("Enter");
  await expect(stage.locator(".event-lottery-stage-fullscreen")).toHaveAttribute("aria-label", "離開全螢幕");
  await stage.locator(".event-lottery-stage-fullscreen").press("Space");
  await expect(go).toContainText("開始抽獎");
  expect((await snapshot()).winners).toHaveLength(0);
  await go.click();
  await expect(go).toHaveText("揭曉本輪");
  const locked = await snapshot();
  expect(locked.winners).toHaveLength(3);
  await stage.reload();
  await expect(go).toHaveText("揭曉本輪");
  await expect(names).toHaveCount(0);
  await expect(stage.locator(".lottery-theme-scene strong")).toHaveCount(0);
  await expect(main).toHaveCSS("--stage-flash", "0");
  await go.click();
  await expect(names).toHaveCount(2);
  await expect(names).toHaveCount(3);
  await expect(stage.locator(".lottery-theme-scene")).toHaveCount(0);
  const revealed = await snapshot();
  expect(revealed.winners).toEqual(locked.winners);
  expect(revealed.pendingReveal).toMatchObject({ playMode: "semi", waiting: false });
  expect(errors).toEqual([]);
});

for (const entry of ["fullscreen", "console", "reduced"] as const) {
  test(`stage: ${entry} keeps a single draw and literal participant text`, async ({ page, context }) => {
    const state = createEmptyEventState();
    state.soundEnabled = false;
    state.animationDurationMs = 5000;
    state.participants = [createParticipant({ name: "<b>試抽</b>", department: "A&B <i>組</i>", rosterId: state.rosters[0].id })];
    const prize = createPrize({ name: "測試", totalCount: 1, order: 0,
      presentation: { stageTheme: "F", playMode: entry === "console" ? "semi" : "auto" } });
    state.prizes = [prize];
    const url = "/tools/event-lottery";
    await page.goto(url);
    await page.locator(".event-lottery-admin-header").waitFor();
    await page.evaluate(([key, value]) => localStorage.setItem(key, value),
      [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(prepareStagePrize(state, prize.id))]);
    await page.reload();
    await page.locator(".event-lottery-admin-header").waitFor();
    const stage = await context.newPage();
    const errors: string[] = [];
    stage.on("pageerror", error => errors.push(error.message));
    await stage.emulateMedia({ reducedMotion: "reduce" });
    await stage.goto(`${url}/stage`);
    await stage.locator(".lottery-theme-scene canvas").first().waitFor();
    const full = stage.locator(".event-lottery-stage-fullscreen");
    const snap = () => stage.evaluate(key => JSON.parse(localStorage.getItem(key)!), EVENT_LOTTERY_STORAGE_KEY);
    if (entry === "fullscreen") {
      await full.click();
      await expect(full).toHaveAttribute("aria-label", "離開全螢幕");
      await stage.keyboard.press("Space");
      await expect(full).toHaveAttribute("aria-label", "離開全螢幕");
    } else if (entry === "console") {
      await page.bringToFront();
      await page.getByRole("tab", { name: "抽獎控制" }).click();
      await page.keyboard.press("Enter");
    } else {
      await stage.locator(".event-lottery-stage-advance-button").click();
    }
    await expect.poll(async () => (await snap()).winners.length, { timeout: 2000 }).toBe(1);
    const locked = await snap();
    const pending = locked.pendingReveal;
    expect(Date.parse(pending.revealAt) - Date.parse(pending.startedAt)).toBe(600);
    expect(locked.animationDurationMs).toBe(5000);
    if (entry === "fullscreen") expect(await stage.evaluate(() => !!document.fullscreenElement)).toBe(true);
    if (entry === "console") {
      await stage.bringToFront();
      await expect(stage.locator(".event-lottery-stage-advance-button")).toHaveText("揭曉本輪");
      await expect(stage.locator(".event-lottery-stage-winner-name")).toHaveCount(0);
      await stage.keyboard.press("Enter");
    }
    await expect(stage.locator(".event-lottery-stage-winner-name")).toHaveText("<b>試抽</b>");
    await expect(stage.locator(".event-lottery-stage-winner-dept")).toHaveText("A&B <i>組</i>");
    await expect(stage.locator(".event-lottery-stage-winner-card b, .event-lottery-stage-winner-card i")).toHaveCount(0);
    expect((await snap()).winners).toEqual(locked.winners);
    expect(errors).toEqual([]);
  });
}

test("projection: selected counts, completion, focus, long names and resumed controller", async ({ page, context }) => {
  const state = createEmptyEventState();
  state.soundEnabled = false;
  state.animationDurationMs = 5000;
  state.participants = Array.from({ length: 18 }, (_, i) => createParticipant({
    name: `LongName${i}${"W".repeat(60)}`, department: "Dept".repeat(12), employeeId: `id${i}`,
    rosterId: state.rosters[0].id,
  }));
  const prize = createPrize({ name: "投影", totalCount: 12, order: 0,
    presentation: { stageTheme: "G", playMode: "auto", revealMode: "batch", batchSize: 6 } });
  const next = createPrize({ name: "樂透", totalCount: 2, order: 1, presentation: { stageTheme: "C" } });
  state.prizes = [prize, next];
  await context.route("**/*", route => route.request().method() === "GET" ? route.continue() : route.abort());
  await page.goto("/tools/event-lottery");
  await page.locator(".event-lottery-admin-header").waitFor();
  await page.evaluate(([key, value]) => localStorage.setItem(key, value),
    [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(prepareStagePrize(state, prize.id))]);
  await page.reload();
  await page.getByRole("tab", { name: "抽獎控制" }).click();
  const count = page.locator("#draw-count");
  expect.soft(await count.inputValue()).toBe("");
  expect.soft(await count.isDisabled()).toBe(true);
  await page.locator("#draw-prize").selectOption(prize.id);
  await expect(count).toHaveValue("12");
  const opened = context.waitForEvent("page");
  await page.getByText(/開啟舞台展示/).first().click();
  const stage = await opened;
  await stage.emulateMedia({ reducedMotion: "reduce" });
  const go = stage.locator(".event-lottery-stage-advance-button");
  await expect(go).toBeEnabled();
  await stage.locator(".event-lottery-stage-fullscreen").focus();
  await stage.keyboard.press("Tab");
  await expect(go).toBeFocused();
  expect.soft(await go.evaluate(b => parseFloat(getComputedStyle(b).outlineWidth))).toBeGreaterThanOrEqual(3);
  await stage.keyboard.press("Space");
  await expect(stage.locator(".event-lottery-stage-winner-name")).toHaveCount(12);
  expect.soft(await go.textContent()).toContain("本輪揭曉完成");
  await expect(go).toBeDisabled();
  await stage.keyboard.press("Space");
  await expect(go).toContainText("準備下一個獎項");
  expect.soft(await stage.locator(".event-lottery-stage-winner-card").evaluateAll(cards => cards.every(c =>
    c.scrollWidth <= c.clientWidth + 1 && c.scrollHeight <= c.clientHeight + 1 && Array.from(c.children).every(el => el.scrollWidth <= el.clientWidth + 1)))).toBe(true);
  await page.reload();
  await page.getByRole("tab", { name: "抽獎控制" }).click();
  await expect(page.locator("#draw-prize")).toBeEnabled({ timeout: 2000 });
  await expect(count).toHaveValue("");
  await expect(count).toBeDisabled();
  await page.locator("#draw-prize").selectOption(next.id);
  await expect(count).toHaveValue("2");
  await page.close();
  await stage.keyboard.press("PageDown");
  await expect(stage.locator("[data-theme-stage=C] .lottery-theme-scene canvas").first()).toBeVisible();
  await expect(go).toContainText("開始抽獎");
  const final = await stage.evaluate(k => JSON.parse(localStorage.getItem(k)!), EVENT_LOTTERY_STORAGE_KEY);
  expect(final.winners).toHaveLength(12);
  expect(final.activePrizeId).toBe(next.id);
});

test("cinema: full frame, large artwork, compact label and same winner", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/tools/event-lottery");
  const a = createEmptyEventState();
  a.soundEnabled = false;
  a.animationDurationMs = 1800;
  a.participants = [createParticipant({ name: "舞台測試", rosterId: a.rosters[0].id })];
  const prize = createPrize({ name: "旅行禮券", totalCount: 1, order: 0,
    presentation: { stageTheme: "F", playMode: "auto" } });
  a.prizes = [prize];
  await page.evaluate(([k,v]) => localStorage.setItem(k,v),
    [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(prepareStagePrize(a,prize.id))]);
  await page.goto("/tools/event-lottery/stage");
  const scene = page.locator(".lottery-theme-scene canvas").last();
  await expect(scene).toBeVisible();
  expect((await scene.boundingBox())?.height).toBe(720);
  const art = page.locator(".cinema-art img");
  await expect(art).toBeVisible();
  const eventTitle = page.locator('.event-lottery-stage-header h1');
  await expect(eventTitle).toHaveCSS('opacity', '1');
  expect((await art.boundingBox())!.height).toBeGreaterThan(216);
  await page.keyboard.press("Space");
  await expect(page.locator('[data-cinema="drawing"]')).toBeVisible();
  await expect(page.locator(".cinema-art")).toHaveCSS("opacity", "0");
  expect((await scene.boundingBox())?.width).toBe(1280);
  expect((await page.locator("header").boundingBox())!.height).toBeLessThan(108);
  const winners = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)!).winners, EVENT_LOTTERY_STORAGE_KEY);
  const locked = await winners();
  expect(locked).toHaveLength(1);
  await expect(page.locator(".event-lottery-stage-winner-name")).toHaveText("舞台測試");
  await expect(scene).toHaveCount(0);
  await expect(art).toHaveCount(1);
  await expect(art).toBeVisible();
  await expect(page.locator(".cinema-art")).toHaveCSS("opacity", "1");
  const photo = await art.boundingBox();
  const card = await page.locator(".event-lottery-stage-winner-card").boundingBox();
  expect(photo!.x + photo!.width).toBeLessThan(card!.x);
  await expect(eventTitle).toHaveCSS('opacity', '0');
  const caption = page.locator('.cinema-caption h2');
  await expect(caption).toBeVisible();
  await expect(caption).toHaveText('旅行禮券');
  expect(await winners()).toEqual(locked);
});
