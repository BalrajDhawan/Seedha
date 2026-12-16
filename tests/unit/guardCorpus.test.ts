import fs from 'fs';
import path from 'path';

import { classifyTapDetail, foldLabel } from '../../src/agent/guards';
import { decideTap } from '../../src/agent/safety/decide';
import { DEFAULT_SAFETY_SETTINGS } from '../../src/agent/safety/settings';
import { loadFixture } from '../harness/simulator';
import { BUILTIN_BLOCKED_APPS, BUILTIN_PAYMENT_APPS } from '../../src/agent/safety/lists';
import { KO, recipientStatus, SKIP_AT_START, STOP_WORDS, TRIGGERS } from '../../src/agent/safety/recipient';
import { redactCodes, typingRefusal } from '../../src/agent/safety/secrets';

/**
 * The shared tables in tests/shared/*.tsv are read by BOTH this test (JS layer) and
 * GuardCorpusTest.kt (native layer), so the two guard layers cannot drift apart
 * (review M4-round4 SHOULD-2, STATUS item 29).
 */
const SHARED = path.join(__dirname, '../shared');
const unescape = (s: string) => s.replace(/\\u([0-9A-Fa-f]{4})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));

function readTable(name: string): string[][] {
  const lines = fs.readFileSync(path.join(SHARED, name), 'utf8').split('\n');
  const rows = lines.filter((l) => l !== '' && !l.startsWith('#')).map((l) => l.split('\t').map(unescape));
  return rows.slice(1); // header
}

describe('shared tap-label table (JS layer; the Kotlin layer reads the same file)', () => {
  const rows = readTable('tap-labels.tsv');
  it('has the full corpus (≈170 review labels + M5 additions) and every kind', () => {
    expect(rows.length).toBeGreaterThanOrEqual(200);
    expect(new Set(rows.map((r) => r[0]))).toEqual(new Set(['payment', 'sensitive', 'delete', 'call', 'message', 'normal']));
  });
  it.each(rows.map((r) => [r[0]!, r[1] ?? '', r[2] ?? '', r[3] ?? '', r[4] ?? ''] as const))(
    '%s <- pkg=%j text=%j desc=%j id=%j',
    (expect_, pkg, text, desc, id) => {
      const c = classifyTapDetail({ text: text || undefined, desc: desc || undefined, id: id || undefined }, pkg);
      expect(c.kind === 'confirm' ? c.category : c.kind).toBe(expect_);
    },
  );
});

describe('shared SAFE-4 / SAFE-2a tables (JS layer)', () => {
  it.each(readTable('otp-redaction.tsv'))('redacts %j -> %j', (input, expected) => {
    expect(redactCodes(input!)).toBe(expected);
  });
  it.each(readTable('typing-cases.tsv'))('typing into %j: %j -> %s', (field, text, expected) => {
    expect(typingRefusal(field!, text!) ? 'block' : 'allow').toBe(expected);
  });
  it.each(readTable('recipient-cases.tsv'))('command %j, recipient %j -> %s', (command, recipient, expected) => {
    expect(recipientStatus(command!, recipient || null)).toBe(expected);
  });
});

describe('shared screen-level decisions (JS decideTap; Kotlin TapPolicy.decide reads the same table)', () => {
  it.each(readTable('tap-decisions.tsv'))('%s | %s | %s | element %s -> %s', (fixture, command, levels, index, expected) => {
    const screen = loadFixture(fixture!);
    const level = levels === 'auto' ? 'auto' : 'ask';
    const settings = { ...DEFAULT_SAFETY_SETTINGS, levels: { message: level, call: level, delete: level } as const };
    const d = decideTap(screen, screen.nodes[Number(index)]!, command!, settings);
    const got = d.action === 'guarded' ? (d.needsConfirm ? 'ask' : 'auto') : d.action;
    expect(got).toBe(expected);
  });
});

describe('built-in app lists: the JS copy equals the native copy (SafetyLists.kt)', () => {
  const kt = fs.readFileSync(
    path.join(__dirname, '../../modules/seedha-agent/android/src/main/java/dev/balraj/phoneagent/core/guard/SafetyLists.kt'),
    'utf8',
  );
  const block = (name: string) => {
    const m = new RegExp(`val ${name}[^=]*= setOf\\(([\\s\\S]*?)\\n  \\)`).exec(kt);
    return [...(m?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((x) => x[1]).sort();
  };
  it('payment apps', () => {
    expect(block('BUILTIN_PAYMENT_APPS')).toEqual([...BUILTIN_PAYMENT_APPS].sort());
  });
  it('blocked apps (password managers, authenticators)', () => {
    expect(block('BUILTIN_BLOCKED_APPS')).toEqual([...BUILTIN_BLOCKED_APPS].sort());
  });
});

describe('recipient word lists: the JS copy equals the native copy (RecipientGuard.kt; review M5-round2 SHOULD-8)', () => {
  const kt = fs.readFileSync(
    path.join(__dirname, '../../modules/seedha-agent/android/src/main/java/dev/balraj/phoneagent/core/guard/RecipientGuard.kt'),
    'utf8',
  );
  const words = (name: string) => {
    const m = new RegExp(`val ${name}[^=]*= (?:setOf|listOf)\\(([\\s\\S]*?)\\)`).exec(kt);
    return [...new Set([...(m?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((x) => foldLabel(x[1]!)))].sort();
  };
  it.each([
    ['STOP_WORDS', STOP_WORDS],
    ['TRIGGERS', TRIGGERS],
    ['KO', KO],
    ['SKIP_AT_START', SKIP_AT_START],
  ] as const)('%s', (name, js) => {
    expect(words(name)).toEqual([...js].sort());
  });
});

/** Reviews M5-round3/4: the money-label sweep, one grid in tests/shared/money-sweep.tsv for both layers. */
describe('money-label sweep (tests/shared/money-sweep.tsv; Kotlin GuardCorpusTest.moneySweep runs the same grid)', () => {
  it('every verb × amount × shape is a payment button', () => {
    const rows = readTable('money-sweep.tsv');
    const of = (k: string) => rows.filter((r) => r[0] === k).map((r) => r[1]!);
    const [name] = of('name');
    const missed: string[] = [];
    let n = 0;
    for (const v of of('verb'))
      for (const a of of('amount'))
        for (const t of of('shape')) {
          const l = t.replace('{v}', v).replace('{a}', a).replace(/\{name\}/g, name!);
          n += 1;
          if (classifyTapDetail({ text: l }).kind !== 'payment') missed.push(l);
        }
    expect(n).toBeGreaterThanOrEqual(5000);
    expect(missed).toEqual([]);
  });
});
