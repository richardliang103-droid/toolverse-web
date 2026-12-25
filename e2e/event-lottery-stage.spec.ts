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
