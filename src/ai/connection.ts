import { abortError } from '../agent/errors';
import { PROVIDERS, type ProviderId } from './catalog';
import { ProviderError, type ProviderErrorKind } from './errors';
import type { AIProvider, ToolSpec } from './types';

/**
 * AI-3: "Test connection". Sends one tiny tool-calling request with the chosen model and
 * explains the result in plain words. Sends no screen data and no personal data.
 */
export const TEST_TOOL: ToolSpec = {
  name: 'done',
  description: 'Finish and give a one-word summary.',
  parameters: { type: 'object', properties: { summary: { type: 'string' } }, required: ['summary'] },
};

export type ConnectionResult =
  | { ok: true; message: string; latencyMs: number }
  | { ok: false; kind: ProviderErrorKind; message: string };

export function failureMessage(kind: ProviderErrorKind, provider: ProviderId): string {
  const name = PROVIDERS[provider].label;
  switch (kind) {
    case 'auth':
      return provider === 'chatgpt'
        ? 'ChatGPT did not accept the sign-in. Sign out and continue with ChatGPT again.'
        : 'The key was not accepted. Check that you copied the whole key, or create a new key and paste it again.';
    case 'quota':
      return provider === 'gemini'
        ? 'Your Gemini account has no quota left. Wait until tomorrow, or turn on billing in Google AI Studio.'
        : `Your ${name} account has no credit left, or billing is not set up. Add credit on the provider’s website, then test again.`;
    case 'rate_limit':
      return provider === 'chatgpt'
        ? 'You have reached your ChatGPT plan’s usage limit for now. It resets after a few hours.'
        : provider === 'gemini'
          ? 'Too many requests, or the free daily limit is used up. Wait a minute (or until tomorrow) and try again.'
          : 'Too many requests right now (rate limit). Wait a minute and try again.';
    case 'network':
      return 'Could not reach the AI. Check your internet connection and try again.';
    case 'model':
      return 'This model is not available for your account. Pick another model and test again.';
    case 'server':
      return `${name} is having problems right now. Try again in a few minutes.`;
    case 'refused':
      return 'The AI refused the test message. Try another model.';
    case 'bad_request':
    case 'unknown':
      return 'Something went wrong while testing. Try again, or pick another model.';
  }
}

export async function testConnection(
  provider: AIProvider & { id: string },
  providerId: ProviderId,
  model: string,
  opts: { signal?: AbortSignal } = {},
): Promise<ConnectionResult> {
  if (!model.trim()) return { ok: false, kind: 'model', message: 'Pick a model first.' };
  try {
    if (opts.signal?.aborted) throw abortError();
    const r = await provider.complete({
      messages: [
        { role: 'system', content: 'This is a connection test.' },
        { role: 'user', content: 'Call the done tool with summary "ok".' },
      ],
      tools: [TEST_TOOL],
      model: model.trim(),
      signal: opts.signal,
    });
    const secs = (r.latencyMs / 1000).toFixed(1);
    return { ok: true, latencyMs: r.latencyMs, message: `Connected. ${PROVIDERS[providerId].label} answered in ${secs} s using ${model.trim()}.` };
  } catch (e) {
    const kind: ProviderErrorKind = e instanceof ProviderError ? e.kind : 'unknown';
    return { ok: false, kind, message: failureMessage(kind, providerId) };
  }
}
