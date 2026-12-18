import AsyncStorage from '@react-native-async-storage/async-storage';
import fs from 'fs';
import path from 'path';

import { checkSigning, normalizeFingerprint, readInstalledCerts } from '../../src/about/signing';
import { analyticsBuildDisabled, analyticsKnownOn, flagStore, supabaseSender } from '../../src/analytics/client';
import { aiCallRows, taskEndRow, type TaskMeta } from '../../src/analytics/events';
import { FLAGS_KEY, FlagStore, OLD_FLAGS_KEY } from '../../src/analytics/flags';
import { switchAnalytics } from '../../src/analytics/switch';
import { ALWAYS, NEVER, SWITCHABLE } from '../../src/analytics/whatWeCollect';
import { decideRoute } from '../../src/backend/gate';
import { brand } from '../../src/brand';
import { LEGAL_TEXTS } from '../../src/legal/texts.generated';

jest.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: async (k: string) => m.get(k) ?? null,
      setItem: async (k: string, v: string) => void m.set(k, v),
      removeItem: async (k: string) => void m.delete(k),
    },
  };
});

/** M9: OSS-7 (one analytics switch, saved per account), OSS-4 (signing fingerprint), repo files (OSS-1/3/5/6). */
const ROOT = path.join(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const A = '11111111-2222-3333-4444-555555555555';
const B = '99999999-2222-3333-4444-555555555555';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: async (k: string) => m.get(k) ?? null,
    setItem: async (k: string, v: string) => void m.set(k, v),
    removeItem: async (k: string) => void m.delete(k),
  };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('OSS-7 / carried forward 47: the saved analytics setting belongs to one account', () => {
  it('a saved "on" of account A never applies to account B (unknown = off)', async () => {
    const st = memoryStorage();
    const a = new FlagStore(st);
    await a.bindUser(A);
    a.fromServer(A, { analyticsEnabled: true, shareCommandText: true });
    await tick();
    expect(JSON.parse(st.m.get(FLAGS_KEY)!)).toMatchObject({ userId: A, analyticsEnabled: true });

    // Next launch, but B is signed in (account changed without a sign-out).
    const next = new FlagStore(st);
    await next.bindUser(B);
    expect(next.current()).toBeNull();
    expect(next.knownOn()).toBe(false);
    // A again: the saved copy applies.
    const again = new FlagStore(st);
    await again.bindUser(A);
    expect(again.knownOn()).toBe(true);
  });

  it('switching accounts in the same run forgets the old switches at once and notifies', async () => {
    const s = new FlagStore(memoryStorage());
    const seen: boolean[] = [];
    s.onChange(() => seen.push(s.knownOn()));
    await s.bindUser(A);
    s.fromServer(A, { analyticsEnabled: true });
    await s.bindUser(B);
    expect(s.knownOn()).toBe(false);
    expect(seen).toEqual([true, false]);
    // A late server answer for A no longer counts.
    expect(s.fromServer(A, { analyticsEnabled: true })).toBeNull();
    expect(s.knownOn()).toBe(false);
  });

  it('the M7 copy without an account id is dropped', async () => {
    const st = memoryStorage();
    st.m.set(OLD_FLAGS_KEY, JSON.stringify({ analyticsEnabled: true, shareCommandText: false }));
    const s = new FlagStore(st);
    await s.bindUser(A);
    await tick();
    expect(s.current()).toBeNull();
    expect(st.m.has(OLD_FLAGS_KEY)).toBe(false);
  });

  it('a pending "off" wins over the server until confirmed; sign-out clears the saved copy', async () => {
    const st = memoryStorage();
    const s = new FlagStore(st);
    await s.bindUser(A);
    s.fromServer(A, { analyticsEnabled: true });
    s.local(A, { analyticsEnabled: false }, true);
    expect(s.fromServer(A, { analyticsEnabled: true })).toEqual({ analyticsEnabled: false, shareCommandText: false });
    expect(s.isPending()).toBe(true);
    // Survives a restart.
    await tick();
    const restarted = new FlagStore(st);
    await restarted.bindUser(A);
    expect(restarted.isPending()).toBe(true);
    expect(restarted.knownOn()).toBe(false);
    restarted.confirmSynced(A);
    expect(restarted.isPending()).toBe(false);
    restarted.clear();
    await tick();
    expect(st.m.has(FLAGS_KEY)).toBe(false);
  });

  it('a broken store never throws', async () => {
    const bad = { getItem: async () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); }, removeItem: async () => { throw new Error('x'); } };
    const s = new FlagStore(bad);
    await expect(s.bindUser(A)).resolves.toBeUndefined();
    expect(() => s.local(A, { analyticsEnabled: false }, true)).not.toThrow();
  });
});

describe('OSS-7: an unconfirmed "off" reaches the server at the next launch', () => {
  it('the sender loads the saved copy first, keeps "off" against the server\'s "on", and saves it there', async () => {
    await AsyncStorage.setItem(FLAGS_KEY, JSON.stringify({ userId: A, analyticsEnabled: false, shareCommandText: false, pending: true }));
    const updates: unknown[] = [];
    const consents: unknown[] = [];
    let failUpdate = true;
    const sb = {
      from: (table: string) => ({
        insert: async (row: unknown) => (table === 'consents' && consents.push(row), { error: null }),
        update: (row: unknown) => ({ eq: async () => (updates.push(row), { error: failUpdate ? { message: 'offline' } : null }) }),
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { analytics_enabled: true, share_command_text: false }, error: null }) }) }),
      }),
      auth: { getSession: async () => ({ data: { session: { user: { id: A } } } }) },
    };
    const sender = supabaseSender(sb as never);
    // Fresh launch: nothing bound yet. Still offline → stays off and pending.
    expect(await sender.flags(A)).toEqual({ analyticsEnabled: false, shareCommandText: false });
    expect(flagStore.isPending()).toBe(true);
    // Online again: saved on the server, no longer pending, still off.
    failUpdate = false;
    expect(await sender.flags(A)).toEqual({ analyticsEnabled: false, shareCommandText: false });
    expect(updates).toHaveLength(2);
    expect(updates[1]).toMatchObject({ analytics_enabled: false });
    // MUST-1 (review M9-round1): the confirmed "off" is logged as a consent record too, once.
    expect(consents).toEqual([{ kind: 'analytics', version: expect.any(String), accepted: false }]);
    expect(flagStore.isPending()).toBe(false);
    expect(analyticsKnownOn()).toBe(false);
    flagStore.clear();
  });
});

describe('OSS-7: the one switch (QUESTIONS 22: also crash reports)', () => {
  const deps = (over: Partial<Parameters<typeof switchAnalytics>[1]> = {}) => {
    const calls: string[] = [];
    const store = new FlagStore(memoryStorage());
    store.fromServer(A, { analyticsEnabled: true });
    return {
      calls,
      store,
      d: {
        store,
        userId: A,
        saveOnServer: async (on: boolean) => void calls.push(`server:${on}`),
        stopCrashReporting: () => void calls.push(`crash-stop:${store.knownOn()}`),
        clearQueue: async () => void calls.push('queue-clear'),
        ...over,
      },
    };
  };

  it('OFF: phone first (flag off before crash stop and queue clear), then the server', async () => {
    const { calls, store, d } = deps();
    expect(await switchAnalytics(false, d)).toBe('saved');
    expect(calls).toEqual(['crash-stop:false', 'queue-clear', 'server:false']);
    expect(store.knownOn()).toBe(false);
    expect(store.isPending()).toBe(false);
  });

  it('OFF while offline: still off on the phone, pending for the server', async () => {
    const { store, d } = deps({ saveOnServer: async () => { throw new Error('offline'); } });
    expect(await switchAnalytics(false, d)).toBe('saved-on-phone-only');
    expect(store.knownOn()).toBe(false);
    expect(store.isPending()).toBe(true);
  });

  it('OFF survives a failing crash stop or queue clear', async () => {
    const { store, d } = deps({ stopCrashReporting: () => { throw new Error('x'); }, clearQueue: async () => { throw new Error('x'); } });
    expect(await switchAnalytics(false, d)).toBe('saved');
    expect(store.knownOn()).toBe(false);
  });

  it('ON: the server first; if it fails, stays off', async () => {
    const { store, d } = deps();
    await switchAnalytics(false, d);
    const failing = { ...d, saveOnServer: async () => { throw new Error('Could not save'); } };
    await expect(switchAnalytics(true, failing)).rejects.toThrow('Could not save');
    expect(store.knownOn()).toBe(false);
    expect(await switchAnalytics(true, d)).toBe('saved');
    expect(store.knownOn()).toBe(true);
  });

  it('the screen wires the real crash stop, the queue and the server save', () => {
    const src = read('src/app/collect.tsx');
    expect(src).toMatch(/stopCrashReporting,/);
    expect(src).toMatch(/getAnalyticsQueue\(\)\?\.clear\(\)/);
    expect(src).toMatch(/saveAnalyticsEnabled\(sb, userId, v\)/);
    // Exactly one switch on the screen.
    expect(src.match(/accessibilityRole="switch"/g)).toHaveLength(1);
  });
});

describe('OSS-7: "What we collect" lists every column the app sends', () => {
  const meta: TaskMeta = {
    id: 'aaaaaaaa-0000-4000-8000-000000000001',
    userId: A,
    startedAt: 0,
    provider: 'gemini',
    model: 'm',
    appVersion: '0.9.0',
    ownPackage: brand.androidPackage,
    command: 'x',
    shareCommandText: true,
  };
  const listed = new Set(SWITCHABLE.flatMap((i) => i.columns ?? []));

  it('task rows, AI-call rows and setup rows', () => {
    const task = taskEndRow(meta, { status: 'done', summary: '', steps: [], usage: { inputTokens: 1, outputTokens: 1 }, aiCalls: [], durationMs: 1, promptVersion: 'agent-v9' }, 1);
    const calls = aiCallRows(meta, [{ provider: 'gemini', model: 'm', inputTokens: 1, outputTokens: 1, latencyMs: 1, at: 1 }], () => 'id');
    for (const col of [...Object.keys(task), ...Object.keys(calls[0]!), 'user_id', 'step', 'created_at']) expect(listed).toContain(col);
  });

  it('the device row: every column it sends is listed (review M9-round1 SHOULD-4)', () => {
    const src = read('src/backend/device.ts');
    const upsert = src.slice(src.indexOf(".from('devices').upsert("), src.indexOf('onConflict'));
    const cols = [...upsert.matchAll(/^\s+([a-z_]+):/gm)].map((m) => m[1]);
    expect(cols).toEqual(expect.arrayContaining(['install_id', 'platform', 'last_seen_at']));
    const device = ALWAYS.find((i) => i.id === 'device')!;
    for (const c of cols) expect(device.columns).toContain(c);
    expect(LEGAL_TEXTS.privacy).toContain('when the app was last opened');
  });

  it('matches the privacy policy and the analytics page', () => {
    const policy = LEGAL_TEXTS.privacy;
    expect(policy).toContain('What we collect');
    expect(policy).toMatch(/stops usage numbers \*\*and\*\* crash reports/);
    expect(policy).toMatch(/never while "What we collect" is switched off/);
    expect(read('docs/architecture/analytics.md')).toContain('What we collect');
    expect(NEVER.join(' ')).toContain('screen');
    expect(ALWAYS.map((i) => i.id)).toEqual(['account', 'consents', 'device']);
  });

  it('is reachable from Settings and the consent screen, also before consent and during setup', () => {
    expect(read('src/app/settings.tsx')).toContain('href="/collect"');
    expect(read('src/app/consent.tsx')).toContain('href="/collect"');
    for (const s of [
      { ready: true, signedIn: false, consent: 'unknown' as const },
      { ready: true, signedIn: true, consent: 'needed' as const },
      { ready: true, signedIn: true, consent: 'given' as const, setup: 'needed' as const },
    ]) {
      expect(decideRoute(s, 'collect')).toEqual({ ok: true });
      expect(decideRoute(s, 'about')).toEqual({ ok: true });
    }
  });
});

describe('OSS-5: self-hosters can build without analytics', () => {
  it('EXPO_PUBLIC_ANALYTICS=off leaves the queue out and keeps crash reports off', () => {
    expect(analyticsBuildDisabled({ EXPO_PUBLIC_ANALYTICS: 'off' })).toBe(true);
    expect(analyticsBuildDisabled({ EXPO_PUBLIC_ANALYTICS: ' OFF ' })).toBe(true);
    expect(analyticsBuildDisabled({ EXPO_PUBLIC_ANALYTICS: '' })).toBe(false);
    expect(analyticsBuildDisabled({})).toBe(false);
    const src = read('src/analytics/client.ts');
    expect(src).toMatch(/analyticsBuildDisabled\(\) \? null : getSupabase\(\)/);
    expect(src).toMatch(/flagStore\.knownOn\(\) && !analyticsBuildDisabled\(\)/);
  });
});

describe('OSS-4: signing certificate fingerprint', () => {
  const FP = 'BA:78:16:BF:8F:01:CF:EA:41:41:40:DE:5D:AE:22:23:B0:03:61:A3:96:17:7A:9C:B4:10:FF:61:F2:00:15:AD';
  const OTHER = FP.replace(/^BA/, 'BB');

  it('normalises the formats apksigner / keytool / people use', () => {
    expect(normalizeFingerprint(FP.toLowerCase())).toBe(FP);
    expect(normalizeFingerprint(FP.replace(/:/g, ''))).toBe(FP);
    expect(normalizeFingerprint(FP.replace(/:/g, ' '))).toBe(FP);
    expect(normalizeFingerprint('AB:CD')).toBeNull();
    expect(normalizeFingerprint(null)).toBeNull();
    expect(normalizeFingerprint(FP.replace(/A/g, 'G'))).toBeNull();
  });

  it('official / different / not published / unknown', () => {
    expect(checkSigning([FP], FP)).toEqual({ kind: 'official', installed: FP });
    expect(checkSigning([FP.toLowerCase()], FP.replace(/:/g, ''))).toEqual({ kind: 'official', installed: FP });
    expect(checkSigning([OTHER], FP)).toEqual({ kind: 'different', installed: [OTHER], official: FP });
    // An extra signer is not an official build.
    expect(checkSigning([FP, OTHER], FP).kind).toBe('different');
    expect(checkSigning([FP], null)).toEqual({ kind: 'not-published', installed: [FP] });
    expect(checkSigning([], FP)).toEqual({ kind: 'unknown', official: FP });
    expect(checkSigning(['junk'], null)).toEqual({ kind: 'unknown', official: null });
  });

  it('old APKs without the native function, and native errors, read as "unknown"', () => {
    expect(readInstalledCerts({})).toEqual([]);
    expect(readInstalledCerts({ getSigningCertSha256: () => { throw new Error('x'); } })).toEqual([]);
    expect(readInstalledCerts({ getSigningCertSha256: () => [FP] })).toEqual([FP]);
  });

  it('the published fingerprint is either not set yet or a real SHA-256 fingerprint (never a made-up placeholder)', () => {
    const fp = brand.officialSigningCertSha256;
    if (fp !== null) expect(normalizeFingerprint(fp)).toBe(fp);
    expect(read('src/app/about.tsx')).toContain('brand.officialSigningCertSha256');
    expect(read('src/app/settings.tsx')).toContain('href="/about"');
  });
});

describe('Repository files (OSS-1, OSS-3, OSS-5, OSS-6)', () => {
  it('licence, notice, trademark and community files exist', () => {
    expect(read('LICENSE')).toContain('Apache License');
    expect(read('LICENSE')).toContain('Version 2.0, January 2004');
    expect(read('LICENSE')).toContain('END OF TERMS AND CONDITIONS');
    for (const f of ['NOTICE', 'TRADEMARK.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md', 'ROADMAP.md', '.github/CODEOWNERS', '.github/PULL_REQUEST_TEMPLATE.md', '.github/dependabot.yml']) {
      expect(fs.existsSync(path.join(ROOT, f))).toBe(true);
    }
    expect(read('CONTRIBUTING.md')).toContain('Signed-off-by');
    expect(read('.github/CODEOWNERS')).toMatch(/^\* @\S+/m);
    expect(read('README.md')).toMatch(/official/i);
  });

  it('every workflow: pull_request (never pull_request_target), read-only token, actions pinned to full commit SHAs', () => {
    const dir = path.join(ROOT, '.github', 'workflows');
    const files = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const f of files) {
      const y = fs.readFileSync(path.join(dir, f), 'utf8');
      expect(y).not.toMatch(/^\s*-?\s*pull_request_target\b/m); // as a trigger (comments may name it)
      expect(y).toMatch(/^permissions:\n {2}contents: read$/m);
      expect(y).not.toMatch(/secrets\./);
      for (const m of y.matchAll(/uses:\s*([^\s#]+)/g)) {
        const ref = m[1]!;
        if (ref.startsWith('./')) continue;
        if (ref.startsWith('docker://')) expect(ref).toMatch(/@sha256:[0-9a-f]{64}$/);
        else expect(ref).toMatch(/@[0-9a-f]{40}$/);
      }
    }
  });

  it('eas.json holds no build field that changes the APK outside the fingerprint (carried forward 50)', () => {
    const eas = JSON.parse(read('eas.json')) as { build: Record<string, Record<string, unknown>> };
    const allowed = new Set(['developmentClient', 'distribution', 'android', 'env', 'environment', 'channel', 'extends']);
    for (const [name, p] of Object.entries(eas.build)) {
      for (const k of Object.keys(p)) expect(`${name}.${k}: ${allowed.has(k)}`).toBe(`${name}.${k}: true`);
      for (const k of Object.keys((p.android as object) ?? {})) expect(`${name}.android.${k}`).toBe(`${name}.android.buildType`);
      for (const k of Object.keys((p.env as object) ?? {})) expect(`${name}.env.${k}`).toBe(`${name}.env.APP_VARIANT`);
    }
  });

  it('only the example env file is committed, and it holds no real values', () => {
    const ex = read('.env.example');
    expect(ex).toContain('EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co');
    expect(ex).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/); // no JWT (anon / service keys)
    expect(read('.gitignore')).toMatch(/^\.env\.\*$/m);
  });
});
