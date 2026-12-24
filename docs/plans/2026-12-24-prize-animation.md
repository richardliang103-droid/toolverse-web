# Prize-specific animation Implementation Plan

> **For Hermes:** Execute this plan locally by default. Use subagent-driven-development only when the user explicitly requests delegation or a Kanban workflow.

**Goal:** 獎項逐欄覆寫活動設定，A–G 和經典均可選。

**Architecture:** lib/event-lottery.ts 合併活動設定與獎項差異，抽選時固定演出快照。Canvas 只接收時間、主題及候選顯示用姓名，不接觸得獎資料。

**Tech Stack:** Next.js, React, TypeScript, Canvas 2D, node:test, Playwright.

---

1. tests/event-lottery.test.mjs 先測 `resolvePresentation(state, prize.id)`：沿用、還原、備份、錯誤值、半自動與穩定快照。`node --experimental-strip-types --test tests/event-lottery.test.mjs` 先失敗，再實作 lib/event-lottery.ts 重跑。
2. app/tools/event-lottery/{prizes-tab,draw-tab,event-lottery-console,presentation-controls}.tsx 共用可逐欄沿用的表單，測新增及既有獎項切換；stage/{theme-scene,event-lottery-stage}.tsx 從同一函式取值。
3. stage/{prize-effects,theme-renderer}.js 及 event-lottery.css：D 像素扭蛋、E 星際穿梭、F 金庫、G 光牆。測待機、動畫、等待揭曉與重載。同步離線預演。
4. `npm run test:unit`、`npx --no-install tsc --noEmit -p tsconfig.json`、`node node_modules/eslint/bin/eslint.js` 檢查修改檔，`npm run build:vercel`，雙分頁 localhost 與 390px 預演，僅本機提交。
