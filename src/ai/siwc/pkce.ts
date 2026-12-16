import '../../backend/cryptoPolyfill';

/**
 * PKCE (RFC 7636, S256) and random values for the ChatGPT sign-in (AI-5).
 * Uses WebCrypto (filled from expo-crypto on Hermes by cryptoPolyfill).
 */
type WebCrypto = {
  getRandomValues<T extends ArrayBufferView>(a: T): T;
  subtle: { digest(alg: string, data: BufferSource): Promise<ArrayBuffer> };
};
const webCrypto = (): WebCrypto => (globalThis as unknown as { crypto: WebCrypto }).crypto;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** base64url without padding (no Buffer/btoa needed, works on Hermes). */
export function base64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64.charAt((n >> 18) & 63) + B64.charAt((n >> 12) & 63);
    if (i + 1 < bytes.length) out += B64.charAt((n >> 6) & 63);
    if (i + 2 < bytes.length) out += B64.charAt(n & 63);
  }
  return out;
}

export function randomUrlSafe(byteLength = 32): string {
  return base64Url(webCrypto().getRandomValues(new Uint8Array(byteLength)));
}

export function randomUuid(): string {
  const b = webCrypto().getRandomValues(new Uint8Array(16));
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export type Pkce = { verifier: string; challenge: string; method: 'S256' };

export async function createPkce(): Promise<Pkce> {
  // 64 random bytes → 86 characters (RFC 7636 allows 43–128).
  const verifier = randomUrlSafe(64);
  const challenge = await s256(verifier);
  return { verifier, challenge, method: 'S256' };
}

export async function s256(verifier: string): Promise<string> {
  const data = new Uint8Array(Array.from(verifier, (c) => c.charCodeAt(0)));
  const digest = await webCrypto().subtle.digest('SHA-256', data);
  return base64Url(new Uint8Array(digest));
}
