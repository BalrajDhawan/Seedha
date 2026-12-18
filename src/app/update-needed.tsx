import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, ScrollView, Text } from 'react-native';

import { useAuth } from '../backend/AuthProvider';
import { exportFileName, exportMyData, summarizeExport } from '../backend/account';
import { shareExport } from '../backend/shareExport';
import { getSupabase } from '../backend/supabase';
import { buildInfo } from '../config/build';
import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';
import { useUpdates } from '../updates/UpdatesProvider';

/**
 * UPD-2 blocking screen: this installed version is too old to work safely (the server's `min_native_version`).
 * Tasks cannot start. What stays possible: download the new version, read the privacy policy and terms,
 * export my data, delete my account (PRIV-1/2/3 — never locked behind an update).
 */
export default function UpdateNeeded() {
  const { ui, colors } = useTheme();
  const router = useRouter();
  const { session } = useAuth();
  const { gate } = useUpdates();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const url = gate.kind === 'block' ? gate.downloadUrl : null;

  const onDownload = async () => {
    if (!url) return;
    setMsg('');
    try {
      await Linking.openURL(url);
    } catch {
      setMsg(`Could not open the link. Open it yourself: ${url}`);
    }
  };

  const onExport = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setMsg('');
    try {
      const data = await exportMyData(sb);
      await shareExport(exportFileName(), JSON.stringify(data, null, 2));
      setMsg(`Exported: ${summarizeExport(data)}`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="update-needed">
      <Text style={ui.h1} accessibilityRole="header">
        Update needed
      </Text>
      <Text style={ui.body}>
        This version of the app is too old to keep working safely. Please install the new version. Your settings and
        your account stay as they are.
      </Text>
      {gate.kind === 'block' && (
        <Text style={ui.muted} testID="update-needed-versions">
          Installed build {gate.installed} · needed build {gate.min} or newer · {buildInfo.appVersion}
        </Text>
      )}
      {url && <Button title="Download the new version" onPress={() => void onDownload()} testID="update-download" />}
      {url && (
        <Text style={ui.muted} selectable testID="update-download-url">
          {url}
        </Text>
      )}
      <Text style={ui.muted}>Only install the app from this official link.</Text>

      <Text style={[ui.h2, { marginTop: 12 }]}>Your data</Text>
      {session && (
        <>
          <Button title={busy ? 'Exporting…' : 'Export my data'} secondary onPress={() => void onExport()} disabled={busy} testID="update-export" />
          <Button title="Delete my account" secondary onPress={() => router.push('/delete-account')} testID="update-delete" />
        </>
      )}
      {!!msg && (
        <Text style={ui.body} testID="update-msg" accessibilityLiveRegion="polite">
          {msg}
        </Text>
      )}
      <Link href="/legal/privacy" style={[ui.body, { color: colors.primary }]} testID="update-privacy">
        Privacy policy
      </Link>
      <Link href="/legal/terms" style={[ui.body, { color: colors.primary }]} testID="update-terms">
        Terms of use
      </Link>
    </ScrollView>
  );
}
