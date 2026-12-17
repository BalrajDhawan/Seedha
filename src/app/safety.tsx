import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { parsePackage } from '../agent/safety/lists';
import {
  DEFAULT_SAFETY_SETTINGS,
  loadSafetySettings,
  saveSafetySettings,
  UNDO_SECONDS,
  type AutomationLevel,
  type LevelCategory,
  type SafetySettings,
} from '../agent/safety/settings';
import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';

/** SAFE-1 levels per kind of action, with plain-English examples. */
export const LEVEL_ROWS: { key: LevelCategory; title: string; example: string }[] = [
  { key: 'message', title: 'Messages and emails', example: 'Sending a WhatsApp message, an SMS or an email, posting or sharing.' },
  { key: 'call', title: 'Calls', example: 'Starting a phone, voice or video call.' },
  { key: 'delete', title: 'Deleting', example: 'Deleting, clearing, archiving or moving things to the bin.' },
];

/**
 * Settings → Safety (SAFE-1, SAFE-3 "user can add apps", SAFE-4). Ask first is the default for
 * everything. The limits that always stay on are listed so the user knows what Fully automatic
 * does NOT change.
 */
export default function Safety() {
  const { ui, colors } = useTheme();
  const [s, setS] = useState<SafetySettings>(DEFAULT_SAFETY_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [appInput, setAppInput] = useState('');
  const [appMsg, setAppMsg] = useState('');

  useEffect(() => {
    void loadSafetySettings(AsyncStorage).then((x) => {
      setS(x);
      setLoaded(true);
    });
  }, []);

  const update = (next: SafetySettings) => {
    setS(next);
    void saveSafetySettings(AsyncStorage, next);
  };
  const setLevel = (k: LevelCategory, v: AutomationLevel) => update({ ...s, levels: { ...s.levels, [k]: v } });
  const anyAuto = Object.values(s.levels).includes('auto');

  const addApp = (kind: 'paymentApps' | 'blockedApps') => {
    const pkg = parsePackage(appInput);
    if (!pkg) return setAppMsg('That is not an app name. Paste the app’s Play Store link, or a name like com.example.app.');
    if (s[kind].includes(pkg)) return setAppMsg('Already in the list.');
    update({ ...s, [kind]: [...s[kind], pkg] });
    setAppInput('');
    setAppMsg(kind === 'paymentApps' ? `Added ${pkg} to payment and banking apps (never opened).` : `Blocked ${pkg}.`);
  };
  const removeApp = (kind: 'paymentApps' | 'blockedApps', pkg: string) => update({ ...s, [kind]: s[kind].filter((p) => p !== pkg) });

  const choice = (k: LevelCategory, v: AutomationLevel, label: string) => {
    const on = s.levels[k] === v;
    return (
      <Pressable
        key={v}
        onPress={() => setLevel(k, v)}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        aria-checked={on}
        accessibilityLabel={`${LEVEL_ROWS.find((r) => r.key === k)?.title}: ${label}`}
        testID={`level-${k}-${v}`}
        style={[on ? ui.button : ui.buttonSecondary, { flex: 1 }]}
      >
        <Text style={on ? ui.buttonText : ui.buttonTextSecondary}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="safety-screen">
      <Text style={ui.body}>
        Choose when the assistant asks you first. “Ask first” shows what it is about to do — for example “About to: send ‘I’ll be
        late’ to Mom on WhatsApp” — with Confirm and Cancel on the floating pill.
      </Text>
      {LEVEL_ROWS.map((r) => (
        <View key={r.key} style={ui.card} testID={`level-${r.key}`}>
          <Text style={ui.h2}>{r.title}</Text>
          <Text style={ui.muted}>{r.example}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {choice(r.key, 'ask', 'Ask first')}
            {choice(r.key, 'auto', 'Fully automatic')}
          </View>
          <Text style={ui.muted} testID={`level-${r.key}-value`}>
            {s.levels[r.key] === 'ask' ? 'Asks you every time.' : 'Does it without asking (with the limits below).'}
          </Text>
        </View>
      ))}

      <Pressable
        onPress={() => update({ ...s, undo: !s.undo })}
        accessibilityRole="switch"
        accessibilityState={{ checked: s.undo }}
        aria-checked={s.undo}
        accessibilityLabel="Undo countdown"
        testID="undo-switch"
        style={[ui.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[ui.body, { fontWeight: '700' }]}>Undo countdown ({UNDO_SECONDS} seconds)</Text>
          <Text style={ui.muted}>
            In Fully automatic mode, the pill counts down {UNDO_SECONDS} seconds with an Undo button before anything is sent,
            called or deleted.{anyAuto ? '' : ' (Only used when something above is Fully automatic.)'}
          </Text>
        </View>
        <Text style={[ui.body, { fontWeight: '700', color: s.undo ? colors.ok : colors.muted }]} testID="undo-value">
          {s.undo ? 'On' : 'Off'}
        </Text>
      </Pressable>

      <View style={ui.card} testID="always-on">
        <Text style={ui.h2}>Always on, whatever you choose</Text>
        <Text style={ui.body}>• It only messages or calls people you named in your command. Anyone else: it asks you first.</Text>
        <Text style={ui.body}>• Sending to several chats, forwarding and broadcasts: it asks you first.</Text>
        <Text style={ui.body}>• Account, privacy and security settings: it asks you first.</Text>
        <Text style={ui.body}>• Payments aren’t supported yet. It refuses tasks about paying, sending money, UPI, banking or wallets, and never opens payment, UPI, bank or wallet apps.</Text>
        <Text style={ui.body}>• If a screen shows money (an amount or a price), it stops and hands the task back to you.</Text>
        <Text style={ui.body}>• It never types passwords, one-time codes, card, UPI or bank details. Password managers and authenticator apps are blocked.</Text>
        <Text style={ui.muted}>These rules are checked twice: by the app and again inside the phone part that presses buttons.</Text>
      </View>

      <View style={ui.card} testID="my-apps">
        <Text style={ui.h2}>Your extra apps</Text>
        <Text style={ui.muted}>
          Common payment, banking, password and authenticator apps are already covered. Add others here: paste the app’s Play
          Store link (Share → Copy link) or its name like com.example.bank.
        </Text>
        <TextInput
          style={ui.input}
          value={appInput}
          onChangeText={setAppInput}
          placeholder="Play Store link or app name"
          placeholderTextColor={colors.muted}
          accessibilityLabel="App to add"
          autoCapitalize="none"
          testID="app-input"
        />
        <Button title="Add as payment or banking app" secondary onPress={() => addApp('paymentApps')} disabled={!loaded} testID="add-payment-app" />
        <Button title="Block this app completely" secondary onPress={() => addApp('blockedApps')} disabled={!loaded} testID="add-blocked-app" />
        {!!appMsg && (
          <Text style={ui.body} testID="app-msg" accessibilityLiveRegion="polite">
            {appMsg}
          </Text>
        )}
        {([['paymentApps', 'Payment and banking (never opened)'], ['blockedApps', 'Blocked']] as const).map(([kind, title]) =>
          s[kind].length > 0 ? (
            <View key={kind} testID={`list-${kind}`}>
              <Text style={[ui.body, { fontWeight: '700' }]}>{title}</Text>
              {s[kind].map((p) => (
                <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[ui.body, { flex: 1 }]}>{p}</Text>
                  <Button title="Remove" secondary onPress={() => removeApp(kind, p)} testID={`remove-${p}`} />
                </View>
              ))}
            </View>
          ) : null,
        )}
      </View>

      <Link href="/activity" style={ui.link} testID="go-activity">
        Activity log (what the assistant did)
      </Link>
    </ScrollView>
  );
}
