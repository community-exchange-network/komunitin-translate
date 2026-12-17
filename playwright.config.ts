import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  timeout: 35000,
  expect: { timeout: 6000 },
  use: {
    baseURL: process.env.APP_URL || 'http://127.0.0.1:8787',
    channel: 'chrome',
    viewport: { width: 1366, height: 768 },
    screenshot: 'only-on-failure',
  },
  webServer: process.env.APP_URL
    ? undefined
    : { command: 'npm run worker', url: 'http://127.0.0.1:8787', reuseExistingServer: true },
})
