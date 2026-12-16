import { Pressable, Text } from 'react-native';

import { ui } from './theme';

type Props = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  testID?: string;
};

export function Button({ title, onPress, disabled, secondary, testID }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      style={({ pressed }) => [secondary ? ui.buttonSecondary : ui.button, { opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}
    >
      <Text style={secondary ? ui.buttonTextSecondary : ui.buttonText}>{title}</Text>
    </Pressable>
  );
}
