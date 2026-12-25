# Presenter controls Implementation Plan

> **For Hermes:** Execute this plan locally by default. Use subagent-driven-development only when the user explicitly requests delegation or a Kanban workflow.

**Goal:** Avoid accidental button reactivation and long still frames without changing winners.

**Architecture:** Pointer-only focus release; store the reduced delay once in the round. Keep the React text renderer and test literal markup.

**Tech Stack:** Next.js, React, Playwright / Chrome.

---
### Task 1: Reproduce in e2e/event-lottery-stage.spec.ts
1. Click fullscreen, press Space, assert fullscreen plus one draw. Check console tab + Enter and reduced auto/semi with literal names. Run Playwright against Next production before fixes; expect retained focus and excessive delay.
2. In app/tools/event-lottery/{stage/event-lottery-stage.tsx,event-lottery-console.tsx,presentation-controls.tsx} release only focused pointer controls (detail > 0); retain keyboard, input and dialog guards. In actions.ts pass reduced motion to lib/event-lottery.ts; cap reveal lead at 600ms, without mutating settings.
3. Run npm run test:unit, tsc --noEmit, eslint on changes, npm run build:vercel and repeat Chrome tests. Expect all green. Commit only these changes.
### Task 2: Production
Verify production base and protected settings, review exact manifest with isolated second opinion. Only with approval deploy to existing production, then verify identity, behavior and protection. Do not push Git or change settings.
