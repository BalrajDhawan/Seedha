import { expect, test, type Page } from '@playwright/test';

import { installFakeBackend, signIn } from './fakeBackend';

/**
 * M8 on the web build: the native update gate (UPD-2) — the blocking "Update needed" screen with only the
 * privacy actions left, the dismissible "update available" banner — and the App updates card in Settings
 * (UPD-1: over-the-air updates are off in web / development builds). The installed native build number is
 * pretended through the native mock (`nativeBuild`), since the web build has none.
 */
const DOWNLOAD = 'https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/abc-123';

async function pretendBuild(page: Page, nativeBuild: number) {
  await page.addInitScript((n) => {
    (window as unknown as { __PHONE_AGENT_MOCK__: unknown }).__PHONE_AGENT_MOCK__ = { nativeBuild: n };
  }, nativeBuild);
}

test('UPD-2: a build below min_native_version is blocked; only download and privacy stay reachable', async ({ page }) => {
  await pretendBuild(page, 2);
  const state = await installFakeBackend(page);
  await signIn(page);
  // The owner raises the minimum; the next launch fetches it.
  state.remoteExtra = { min_native_version: 3, update_download_url: DOWNLOAD };
  await page.reload();
  await expect(page.getByTestId('update-needed')).toBeVisible();
  await expect(page.getByTestId('update-needed-versions')).toContainText('Installed build 2');
  await expect(page.getByTestId('update-needed-versions')).toContainText('needed build 3');
  await expect(page.getByTestId('update-download-url')).toHaveText(DOWNLOAD);
  // Signed in: export and delete stay possible (PRIV-1/2).
  await expect(page.getByTestId('update-export')).toBeVisible();
  await expect(page.getByTestId('update-delete')).toBeVisible();

  // Everything else leads back to the update screen.
  for (const path of ['/settings', '/ai', '/safety', '/']) {
    await page.goto(path);
    await expect(page.getByTestId('update-needed')).toBeVisible();
  }
  // Privacy policy and account deletion are reachable.
  await page.getByTestId('update-privacy').click();
  await expect(page).toHaveURL(/\/legal\/privacy/);
  await page.goto('/update-needed');
  await page.getByTestId('update-delete').click();
  await expect(page).toHaveURL(/\/delete-account/);

  // The owner lowers it again (or this build is updated): back to normal.
  state.remoteExtra = { min_native_version: 1 };
  await page.goto('/');
  await expect(page.getByTestId('service-card')).toBeVisible();
  await expect(page.getByTestId('update-needed')).toHaveCount(0);
});

test('UPD-2: blocked before sign-in too, without export / delete (nothing to export yet)', async ({ page }) => {
  await pretendBuild(page, 2);
  await installFakeBackend(page, { remoteExtra: { min_native_version: 5 } });
  await page.goto('/');
  await expect(page.getByTestId('update-needed')).toBeVisible();
  await expect(page.getByTestId('update-export')).toHaveCount(0);
  await expect(page.getByTestId('update-delete')).toHaveCount(0);
  // No link from the server: the official releases page built into the app.
  await expect(page.getByTestId('update-download-url')).toContainText('https://github.com/');
});

test('UPD-2: a download link outside the official places is ignored (review M8-round1 MUST-1)', async ({ page }) => {
  await pretendBuild(page, 1);
  await installFakeBackend(page, { remoteExtra: { min_native_version: 2, update_download_url: 'https://github.com.evil.io/BalrajDhawan/Seedha/releases' } });
  await page.goto('/');
  await expect(page.getByTestId('update-download-url')).toHaveText('https://github.com/BalrajDhawan/Seedha/releases/latest');
});

test('UPD-2: a recommended build shows a banner; "Not now" hides it until a newer one is recommended', async ({ page }) => {
  await pretendBuild(page, 2);
  const state = await installFakeBackend(page, { remoteExtra: { recommended_native_version: 3, update_download_url: DOWNLOAD } });
  await signIn(page);
  await expect(page.getByTestId('update-banner')).toBeVisible();
  await page.getByTestId('update-banner-dismiss').click();
  await expect(page.getByTestId('update-banner')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('service-card')).toBeVisible();
  await expect(page.getByTestId('update-banner')).toHaveCount(0);
  state.remoteExtra = { recommended_native_version: 4 };
  await page.reload();
  await expect(page.getByTestId('update-banner')).toBeVisible();
});

test('UPD-1: Settings shows the build line; over-the-air updates are off in the web build', async ({ page }) => {
  await pretendBuild(page, 2);
  await installFakeBackend(page);
  await signIn(page);
  await page.goto('/settings');
  await expect(page.getByTestId('updates-info')).toHaveText('Build 2 · built-in code');
  await expect(page.getByTestId('updates-check')).toHaveCount(0);
  // Not blocked: the update screen is not reachable.
  await page.goto('/update-needed');
  await expect(page.getByTestId('service-card')).toBeVisible();
});
