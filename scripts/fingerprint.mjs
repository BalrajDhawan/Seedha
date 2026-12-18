#!/usr/bin/env node
/**
 * UPD-3 helper: does a change need a new APK, or can it go over the air?
 *
 * The runtime version of every build is a fingerprint of its native parts (app.config.ts:
 * runtimeVersion policy "fingerprint"; what counts is set in fingerprint.config.js). An over-the-air update
 * only reaches phones whose APK has the SAME fingerprint. This script computes the fingerprint (Android, for
 * the "preview" = beta and "production" build profiles) and compares it:
 *
 *   node scripts/fingerprint.mjs check            against native-fingerprint.json (the last native build)
 *   node scripts/fingerprint.mjs against <ref>    against another commit, e.g. origin/main (is THIS diff native?)
 *   node scripts/fingerprint.mjs record           write native-fingerprint.json (only when cutting a native build)
 *
 * Options: --strict  exit 1 when the fingerprint differs (for CI or a pre-publish check).
 *
 * Commit tags: a commit that changes the fingerprint is [native] (needs a new APK); one that does not is [ota].
 * Before publishing an over-the-air update, `check` must say "same" — otherwise the update would not reach the
 * phones that have the last APK (EAS would publish it for a runtime no phone has).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RECORD = path.join(ROOT, 'native-fingerprint.json');
const PROFILES = ['preview', 'production'];

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const [cmd = 'check', ref] = args.filter((a) => !a.startsWith('--'));

/** Source key → hash, so two fingerprints can be compared without storing big blobs. */
function summarize(fp) {
  const sources = {};
  for (const s of fp.sources) {
    // A source without a hash (e.g. the gitignored local android/ folder in the managed workflow) adds nothing.
    if (s.hash === null || s.hash === undefined) continue;
    const key = s.type === 'package' ? `package:${s.name}` : s.type === 'contents' ? `contents:${s.id}` : `${s.type}:${s.filePath}`;
    sources[key] = s.hash;
  }
  return { hash: fp.hash, sources };
}

async function compute(projectRoot, profile) {
  // app.config.ts reads EAS_BUILD_PROFILE (as on the EAS build servers); its `extra` is part of the fingerprint.
  const saved = { eas: process.env.EAS_BUILD_PROFILE, variant: process.env.APP_VARIANT };
  process.env.EAS_BUILD_PROFILE = profile;
  delete process.env.APP_VARIANT;
  try {
    const require = (await import('node:module')).createRequire(path.join(projectRoot, 'package.json'));
    const { createFingerprintAsync } = require('@expo/fingerprint');
    return summarize(await createFingerprintAsync(projectRoot, { platforms: ['android'] }));
  } finally {
    if (saved.eas === undefined) delete process.env.EAS_BUILD_PROFILE;
    else process.env.EAS_BUILD_PROFILE = saved.eas;
    if (saved.variant !== undefined) process.env.APP_VARIANT = saved.variant;
  }
}

function changed(a, b) {
  const keys = new Set([...Object.keys(a.sources), ...Object.keys(b.sources)]);
  return [...keys].filter((k) => a.sources[k] !== b.sources[k]).sort();
}

function report(label, base, now) {
  let differs = false;
  for (const p of PROFILES) {
    if (!base[p]) {
      console.log(`${p}: no recorded fingerprint to compare with`);
      continue;
    }
    if (base[p].hash === now[p].hash) {
      console.log(`${p}: SAME as ${label} (${now[p].hash.slice(0, 12)}) — JS-only, can ship over the air [ota]`);
    } else {
      differs = true;
      console.log(`${p}: DIFFERENT from ${label} (${base[p].hash.slice(0, 12)} → ${now[p].hash.slice(0, 12)}) — needs a new APK [native]`);
      for (const k of changed(base[p], now[p])) console.log(`    changed: ${k}`);
    }
  }
  if (differs && strict) process.exit(1);
}

async function computeAll(projectRoot) {
  const out = {};
  for (const p of PROFILES) out[p] = await compute(projectRoot, p);
  return out;
}

async function main() {
  if (cmd === 'record') {
    const now = await computeAll(ROOT);
    const appConfig = fs.readFileSync(path.join(ROOT, 'app.config.ts'), 'utf8');
    const nativeBuild = Number(/export const NATIVE_BUILD = (\d+);/.exec(appConfig)?.[1] ?? NaN);
    const record = {
      comment:
        'UPD-3: native fingerprint of the last installable build (written by `npm run fingerprint:record` when a native build is cut; see docs/RELEASE.md). Over-the-air updates must match it.',
      nativeBuild,
      recordedAt: new Date().toISOString(),
      profiles: Object.fromEntries(PROFILES.map((p) => [p, { hash: now[p].hash, sources: now[p].sources }])),
    };
    fs.writeFileSync(RECORD, `${JSON.stringify(record, null, 2)}\n`);
    for (const p of PROFILES) console.log(`${p}: recorded ${now[p].hash} for native build ${nativeBuild}`);
    return;
  }
  if (cmd === 'check') {
    if (!fs.existsSync(RECORD)) {
      console.log('No native-fingerprint.json yet: run `npm run fingerprint:record` when the next native build is made.');
      return;
    }
    const rec = JSON.parse(fs.readFileSync(RECORD, 'utf8'));
    report(`native build ${rec.nativeBuild}`, rec.profiles, await computeAll(ROOT));
    return;
  }
  if (cmd === 'against') {
    if (!ref) throw new Error('usage: fingerprint.mjs against <git-ref>');
    const lockNow = fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8');
    const lockThen = execFileSync('git', ['show', `${ref}:package-lock.json`], { cwd: ROOT, encoding: 'utf8' });
    if (lockNow !== lockThen) {
      console.log(`package-lock.json differs from ${ref}: dependencies changed — treat as [native] unless only JS-only packages changed.`);
      if (strict) process.exit(1);
      return;
    }
    // Same dependencies: check the other commit out next to this one and reuse node_modules.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fingerprint-'));
    try {
      execFileSync('git', ['worktree', 'add', '--detach', dir, ref], { cwd: ROOT, stdio: 'ignore' });
      fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
      const base = await computeAll(dir);
      report(ref, base, await computeAll(ROOT));
    } finally {
      execFileSync('git', ['worktree', 'remove', '--force', dir], { cwd: ROOT, stdio: 'ignore' });
      fs.rmSync(dir, { recursive: true, force: true });
    }
    return;
  }
  throw new Error(`unknown command: ${cmd}`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(2);
});
