import { expect, test, type Page } from "@playwright/test";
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
  await expect.poll(() => stage.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await expect(stage.locator(".event-lottery-stage-fullscreen")).toBeHidden();
  await stage.keyboard.press("f");
  await expect(stage.locator(".event-lottery-stage-fullscreen")).toBeVisible();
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
      await expect(full).toBeHidden();
      await stage.keyboard.press("Space");
      await expect(full).toBeHidden();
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
  const still = page.locator(".cinema-still");
  await expect(still).toHaveCSS("animation-name", "prize-settle");
  await expect(still).toHaveCSS("transform", "none");
  const photo = await art.boundingBox();
  const card = await page.locator(".event-lottery-stage-winner-card").boundingBox();
  expect(photo!.x + photo!.width).toBeLessThan(card!.x);
  await expect(eventTitle).toHaveCSS('opacity', '0');
  const caption = page.locator('.cinema-caption h2');
  await expect(caption).toBeVisible();
  await expect(caption).toHaveText('旅行禮券');
  expect(await winners()).toEqual(locked);
});

test("help tooltip: mutual exclusion (click+hover, Space+Tab) and Escape close", async ({ page }) => {
  await page.goto("/tools/event-lottery");
  await page.locator(".event-lottery-admin-header").waitFor();

  const triggers = page.locator(".event-lottery-help-trigger");
  const tooltipA = triggers.nth(0);
  const tooltipB = triggers.nth(1);
  const bubbles = page.getByRole("tooltip");

  // A pinned by click, then hover B -> A closes, only B is open
  await tooltipA.click();
  await expect(tooltipA).toHaveAttribute("aria-expanded", "true");
  await expect(bubbles).toHaveCount(1);
  await tooltipB.hover();
  await expect(tooltipA).toHaveAttribute("aria-expanded", "false");
  await expect(tooltipB).toHaveAttribute("aria-expanded", "true");
  await expect(bubbles).toHaveCount(1);

  // Escape closes active tooltip
  await page.keyboard.press("Escape");
  await expect(tooltipB).toHaveAttribute("aria-expanded", "false");
  await expect(bubbles).toHaveCount(0);

  // Remove unrelated focusable elements from Tab order so a single Tab moves directly from A to B
  await page.evaluate(() => {
    const focusable = document.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    for (const el of focusable) {
      if (!el.classList.contains("event-lottery-help-trigger")) {
        el.tabIndex = -1;
      }
    }
  });

  // A pinned by Space, then focus B via Tab -> A closes, only B is open
  await tooltipA.focus();
  await page.keyboard.press("Space");
  await expect(tooltipA).toHaveAttribute("aria-expanded", "true");
  await expect(bubbles).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(tooltipB).toBeFocused();
  await expect(tooltipA).toHaveAttribute("aria-expanded", "false");
  await expect(tooltipB).toHaveAttribute("aria-expanded", "true");
  await expect(bubbles).toHaveCount(1);

  await page.keyboard.press("Escape");
  await expect(tooltipB).toHaveAttribute("aria-expanded", "false");
  await expect(bubbles).toHaveCount(0);
});

test("console shows whether keyboard shortcuts are forwarded", async ({ page }) => {
  await page.goto("/tools/event-lottery");
  const status = page.locator(".event-lottery-focus");
  await page.getByRole("tab", { name: "名單與參加者" }).click();
  await page.getByPlaceholder("新名單群組名稱，例如：內場員工").focus();
  await expect(status).toHaveText("目前在後台 · 快捷鍵暫停");
  await page.getByRole("heading", { name: "名單與參加者", exact: true }).click();
  await expect(status).toHaveText("目前在後台 · 快捷鍵轉送舞台");
});

test("console help: touch toggles without drawing", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage();
  const state = createEmptyEventState();
  state.soundEnabled = false;
  state.participants = [createParticipant({ name: "觸控測試員", rosterId: state.rosters[0].id })];
  const prize = createPrize({ name: "觸控獎", totalCount: 1, order: 0 });
  state.prizes = [prize];

  await page.goto("/tools/event-lottery");
  await page.locator(".event-lottery-admin-header").waitFor();
  await page.evaluate(([key, value]) => localStorage.setItem(key, value),
    [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(prepareStagePrize(state, prize.id))]);
  await page.reload();

  const helpTrigger = page.locator(".event-lottery-help-trigger").first();
  const bubbles = page.getByRole("tooltip");
  const winnersCount = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).winners.length, EVENT_LOTTERY_STORAGE_KEY);

  await helpTrigger.tap();
  await expect(helpTrigger).toHaveAttribute("aria-expanded", "true");
  await expect(bubbles).toHaveCount(1);
  expect(await winnersCount()).toBe(0);

  // Second tap closes the tooltip and still never draws
  await helpTrigger.tap();
  await expect(helpTrigger).toHaveAttribute("aria-expanded", "false");
  await expect(bubbles).toHaveCount(0);
  expect(await winnersCount()).toBe(0);

  await context.close();
});

async function assertHelpHitRegionsIsolated(page: Page, label: string, expectedIconSize?: number) {
  const result = await page.evaluate((iconSize) => {
    const isVisible = (el: Element) => {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return el.getClientRects().length > 0 && rect.width > 0 && rect.height > 0;
    };

    const triggers = Array.from(document.querySelectorAll<HTMLElement>(".event-lottery-help-trigger"))
      .filter(isVisible);

    const controls = Array.from(document.querySelectorAll<HTMLElement>(
      'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"]',
    )).filter(isVisible);

    const sizeMismatches: string[] = [];
    const hitExpansionMismatches: string[] = [];
    const overlaps: string[] = [];

    for (const trigger of triggers) {
      const rect = trigger.getBoundingClientRect();
      const cs = getComputedStyle(trigger);
      const after = getComputedStyle(trigger, "::after");
      const hasAfter = after.content !== "none" && after.content !== "";

      if (iconSize !== undefined && (Math.round(rect.width) !== iconSize || Math.round(rect.height) !== iconSize)) {
        sizeMismatches.push(`${trigger.getAttribute("aria-label") || "help"}: ${rect.width}x${rect.height}`);
      }

      const padLeft = rect.left + (parseFloat(cs.borderLeftWidth) || 0);
      const padTop = rect.top + (parseFloat(cs.borderTopWidth) || 0);
      const padRight = rect.right - (parseFloat(cs.borderRightWidth) || 0);
      const padBottom = rect.bottom - (parseFloat(cs.borderBottomWidth) || 0);

      const hitBox = hasAfter && after.position === "absolute"
        ? {
            left: Math.min(rect.left, padLeft + (parseFloat(after.left) || 0)),
            top: Math.min(rect.top, padTop + (parseFloat(after.top) || 0)),
            right: Math.max(rect.right, padRight - (parseFloat(after.right) || 0)),
            bottom: Math.max(rect.bottom, padBottom - (parseFloat(after.bottom) || 0)),
          }
        : { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };

      if ((hitBox.right - hitBox.left) <= rect.width || (hitBox.bottom - hitBox.top) <= rect.height) {
        hitExpansionMismatches.push(
          `${trigger.getAttribute("aria-label") || "help"}: hit ${(hitBox.right - hitBox.left).toFixed(1)}x${(hitBox.bottom - hitBox.top).toFixed(1)} <= visible ${rect.width}x${rect.height}`,
        );
      }

      for (const control of controls) {
        if (control === trigger) continue;
        const cRect = control.getBoundingClientRect();
        const intersects =
          hitBox.left < cRect.right &&
          hitBox.right > cRect.left &&
          hitBox.top < cRect.bottom &&
          hitBox.bottom > cRect.top;
        if (intersects) {
          const triggerLabel = trigger.getAttribute("aria-label") || trigger.className;
          const controlLabel = control.getAttribute("aria-label") || control.id || control.className || control.tagName;
          overlaps.push(`${triggerLabel} overlaps ${controlLabel}`);
        }
      }
    }

    return {
      triggerCount: triggers.length,
      sizeMismatches,
      hitExpansionMismatches,
      overlaps,
    };
  }, expectedIconSize);

  expect(result.triggerCount, `${label}: expected visible help triggers`).toBeGreaterThan(0);
  expect(result.sizeMismatches, `${label}: visible help icon size`).toEqual([]);
  expect(result.hitExpansionMismatches, `${label}: enlarged touch target`).toEqual([]);
  expect(result.overlaps, `${label}: help hit region overlap`).toEqual([]);
}

for (const viewport of [
  { name: "mobile-390x844", width: 390, height: 844 },
  { name: "desktop-1280x800", width: 1280, height: 800 },
] as const) {
  test(`help tooltip: enlarged hit regions never overlap adjacent controls (${viewport.name})`, async ({ browser }) => {
    const context = await browser.newContext({
      hasTouch: true,
      viewport: { width: viewport.width, height: viewport.height },
    });
    const page = await context.newPage();
    const state = createEmptyEventState();
    state.soundEnabled = false;
    state.participants = [createParticipant({ name: "隔離測試員", rosterId: state.rosters[0].id })];
    const prize = createPrize({ name: "隔離測試獎", totalCount: 1, order: 0 });
    state.prizes = [prize];

    await page.goto("/tools/event-lottery");
    await page.locator(".event-lottery-admin-header").waitFor();
    await page.evaluate(([key, value]) => localStorage.setItem(key, value),
      [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(prepareStagePrize(state, prize.id))]);
    await page.reload();
    await page.locator(".event-lottery-admin-header").waitFor();

    const tabs = page.getByRole("tab");
    const tabCount = await tabs.count();
    expect(tabCount).toBeGreaterThan(0);
    for (let i = 0; i < tabCount; i++) {
      const tab = tabs.nth(i);
      if (await tab.isVisible()) {
        await tab.click();
        await assertHelpHitRegionsIsolated(page, `${viewport.name} console tab #${i}`, 20);
      }
    }

    await page.goto("/tools/event-lottery/stage");
    await page.locator(".event-lottery-stage-advance-button").waitFor();
    await expect(page.locator(".event-lottery-help-trigger")).toHaveCount(0);

    await context.close();
  });
}

for (const revealMode of ["sequential", "batch"] as const) {
  test(`stage remains free of help controls during ${revealMode} reveal`, async ({ page }) => {
    const state = createEmptyEventState();
    state.soundEnabled = false;
    state.animationDurationMs = 2400;
    state.participants = Array.from({ length: 4 }, (_, i) =>
      createParticipant({ name: `自動關閉 ${i}`, rosterId: state.rosters[0].id }));
    const prize = createPrize({
      name: `模式-${revealMode}`,
      totalCount: 3,
      order: 0,
      presentation: { stageTheme: "F", playMode: "semi", revealMode, batchSize: 2 },
    });
    state.prizes = [prize];

    await page.goto("/tools/event-lottery");
    await page.locator(".event-lottery-admin-header").waitFor();
    await page.evaluate(([key, value]) => localStorage.setItem(key, value),
      [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(prepareStagePrize(state, prize.id))]);
    await page.goto("/tools/event-lottery/stage");

    const helpTrigger = page.locator(".event-lottery-help-trigger");
    const bubbles = page.getByRole("tooltip");
    const go = page.locator(".event-lottery-stage-advance-button");
    const names = page.locator(".event-lottery-stage-winner-name");
    const snapshot = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), EVENT_LOTTERY_STORAGE_KEY);

    await go.click();
    await expect(go).toHaveText("揭曉本輪");
    const locked = await snapshot();
    expect(locked.winners).toHaveLength(3);

    await go.click();
    // Wait for deterministic intermediate partial reveal (2 of 3 for batch, 1 of 3 for sequential)
    const intermediateCount = revealMode === "batch" ? 2 : 1;
    await expect(names).toHaveCount(intermediateCount);
    await expect(helpTrigger).toHaveCount(0);
    await expect(bubbles).toHaveCount(0);
    await expect(names).toHaveCount(3);
    await expect(helpTrigger).toHaveCount(0);
    await expect(bubbles).toHaveCount(0);
    expect((await snapshot()).winners).toEqual(locked.winners);
  });
}

for (const [label, totalCount, expectedClass] of [
  ["one", 1, "count-1"],
  ["few", 3, "count-few"],
  ["many", 12, "count-many"],
] as const) {
  test(`cinema: preserves ${label} winner layout and stationary prize image`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const state = createEmptyEventState();
    state.soundEnabled = false;
    state.animationDurationMs = 600;
    state.participants = Array.from({ length: totalCount + 2 }, (_, i) =>
      createParticipant({ name: `得獎者-${i}`, rosterId: state.rosters[0].id }));
    const prize = createPrize({
      name: `版型-${label}`,
      totalCount,
      order: 0,
      presentation: { stageTheme: "F", playMode: "auto", revealMode: "simultaneous" },
    });
    state.prizes = [prize];

    await page.goto("/tools/event-lottery");
    await page.locator(".event-lottery-admin-header").waitFor();
    await page.evaluate(([key, value]) => localStorage.setItem(key, value),
      [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(prepareStagePrize(state, prize.id))]);
    await page.goto("/tools/event-lottery/stage");

    await page.locator(".event-lottery-stage-advance-button").click();
    const list = page.locator(".event-lottery-stage-winner-list");
    await expect(list).toHaveClass(new RegExp(`\\b${expectedClass}\\b`));
    await expect(page.locator(".event-lottery-stage-winner-name")).toHaveCount(totalCount);
    await expect(page.locator(".cinema-art .cinema-still img")).toBeVisible();
    await expect(page.locator(".cinema-still")).toHaveCSS("animation-name", "none");
    const winners = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).winners, EVENT_LOTTERY_STORAGE_KEY);
    expect(winners).toHaveLength(totalCount);
  });
}

test("hold-to-confirm: repeated clicks never delete, only long press executes, drag-off and Escape abort, guarded delete blocks", async ({ page }) => {
  const state = createEmptyEventState();
  state.soundEnabled = false;
  const rosterId = state.rosters[0].id;
  const pKeep = createParticipant({ name: "已中獎保護", employeeId: "E001", rosterId });
  const pHold = createParticipant({ name: "長按刪除對象", employeeId: "E002", rosterId });
  const pKeyboard = createParticipant({ name: "鍵盤長按對象", employeeId: "E003", rosterId });
  state.participants = [pKeep, pHold, pKeyboard];
  const prize = createPrize({ name: "測試獎項", totalCount: 2, order: 0, eligibleRosterIds: [rosterId] });
  prize.drawnCount = 1;
  state.prizes = [prize];
  state.winners = [{
    id: "w-1",
    prizeId: prize.id,
    participantId: pKeep.id,
    participantName: pKeep.name,
    employeeId: pKeep.employeeId,
    department: pKeep.department,
    drawnAt: new Date().toISOString(),
    disqualified: false,
    disqualifiedAt: null,
  }];

  await page.goto("/tools/event-lottery");
  await page.locator(".event-lottery-admin-header").waitFor();
  await page.evaluate(([key, value]) => {
    localStorage.setItem(key, value);
    localStorage.setItem("toolverse:event-lottery:console-tab:v1", "roster");
  }, [EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(state)]);
  await page.reload();
  await page.locator(".event-lottery-table").waitFor();

  const rowButton = (name: string) =>
    page.locator(".event-lottery-table tbody tr", { hasText: name }).locator("button.event-lottery-hold");

  // 1. Guarded delete (participant with winner history): shows error immediately, never enters holding
  const keepBtn = rowButton("已中獎保護");
  await keepBtn.click();
  await expect(page.locator('.toast [role="alert"]')).toContainText("已經有得獎紀錄，無法刪除");
  const warning = page.getByRole("dialog", { name: "操作提醒" });
  await expect(warning).toBeInViewport({ ratio: 1 });
  await warning.getByRole("button", { name: "知道了" }).click();
  await expect(keepBtn).toHaveAttribute("data-hold-state", "idle");

  // 2. Repeated short clicks (including spaced second click and dblclick) NEVER delete
  const holdBtn = rowButton("長按刪除對象");
  await holdBtn.click();
  await expect(holdBtn).toHaveAttribute("data-hold-state", "idle");
  await expect(holdBtn.locator("+ output.event-lottery-hold-status")).toContainText("請持續長按");
  await page.waitForTimeout(400);
  await holdBtn.click();
  await holdBtn.dblclick();
  await expect(holdBtn).toHaveAttribute("data-hold-state", "idle");
  await expect(page.locator(".event-lottery-table tbody tr", { hasText: "長按刪除對象" })).toHaveCount(1);

  // 3. Dragging off mid-hold aborts cleanly without deleting
  const holdBox = (await holdBtn.boundingBox())!;
  await page.mouse.move(holdBox.x + holdBox.width / 2, holdBox.y + holdBox.height / 2);
  await page.mouse.down();
  await expect(holdBtn).toHaveAttribute("data-hold-state", "holding");
  await page.waitForTimeout(300);
  await page.mouse.move(holdBox.x - 40, holdBox.y - 40);
  await page.mouse.up();
  await expect(holdBtn).toHaveAttribute("data-hold-state", "idle");
  await expect(page.locator(".event-lottery-table tbody tr", { hasText: "長按刪除對象" })).toHaveCount(1);

  // 4. Escape mid-hold aborts cleanly without deleting
  await page.mouse.move(holdBox.x + holdBox.width / 2, holdBox.y + holdBox.height / 2);
  await page.mouse.down();
  await expect(holdBtn).toHaveAttribute("data-hold-state", "holding");
  await page.keyboard.press("Escape");
  await expect(holdBtn).toHaveAttribute("data-hold-state", "idle");
  await page.mouse.up();
  await expect(page.locator(".event-lottery-table tbody tr", { hasText: "長按刪除對象" })).toHaveCount(1);

  // 5. Pointer hold >= 1200ms executes deletion
  await page.mouse.move(holdBox.x + holdBox.width / 2, holdBox.y + holdBox.height / 2);
  await page.mouse.down();
  await expect(holdBtn).toHaveAttribute("data-hold-state", "holding");
  await page.waitForTimeout(1300);
  await page.mouse.up();
  await expect(page.locator(".event-lottery-table tbody tr", { hasText: "長按刪除對象" })).toHaveCount(0);

  // 6. Keyboard short presses never delete; keyboard hold (Enter >= 1200ms) executes deletion
  const kbBtn = rowButton("鍵盤長按對象");
  await kbBtn.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  await page.keyboard.press("Enter");
  await expect(page.locator(".event-lottery-table tbody tr", { hasText: "鍵盤長按對象" })).toHaveCount(1);

  await page.keyboard.down("Enter");
  await expect(kbBtn).toHaveAttribute("data-hold-state", "holding");
  await page.waitForTimeout(1300);
  await page.keyboard.up("Enter");
  await expect(page.locator(".event-lottery-table tbody tr", { hasText: "鍵盤長按對象" })).toHaveCount(0);

  // 7. Header "長按重置系統資料": short clicks never reset, holding >= 1200ms resets all data
  const resetAllBtn = page.locator(".event-lottery-admin-header button.event-lottery-hold");
  await resetAllBtn.click();
  await page.waitForTimeout(400);
  await resetAllBtn.click();
  const beforeReset = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), EVENT_LOTTERY_STORAGE_KEY);
  expect(beforeReset.participants).toHaveLength(1);

  const resetBox = (await resetAllBtn.boundingBox())!;
  await page.mouse.move(resetBox.x + resetBox.width / 2, resetBox.y + resetBox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1300);
  await page.mouse.up();
  await expect(page.getByRole("status").filter({ hasText: "已清除所有資料" })).toBeVisible();
  const afterReset = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), EVENT_LOTTERY_STORAGE_KEY);
  expect(afterReset.participants).toHaveLength(0);
  expect(afterReset.winners).toHaveLength(0);
});

