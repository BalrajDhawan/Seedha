import { hasParameters, toConversation, withToolRule } from './convert';
import { ProviderError } from './errors';
import { aiRequest, clock, parseJson, type FetchLike } from './http';
import type { AIProvider, CompleteInput, ProviderResponse, ToolCall } from './types';

/**
 * Google Gemini (generateContent, v1beta) with the user's own API key (AI-1, AI-2).
 * Called directly from the phone. The key goes only in the `x-goog-api-key` header to
 * generativelanguage.googleapis.com — never in the URL (URLs end up in logs).
 */
export const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

type Part = {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { name: string; args?: Record<string, unknown>; id?: string };
  functionResponse?: { name: string; response: Record<string, unknown>; id?: string };
};
type Content = { role: 'user' | 'model'; parts: Part[] };
type GeminiResponse = {
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
};

export type GeminiOptions = { getKey: () => Promise<string | null>; fetchImpl?: FetchLike; baseUrl?: string };

export class GeminiProvider implements AIProvider {
  readonly id = 'gemini';
  constructor(private readonly opts: GeminiOptions) {}

  async complete(input: CompleteInput): Promise<ProviderResponse> {
    const key = await this.opts.getKey();
    if (!key) throw new ProviderError('auth', 'No Gemini key saved.');
    const body = buildGeminiRequest(input);
    const started = clock();
    const url = `${this.opts.baseUrl ?? GEMINI_BASE_URL}/models/${encodeURIComponent(input.model)}:generateContent`;
    const { text } = await aiRequest(
      url,
      { headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) },
      { signal: input.signal, fetchImpl: this.opts.fetchImpl, provider: 'gemini' },
    );
    return parseGeminiResponse(parseJson<GeminiResponse>(text), clock() - started);
  }
}

export function buildGeminiRequest(input: CompleteInput): Record<string, unknown> {
  const conv = toConversation(input.messages);
  const contents: Content[] = [];
  const push = (role: Content['role'], parts: Part[]) => {
    const last = contents[contents.length - 1];
    // Gemini prefers alternating turns: merge consecutive same-role parts.
    if (last && last.role === role) last.parts.push(...parts);
    else contents.push({ role, parts });
  };
  for (const t of conv.turns) {
    if (t.kind === 'user') push('user', [{ text: t.text }]);
    else if (t.kind === 'tool_result') push('user', [{ functionResponse: { name: t.name, response: t.value } }]);
    else if (t.raw?.provider === 'gemini' && Array.isArray(t.raw.data)) {
      // Replay the model's own parts unchanged: Gemini 3 rejects function calls whose
      // thought signature is missing.
      push('model', t.raw.data as Part[]);
    } else {
      const parts: Part[] = [];
      if (t.text) parts.push({ text: t.text });
      if (t.call) parts.push({ functionCall: { name: t.call.name, args: t.call.args } });
      if (parts.length) push('model', parts);
    }
  }
  return {
    systemInstruction: { parts: [{ text: withToolRule(conv.system) }] },
    contents,
    tools: [
      {
        functionDeclarations: input.tools.map((t) =>
          hasParameters(t)
            ? { name: t.name, description: t.description, parametersJsonSchema: t.parameters }
            : { name: t.name, description: t.description },
        ),
      },
    ],
    toolConfig: { functionCallingConfig: { mode: 'ANY' } },
  };
}

export function parseGeminiResponse(r: GeminiResponse, latencyMs: number): ProviderResponse {
  const usage = {
    inputTokens: r.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: (r.usageMetadata?.candidatesTokenCount ?? 0) + (r.usageMetadata?.thoughtsTokenCount ?? 0),
  };
  if (r.promptFeedback?.blockReason) throw new ProviderError('refused', `Gemini blocked the request (${r.promptFeedback.blockReason}).`);
  const parts = r.candidates?.[0]?.content?.parts ?? [];
  const call = parts.find((p) => p.functionCall)?.functionCall;
  const text = parts
    .filter((p) => typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim();
  const toolCall: ToolCall | undefined = call ? { name: call.name, args: call.args ?? {}, id: call.id } : undefined;
  return {
    toolCall,
    text: text || undefined,
    usage,
    latencyMs,
    raw: parts.length ? { provider: 'gemini', data: parts } : undefined,
  };
}
