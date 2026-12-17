import { nativeAgent } from '../native/agent';
import { ttsLanguageFor } from './languages';
import { shouldSpeak, type InputVia, type VoicePrefs } from './prefs';
import { speakableText } from './speakable';

/**
 * CMD-3: reads a reply aloud when the setting says so (on by default for spoken commands). Only
 * `speakableText` is spoken: never codes or money amounts. Returns what was spoken ('' if nothing).
 */
export function speakReply(text: string, via: InputVia, prefs: VoicePrefs): string {
  if (!shouldSpeak(prefs, via)) return '';
  const spoken = speakableText(text);
  if (!spoken) return '';
  nativeAgent.speak(spoken, ttsLanguageFor(spoken, prefs.language));
  return spoken;
}
