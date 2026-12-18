import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { useAiConnection } from '../ai/AiConnectionProvider';
import { PROVIDERS } from '../ai/catalog';
import { isAiPracticeVisible, runPractice } from '../ai/practice';
import { startTaskTracking, trackSetupStep } from '../analytics/client';
import { brand } from '../brand';
import { chatTurns, pendingQuestion, planRun, statusIcon, statusWord } from '../chat/thread';
import { beginBusy, beginHold } from '../agent/busy';
import { runSandboxDemo } from '../agent/demo';
import { addToHistory, loadHistory, type HistoryItem } from '../agent/history';
import { loadSafetySettings } from '../agent/safety/settings';
import { runTask } from '../agent/task';
import type { RunOptions, TaskResult } from '../agent/loop';
import { buildInfo } from '../config/build';
import { getRemoteConfigClient } from '../config/RemoteConfigProvider';
import { log } from '../debug/log';
import { recordTaskUsage } from '../usage/store';
import { createNativeDevice, nativeAgent } from '../native/agent';
import { ensureNotificationPermission } from '../native/permissions';
import { canStartAgentTask } from '../permissions/checklist';
import { usePermissionStates } from '../permissions/usePermissionStates';
import { useTheme } from '../ui/AppearanceProvider';
import { UpdateBanner } from '../updates/UpdateBanner';
import { Button } from '../ui/Button';
import { takePendingLaunch, takePrefill } from '../voice/entry';
import { askUri } from '../voice/launch';
import { DEFAULT_VOICE_PREFS, loadVoicePrefs, type InputVia, type VoicePrefs } from '../voice/prefs';
import { speakReply } from '../voice/speak';
import { useVoiceInput } from '../voice/useVoiceInput';

/**
 * Home = the chat (CMD-1). Type or speak a command (CMD-2: tap to talk or hold to talk); it runs as a
 * task with the connected AI (M4) — voice is only another way to enter the command, so every safety
 * rule applies unchanged. Your commands and the assistant's replies (status + short result) appear as
 * a chat, kept on the phone only. Replies are read aloud when the setting says so (CMD-3). When the
 * assistant asks a question (CMD-5), the app comes to the front and your next message is the answer.
 * Also: the voice-first layout option (PRIV-4), the setup banner while Accessibility is off (ONB-2),
 * and the scripted practice demo for phone checkpoint 1. Quick-launch links arrive as `listen` (CMD-4).
 */
/** Turns shown before "Show older". */
const RECENT_TURNS = 5;

export default function Home() {
  const { ui, colors, prefs } = useTheme();
  // Only `listen` / `prefill` nonces arrive as route parameters; what they mean is kept in memory by the
  // app itself (src/voice/entry.ts), so a link from another app cannot fill the box or start listening.
  const params = useLocalSearchParams<{ listen?: string; prefill?: string }>();
  const { states } = usePermissionStates();
  const start = canStartAgentTask(states);
  const enabled = start.ok;
  const [command, setCommand] = useState('');
  const [notice, setNotice] = useState('');
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  const [runningText, setRunningText] = useState<{ text: string; via: InputVia } | null>(null);
  const [status, setStatus] = useState<string>('');
  const [result, setResult] = useState<TaskResult | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [voicePrefs, setVoicePrefs] = useState<VoicePrefs>(DEFAULT_VOICE_PREFS);
  /** CMD-5: the question the user chose not to answer ("New task instead"). */
  const [dismissed, setDismissed] = useState<string | null>(null);
  const lastVia = useRef<InputVia>('text');
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [showAll, setShowAll] = useState(false);
  /** Where the current listening started: the mic button, the app's own shortcut / notification, or long-press home. */
  const listenSource = useRef<'button' | 'voice' | 'assist'>('button');
  /** CMD-2 (QUESTIONS 18b, owner-agreed): "Heard: … [Start] [Cancel]" before a spoken command runs. */
  const [heard, setHeard] = useState<string | null>(null);
  const ai = useAiConnection();

  /** Time the chat was last refreshed (a question older than 30 minutes no longer waits). */
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    void loadHistory(AsyncStorage).then(setHistory);
  }, []);
  // Voice settings can change on their screen: read them again whenever home is shown.
  useFocusEffect(
    useCallback(() => {
      void loadVoicePrefs(AsyncStorage).then(setVoicePrefs);
      setClock(Date.now());
    }, []),
  );
  const aiLabel = ai.settings.provider ? PROVIDERS[ai.settings.provider].label : null;
  // ANL-2 setup funnel: an AI is connected (sent once per account).
  useEffect(() => {
    if (ai.settings.provider) trackSetupStep('ai_connected');
  }, [ai.settings.provider]);
  const question = pendingQuestion(history, clock, dismissed);

  // A sample command picked on the tutorial screen (kept in memory by the app, never a link parameter).
  const seenPrefill = useRef<string | undefined>(undefined);
  useEffect(() => {
    const p = params.prefill;
    if (typeof p !== 'string' || p === seenPrefill.current) return;
    seenPrefill.current = p;
    const text = takePrefill();
    if (text) void Promise.resolve().then(() => setCommand(text));
  }, [params.prefill]);

  /** A message for the user; read aloud too when the command was spoken (CMD-3). */
  const tell = (text: string, via: InputVia) => {
    setNotice(text);
    speakReply(text, via, voicePrefs);
  };

  /** CMD-1/2/5: one message from the user, typed or spoken — a new command, or the answer to a question. */
  const send = (raw: string, via: InputVia) => {
    const text = raw.trim();
    lastVia.current = via;
    // ONB-2: no task without Accessibility. The agent loop checks this again itself.
    if (!start.ok) return tell(start.message, via);
    if (!text) return tell('Type or say what you want first.', via);
    if (runningRef.current) return;
    // The clock is read now (review M6-round1 SHOULD-5): a question older than 30 minutes no longer waits.
    const plan = planRun(text, pendingQuestion(history, Date.now(), dismissed));
    void (async () => {
      const active = await ai.active();
      if (!active) return tell('Connect an AI first: Settings → AI connection.', via);
      setNotice('');
      runningRef.current = true;
      // UPD-1: no update restart until the task AND saving its result to the chat are done.
      const endBusy = beginBusy();
      setRunning(true);
      setRunningText({ text, via });
      setResult(null);
      setStatus('Starting…');
      await ensureNotificationPermission();
      // USE-1 / ANL-1: counts only (never screen contents); never affects the task.
      const tracker = startTaskTracking({ command: plan.command, provider: active.provider.id, model: active.model });
      try {
        const r = await runTask({
          command: plan.command,
          clarifications: plan.clarifications,
          alreadyDone: plan.alreadyDone,
          // SAFE-1: the user's levels (Settings → Safety); Ask first if never set.
          safety: await loadSafetySettings(AsyncStorage),
          device: createNativeDevice(),
          ai: active,
          config: () => getRemoteConfigClient().current.config,
          ui: nativeAgent,
          log,
          onStep: (t) => setStatus(t),
          // CMD-5: the chat comes to the front so the question can be answered.
          onQuestion: () => nativeAgent.showApp(askUri(false)),
        });
        tracker.finish(r);
        setResult(r);
        setStatus('');
        setHistory(await addToHistory(AsyncStorage, text, r, Date.now(), {
          via,
          answerTo: plan.answerTo,
          task: { ...plan.task, done: [...plan.alreadyDone, ...(r.guardedDone ?? [])] },
        }));
        setDismissed(null);
        setClock(Date.now());
        setCommand('');
        // CMD-3: read the reply (or the question) aloud — never codes or money amounts.
        speakReply(r.summary, via, voicePrefs);
      } finally {
        endBusy();
        runningRef.current = false;
        setRunning(false);
        setRunningText(null);
      }
    })();
  };

  const voice = useVoiceInput({
    language: voicePrefs.language,
    busy: running,
    onStart: () => {
      setNotice('');
      setHeard(null);
    },
    onFinal: (text) => {
      setCommand(text);
      const source = listenSource.current;
      listenSource.current = 'button';
      // Long-press home (cannot be proven to come from the user) and Fully automatic mode: the user taps
      // Start first, so a misheard name or a voice from another app never runs by itself. The setting is
      // read now (review M6-round2 SHOULD-2: a cold start may not have loaded it yet); if it cannot be
      // read, the Heard step is shown (fail safe).
      void loadSafetySettings(AsyncStorage)
        .then((x) => Object.values(x.levels).includes('auto'))
        .catch(() => true)
        .then((auto) => {
          if (source === 'assist' || auto) {
            setHeard(text);
            speakReply(`I heard: ${text}. Tap Start to go ahead.`, 'voice', voicePrefs);
          } else {
            send(text, 'voice');
          }
        });
    },
  });

  const micPressIn = () => {
    listenSource.current = 'button';
    voice.pressIn();
  };
  const micPress = () => {
    listenSource.current = 'button';
    voice.press();
  };

  // CMD-4: the home-screen shortcut, "Ask" notification or long-press home opened the app.
  const seenListen = useRef<string | undefined>(undefined);
  useEffect(() => {
    const l = params.listen;
    if (typeof l !== 'string' || l === seenListen.current) return;
    seenListen.current = l;
    // Only a launch the app verified itself (its own shortcut / notification / assist hand-off with the
    // per-install token) may listen; a link from anywhere else only opens the chat (review M6-round1 MUST-1).
    const kind = takePendingLaunch();
    if ((kind === 'voice' || kind === 'assist') && !runningRef.current) {
      listenSource.current = kind;
      voice.listenNow();
    }
    // A question asked after a spoken command is answered by voice: don't pop the keyboard up.
    else if (!(question && lastVia.current === 'voice')) inputRef.current?.focus();
  }, [params.listen, voice, question]);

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
      // USE-1 / USE-2 (review M7-round1 SHOULD-5): "Practice with your AI" spends real tokens, so it counts in
      // My usage (on the phone only; practice runs are not sent as analytics events).
      if (active) void recordTaskUsage(AsyncStorage, r, { provider: active.provider.id, model: active.model });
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

  const listening = voice.phase !== 'idle';
  // UPD-1 (review M8-round1 SHOULD-1): no critical-update restart while the user is giving a command — the mic is
  // listening, "Heard: … [Start]" is showing, or there is unsent text in the box (it would be lost).
  const givingCommand = listening || heard !== null || command.trim().length > 0;
  useEffect(() => (givingCommand ? beginHold() : undefined), [givingCommand]);
  const micButton = (
    <Pressable
      onPressIn={micPressIn}
      onPressOut={voice.pressOut}
      onPress={micPress}
      disabled={running}
      accessibilityRole="button"
      accessibilityLabel={listening ? 'Listening. Tap to stop.' : 'Speak a command. Tap to talk, or hold while you speak.'}
      accessibilityState={{ busy: listening, disabled: running }}
      testID="mic-button"
      style={({ pressed }) => [
        prefs.voiceFirst || listening ? ui.button : ui.buttonSecondary,
        prefs.voiceFirst ? { paddingVertical: 36, borderRadius: 24 } : null,
        { opacity: pressed || running ? 0.8 : 1 },
      ]}
    >
      <Text style={[prefs.voiceFirst || listening ? ui.buttonText : ui.buttonTextSecondary, prefs.voiceFirst ? { fontSize: ui.h1.fontSize } : null]}>
        🎤 {listening ? (voice.phase === 'processing' ? 'One moment…' : 'Listening… tap to stop') : prefs.voiceFirst ? 'Tap to speak' : 'Speak'}
      </Text>
    </Pressable>
  );

  const textBox = (
    <>
      <TextInput
        ref={inputRef}
        style={ui.input}
        value={command}
        onChangeText={setCommand}
        placeholder={question ? 'Your answer…' : 'What should I do? e.g. Set an alarm for 6:30 am'}
        placeholderTextColor={colors.muted}
        accessibilityLabel={question ? 'Your answer' : 'Command'}
        testID="command-input"
        onSubmitEditing={() => send(command, 'text')}
        returnKeyType="send"
      />
      <Button title={running ? 'Working…' : question ? 'Send answer' : 'Start'} onPress={() => send(command, 'text')} disabled={running} testID="command-start" />
    </>
  );

  const allTurns = chatTurns(history);
  /** The newest few turns; "Show older" shows up to CHAT_SHOWN. */
  const turns = showAll ? allTurns : allTurns.slice(-RECENT_TURNS);

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>{brand.displayName}</Text>
      <Text style={ui.muted}>{brand.tagline}</Text>

      <UpdateBanner />

      {!enabled && (
        <View style={[ui.card, { borderWidth: 2, borderColor: colors.bad }]} testID="setup-banner">
          <Text style={ui.body}>Screen access is off, so tasks can&apos;t start yet.</Text>
          <Link href="/permissions" style={ui.link} testID="setup-banner-link">
            Finish phone setup
          </Link>
        </View>
      )}

      {(turns.length > 0 || runningText) && (
        <View style={ui.card} testID="history">
          <Text style={ui.h2}>Chat</Text>
          {allTurns.length > turns.length && (
            <Pressable onPress={() => setShowAll(true)} accessibilityRole="button" testID="chat-show-older">
              <Text style={ui.link}>Show older messages</Text>
            </Pressable>
          )}
          {turns.map((t) => (
            <View key={t.id} testID="history-item" style={{ gap: 6 }}>
              <View
                style={[ui.card, { alignSelf: 'flex-end', maxWidth: '90%', backgroundColor: colors.background }]}
                accessible
                accessibilityLabel={`You${t.user.via === 'voice' ? ' said' : ''}${t.user.answer ? ' (answer)' : ''}: ${t.user.text}`}
                testID="chat-user"
              >
                <Text style={ui.body}>
                  {t.user.via === 'voice' ? '🎤 ' : ''}
                  {t.user.answer ? '↩ ' : ''}
                  {statusIcon(t.agent.status)} {t.user.text}
                </Text>
              </View>
              <View
                style={[ui.card, { alignSelf: 'flex-start', maxWidth: '90%' }, t.agent.question ? { borderWidth: 2, borderColor: colors.primary } : null]}
                accessible
                accessibilityLabel={`${statusWord(t.agent.status)}. ${t.agent.text}`}
                testID={t.agent.question ? 'chat-question' : 'chat-reply'}
              >
                <Text style={ui.muted}>{statusWord(t.agent.status)}</Text>
                <Text style={ui.body}>{t.agent.text}</Text>
              </View>
            </View>
          ))}
          {runningText && (
            <View testID="chat-running" style={{ gap: 6 }}>
              <View style={[ui.card, { alignSelf: 'flex-end', maxWidth: '90%', backgroundColor: colors.background }]}>
                <Text style={ui.body}>
                  {runningText.via === 'voice' ? '🎤 ' : ''}
                  {runningText.text}
                </Text>
              </View>
              <Text style={ui.muted} testID="task-status" accessibilityLiveRegion="polite">
                {status || 'Working…'} — press STOP on the floating pill to stop.
              </Text>
            </View>
          )}
          <Link href="/activity" style={ui.link} testID="go-activity-home">
            Activity log
          </Link>
        </View>
      )}

      <View style={ui.card} testID={prefs.voiceFirst ? 'home-voice-first' : 'home-text-first'}>
        {question && (
          <View testID="question-banner" style={{ gap: 4 }}>
            <Text style={ui.body}>Answer the question above (type or speak), or:</Text>
            <Pressable onPress={() => setDismissed(question.id)} accessibilityRole="button" testID="question-dismiss">
              <Text style={ui.link}>Start a new task instead</Text>
            </Pressable>
          </View>
        )}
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
        {heard !== null && !listening && (
          <View style={[ui.card, { borderWidth: 2, borderColor: colors.primary }]} testID="heard-card">
            <Text style={ui.body} testID="heard-text">
              Heard: {heard}
            </Text>
            <Button
              title="Start"
              onPress={() => {
                const text = heard;
                setHeard(null);
                send(text, 'voice');
              }}
              disabled={running}
              testID="heard-start"
            />
            <Button title="Cancel" secondary onPress={() => setHeard(null)} testID="heard-cancel" />
          </View>
        )}
        {listening && !!voice.partial && (
          <Text style={ui.body} testID="voice-partial" accessibilityLiveRegion="polite">
            Heard: {voice.partial}
          </Text>
        )}
        {!!voice.error && !listening && (
          <Text style={ui.body} testID="voice-error" accessibilityLiveRegion="polite">
            {voice.error}
          </Text>
        )}
        {!!notice && (
          <Text style={ui.body} testID="command-notice" accessibilityLiveRegion="polite">
            {notice}
          </Text>
        )}
        <Link href="/tutorial" style={ui.link} testID="go-samples">
          Sample commands
        </Link>
        <Link href="/ai" style={ui.link} testID="go-ai-home">
          {aiLabel ? `AI: ${aiLabel}` : 'Connect an AI'}
        </Link>
        <Link href="/voice" style={ui.link} testID="go-voice-home">
          Voice settings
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
