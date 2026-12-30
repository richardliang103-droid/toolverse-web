import { defineConfig, devices } from "@playwright/test";

const production = process.env.E2E_NEXT === "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : 1,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: production ? [
    { name: "next-chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "next-android", use: { ...devices["Pixel 5"] } },
    { name: "next-webkit", use: { ...devices["Desktop Safari"] } },
  ] : [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: production ? "npx next start --hostname 127.0.0.1 --port 4173" : "npm run build && npm run start -- --port 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !production && !process.env.CI,
    timeout: 120_000,
  },
});
