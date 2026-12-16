import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/**
 * Where Supabase sends the browser back after Google sign-in or an emailed sign-in
 * link: `phoneagent://auth-callback` on Android (must be in Supabase's redirect
 * allow-list, see HUMAN-TODO), `<origin>/auth-callback` on web. Both land on the
 * `/auth-callback` screen, which finishes the PKCE code exchange.
 */
export function authRedirectUrl(): string {
  if (Platform.OS === 'web') return `${window.location.origin}/auth-callback`;
  return Linking.createURL('auth-callback');
}
