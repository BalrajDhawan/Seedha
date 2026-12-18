import { Link, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useAuth } from '../backend/AuthProvider';
import { exportFileName, exportMyData, summarizeExport } from '../backend/account';
import { shareExport } from '../backend/shareExport';
import { getSupabase } from '../backend/supabase';
import { buildInfo } from '../config/build';
import { useRemoteConfig } from '../config/RemoteConfigProvider';
import { Button } from '../ui/Button';
import { useTheme } from '../ui/AppearanceProvider';

export const DEBUG_UNLOCK_TAPS = 7;

/** Settings: account, AI connection (AI-1…5), safety levels and activity log (SAFE-1/3/6), phone setup (ONB-2), sample commands (ONB-4), text and display (PRIV-4), voice and quick launch (CMD-2/3/4), privacy (PRIV-1/2/3), and the version line (tap 7× for Debug in dev/preview builds). */
export default function Settings() {
  const { colors, ui } = useTheme();
  const router = useRouter();
  const { session, signOut } = useAuth();
  const remote = useRemoteConfig();
  const taps = useRef(0);
  const [hint, setHint] = useState('');
  const [exportMsg, setExportMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const onVersionPress = () => {
    if (!buildInfo.debugTools) return;
    taps.current += 1;
    const left = DEBUG_UNLOCK_TAPS - taps.current;
    if (left <= 0) {
      taps.current = 0;
      setHint('');
      router.push('/debug');
    } else if (left <= 3) {
      setHint(`${left} more taps for Debug`);
    }
  };

  const onExport = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setExportMsg('');
    try {
      const data = await exportMyData(sb);
      await shareExport(exportFileName(), JSON.stringify(data, null, 2));
      setExportMsg(`Exported: ${summarizeExport(data)}`);
    } catch (e) {
      setExportMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      {session && (
        <View style={ui.card}>
          <Text style={ui.h2}>Account</Text>
          <Text style={ui.body} testID="account-email">
            Signed in as {session.user.email ?? 'your Google account'}
          </Text>
          <Button title="Sign out" secondary onPress={() => void signOut()} testID="sign-out" />
        </View>
      )}

      <View style={ui.card}>
        <Text style={ui.h2}>AI</Text>
        <Link href="/ai" style={ui.link} testID="go-ai">
          AI connection (choose AI, key, model)
        </Link>
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>Safety</Text>
        <Link href="/safety" style={ui.link} testID="go-safety">
          Safety: ask first or fully automatic, payment and blocked apps
        </Link>
        <Link href="/activity" style={ui.link} testID="go-activity-settings">
          Activity log (what the assistant did)
        </Link>
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>Phone and display</Text>
        <Link href="/permissions" style={ui.link} testID="go-permissions">
          Phone setup (permissions)
        </Link>
        <Link href="/tutorial" style={ui.link} testID="go-tutorial">
          Sample commands
        </Link>
        <Link href="/display" style={ui.link} testID="go-display">
          Text and display (large text, high contrast, voice-first)
        </Link>
        <Link href="/voice" style={ui.link} testID="go-voice">
          Voice and quick launch (language, read replies aloud, shortcuts)
        </Link>
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>Privacy</Text>
        {session && (
          <>
            <Button title={busy ? 'Exporting…' : 'Export my data'} secondary onPress={onExport} disabled={busy} testID="export-data" />
            {!!exportMsg && (
              <Text style={ui.body} testID="export-result">
                {exportMsg}
              </Text>
            )}
            <Button title="Delete my account" secondary onPress={() => router.push('/delete-account')} testID="go-delete" />
          </>
        )}
        <Link href="/legal/privacy" style={[ui.body, { color: colors.primary }]} testID="go-privacy">
          Privacy policy
        </Link>
        <Link href="/legal/terms" style={[ui.body, { color: colors.primary }]} testID="go-terms">
          Terms of use
        </Link>
      </View>

      <Pressable onPress={onVersionPress} testID="version" accessibilityRole="text">
        <Text style={ui.body}>
          Version {buildInfo.appVersion} ({buildInfo.buildProfile})
        </Text>
      </Pressable>
      <Text style={ui.muted} testID="remote-config-info">
        Settings from server: {remote.source === 'network' ? `version ${remote.version}` : remote.source === 'cache' ? `saved copy (version ${remote.version})` : 'built-in'}
      </Text>
      {!!hint && (
        <Text style={ui.muted} testID="debug-hint">
          {hint}
        </Text>
      )}
    </ScrollView>
  );
}
