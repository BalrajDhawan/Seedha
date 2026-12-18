import { expect, test } from '@playwright/test';

import { APP_VERSION } from '../../app.config';

import { installFakeBackend, signIn } from './fakeBackend';

test.beforeEach(async ({ page }) => {
  await installFakeBackend(page);
});

test('home shows the accessibility service as OFF on web (native module mocked)', async ({ page }) => {
  await signIn(page);
  await expect(page.getByTestId('service-state')).toHaveText(/OFF/);
  await expect(page.getByTestId('run-demo')).toHaveAttribute('aria-disabled', 'true');
});

test('tapping the version 7 times opens the Debug screen (dev build), even before sign-in', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('sign-in-settings').click();
  const version = page.getByTestId('version');
  // The version comes from app.config.ts (APP_VERSION), never hard-coded here, so a version bump can't break this test.
  await expect(version).toContainText(`Version ${APP_VERSION} (development)`);
  for (let i = 0; i < 6; i += 1) await version.click();
  await expect(page.getByTestId('debug-hint')).toHaveText('1 more taps for Debug');
  await version.click();
  await expect(page.getByTestId('debug-screen')).toBeVisible();
  await expect(page.getByTestId('agt9-both')).toBeVisible();
  await expect(page.getByTestId('send-report')).toHaveAttribute('aria-disabled', 'true');
  // ANL-3: the test build has no Sentry DSN, so crash reporting is off and nothing is sent.
  await page.getByTestId('test-crash').click();
  await expect(page.getByTestId('debug-message')).toHaveText('Crash reporting is off in this build (no Sentry DSN, or consent not given).');
});

test('six taps are not enough', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('sign-in-settings').click();
  for (let i = 0; i < 6; i += 1) await page.getByTestId('version').click();
  await expect(page.getByTestId('debug-screen')).toHaveCount(0);
});
