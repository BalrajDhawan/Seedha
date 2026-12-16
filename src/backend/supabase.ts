// Must come first: supabase-js PKCE needs crypto.getRandomValues / subtle.digest.
import './cryptoPolyfill';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

/**
 * Supabase client. Only the public URL + anon key ship in the app (OSS-5); every table
 * has row-level security. Returns null when the env vars are not set (self-hosters,
 * tests), and callers show "backend not configured".
 *
 * The Supabase login session is kept in AsyncStorage, so it survives app restarts (ONB-1) (standard for supabase-js). AI
 * provider keys never go there: they live only in expo-secure-store (M3, AI-2).
 */
let client: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  client =
    url && anonKey
      ? createClient(url, anonKey, {
          auth: {
            storage: AsyncStorage,
            persistSession: true,
            autoRefreshToken: true,
            // Web: the Google sign-in redirect lands back on the page with tokens in the URL.
            detectSessionInUrl: Platform.OS === 'web',
            // PKCE: the redirect carries only a one-time code, never tokens (RFC 8252). See DECISIONS.md.
            flowType: 'pkce',
          },
        })
      : null;
  return client;
}

/** True when this build has a backend (Supabase URL + anon key). */
export const isBackendConfigured = (): boolean => getSupabase() !== null;
