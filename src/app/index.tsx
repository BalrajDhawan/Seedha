import { Link } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';

import { brand } from '../brand';
import { runSandboxDemo } from '../agent/demo';
import type { TaskResult } from '../agent/loop';
import { buildInfo } from '../config/build';
import { log } from '../debug/log';
import { createNativeDevice, nativeAgent } from '../native/agent';
import { ensureNotificationPermission } from '../native/permissions';
import { Button } from '../ui/Button';
import { colors, ui } from '../ui/theme';
import { useServiceEnabled } from '../ui/useServiceEnabled';

/**
 * M0 home: shows whether the accessibility service is on and runs the scripted
 * sandbox demo (phone checkpoint 1). The real chat home arrives in M6.
 */
export default function Home() {
  const enabled = useServiceEnabled();
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string>('');
  const [result, setResult] = useState<TaskResult | null>(null);

  const runDemo = async () => {
    setRunning(true);
    setResult(null);
    await ensureNotificationPermission();
    nativeAgent.clearStop();
    nativeAgent.startForeground('Running the sandbox demo…');
    nativeAgent.showPill('Step 0/6 · starting');
    try {
      const r = await runSandboxDemo(createNativeDevice(), buildInfo.sandboxPackage, {
        log,
        onStep: (rec, total) => {
          const text = `Step ${rec.step}/${total} · ${rec.tool}`;
          setStatus(text);
          nativeAgent.updatePill(text);
          nativeAgent.updateForeground(text);
        },
      });
      setResult(r);
      log(`demo finished: ${r.status} ${r.error ?? ''} ${r.summary}`);
    } catch (e) {
      log(`demo crashed: ${(e as Error).message}`);
      setStatus(`Error: ${(e as Error).message}`);
    } finally {
      nativeAgent.hidePill();
      nativeAgent.stopForeground();
      setRunning(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      <Text style={ui.h1}>{brand.displayName}</Text>
      <Text style={ui.muted}>{brand.tagline}</Text>

      <View style={ui.card} testID="service-card">
        <Text style={ui.body}>
          Screen access (Accessibility):{' '}
          <Text style={{ color: enabled ? colors.ok : colors.bad, fontWeight: '700' }} testID="service-state">
            {enabled ? 'ON ✓' : 'OFF ✗'}
          </Text>
        </Text>
        {!enabled && (
          <>
            <Text style={ui.muted}>
              Turn it on: Settings → Accessibility → Installed apps → {brand.displayName}. On Android 13 and newer you
              may first need App info → ⋮ → Allow restricted settings.
            </Text>
            <Button
              title="Open Accessibility settings"
              onPress={() => nativeAgent.openAccessibilitySettings()}
              disabled={Platform.OS !== 'android'}
              testID="open-accessibility"
            />
          </>
        )}
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>Practice demo (6 steps)</Text>
        <Text style={ui.muted}>
          Opens the Sandbox practice app, opens the chat with Mom, types a message and stops before Send. No AI is
          used. Press STOP on the floating pill at any time.
        </Text>
        <Button title={running ? 'Running…' : 'Run practice demo'} onPress={runDemo} disabled={!enabled || running} testID="run-demo" />
        {!!status && <Text style={ui.body}>{status}</Text>}
        {result && (
          <Text style={ui.body} testID="demo-result">
            Result: {result.status}
            {result.error ? ` (${result.error})` : ''} — {result.summary}
          </Text>
        )}
      </View>

      <Link href="/settings" style={[ui.body, { color: colors.primary }]} testID="go-settings">
        Settings
      </Link>
    </ScrollView>
  );
}
