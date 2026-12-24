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
