import { buildDebugReport } from '../../src/debug/report';

const base = {
  appVersion: '0.1.0 (1)',
  buildProfile: 'preview',
  device: { model: 'Pixel 8' },
  logs: ['a', 'b'],
  screens: ['{"v":1,"pkg":"x","nodes":[]}'],
};

describe('buildDebugReport', () => {
  it('builds a row for preview builds', () => {
    const row = buildDebugReport(base);
    expect(row.build_profile).toBe('preview');
    expect(row.screens).toEqual([{ v: 1, pkg: 'x', nodes: [] }]);
    expect(row.note).toBeNull();
  });

  it('refuses production builds', () => {
    expect(() => buildDebugReport({ ...base, buildProfile: 'production' })).toThrow(/only available/);
  });

  it('keeps only the last 20 screens and 500 log lines', () => {
    const row = buildDebugReport({
      ...base,
      logs: Array.from({ length: 600 }, (_, i) => `l${i}`),
      screens: Array.from({ length: 30 }, (_, i) => JSON.stringify({ n: i })),
    });
    expect(row.logs).toHaveLength(500);
    expect(row.screens).toHaveLength(20);
    expect(row.screens[0]).toEqual({ n: 10 });
  });

  it('redacts keys in logs and the note', () => {
    const key = 'AIza' + 'Q'.repeat(35);
    const row = buildDebugReport({ ...base, logs: [`key ${key}`], note: `my key is ${key}` });
    expect(JSON.stringify(row)).not.toContain(key);
  });

  it('keeps unparsable screens as a marker instead of failing', () => {
    const row = buildDebugReport({ ...base, screens: ['not json'] });
    expect(row.screens).toEqual([{ unparsable: true }]);
  });
});
