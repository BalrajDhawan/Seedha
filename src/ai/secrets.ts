import { Platform } from 'react-native';

import { registerLocalWiper } from '../backend/account';

/**
 * AI-2: the only place AI keys and ChatGPT-plan tokens are stored.
 *  - Android: expo-secure-store (encrypted with a key kept in the Android Keystore).
 *  - Web build (UI tests only): kept in memory for the page's lifetime — never
 *    localStorage, never AsyncStorage.
 * Never logged, never sent to our backend, never put in analytics or crash reports.
 * Long values (ChatGPT tokens are JWTs of a few KB) are split into chunks because
 * secure-store is meant for small values.
 */
export interface SecretStore {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
  remove(name: string): Promise<void>;
}

/** Every secret name the app uses. Account deletion removes all of them. */
export const SECRET_NAMES = {
  geminiKey: 'ai.key.gemini',
  openaiKey: 'ai.key.openai',
  anthropicKey: 'ai.key.anthropic',
  chatgptTokens: 'ai.chatgpt.tokens',
  /** Issued OAuth client id for the ChatGPT plan (not secret, kept for re-sign-in). */
  chatgptClientId: 'ai.chatgpt.client_id',
  /** Stable per-install id sent as ext_agent_host_id (AI-5). */
  chatgptHostId: 'ai.chatgpt.host_id',
} as const;

export const CHUNK_SIZE = 1800;
const MAX_CHUNKS = 16;

type RawKv = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

/** Wraps a small-value store with chunking: `<name>` holds "chunks:N", parts in `<name>.0` … */
export function createChunkedStore(kv: RawKv): SecretStore {
  return {
    async get(name) {
      const head = await kv.getItemAsync(name);
      if (head === null) return null;
      const m = /^chunks:(\d+)$/.exec(head);
      if (!m) return head;
      const parts: string[] = [];
      for (let i = 0; i < Number(m[1]); i += 1) {
        const p = await kv.getItemAsync(`${name}.${i}`);
        if (p === null) return null;
        parts.push(p);
      }
      return parts.join('');
    },
    async set(name, value) {
      await this.remove(name);
      if (value.length <= CHUNK_SIZE) return kv.setItemAsync(name, value);
      const count = Math.ceil(value.length / CHUNK_SIZE);
      if (count > MAX_CHUNKS) throw new Error('Value too large for secure storage');
      for (let i = 0; i < count; i += 1) await kv.setItemAsync(`${name}.${i}`, value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
      await kv.setItemAsync(name, `chunks:${count}`);
    },
    async remove(name) {
      await kv.deleteItemAsync(name);
      for (let i = 0; i < MAX_CHUNKS; i += 1) await kv.deleteItemAsync(`${name}.${i}`);
    },
  };
}

export function createMemoryKv(): RawKv & { dump(): Record<string, string> } {
  const m = new Map<string, string>();
  return {
    getItemAsync: async (k) => m.get(k) ?? null,
    setItemAsync: async (k, v) => {
      m.set(k, v);
    },
    deleteItemAsync: async (k) => {
      m.delete(k);
    },
    dump: () => Object.fromEntries(m),
  };
}

function defaultKv(): RawKv {
  if (Platform.OS === 'android' || Platform.OS === 'ios') {
    // Loaded lazily so web and Jest never touch the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SecureStore = require('expo-secure-store') as RawKv;
    return SecureStore;
  }
  return createMemoryKv();
}

let store: SecretStore | null = null;

export function getSecretStore(): SecretStore {
  store ??= createChunkedStore(defaultKv());
  return store;
}

/** Tests only. */
export function setSecretStoreForTests(s: SecretStore | null): void {
  store = s;
}

/** Removes every AI secret (account deletion, PRIV-1). */
export async function clearAllSecrets(s: SecretStore = getSecretStore()): Promise<void> {
  for (const name of Object.values(SECRET_NAMES)) await s.remove(name);
}

registerLocalWiper(() => clearAllSecrets());

/** "AIza…1234" style mask for showing that a key is saved (never the key itself). */
export function maskSecret(value: string | null | undefined): string {
  if (!value) return '';
  const tail = value.length >= 12 ? value.slice(-4) : '';
  return `••••••••${tail}`;
}
