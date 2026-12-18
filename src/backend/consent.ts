import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * ONB-3 consent. Bump CONSENT_VERSION whenever the consent text changes in a way
 * users must re-read; everyone is then asked again.
 */
// 2026-12-19 (M7): "what we store" now names app packages, setup steps and scrubbed crash reports.
export const CONSENT_VERSION = '2026-12-19';
export const CONSENT_KIND = 'agent_data';

export type ConsentRow = { kind: string; version: string; accepted: boolean; created_at: string };

/** True when the newest consent row is missing, withdrawn, or for an older version. */
export function needsConsent(latest: ConsentRow | null | undefined, version = CONSENT_VERSION): boolean {
  return !latest || !latest.accepted || latest.version !== version;
}

export async function fetchLatestConsent(sb: SupabaseClient): Promise<ConsentRow | null> {
  const { data, error } = await sb
    .from('consents')
    .select('kind, version, accepted, created_at')
    .eq('kind', CONSENT_KIND)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0] as ConsentRow | undefined) ?? null;
}

/** Records an explicit decision. The database keeps every row (append-only log with timestamps). */
export async function recordConsent(sb: SupabaseClient, accepted: boolean): Promise<void> {
  const { error } = await sb.from('consents').insert({ kind: CONSENT_KIND, version: CONSENT_VERSION, accepted });
  if (error) throw new Error(error.message);
}
