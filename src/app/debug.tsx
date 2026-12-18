import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, ScrollView, Text, TextInput, View } from 'react-native';

import { getSupabase } from '../backend/supabase';
import { sendNativeTestCrash, sendTestCrash } from '../crash/sentry';
import { buildInfo } from '../config/build';
import {
  readSavedNativeResult,
  runJsLoopTest,
  runNativeLoopTest,
  type LoopTestResult,
} from '../debug/agt9';
import { loadAgt9, saveAgt9, type Agt9State } from '../debug/agt9Store';
import { clearLog, getLogLines, log, subscribeLog } from '../debug/log';
import { buildDebugReport } from '../debug/report';
import { nativeAgent } from '../native/agent';
import { ensureNotificationPermission } from '../native/permissions';
import { Button } from '../ui/Button';
import { useTheme } from '../ui/AppearanceProvider';

/**
 * Hidden Debug screen (dev + preview builds only; unreachable in production).
 * Live log, "Send debug report" (logs + last 20 screen trees, never keys),
 * and the AGT-9 background test.
 */
export default function Debug() {
  const { ui } = useTheme();
  if (!buildInfo.debugTools) {
    return (
      <View style={[ui.screen, ui.content]}>
        <Text style={ui.body}>Not available in this build.</Text>
      </View>
    );
  }
  return <DebugInner />;
}

let cachedLines: string[] = getLogLines();
subscribeLog(() => {
  cachedLines = getLogLines();
});

function DebugInner() {
  const { colors, ui } = useTheme();
  const lines = useSyncExternalStore(subscribeLog, () => cachedLines);
  const [agt9, setAgt9] = useState<Agt9State>({ js: null, native: null });
  const [running, setRunning] = useState<'' | 'js' | 'native' | 'both'>('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [signedInAs, setSignedInAs] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const supabase = getSupabase();

  useEffect(() => {
    loadAgt9().then((s) => {
      const native = readSavedNativeResult(nativeAgent) ?? s.native;
      setAgt9({ ...s, native });
    });
    supabase?.auth.getSession().then(({ data }) => setSignedInAs(data.session?.user.email ?? null));
  }, [supabase]);

  const update = useCallback(async (patch: Partial<Agt9State>) => {
    setAgt9((prev) => {
      const next = { ...prev, ...patch };
      void saveAgt9(next);
      return next;
    });
  }, []);

  const runJs = async () => {
    await update({ js: { mode: 'js', startedAt: Date.now(), completed: false, survived: false, running: true } });
    const r = await runJsLoopTest(nativeAgent);
    await update({ js: r });
  };
  const runNative = async () => {
    const r = await runNativeLoopTest(nativeAgent);
    await update({ native: r });
  };
  const run = async (which: 'js' | 'native' | 'both') => {
    setRunning(which);
    await ensureNotificationPermission();
    setMessage('Test running. Press Home and use other apps for 3 minutes (6 for both).');
    try {
      if (which === 'js' || which === 'both') await runJs();
      if (which === 'native' || which === 'both') await runNative();
      setMessage('Test finished. Now tap "Send debug report".');
    } catch (e) {
      log(`AGT-9 test error: ${(e as Error).message}`);
    } finally {
      setRunning('');
    }
  };

  const sendCode = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase() });
    setMessage(error ? `Could not send code: ${error.message}` : 'Code sent. Check your email.');
  };
  const verifyCode = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'email',
    });
    setSignedInAs(data.session?.user.email ?? null);
    setMessage(error ? `Sign-in failed: ${error.message}` : 'Signed in.');
  };

  const sendReport = async () => {
    if (!supabase) return;
    try {
      const row = buildDebugReport({
        appVersion: `${buildInfo.appVersion} (${Application.nativeBuildVersion ?? '?'})`,
        buildProfile: buildInfo.buildProfile,
        device: {
          manufacturer: Device.manufacturer,
          model: Device.modelName,
          osVersion: Device.osVersion,
          platformApiLevel: Device.platformApiLevel,
          serviceEnabled: nativeAgent.isServiceEnabled() ? 1 : 0,
        },
        logs: getLogLines(),
        screens: nativeAgent.getRecordedScreens(),
        agt9: agt9 as unknown,
        note,
      });
      const { error } = await supabase.from('debug_reports').insert(row);
      if (error) throw new Error(error.message);
      setMessage('Debug report sent. Tell Claude in the session.');
      log('debug report sent');
    } catch (e) {
      setMessage(`Report failed: ${(e as Error).message}`);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="debug-screen">
      <Text style={ui.muted}>
        Build: {buildInfo.buildProfile} · {Platform.OS} · service {nativeAgent.isServiceEnabled() ? 'on' : 'off'}
      </Text>
      {!!message && (
        <Text style={[ui.body, { color: colors.primary }]} testID="debug-message">
          {message}
        </Text>
      )}

      <Text style={ui.h2}>AGT-9 background test</Text>
      <Text style={ui.muted}>
        Runs a dummy 3-minute task that reads the screen every 2 seconds. Start it, then press Home and use other apps
        (YouTube, WhatsApp…). Come back when the pill disappears.
      </Text>
      <Button title="Run both (6 min)" onPress={() => run('both')} disabled={!!running} testID="agt9-both" />
      <Button title="JS loop only (3 min)" secondary onPress={() => run('js')} disabled={!!running} testID="agt9-js" />
      <Button title="Native loop only (3 min)" secondary onPress={() => run('native')} disabled={!!running} testID="agt9-native" />
      <ResultLine label="JS loop" r={agt9.js} />
      <ResultLine label="Native loop" r={agt9.native} />

      <Text style={ui.h2}>Debug report</Text>
      {!supabase ? (
        <Text style={ui.muted} testID="backend-missing">
          Backend not configured in this build (EXPO_PUBLIC_SUPABASE_URL is empty).
        </Text>
      ) : signedInAs ? (
        <Text style={ui.muted}>Signed in as {signedInAs}</Text>
      ) : (
        <View style={{ gap: 8 }}>
          <TextInput style={ui.input} placeholder="Your email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <Button title="Email me a sign-in code" secondary onPress={sendCode} />
          <TextInput style={ui.input} placeholder="6-digit code" keyboardType="number-pad" value={code} onChangeText={setCode} />
          <Button title="Sign in" secondary onPress={verifyCode} />
        </View>
      )}
      <TextInput style={ui.input} placeholder="What happened? (optional)" value={note} onChangeText={setNote} multiline />
      <Button title="Send debug report" onPress={sendReport} disabled={!supabase || !signedInAs} testID="send-report" />
      <Text style={ui.muted}>Sends: the log below, the last 20 screens the agent read, test results. Never API keys.</Text>
      <Button
        title="Send a test crash report (Sentry)"
        secondary
        onPress={() => setMessage(sendTestCrash() ? 'Test crash sent. It should arrive in Sentry without the name or code in it.' : 'Crash reporting is off in this build (no Sentry DSN, or consent not given).')}
        testID="test-crash"
      />
      <Button
        title="Native test crash (closes the app)"
        secondary
        onPress={() => {
          if (!sendNativeTestCrash()) setMessage('Crash reporting is off in this build (no Sentry DSN, or consent not given).');
        }}
        testID="native-test-crash"
      />

      <Text style={ui.h2}>Live log</Text>
      <Button title="Clear log" secondary onPress={clearLog} />
      <View style={ui.card} testID="live-log">
        {lines.length === 0 ? (
          <Text style={ui.muted}>(empty)</Text>
        ) : (
          lines.slice(-200).map((l, i) => (
            <Text key={i} style={ui.mono}>
              {l}
            </Text>
          ))
        )}
      </View>
    </ScrollView>
  );
}

function ResultLine({ label, r }: { label: string; r: LoopTestResult | null }) {
  const { colors, ui } = useTheme();
  if (!r) return <Text style={ui.muted}>{label}: not run yet</Text>;
  if (r.running) return <Text style={ui.body}>{label}: running…</Text>;
  return (
    <Text style={[ui.body, { color: r.survived ? colors.ok : colors.bad }]}>
      {label}: {r.survived ? 'SURVIVED ✓' : 'FAILED ✗'} · ticks {r.ticks ?? 0}/{r.expectedTicks ?? '?'} · longest gap{' '}
      {Math.round((r.maxGapMs ?? 0) / 1000)}s · screen reads {r.screenReads ?? 0}
      {r.mode === 'js' ? ` · setTimeout ticks ${r.setTimeoutTicks ?? 0}` : ''}
    </Text>
  );
}
