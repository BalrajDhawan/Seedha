import AsyncStorage from '@react-native-async-storage/async-storage';

import type { RemoteConfig } from '../config/remoteConfigDefaults';
import { isProviderId, type ProviderId } from './catalog';

/**
 * Which AI the user chose and which model per provider (AI-1, AI-4). Not secret, so it
 * lives in AsyncStorage. Keys and tokens are NEVER stored here (see secrets.ts).
 */
export const AI_SETTINGS_KEY = 'ai.settings.v1';

export type AiSettings = {
  provider: ProviderId | null;
  /** Model the user picked per provider; missing = the remote-config default. */
  models: Partial<Record<ProviderId, string>>;
};

export const EMPTY_AI_SETTINGS: AiSettings = { provider: null, models: {} };

const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/;
export const isValidModelId = (m: string): boolean => MODEL_ID.test(m.trim());

export function parseAiSettings(raw: string | null): AiSettings {
  if (!raw) return { ...EMPTY_AI_SETTINGS, models: {} };
  try {
    const v = JSON.parse(raw) as { provider?: unknown; models?: Record<string, unknown> };
    const models: AiSettings['models'] = {};
    for (const [k, m] of Object.entries(v.models ?? {})) if (isProviderId(k) && typeof m === 'string' && isValidModelId(m)) models[k] = m;
    return { provider: isProviderId(v.provider) ? v.provider : null, models };
  } catch {
    return { ...EMPTY_AI_SETTINGS, models: {} };
  }
}

export async function loadAiSettings(): Promise<AiSettings> {
  return parseAiSettings(await AsyncStorage.getItem(AI_SETTINGS_KEY));
}

export async function saveAiSettings(s: AiSettings): Promise<void> {
  await AsyncStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(s));
}

/** Model used for a provider: the user's pick, else the remote-config default (AI-4). */
export function modelFor(id: ProviderId, s: AiSettings, config: Pick<RemoteConfig, 'default_models'>): string {
  return s.models[id] ?? config.default_models[id] ?? '';
}

/** Picker list: remote options, plus the default and the user's own pick if they are not in it. */
export function modelChoices(id: ProviderId, s: AiSettings, config: Pick<RemoteConfig, 'default_models' | 'model_options'>): string[] {
  const list = [...(config.model_options[id] ?? [])];
  for (const m of [config.default_models[id], s.models[id]]) if (m && !list.includes(m)) list.push(m);
  return list;
}
