import { useRouter } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { brand } from '../brand';
import { useSetup } from '../onboarding/SetupProvider';
import { SAMPLE_COMMANDS } from '../onboarding/samples';
import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';
import { PrefSwitch } from '../ui/PrefSwitch';
import { nextNonce, setPrefill } from '../voice/entry';

/**
 * ONB-4: first-task tutorial. Suggests three safe sample commands (U1, U6, U4). Picking
 * one finishes first-run setup and puts the command in the home screen's box, ready to
 * start. Also reachable later from Settings.
 */
export default function Tutorial() {
  const router = useRouter();
  const { ui } = useTheme();
  const setup = useSetup();

  const goHome = async (command?: string) => {
    if (setup.status !== 'done') await setup.markDone();
    // Start a fresh stack, so Back on the home screen does not return to the setup screens.
    if (router.canDismiss()) router.dismissAll();
    // Only the app itself fills the command box (not a route parameter other apps could set).
    if (command) setPrefill(command);
    router.replace(command ? { pathname: '/', params: { prefill: nextNonce() } } : '/');
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="tutorial-screen">
      <Text style={ui.h1} accessibilityRole="header">
        Try one of these first
      </Text>
      <Text style={ui.body}>
        Say or type what you want, and {brand.displayName} does it in your other apps. These three are safe to try:
        no messages are sent, and nothing is deleted or bought.
      </Text>
      {SAMPLE_COMMANDS.map((s, i) => (
        <View key={s.useCase} style={ui.card} testID={`sample-${i}`}>
          <Text style={[ui.h2, { marginTop: 0 }]}>&ldquo;{s.command}&rdquo;</Text>
          <Text style={ui.muted}>{s.whatHappens}</Text>
          <Button title="Try this" onPress={() => void goHome(s.command)} testID={`sample-${i}-try`} />
        </View>
      ))}
      <Text style={[ui.h2, { marginTop: 0 }]} accessibilityRole="header">
        How do you want to give commands?
      </Text>
      <PrefSwitch
        prefKey="voiceFirst"
        title="Voice-first home screen"
        detail="Put a big microphone button first on the home screen. Off means the text box comes first. You can change this any time in Settings → Text and display."
      />
      <Text style={ui.muted}>
        A task can be stopped at any time with the STOP button that floats on the screen while it runs.
      </Text>
      <Button title="Go to the home screen" secondary onPress={() => void goHome()} testID="tutorial-done" />
    </ScrollView>
  );
}
