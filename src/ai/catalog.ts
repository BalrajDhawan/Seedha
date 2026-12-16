import { brand } from '../brand';

/**
 * The AI providers a user can choose (AI-1), with their plain-English "how to get a key"
 * walkthroughs. Links point only at the providers' official sites. No screenshots: the
 * providers change their pages often, so we describe the buttons in words instead.
 */
export const PROVIDER_IDS = ['chatgpt', 'gemini', 'openai', 'anthropic'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];
export type KeyProviderId = Exclude<ProviderId, 'chatgpt'>;

export const isProviderId = (v: unknown): v is ProviderId => (PROVIDER_IDS as readonly unknown[]).includes(v);

export type HelpLink = { label: string; url: string };

export type ProviderInfo = {
  id: ProviderId;
  /** Shown on buttons and lists. */
  label: string;
  /** One line under the label. */
  summary: string;
  /** Needs an API key (false for the ChatGPT plan, which signs in instead). */
  usesKey: boolean;
  /** Expected key start, for a gentle "this doesn't look like a … key" hint (never blocks saving). */
  keyPrefix?: string;
  keyLabel?: string;
  /** Walkthrough: numbered steps. */
  steps: string[];
  links: HelpLink[];
  /** Cost / privacy notes the user should know before choosing. */
  notes: string[];
};

const app = brand.displayName;

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  chatgpt: {
    id: 'chatgpt',
    label: 'Continue with ChatGPT',
    summary: 'Use your ChatGPT Plus or Pro plan. No key needed.',
    usesKey: false,
    steps: [
      'You need a paid ChatGPT plan (Plus or Pro).',
      'Tap "Continue with ChatGPT". A secure browser page from OpenAI opens.',
      `Sign in to ChatGPT there and approve ${app}.`,
      `When the page says you are done, come back to ${app}.`,
    ],
    links: [{ label: 'ChatGPT plans (openai.com)', url: 'https://chatgpt.com/pricing' }],
    notes: [
      'Tasks use your ChatGPT plan’s usage limits (shared with your other ChatGPT apps).',
      `Your ChatGPT password is never seen by ${app}; you type it only on OpenAI’s page.`,
    ],
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    summary: 'Free key from Google AI Studio (free daily limit).',
    usesKey: true,
    keyPrefix: 'AIza',
    keyLabel: 'Gemini API key',
    steps: [
      'Open Google AI Studio (link below) and sign in with your Google account.',
      'Tap "Get API key", then "Create API key".',
      'If it asks for a project, choose "Create API key in new project".',
      'Tap the copy button next to the new key.',
      `Come back to ${app}, paste the key and tap "Save key".`,
    ],
    links: [
      { label: 'Google AI Studio – API keys', url: 'https://aistudio.google.com/app/apikey' },
      { label: 'Gemini API key help (Google)', url: 'https://ai.google.dev/gemini-api/docs/api-key' },
    ],
    notes: [
      'The free tier has a daily limit. If you hit it, wait until tomorrow or turn on billing in AI Studio.',
      'On the free tier, Google may use what you send to improve its products. Paid keys are not used that way (see Google’s terms).',
    ],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI (API key)',
    summary: 'Pay-as-you-go key from the OpenAI platform.',
    usesKey: true,
    keyPrefix: 'sk-',
    keyLabel: 'OpenAI API key',
    steps: [
      'Open the OpenAI platform (link below) and sign in or create an account.',
      'Add a little credit under Settings → Billing (API keys do not work without credit).',
      'Go to "API keys" and tap "Create new secret key".',
      'Copy the key. OpenAI shows it only once.',
      `Come back to ${app}, paste the key and tap "Save key".`,
    ],
    links: [
      { label: 'OpenAI API keys', url: 'https://platform.openai.com/api-keys' },
      { label: 'OpenAI billing', url: 'https://platform.openai.com/settings/organization/billing/overview' },
    ],
    notes: ['A ChatGPT Plus plan does not include API credit. Use "Continue with ChatGPT" for that.'],
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude (API key)',
    summary: 'Pay-as-you-go key from the Claude Console.',
    usesKey: true,
    keyPrefix: 'sk-ant-',
    keyLabel: 'Claude API key',
    steps: [
      'Open the Claude Console (link below) and sign in or create an account.',
      'Add credit under Settings → Billing.',
      'Go to Settings → API keys and tap "Create Key". Give it a name you will recognise.',
      'Copy the key. It is shown only once.',
      `Come back to ${app}, paste the key and tap "Save key".`,
    ],
    links: [
      { label: 'Claude Console – API keys', url: 'https://console.anthropic.com/settings/keys' },
      { label: 'Claude Console – billing', url: 'https://console.anthropic.com/settings/billing' },
    ],
    notes: ['A Claude.ai subscription does not include API credit.'],
  },
};

/** Soft check shown under the key box; saving is always allowed. */
export function keyFormatHint(id: KeyProviderId, key: string): string | null {
  const k = key.trim();
  if (!k) return null;
  if (/\s/.test(k)) return 'The key has spaces in it. Copy it again without spaces.';
  const p = PROVIDERS[id].keyPrefix;
  if (p && !k.startsWith(p)) return `${PROVIDERS[id].label} keys usually start with "${p}". Check that you copied the right key.`;
  return null;
}
