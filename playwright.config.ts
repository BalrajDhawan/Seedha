import { defineConfig } from '@playwright/test';

/**
 * UI tests on the Expo web build (native module mocked by src/native/mock.ts).
 * `npm run test:web` exports the web build to dist/ and serves it on port 8089.
 */
export default defineConfig({
  testDir: './e2e/web',
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:8089',
    // Uses the system Chrome when present (cloud VM); otherwise `npx playwright install chromium`.
    channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome',
  },
  webServer: {
    command: 'npx expo export -p web --output-dir dist >/dev/null && node e2e/web/serve.js dist 8089',
    url: 'http://127.0.0.1:8089',
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
  },
});
