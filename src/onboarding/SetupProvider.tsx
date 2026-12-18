import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { trackSetupStep } from '../analytics/client';
import { registerLocalWiper } from '../backend/account';

/**
 * Has this phone finished first-run setup (permission checklist ONB-2, then the sample
 * commands ONB-4)? Stored on the phone only. Finishing setup does NOT unlock tasks by
 * itself: the agent loop still refuses to start until Accessibility is on.
 */
export const SETUP_KEY = 'onboarding.setup.v1';

export type SetupStatus = 'unknown' | 'needed' | 'done';

type SetupState = { status: SetupStatus; markDone: () => Promise<void> };

const Ctx = createContext<SetupState | null>(null);

// "Delete my account" wipes AsyncStorage; also forget the in-memory status, so the next user sees setup again.
let resetInMemory: (() => void) | null = null;
registerLocalWiper(() => resetInMemory?.());

export function SetupProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SetupStatus>('unknown');
  useEffect(() => {
    let alive = true;
    resetInMemory = () => setStatus('needed');
    AsyncStorage.getItem(SETUP_KEY)
      .then((v) => alive && setStatus(v === 'done' ? 'done' : 'needed'))
      .catch(() => alive && setStatus('needed'));
    return () => {
      alive = false;
    };
  }, []);
  const markDone = useCallback(async () => {
    setStatus('done');
    trackSetupStep('setup_finished');
    await AsyncStorage.setItem(SETUP_KEY, 'done');
  }, []);
  return <Ctx.Provider value={{ status, markDone }}>{children}</Ctx.Provider>;
}

export function useSetup(): SetupState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSetup outside SetupProvider');
  return v;
}
