import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { clearHistory, HISTORY_MAX, loadHistory, type HistoryItem } from '../agent/history';
import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';

const STATUS: Record<string, string> = { done: 'Done', failed: 'Could not finish', cancelled: 'Stopped', needs_user: 'Asked you' };

/**
 * SAFE-6 activity log: every action the assistant took in the last 50 tasks, newest first. Kept
 * only on this phone (never uploaded); cleared here or with "Delete my account".
 */
export default function Activity() {
  const { ui } = useTheme();
  const [items, setItems] = useState<HistoryItem[] | null>(null);

  useEffect(() => {
    void loadHistory(AsyncStorage).then(setItems);
  }, []);

  const onClear = async () => {
    await clearHistory(AsyncStorage);
    setItems([]);
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="activity-screen">
      <Text style={ui.muted}>
        Everything the assistant did in your last {HISTORY_MAX} tasks. Kept only on this phone — never sent anywhere.
      </Text>
      {items !== null && items.length === 0 && (
        <Text style={ui.body} testID="activity-empty">
          Nothing yet. Tasks you run will show up here.
        </Text>
      )}
      {(items ?? []).map((h) => (
        <View key={h.id} style={ui.card} testID="activity-task">
          <Text style={ui.h2}>{h.command}</Text>
          <Text style={ui.muted}>
            {new Date(h.at).toLocaleString()} · {STATUS[h.status] ?? h.status} · {h.steps} steps
          </Text>
          {(h.actions ?? []).map((a) => (
            <Text key={a.step} style={ui.body} testID="activity-action">
              {a.step}. {a.text}
            </Text>
          ))}
          <Text style={ui.body}>Result: {h.summary}</Text>
        </View>
      ))}
      {!!items?.length && <Button title="Clear activity log" secondary onPress={() => void onClear()} testID="activity-clear" />}
    </ScrollView>
  );
}
