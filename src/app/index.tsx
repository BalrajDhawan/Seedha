import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { useAiConnection } from '../ai/AiConnectionProvider';
import { PROVIDERS } from '../ai/catalog';
import { isAiPracticeVisible, runPractice } from '../ai/practice';
import { brand } from '../brand';
import { runSandboxDemo } from '../agent/demo';
import { addToHistory, loadHistory, type HistoryItem } from '../agent/history';
import { loadSafetySettings } from '../agent/safety/settings';
import { runTask } from '../agent/task';
import type { RunOptions, TaskResult } from '../agent/loop';
import { buildInfo } from '../config/build';
import { getRemoteConfigClient } from '../config/RemoteConfigProvider';
import { log } from '../debug/log';
import { createNativeDevice, nativeAgent } from '../native/agent';
import { ensureNotificationPermission } from '../native/permissions';
import { canStartAgentTask } from '../permissions/checklist';
import { usePermissionStates } from '../permissions/usePermissionStates';
import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';

/**
 * Home. Command box that runs a real task with the connected AI (M4), the list of recent
 * tasks with their summaries (AGT-7; the full chat and voice come in M6), a voice-first
 * layout option (PRIV-4), the setup banner while Accessibility is off (ONB-2), and the
 * scripted practice demo for phone checkpoint 1.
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
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const ai = useAiConnection();

  useEffect(() => {
    void loadHistory(AsyncStorage).then(setHistory);
  }, []);
  const aiLabel = ai.settings.provider ? PROVIDERS[ai.settings.provider].label : null;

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
    if (running) return;
    void (async () => {
      const active = await ai.active();
      if (!active) return setNotice('Connect an AI first: Settings → AI connection.');
      const text = command.trim();
      setNotice('');
      setRunning(true);
      setResult(null);
      setStatus('Starting…');
      await ensureNotificationPermission();
      try {
        const r = await runTask({
          command: text,
          // SAFE-1: the user's levels (Settings → Safety); Ask first if never set.
          safety: await loadSafetySettings(AsyncStorage),
          device: createNativeDevice(),
          ai: active,
          config: () => getRemoteConfigClient().current.config,
          ui: nativeAgent,
          log,
          onStep: (t) => setStatus(t),
        });
        setResult(r);
        setStatus('');
        setHistory(await addToHistory(AsyncStorage, text, r));
        if (r.status === 'done') setCommand('');
      } finally {
        setRunning(false);
      }
    })();
  };

  const onMic = () => setNotice('Voice commands come in a later update. Please type your command for now.');

  const runDemo = async (withAi: boolean) => {
    setRunning(true);
    setResult(null);
    const active = withAi ? await ai.active() : null;
    if (withAi && !active) {
      setRunning(false);
      return setStatus('Connect an AI first: Settings → AI connection.');
    }
    await ensureNotificationPermission();
    nativeAgent.clearStop();
    nativeAgent.startForeground(withAi ? 'Practising with your AI…' : 'Running the sandbox demo…');
    nativeAgent.showPill('Step 0 · starting');
    try {
      const opts: Partial<RunOptions> = {
        log,
        onStep: (rec, total) => {
          const text = `Step ${rec.step}/${total} · ${rec.tool}`;
          setStatus(text);
          nativeAgent.updatePill(text);
          nativeAgent.updateForeground(text);
        },
      };
      const device = createNativeDevice();
      const r = active
        ? await runPractice(device, buildInfo.sandboxPackage, active, opts)
        : await runSandboxDemo(device, buildInfo.sandboxPackage, opts);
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
      <Button title={running ? 'Working…' : 'Start'} onPress={onStart} disabled={running} testID="command-start" />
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
        {running && !!status && (
          <Text style={ui.muted} testID="task-status" accessibilityLiveRegion="polite">
            {status} — press STOP on the floating pill to stop.
          </Text>
        )}
        <Link href="/tutorial" style={ui.link} testID="go-samples">
          Sample commands
        </Link>
        <Link href="/ai" style={ui.link} testID="go-ai-home">
          {aiLabel ? `AI: ${aiLabel}` : 'Connect an AI'}
        </Link>
      </View>

      {history.length > 0 && (
        <View style={ui.card} testID="history">
          <Text style={ui.h2}>Recent tasks</Text>
          {history.slice(0, 10).map((h) => (
            <View key={h.id} testID="history-item" accessible accessibilityLabel={`${h.command}. ${statusWord(h.status)}. ${h.summary}`}>
              <Text style={ui.body}>
                {statusIcon(h.status)} {h.command}
              </Text>
              <Text style={ui.muted}>{h.summary}</Text>
            </View>
          ))}
          <Link href="/activity" style={ui.link} testID="go-activity-home">
            Activity log
          </Link>
        </View>
      )}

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
        <Button title={running ? 'Running…' : 'Run practice demo'} onPress={() => void runDemo(false)} disabled={!enabled || running} testID="run-demo" />
        {/* Test tool for phone checkpoints: dev/preview builds only (QUESTIONS 8). */}
        {isAiPracticeVisible(buildInfo) && (
          <>
            <Text style={ui.muted} testID="ai-practice-info">
              {aiLabel
                ? `Practice with your AI (${aiLabel}): the same task, but your AI decides each step. It can only use the practice app and never presses Send or Pay.`
                : 'Connect an AI (Settings → AI connection) to practise with it here.'}
            </Text>
            <Button
              title="Practice with your AI"
              secondary
              onPress={() => void runDemo(true)}
              disabled={!enabled || running || !aiLabel}
              testID="run-ai-practice"
            />
          </>
        )}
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

const statusWord = (s: HistoryItem['status']) =>
  s === 'done' ? 'Done' : s === 'needs_user' ? 'Question' : s === 'cancelled' ? 'Stopped' : 'Not finished';
const statusIcon = (s: HistoryItem['status']) => (s === 'done' ? '✓' : s === 'needs_user' ? '?' : s === 'cancelled' ? '■' : '✗');
