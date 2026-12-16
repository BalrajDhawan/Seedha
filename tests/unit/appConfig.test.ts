import type { ExpoConfig } from 'expo/config';

function load(profile: string | undefined, variant?: string): ExpoConfig {
  const saved = { eas: process.env.EAS_BUILD_PROFILE, variant: process.env.APP_VARIANT };
  delete process.env.APP_VARIANT;
  if (variant) process.env.APP_VARIANT = variant;
  if (profile) process.env.EAS_BUILD_PROFILE = profile;
  else delete process.env.EAS_BUILD_PROFILE;
  let cfg: ExpoConfig | undefined;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../../app.config');
    cfg = mod.default({ config: {} });
  });
  process.env.EAS_BUILD_PROFILE = saved.eas;
  process.env.APP_VARIANT = saved.variant;
  if (saved.eas === undefined) delete process.env.EAS_BUILD_PROFILE;
  if (saved.variant === undefined) delete process.env.APP_VARIANT;
  return cfg!;
}

describe('app.config.ts', () => {
  it('fails closed: no profile and no APP_VARIANT means production, debug tools OFF', () => {
    expect(load(undefined).extra).toMatchObject({ buildProfile: 'production', debugTools: false });
  });

  it('unknown profiles get debug tools OFF', () => {
    expect(load('staging').extra).toMatchObject({ debugTools: false });
    expect(load(undefined, 'whatever').extra).toMatchObject({ debugTools: false });
  });

  it('APP_VARIANT=development (npm scripts, Playwright) turns debug tools ON', () => {
    expect(load(undefined, 'development').extra).toMatchObject({ buildProfile: 'development', debugTools: true });
  });

  it('production builds have debug tools OFF', () => {
    expect(load('production').extra).toMatchObject({ buildProfile: 'production', debugTools: false });
  });

  it.each(['development', 'preview'])('%s builds have debug tools ON', (p) => {
    expect(load(p).extra).toMatchObject({ buildProfile: p, debugTools: true });
  });

  it('uses the neutral package id and the config plugin', () => {
    const c = load('preview');
    expect(c.android?.package).toBe('dev.balraj.phoneagent');
    expect(JSON.stringify(c.plugins)).toContain('modules/seedha-agent/app.plugin.js');
    expect(JSON.stringify(c.plugins)).toContain('"minSdkVersion":28');
  });
});
