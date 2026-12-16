import type { NativePermissionStates } from '../../modules/seedha-agent/src/PhoneAgentCore.types';
import { brand } from '../../src/brand';
import { createNativeDevice } from '../../src/native/agent';
import { createMockAgentModule, MOCK_DEFAULT_PERMISSIONS } from '../../src/native/mock';
import { fixPermission, openMakerSettings } from '../../src/permissions/actions';
import { buildChecklist, canStartAgentTask, progress, STEP_ORDER } from '../../src/permissions/checklist';
import { STEP_COPY } from '../../src/permissions/copy';
import { OEM_TIPS, oemFamily, tipsFor } from '../../src/permissions/oem';
import { runSandboxDemo, withScreenTap } from '../../src/agent/demo';

const base: NativePermissionStates = { ...MOCK_DEFAULT_PERMISSIONS };
const allOn: NativePermissionStates = {
  ...base,
  accessibilityInSettings: true,
  accessibilityConnected: true,
  restrictedSettings: 'allowed',
  microphone: true,
  notifications: true,
  batteryUnrestricted: true,
};
const state = (s: NativePermissionStates, id: string) => buildChecklist(s).find((i) => i.id === id)!.state;

type MockGlobal = { __PHONE_AGENT_MOCK__?: { permissions?: Partial<NativePermissionStates>; opened?: string[] } };
const g = globalThis as MockGlobal;
afterEach(() => {
  delete g.__PHONE_AGENT_MOCK__;
});

describe('ONB-2 checklist', () => {
  it('has all five steps (a–e), restricted settings first, only Accessibility required', () => {
    const items = buildChecklist(base);
    expect(items.map((i) => i.id)).toEqual(STEP_ORDER);
    expect(items.map((i) => i.letter).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(items.filter((i) => i.required).map((i) => i.id)).toEqual(['accessibility']);
  });

  it('shows ✗ for everything on a fresh sideloaded Android 14 phone', () => {
    expect(buildChecklist(base).map((i) => i.state)).toEqual(['todo', 'todo', 'todo', 'todo', 'todo']);
    expect(progress(buildChecklist(base))).toEqual({ done: 0, total: 5 });
  });

  it('shows ✓ for everything when all is allowed', () => {
    expect(buildChecklist(allOn).every((i) => i.state === 'done')).toBe(true);
    expect(progress(buildChecklist(allOn))).toEqual({ done: 5, total: 5 });
  });

  it('reflects each permission independently', () => {
    for (const [key, id] of [
      ['microphone', 'microphone'],
      ['notifications', 'notifications'],
      ['batteryUnrestricted', 'battery'],
    ] as const) {
      expect(state({ ...base, [key]: true }, id)).toBe('done');
      expect(state({ ...allOn, [key]: false }, id)).toBe('todo');
    }
  });

  it('Accessibility counts only when switched on AND running', () => {
    expect(state({ ...base, accessibilityInSettings: true }, 'accessibility')).toBe('todo');
    expect(buildChecklist({ ...base, accessibilityInSettings: true })[1]!.note).toMatch(/off and on again/);
    expect(state({ ...base, accessibilityInSettings: true, accessibilityConnected: true }, 'accessibility')).toBe('done');
  });

  it('restricted settings: not needed before Android 13, done once allowed or once Accessibility is on, ? if unknown', () => {
    expect(state({ ...base, sdkInt: 32, restrictedSettings: 'not_needed' }, 'restrictedSettings')).toBe('not_needed');
    expect(state({ ...base, restrictedSettings: 'allowed' }, 'restrictedSettings')).toBe('done');
    expect(state({ ...base, restrictedSettings: 'unknown' }, 'restrictedSettings')).toBe('unknown');
    expect(state({ ...base, accessibilityInSettings: true, accessibilityConnected: true }, 'restrictedSettings')).toBe('done');
    expect(state({ ...allOn, sdkInt: 30, restrictedSettings: 'not_needed' }, 'restrictedSettings')).toBe('not_needed');
    expect(progress(buildChecklist({ ...allOn, sdkInt: 30, restrictedSettings: 'not_needed' }))).toEqual({ done: 5, total: 5 });
  });

  it('blocks agent tasks until Accessibility is on (ONB-2 AC)', () => {
    expect(canStartAgentTask(base)).toMatchObject({ ok: false, category: 'PERMISSION_MISSING', missing: 'accessibility' });
    expect(canStartAgentTask({ ...base, accessibilityInSettings: true })).toMatchObject({ ok: false });
    // Other permissions are not required.
    expect(canStartAgentTask({ ...base, accessibilityInSettings: true, accessibilityConnected: true })).toEqual({ ok: true });
  });

  it('the agent loop itself refuses to start without Accessibility (no screen read, no AI call)', async () => {
    const mod = createMockAgentModule();
    const readScreen = jest.spyOn(mod, 'readScreen');
    const r = await runSandboxDemo(createNativeDevice(mod), brand.sandboxAndroidPackage);
    expect(r.status).toBe('failed');
    expect(r.error).toBe('PERMISSION_MISSING');
    expect(r.steps).toHaveLength(0);
    expect(r.usage.inputTokens).toBe(0);
    expect(readScreen).not.toHaveBeenCalled();
  });

  it('device wrappers pass the readiness check through (fail closed, async too)', async () => {
    const mod = createMockAgentModule();
    const wrapped = withScreenTap(createNativeDevice(mod)).device;
    expect(await wrapped.isReady()).toBe(false);
    g.__PHONE_AGENT_MOCK__ = { permissions: { accessibilityInSettings: true, accessibilityConnected: true } };
    expect(await wrapped.isReady()).toBe(true);
  });

  it('copy: every step has a title, reason, steps and a button; restricted settings explains the ⋮ menu', () => {
    for (const id of STEP_ORDER) {
      const c = STEP_COPY[id];
      expect(c.title && c.why && c.button).toBeTruthy();
      expect(c.how.length).toBeGreaterThan(0);
    }
    expect(STEP_COPY.restrictedSettings.how.join(' ')).toMatch(/⋮.*Allow restricted settings/);
    expect(STEP_COPY.accessibility.why).toContain(brand.displayName);
  });
});

describe('ONB-2(e) phone-maker battery tips', () => {
  it.each([
    ['Xiaomi', 'Redmi', 'xiaomi'],
    ['Xiaomi', 'POCO', 'xiaomi'],
    ['Xiaomi', 'Xiaomi', 'xiaomi'],
    ['OPPO', 'OPPO', 'oppo_realme'],
    ['realme', 'realme', 'oppo_realme'],
    ['vivo', 'vivo', 'vivo'],
    ['vivo', 'iQOO', 'vivo'],
    ['samsung', 'samsung', 'samsung'],
    ['OnePlus', 'OnePlus', 'oneplus'],
    ['OPPO', 'OnePlus', 'oneplus'],
    ['Google', 'google', 'other'],
    ['', '', 'other'],
  ])('%s / %s → %s', (m, b, family) => {
    expect(oemFamily(m, b)).toBe(family);
  });

  it('every maker has plain steps that name the app (from brand.ts)', () => {
    for (const tips of Object.values(OEM_TIPS)) {
      expect(tips.steps.length).toBeGreaterThan(0);
      expect(tips.steps.join(' ')).toContain(brand.displayName);
    }
    for (const f of ['xiaomi', 'oppo_realme', 'vivo', 'samsung', 'oneplus'] as const) {
      expect(OEM_TIPS[f].components.length).toBeGreaterThan(0);
    }
    expect(tipsFor('samsung').steps.join(' ')).toMatch(/Unrestricted/);
    expect(tipsFor('Xiaomi').steps.join(' ')).toMatch(/Autostart/);
  });

  it("opens the maker's screen, or App info when there is none", () => {
    g.__PHONE_AGENT_MOCK__ = {};
    expect(openMakerSettings(tipsFor('Xiaomi'))).toBe('Autostart');
    expect(g.__PHONE_AGENT_MOCK__.opened).toEqual([
      'component:com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity',
    ]);
    expect(openMakerSettings(tipsFor('Google'))).toBe('App info');
    expect(g.__PHONE_AGENT_MOCK__.opened?.at(-1)).toBe('appDetails');
  });
});

describe('checklist buttons open the right screen', () => {
  it.each([
    ['accessibility', 'accessibility'],
    ['restrictedSettings', 'appDetails'],
    ['battery', 'battery'],
    ['notifications', 'notifications'],
  ] as const)('%s → %s', async (id, opened) => {
    g.__PHONE_AGENT_MOCK__ = {};
    await fixPermission(id, 34);
    expect(g.__PHONE_AGENT_MOCK__.opened).toContain(opened);
  });
});

describe('web/Jest mock follows test overrides', () => {
  it('reports overridden permission state, incl. isServiceEnabled', () => {
    const mod = createMockAgentModule();
    expect(mod.isServiceEnabled()).toBe(false);
    g.__PHONE_AGENT_MOCK__ = { permissions: { accessibilityInSettings: true, accessibilityConnected: true, microphone: true } };
    expect(mod.isServiceEnabled()).toBe(true);
    expect(mod.getPermissionStates()).toMatchObject({ microphone: true, notifications: false, sdkInt: 34 });
  });
});
