import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { brand } from '../../brand';
import { parseMarkdown } from '../../legal/markdown';
import { LEGAL_TEXTS } from '../../legal/texts.generated';
import { useTheme } from '../../ui/AppearanceProvider';

/** PRIV-3: privacy policy and terms, from docs/legal/*.md (bundled by scripts/build-legal.js). */
export default function LegalPage() {
  const { ui } = useTheme();
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const key = doc === 'terms' ? 'terms' : 'privacy';
  const blocks = parseMarkdown(LEGAL_TEXTS[key], {
    APP_NAME: brand.displayName,
    CONTACT_EMAIL: brand.contactEmail || '(contact address to be added)',
  });
  const title = key === 'terms' ? 'Terms of use' : 'Privacy policy';

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID={`legal-${key}`}>
      <Stack.Screen options={{ title }} />
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'h1':
            return (
              <Text key={i} style={ui.h1} accessibilityRole="header">
                {b.text}
              </Text>
            );
          case 'h2':
            return (
              <Text key={i} style={ui.h2} accessibilityRole="header">
                {b.text}
              </Text>
            );
          case 'li':
            return (
              <Text key={i} style={ui.body}>
                {b.marker} <Inline parts={b.inline} />
              </Text>
            );
          case 'table':
            return (
              <View key={i} style={ui.card}>
                {b.rows.map((r, j) => (
                  <Text key={j} style={[ui.body, j === 0 ? { fontWeight: '700' } : null]}>
                    {r.join(' — ')}
                  </Text>
                ))}
              </View>
            );
          default:
            return (
              <Text key={i} style={ui.body}>
                <Inline parts={b.inline} />
              </Text>
            );
        }
      })}
    </ScrollView>
  );
}

function Inline({ parts }: { parts: { text: string; bold: boolean }[] }) {
  return (
    <>
      {parts.map((p, i) => (
        <Text key={i} style={p.bold ? { fontWeight: '700' } : undefined}>
          {p.text}
        </Text>
      ))}
    </>
  );
}
