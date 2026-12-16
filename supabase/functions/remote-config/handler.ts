import { corsHeaders, fnv1a, json } from '../_shared/http.ts';

/**
 * GET /functions/v1/remote-config → { version, etag, config: { key: value } }.
 * Public (no sign-in needed). Supports If-None-Match so the app's 15-minute refresh
 * costs almost nothing when nothing changed. Cached by CDNs/clients for 60 s.
 */
export type ConfigRow = { key: string; value: unknown; version: number };

export type RemoteConfigPayload = {
  version: number;
  etag: string;
  config: Record<string, unknown>;
};

export function buildPayload(rows: ConfigRow[]): RemoteConfigPayload {
  const sorted = [...rows].sort((a, b) => a.key.localeCompare(b.key));
  const config: Record<string, unknown> = {};
  for (const r of sorted) config[r.key] = r.value;
  const version = sorted.reduce((sum, r) => sum + r.version, 0);
  return { version, etag: fnv1a(JSON.stringify(config)), config };
}

export async function handleRemoteConfig(
  req: Request,
  deps: { loadRows: () => Promise<ConfigRow[]> },
): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  let rows: ConfigRow[];
  try {
    rows = await deps.loadRows();
  } catch {
    return json({ error: 'config_unavailable' }, 503);
  }
  const payload = buildPayload(rows);
  const etag = `"${payload.etag}"`;
  const cache = { ETag: etag, 'Cache-Control': 'public, max-age=60' };
  if (req.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers: { ...corsHeaders, ...cache } });
  }
  return json(payload, 200, cache);
}
