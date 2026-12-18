import type { SupabaseClient } from '@supabase/supabase-js';

import { CONSENT_VERSION } from './consent';

/**
 * "Help improve" (ANL-1): the user's opt-in to upload their command text with task analytics. Off unless
 * switched on. Stored in `profiles.share_command_text`; every change is also logged as a consent record
 * (kind `command_text`, append-only). Switching it off deletes command text already stored (server
 * trigger `private.forget_command_text_on_opt_out`).
 */
export type PrivacyChoices = { shareCommandText: boolean; analyticsEnabled: boolean };

export async function loadPrivacyChoices(sb: SupabaseClient, userId: string): Promise<PrivacyChoices> {
  const { data, error } = await sb.from('profiles').select('share_command_text, analytics_enabled').eq('id', userId).maybeSingle();
  if (error || !data) throw new Error('Could not load your privacy choices.');
  const row = data as { share_command_text: boolean; analytics_enabled: boolean };
  return { shareCommandText: row.share_command_text === true, analyticsEnabled: row.analytics_enabled !== false };
}

export async function setShareCommandText(sb: SupabaseClient, userId: string, on: boolean): Promise<void> {
  const { error } = await sb.from('profiles').update({ share_command_text: on, updated_at: new Date().toISOString() }).eq('id', userId);
  if (error) throw new Error('Could not save your choice. Check your connection and try again.');
  // The decision is also kept in the consent log (best effort: the profile already holds the choice).
  await sb.from('consents').insert({ kind: 'command_text', version: CONSENT_VERSION, accepted: on });
}

/**
 * OSS-7: the one "analytics" switch ("What we collect"). Saved in `profiles.analytics_enabled` (the server
 * then also drops any analytics row that still arrives — M7 trigger) and logged as a consent record (kind
 * `analytics`, append-only; best effort, the profile already holds the choice).
 */
export async function saveAnalyticsEnabled(sb: SupabaseClient, userId: string, on: boolean): Promise<void> {
  const { error } = await sb.from('profiles').update({ analytics_enabled: on, updated_at: new Date().toISOString() }).eq('id', userId);
  if (error) throw new Error('Could not save your choice. Check your connection and try again.');
  try {
    await sb.from('consents').insert({ kind: 'analytics', version: CONSENT_VERSION, accepted: on });
  } catch {
    // best effort: the profile already holds the choice
  }
}
