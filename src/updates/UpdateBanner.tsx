import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';
import { useUpdates } from './UpdatesProvider';

/** UPD-2 soft banner on the home screen: a newer installable version is recommended. "Not now" hides it until a newer one is recommended. */
export function UpdateBanner() {
  const { ui, colors } = useTheme();
  const { gate, bannerVisible, dismissBanner } = useUpdates();
  const [msg, setMsg] = useState('');
  if (!bannerVisible || gate.kind !== 'recommend') return null;
  const url = gate.downloadUrl;
  return (
    <View style={[ui.card, { borderWidth: 2, borderColor: colors.primary }]} testID="update-banner">
      <Text style={ui.body}>A newer version of the app is available. It has fixes and improvements; please install it when you can.</Text>
      <Button
        title="Download"
        onPress={() => void Linking.openURL(url).catch(() => setMsg(`Could not open the link. Open it yourself: ${url}`))}
        testID="update-banner-download"
      />
      <Button title="Not now" secondary onPress={dismissBanner} testID="update-banner-dismiss" />
      {!!msg && (
        <Text style={ui.muted} selectable>
          {msg}
        </Text>
      )}
    </View>
  );
}
