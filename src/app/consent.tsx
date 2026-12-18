import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { brand } from '../brand';
import { useAuth } from '../backend/AuthProvider';
import { CONSENT_VERSION } from '../backend/consent';
import { Button } from '../ui/Button';
import { useTheme } from '../ui/AppearanceProvider';

/**
 * ONB-3: explains exactly what the agent sees, where it goes and what is stored.
 * Needs an explicit tap; the app cannot be used until it is accepted (see gate.ts).
 */
export default function Consent() {
  const { colors, ui } = useTheme();
  const { consent, acceptConsent, reloadConsent, signOut } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      await acceptConsent();
      router.replace('/');
    } catch {
      setError('Could not save your choice. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="consent-screen">
      <Text style={ui.h1}>Before you start</Text>
      <Text style={ui.body}>Please read this. It explains what {brand.displayName} can see and where it goes.</Text>

      <Section title="What the assistant can see">
        While a task <Bold>you</Bold> started is running, it reads the text and buttons on your screen in other apps
        (for example WhatsApp or YouTube), and taps, types and scrolls for you. Only then — never in the background
        on its own. You can press STOP at any time.
      </Section>
      <Section title="Where that goes">
        The screen text and your command are sent straight from your phone to the AI provider{' '}
        <Bold>you choose</Bold> (for example Google Gemini or OpenAI), using your own key or account. They do not go to
        our server.
      </Section>
      <Section title="What we store">
        Your account, this consent, your phone model, usage numbers (how many tasks, success or failure, how long, how
        many AI tokens, which apps were opened, which setup steps you finished), and crash reports with personal details
        removed. <Bold>Not</Bold> your screen contents, <Bold>not</Bold> your AI key, and <Bold>not</Bold> what you asked
        — unless you later switch on &quot;Help improve&quot;.{' '}
        <Link href="/collect" style={{ color: colors.primary }} testID="consent-collect-link">
          See exactly what we collect, or switch usage numbers and crash reports off
        </Link>
        .
      </Section>
      <Section title="What it will never do">
        Type passwords or one-time codes, or complete payments.
      </Section>
      <Section title="Your control">
        You can export your data or delete your account and all data at any time in Settings.
      </Section>

      <Text style={ui.muted}>
        Full details:{' '}
        <Link href="/legal/privacy" style={{ color: colors.primary }} testID="consent-privacy-link">
          Privacy policy
        </Link>{' '}
        ·{' '}
        <Link href="/legal/terms" style={{ color: colors.primary }}>
          Terms
        </Link>
        . Consent version {CONSENT_VERSION}.
      </Text>

      {consent === 'error' && (
        <View style={{ gap: 8 }}>
          <Text style={[ui.body, { color: colors.bad }]}>Could not check your earlier choice.</Text>
          <Button title="Try again" secondary onPress={() => void reloadConsent()} />
        </View>
      )}
      {!!error && (
        <Text style={[ui.body, { color: colors.bad }]} accessibilityRole="alert" testID="consent-error">
          {error}
        </Text>
      )}

      <Button title="I understand and agree" onPress={accept} disabled={busy} testID="consent-accept" />
      <Button title="Not now — sign out" secondary onPress={() => void signOut()} testID="consent-decline" />
      <Link href="/delete-account" style={[ui.muted, { color: colors.primary }]}>
        Delete my account instead
      </Link>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { ui } = useTheme();
  return (
    <View style={ui.card}>
      <Text style={ui.h2}>{title}</Text>
      <Text style={ui.body}>{children}</Text>
    </View>
  );
}

function Bold({ children }: { children: React.ReactNode }) {
  return <Text style={{ fontWeight: '700' }}>{children}</Text>;
}
