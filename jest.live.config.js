/**
 * OPT-IN live AI tests (real provider APIs). Not part of `npm test`.
 * Run: `npm run test:live` (sets LIVE_AI=1; needs GEMINI_API_KEY in the environment).
 * Provider-side 429 / 5xx / timeouts are reported as INCONCLUSIVE, not failures.
 */
module.exports = {
  projects: [
    {
      displayName: 'live',
      preset: 'jest-expo/node',
      testMatch: ['<rootDir>/tests/live/**/*.live.test.ts'],
    },
  ],
};
