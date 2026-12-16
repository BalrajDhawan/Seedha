import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';

import { buildInfo } from '../config/build';
import { clearLog } from '../debug/log';
import { nativeAgent } from '../native/agent';

/** PRIV-2: everything the backend stores about the signed-in user, as JSON. */
export async function exportMyData(sb: SupabaseClient): Promise<Record<string, unknown>> {
  const { data, error } = await sb.rpc('export_my_data');
  if (error) throw new Error('Could not export your data. Please try again.');
  return data as Record<string, unknown>;
}

export function exportFileName(now = new Date()): string {
  return `my-data-${now.toISOString().slice(0, 10)}.json`;
}

/** Short plain-English summary shown after an export. */
export function summarizeExport(data: Record<string, unknown>): string {
  const n = (k: string) => (Array.isArray(data[k]) ? (data[k] as unknown[]).length : 0);
  return `${n('tasks')} tasks, ${n('ai_calls')} AI calls, ${n('devices')} devices, ${n('consents')} consent records.`;
}

/** Things outside AsyncStorage that must also be wiped. M3 registers the secure-store key wiper here. */
const extraWipers: (() => Promise<void> | void)[] = [];
export function registerLocalWiper(w: () => Promise<void> | void): void {
  extraWipers.push(w);
}

/** Removes everything this app stored on the phone (PRIV-1, device side). */
export async function wipeLocalData(): Promise<void> {
  await AsyncStorage.clear();
  for (const w of extraWipers) await w();
  clearLog();
  // Turning recording off clears the native screen buffer; then restore the build's setting.
  nativeAgent.setRecordingEnabled(false);
  nativeAgent.setRecordingEnabled(buildInfo.debugTools);
}

/**
 * PRIV-1: deletes the account and all backend rows (Edge Function `delete-account`,
 * cascades through every table), then wipes the phone and signs out.
 */
export async function deleteMyAccount(sb: SupabaseClient): Promise<void> {
  const { error } = await sb.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
  if (error) throw new Error('Could not delete your account. Check your connection and try again.');
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  await wipeLocalData();
}
