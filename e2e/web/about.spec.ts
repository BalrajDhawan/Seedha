import { expect, test, type Page } from '@playwright/test';

import { installFakeBackend, signIn } from './fakeBackend';

/**
 * M9 OSS-4 on the web build: the About screen shows the official signing-certificate fingerprint (not published
 * yet in this build), the certificate the installed copy is signed with (pretended through the native mock),
 * the official download places and how to check an APK. Licence and source link (OSS-1).
 */
const FP = 'BA:78:16:BF:8F:01:CF:EA:41:41:40:DE:5D:AE:22:23:B0:03:61:A3:96:17:7A:9C:B4:10:FF:61:F2:00:15:AD';

async function pretendCert(page: Page, certs: string[]) {
  await page.addInitScript((c) => {
    (window as unknown as { __PHONE_AGENT_MOCK__: unknown }).__PHONE_AGENT_MOCK__ = { signingCerts: c };
  }, certs);
}

test('OSS-4: About shows the fingerprints, official links and how to verify', async ({ page }) => {
  await pretendCert(page, [FP]);
  await installFakeBackend(page);
  await signIn(page);
  await page.goto('/settings');
  await page.getByTestId('go-about').click();
  await expect(page.getByTestId('about-screen')).toBeVisible();
  await expect(page.getByTestId('about-version')).toContainText('Version');
  // No official fingerprint is published in this build yet: said plainly, never a made-up value.
  await expect(page.getByTestId('about-official-fp')).toContainText('Not published yet');
  await expect(page.getByTestId('about-installed-fp')).toHaveText(FP);
  await expect(page.getByTestId('about-signing-result')).toContainText('nothing to compare');
  await expect(page.getByTestId('about-verify')).toContainText('https://github.com/BalrajDhawan/Seedha/releases');
  await expect(page.getByTestId('about-verify')).toContainText('https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds');
  await expect(page.getByTestId('about-verify')).toContainText('sha256sum');
  await expect(page.getByTestId('about-verify')).toContainText('apksigner verify --print-certs');
  await expect(page.getByTestId('about-oss')).toContainText('Apache-2.0');
  await expect(page.getByTestId('about-source')).toHaveText('https://github.com/BalrajDhawan/Seedha');
  await page.getByTestId('about-collect').click();
  await expect(page.getByTestId('collect-screen')).toBeVisible();
});

test('OSS-4: without a certificate from the phone, About says so (old APKs, web)', async ({ page }) => {
  await installFakeBackend(page);
  await page.goto('/about');
  await expect(page.getByTestId('about-installed-fp')).toContainText('could not tell');
  await expect(page.getByTestId('about-signing-result')).toHaveText('Nothing to compare.');
});
