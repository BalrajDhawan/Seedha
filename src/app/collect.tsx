import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { analyticsBuildDisabled, flagStore, getAnalyticsQueue } from '../analytics/client';
import { switchAnalytics } from '../analytics/switch';
import { ALWAYS, NEVER, SWITCHABLE, type CollectItem } from '../analytics/whatWeCollect';
import { useAuth } from '../backend/AuthProvider';
import { loadPrivacyChoices, saveAnalyticsEnabled } from '../backend/privacyChoices';
import { getSupabase } from '../backend/supabase';
import { stopCrashReporting } from '../crash/sentry';
import { useTheme } from '../ui/AppearanceProvider';

/**
 * OSS-7 "What we collect": lists exactly what analytics and crash reports send (src/analytics/whatWeCollect.ts)
 * with ONE switch that turns both off (QUESTIONS 22). Reachable from Settings and from the consent screen
 * (also before consent is given). Off takes effect on the phone at once (src/analytics/switch.ts).
 */
export default function WhatWeCollect() {
  const { colors, ui } = useTheme();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const sb = getSupabase();
  const known = userId && flagStore.currentUser() === userId ? flagStore.current() : null;
  /** null = not known yet (loading, signed out, or no server). */
  const [on, setOn] = useState<boolean | null>(known ? known.analyticsEnabled : null);
  const [share, setShare] = useState<boolean | null>(known ? known.shareCommandText : null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!sb || !userId) return;
    let alive = true;
    loadPrivacyChoices(sb, userId).then(
      (c) => {
        if (!alive) return;
        // The phone's own unconfirmed "off" wins over the server's older answer.
        const f = flagStore.fromServer(userId, c) ?? c;
        setOn(f.analyticsEnabled);
        setShare(f.shareCommandText);
      },
      () => alive && setMsg('Could not load your choice from the server. Check your connection.'),
    );
    return () => {
      alive = false;
    };
  }, [sb, userId]);

  const toggle = async () => {
    if (!sb || !userId || on === null || busy) return;
    const next = !on;
    setBusy(true);
    setMsg('');
    try {
      const r = await switchAnalytics(next, {
        store: flagStore,
        userId,
        saveOnServer: (v) => saveAnalyticsEnabled(sb, userId, v),
        stopCrashReporting,
        clearQueue: async () => {
          await getAnalyticsQueue()?.clear();
        },
      });
      setOn(next);
      setMsg(
        next
          ? 'On. Thank you — usage numbers and crash reports help fix problems.'
          : r === 'saved'
            ? 'Off. Nothing more is sent: crash reports stopped and waiting usage numbers were deleted.'
            : 'Off on this phone: nothing more is sent. Your account will be updated when you are back online.',
      );
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="collect-screen">
      <Text style={ui.h1}>What we collect</Text>
      <Text style={ui.body}>
        This is everything the app sends about how you use it. It is anonymous usage counting: numbers and names of apps
        and AI models, never what is on your screen. One switch turns it all off; the app works the same either way.
      </Text>

      {!sb ? (
        <Text style={ui.body} testID="collect-no-server">
          This copy of the app has no server set up, so none of this is sent.
        </Text>
      ) : analyticsBuildDisabled() ? (
        <Text style={ui.body} testID="collect-build-off">
          Usage numbers and crash reports are switched off in this build of the app, so none of this is sent.
        </Text>
      ) : !userId ? (
        <Text style={ui.body} testID="collect-signed-out">
          Nothing is sent while you are signed out. After you sign in you can switch it off here.
        </Text>
      ) : on === null ? (
        <Text style={ui.muted}>Loading your choice…</Text>
      ) : (
        <Pressable
          onPress={() => void toggle()}
          disabled={busy}
          accessibilityRole="switch"
          accessibilityState={{ checked: on, disabled: busy }}
          aria-checked={on}
          accessibilityLabel="Send usage numbers and crash reports"
          testID="analytics-switch"
          style={[ui.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[ui.body, { fontWeight: '700' }]}>Send usage numbers and crash reports</Text>
            <Text style={ui.muted}>Off = nothing in the first list below is sent. Switching off takes effect at once.</Text>
          </View>
          <Text style={[ui.body, { fontWeight: '700', color: on ? colors.ok : colors.muted, minWidth: 40, textAlign: 'right' }]} testID="analytics-value">
            {on ? 'On' : 'Off'}
          </Text>
        </Pressable>
      )}
      {!!msg && (
        <Text style={ui.body} testID="analytics-msg" accessibilityLiveRegion="polite">
          {msg}
        </Text>
      )}

      <Text style={ui.h2}>Sent only while the switch is on</Text>
      {SWITCHABLE.map((item) => (
        <Item key={item.id} item={item} note={item.id === 'command_text' && share !== null ? `"Help improve" is ${share && on ? 'on' : 'off'}.` : undefined} />
      ))}
      <Text style={ui.muted}>
        Nothing is sent before you accept the consent screen. Our server also ignores usage rows from accounts that
        switched this off.
      </Text>

      <Text style={ui.h2}>Always kept (needed for your account)</Text>
      {ALWAYS.map((item) => (
        <Item key={item.id} item={item} />
      ))}
      <Text style={ui.muted}>Export or delete all of it at any time: Settings → Export my data / Delete my account.</Text>

      <Text style={ui.h2}>Never collected</Text>
      <View style={ui.card} testID="collect-never">
        {NEVER.map((n) => (
          <Text key={n} style={ui.body}>
            • {n}
          </Text>
        ))}
      </View>

      <Text style={ui.muted}>
        Test builds only: the hidden Debug screen can send a debug report with recent screen text, only when you press
        &quot;Send&quot;, and only for the developer&apos;s own account.
      </Text>
      <Link href="/legal/privacy" style={ui.link} testID="collect-privacy-link">
        Full privacy policy
      </Link>
    </ScrollView>
  );
}

function Item({ item, note }: { item: CollectItem; note?: string }) {
  const { ui } = useTheme();
  return (
    <View style={ui.card} testID={`collect-${item.id}`}>
      <Text style={[ui.body, { fontWeight: '700' }]}>{item.title}</Text>
      {item.details.map((d) => (
        <Text key={d} style={ui.body}>
          • {d}
        </Text>
      ))}
      <Text style={ui.muted}>Goes to: {item.where}</Text>
      {!!note && <Text style={ui.muted}>{note}</Text>}
    </View>
  );
}
