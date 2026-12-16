import type { RemoteConfig } from '../config/remoteConfigDefaults';
import { AnthropicProvider } from './anthropic';
import type { KeyProviderId, ProviderId } from './catalog';
import { ChatGptProvider } from './chatgpt';
import { GeminiProvider } from './gemini';
import type { FetchLike } from './http';
import { OpenAIResponsesProvider } from './openai';
import { SECRET_NAMES, type SecretStore } from './secrets';
import type { ChatGptSession } from './siwc/flow';
import type { AIProvider } from './types';

/**
 * Builds the provider object for a choice (AI-6). Keys are read from secure storage at
 * call time and handed straight to the provider's HTTP header — never kept in React
 * state, never logged.
 */
export type ProviderEnv = {
  config: Pick<RemoteConfig, 'siwc'>;
  secrets: SecretStore;
  chatgpt: ChatGptSession;
  fetchImpl?: FetchLike;
};

export const KEY_SECRET: Record<KeyProviderId, string> = {
  gemini: SECRET_NAMES.geminiKey,
  openai: SECRET_NAMES.openaiKey,
  anthropic: SECRET_NAMES.anthropicKey,
};

export function createProvider(id: ProviderId, env: ProviderEnv): AIProvider {
  const getKey = (k: KeyProviderId) => () => env.secrets.get(KEY_SECRET[k]);
  switch (id) {
    case 'gemini':
      return new GeminiProvider({ getKey: getKey('gemini'), fetchImpl: env.fetchImpl });
    case 'openai':
      return new OpenAIResponsesProvider({ getToken: getKey('openai'), fetchImpl: env.fetchImpl });
    case 'anthropic':
      return new AnthropicProvider({ getKey: getKey('anthropic'), fetchImpl: env.fetchImpl });
    case 'chatgpt':
      return new ChatGptProvider(env.chatgpt, { baseUrl: env.config.siwc.api_base_url, fetchImpl: env.fetchImpl });
  }
}

/** True when the provider has what it needs (a saved key, or ChatGPT tokens). */
export async function hasCredentials(id: ProviderId, env: Pick<ProviderEnv, 'secrets' | 'chatgpt'>): Promise<boolean> {
  if (id === 'chatgpt') return env.chatgpt.isSignedIn();
  return !!(await env.secrets.get(KEY_SECRET[id]));
}
