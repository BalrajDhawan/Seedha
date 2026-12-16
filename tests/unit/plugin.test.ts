/* eslint-disable @typescript-eslint/no-require-imports */
const plugin = require('../../modules/seedha-agent/plugin/withPhoneAgent');

type Manifest = { manifest: Record<string, any> };  

const emptyManifest = (): Manifest => ({
  manifest: { $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' }, application: [{ $: { 'android:name': '.MainApplication' } }] },
});

describe('config plugin (modules/seedha-agent)', () => {
  it('adds the accessibility service, foreground service, receiver, permissions and launcher query', () => {
    const m = plugin.applyManifest(emptyManifest()).manifest;
    const perms = m['uses-permission'].map((p: any) => p.$['android:name']);  
    expect(perms).toEqual(
      expect.arrayContaining([
        'android.permission.FOREGROUND_SERVICE',
        'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
        'android.permission.POST_NOTIFICATIONS',
        'android.permission.WAKE_LOCK',
        'android.permission.RECORD_AUDIO',
        'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
        'com.android.alarm.permission.SET_ALARM',
      ]),
    );
    expect(perms).not.toContain('android.permission.SYSTEM_ALERT_WINDOW');
    // Quick actions only open / pre-fill: the app never asks to place calls or send SMS itself (AGT-6).
    expect(perms).not.toContain('android.permission.CALL_PHONE');
    expect(perms).not.toContain('android.permission.SEND_SMS');
    // QUESTIONS 10 (owner): no contacts access; calls by number only.
    expect(perms).not.toContain('android.permission.READ_CONTACTS');
    expect(perms).not.toContain('android.permission.WRITE_CONTACTS');
    const app = m.application[0];
    const a11y = app.service.find((s: any) => s.$['android:name'].endsWith('AgentAccessibilityService'));  
    expect(a11y.$['android:permission']).toBe('android.permission.BIND_ACCESSIBILITY_SERVICE');
    expect(a11y['meta-data'][0].$['android:resource']).toBe('@xml/phone_agent_accessibility');
    const fgs = app.service.find((s: any) => s.$['android:name'].endsWith('AgentForegroundService'));  
    expect(fgs.$['android:foregroundServiceType']).toBe('specialUse');
    expect(fgs.$['android:exported']).toBe('false');
    expect(fgs.property[0].$['android:name']).toBe('android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE');
    expect(app.receiver[0].$['android:exported']).toBe('false');
    expect(m.queries[0].intent).toHaveLength(1);
  });

  it('is idempotent', () => {
    const once = plugin.applyManifest(emptyManifest());
    const twice = plugin.applyManifest(JSON.parse(JSON.stringify(once)));
    expect(twice).toEqual(once);
  });

  it('accessibility XML can read windows and perform gestures', () => {
    expect(plugin.ACCESSIBILITY_XML).toContain('android:canRetrieveWindowContent="true"');
    expect(plugin.ACCESSIBILITY_XML).toContain('android:canPerformGestures="true"');
    expect(plugin.ACCESSIBILITY_XML).toContain('flagReportViewIds');
  });

  it('uses the brand name for the service label', () => {
    const s = plugin.applyStrings({ resources: {} }, { serviceLabel: 'TestBrand' });
    const label = s.resources.string.find((x: any) => x.$.name === 'phone_agent_service_label');  
    expect(label._).toBe('TestBrand');
  });
});
