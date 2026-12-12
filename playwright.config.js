import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173/study_game/storybook/";

export default defineConfig({
  testDir: "./tests/browser",
  workers: 2,
  timeout: 35_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL,
    browserName: "chromium",
    locale: "ko-KR",
    viewport: { width: 320, height: 720 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: { executablePath: process.env.STORYBOOK_CHROMIUM },
  },
  webServer: {
    command: "npm exec -- vite preview --host 127.0.0.1 --port 4173 --strictPort",
    url: baseURL,
    timeout: 15_000,
  },
});
