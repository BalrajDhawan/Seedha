import { expect, test } from '@playwright/test';

import { BACKEND, installFakeBackend, signIn } from './fakeBackend';

test.describe('ONB-1 sign in', () => {
  test('signed-out users land on sign-in; email code flow signs in', async ({ page }) => {
    const state = await installFakeBackend(page);
    await page.goto('/');
    await expect(page.getByTestId('google-sign-in')).toBeVisible();
    await expect(page.getByTestId('send-code')).toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('email-input').fill('  Owner@Example.com ');
    await page.getByTestId('send-code').click();
    await expect(page.getByTestId('code-input')).toBeVisible();
    expect(state.otpRequests).toEqual(['owner@example.com']);

    await page.getByTestId('code-input').fill('000000');
    await page.getByTestId('verify-code').click();
    await expect(page.getByTestId('sign-in-error')).toHaveText(/wrong or has expired/);

    await page.getByTestId('code-input').fill('123456');
    await page.getByTestId('verify-code').click();
    await expect(page.getByTestId('consent-screen')).toBeVisible();
    await expect.poll(() => state.devices.length).toBe(1);
  });

  test('session survives a reload (app restart)', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await page.reload();
    await expect(page.getByTestId('service-card')).toBeVisible();
    await expect(page.getByTestId('email-input')).toHaveCount(0);
  });

  test('sign out returns to sign-in, and protected pages stay closed', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await page.goto('/settings');
    await expect(page.getByTestId('account-email')).toContainText('owner@example.com');
    await page.getByTestId('sign-out').click();
    await page.goto('/');
    await expect(page.getByTestId('email-input')).toBeVisible();
  });

  test('Continue with Google uses PKCE (S256) and exchanges a one-time code', async ({ page }) => {
    const state = await installFakeBackend(page);
    await page.goto('/');
    await page.getByTestId('google-sign-in').click();
    await expect(page.getByTestId('consent-screen')).toBeVisible();
    const url = new URL(state.googleAuthorizeUrls[0]!);
    expect(url.origin).toBe(BACKEND);
    expect(url.searchParams.get('provider')).toBe('google');
    expect(url.searchParams.get('redirect_to')).toMatch(/^http:\/\/127\.0\.0\.1:8089/);
    expect(url.searchParams.get('code_challenge_method')).toBe('s256');
    expect(url.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(state.pkceExchanges).toEqual([{ authCode: 'pkce-code-1', verifierMatched: true }]);
  });

  test('an emailed sign-in link (no code in the email) signs in on the same device', async ({ page }) => {
    const state = await installFakeBackend(page);
    await page.goto('/');
    await page.getByTestId('email-input').fill('owner@example.com');
    await page.getByTestId('send-code').click();
    await expect(page.getByText(/tap the link on this phone/)).toBeVisible();
    const link = state.emailLinks[0]!;
    expect(link).toMatch(/^http:\/\/127\.0\.0\.1:8089\/auth-callback\?code=email-link-1$/);
    await page.goto(link);
    await expect(page.getByTestId('consent-screen')).toBeVisible();
    expect(state.pkceExchanges).toEqual([{ authCode: 'email-link-1', verifierMatched: true }]);
  });

  test('a sign-in link with an error shows a message instead of spinning', async ({ page }) => {
    await installFakeBackend(page);
    await page.goto('/auth-callback?error=access_denied&error_description=Email+link+is+invalid+or+has+expired');
    await expect(page.getByTestId('auth-callback')).toContainText('link has expired');
  });

  test('tokens placed in the URL (implicit flow) do not sign anyone in', async ({ page }) => {
    await installFakeBackend(page);
    await page.goto('/#access_token=stolen.token.value&refresh_token=stolen&token_type=bearer&expires_in=3600');
    await expect(page.getByTestId('email-input')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('email-input')).toBeVisible();
  });
});

test.describe('ONB-3 consent', () => {
  test('cannot be skipped; accepting records kind + version + timestamp', async ({ page }) => {
    const state = await installFakeBackend(page);
    await signIn(page, { acceptConsent: false });
    await page.goto('/');
    await expect(page.getByTestId('consent-screen')).toBeVisible();
    await expect(page.getByTestId('service-card')).toHaveCount(0);
    await expect(page.getByTestId('consent-screen')).toContainText('AI provider');
    await expect(page.getByTestId('consent-screen')).toContainText('Not');
    await page.getByTestId('consent-accept').click();
    // A new user goes on to phone setup (ONB-2).
    await expect(page.getByTestId('permissions-screen')).toBeVisible();
    expect(state.consents).toHaveLength(1);
    expect(state.consents[0]).toMatchObject({ kind: 'agent_data', version: '2026-12-17', accepted: true });
    expect(state.consents[0]!.created_at).toBeTruthy();
  });

  test('a returning user who already agreed is not asked again', async ({ page }) => {
    await installFakeBackend(page, {
      consents: [{ kind: 'agent_data', version: '2026-12-17', accepted: true, created_at: '2026-12-17T00:00:00Z' }],
    });
    await page.goto('/');
    await page.getByTestId('email-input').fill('owner@example.com');
    await page.getByTestId('send-code').click();
    await page.getByTestId('code-input').fill('123456');
    await page.getByTestId('verify-code').click();
    // Not asked for consent again; straight on to phone setup (new browser = first run on this phone).
    await expect(page.getByTestId('permissions-screen')).toBeVisible();
    await expect(page.getByTestId('consent-screen')).toHaveCount(0);
  });

  test('an older consent version asks again', async ({ page }) => {
    await installFakeBackend(page, {
      consents: [{ kind: 'agent_data', version: '2020-01-01', accepted: true, created_at: '2020-01-01T00:00:00Z' }],
    });
    await signIn(page, { acceptConsent: false });
    await expect(page.getByTestId('consent-screen')).toBeVisible();
  });

  test('shows an error and stays on consent if saving fails', async ({ page }) => {
    await installFakeBackend(page, { failConsentInsert: true });
    await signIn(page, { acceptConsent: false });
    await page.getByTestId('consent-accept').click();
    await expect(page.getByTestId('consent-error')).toBeVisible();
    await expect(page.getByTestId('consent-screen')).toBeVisible();
  });
});

test.describe('PRIV-1..3 privacy', () => {
  test('privacy policy and terms are reachable before and after sign-in', async ({ page }) => {
    await installFakeBackend(page);
    await page.goto('/');
    await page.getByRole('link', { name: 'Privacy policy' }).click();
    await expect(page.getByTestId('legal-privacy')).toContainText('DPDP');
    await expect(page.getByTestId('legal-privacy')).toContainText('GDPR');
    await expect(page.getByTestId('legal-privacy')).not.toContainText('{{APP_NAME}}');
    await signIn(page);
    await page.goto('/settings');
    await page.getByTestId('go-terms').click();
    await expect(page.getByTestId('legal-terms')).toContainText('Apache License 2.0');
  });

  test('export my data downloads a JSON file', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await page.goto('/settings');
    const download = page.waitForEvent('download');
    await page.getByTestId('export-data').click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^my-data-\d{4}-\d{2}-\d{2}\.json$/);
    const content = JSON.parse(await (await import('fs')).promises.readFile((await file.path())!, 'utf8'));
    expect(content.tasks).toHaveLength(1);
    await expect(page.getByTestId('export-result')).toContainText('1 tasks');
  });

  test('delete my account needs DELETE typed, calls the function, wipes the phone', async ({ page }) => {
    const state = await installFakeBackend(page);
    await signIn(page);
    await page.goto('/settings');
    await page.getByTestId('go-delete').click();
    await expect(page.getByTestId('delete-confirm')).toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('delete-confirm-input').fill('delete');
    await expect(page.getByTestId('delete-confirm')).toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('delete-confirm-input').fill('DELETE');
    await page.getByTestId('delete-confirm').click();
    await expect(page.getByTestId('email-input')).toBeVisible();
    expect(state.deleteCalls).toEqual([{ confirm: 'DELETE' }]);
    const keys = await page.evaluate(() => Object.keys(window.localStorage));
    expect(keys).toEqual([]);
  });

  test('settings shows the remote config version fetched from the server', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await page.goto('/settings');
    await expect(page.getByTestId('remote-config-info')).toContainText('version 11');
  });
});
