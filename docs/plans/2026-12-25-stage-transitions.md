# Stage transitions Implementation Plan

> **For Hermes:** Execute locally; no delegation, pushes or deployment.

**Goal:** 保留 v3，讓離線 v4 與 ToolVerse 前台共用 D–G 過場和 E/F/G 節奏。

**Architecture:** Canvas 2D 只接收時間、顯示樣本和張數。視覺掃描不參與抽獎。沿用現有計時及後台。

**Tech Stack:** Next.js / React / node:test / Playwright。

1. 在 tests/event-lottery.test.mjs 以 node --experimental-strip-types --test tests/event-lottery.test.mjs 驗證 350ms、半自動等待、減少動態、掃描範圍與鎖定，先紅後綠。
2. 改 app/tools/event-lottery/stage/prize-effects.js 的共用時間與 E/F/G 繪圖，theme-renderer.js、theme-scene.tsx、event-lottery-stage.tsx 和 event-lottery.css 銜接名單。同步離線 HTML。
3. npm run test:unit、tsc --noEmit、eslint、npm run build:vercel。以 Chrome 驗證投影與控制台、手機寬度、跳過、重播與等待，核對畫格後僅本機提交。
