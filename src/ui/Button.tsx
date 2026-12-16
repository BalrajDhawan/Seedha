import { Pressable, Text } from 'react-native';

import { useTheme } from './AppearanceProvider';

type Props = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  testID?: string;
  accessibilityHint?: string;
};

export function Button({ title, onPress, disabled, secondary, testID, accessibilityHint }: Props) {
  const { ui } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      style={({ pressed }) => [secondary ? ui.buttonSecondary : ui.button, { opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}
    >
      <Text style={secondary ? ui.buttonTextSecondary : ui.buttonText}>{title}</Text>
    </Pressable>
  );
}
