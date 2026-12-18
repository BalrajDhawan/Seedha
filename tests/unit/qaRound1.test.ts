import { classifyLaunch, LAUNCH_TTL_MS, setPendingLaunch, takePendingLaunch, takePrefill } from '../../src/voice/entry';

/**
 * QA round 1 (docs/qa/TEST-CASES.md TC-CMD-4-4): links from outside the app (any web page or app can open
 * `<scheme>://…`) must never make the app listen, start a task or fill the command box.
 */
// A pretend per-install token (32 hex characters), built at runtime so the secret scan stays quiet.
const TOKEN = Array.from({ length: 32 }, (_, i) => (i % 16).toString(16)).join('');

describe('TC-CMD-4-4: outside deep links cannot make the app listen', () => {
  it.each([
    ['no token', { voice: '1' }],
    ['wrong token', { voice: '1', t: 'f'.repeat(32) }],
    ['token one character short', { voice: '1', t: TOKEN.slice(0, 31) }],
    ['token in upper case', { voice: '1', t: TOKEN.toUpperCase() }],
    ['both t and a', { voice: '1', t: TOKEN, a: TOKEN }],
    ['voice=true instead of 1', { voice: 'true', t: TOKEN }],
    ['listen parameter', { listen: 'n1' }],
    ['command parameter', { voice: '1', command: 'WhatsApp Mom: hi', run: '1' }],
    ['array smuggling a second value', { voice: ['0', '1'], t: TOKEN }],
  ])('%s → only opens the chat with the keyboard', (_l, params) => {
    expect(classifyLaunch(params as Record<string, unknown>, TOKEN)).toBe('type');
  });

  it('an empty or malformed install token never matches anything', () => {
    expect(classifyLaunch({ voice: '1', t: '' }, '')).toBe('type');
    expect(classifyLaunch({ voice: '1', t: 'abc' }, 'abc')).toBe('type');
  });

  it('the app\'s own shortcut (correct token) listens; long-press home is "assist"', () => {
    expect(classifyLaunch({ voice: '1', t: TOKEN }, TOKEN)).toBe('voice');
    expect(classifyLaunch({ voice: '1', a: TOKEN }, TOKEN)).toBe('assist');
  });

  it('a verified launch is used once and expires; nothing pre-fills the command box from outside', () => {
    setPendingLaunch('voice', 1000);
    expect(takePendingLaunch(1000 + LAUNCH_TTL_MS + 1)).toBeNull();
    setPendingLaunch('voice', 1000);
    expect(takePendingLaunch(1001)).toBe('voice');
    expect(takePendingLaunch(1002)).toBeNull();
    expect(takePrefill()).toBeNull();
  });
});
