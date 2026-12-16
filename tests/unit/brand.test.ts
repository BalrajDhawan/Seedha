import fs from 'fs';
import path from 'path';

import { brand } from '../../src/brand';

/** CLAUDE.md: the working name lives only in src/brand.ts (and app.config.ts reads it). */
const ROOT = path.join(__dirname, '..', '..');
const SCAN_DIRS = ['src', 'modules/seedha-agent/src', 'modules/seedha-agent/android/src', 'modules/seedha-agent/plugin'];

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

describe('brand', () => {
  it('uses neutral application IDs', () => {
    expect(brand.androidPackage).toBe('dev.balraj.phoneagent');
    expect(brand.sandboxAndroidPackage).toBe('dev.balraj.phoneagent.sandbox');
    expect(brand.androidPackage.toLowerCase()).not.toContain(brand.displayName.toLowerCase());
  });

  it('does not hard-code the display name outside src/brand.ts', () => {
    const offenders = SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d)))
      .filter((f) => !f.endsWith(path.join('src', 'brand.ts')))
      .filter((f) => fs.readFileSync(f, 'utf8').includes(brand.displayName));
    expect(offenders).toEqual([]);
  });
});
