/**
 * ONB-4: three safe first commands, one each from PRD use cases U1, U6 and U4.
 * Safe means: no message is sent or posted, no call is made, nothing is deleted or bought (tests check the wording).
 */
export type SampleCommand = {
  /** PRD use case it comes from. */
  useCase: 'U1' | 'U6' | 'U4';
  command: string;
  /** What will happen, in plain words. */
  whatHappens: string;
};

export const SAMPLE_COMMANDS: readonly SampleCommand[] = [
  {
    useCase: 'U1',
    command: 'Play a guided meditation video on YouTube',
    whatHappens: 'Opens YouTube, searches, and starts a matching video.',
  },
  {
    useCase: 'U6',
    command: 'Set an alarm for 6:30 am',
    whatHappens: 'Opens your Clock app with the alarm filled in.',
  },
  {
    useCase: 'U4',
    command: "What's in my email?",
    whatHappens: 'Opens Gmail and tells you what is in your inbox. It only reads; it does not reply or delete.',
  },
];
