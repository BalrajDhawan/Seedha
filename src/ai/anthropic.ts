import { toConversation, withToolRule } from './convert';
import { ProviderError } from './errors';
import { aiRequest, clock, parseJson, type FetchLike } from './http';
import type { AIProvider, CompleteInput, ProviderResponse, ToolCall } from './types';

/**
 * Anthropic Claude (Messages API, `POST /v1/messages`) with the user's own API key.
 * Called directly from the phone; the key goes only in the `x-api-key` header.
 * `anthropic-dangerous-direct-browser-access` is required for calls that do not come
 * from a server (it enables CORS for the web build; harmless on Android).
 * Tool choice is "auto" (newer Claude models reject forced tool choice); the system
 * prompt tells the model to always answer with one tool call.
 */
export const ANTHROPIC_BASE_URL = 'https://api.anthropic.com/v1';
export const ANTHROPIC_VERSION = '2023-06-01';
export const ANTHROPIC_MAX_TOKENS = 4096;

type Block = { type: string; text?: string; id?: string; name?: string; input?: unknown; [k: string]: unknown };
type MessageParam = { role: 'user' | 'assistant'; content: Block[] };
type AnthropicResponse = {
  content?: Block[];
  stop_reason?: string;
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
};

export type AnthropicOptions = { getKey: () => Promise<string | null>; fetchImpl?: FetchLike; baseUrl?: string };

export class AnthropicProvider implements AIProvider {
  readonly id = 'anthropic';
  constructor(private readonly opts: AnthropicOptions) {}

  async complete(input: CompleteInput): Promise<ProviderResponse> {
    const key = await this.opts.getKey();
    if (!key) throw new ProviderError('auth', 'No Claude key saved.');
    const started = clock();
    const { text } = await aiRequest(
      `${this.opts.baseUrl ?? ANTHROPIC_BASE_URL}/messages`,
      {
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': ANTHROPIC_VERSION,
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify(buildAnthropicRequest(input)),
      },
      { signal: input.signal, fetchImpl: this.opts.fetchImpl, provider: 'anthropic' },
    );
    return parseAnthropicResponse(parseJson<AnthropicResponse>(text), clock() - started);
  }
}

export function buildAnthropicRequest(input: CompleteInput): Record<string, unknown> {
  const conv = toConversation(input.messages);
  const messages: MessageParam[] = [];
  const push = (role: MessageParam['role'], blocks: Block[]) => {
    const last = messages[messages.length - 1];
    if (last && last.role === role) last.content.push(...blocks);
    else messages.push({ role, content: blocks });
  };
  for (const t of conv.turns) {
    if (t.kind === 'user') push('user', [{ type: 'text', text: t.text }]);
    else if (t.kind === 'tool_result') push('user', [{ type: 'tool_result', tool_use_id: t.id, content: t.output }]);
    else if (t.raw?.provider === 'anthropic' && Array.isArray(t.raw.data)) push('assistant', t.raw.data as Block[]);
    else {
      const blocks: Block[] = [];
      if (t.text) blocks.push({ type: 'text', text: t.text });
      if (t.call) blocks.push({ type: 'tool_use', id: t.call.id, name: t.call.name, input: t.call.args });
      if (blocks.length) push('assistant', blocks);
    }
  }
  // Tool results must come first in a user turn, before any text.
  for (const m of messages) {
    if (m.role === 'user') m.content.sort((a, b) => Number(b.type === 'tool_result') - Number(a.type === 'tool_result'));
  }
  return {
    model: input.model,
    max_tokens: ANTHROPIC_MAX_TOKENS,
    system: withToolRule(conv.system),
    messages,
    tools: input.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
    tool_choice: { type: 'auto', disable_parallel_tool_use: true },
  };
}

export function parseAnthropicResponse(r: AnthropicResponse, latencyMs: number): ProviderResponse {
  const content = r.content ?? [];
  if (r.stop_reason === 'refusal') throw new ProviderError('refused', 'Claude declined this request.');
  const use = content.find((b) => b.type === 'tool_use');
  const text = content
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('')
    .trim();
  const args = use?.input && typeof use.input === 'object' && !Array.isArray(use.input) ? (use.input as Record<string, unknown>) : {};
  const toolCall: ToolCall | undefined = use ? { name: String(use.name ?? ''), args, id: use.id } : undefined;
  const u = r.usage ?? {};
  return {
    toolCall,
    text: text || undefined,
    usage: {
      inputTokens: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
      outputTokens: u.output_tokens ?? 0,
    },
    latencyMs,
    raw: content.length ? { provider: 'anthropic', data: content } : undefined,
  };
}
