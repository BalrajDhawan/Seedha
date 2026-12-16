import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { registerLocalWiper } from '../backend/account';
import { DEFAULT_PREFS, makeTheme, type AppearancePrefs, type Theme } from './theme';

/**
 * PRIV-4: the app's own accessibility settings (large text, high contrast, voice-first
 * home). Saved on this phone only; they are display choices, not personal data.
 */
export const APPEARANCE_KEY = 'prefs.appearance.v1';

export function parsePrefs(raw: string | null): AppearancePrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const o = JSON.parse(raw) as Partial<Record<keyof AppearancePrefs, unknown>>;
    const pick = (k: keyof AppearancePrefs) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : DEFAULT_PREFS[k]);
    return { largeText: pick('largeText'), highContrast: pick('highContrast'), voiceFirst: pick('voiceFirst') };
  } catch {
    return DEFAULT_PREFS;
  }
}

type Ctx = Theme & { setPref: (key: keyof AppearancePrefs, value: boolean) => void };

const AppearanceCtx = createContext<Ctx | null>(null);

let resetInMemory: (() => void) | null = null;
registerLocalWiper(() => resetInMemory?.());

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<AppearancePrefs>(DEFAULT_PREFS);
  useEffect(() => {
    let alive = true;
    resetInMemory = () => setPrefs(DEFAULT_PREFS);
    AsyncStorage.getItem(APPEARANCE_KEY)
      .then((raw) => alive && setPrefs(parsePrefs(raw)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const setPref = useCallback((key: keyof AppearancePrefs, value: boolean) => {
    setPrefs((p) => {
      const next = { ...p, [key]: value };
      void AsyncStorage.setItem(APPEARANCE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  const value = useMemo(() => ({ ...makeTheme(prefs), setPref }), [prefs, setPref]);
  return <AppearanceCtx.Provider value={value}>{children}</AppearanceCtx.Provider>;
}

const fallback = { ...makeTheme(DEFAULT_PREFS), setPref: () => {} };

/** Current theme. Outside the provider (e.g. isolated tests) it returns the default theme. */
export function useTheme(): Ctx {
  return useContext(AppearanceCtx) ?? fallback;
}
