import { StyleSheet } from 'react-native';

import { brand } from '../brand';

export const colors = {
  primary: brand.primaryColor,
  text: '#1b1b1f',
  muted: '#5f6368',
  ok: '#188038',
  bad: '#d93025',
  card: '#f1f3f4',
  white: '#ffffff',
};

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  content: { padding: 20, gap: 14 },
  h1: { fontSize: 26, fontWeight: '700', color: colors.text },
  h2: { fontSize: 18, fontWeight: '600', color: colors.text, marginTop: 8 },
  body: { fontSize: 16, color: colors.text, lineHeight: 22 },
  muted: { fontSize: 14, color: colors.muted },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 14, gap: 8 },
  button: { backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  buttonSecondary: { backgroundColor: colors.card, borderRadius: 10, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  buttonTextSecondary: { color: colors.text, fontSize: 16, fontWeight: '600' },
  mono: { fontFamily: 'monospace', fontSize: 12, color: colors.text },
  input: { borderWidth: 1, borderColor: '#dadce0', borderRadius: 8, padding: 12, fontSize: 16 },
});
