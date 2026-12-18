import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { brand } from '../brand';
import { nativeAgent } from '../native/agent';
import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';
import { languageOptions, type LanguageOption } from '../voice/languages';
import { askLabel, pinAskShortcut, syncQuickLaunch } from '../voice/launch';
import { DEFAULT_VOICE_PREFS, loadVoicePrefs, saveVoicePrefs, type SpeakReplies, type VoicePrefs } from '../voice/prefs';

export const SPEAK_OPTIONS: { key: SpeakReplies; label: string; detail: string }[] = [
  { key: 'voice', label: 'When I speak', detail: 'Replies are read aloud when you gave the command by voice (recommended).' },
  { key: 'always', label: 'Always', detail: 'Replies are read aloud for typed commands too.' },
  { key: 'never', label: 'Never', detail: 'Replies are only shown in the chat.' },
];

/**
 * Settings → Voice and quick launch (CMD-2, CMD-3, CMD-4): the language the phone listens for, read
 * replies aloud, the "Ask" notification, a home-screen shortcut and the digital-assistant setting.
 * Saved on this phone only.
 */
export default function VoiceSettings() {
  const { ui, colors } = useTheme();
  const [p, setP] = useState<VoicePrefs>(DEFAULT_VOICE_PREFS);
  const [langs, setLangs] = useState<LanguageOption[]>(languageOptions(null));
  const [msg, setMsg] = useState('');
  const [assistant, setAssistant] = useState(() => nativeAgent.isDefaultAssistant());

  useEffect(() => {
    void loadVoicePrefs(AsyncStorage).then(setP);
    void nativeAgent
      .getSpeechLanguages()
      .then((l) => setLangs(languageOptions(l)))
      .catch(() => {});
  }, []);
  // The user may come back from the phone's assistant setting: read it again.
  useFocusEffect(
    useCallback(() => {
      setAssistant(nativeAgent.isDefaultAssistant());
    }, []),
  );

  const update = (next: VoicePrefs) => {
    setP(next);
    void saveVoicePrefs(AsyncStorage, next);
  };

  const radio = (testID: string, on: boolean, label: string, onPress: () => void, a11y: string) => (
    <Pressable
      key={testID}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={a11y}
      testID={testID}
      style={[on ? ui.button : ui.buttonSecondary]}
    >
      <Text style={on ? ui.buttonText : ui.buttonTextSecondary}>{label}</Text>
    </Pressable>
  );

  const toggleNotification = () => {
    const want = !p.askNotification;
    const r = syncQuickLaunch(want);
    if (want && !r.notification) {
      return setMsg('Notifications are off for this app. Turn them on first: Settings → Phone setup → Notifications.');
    }
    setMsg(want ? `"${askLabel()}" is now in your notifications.` : 'Removed from your notifications.');
    update({ ...p, askNotification: want });
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="voice-screen">
      <View style={ui.card}>
        <Text style={ui.h2}>Speaking commands</Text>
        <Text style={ui.body}>
          Tap the microphone and speak, or hold it while you speak and let go when you are done. What you say is checked
          exactly like a typed command.
        </Text>
        <Text style={[ui.body, { fontWeight: '700' }]}>Language I speak</Text>
        {langs.map((o) =>
          radio(`voice-lang-${o.tag}`, p.language === o.tag, o.note ? `${o.label} — ${o.note}` : o.label, () => update({ ...p, language: o.tag }), `Language: ${o.label}`),
        )}
        <Text style={ui.muted} testID="voice-privacy">
          Your phone&apos;s own speech recognition turns your voice into text (on some phones that service uses the internet).{' '}
          {brand.displayName} never records, keeps or uploads your voice.
        </Text>
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>Read replies aloud</Text>
        {SPEAK_OPTIONS.map((o) =>
          radio(`voice-speak-${o.key}`, p.speakReplies === o.key, o.label, () => update({ ...p, speakReplies: o.key }), `Read replies aloud: ${o.label}`),
        )}
        <Text style={ui.muted}>{SPEAK_OPTIONS.find((o) => o.key === p.speakReplies)?.detail}</Text>
        <Text style={ui.muted}>One-time codes and amounts of money are never read aloud.</Text>
        <Button
          title="Hear an example"
          secondary
          onPress={() => nativeAgent.speak('This is how replies will sound.', p.language === 'en-IN' ? 'en-IN' : p.language)}
          testID="voice-test-tts"
        />
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>Quick launch</Text>
        <Text style={ui.body}>Long-press the app icon for &quot;Speak a command&quot; and &quot;Type a command&quot;.</Text>
        <Button
          title="Add to home screen"
          secondary
          onPress={() =>
            setMsg(pinAskShortcut() ? `Your phone will ask where to put "${askLabel()}".` : 'Your phone does not allow adding shortcuts from apps. Long-press the app icon instead.')
          }
          testID="voice-pin"
        />
        <Pressable
          onPress={toggleNotification}
          accessibilityRole="switch"
          accessibilityState={{ checked: p.askNotification }}
          aria-checked={p.askNotification}
          accessibilityLabel={`"${askLabel()}" in notifications`}
          testID="voice-ask-notification"
          style={[ui.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[ui.body, { fontWeight: '700' }]}>&quot;{askLabel()}&quot; in notifications</Text>
            <Text style={ui.muted}>A quiet notification that stays, with Speak and Type buttons.</Text>
          </View>
          <Text style={[ui.body, { fontWeight: '700', color: p.askNotification ? colors.ok : colors.muted }]} testID="voice-ask-notification-value">
            {p.askNotification ? 'On' : 'Off'}
          </Text>
        </Pressable>
        {!!msg && (
          <Text style={ui.body} testID="voice-msg" accessibilityLiveRegion="polite">
            {msg}
          </Text>
        )}
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>Long-press home</Text>
        <Text style={ui.body} testID="voice-assistant-state">
          {assistant
            ? `${brand.displayName} is your digital assistant: long-press the home button (or swipe up from a bottom corner) to speak a command.`
            : `To open ${brand.displayName} by long-pressing the home button, choose it as your "Digital assistant app" in your phone's settings.`}
        </Text>
        {!assistant && (
          <Text style={ui.muted}>
            Steps: tap the button below → Digital assistant app (or Default assist app) → {brand.displayName}. Not every phone
            allows this; it then stays with Google.
          </Text>
        )}
        <Button
          title="Open the phone's assistant setting"
          secondary
          onPress={() => {
            if (!nativeAgent.openAssistantSettings()) setMsg('This phone has no assistant setting that apps can open.');
          }}
          testID="voice-assistant-settings"
        />
      </View>
    </ScrollView>
  );
}
