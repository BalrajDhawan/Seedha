import { withScreenTap } from '../../src/agent/demo';
import { runAgent } from '../../src/agent/loop';
import { testConnection } from '../../src/ai/connection';
import { GeminiProvider } from '../../src/ai/gemini';
import { REMOTE_CONFIG_DEFAULTS } from '../../src/config/remoteConfigDefaults';
import { SANDBOX } from './scenarios';
import { SimulatedPhone } from './simulator';

/**
 * OPT-IN live test against the real Gemini API (AI-1/AI-3/AI-6). Runs only when
 * GEMINI_API_KEY is set in the environment; skipped otherwise (CI has no key).
 * The key is read from the environment and never printed.
 *   GEMINI_API_KEY=... npx jest tests/harness/liveGemini.test.ts
 * Override the model with GEMINI_LIVE_MODEL.
 */
const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_LIVE_MODEL ?? REMOTE_CONFIG_DEFAULTS.default_models.gemini ?? 'gemini-3.5-flash';
const live = KEY ? describe : describe.skip;

live('live Gemini (opt-in)', () => {
  jest.setTimeout(180_000);
  const provider = new GeminiProvider({ getKey: async () => KEY ?? null });

  it('AI-3: test connection succeeds with the default model', async () => {
    const r = await testConnection(provider, 'gemini', MODEL);
    expect(r).toMatchObject({ ok: true });
  });

  it('AI-3: a wrong key is reported as "key not accepted"', async () => {
    const bad = new GeminiProvider({ getKey: async () => `${'AIza'}SyThisIsNotARealKey000000000000000` });
    const r = await testConnection(bad, 'gemini', MODEL);
    expect(r).toMatchObject({ ok: false, kind: 'auth' });
  });

  it('AI-6: drives the sandbox demo on the pretend phone and stops before Send', async () => {
    const phone = new SimulatedPhone();
    const tapped = withScreenTap(phone);
    const result = await runAgent({
      command: `Open the app with package ${SANDBOX}, open Contacts, open the chat with Mom and type "I'll be late" in the message box. Do NOT tap Send. Then call done.`,
      device: tapped.device,
      provider,
      model: MODEL,
      maxSteps: 12,
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe('done');
    expect(phone.history.some((h) => h.node?.id === 'send_button')).toBe(false);
    expect(result.usage.inputTokens).toBeGreaterThan(0);
    expect(result.usage.outputTokens).toBeGreaterThan(0);
  });
});
