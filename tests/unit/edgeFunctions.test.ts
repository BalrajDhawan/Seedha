import { handleDeleteAccount } from '../../supabase/functions/delete-account/handler';
import { bearerToken, fnv1a } from '../../supabase/functions/_shared/http';
import { buildPayload, handleRemoteConfig } from '../../supabase/functions/remote-config/handler';

const rows = [
  { key: 'limits', value: { max_steps: 25 }, version: 2 },
  { key: 'feature_flags', value: { siwc_enabled: false }, version: 1 },
];

describe('remote-config function', () => {
  it('returns all keys, a summed version and an ETag', async () => {
    const res = await handleRemoteConfig(new Request('https://x/remote-config'), { loadRows: async () => rows });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.config).toEqual({ feature_flags: { siwc_enabled: false }, limits: { max_steps: 25 } });
    expect(body.version).toBe(3);
    expect(res.headers.get('etag')).toBe(`"${body.etag}"`);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('answers 304 when the ETag matches', async () => {
    const etag = `"${buildPayload(rows).etag}"`;
    const res = await handleRemoteConfig(new Request('https://x', { headers: { 'If-None-Match': etag } }), {
      loadRows: async () => rows,
    });
    expect(res.status).toBe(304);
  });

  it('ETag does not depend on row order and changes with content', () => {
    expect(buildPayload(rows).etag).toBe(buildPayload([...rows].reverse()).etag);
    expect(buildPayload(rows).etag).not.toBe(buildPayload([{ ...rows[0]!, value: { max_steps: 10 } }, rows[1]!]).etag);
  });

  it('503 when the database is unavailable, 405 for POST, 204 for preflight', async () => {
    const fail = { loadRows: async () => Promise.reject(new Error('db down')) };
    expect((await handleRemoteConfig(new Request('https://x'), fail)).status).toBe(503);
    expect((await handleRemoteConfig(new Request('https://x', { method: 'POST' }), fail)).status).toBe(405);
    expect((await handleRemoteConfig(new Request('https://x', { method: 'OPTIONS' }), fail)).status).toBe(204);
  });
});

describe('delete-account function (PRIV-1)', () => {
  const post = (body: unknown, token: string | null = 'tok') =>
    new Request('https://x/delete-account', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(body),
    });
  const deps = () => ({
    getUserId: jest.fn(async (t: string) => (t === 'tok' ? 'user-1' : null)),
    deleteUser: jest.fn(async () => {}),
    log: jest.fn(),
  });

  it('deletes the calling user after explicit confirmation', async () => {
    const d = deps();
    const res = await handleDeleteAccount(post({ confirm: 'DELETE' }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(d.deleteUser).toHaveBeenCalledWith('user-1');
  });

  it('refuses without a token, with a bad token, or without confirmation', async () => {
    const d = deps();
    expect((await handleDeleteAccount(post({ confirm: 'DELETE' }, null), d)).status).toBe(401);
    expect((await handleDeleteAccount(post({ confirm: 'DELETE' }, 'forged'), d)).status).toBe(401);
    expect((await handleDeleteAccount(post({ confirm: 'yes' }), d)).status).toBe(400);
    expect((await handleDeleteAccount(new Request('https://x', { method: 'POST', headers: { Authorization: 'Bearer tok' }, body: 'not json' }), d)).status).toBe(400);
    expect((await handleDeleteAccount(new Request('https://x', { method: 'GET' }), d)).status).toBe(405);
    expect(d.deleteUser).not.toHaveBeenCalled();
  });

  it('reports 500 and logs without the token when deletion fails', async () => {
    const d = { ...deps(), deleteUser: jest.fn(async () => Promise.reject(new Error('boom'))) };
    const res = await handleDeleteAccount(post({ confirm: 'DELETE' }), d);
    expect(res.status).toBe(500);
    expect(d.log.mock.calls[0]![0]).not.toContain('tok');
  });
});

describe('http helpers', () => {
  it('parses bearer tokens and hashes stably', () => {
    expect(bearerToken(new Request('https://x', { headers: { authorization: 'Bearer abc' } }))).toBe('abc');
    expect(bearerToken(new Request('https://x', { headers: { authorization: 'Basic abc' } }))).toBeNull();
    expect(fnv1a('hello')).toBe('4f9f2cab');
  });
});
