import { decideRoute } from '../../src/backend/gate';
import { SAMPLE_COMMANDS } from '../../src/onboarding/samples';
import { parsePrefs } from '../../src/ui/AppearanceProvider';
import { contrastRatio, DEFAULT_PREFS, LARGE_TEXT_SCALE, makeTheme } from '../../src/ui/theme';

describe('ONB-4 sample commands', () => {
  it('offers exactly three, from use cases U1, U6 and U4', () => {
    expect(SAMPLE_COMMANDS.map((s) => s.useCase)).toEqual(['U1', 'U6', 'U4']);
  });
  it('are safe: no send, post, call, delete, pay or buy', () => {
    const risky = /\b(send|post|call|delete|pay|buy|order|checkout|forward)\b|भेज|पोस्ट|हटा|कॉल|भुगतान|खरीद/i;
    for (const s of SAMPLE_COMMANDS) expect(s.command).not.toMatch(risky);
  });
});

describe('first-run setup in the route gate (ONB-2 / ONB-4)', () => {
  const s = (setup: 'unknown' | 'needed' | 'done') => ({ ready: true, signedIn: true, consent: 'given' as const, setup });
  it('sends a new user from consent to the permission checklist, not home', () => {
    expect(decideRoute(s('needed'), 'consent')).toEqual({ redirect: '/permissions' });
    expect(decideRoute(s('needed'), undefined)).toEqual({ redirect: '/permissions' });
    expect(decideRoute(s('needed'), 'sign-in')).toEqual({ redirect: '/permissions' });
  });
  it('allows the setup screens, settings and legal during setup', () => {
    for (const seg of ['permissions', 'tutorial', 'display', 'settings', 'legal', 'debug', 'delete-account']) {
      expect(decideRoute(s('needed'), seg)).toEqual({ ok: true });
    }
  });
  it('waits while the setup flag is loading, except on setup/settings screens', () => {
    expect(decideRoute(s('unknown'), undefined)).toEqual({ wait: true });
    expect(decideRoute(s('unknown'), 'consent')).toEqual({ wait: true });
    expect(decideRoute(s('unknown'), 'settings')).toEqual({ ok: true });
  });
  it('after setup, home is open and the checklist stays reachable', () => {
    expect(decideRoute(s('done'), undefined)).toEqual({ ok: true });
    expect(decideRoute(s('done'), 'permissions')).toEqual({ ok: true });
    expect(decideRoute(s('done'), 'consent')).toEqual({ redirect: '/' });
  });
  it('signed-out users still go to sign-in first', () => {
    expect(decideRoute({ ready: true, signedIn: false, consent: 'unknown', setup: 'needed' }, 'permissions')).toEqual({
      redirect: '/sign-in',
    });
  });
});

describe('PRIV-4 text and display', () => {
  it('large text scales every font and makes buttons taller', () => {
    const normal = makeTheme(DEFAULT_PREFS);
    const large = makeTheme({ ...DEFAULT_PREFS, largeText: true });
    for (const k of ['h1', 'h2', 'body', 'muted', 'buttonText', 'input'] as const) {
      const a = normal.ui[k].fontSize as number;
      expect(large.ui[k].fontSize).toBe(Math.round(a * LARGE_TEXT_SCALE));
    }
    expect(large.ui.button.minHeight).toBeGreaterThan(normal.ui.button.minHeight as number);
    expect(normal.ui.button.minHeight).toBeGreaterThanOrEqual(48);
  });

  it('high contrast meets WCAG AAA (7:1) for text, muted text, buttons and status colours', () => {
    const { colors: c, ui } = makeTheme({ ...DEFAULT_PREFS, highContrast: true });
    expect(contrastRatio(c.text, c.background)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(c.muted, c.card)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(c.ok, c.card)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(c.bad, c.card)).toBeGreaterThanOrEqual(7);
    expect(ui.card.borderWidth).toBe(2);
  });

  it('normal theme meets WCAG AA (4.5:1) for text, buttons, links and status colours', () => {
    const { colors: c } = makeTheme(DEFAULT_PREFS);
    for (const bg of [c.background, c.card]) {
      expect(contrastRatio(c.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.muted, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.primary, bg)).toBeGreaterThanOrEqual(4.5); // links
      expect(contrastRatio(c.ok, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.bad, bg)).toBeGreaterThanOrEqual(4.5); // "✗ Not yet"
    }
    expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5); // button text
    expect(contrastRatio(c.text, c.card)).toBeGreaterThanOrEqual(4.5); // secondary button text
  });

  it('reads saved settings safely', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('not json')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"largeText":true,"voiceFirst":"yes"}')).toEqual({ ...DEFAULT_PREFS, largeText: true });
  });

  it('contrastRatio matches known values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });
});
