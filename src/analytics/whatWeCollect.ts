/**
 * OSS-7: the exact list shown on the "What we collect" screen. Kept as data next to the row builders
 * (src/analytics/events.ts) so a unit test can prove that every column the app sends is listed here
 * (tests/unit/openSource.test.ts, "What we collect lists every column"). Must match docs/architecture/analytics.md and the privacy policy.
 */
export type CollectItem = {
  id: string;
  title: string;
  /** Plain-English list of what is in it. */
  details: string[];
  /** The server table it goes to (or the outside service). */
  where: string;
  /** Database columns this item covers (checked against the real rows by the test). */
  columns?: string[];
};

/** Sent only while the switch is on (and the user accepted the consent screen). */
export const SWITCHABLE: CollectItem[] = [
  {
    id: 'tasks',
    title: 'Usage numbers for each task',
    details: [
      'when it started and finished, and how long it took',
      'the result: done, failed (with the kind of failure, e.g. "no internet") or stopped',
      'the number of steps and AI tokens (the AI provider\'s own count)',
      'which AI provider and model, and which quick action was used first',
      'which apps were opened, as Android package names (e.g. com.whatsapp), at most 20',
      'the app version and the assistant-instructions version',
    ],
    where: 'our server (table "tasks")',
    columns: [
      'id', 'user_id', 'started_at', 'finished_at', 'status', 'failure_category', 'steps', 'duration_ms', 'input_tokens',
      'output_tokens', 'provider', 'model', 'quick_action', 'app_packages', 'app_version', 'prompt_version',
    ],
  },
  {
    id: 'ai_calls',
    title: 'Each request to your AI',
    details: ['AI provider and model', 'number of tokens in and out', 'how long the answer took'],
    where: 'our server (table "ai_calls")',
    columns: ['id', 'task_id', 'user_id', 'created_at', 'provider', 'model', 'input_tokens', 'output_tokens', 'latency_ms'],
  },
  {
    id: 'setup',
    title: 'Setup steps',
    details: ['the first time you finish each phone-setup step (e.g. "Accessibility switched on", "AI connected"), and when'],
    where: 'our server (table "setup_events")',
    columns: ['user_id', 'step', 'created_at'],
  },
  {
    id: 'crash',
    title: 'Crash reports',
    details: [
      'the type of error and the place in our code where it happened',
      'app version, phone model and Android version',
      'cleaned on your phone first: names, numbers, quoted text, addresses, keys and money are removed; no screenshot',
      'only in builds where crash reporting is set up',
    ],
    where: 'Sentry (our crash-reporting service)',
  },
  {
    id: 'command_text',
    title: 'Your command text — only if you also switch on "Help improve"',
    details: [
      'off unless you switch it on in Settings → Privacy',
      'names and message words are kept; numbers, e-mail and payment addresses are removed',
      'commands about passwords, PINs, codes or payments are never sent',
    ],
    where: 'our server (column "command_text" of "tasks")',
    columns: ['command_text'],
  },
];

/** Needed for the app to work; not affected by the switch (delete them with "Delete my account"). */
export const ALWAYS: CollectItem[] = [
  { id: 'account', title: 'Your account', details: ['e-mail address and sign-in method (and your Google name and picture if you use Google)'], where: 'our server (sign-in)' },
  { id: 'consents', title: 'Your choices', details: ['what you agreed to and switched on or off, with the date'], where: 'our server (table "consents")' },
  {
    id: 'device',
    title: 'This phone',
    details: ['a random install id, the platform (Android), phone maker and model, Android version, app version, and when the app was last opened'],
    columns: ['user_id', 'install_id', 'platform', 'os_version', 'model', 'manufacturer', 'app_version', 'last_seen_at'],
    where: 'our server (table "devices")',
  },
];

/** Never collected, whatever the switches say. */
export const NEVER: string[] = [
  'what is on your screen',
  'your AI key',
  'passwords, one-time codes, PINs or payment details',
  'your voice (speech is turned into text by your phone)',
  'your contacts, location, photos or files',
  'the names of people you contact or your messages — except inside command text you chose to share with "Help improve"',
];
