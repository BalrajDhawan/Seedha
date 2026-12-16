import { redact } from '../../src/debug/redact';
import { clearLog, getLogLines, log } from '../../src/debug/log';

// Fake values only, built at runtime so secret scanners do not flag this file.
const fakeOpenAi = 'sk-' + 'proj-' + 'A'.repeat(24);
const fakeGoogle = 'AIza' + 'B'.repeat(35);

describe('redact', () => {
  it('removes provider keys, bearer tokens, JWTs and key=value secrets', () => {
    const jwt = 'eyJ' + 'a'.repeat(10) + '.' + 'b'.repeat(10) + '.' + 'c'.repeat(10);
    const out = redact(`k1=${fakeOpenAi} k2 ${fakeGoogle} Authorization: Bearer abcdefghijkl12 ${jwt} api_key=xyz123 password: hunter2`);
    expect(out).not.toContain(fakeOpenAi);
    expect(out).not.toContain(fakeGoogle);
    expect(out).not.toContain('abcdefghijkl12');
    expect(out).not.toContain(jwt);
    expect(out).not.toContain('xyz123');
    expect(out).not.toContain('hunter2');
  });

  it('leaves normal text alone', () => {
    expect(redact('step 3: tap {"index":4} -> ok')).toBe('step 3: tap {"index":4} -> ok');
  });
});

describe('log ring buffer', () => {
  beforeEach(clearLog);

  it('redacts on the way in', () => {
    log(`using ${fakeGoogle}`);
    expect(getLogLines()[0]).toContain('[redacted-key]');
  });

  it('keeps only the last 500 lines', () => {
    for (let i = 0; i < 520; i += 1) log(`line ${i}`);
    const lines = getLogLines();
    expect(lines).toHaveLength(500);
    expect(lines[0]).toContain('line 20');
  });
});
