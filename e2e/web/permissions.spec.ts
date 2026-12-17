import { expect, test, type Page } from '@playwright/test';

import { installFakeBackend, signIn } from './fakeBackend';

/**
 * M2: ONB-2 permission checklist, ONB-4 sample commands, PRIV-4 text and display.
 * The native module is mocked on web; `window.__PHONE_AGENT_MOCK__` (src/native/mock.ts)
 * lets a test pretend a permission is on and records which system screen the app opened.
 */
type Perms = Record<string, unknown>;

const ALL_ON: Perms = {
  accessibilityInSettings: true,
  accessibilityConnected: true,
  restrictedSettings: 'allowed',
  microphone: true,
  notifications: true,
  batteryUnrestricted: true,
};

async function presetPhone(page: Page, permissions: Perms) {
  await page.addInitScript((p) => {
    (window as unknown as { __PHONE_AGENT_MOCK__: unknown }).__PHONE_AGENT_MOCK__ = { permissions: p };
  }, permissions);
}

/** The user changes something in Android Settings, then comes back to the app. */
async function changeOnPhoneAndReturn(page: Page, permissions: Perms) {
  await page.evaluate((p) => {
    const w = window as unknown as { __PHONE_AGENT_MOCK__: { permissions?: Perms } };
    w.__PHONE_AGENT_MOCK__.permissions = { ...w.__PHONE_AGENT_MOCK__.permissions, ...p };
    document.dispatchEvent(new Event('visibilitychange'));
  }, permissions);
}

const opened = (page: Page) =>
  page.evaluate(() => (window as unknown as { __PHONE_AGENT_MOCK__?: { opened?: string[] } }).__PHONE_AGENT_MOCK__?.opened ?? []);

test.describe('ONB-2 guided permission setup', () => {
  test('a new user lands on the checklist after consent; every step shows ✗ on a fresh phone; home is locked', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page, { finishSetup: false });
    await expect(page.getByTestId('perm-progress')).toHaveText('0 of 5 ready');
    for (const id of ['restrictedSettings', 'accessibility', 'microphone', 'notifications', 'battery']) {
      await expect(page.getByTestId(`perm-${id}-state`)).toHaveText('✗ Not yet');
      await expect(page.getByTestId(`perm-${id}-fix`)).toBeVisible();
    }
    await expect(page.getByTestId('perm-accessibility')).toContainText('(required)');
    await expect(page.getByTestId('perm-required-note')).toBeVisible();
    await expect(page.getByTestId('perm-continue')).toHaveText('Skip for now');
    // Home (where tasks start) is not reachable until setup is finished or skipped.
    await page.goto('/');
    await expect(page.getByTestId('permissions-screen')).toBeVisible();
    await expect(page.getByTestId('service-card')).toHaveCount(0);
  });

  test('shows the real state of each permission (✓/✗)', async ({ page }) => {
    await presetPhone(page, { microphone: true, batteryUnrestricted: true, restrictedSettings: 'allowed' });
    await installFakeBackend(page);
    await signIn(page, { finishSetup: false });
    await expect(page.getByTestId('perm-progress')).toHaveText('3 of 5 ready');
    await expect(page.getByTestId('perm-microphone-state')).toHaveText('✓ Done');
    await expect(page.getByTestId('perm-battery-state')).toHaveText('✓ Done');
    await expect(page.getByTestId('perm-restrictedSettings-state')).toHaveText('✓ Done');
    await expect(page.getByTestId('perm-accessibility-state')).toHaveText('✗ Not yet');
    await expect(page.getByTestId('perm-notifications-state')).toHaveText('✗ Not yet');
    await expect(page.getByTestId('perm-microphone-fix')).toHaveCount(0);
  });

  test('Android 12 phone: restricted settings is "not needed"', async ({ page }) => {
    await presetPhone(page, { sdkInt: 31, restrictedSettings: 'not_needed' });
    await installFakeBackend(page);
    await signIn(page, { finishSetup: false });
    await expect(page.getByTestId('perm-restrictedSettings-state')).toHaveText('✓ Not needed on this phone');
    await expect(page.getByTestId('perm-progress')).toHaveText('1 of 5 ready');
  });

  test('buttons open the right Android screen, and the state is re-checked when the user comes back', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page, { finishSetup: false });
    await expect(page.getByTestId('perm-restrictedSettings')).toContainText('Allow restricted settings');
    await expect(page.getByTestId('perm-restrictedSettings')).toContainText('⋮');
    await page.getByTestId('perm-restrictedSettings-fix').click();
    await page.getByTestId('perm-accessibility-fix').click();
    await page.getByTestId('perm-battery-fix').click();
    await page.getByTestId('perm-notifications-fix').click();
    expect(await opened(page)).toEqual(['appDetails', 'accessibility', 'battery', 'notifications']);

    // Switched on in Settings but Android has not started the service yet.
    await changeOnPhoneAndReturn(page, { accessibilityInSettings: true, restrictedSettings: 'allowed' });
    await expect(page.getByTestId('perm-accessibility-state')).toHaveText('✗ Not yet');
    await expect(page.getByTestId('perm-accessibility-note')).toContainText('off and on again');
    await expect(page.getByTestId('perm-restrictedSettings-state')).toHaveText('✓ Done');

    await changeOnPhoneAndReturn(page, { accessibilityConnected: true });
    await expect(page.getByTestId('perm-accessibility-state')).toHaveText('✓ Done');
    await expect(page.getByTestId('perm-required-note')).toHaveCount(0);
    await expect(page.getByTestId('perm-continue')).toHaveText('Continue');

    // Turned off again in Settings → ✗ again (no stale ✓).
    await changeOnPhoneAndReturn(page, { accessibilityInSettings: false, accessibilityConnected: false });
    await expect(page.getByTestId('perm-accessibility-state')).toHaveText('✗ Not yet');
  });

  test('"Check again" re-reads the phone', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page, { finishSetup: false });
    await page.evaluate(() => {
      const w = window as unknown as { __PHONE_AGENT_MOCK__: { permissions?: Perms } };
      w.__PHONE_AGENT_MOCK__.permissions = { notifications: true };
    });
    await page.getByTestId('perm-recheck').click();
    await expect(page.getByTestId('perm-notifications-state')).toHaveText('✓ Done');
  });

  for (const [manufacturer, brand, label, component] of [
    ['Xiaomi', 'Redmi', 'Xiaomi, Redmi and POCO', 'com.miui.securitycenter/'],
    ['OPPO', 'realme', 'Oppo and Realme', 'com.coloros.safecenter/'],
    ['vivo', 'vivo', 'Vivo and iQOO', 'com.vivo.permissionmanager/'],
    ['samsung', 'samsung', 'Samsung', 'com.samsung.android.lool/'],
    ['OnePlus', 'OnePlus', 'OnePlus', 'com.oneplus.security/'],
  ] as const) {
    test(`battery tips for ${manufacturer} (${brand})`, async ({ page }) => {
      await presetPhone(page, { manufacturer, brand });
      await installFakeBackend(page);
      await signIn(page, { finishSetup: false });
      await expect(page.getByTestId('oem-label')).toContainText(label);
      await page.getByTestId('oem-open').click();
      expect((await opened(page)).some((o) => o.startsWith(`component:${component}`))).toBe(true);
    });
  }

  test('battery ✓ on a Samsung still points to the phone-maker steps; not on a Pixel', async ({ page }) => {
    await presetPhone(page, { manufacturer: 'samsung', brand: 'samsung', batteryUnrestricted: true });
    await installFakeBackend(page);
    await signIn(page, { finishSetup: false });
    await expect(page.getByTestId('perm-battery-state')).toHaveText('✓ Done');
    await expect(page.getByTestId('perm-battery-oem-note')).toContainText('Also check the extra steps below');
    await page.evaluate(() => {
      const w = window as unknown as { __PHONE_AGENT_MOCK__: { permissions?: Perms } };
      w.__PHONE_AGENT_MOCK__.permissions = { manufacturer: 'Google', brand: 'google', batteryUnrestricted: true };
    });
    await page.getByTestId('perm-recheck').click();
    await expect(page.getByTestId('perm-battery-oem-note')).toHaveCount(0);
  });

  test('other phones get general battery tips and App info', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page, { finishSetup: false });
    await expect(page.getByTestId('oem-label')).toContainText('Your phone');
    await page.getByTestId('oem-open').click();
    expect(await opened(page)).toEqual(['appDetails']);
  });

  test('tasks cannot start until Accessibility is on', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await expect(page.getByTestId('setup-banner')).toBeVisible();
    await expect(page.getByTestId('run-demo')).toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('command-input').fill('Set an alarm for 6:30 am');
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('command-notice')).toContainText('Turn on screen access');

    await changeOnPhoneAndReturn(page, { accessibilityInSettings: true, accessibilityConnected: true });
    await expect(page.getByTestId('setup-banner')).toHaveCount(0);
    await expect(page.getByTestId('service-state')).toHaveText(/ON/);
    await expect(page.getByTestId('run-demo')).not.toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('command-notice')).not.toContainText('Turn on screen access');
  });

  test('the checklist is reachable later from Settings (no onboarding buttons there)', async ({ page }) => {
    await presetPhone(page, ALL_ON);
    await installFakeBackend(page);
    await signIn(page);
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-permissions').click();
    await expect(page.getByTestId('perm-progress')).toHaveText('5 of 5 ready');
    await expect(page.getByTestId('perm-continue')).toHaveCount(0);
    // The home banner link goes there too.
  });

  test('the setup banner on home opens the checklist', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await page.getByTestId('setup-banner-link').click();
    await expect(page.getByTestId('permissions-screen')).toBeVisible();
  });
});

test.describe('ONB-4 first-task tutorial', () => {
  test('suggests three safe sample commands; picking one fills the home command box', async ({ page }) => {
    await presetPhone(page, ALL_ON);
    await installFakeBackend(page);
    await signIn(page, { finishSetup: false });
    await page.getByTestId('perm-continue').click();
    await expect(page.getByTestId('tutorial-screen')).toBeVisible();
    await expect(page.getByTestId('sample-0')).toContainText('guided meditation video on YouTube');
    await expect(page.getByTestId('sample-1')).toContainText('Set an alarm for 6:30 am');
    await expect(page.getByTestId('sample-2')).toContainText("What's in my email?");
    await expect(page.getByTestId('sample-3')).toHaveCount(0);
    await page.getByTestId('sample-1-try').click();
    await expect(page.getByTestId('command-input')).toHaveValue('Set an alarm for 6:30 am');
    // Setup is remembered on this phone: a restart goes straight home.
    await page.goto('/');
    await expect(page.getByTestId('service-card')).toBeVisible();
  });

  test('offers the voice-first home as an option during setup, off by default', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page, { finishSetup: false });
    await page.getByTestId('perm-continue').click();
    await expect(page.getByTestId('pref-voiceFirst-value')).toHaveText('Off');
    await expect(page.getByTestId('pref-voiceFirst')).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('pref-voiceFirst').click();
    await expect(page.getByTestId('pref-voiceFirst-value')).toHaveText('On');
    await page.getByTestId('tutorial-done').click();
    await expect(page.getByTestId('home-voice-first')).toBeVisible();
    // Same setting in Settings → Text and display.
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-display').click();
    await expect(page.getByTestId('pref-voiceFirst-value')).toHaveText('On');
  });

  test('skipping the option keeps the text-first home', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await expect(page.getByTestId('home-text-first')).toBeVisible();
  });

  test('is reachable again from Settings and home', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await page.getByTestId('go-samples').click();
    await expect(page.getByTestId('tutorial-screen')).toBeVisible();
    await page.getByTestId('sample-2-try').click();
    await expect(page.getByTestId('command-input')).toHaveValue("What's in my email?");
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-tutorial').click();
    await expect(page.getByTestId('tutorial-screen')).toBeVisible();
  });
});

test.describe('PRIV-4 text and display', () => {
  const fontSize = (page: Page, testId: string) =>
    page.getByTestId(testId).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

  test('large text, high contrast and voice-first home; saved across restarts', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    const normalSize = await fontSize(page, 'go-settings');
    await expect(page.getByTestId('home-text-first')).toBeVisible();

    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-display').click();
    for (const k of ['largeText', 'highContrast', 'voiceFirst']) {
      await expect(page.getByTestId(`pref-${k}-value`)).toHaveText('Off');
      await page.getByTestId(`pref-${k}`).click();
      await expect(page.getByTestId(`pref-${k}-value`)).toHaveText('On');
      await expect(page.getByTestId(`pref-${k}`)).toHaveAttribute('aria-checked', 'true');
    }
    const previewColor = await page
      .getByTestId('display-preview')
      .locator('div')
      .last()
      .evaluate((el) => getComputedStyle(el).color);
    expect(previewColor).toBe('rgb(0, 0, 0)');

    await page.goto('/');
    await expect(page.getByTestId('home-voice-first')).toBeVisible();
    await expect(page.getByTestId('mic-button')).toContainText('Tap to speak');
    expect(await fontSize(page, 'go-settings')).toBeGreaterThan(normalSize * 1.2);
    // M6: the mic works now; without the microphone permission it says how to allow it.
    await page.getByTestId('mic-button').click();
    await expect(page.getByTestId('voice-error')).toContainText('Allow the microphone first');

    await page.reload();
    await expect(page.getByTestId('home-voice-first')).toBeVisible();
  });
});
