// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Deno entry points are checked with `npm run check:functions` (deno check) instead.
    ignores: ['supabase/functions/*/index.ts', 'dist/*', 'android/*', 'ios/*', 'sandbox-target-app/*', 'coverage/*', 'playwright-report/*', 'test-results/*'],
  },
  {
    files: ['scripts/**/*.js', 'e2e/web/serve.js'],
    languageOptions: { globals: { __dirname: 'readonly', require: 'readonly', module: 'writable', process: 'readonly', console: 'readonly' } },
  },
  {
    files: ['tests/**/*.ts', 'e2e/**/*.ts'],
    languageOptions: { globals: { jest: 'readonly', describe: 'readonly', it: 'readonly', expect: 'readonly', beforeEach: 'readonly' } },
  },
]);
