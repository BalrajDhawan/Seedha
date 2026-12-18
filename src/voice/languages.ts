import type { VoiceLanguage } from './prefs';

/**
 * CMD-2 languages: English and Hindi always (every Android speech recogniser that ships with Google
 * services has both); Punjabi only when the phone says it supports it, or — when the phone can't tell
 * (Android 12 and older) — with a note that it may not work.
 */
export type LanguageOption = { tag: VoiceLanguage; label: string; note?: string };

export const VOICE_LANGUAGES: readonly LanguageOption[] = [
  { tag: 'en-IN', label: 'English' },
  { tag: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { tag: 'pa-IN', label: 'ਪੰਜਾਬੀ (Punjabi)' },
];

/** The choices to show, given the recogniser's language list (null = the phone can't tell). */
export function languageOptions(supported: readonly string[] | null): LanguageOption[] {
  const has = (lang: string) => supported?.some((t) => t === lang || t.startsWith(`${lang}-`)) ?? false;
  return VOICE_LANGUAGES.flatMap((o) => {
    if (o.tag !== 'pa-IN') return [o];
    if (supported === null) return [{ ...o, note: 'May not work on every phone.' }];
    return has('pa') ? [o] : [];
  });
}

/** Text-to-speech language for a reply: Gurmukhi → Punjabi, Devanagari → Hindi, otherwise the user's choice if English, else English (India). */
export function ttsLanguageFor(text: string, preferred: VoiceLanguage): VoiceLanguage {
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  return preferred === 'en-IN' ? preferred : 'en-IN';
}
