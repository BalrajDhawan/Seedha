/**
 * Voice settings (CMD-2, CMD-3, CMD-4), saved on this phone only (AsyncStorage `prefs.voice.v1`,
 * wiped with the account). Settings → Voice and quick launch.
 *  - language: what the phone's speech recogniser listens for (English, Hindi, Punjabi);
 *  - speakReplies: read replies aloud — "when I speak" (default: on for spoken commands, off for
 *    typed ones, CMD-3), "always", or "never";
 *  - askNotification: the "Ask <app>" notification (CMD-4), off until the user turns it on.
 */
export const VOICE_PREFS_KEY = 'prefs.voice.v1';

export type VoiceLanguage = 'en-IN' | 'hi-IN' | 'pa-IN';
export type SpeakReplies = 'voice' | 'always' | 'never';
export type VoicePrefs = { language: VoiceLanguage; speakReplies: SpeakReplies; askNotification: boolean };

export const DEFAULT_VOICE_PREFS: VoicePrefs = { language: 'en-IN', speakReplies: 'voice', askNotification: false };

const LANGS: readonly VoiceLanguage[] = ['en-IN', 'hi-IN', 'pa-IN'];
const SPEAK: readonly SpeakReplies[] = ['voice', 'always', 'never'];

export function parseVoicePrefs(raw: string | null): VoicePrefs {
  if (!raw) return DEFAULT_VOICE_PREFS;
  try {
    const o = JSON.parse(raw) as Partial<Record<keyof VoicePrefs, unknown>>;
    return {
      language: LANGS.includes(o.language as VoiceLanguage) ? (o.language as VoiceLanguage) : DEFAULT_VOICE_PREFS.language,
      speakReplies: SPEAK.includes(o.speakReplies as SpeakReplies) ? (o.speakReplies as SpeakReplies) : DEFAULT_VOICE_PREFS.speakReplies,
      askNotification: typeof o.askNotification === 'boolean' ? o.askNotification : DEFAULT_VOICE_PREFS.askNotification,
    };
  } catch {
    return DEFAULT_VOICE_PREFS;
  }
}

type Store = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };

export async function loadVoicePrefs(store: Store): Promise<VoicePrefs> {
  try {
    return parseVoicePrefs(await store.getItem(VOICE_PREFS_KEY));
  } catch {
    return DEFAULT_VOICE_PREFS;
  }
}

export async function saveVoicePrefs(store: Store, p: VoicePrefs): Promise<VoicePrefs> {
  const clean = parseVoicePrefs(JSON.stringify(p));
  await store.setItem(VOICE_PREFS_KEY, JSON.stringify(clean));
  return clean;
}

/** How the user gave the command (or the answer): typed or spoken. */
export type InputVia = 'text' | 'voice';

/** CMD-3: read this reply aloud? On by default when the command was spoken. */
export function shouldSpeak(prefs: Pick<VoicePrefs, 'speakReplies'>, via: InputVia): boolean {
  if (prefs.speakReplies === 'always') return true;
  if (prefs.speakReplies === 'never') return false;
  return via === 'voice';
}
