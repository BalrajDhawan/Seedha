import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { log } from '../debug/log';
import { createHttpFetcher, RemoteConfigClient, type ConfigState } from './remoteConfig';

let singleton: RemoteConfigClient | null = null;

export function getRemoteConfigClient(): RemoteConfigClient {
  if (!singleton) {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    singleton = new RemoteConfigClient({
      fetchConfig: url && key ? createHttpFetcher(url, key) : null,
      store: AsyncStorage,
      log,
    });
  }
  return singleton;
}

const Ctx = createContext<ConfigState | null>(null);

/** Fetches remote config at launch, every 15 minutes, and when the app returns after 15+ minutes away. */
export function RemoteConfigProvider({ children }: { children: ReactNode }) {
  const client = getRemoteConfigClient();
  const [state, setState] = useState<ConfigState>(client.current);
  useEffect(() => {
    const unsubscribe = client.subscribe(setState);
    const stop = client.start();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && client.isStale()) void client.refresh();
    });
    return () => {
      unsubscribe();
      stop();
      sub.remove();
    };
  }, [client]);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useRemoteConfig(): ConfigState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useRemoteConfig must be used inside RemoteConfigProvider');
  return v;
}
