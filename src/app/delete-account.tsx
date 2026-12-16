import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, TextInput } from 'react-native';

import { deleteMyAccount } from '../backend/account';
import { getSupabase } from '../backend/supabase';
import { Button } from '../ui/Button';
import { useTheme } from '../ui/AppearanceProvider';

/** PRIV-1: delete account + all backend data + everything on this phone. */
export default function DeleteAccount() {
  const { colors, ui } = useTheme();
  const sb = getSupabase();
  const router = useRouter();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const confirmDelete = async () => {
    if (!sb) return;
    setBusy(true);
    setError('');
    try {
      await deleteMyAccount(sb);
      router.replace('/sign-in');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="delete-screen">
      <Text style={ui.h1}>Delete my account</Text>
      <Text style={ui.body}>This permanently deletes:</Text>
      <Text style={ui.body}>• your account and sign-in{'\n'}• your consent records{'\n'}• all task history and usage numbers on our server{'\n'}• everything this app saved on this phone</Text>
      <Text style={ui.body}>It cannot be undone. Your AI provider account is separate and is not touched.</Text>
      <Text style={ui.body}>Type DELETE to confirm:</Text>
      <TextInput
        style={ui.input}
        autoCapitalize="characters"
        value={typed}
        onChangeText={setTyped}
        testID="delete-confirm-input"
        accessibilityLabel="Type DELETE to confirm"
      />
      {!!error && (
        <Text style={[ui.body, { color: colors.bad }]} accessibilityRole="alert" testID="delete-error">
          {error}
        </Text>
      )}
      <Button
        title={busy ? 'Deleting…' : 'Delete everything'}
        onPress={confirmDelete}
        disabled={busy || typed.trim() !== 'DELETE' || !sb}
        testID="delete-confirm"
      />
      <Button title="Cancel" secondary onPress={() => router.back()} />
    </ScrollView>
  );
}
