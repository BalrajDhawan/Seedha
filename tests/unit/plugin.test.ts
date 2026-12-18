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
    // Launcher apps + the phone's speech recogniser and text-to-speech engine (CMD-2/3, Android 11+ visibility).
    const queried = m.queries[0].intent.map((i: any) => i.action[0].$['android:name']);
    expect(queried).toEqual(['android.intent.action.MAIN', 'android.speech.RecognitionService', 'android.intent.action.TTS_SERVICE']);
    // Without a scheme no assist activity is added.
    expect(app.activity).toEqual([]);
  });

  it('CMD-4: adds the long-press-home assist activity that only opens the app\'s own voice link', () => {
    const m = plugin.applyManifest(emptyManifest(), { assistUri: 'phoneagent://ask?voice=1' }).manifest;
    const act = m.application[0].activity.find((a: any) => a.$['android:name'].endsWith('AssistActivity'));
    expect(act.$['android:name']).toBe('dev.balraj.phoneagent.core.launch.AssistActivity');
    expect(act.$['android:exported']).toBe('true');
    expect(act.$['android:noHistory']).toBe('true');
    expect(act['intent-filter'][0].action[0].$['android:name']).toBe('android.intent.action.ASSIST');
    expect(act['intent-filter'][0].category[0].$['android:name']).toBe('android.intent.category.DEFAULT');
    expect(act['meta-data'][0].$).toEqual({ 'android:name': 'dev.balraj.phoneagent.ASSIST_URI', 'android:value': 'phoneagent://ask?voice=1' });
    // No permission is needed for any of the voice / quick-launch features beyond RECORD_AUDIO.
    const perms = m['uses-permission'].map((p: any) => p.$['android:name']);
    expect(perms).not.toContain('android.permission.BIND_VOICE_INTERACTION');
    expect(perms).not.toContain('com.android.launcher.permission.INSTALL_SHORTCUT');
    // Any other link is refused at build time.
    expect(() => plugin.applyManifest(emptyManifest(), { assistUri: 'https://evil.example/ask?voice=1' })).toThrow('bad assistUri');
    expect(() => plugin.applyManifest(emptyManifest(), { assistUri: 'phoneagent://settings' })).toThrow('bad assistUri');
  });

  it('is idempotent', () => {
    const opts = { assistUri: 'phoneagent://ask?voice=1' };
    const once = plugin.applyManifest(emptyManifest(), opts);
    const twice = plugin.applyManifest(JSON.parse(JSON.stringify(once)), opts);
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
