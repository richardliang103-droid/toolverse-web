# Lottery Stage Themes Implementation Plan

> **For Hermes:** Execute this plan locally by default. Use subagent-driven-development only when the user explicitly requests delegation or a Kanban workflow.

**Goal:** 讓後台預告一輪怎麼公布，前台照設定演出，不以批次重抽。

**Architecture:** 由 lib/event-lottery.ts 決定時間與人數。鎖內寫入一次，半自動第二次只釋放同一 drawId。投影頁才載入圖層。

**Tech Stack:** TypeScript, Next.js, Canvas 2D, node:test, Playwright.

---

1. tests/event-lottery.test.mjs：先斷言 3 名逐一可見數為 [1,2,3]，每批 2 人為 [2,3]，一次為 [3]；半自動刷新後仍為 0。`node --experimental-strip-types --test tests/event-lottery.test.mjs` 預期紅燈。修改 lib/event-lottery.ts 正規化與時間函數，重跑應全綠。
2. app/tools/event-lottery/{actions.ts,settings-tab.tsx,draw-tab.tsx,event-lottery-console.tsx}：檢查低人數與 20 人預告，兩頁共用設定，半自動可由控台或舞台接續。lib/event-lottery-remote{,-types}.ts 加入 reveal 動作，測試 tests/event-lottery-remote.test.mjs。
3. app/tools/event-lottery/stage/event-lottery-stage.tsx 與 event-lottery.css：預設保留經典，另選三主題。測試同一瀏覽器後台與舞台，刷新、連按、全自動單次，檢查 winnerIds 不變、背景及投影無表單。
4. `npm run test:unit`、`npx tsc --noEmit -p tsconfig.json`、`node node_modules/eslint/bin/eslint.js` 指定本次原始碼、`npm run build:vercel`、localhost:3123 雙分頁。只提交本機功能分支。
