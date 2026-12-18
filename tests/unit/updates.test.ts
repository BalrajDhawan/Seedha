import fs from 'fs';
import path from 'path';

import { beginBusy, beginHold, isBusy, isRestartHeld, onIdle, resetBusyForTests, withBusy } from '../../src/agent/busy';
import { decideRoute } from '../../src/backend/gate';
import { brand } from '../../src/brand';
import { isOfficialDownloadUrl, sanitizeConfig } from '../../src/config/remoteConfig';
import { REMOTE_CONFIG_DEFAULTS } from '../../src/config/remoteConfigDefaults';
import { UpdateController, type UpdatesApi } from '../../src/updates/controller';
import { isCriticalUpdate } from '../../src/updates/critical';
import { nativeGate, parseNativeBuild, showRecommendBanner } from '../../src/updates/nativeGate';
import { updateInfoLine, updateStatusText } from '../../src/updates/text';

const ROOT = path.join(__dirname, '..', '..');

describe('busy tracker (UPD-1: never restart mid-task)', () => {
  beforeEach(() => resetBusyForTests());

  it('nests, ignores double ends, and tells listeners when the app becomes idle', async () => {
    const idle = jest.fn();
    onIdle(idle);
    const a = beginBusy();
    const b = beginBusy();
    expect(isBusy()).toBe(true);
    a();
    a();
    expect(isBusy()).toBe(true);
    expect(idle).not.toHaveBeenCalled();
    b();
    expect(isBusy()).toBe(false);
    expect(idle).toHaveBeenCalledTimes(1);
    await expect(withBusy(async () => (isBusy() ? 'busy' : 'idle'))).resolves.toBe('busy');
    expect(isBusy()).toBe(false);
    await expect(withBusy(async () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(isBusy()).toBe(false);
  });

  it('holds stop restarts but are not busy; idle fires only when tasks and holds have both ended', () => {
    const idle = jest.fn();
    onIdle(idle);
    const h = beginHold();
    expect(isBusy()).toBe(false);
    expect(isRestartHeld()).toBe(true);
    const b = beginBusy();
    b();
    expect(idle).not.toHaveBeenCalled();
    h();
    h();
    expect(isRestartHeld()).toBe(false);
    expect(idle).toHaveBeenCalledTimes(1);
  });
});

describe('critical updates (UPD-1)', () => {
  const critical = { beta: '2026-12-20T10:00:00Z', production: null };
  const base = { channel: 'beta', critical, runningCreatedAt: new Date('2026-12-19T00:00:00Z') };

  it('an update published at/after the marker is critical for an older running bundle', () => {
    expect(isCriticalUpdate({ ...base, availableCreatedAt: '2026-12-20T10:00:00Z' })).toBe(true);
    expect(isCriticalUpdate({ ...base, availableCreatedAt: '2026-12-21T00:00:00.000Z' })).toBe(true);
  });

  it('not critical: older update, phone already has the fix, other channel, no marker, unknown channel', () => {
    expect(isCriticalUpdate({ ...base, availableCreatedAt: '2026-12-20T09:59:59Z' })).toBe(false);
    expect(isCriticalUpdate({ ...base, runningCreatedAt: new Date('2026-12-20T11:00:00Z'), availableCreatedAt: '2026-12-22T00:00:00Z' })).toBe(false);
    expect(isCriticalUpdate({ ...base, channel: 'production', availableCreatedAt: '2026-12-22T00:00:00Z' })).toBe(false);
    expect(isCriticalUpdate({ ...base, channel: null, availableCreatedAt: '2026-12-22T00:00:00Z' })).toBe(false);
    expect(isCriticalUpdate({ ...base, channel: 'development', availableCreatedAt: '2026-12-22T00:00:00Z' })).toBe(false);
    expect(isCriticalUpdate({ ...base, availableCreatedAt: null })).toBe(false);
    expect(isCriticalUpdate({ ...base, availableCreatedAt: 'garbage' })).toBe(false);
  });

  it('a roll back is critical only under a marker the phone has not passed', () => {
    expect(isCriticalUpdate({ ...base, availableCreatedAt: null, isRollBack: true })).toBe(true);
    expect(isCriticalUpdate({ ...base, critical: { beta: null, production: null }, availableCreatedAt: null, isRollBack: true })).toBe(false);
  });
});

describe('remote config for updates (UPD-1/2)', () => {
  it('defaults: never blocks, official releases link, no critical marker', () => {
    expect(REMOTE_CONFIG_DEFAULTS).toMatchObject({
      min_native_version: 1,
      recommended_native_version: 1,
      update_download_url: null,
      critical_updates: { beta: null, production: null },
    });
  });

  it('accepts sane values', () => {
    const c = sanitizeConfig({
      min_native_version: 3,
      recommended_native_version: 4.7,
      update_download_url: 'https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/abc-123',
      critical_updates: { beta: '2026-12-20T10:00:00Z', production: null },
    });
    expect(c.min_native_version).toBe(3);
    expect(c.recommended_native_version).toBe(4);
    expect(c.update_download_url).toBe('https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/abc-123');
    expect(c.critical_updates).toEqual({ beta: '2026-12-20T10:00:00Z', production: null });
  });

  it('ignores typos that could lock everyone out, and unsafe links', () => {
    const c = sanitizeConfig({
      min_native_version: 1e9,
      recommended_native_version: -1,
      update_download_url: 'javascript:alert(1)',
      critical_updates: { beta: 'tomorrow', production: 5 },
    });
    expect(c.min_native_version).toBe(1);
    expect(c.recommended_native_version).toBe(1);
    expect(c.update_download_url).toBeNull();
    expect(c.critical_updates).toEqual({ beta: null, production: null });
    expect(sanitizeConfig({ update_download_url: 'https://evil.example/app.apk' }).update_download_url).toBeNull();
  });

  it('MUST-1 (review M8-round1): download links only into the official places, plain ASCII', () => {
    const good = [
      brand.releasesUrl,
      'https://github.com/BalrajDhawan/Seedha/releases',
      'https://github.com/BalrajDhawan/Seedha/releases/tag/v0.8.0',
      'https://GitHub.com/BalrajDhawan/Seedha/releases/latest',
      'https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/c5c31fd8-9e4f-4509-9cb7-e3ab5634f40d',
      'https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/abc?x=1#top',
    ];
    for (const g of good) expect([g, isOfficialDownloadUrl(g)]).toEqual([g, true]);
    const bad = [
      // foreign / look-alike hosts
      'https://evil.example/BalrajDhawan/Seedha/releases',
      'https://github.com.evil.io/BalrajDhawan/Seedha/releases',
      'https://githuh.com/BalrajDhawan/Seedha/releases',
      'https://xn--gthub-n4a.com/BalrajDhawan/Seedha/releases',
      'https://xn--github-xyz.com/BalrajDhawan/Seedha/releases',
      'https://www.github.com/BalrajDhawan/Seedha/releases',
      'https://expo.dev.evil.io/accounts/balrajdhawan/projects/phone-agent/builds/1',
      // paths outside the prefix
      'https://github.com/someone/else/releases',
      'https://github.com/BalrajDhawan/Seedha/releasesX',
      'https://github.com/BalrajDhawan/Seedha/raw/main/app.apk',
      'https://github.com/BalrajDhawan/Seedha/releases/../../evil/releases',
      'https://github.com/BalrajDhawan/Seedha/releases/./x',
      'https://github.com/BalrajDhawan/Seedha/releases//x',
      'https://github.com/BalrajDhawan/Seedha/releases/%2e%2e/%2e%2e/evil',
      'https://github.com/BalrajDhawan/Seedha/releases%2F..%2Fx',
      'https://github.com/BalrajDhawan/Seedha/releases\\..\\x',
      'https://expo.dev/accounts/someone/projects/phone-agent/builds/1',
      'https://expo.dev/accounts/balrajdhawan/projects/other/builds/1',
      'https://github.com',
      'https://github.com?x=/BalrajDhawan/Seedha/releases',
      // userinfo, ports, scheme
      'https://github.com@evil.io/BalrajDhawan/Seedha/releases',
      'https://user:pw@github.com/BalrajDhawan/Seedha/releases',
      'https://github.com:8443/BalrajDhawan/Seedha/releases',
      'http://github.com/BalrajDhawan/Seedha/releases',
      'HTTPS://github.com/BalrajDhawan/Seedha/releases',
      'javascript:alert(1)',
      'intent://github.com/BalrajDhawan/Seedha/releases#Intent;end',
      // control, bidi, whitespace, non-ASCII
      'https://github.com/BalrajDhawan/Seedha/releases/\u202Ekpa.exe',
      'https://github.com/BalrajDhawan/Seedha/releases/\u0000x',
      'https://github.com/BalrajDhawan/Seedha/releases/\u0085x',
      'https://github.com/BalrajDhawan/Seedha/releases/\u200Bx',
      'https://github.com/BalrajDhawan/Seedha/releases/a b',
      'https://github.com/BalrajDhawan/Seedha/releases/\tx',
      'https://gіthub.com/BalrajDhawan/Seedha/releases',
      `https://github.com/BalrajDhawan/Seedha/releases/${'a'.repeat(500)}`,
    ];
    for (const b of bad) expect([b, isOfficialDownloadUrl(b)]).toEqual([b, false]);
  });
});

describe('native update gate (UPD-2)', () => {
  const cfg = { min_native_version: 3, recommended_native_version: 5, update_download_url: null };

  it('parses the installed build number (Android versionCode) safely', () => {
    expect(parseNativeBuild('2')).toBe(2);
    expect(parseNativeBuild(7)).toBe(7);
    expect(parseNativeBuild(' 12 ')).toBe(12);
    for (const bad of [null, undefined, '', '0', '-3', '1.5', 'abc', '1234567890']) expect(parseNativeBuild(bad)).toBeNull();
  });

  it('blocks below min, recommends below recommended, else ok', () => {
    expect(nativeGate(2, cfg)).toEqual({ kind: 'block', installed: 2, min: 3, downloadUrl: brand.releasesUrl });
    expect(nativeGate(3, cfg)).toEqual({ kind: 'recommend', installed: 3, recommended: 5, downloadUrl: brand.releasesUrl });
    expect(nativeGate(5, cfg)).toEqual({ kind: 'ok' });
    expect(nativeGate(9, { ...cfg, update_download_url: 'https://example.com/x' })).toEqual({ kind: 'ok' });
    expect(nativeGate(4, { ...cfg, update_download_url: 'https://example.com/x' })).toMatchObject({ downloadUrl: 'https://example.com/x' });
  });

  it('fail-safe: unknown installed build, development builds and the built-in config never block', () => {
    expect(nativeGate(null, cfg)).toEqual({ kind: 'ok' });
    expect(nativeGate(1, cfg, { buildProfile: 'development' })).toEqual({ kind: 'ok' });
    expect(nativeGate(1, REMOTE_CONFIG_DEFAULTS)).toEqual({ kind: 'ok' });
  });

  it('banner: hidden after "Not now" until a newer build is recommended', () => {
    const g = nativeGate(3, cfg);
    expect(showRecommendBanner(g, null)).toBe(true);
    expect(showRecommendBanner(g, 5)).toBe(false);
    expect(showRecommendBanner(g, 4)).toBe(true);
    expect(showRecommendBanner(nativeGate(2, cfg), null)).toBe(false);
  });

  it('route gate: only the update screen, privacy pages and (signed in) delete account stay reachable', () => {
    const s = { ready: true, signedIn: true, consent: 'given' as const, setup: 'done' as const, nativeUpdateNeeded: true };
    for (const seg of [undefined, 'settings', 'ai', 'ask', 'safety', 'sign-in', 'consent', 'permissions']) {
      expect(decideRoute(s, seg)).toEqual({ redirect: '/update-needed' });
    }
    for (const seg of ['update-needed', 'legal', 'delete-account', 'debug']) expect(decideRoute(s, seg)).toEqual({ ok: true });
    expect(decideRoute({ ...s, signedIn: false }, 'delete-account')).toEqual({ redirect: '/update-needed' });
    expect(decideRoute({ ...s, ready: false }, 'update-needed')).toEqual({ ok: true });
    // Not blocked (any more): the update screen sends you home.
    expect(decideRoute({ ...s, nativeUpdateNeeded: false }, 'update-needed')).toEqual({ redirect: '/' });
    expect(decideRoute({ ...s, nativeUpdateNeeded: false }, undefined)).toEqual({ ok: true });
  });
});

describe('update controller (UPD-1)', () => {
  type Fake = UpdatesApi & { reloads: number; checks: number };
  function fakeApi(o: Partial<{ available: boolean; createdAt: string; rollBack: boolean; failCheck: boolean }> = {}): Fake {
    const api: Fake = {
      channel: 'beta',
      updateId: 'aaaaaaaa-embedded',
      runtimeVersion: 'abcdef1234567890',
      createdAt: new Date('2026-12-19T00:00:00Z'),
      isEmbeddedLaunch: true,
      reloads: 0,
      checks: 0,
      checkForUpdateAsync: async () => {
        api.checks += 1;
        if (o.failCheck) throw new Error('offline');
        return {
          isAvailable: o.available ?? true,
          isRollBackToEmbedded: o.rollBack ?? false,
          manifest: o.rollBack ? undefined : { id: 'bbbbbbbb-new', createdAt: o.createdAt ?? '2026-12-20T12:00:00Z' },
        };
      },
      fetchUpdateAsync: async () => ({ isNew: !o.rollBack, isRollBackToEmbedded: o.rollBack ?? false }),
      reloadAsync: async () => {
        api.reloads += 1;
      },
    };
    return api;
  }

  function setup(api: UpdatesApi | null, o: { critical?: string | null; busy?: boolean; foreground?: boolean } = {}) {
    let busy = o.busy ?? false;
    let foreground = o.foreground ?? true;
    const idle = new Set<() => void>();
    let t = 1_000_000;
    const c = new UpdateController({
      api,
      isBusy: () => busy,
      onIdle: (l) => {
        idle.add(l);
        return () => idle.delete(l);
      },
      isForeground: () => foreground,
      critical: () => ({ beta: o.critical ?? null, production: null }),
      sleep: async () => {},
      now: () => t,
    });
    return {
      c,
      setBusy: (b: boolean) => {
        busy = b;
        if (!b) [...idle].forEach((l) => l());
      },
      setForeground: (f: boolean) => {
        foreground = f;
      },
      advance: (ms: number) => {
        t += ms;
      },
    };
  }
  const flush = () => new Promise((r) => setImmediate(r));

  it('off (dev / web / tests): every call is a no-op', async () => {
    const { c } = setup(null);
    expect(c.current.phase).toBe('off');
    await c.check({ manual: true });
    c.onForeground();
    expect(await c.restartNow()).toBe('none');
    expect(c.current.phase).toBe('off');
    expect(updateStatusText(c.current)).toMatch(/off/);
  });

  it('normal update: downloaded in the background, used at next launch (no restart)', async () => {
    const api = fakeApi();
    const { c } = setup(api);
    await c.check();
    expect(c.current.phase).toBe('ready');
    expect(c.current.ready).toMatchObject({ id: 'bbbbbbbb-new', critical: false });
    expect(api.reloads).toBe(0);
    expect(updateStatusText(c.current)).toMatch(/next time you open the app/);
  });

  it('checks at most every 30 minutes unless asked; failures are reported and retried later', async () => {
    const api = fakeApi({ failCheck: true });
    const { c, advance } = setup(api);
    await c.check();
    expect(c.current.lastError).toBe('offline');
    expect(updateStatusText(c.current)).toMatch(/Could not check/);
    await c.check();
    expect(api.checks).toBe(1);
    await c.check({ manual: true });
    expect(api.checks).toBe(2);
    advance(31 * 60_000);
    c.onForeground();
    await flush();
    expect(api.checks).toBe(3);
  });

  it('no update: idle and "latest"', async () => {
    const { c } = setup(fakeApi({ available: false }));
    await c.check();
    expect(c.current.phase).toBe('idle');
    expect(updateStatusText(c.current)).toMatch(/latest/);
  });

  it('never checks while a task runs; checks when the task ends (a postponed button press is still a press)', async () => {
    const api = fakeApi({ available: false });
    const { c, setBusy } = setup(api, { busy: true });
    await c.check({ manual: true });
    expect(api.checks).toBe(0);
    setBusy(false);
    await flush();
    expect(api.checks).toBe(1);
    // Within 30 minutes: an automatic check is skipped, but a press made during a task still checks after it.
    setBusy(true);
    await c.check();
    setBusy(false);
    await flush();
    expect(api.checks).toBe(1);
    setBusy(true);
    await c.check({ manual: true });
    setBusy(false);
    await flush();
    expect(api.checks).toBe(2);
  });

  it('critical update: short notice, then restart — at once when idle and on screen', async () => {
    const api = fakeApi();
    const { c } = setup(api, { critical: '2026-12-20T00:00:00Z' });
    const phases: string[] = [];
    c.subscribe((s) => phases.push(s.phase));
    await c.check();
    await flush();
    expect(phases).toContain('applying');
    expect(c.current.ready?.critical).toBe(true);
    expect(api.reloads).toBe(1);
  });

  it('critical update NEVER restarts mid-task: a task that starts during the download makes it wait', async () => {
    const api = fakeApi();
    const h = setup(api, { critical: '2026-12-20T00:00:00Z' });
    const fetch = api.fetchUpdateAsync;
    api.fetchUpdateAsync = async () => {
      h.setBusy(true); // the user starts a task while the update downloads
      return fetch();
    };
    await h.c.check();
    await flush();
    expect(h.c.current.phase).toBe('waiting-to-apply');
    expect(api.reloads).toBe(0);
    h.setBusy(false); // task ends
    await flush();
    expect(api.reloads).toBe(1);
  });

  it('a marker arriving after download makes it critical; waits while a task runs and while the app is in the background', async () => {
    const api = fakeApi();
    let marker: string | null = null;
    let busy = false;
    let fg = true;
    const idle = new Set<() => void>();
    const c = new UpdateController({
      api,
      isBusy: () => busy,
      onIdle: (l) => {
        idle.add(l);
        return () => idle.delete(l);
      },
      isForeground: () => fg,
      critical: () => ({ beta: marker, production: null }),
      sleep: async () => {},
    });
    await c.check();
    expect(c.current.phase).toBe('ready');
    busy = true;
    marker = '2026-12-20T00:00:00Z';
    c.reevaluate();
    expect(c.current.phase).toBe('waiting-to-apply');
    expect(updateStatusText(c.current)).toMatch(/as soon as no task is running/);
    expect(api.reloads).toBe(0);
    // Task ends while the app is in the background: still waits.
    fg = false;
    busy = false;
    [...idle].forEach((l) => l());
    await flush();
    expect(api.reloads).toBe(0);
    // Back on screen → notice → restart.
    fg = true;
    c.onForeground();
    await flush();
    expect(api.reloads).toBe(1);
  });

  it('a task that starts during the notice cancels the restart until it ends', async () => {
    const api = fakeApi();
    let busy = false;
    let tapped = false;
    const idle = new Set<() => void>();
    const c = new UpdateController({
      api,
      isBusy: () => busy,
      onIdle: (l) => {
        idle.add(l);
        return () => idle.delete(l);
      },
      isForeground: () => true,
      critical: () => ({ beta: '2026-12-20T00:00:00Z', production: null }),
      // The user taps Start while the (first) notice shows.
      sleep: async () => {
        if (!tapped) busy = true;
        tapped = true;
      },
    });
    await c.check();
    await flush();
    expect(api.reloads).toBe(0);
    expect(c.current.phase).toBe('waiting-to-apply');
    busy = false;
    [...idle].forEach((l) => l());
    await flush();
    expect(api.reloads).toBe(1);
  });

  it('"Restart now" in Settings: only with a downloaded update and no task running', async () => {
    const api = fakeApi();
    let busy = false;
    const c = new UpdateController({
      api,
      isBusy: () => busy,
      onIdle: () => () => {},
      isForeground: () => true,
      critical: () => ({ beta: null, production: null }),
    });
    expect(await c.restartNow()).toBe('none');
    await c.check();
    busy = true;
    expect(await c.restartNow()).toBe('busy');
    expect(api.reloads).toBe(0);
    busy = false;
    expect(await c.restartNow()).toBe('ok');
    expect(api.reloads).toBe(1);
  });

  it('review SHOULD-4: a restart that fails is reported as failed, not as "a task is running"', async () => {
    const api = fakeApi();
    api.reloadAsync = async () => {
      throw new Error('reload not possible');
    };
    const c = new UpdateController({ api, isBusy: () => false, onIdle: () => () => {}, isForeground: () => true, critical: () => ({ beta: null, production: null }) });
    await c.check();
    expect(await c.restartNow()).toBe('failed');
    expect(c.current).toMatchObject({ phase: 'ready', lastError: 'reload not possible' });
  });

  it('review SHOULD-1: a critical update waits while the user is speaking / typing a command (hold), checks still run', async () => {
    resetBusyForTests();
    const api = fakeApi();
    const endHold = beginHold();
    const c = new UpdateController({
      api,
      isBusy,
      isRestartHeld,
      onIdle,
      isForeground: () => true,
      critical: () => ({ beta: '2026-12-20T00:00:00Z', production: null }),
      sleep: async () => {},
    });
    await c.check();
    await flush();
    expect(api.checks).toBe(1);
    expect(c.current.phase).toBe('waiting-to-apply');
    expect(api.reloads).toBe(0);
    endHold(); // command sent / box cleared / listening stopped
    await flush();
    expect(api.reloads).toBe(1);
    resetBusyForTests();
  });

  it('review SHOULD-2: leaving the app during the notice cancels the restart until the user is back', async () => {
    const api = fakeApi();
    let fg = true;
    const c = new UpdateController({
      api,
      isBusy: () => false,
      onIdle: () => () => {},
      isForeground: () => fg,
      critical: () => ({ beta: '2026-12-20T00:00:00Z', production: null }),
      sleep: async () => {
        fg = false; // the user switches to another app during the 3-second notice
      },
    });
    await c.check();
    await flush();
    expect(api.reloads).toBe(0);
    expect(c.current.phase).toBe('waiting-to-apply');
    c.onForeground();
    await flush();
    // Back on screen: notice again (the fake sleep leaves again), so still waiting — never restarted in the background.
    expect(api.reloads).toBe(0);
  });

  it('review SHOULD-3: a clock that goes backwards does not stop automatic checks', async () => {
    const api = fakeApi({ available: false });
    const { c, advance } = setup(api);
    await c.check();
    expect(api.checks).toBe(1);
    advance(-24 * 3600_000);
    await c.check();
    expect(api.checks).toBe(2);
  });

  it('a roll back published with a marker is applied like a critical update', async () => {
    const api = fakeApi({ rollBack: true });
    const { c } = setup(api, { critical: '2026-12-20T00:00:00Z' });
    await c.check();
    await flush();
    expect(c.current.ready).toMatchObject({ rollBack: true, critical: true });
    expect(api.reloads).toBe(1);
  });

  it('info line for support: build, channel, update id, runtime', () => {
    const { c } = setup(fakeApi());
    expect(updateInfoLine(c.current, 2)).toBe('Build 2 · channel beta · built-in code · runtime abcdef12');
    expect(updateInfoLine({ ...c.current, runningEmbedded: false, runningId: 'bbbbbbbb-new' }, null)).toBe(
      'Build – · channel beta · update bbbbbbbb · runtime abcdef12',
    );
  });
});

describe('build configuration (UPD-1 / UPD-3)', () => {
  function load(profile: string) {
    const saved = process.env.EAS_BUILD_PROFILE;
    process.env.EAS_BUILD_PROFILE = profile;
    let mod: { default: (c: { config: object }) => import('expo/config').ExpoConfig; NATIVE_BUILD: number } | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('../../app.config');
    });
    if (saved === undefined) delete process.env.EAS_BUILD_PROFILE;
    else process.env.EAS_BUILD_PROFILE = saved;
    return { cfg: mod!.default({ config: {} }), nativeBuild: mod!.NATIVE_BUILD };
  }

  it('runtime version is the native fingerprint (an update never reaches an incompatible APK)', () => {
    for (const p of ['preview', 'production', 'development']) {
      expect(load(p).cfg.runtimeVersion).toEqual({ policy: 'fingerprint' });
    }
  });

  it('expo-updates points at this EAS project, never blocks start-up, and only checks natively to recover from a crash', () => {
    const { cfg } = load('preview');
    const projectId = (cfg.extra as { eas: { projectId: string } }).eas.projectId;
    expect(cfg.updates).toEqual({
      url: `https://u.expo.dev/${projectId}`,
      enabled: true,
      checkAutomatically: 'ON_ERROR_RECOVERY',
      fallbackToCacheTimeout: 0,
    });
    expect(JSON.stringify(cfg.plugins)).toContain('"expo-updates"');
  });

  it('versionCode is NATIVE_BUILD (the number min/recommended_native_version compare with)', () => {
    const { cfg, nativeBuild } = load('production');
    expect(cfg.android?.versionCode).toBe(nativeBuild);
    expect(Number.isInteger(nativeBuild) && nativeBuild >= 2).toBe(true);
    expect(cfg.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('eas.json: preview builds listen on "beta", production builds on "production"', () => {
    const eas = JSON.parse(fs.readFileSync(path.join(ROOT, 'eas.json'), 'utf8')) as {
      build: Record<string, { channel?: string; extends?: string } | undefined>;
    };
    expect(eas.build.preview?.channel).toBe('beta');
    expect(eas.build.production?.channel).toBe('production');
    expect(eas.build['production-apk']?.extends).toBe('production');
    expect(eas.build['production-apk']?.channel).toBeUndefined();
  });

  it('fingerprint settings: Expo defaults kept; npm scripts, .gitignore and Kotlin tests do not count as native', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { SourceSkips } = require('expo/fingerprint') as typeof import('@expo/fingerprint');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fp = require('../../fingerprint.config.js') as { sourceSkips: number };
    for (const k of ['ExpoConfigVersions', 'ExpoConfigRuntimeVersionIfString', 'EasJson', 'Easignore', 'AutolinkingConfigPaths', 'PackageJsonScriptsAll', 'GitIgnore'] as const) {
      expect(fp.sourceSkips & SourceSkips[k]).toBe(SourceSkips[k]);
    }
    // Never skipped: these must keep needing a new APK.
    for (const k of ['ExpoConfigAll', 'ExpoConfigExtraSection', 'ExpoConfigNames', 'ExpoConfigAndroidPackage', 'ExpoConfigAssets'] as const) {
      expect(fp.sourceSkips & SourceSkips[k]).toBe(0);
    }
    // MUST-2 (review M8-round1): ordinary scripts are skipped, but install / EAS build hooks are hashed back in.
    const extra = (fp as unknown as { extraSources: { type: string; id?: string; contents?: string }[] }).extraSources;
    expect(extra.find((x) => x.id === 'packageJson:lifecycleHooks')).toBeDefined();
    const ignore = fs.readFileSync(path.join(ROOT, '.fingerprintignore'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
    expect(ignore).toEqual(['modules/seedha-agent/android/src/test/**/*']);
  });
});

describe('fingerprint: install and build hooks count as native (review M8-round1 MUST-2)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { _internal: fp } = require('../../fingerprint.config.js') as {
    _internal: {
      HOOK: RegExp;
      lifecycleHooks: (root: string) => Record<string, string>;
      extraSources: (root: string) => { type: string; id?: string; contents?: string; filePath?: string }[];
    };
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const os = require('os') as typeof import('os');

  function project(scripts: Record<string, string>, files: Record<string, string> = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-'));
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts }));
    for (const [f, c] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), c);
    }
    return dir;
  }

  it('recognises every npm / EAS lifecycle hook and nothing else', () => {
    for (const h of ['preinstall', 'install', 'postinstall', 'prepare', 'prepublish', 'prepublishOnly', 'eas-build-pre-install', 'eas-build-post-install', 'eas-build-on-success']) {
      expect(fp.HOOK.test(h)).toBe(true);
    }
    for (const s of ['lint', 'test', 'start', 'android', 'fingerprint:check', 'postinstall:x', 'eas-build-']) expect(fp.HOOK.test(s)).toBe(false);
  });

  it('this repository has no hooks today; adding one changes the fingerprint source, ordinary scripts do not', () => {
    expect(fp.lifecycleHooks(ROOT)).toEqual({});
    const plain = project({ lint: 'eslint .', test: 'jest' });
    const withLint2 = project({ lint: 'eslint .', test: 'jest', lint2: 'eslint src' });
    const hooked = project({ lint: 'eslint .', postinstall: 'node scripts/patch.js' }, { 'scripts/patch.js': 'x' });
    const contents = (d: string) => fp.extraSources(d).find((x) => x.id === 'packageJson:lifecycleHooks')!.contents;
    expect(contents(plain)).toBe(contents(withLint2));
    expect(contents(hooked)).not.toBe(contents(plain));
    // The file a hook runs is hashed too, so editing it is a native change.
    expect(fp.extraSources(hooked).filter((x) => x.type === 'file').map((x) => x.filePath)).toEqual(['scripts/patch.js']);
    expect(fp.extraSources(project({ 'eas-build-post-install': 'node ../outside.js && rm -rf /tmp/x' })).filter((x) => x.type === 'file')).toEqual([]);
  });
});

