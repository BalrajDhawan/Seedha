import { defineConfig } from '@playwright/test';

/**
 * UI tests on the Expo web build (native module mocked by src/native/mock.ts).
 * `npm run test:web` exports a development web build (APP_VARIANT=development, so the
 * Debug screen exists)  to dist/ and serves it on port 8089.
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
    command:
      // Fake backend URL + key (not secrets): every request to it is answered by e2e/web/fakeBackend.ts.
      // cross-env: the same command works on Windows (carried forward 4).
      // --clear: always rebuild the bundle. Metro's cache can keep an old app config (e.g. the version) and make
      // a local run pass while CI, which starts without a cache, fails.
      'npx cross-env APP_VARIANT=development EXPO_PUBLIC_SUPABASE_URL=https://backend.test EXPO_PUBLIC_SUPABASE_ANON_KEY=test-anon-key expo export -p web --output-dir dist --clear && node e2e/web/serve.js dist 8089',
    url: 'http://127.0.0.1:8089',
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
  },
});
