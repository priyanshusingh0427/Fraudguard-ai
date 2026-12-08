import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end smoke tests. They expect the FastAPI backend on :8000 with a
 * trained model (real or `--profile demo`). The preview server proxies /api.
 *
 *   npm run build && npm run test:e2e
 *
 * Set PLAYWRIGHT_CHROME_PATH to use a system Chrome instead of a downloaded browser.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: process.env.PLAYWRIGHT_CHROME_PATH
          ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH }
          : {},
      },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: 'npm run preview -- --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
})
