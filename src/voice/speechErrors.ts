/** CMD-2: plain-English messages for the recogniser's error names (SpeechLogic.kt). */
export function speechErrorMessage(code: string): string {
  switch (code) {
    case 'NO_SPEECH':
    case 'NO_MATCH':
      return "I didn't catch that. Please try again, or type your command.";
    case 'NETWORK':
      return 'Speech recognition needs the internet on this phone right now. Please check your connection, or type your command.';
    case 'PERMISSION':
      return 'Allow the microphone first: Settings → Phone setup → Microphone.';
    case 'LANGUAGE':
      return 'This phone cannot recognise that language yet. Choose another one in Settings → Voice and quick launch, or download it in your phone\'s speech settings.';
    case 'BUSY':
      return 'Speech recognition is busy. Please try again in a moment.';
    case 'UNAVAILABLE':
      return 'This phone has no speech recognition. Please type your command.';
    case 'AUDIO':
      return 'The microphone could not be used. Is another app using it?';
    default:
      return 'Speech recognition did not work. Please try again, or type your command.';
  }
}
