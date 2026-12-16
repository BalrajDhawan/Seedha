import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useRemoteConfig } from '../config/RemoteConfigProvider';
import { log } from '../debug/log';
import { PROVIDER_IDS, type KeyProviderId, type ProviderId } from './catalog';
import { testConnection, type ConnectionResult } from './connection';
import { createProvider, hasCredentials, KEY_SECRET } from './registry';
import { getSecretStore, maskSecret } from './secrets';
import { loadAiSettings, modelFor, saveAiSettings, type AiSettings, EMPTY_AI_SETTINGS } from './settings';
import type { SignInResult } from './siwc/flow';
import { createChatGptSession } from './siwc/platform';
import type { AIProvider } from './types';

/**
 * App-wide AI connection state (AI-1…AI-5): chosen provider, model per provider, which
 * providers have a saved key (shown only as a mask), ChatGPT sign-in, and actions.
 * Full keys are never kept in React state.
 */
type Status = { ready: boolean; masked: Partial<Record<KeyProviderId, string>>; chatgptSignedIn: boolean; chatgptEmail?: string };

type AiConnection = {
  settings: AiSettings;
  status: Status;
  /** "Continue with ChatGPT" is offered only when remote config turns it on (AI-5). */
  siwcEnabled: boolean;
  selectProvider(id: ProviderId): Promise<void>;
  setModel(id: ProviderId, model: string): Promise<void>;
  saveKey(id: KeyProviderId, key: string): Promise<void>;
  removeKey(id: KeyProviderId): Promise<void>;
  signInChatGpt(): Promise<SignInResult>;
  signOutChatGpt(): Promise<void>;
  test(id: ProviderId): Promise<ConnectionResult>;
  /** Provider + model for running tasks, or null when nothing usable is connected. */
  active(): Promise<{ provider: AIProvider; id: ProviderId; model: string } | null>;
};

const Ctx = createContext<AiConnection | null>(null);

export function AiConnectionProvider({ children }: { children: ReactNode }) {
  const { config } = useRemoteConfig();
  const secrets = getSecretStore();
  const siwcEnabled = config.feature_flags.siwc_enabled === true;
  // Rebuilt only when the sign-in endpoints really change (config objects are new on every refresh).
  const siwcKey = JSON.stringify(config.siwc);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const chatgpt = useMemo(() => createChatGptSession(config.siwc, secrets), [siwcKey, secrets]);
  const [settings, setSettings] = useState<AiSettings>(EMPTY_AI_SETTINGS);
  const [status, setStatus] = useState<Status>({ ready: false, masked: {}, chatgptSignedIn: false });

  const refreshStatus = useCallback(async () => {
    const masked: Status['masked'] = {};
    for (const id of PROVIDER_IDS) {
      if (id === 'chatgpt') continue;
      const v = await secrets.get(KEY_SECRET[id]);
      if (v) masked[id] = maskSecret(v);
    }
    const tokens = await chatgpt.loadTokens();
    setStatus({ ready: true, masked, chatgptSignedIn: tokens !== null, chatgptEmail: tokens?.email });
  }, [secrets, chatgpt]);

  useEffect(() => {
    void loadAiSettings().then(setSettings);
    // Deferred to a microtask: status comes from async secure storage anyway.
    void Promise.resolve().then(refreshStatus);
  }, [refreshStatus]);

  const update = useCallback(async (next: AiSettings) => {
    setSettings(next);
    await saveAiSettings(next);
  }, []);

  const env = useMemo(() => ({ config, secrets, chatgpt }), [config, secrets, chatgpt]);

  const value: AiConnection = {
    settings,
    status,
    siwcEnabled,
    selectProvider: (id) => update({ ...settings, provider: id }),
    setModel: (id, model) => update({ ...settings, models: { ...settings.models, [id]: model.trim() } }),
    saveKey: async (id, key) => {
      await secrets.set(KEY_SECRET[id], key.trim());
      log(`AI key saved for ${id}`); // never the key itself
      await refreshStatus();
    },
    removeKey: async (id) => {
      await secrets.remove(KEY_SECRET[id]);
      log(`AI key removed for ${id}`);
      await refreshStatus();
    },
    signInChatGpt: async () => {
      const r = await chatgpt.signIn();
      log(`ChatGPT sign-in: ${r.status}`);
      await refreshStatus();
      return r;
    },
    signOutChatGpt: async () => {
      await chatgpt.signOut();
      log('ChatGPT signed out');
      await refreshStatus();
    },
    test: async (id) => {
      const r = await testConnection(createProvider(id, env), id, modelFor(id, settings, config));
      log(`AI test ${id}: ${r.ok ? 'ok' : r.kind}`);
      return r;
    },
    active: async () => {
      const id = settings.provider;
      if (!id || (id === 'chatgpt' && !siwcEnabled)) return null;
      if (!(await hasCredentials(id, env))) return null;
      const model = modelFor(id, settings, config);
      return model ? { provider: createProvider(id, env), id, model } : null;
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAiConnection(): AiConnection {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAiConnection must be used inside AiConnectionProvider');
  return v;
}
