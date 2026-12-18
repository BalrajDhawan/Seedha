import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { PROVIDERS } from '../ai/catalog';
import { brand } from '../brand';
import { useRemoteConfig } from '../config/RemoteConfigProvider';
import { formatEstimate } from '../usage/prices';
import { loadUsage, summarize, type PeriodUsage, type UsageBook } from '../usage/store';
import { useTheme } from '../ui/AppearanceProvider';

type PeriodKey = 'today' | 'week' | 'all';
const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'all', label: 'All time' },
];

/** Short provider name for this screen. */
function providerName(id: string): string {
  if (id === 'chatgpt') return 'ChatGPT plan';
  return (PROVIDERS as Record<string, { label: string } | undefined>)[id]?.label ?? id;
}

const n = (x: number) => x.toLocaleString('en-US');

/**
 * USE-2 My usage: tasks and AI tokens today / last 7 days / all time, per AI provider, with a rough estimate
 * of what the AI provider may charge the user for those tokens (price table from remote config). Counted on
 * this phone only (src/usage/store.ts). The app itself is free: nothing here is a charge, a plan or a purchase.
 */
export default function Usage() {
  const { ui, colors } = useTheme();
  const remote = useRemoteConfig();
  const [book, setBook] = useState<UsageBook | null>(null);
  const [period, setPeriod] = useState<PeriodKey>('today');

  useFocusEffect(
    useCallback(() => {
      void loadUsage(AsyncStorage).then(setBook);
    }, []),
  );

  const prices = remote.config.price_table;
  const summary = book ? summarize(book, prices) : null;
  const p: PeriodUsage | null = summary ? summary[period] : null;

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="usage-screen">
      <Text style={ui.muted}>
        Counted on this phone. Tokens are the pieces of text your AI reads and writes; the numbers come from your AI
        provider&apos;s own replies.
      </Text>

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }} accessibilityRole="tablist">
        {PERIODS.map((x) => (
          <Pressable
            key={x.key}
            onPress={() => setPeriod(x.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: period === x.key }}
            aria-selected={period === x.key}
            testID={`usage-period-${x.key}`}
            style={[ui.card, { paddingVertical: 8, borderColor: period === x.key ? colors.primary : colors.border, borderWidth: period === x.key ? 2 : 1 }]}
          >
            <Text style={[ui.body, { fontWeight: period === x.key ? '700' : '400' }]}>{x.label}</Text>
          </Pressable>
        ))}
      </View>

      {p && (
        <View style={ui.card} testID="usage-totals">
          <Text style={ui.h2}>{PERIODS.find((x) => x.key === period)?.label}</Text>
          <Text style={ui.body} testID="usage-tasks">
            Tasks: {n(p.counts.tasks)} ({n(p.counts.done)} done)
          </Text>
          <Text style={ui.body} testID="usage-tokens">
            AI tokens: {n(p.counts.inputTokens + p.counts.outputTokens)} ({n(p.counts.inputTokens)} read, {n(p.counts.outputTokens)} written)
          </Text>
        </View>
      )}

      {p && p.providers.length === 0 && (
        <Text style={ui.body} testID="usage-empty">
          No tasks yet in this period.
        </Text>
      )}

      {p?.providers.map((pr) => (
        <View key={pr.provider} style={ui.card} testID={`usage-provider-${pr.provider}`}>
          <Text style={ui.h2}>{providerName(pr.provider)}</Text>
          <Text style={ui.body}>
            {n(pr.counts.tasks)} tasks · {n(pr.counts.aiCalls)} AI calls · {n(pr.counts.inputTokens + pr.counts.outputTokens)} tokens
          </Text>
          {pr.models.map((m) => (
            <Text key={m.model} style={ui.muted}>
              {m.model}: {n(m.counts.inputTokens)} read, {n(m.counts.outputTokens)} written
            </Text>
          ))}
          <Text style={ui.body} testID={`usage-cost-${pr.provider}`}>
            Estimated AI provider cost: {formatEstimate(pr.cost)}
          </Text>
        </View>
      ))}

      <View style={ui.card} testID="usage-estimate-note">
        <Text style={ui.h2}>About the cost estimate</Text>
        <Text style={ui.body}>
          This is only a rough guess of what your AI provider (for example Google or OpenAI) may charge you for these
          tokens, using their list prices{prices.asOf ? ` (as of ${prices.asOf})` : ''}. Your provider&apos;s bill is what counts:
          free tiers, discounts and taxes are not included. The ChatGPT plan has no per-token charge.
        </Text>
        {!!prices.note && (
          <Text style={ui.muted} testID="usage-price-note">
            {prices.note}
          </Text>
        )}
        <Text style={[ui.body, { fontWeight: '700' }]}>{brand.displayName} is free and never charges you anything.</Text>
      </View>
    </ScrollView>
  );
}
