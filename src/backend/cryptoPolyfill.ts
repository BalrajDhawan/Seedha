import * as ExpoCrypto from 'expo-crypto';

/**
 * PKCE (ONB-1) needs `crypto.getRandomValues` for the code verifier and
 * `crypto.subtle.digest('SHA-256')` for the S256 challenge. Hermes (Android) has
 * neither, so we fill them from expo-crypto. Browsers already have both, so this
 * is a no-op on web. Must run before supabase-js is used (imported by supabase.ts).
 */
type CryptoLike = {
  getRandomValues?: <T extends ArrayBufferView | null>(array: T) => T;
  subtle?: { digest: (algorithm: string | { name: string }, data: BufferSource) => Promise<ArrayBuffer> };
};

export function installCryptoPolyfill(target: { crypto?: unknown } = globalThis as { crypto?: unknown }): void {
  const c = (target.crypto ?? {}) as CryptoLike;
  if (typeof c.getRandomValues !== 'function') {
    c.getRandomValues = (<T extends ArrayBufferView | null>(array: T): T => {
      ExpoCrypto.getRandomValues(array as unknown as Uint8Array);
      return array;
    }) as CryptoLike['getRandomValues'];
  }
  if (!c.subtle || typeof c.subtle.digest !== 'function') {
    c.subtle = {
      digest: async (algorithm, data) => {
        const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
        if (name.toUpperCase() !== 'SHA-256') throw new Error(`Unsupported digest ${name}`);
        return ExpoCrypto.digest(ExpoCrypto.CryptoDigestAlgorithm.SHA256, data);
      },
    };
  }
  if (!target.crypto) {
    Object.defineProperty(target, 'crypto', { value: c, configurable: true, writable: true });
  }
}

installCryptoPolyfill();
