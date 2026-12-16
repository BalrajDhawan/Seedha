// jest.mock below is hoisted above this import by babel-jest.
import { installCryptoPolyfill } from '../../src/backend/cryptoPolyfill';

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  getRandomValues: (a: Uint8Array) => require('crypto').randomFillSync(a),
  digest: async (_alg: string, data: Uint8Array) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const h: Buffer = require('crypto').createHash('sha256').update(Buffer.from(data)).digest();
    return h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength);
  },
}));


describe('crypto polyfill for PKCE on Hermes', () => {
  it('adds getRandomValues and SHA-256 digest when missing', async () => {
    const target: { crypto?: unknown } = {};
    installCryptoPolyfill(target);
    const c = target.crypto as { getRandomValues(a: Uint8Array): Uint8Array; subtle: { digest(n: string, d: Uint8Array): Promise<ArrayBuffer> } };
    const a = c.getRandomValues(new Uint8Array(32));
    expect(a.some((x) => x !== 0)).toBe(true);
    const digest = Buffer.from(await c.subtle.digest('SHA-256', new TextEncoder().encode('abc'))).toString('hex');
    expect(digest).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    await expect(c.subtle.digest('SHA-1', new Uint8Array())).rejects.toThrow('Unsupported');
  });

  it('leaves an existing (browser) implementation alone', () => {
    const native = { getRandomValues: jest.fn(), subtle: { digest: jest.fn() } };
    const target = { crypto: native };
    installCryptoPolyfill(target);
    expect(target.crypto).toBe(native);
    expect(target.crypto.getRandomValues).toBe(native.getRandomValues);
    expect(target.crypto.subtle).toBe(native.subtle);
  });
});
