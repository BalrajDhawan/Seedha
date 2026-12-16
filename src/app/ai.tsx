import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { useAiConnection } from '../ai/AiConnectionProvider';
import { keyFormatHint, PROVIDER_IDS, PROVIDERS, type KeyProviderId, type ProviderId } from '../ai/catalog';
import type { ConnectionResult } from '../ai/connection';
import { isValidModelId, modelChoices, modelFor } from '../ai/settings';
import { useRemoteConfig } from '../config/RemoteConfigProvider';
import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';

/**
 * AI connection (AI-1…AI-5): pick a provider, add a key (stored only on this phone,
 * shown masked) or continue with ChatGPT, pick a model, and test the connection.
 */
export default function AiScreen() {
  const { ui, colors } = useTheme();
  const ai = useAiConnection();
  const visible = PROVIDER_IDS.filter((id) => id !== 'chatgpt' || ai.siwcEnabled);
  const [open, setOpen] = useState<ProviderId | null>(null);
  const shown = open ?? ai.settings.provider ?? visible[0] ?? 'gemini';

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>Choose your AI</Text>
      <Text style={ui.body}>
        Tasks are done by an AI service you choose. Your phone talks to it directly. Keys are saved only on this phone, in
        encrypted storage, and are never sent to our server.
      </Text>
      {visible.map((id) => {
        const p = PROVIDERS[id];
        const inUse = ai.settings.provider === id;
        return (
          <View key={id} style={[ui.card, inUse ? { borderWidth: 2, borderColor: colors.primary } : null]} testID={`provider-${id}`}>
            <Pressable
              onPress={() => setOpen(id)}
              accessibilityRole="button"
              accessibilityState={{ expanded: shown === id }}
              testID={`open-${id}`}
            >
              <Text style={ui.h2}>
                {p.label}
                {inUse ? ' ✓ In use' : ''}
              </Text>
              <Text style={ui.muted}>{p.summary}</Text>
            </Pressable>
            {shown === id && <ProviderDetails id={id} />}
          </View>
        );
      })}
    </ScrollView>
  );
}

function ProviderDetails({ id }: { id: ProviderId }) {
  const { ui, colors } = useTheme();
  const ai = useAiConnection();
  const { config } = useRemoteConfig();
  const p = PROVIDERS[id];
  const [keyText, setKeyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ConnectionResult | null>(null);
  const [notice, setNotice] = useState('');
  const [customModel, setCustomModel] = useState('');
  const inUse = ai.settings.provider === id;
  const model = modelFor(id, ai.settings, config);
  const recommended = config.default_models[id];
  const masked = id === 'chatgpt' ? undefined : ai.status.masked[id];
  const connected = id === 'chatgpt' ? ai.status.chatgptSignedIn : !!masked;
  const hint = id === 'chatgpt' ? null : keyFormatHint(id, keyText);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Link href={`/ai-help/${id}`} style={ui.link} testID={`help-${id}`}>
        {p.usesKey ? 'How to get a key' : 'How this works'}
      </Link>

      {id === 'chatgpt' ? (
        connected ? (
          <>
            <Text style={ui.body} testID="chatgpt-state">
              Signed in to ChatGPT{ai.status.chatgptEmail ? ` as ${ai.status.chatgptEmail}` : ''}.
            </Text>
            <Button title="Sign out of ChatGPT" secondary onPress={() => void run(ai.signOutChatGpt)} disabled={busy} testID="chatgpt-sign-out" />
          </>
        ) : (
          <Button
            title={busy ? 'Waiting for ChatGPT…' : 'Continue with ChatGPT'}
            disabled={busy}
            testID="chatgpt-sign-in"
            onPress={() =>
              void run(async () => {
                setNotice('');
                const r = await ai.signInChatGpt();
                if (r.status === 'signed_in') {
                  await ai.selectProvider('chatgpt');
                  setNotice('Signed in. ChatGPT is now your AI.');
                } else setNotice(r.status === 'cancelled' ? 'Sign-in was cancelled.' : r.message);
              })
            }
          />
        )
      ) : masked ? (
        <>
          <Text style={ui.body} testID={`key-saved-${id}`}>
            Saved key: {masked}
          </Text>
          <Button title="Remove key" secondary disabled={busy} onPress={() => void run(() => ai.removeKey(id as KeyProviderId))} testID={`remove-key-${id}`} />
        </>
      ) : (
        <>
          <TextInput
            style={ui.input}
            value={keyText}
            onChangeText={setKeyText}
            placeholder={`Paste your ${p.keyLabel ?? 'key'}`}
            placeholderTextColor={colors.muted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
            accessibilityLabel={p.keyLabel ?? 'API key'}
            testID={`key-input-${id}`}
          />
          {!!hint && (
            <Text style={ui.muted} testID={`key-hint-${id}`}>
              {hint}
            </Text>
          )}
          <Button
            title="Save key"
            disabled={busy || !keyText.trim()}
            testID={`save-key-${id}`}
            onPress={() =>
              void run(async () => {
                await ai.saveKey(id as KeyProviderId, keyText);
                setKeyText('');
                if (!ai.settings.provider) await ai.selectProvider(id);
                setNotice('Key saved on this phone. Tap "Test connection" to check it.');
              })
            }
          />
        </>
      )}

      <Text style={ui.h2}>Model</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {modelChoices(id, ai.settings, config).map((m) => (
          <Pressable
            key={m}
            onPress={() => void ai.setModel(id, m)}
            accessibilityRole="radio"
            accessibilityState={{ checked: m === model }}
            aria-checked={m === model}
            testID={`model-${id}-${m}`}
            style={[ui.buttonSecondary, { paddingVertical: 8, paddingHorizontal: 12 }, m === model ? { borderWidth: 3, borderColor: colors.primary } : null]}
          >
            <Text style={ui.buttonTextSecondary}>
              {m === model ? '● ' : ''}
              {m}
              {m === recommended ? ' (recommended)' : ''}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput
          style={[ui.input, { flex: 1 }]}
          value={customModel}
          onChangeText={setCustomModel}
          placeholder="Other model name"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Other model name"
          testID={`custom-model-${id}`}
        />
        <Button
          title="Use"
          secondary
          disabled={!isValidModelId(customModel)}
          onPress={() => {
            void ai.setModel(id, customModel);
            setCustomModel('');
          }}
          testID={`custom-model-use-${id}`}
        />
      </View>

      <Button
        title={busy ? 'Testing…' : 'Test connection'}
        secondary
        disabled={busy || !connected}
        testID={`test-${id}`}
        onPress={() =>
          void run(async () => {
            setResult(null);
            setResult(await ai.test(id));
          })
        }
      />
      {result && (
        <Text style={[ui.body, { color: result.ok ? colors.ok : colors.bad }]} testID={`test-result-${id}`} accessibilityLiveRegion="polite">
          {result.ok ? '✓ ' : '✗ '}
          {result.message}
        </Text>
      )}
      {!inUse && connected && <Button title={`Use ${p.label}`} onPress={() => void ai.selectProvider(id)} testID={`use-${id}`} />}
      {!!notice && (
        <Text style={ui.body} testID={`notice-${id}`} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      )}
    </View>
  );
}
