import { Link, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { setAnalyticsFlags } from '../analytics/client';
import { useAuth } from '../backend/AuthProvider';
import { loadPrivacyChoices, setShareCommandText } from '../backend/privacyChoices';
import { exportFileName, exportMyData, summarizeExport } from '../backend/account';
import { shareExport } from '../backend/shareExport';
import { getSupabase } from '../backend/supabase';
import { buildInfo } from '../config/build';
import { useRemoteConfig } from '../config/RemoteConfigProvider';
import { Button } from '../ui/Button';
import { useTheme } from '../ui/AppearanceProvider';
import { updateInfoLine, updateStatusText } from '../updates/text';
import { installedNativeBuild, useUpdates } from '../updates/UpdatesProvider';

export const DEBUG_UNLOCK_TAPS = 7;

/** Settings: account, AI connection (AI-1…5), safety levels and activity log (SAFE-1/3/6), phone setup (ONB-2), sample commands (ONB-4), text and display (PRIV-4), voice and quick launch (CMD-2/3/4), privacy (PRIV-1/2/3, "What we collect" OSS-7), About (OSS-4), and the version line (tap 7× for Debug in dev/preview builds). */
export default function Settings() {
  const { colors, ui } = useTheme();
  const router = useRouter();
  const { session, signOut } = useAuth();
  const remote = useRemoteConfig();
  const { update, checkNow, restartNow } = useUpdates();
  const taps = useRef(0);
  const [hint, setHint] = useState('');
  const [exportMsg, setExportMsg] = useState('');
  const [busy, setBusy] = useState(false);
  /** ANL-1 "Help improve" (null = not loaded / no backend). */
  const [share, setShare] = useState<boolean | null>(null);
  const [shareMsg, setShareMsg] = useState('');
  const userId = session?.user.id;

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId) return;
    let alive = true;
    loadPrivacyChoices(sb, userId).then(
      (c) => alive && setShare(c.shareCommandText),
      () => alive && setShareMsg('Could not load the "Help improve" choice.'),
    );
    return () => {
      alive = false;
    };
  }, [userId]);

  const onToggleShare = async () => {
    const sb = getSupabase();
    if (!sb || !userId || share === null) return;
    const next = !share;
    setShareMsg('');
    try {
      await setShareCommandText(sb, userId, next);
      setShare(next);
      setAnalyticsFlags(userId, { shareCommandText: next });
      setShareMsg(next ? 'Thank you. Your commands are shared from now on (names and message words included; numbers and addresses removed).' : 'Off. Commands shared earlier were deleted.');
    } catch (e) {
      setShareMsg((e as Error).message);
    }
  };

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
        <Text style={ui.h2}>Usage</Text>
        <Link href="/usage" style={ui.link} testID="go-usage">
          My usage (tasks, AI tokens, rough AI cost)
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
        <Link href="/collect" style={ui.link} testID="go-collect">
          What we collect (one switch to turn it off)
        </Link>
        {session && (
          <>
            <Button title={busy ? 'Exporting…' : 'Export my data'} secondary onPress={onExport} disabled={busy} testID="export-data" />
            {!!exportMsg && (
              <Text style={ui.body} testID="export-result">
                {exportMsg}
              </Text>
            )}
            {share !== null && (
              <Pressable
                onPress={() => void onToggleShare()}
                accessibilityRole="switch"
                accessibilityState={{ checked: share }}
                aria-checked={share}
                accessibilityLabel="Help improve: share my commands"
                testID="share-switch"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[ui.body, { fontWeight: '700' }]}>Help improve: share my commands</Text>
                  <Text style={ui.muted}>
                    Sends the text of your commands with the usage numbers, so we can see what people ask for. This
                    includes names and the words of messages in your commands. Numbers (also spelled out), e-mail and
                    payment addresses are removed first; commands that mention a password, PIN, code or payment are not
                    sent at all. Never your screen. Switching it off deletes what was shared.
                  </Text>
                </View>
                <Text style={[ui.body, { fontWeight: '700', color: share ? colors.ok : colors.muted }]} testID="share-value">
                  {share ? 'On' : 'Off'}
                </Text>
              </Pressable>
            )}
            {!!shareMsg && (
              <Text style={ui.body} testID="share-msg" accessibilityLiveRegion="polite">
                {shareMsg}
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

      <View style={ui.card} testID="updates-card">
        <Text style={ui.h2}>App updates</Text>
        <Text style={ui.muted} testID="updates-info">
          {updateInfoLine(update, installedNativeBuild().installed)}
        </Text>
        {update.phase !== 'off' && (
          <>
            <Text style={ui.body} testID="updates-status" accessibilityLiveRegion="polite">
              {updateStatusText(update)}
            </Text>
            <Button
              title="Check for updates"
              secondary
              onPress={() => void checkNow()}
              disabled={update.phase === 'checking' || update.phase === 'downloading' || update.phase === 'applying'}
              testID="updates-check"
            />
            {update.phase === 'ready' && (
              <Button
                title="Restart now to use it"
                secondary
                onPress={() =>
                  void restartNow().then((r) => {
                    if (r === 'busy') setHint('Not now: a task is running. The update is used next time you open the app.');
                    else if (r === 'failed') setHint('The app could not restart. The update is used next time you open the app.');
                  })
                }
                testID="updates-restart"
              />
            )}
          </>
        )}
      </View>

      <Link href="/about" style={ui.link} testID="go-about">
        About: version, official downloads, open-source licence
      </Link>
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
