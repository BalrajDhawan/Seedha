import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, ScrollView, Text, View } from 'react-native';

import { isProviderId, PROVIDERS } from '../../ai/catalog';
import { useTheme } from '../../ui/AppearanceProvider';
import { Button } from '../../ui/Button';

/** AI-1: "How to get a key" walkthrough for one provider — numbered steps and official links. */
export default function AiHelp() {
  const { ui } = useTheme();
  const { provider } = useLocalSearchParams<{ provider: string }>();
  const p = PROVIDERS[isProviderId(provider) ? provider : 'gemini'];
  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID={`ai-help-${p.id}`}>
      <Stack.Screen options={{ title: p.usesKey ? `Get a ${p.label} key` : p.label }} />
      <View style={ui.card}>
        {p.steps.map((s, i) => (
          <Text key={i} style={ui.body}>
            {i + 1}. {s}
          </Text>
        ))}
      </View>
      {p.notes.length > 0 && (
        <View style={ui.card}>
          <Text style={ui.h2}>Good to know</Text>
          {p.notes.map((n, i) => (
            <Text key={i} style={ui.body}>
              • {n}
            </Text>
          ))}
        </View>
      )}
      {p.links.map((l) => (
        <Button key={l.url} title={l.label} secondary onPress={() => void Linking.openURL(l.url)} accessibilityHint={l.url} testID={`help-link-${l.url}`} />
      ))}
      <Text style={ui.muted}>Never share your key with anyone. If you think someone saw it, delete it on the provider’s website and make a new one.</Text>
    </ScrollView>
  );
}
