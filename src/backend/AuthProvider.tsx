import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { log } from '../debug/log';
import { clearUsage } from '../usage/store';
import { bindAutoRefresh } from './autoRefresh';
import { fetchLatestConsent, needsConsent, recordConsent } from './consent';
import { registerDevice } from './device';
import { getSupabase } from './supabase';

type ConsentState = 'unknown' | 'needed' | 'given' | 'error';

type AuthState = {
  ready: boolean;
  backendConfigured: boolean;
  session: Session | null;
  consent: ConsentState;
  acceptConsent: () => Promise<void>;
  reloadConsent: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

/** Session (persisted across restarts by supabase-js) + ONB-3 consent status. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const sb = getSupabase();
  const [ready, setReady] = useState(sb === null);
  const [session, setSession] = useState<Session | null>(null);
  // Consent is remembered per user id, so a different user never inherits the last one's state.
  const [consentFor, setConsentFor] = useState<{ userId: string; state: ConsentState } | null>(null);

  useEffect(() => {
    if (!sb) return;
    let alive = true;
    sb.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setReady(true);
    });
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [sb]);

  // Native only: browsers keep timers running and supabase-js handles tab visibility itself.
  useEffect(() => {
    if (!sb || Platform.OS === 'web') return;
    return bindAutoRefresh(sb.auth, AppState);
  }, [sb]);

  const userId = session?.user.id;
  const consent: ConsentState = userId && consentFor?.userId === userId ? consentFor.state : 'unknown';

  const reloadConsent = useCallback(async () => {
    if (!sb || !userId) return;
    try {
      const latest = await fetchLatestConsent(sb);
      setConsentFor({ userId, state: needsConsent(latest) ? 'needed' : 'given' });
    } catch (e) {
      log(`consent check failed: ${(e as Error).message}`);
      setConsentFor({ userId, state: 'error' });
    }
  }, [sb, userId]);

  useEffect(() => {
    if (!sb || !userId) return;
    let alive = true;
    fetchLatestConsent(sb).then(
      (latest) => alive && setConsentFor({ userId, state: needsConsent(latest) ? 'needed' : 'given' }),
      (e: Error) => {
        log(`consent check failed: ${e.message}`);
        if (alive) setConsentFor({ userId, state: 'error' });
      },
    );
    registerDevice(sb, userId).catch((e: Error) => log(`device registration failed: ${e.message}`));
    return () => {
      alive = false;
    };
  }, [sb, userId]);

  const acceptConsent = useCallback(async () => {
    if (!sb || !userId) return;
    await recordConsent(sb, true);
    setConsentFor({ userId, state: 'given' });
  }, [sb, userId]);

  const signOut = useCallback(async () => {
    if (!sb) return;
    await sb.auth.signOut({ scope: 'local' });
    // USE-2 (review M7-round1 SHOULD-6): My usage belongs to the account that ran the tasks; the next
    // person to sign in on this phone starts from zero. (Queued analytics rows stay: they are only ever
    // sent for the account that made them.)
    await clearUsage(AsyncStorage).catch(() => {});
    setSession(null);
  }, [sb]);

  return (
    <Ctx.Provider
      value={{ ready, backendConfigured: sb !== null, session, consent, acceptConsent, reloadConsent, signOut }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
