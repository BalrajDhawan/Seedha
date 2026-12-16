import { StyleSheet } from 'react-native';

/**
 * Colours and shared styles. PRIV-4: the app's own accessibility settings (large text,
 * high contrast) change these through `makeTheme`; screens read the current theme with
 * `useTheme()` (src/ui/AppearanceProvider.tsx). `colors`/`ui` below are the default theme.
 */
export type AppearancePrefs = {
  /** Bigger text and bigger buttons (on top of the phone's own font size setting). */
  largeText: boolean;
  /** Black-on-white text, dark buttons, borders around cards (WCAG AAA contrast, ≥ 7:1). */
  highContrast: boolean;
  /** Home screen leads with a big microphone button instead of the text box. */
  voiceFirst: boolean;
};

export const DEFAULT_PREFS: AppearancePrefs = { largeText: false, highContrast: false, voiceFirst: false };

export type Palette = {
  primary: string;
  /** Text on top of `primary`. */
  onPrimary: string;
  text: string;
  muted: string;
  ok: string;
  bad: string;
  card: string;
  border: string;
  white: string;
  background: string;
};

/**
 * Default look. Buttons and links use a darker shade of the brand blue (the brand colour
 * itself is only 3.5:1 with white text), so every text/background pair here is at least
 * 4.5:1 (WCAG AA, unit-tested). The brand colour stays for the icon and splash.
 */
export const NORMAL_PRIMARY = '#1967d2';

const NORMAL: Palette = {
  primary: NORMAL_PRIMARY,
  onPrimary: '#ffffff',
  text: '#1b1b1f',
  muted: '#5f6368',
  ok: '#188038',
  bad: '#c5221f',
  card: '#f1f3f4',
  border: '#dadce0',
  white: '#ffffff',
  background: '#ffffff',
};

const HIGH_CONTRAST: Palette = {
  primary: '#0b3d91',
  onPrimary: '#ffffff',
  text: '#000000',
  muted: '#1f1f1f',
  ok: '#0b5d1e',
  bad: '#a50e0e',
  card: '#ffffff',
  border: '#000000',
  white: '#ffffff',
  background: '#ffffff',
};

export const LARGE_TEXT_SCALE = 1.3;

export function makeTheme(prefs: AppearancePrefs) {
  const c = prefs.highContrast ? HIGH_CONTRAST : NORMAL;
  const k = prefs.largeText ? LARGE_TEXT_SCALE : 1;
  const f = (n: number) => Math.round(n * k);
  const outline = prefs.highContrast ? { borderWidth: 2, borderColor: c.border } : {};
  const buttonBase = {
    borderRadius: 10,
    paddingVertical: prefs.largeText ? 18 : 14,
    paddingHorizontal: 16,
    alignItems: 'center' as const,
    // 48 dp is Android's minimum touch target; large text asks for more.
    minHeight: prefs.largeText ? 60 : 48,
    justifyContent: 'center' as const,
  };
  const ui = StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    content: { padding: 20, gap: prefs.largeText ? 18 : 14 },
    h1: { fontSize: f(26), fontWeight: '700', color: c.text },
    h2: { fontSize: f(18), fontWeight: '600', color: c.text, marginTop: 8 },
    body: { fontSize: f(16), color: c.text, lineHeight: f(22) },
    muted: { fontSize: f(14), color: c.muted, lineHeight: f(20) },
    card: { backgroundColor: c.card, borderRadius: 12, padding: 14, gap: 8, ...outline },
    button: { ...buttonBase, backgroundColor: c.primary },
    buttonSecondary: { ...buttonBase, backgroundColor: c.card, ...(prefs.highContrast ? { borderWidth: 2, borderColor: c.border } : {}) },
    buttonText: { color: c.onPrimary, fontSize: f(16), fontWeight: '600' },
    buttonTextSecondary: { color: c.text, fontSize: f(16), fontWeight: '600' },
    mono: { fontFamily: 'monospace', fontSize: f(12), color: c.text },
    input: { borderWidth: prefs.highContrast ? 2 : 1, borderColor: c.border, borderRadius: 8, padding: 12, fontSize: f(16), color: c.text },
    link: { fontSize: f(16), lineHeight: f(22), color: c.primary, textDecorationLine: prefs.highContrast ? 'underline' : 'none' },
  });
  return { colors: c, ui, prefs, fontScale: k };
}

export type Theme = ReturnType<typeof makeTheme>;

/** WCAG relative-luminance contrast ratio between two #rrggbb colours (used by tests). */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const defaultTheme = makeTheme(DEFAULT_PREFS);
/** Default theme, for code outside React components. Screens should use `useTheme()`. */
export const colors = defaultTheme.colors;
export const ui = defaultTheme.ui;
