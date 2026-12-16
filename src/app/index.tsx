import { Link, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { brand } from '../brand';
import { runSandboxDemo } from '../agent/demo';
import type { TaskResult } from '../agent/loop';
import { buildInfo } from '../config/build';
import { log } from '../debug/log';
import { createNativeDevice, nativeAgent } from '../native/agent';
import { ensureNotificationPermission } from '../native/permissions';
import { canStartAgentTask } from '../permissions/checklist';
import { usePermissionStates } from '../permissions/usePermissionStates';
import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';

/**
 * Home. Command box (the AI is connected in M3/M4; chat history and voice in M6), a
 * voice-first layout option (PRIV-4), the setup banner while Accessibility is off
 * (ONB-2), and the scripted practice demo for phone checkpoint 1.
 */
export default function Home() {
  const { ui, colors, prefs } = useTheme();
  const params = useLocalSearchParams<{ command?: string }>();
  const { states } = usePermissionStates();
  const start = canStartAgentTask(states);
  const enabled = start.ok;
  const [command, setCommand] = useState(typeof params.command === 'string' ? params.command : '');
  const [notice, setNotice] = useState('');
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string>('');
  const [result, setResult] = useState<TaskResult | null>(null);

  // A sample command picked on the tutorial screen arrives as a route param: put it in the box.
  const [seenParam, setSeenParam] = useState(params.command);
  if (params.command !== seenParam) {
    setSeenParam(params.command);
    if (typeof params.command === 'string') setCommand(params.command);
  }

  const onStart = () => {
    // ONB-2: no task without Accessibility. The agent loop checks this again itself.
    if (!start.ok) return setNotice(start.message);
    if (!command.trim()) return setNotice('Type what you want first.');
    setNotice('Connecting an AI comes in the next update. For now, try the practice demo below.');
  };

  const onMic = () => setNotice('Voice commands come in a later update. Please type your command for now.');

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

  const micButton = (
    <Pressable
      onPress={onMic}
      accessibilityRole="button"
      accessibilityLabel="Speak a command"
      testID="mic-button"
      style={({ pressed }) => [
        prefs.voiceFirst ? ui.button : ui.buttonSecondary,
        prefs.voiceFirst ? { paddingVertical: 36, borderRadius: 24 } : null,
        { opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[prefs.voiceFirst ? ui.buttonText : ui.buttonTextSecondary, prefs.voiceFirst ? { fontSize: ui.h1.fontSize } : null]}>
        🎤 {prefs.voiceFirst ? 'Tap to speak' : 'Speak'}
      </Text>
    </Pressable>
  );

  const textBox = (
    <>
      <TextInput
        style={ui.input}
        value={command}
        onChangeText={setCommand}
        placeholder="What should I do? e.g. Set an alarm for 6:30 am"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Command"
        testID="command-input"
      />
      <Button title="Start" onPress={onStart} testID="command-start" />
    </>
  );

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>{brand.displayName}</Text>
      <Text style={ui.muted}>{brand.tagline}</Text>

      {!enabled && (
        <View style={[ui.card, { borderWidth: 2, borderColor: colors.bad }]} testID="setup-banner">
          <Text style={ui.body}>Screen access is off, so tasks can&apos;t start yet.</Text>
          <Link href="/permissions" style={ui.link} testID="setup-banner-link">
            Finish phone setup
          </Link>
        </View>
      )}

      <View style={ui.card} testID={prefs.voiceFirst ? 'home-voice-first' : 'home-text-first'}>
        {prefs.voiceFirst ? (
          <>
            {micButton}
            <Text style={ui.muted}>or type:</Text>
            {textBox}
          </>
        ) : (
          <>
            {textBox}
            {micButton}
          </>
        )}
        {!!notice && (
          <Text style={ui.body} testID="command-notice" accessibilityLiveRegion="polite">
            {notice}
          </Text>
        )}
        <Link href="/tutorial" style={ui.link} testID="go-samples">
          Sample commands
        </Link>
      </View>

      <View style={ui.card} testID="service-card">
        <Text style={ui.body}>
          Screen access (Accessibility):{' '}
          <Text style={{ color: enabled ? colors.ok : colors.bad, fontWeight: '700' }} testID="service-state">
            {enabled ? 'ON ✓' : 'OFF ✗'}
          </Text>
        </Text>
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

      <Link href="/settings" style={ui.link} testID="go-settings">
        Settings
      </Link>
    </ScrollView>
  );
}
