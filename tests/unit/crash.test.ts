import { scrubBreadcrumb, scrubEvent, scrubRoute, scrubText, stripUrl } from '../../src/crash/scrub';
import { initCrashReporting, isCrashReportingOn, sentryDsn, sentryOptions, stopCrashReporting, syncCrashReporting } from '../../src/crash/sentry';

/** ANL-3: crash reports leave the phone without screen text, commands, keys, names, codes or money. */
const GEMINI_KEY = 'AIza' + 'SyFAKE-crash-test-0123456789abcdefgh';
const OPENAI_KEY = 'sk-proj-' + 'FAKEcrashtest0123456789abcdef';

describe('scrubText', () => {
  it.each([
    ['Could not read the screen: "Mom: your OTP is 482913"', 'Could not read the screen: [text]'],
    ["Tap failed on 'Send to Rahul Sharma'", 'Tap failed on [text]'],
    ['Pay ₹500 to rahul@okaxis now', '[removed]'],
    ['Call 9876543210 failed', 'Call # failed'],
    ['code ४८२९१३ expired', 'code # expired'],
    [`HTTP 401 key=${GEMINI_KEY}`, 'HTTP # key=[redacted-key]'],
    [`Bearer ${OPENAI_KEY}`, 'Bearer [redacted-key]'],
    ['mail to ravi@example.com bounced', 'mail to [address] …'],
    ['Typing for Mom failed: tell Rahul I will be late', 'Typing for … failed: … will be …'],
    ['भेजो मम्मी को', '…'],
    ['Test crash from the Debug screen for Rahul Sharma, code 482913', 'Test crash from the Debug screen for …, code #'],
    ['AgentError: runAgent failed in a.b.c (AI_NETWORK)', 'AgentError: … failed in … (AI_NETWORK)'],
    // Review M7-round1 SHOULD-1: CamelCase, dotted, underscore and file-name tokens never pass.
    ['Failed to send to McKenzie and DeSouza', 'Failed to send to … and …'],
    ['RahulSharma not found', '… not found'],
    ['TypeError: rahul.sharma is not a function', 'TypeError: … is not a function'],
    ['cannot open Rahul_Sharma_resume.pdf for rahul_s and Rahul$Sharma', 'cannot open … for … and …'],
    ['java.lang.IllegalStateException: bad state', 'java.lang.IllegalStateException: … state'],
    ['see https://example.com/u/MomPhone/RahulSharma now', '… https://example.com/… …'],
    ['open https://example.com/reset/abcdefTOKENxyz/confirm', 'open https://example.com/…'],
    [`GET https://generativelanguage.googleapis.com/v1beta/models/x:generate?key=${GEMINI_KEY}`, 'GET https://generativelanguage.googleapis.com/…'],
    ['Total 1,299.00 INR', '[removed]'],
  ])('%s', (input, out) => {
    expect(scrubText(input)).toBe(out);
  });

  it('long texts are cut; non-strings become empty', () => {
    expect(scrubText('x'.repeat(1000)).length).toBeLessThanOrEqual(301);
    expect(scrubText({ a: 1 })).toBe('');
  });

  it('URLs keep only scheme, host and path', () => {
    expect(stripUrl('https://api.openai.com/v1/responses?token=abc#frag')).toBe('https://api.openai.com/…');
    expect(stripUrl('https://api.openai.com/')).toBe('https://api.openai.com');
    expect(stripUrl('phoneagent://ask?voice=1&prefill=Call%20Mom')).toBe('phoneagent://ask');
    expect(stripUrl('/usage?x=1')).toBe('/usage');
    expect(scrubRoute('/legal/privacy')).toBe('/legal/privacy');
    expect(scrubRoute('/x/Rahul')).toBe('/…');
    expect(scrubRoute('/ai-help/gemini?x=1')).toBe('/ai-help/gemini');
  });
});

describe('scrubEvent (Sentry beforeSend)', () => {
  const event = {
    event_id: 'e1',
    level: 'fatal',
    platform: 'javascript',
    release: '0.1.0',
    message: 'Typing "I will be late" for Mom failed',
    user: { id: 'u1', email: 'owner@example.com', ip_address: '1.2.3.4' },
    extra: { command: 'WhatsApp Mom I will be late', screen: [{ text: 'OTP 482913' }] },
    request: { url: `https://x.test/a?key=${GEMINI_KEY}`, method: 'POST', data: { text: 'secret' }, headers: { Authorization: `Bearer ${OPENAI_KEY}` }, cookies: 'sb=1' },
    tags: { route: '/usage', note: 'sent to Rahul at 9876543210' },
    contexts: {
      device: { model: 'Pixel 8', name: "Balraj's Pixel", manufacturer: 'Google' },
      os: { name: 'Android', version: '15' },
      app: { app_version: '0.1.0', app_name: 'X' },
      state: { redux: { command: 'call mom' } },
      culture: { locale: 'hi-IN', timezone: 'Asia/Kolkata' },
    },
    exception: {
      values: [
        {
          type: 'TypeError',
          value: "Cannot read 'Rahul Sharma' of undefined (OTP 482913)",
          mechanism: { type: 'onerror', handled: false, data: { x: 1 } },
          stacktrace: { frames: [{ filename: 'app:///index.android.bundle?x=1', function: 'runAgent', lineno: 10, colno: 2, in_app: true, vars: { command: 'call mom', key: OPENAI_KEY } }] },
        },
      ],
    },
    breadcrumbs: [
      { category: 'console', message: 'step 3: screen com.whatsapp "Mom"' },
      { category: 'touch', message: 'Pressed Send', data: { target: 'Send' } },
      { category: 'ui.input', message: 'typed' },
      { category: 'navigation', data: { from: '/', to: '/usage?prefill=Call%20Mom' } },
      { category: 'fetch', type: 'http', data: { method: 'POST', url: `https://generativelanguage.googleapis.com/v1beta/m:gen?key=${GEMINI_KEY}`, status_code: 200, body: 'screen text' } },
    ],
  };

  const out = scrubEvent(event) as Record<string, unknown>;
  const json = JSON.stringify(out);

  it('removes user, extra data, request bodies / headers / cookies, local variables', () => {
    expect(out.user).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.request).toEqual({ url: 'https://x.test/…', method: 'POST' });
    expect(json).not.toContain('vars');
    expect(json).not.toContain('cookies');
  });

  it('nothing personal survives anywhere in the event', () => {
    for (const bad of ['Mom', 'Rahul', '482913', '9876543210', 'I will be late', 'owner@example.com', '1.2.3.4', GEMINI_KEY, OPENAI_KEY, 'secret', 'Balraj', 'call mom', 'screen text', 'Asia/Kolkata', 'Pressed Send']) {
      expect(json).not.toContain(bad);
    }
  });

  it('keeps what is needed to fix the crash: type, stack, phone model, OS, version', () => {
    const ex = (out.exception as { values: Record<string, unknown>[] }).values[0]!;
    expect(ex.type).toBe('TypeError');
    expect(ex.value).toBe('Cannot read [text] of undefined (OTP #)');
    expect(ex.mechanism).toEqual({ type: 'onerror', handled: false });
    expect((ex.stacktrace as { frames: unknown[] }).frames[0]).toMatchObject({ filename: 'app:///index.android.bundle', function: 'runAgent', lineno: 10, in_app: true });
    expect(out.contexts).toEqual({ device: { model: 'Pixel 8', manufacturer: 'Google' }, os: { version: '15' }, app: { app_version: '0.1.0' } });
    expect(out.release).toBe('0.1.0');
    expect(out.level).toBe('fatal');
  });

  it('breadcrumbs: console, touch and input dropped; navigation and HTTP without query strings or bodies', () => {
    expect(out.breadcrumbs).toEqual([
      { category: 'navigation', data: { from: '/', to: '/usage' } },
      { category: 'fetch', type: 'http', data: { method: 'POST', url: 'https://generativelanguage.googleapis.com/…', status_code: 200 } },
    ]);
    expect(scrubBreadcrumb({ category: 'console', message: 'x' })).toBeNull();
    expect(scrubBreadcrumb('nonsense')).toBeNull();
  });

  it('native-style threads keep only stack frames', () => {
    const e = scrubEvent({ threads: { values: [{ id: 1, crashed: true, name: 'main', stacktrace: { frames: [{ function: 'tap', module: 'dev.balraj.phoneagent.core', vars: { text: 'Mom' } }] } }] } });
    expect(JSON.stringify(e)).not.toContain('Mom');
    expect(e.threads.values[0]).toMatchObject({ id: 1, crashed: true });
  });
});

describe('Sentry setup', () => {
  it('only with a well-formed DSN from the environment (none committed)', () => {
    expect(sentryDsn({})).toBeNull();
    expect(sentryDsn({ EXPO_PUBLIC_SENTRY_DSN: '' })).toBeNull();
    expect(sentryDsn({ EXPO_PUBLIC_SENTRY_DSN: 'http://abc@o1.ingest.sentry.io/1' })).toBeNull();
    expect(sentryDsn({ EXPO_PUBLIC_SENTRY_DSN: 'https://abc123@o1.ingest.us.sentry.io/4507' })).toBe('https://abc123@o1.ingest.us.sentry.io/4507');
    // The test environment (like the repo) has no DSN.
    expect(sentryDsn()).toBeNull();
  });

  it('privacy options: no PII, screenshots, view hierarchy or tracing; scrubbers installed', () => {
    const o = sentryOptions('https://abc@o1.ingest.sentry.io/1', () => true);
    expect(o).toMatchObject({
      sendDefaultPii: false,
      attachScreenshot: false,
      attachViewHierarchy: false,
      enableAutoPerformanceTracing: false,
      enableUserInteractionTracing: false,
      enableCaptureFailedRequests: false,
      tracesSampleRate: 0,
    });
    const scrubbed = o.beforeSend!({ message: 'OTP 482913', user: { email: 'a@b.c' } } as never, {} as never) as { message: string; user?: unknown };
    expect(scrubbed.message).toBe('OTP #');
    expect(scrubbed.user).toBeUndefined();
    expect(o.beforeBreadcrumb!({ category: 'console', message: 'Mom' }, {})).toBeNull();
  });

  it('carried forward 48: the analytics check is required (no "always allowed" default)', () => {
    // @ts-expect-error — calling without the check must not type-check.
    const o = sentryOptions('https://abc@o1.ingest.sentry.io/1');
    // Even if someone forced it through, an event is never sent without a working check.
    expect(() => o.beforeSend!({ message: 'x' } as never, {} as never)).toThrow();
  });

  it('QUESTIONS 22: nothing is sent while analytics is switched off', () => {
    let on = false;
    const o = sentryOptions('https://abc@o1.ingest.sentry.io/1', () => on);
    expect(o.beforeSend!({ message: 'x' } as never, {} as never)).toBeNull();
    on = true;
    expect(o.beforeSend!({ message: 'x' } as never, {} as never)).not.toBeNull();
  });
});

describe('starting and stopping crash reporting (review M7-round2 MUST-1 / SHOULD-1, QUESTIONS 22)', () => {
  const DSN = 'https://abc@o1.ingest.sentry.io/1';
  const fakeSdk = () => {
    const sdk = { inits: [] as { beforeSend?: (e: unknown, h: unknown) => unknown }[], closed: 0, init: (o: never) => void sdk.inits.push(o), close: async () => void (sdk.closed += 1), captureException: () => '', nativeCrash: () => {} };
    return sdk;
  };
  afterEach(() => stopCrashReporting());

  it('never starts before consent, even with analytics on', () => {
    const sdk = fakeSdk();
    expect(syncCrashReporting({ consentGiven: false, analyticsOn: () => true }, { dsn: DSN, load: () => sdk as never })).toBe(false);
    expect(sdk.inits).toHaveLength(0);
  });

  it('never starts with consent while analytics is off (or not yet known)', () => {
    const sdk = fakeSdk();
    expect(syncCrashReporting({ consentGiven: true, analyticsOn: () => false }, { dsn: DSN, load: () => sdk as never })).toBe(false);
    expect(initCrashReporting(() => false, { dsn: DSN, load: () => sdk as never })).toBe(false);
    expect(sdk.inits).toHaveLength(0);
  });

  it('starts with consent + analytics on; events are dropped once analytics goes off; switching off closes the SDK', () => {
    const sdk = fakeSdk();
    let on = true;
    expect(syncCrashReporting({ consentGiven: true, analyticsOn: () => on }, { dsn: DSN, load: () => sdk as never })).toBe(true);
    expect(sdk.inits).toHaveLength(1);
    const beforeSend = sdk.inits[0]!.beforeSend!;
    expect(beforeSend({ message: 'x' }, {})).not.toBeNull();
    on = false;
    expect(beforeSend({ message: 'x' }, {})).toBeNull();
    expect(syncCrashReporting({ consentGiven: true, analyticsOn: () => on }, { dsn: DSN, load: () => sdk as never })).toBe(false);
    expect(sdk.closed).toBe(1);
    expect(isCrashReportingOn()).toBe(false);
  });

  it('without a DSN nothing starts', () => {
    const sdk = fakeSdk();
    expect(syncCrashReporting({ consentGiven: true, analyticsOn: () => true }, { dsn: null, load: () => sdk as never })).toBe(false);
    expect(sdk.inits).toHaveLength(0);
  });

  it('the app has exactly one gated start (root layout via syncCrashReporting); allowed is required', () => {
    const fs = jest.requireActual<typeof import('fs')>('fs');
    const path = jest.requireActual<typeof import('path')>('path');
    const root = path.join(__dirname, '../../src');
    const files: string[] = [];
    const walk = (d: string) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name))));
    walk(root);
    const callers = files.filter((f) => !f.endsWith(path.join('crash', 'sentry.ts')) && /initCrashReporting\(|syncCrashReporting\(/.test(fs.readFileSync(f, 'utf8')));
    expect(callers.map((f) => path.relative(root, f))).toEqual([path.join('app', '_layout.tsx')]);
    const layout = fs.readFileSync(path.join(root, 'app', '_layout.tsx'), 'utf8');
    expect(layout).not.toMatch(/initCrashReporting\(/);
    expect(layout).toMatch(/syncCrashReporting\(\{ consentGiven: consent === 'given', analyticsOn: analyticsKnownOn \}\)/);
    // @ts-expect-error — `allowed` is a required parameter: an unchecked start does not compile.
    expect(initCrashReporting()).toBe(false);
  });
});
