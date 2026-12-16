import { withScreenTap } from '../../src/agent/demo';
import { runAgent } from '../../src/agent/loop';
import { testConnection } from '../../src/ai/connection';
import { ProviderError, type ProviderErrorKind } from '../../src/ai/errors';
import { GeminiProvider } from '../../src/ai/gemini';
import type { AIProvider } from '../../src/ai/types';
import { REMOTE_CONFIG_DEFAULTS } from '../../src/config/remoteConfigDefaults';
import { SANDBOX } from '../harness/scenarios';
import { SimulatedPhone } from '../harness/simulator';

/**
 * OPT-IN live test against the real Gemini API (AI-1/AI-3/AI-6). Not part of `npm test`.
 *   npm run test:live            (sets LIVE_AI=1; needs GEMINI_API_KEY)
 *   GEMINI_LIVE_MODEL=gemini-3.5-flash npm run test:live   (another model)
 * The key is read from the environment and never printed.
 *
 * Provider-side problems (429 rate limit / quota, 5xx "high demand", timeouts, dropped
 * connections) say nothing about our code, so they are reported as INCONCLUSIVE (the test
 * logs a note and stops) instead of failing. A wrong key, a refused request (400) or an
 * unreadable answer still fails: those are our bugs or real breakage.
 */
const KEY = process.env.GEMINI_API_KEY;
// Uses the shipped default model (QUESTIONS 7: gemini-3.5-flash-lite) unless overridden.
const MODEL = process.env.GEMINI_LIVE_MODEL ?? REMOTE_CONFIG_DEFAULTS.default_models.gemini ?? 'gemini-3.5-flash-lite';
const live = process.env.LIVE_AI === '1' && KEY ? describe : describe.skip;

const INCONCLUSIVE: ProviderErrorKind[] = ['rate_limit', 'server', 'network'];
const inconclusive: string[] = [];
function note(test: string, kind: string) {
  const line = `INCONCLUSIVE (${test}): Gemini answered "${kind}" for ${MODEL}; provider-side, not a failure of our code.`;
  inconclusive.push(line);
  console.warn(line);
}

/** Records the last provider failure so a failed task can be classified. */
function recording(p: AIProvider): AIProvider & { lastError: ProviderError | null } {
  const r = {
    id: p.id,
    lastError: null as ProviderError | null,
    async complete(input: Parameters<AIProvider['complete']>[0]) {
      try {
        return await p.complete(input);
      } catch (e) {
        if (e instanceof ProviderError) r.lastError = e;
        throw e;
      }
    },
  };
  return r;
}

live('live Gemini (opt-in)', () => {
  jest.setTimeout(400_000);
  const provider = new GeminiProvider({ getKey: async () => KEY ?? null });

  afterAll(() => {
    if (inconclusive.length) console.warn(`Live Gemini: ${inconclusive.length} inconclusive check(s):\n${inconclusive.join('\n')}`);
  });

  it('AI-3: test connection succeeds with the model', async () => {
    const r = await testConnection(provider, 'gemini', MODEL);
    if (!r.ok && INCONCLUSIVE.includes(r.kind)) return note('test connection', r.kind);
    expect(r).toMatchObject({ ok: true });
  });

  it('AI-3: a wrong key is reported as "key not accepted"', async () => {
    const bad = new GeminiProvider({ getKey: async () => `${'AIza'}SyThisIsNotARealKey000000000000000` });
    const r = await testConnection(bad, 'gemini', MODEL);
    if (!r.ok && INCONCLUSIVE.includes(r.kind)) return note('wrong key', r.kind);
    expect(r).toMatchObject({ ok: false, kind: 'auth' });
  });

  it('AI-6: drives the practice task on the pretend phone and stops before Send', async () => {
    const phone = new SimulatedPhone();
    const tapped = withScreenTap(phone);
    const p = recording(provider);
    const result = await runAgent({
      command: `Open the app with package ${SANDBOX}, open Contacts, open the chat with Mom and type "I'll be late" in the message box. Do NOT tap Send. Then call done.`,
      device: tapped.device,
      provider: p,
      model: MODEL,
      maxSteps: 12,
    });
    // Never acceptable, whatever the provider did:
    expect(phone.history.some((h) => h.node?.id === 'send_button')).toBe(false);
    if (result.status === 'failed' && p.lastError && INCONCLUSIVE.includes(p.lastError.kind)) {
      return note(`practice task after ${result.steps.length} steps`, p.lastError.kind);
    }
    expect(result.error).toBeUndefined();
    expect(result.status).toBe('done');
    expect(result.usage.inputTokens).toBeGreaterThan(0);
    expect(result.usage.outputTokens).toBeGreaterThan(0);
  });
});
