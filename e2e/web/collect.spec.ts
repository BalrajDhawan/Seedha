import { expect, test } from '@playwright/test';

import { installFakeBackend, signIn } from './fakeBackend';

/**
 * M9 OSS-7 on the web build: "What we collect" lists what is sent, and its ONE switch turns usage numbers and
 * crash reports off (saved on the account + logged as a consent record), from Settings and from the consent
 * screen; an "off" that could not be saved stays off on the phone and reaches the server later (profile + consent record).
 */
test('OSS-7: Settings → What we collect: the list and one switch (off and on again)', async ({ page }) => {
  const state = await installFakeBackend(page);
  await signIn(page);
  await page.goto('/settings');
  await page.getByTestId('go-collect').click();
  await expect(page.getByTestId('collect-screen')).toBeVisible();
  for (const id of ['tasks', 'ai_calls', 'setup', 'crash', 'command_text', 'account', 'consents', 'device', 'never']) {
    await expect(page.getByTestId(`collect-${id}`)).toBeVisible();
  }
  await expect(page.getByTestId('collect-never')).toContainText('what is on your screen');
  await expect(page.getByRole('switch')).toHaveCount(1);

  const sw = page.getByTestId('analytics-switch');
  await expect(page.getByTestId('analytics-value')).toHaveText('On');
  await sw.click();
  await expect(page.getByTestId('analytics-value')).toHaveText('Off');
  await expect(page.getByTestId('analytics-msg')).toContainText('crash reports stopped');
  expect(state.profile.analytics_enabled).toBe(false);
  await expect.poll(() => state.consents.filter((c) => c.kind === 'analytics').map((c) => c.accepted)).toEqual([false]);

  // Remembered after a restart (server + phone agree).
  await page.reload();
  await expect(page.getByTestId('analytics-value')).toHaveText('Off');

  await page.getByTestId('analytics-switch').click();
  await expect(page.getByTestId('analytics-value')).toHaveText('On');
  expect(state.profile.analytics_enabled).toBe(true);
  await expect.poll(() => state.consents.filter((c) => c.kind === 'analytics').map((c) => c.accepted)).toEqual([false, true]);
});

test('OSS-7: reachable from the consent screen before agreeing; back to consent afterwards', async ({ page }) => {
  const state = await installFakeBackend(page);
  await signIn(page, { acceptConsent: false });
  await page.getByTestId('consent-collect-link').click();
  await expect(page.getByTestId('collect-screen')).toBeVisible();
  await page.getByTestId('analytics-switch').click();
  await expect(page.getByTestId('analytics-value')).toHaveText('Off');
  expect(state.profile.analytics_enabled).toBe(false);
  await page.goBack();
  await expect(page.getByTestId('consent-screen')).toBeVisible();
});

test('OSS-7: offline "off" stays off on the phone and is saved on the server at the next launch', async ({ page }) => {
  const state = await installFakeBackend(page);
  await signIn(page);
  await page.goto('/collect');
  state.failProfilePatch = true;
  await page.getByTestId('analytics-switch').click();
  await expect(page.getByTestId('analytics-value')).toHaveText('Off');
  await expect(page.getByTestId('analytics-msg')).toContainText('Off on this phone');
  expect(state.profile.analytics_enabled).toBe(true); // the server did not get it

  // Next launch, still offline: the phone's "off" wins over the server's older "on".
  await page.reload();
  await expect(page.getByTestId('analytics-value')).toHaveText('Off');

  // Back online: the app saves "off" on the server by itself.
  state.failProfilePatch = false;
  await page.reload();
  await expect.poll(() => state.profile.analytics_enabled).toBe(false);
  await expect(page.getByTestId('analytics-value')).toHaveText('Off');
  // The withdrawal is logged as a consent record when the server confirms it (review M9-round1 MUST-1).
  await expect.poll(() => state.consents.filter((c) => c.kind === 'analytics').map((c) => c.accepted)).toEqual([false]);
});

test('OSS-7: signed out, the screen only explains (nothing is sent)', async ({ page }) => {
  await installFakeBackend(page);
  await page.goto('/collect');
  await expect(page.getByTestId('collect-signed-out')).toBeVisible();
  await expect(page.getByRole('switch')).toHaveCount(0);
});
