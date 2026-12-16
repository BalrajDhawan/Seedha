import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { buildInfo } from '../config/build';

/**
 * A random id for this installation (not a hardware id). Stored locally; deleted
 * with the rest of the app data on account deletion.
 */
const INSTALL_ID_KEY = 'install_id.v1';

export function newInstallId(random: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 32; i += 1) s += Math.floor(random() * 16).toString(16);
  return s;
}

export async function getInstallId(): Promise<string> {
  const existing = await AsyncStorage.getItem(INSTALL_ID_KEY);
  if (existing) return existing;
  const id = newInstallId();
  await AsyncStorage.setItem(INSTALL_ID_KEY, id);
  return id;
}

/** Upserts this phone in `devices` after sign-in. Best effort: failures are only logged. */
export async function registerDevice(sb: SupabaseClient, userId: string): Promise<void> {
  const installId = await getInstallId();
  const { error } = await sb.from('devices').upsert(
    {
      user_id: userId,
      install_id: installId,
      platform: Platform.OS === 'android' ? 'android' : 'web',
      os_version: Device.osVersion ?? null,
      model: Device.modelName ?? null,
      manufacturer: Device.manufacturer ?? null,
      app_version: buildInfo.appVersion,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,install_id' },
  );
  if (error) throw new Error(error.message);
}
