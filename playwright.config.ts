import { defineConfig, devices } from '@playwright/test';

process.env.TZ = 'Europe/Madrid';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  workers: 2,
  reporter: 'line',
  use: {
    ...devices['iPhone 15'],
    browserName: 'chromium',
    baseURL: 'http://localhost:4173/',
    timezoneId: 'Europe/Madrid',
    locale: 'en-GB',
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
