import { parseArgs, toConversation, withToolRule } from './convert';
import { classifyHttpError, ProviderError } from './errors';
import { aiRequest, clock, parseJson, parseJsonOrText, type FetchLike } from './http';
import { parseSse } from './sse';
import type { AIProvider, CompleteInput, ProviderResponse, ToolCall } from './types';

/**
 * OpenAI Responses API (`POST /v1/responses`). Used two ways:
 *  - with the user's own API key (provider id "openai"),
 *  - with a ChatGPT-plan access token (provider id "chatgpt", AI-5): `stream: true`,
 *    see src/ai/chatgpt.ts.
 * Always `store: false` (OpenAI keeps no conversation state for us); reasoning items
 * come back encrypted and are replayed on the next turn.
 */
export const OPENAI_BASE_URL = 'https://api.openai.com/v1';

type InputItem = Record<string, unknown>;
type OutputItem = {
  type: string;
  call_id?: string;
  name?: string;
  arguments?: string;
  content?: { type: string; text?: string }[];
  [k: string]: unknown;
};
export type ResponsesResult = {
  output?: OutputItem[];
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { message?: string; code?: string } | null;
  incomplete_details?: { reason?: string } | null;
  status?: string;
};

export type ResponsesOptions = {
  /** Returns the value for the Authorization: Bearer header. */
  getToken: () => Promise<string | null>;
  providerId?: string;
  stream?: boolean;
  fetchImpl?: FetchLike;
  baseUrl?: string;
  extraHeaders?: Record<string, string>;
};

export class OpenAIResponsesProvider implements AIProvider {
  readonly id: string;
  constructor(private readonly opts: ResponsesOptions) {
    this.id = opts.providerId ?? 'openai';
  }

  async complete(input: CompleteInput): Promise<ProviderResponse> {
    const token = await this.opts.getToken();
    if (!token) throw new ProviderError('auth', this.id === 'chatgpt' ? 'Not signed in to ChatGPT.' : 'No OpenAI key saved.');
    const body = buildResponsesRequest(input, { stream: !!this.opts.stream, provider: this.id });
    const started = clock();
    const { text } = await aiRequest(
      `${this.opts.baseUrl ?? OPENAI_BASE_URL}/responses`,
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
          ...(this.opts.stream ? { accept: 'text/event-stream' } : {}),
          ...this.opts.extraHeaders,
        },
        body: JSON.stringify(body),
      },
      { signal: input.signal, fetchImpl: this.opts.fetchImpl, provider: this.id },
    );
    const result = this.opts.stream ? collectStream(text) : parseJson<ResponsesResult>(text);
    return parseResponsesResult(result, clock() - started, this.id);
  }
}

export function buildResponsesRequest(input: CompleteInput, o: { stream: boolean; provider: string }): Record<string, unknown> {
  const conv = toConversation(input.messages);
  const items: InputItem[] = [];
  for (const t of conv.turns) {
    if (t.kind === 'user') items.push({ role: 'user', content: t.text });
    else if (t.kind === 'tool_result') items.push({ type: 'function_call_output', call_id: t.id, output: t.output });
    else if (t.raw?.provider === o.provider && Array.isArray(t.raw.data)) {
      // Replays reasoning + function_call items exactly as returned (store:false needs this).
      items.push(...(t.raw.data as InputItem[]));
    } else {
      if (t.text) items.push({ role: 'assistant', content: t.text });
      if (t.call) items.push({ type: 'function_call', call_id: t.call.id, name: t.call.name, arguments: JSON.stringify(t.call.args) });
    }
  }
  return {
    model: input.model,
    instructions: withToolRule(conv.system),
    input: items,
    tools: input.tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters, strict: false })),
    tool_choice: 'required',
    parallel_tool_calls: false,
    store: false,
    include: ['reasoning.encrypted_content'],
    stream: o.stream,
  };
}

/** Rebuilds the final response from a Responses SSE stream. */
export function collectStream(text: string): ResponsesResult {
  const items: OutputItem[] = [];
  let final: ResponsesResult | null = null;
  for (const ev of parseSse(text)) {
    if (ev.data === '[DONE]') continue;
    const data = parseJsonOrText(ev.data) as { type?: string; item?: OutputItem; response?: ResponsesResult; error?: unknown; message?: string; code?: string };
    if (typeof data !== 'object' || data === null) continue;
    const type = data.type ?? ev.event;
    if (type === 'response.output_item.done' && data.item) items.push(data.item);
    else if (type === 'response.completed' || type === 'response.incomplete') final = data.response ?? null;
    else if (type === 'response.failed') {
      const err = data.response?.error;
      throw classifyHttpError(400, { error: err ?? { message: 'The AI request failed.' } });
    } else if (type === 'error') {
      const err = (data.error as Record<string, unknown> | undefined) ?? { message: data.message, code: data.code };
      const code = String((err as { code?: unknown }).code ?? '');
      throw classifyHttpError(/rate|usage_limit/.test(code) ? 429 : /quota/.test(code) ? 402 : 400, { error: err });
    }
  }
  if (!final && !items.length) throw new ProviderError('unknown', 'The AI stream ended without an answer.');
  // Some servers send response.completed with an empty output; use the collected items then.
  const output = final?.output?.length ? final.output : items;
  return { ...(final ?? {}), output };
}

export function parseResponsesResult(r: ResponsesResult, latencyMs: number, provider: string): ProviderResponse {
  const output = r.output ?? [];
  const call = output.find((o) => o.type === 'function_call');
  const text = output
    .filter((o) => o.type === 'message')
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === 'output_text' && typeof c.text === 'string')
    .map((c) => c.text)
    .join('')
    .trim();
  const refusal = output.flatMap((o) => o.content ?? []).find((c) => c.type === 'refusal');
  if (!call && !text && refusal) throw new ProviderError('refused', 'The AI declined this request.');
  const toolCall: ToolCall | undefined = call ? { name: String(call.name ?? ''), args: parseArgs(call.arguments), id: call.call_id } : undefined;
  // Keep reasoning + the function call for replay; drop plain messages (rebuilt from text).
  const replay = output.filter((o) => o.type === 'reasoning' || o.type === 'function_call');
  return {
    toolCall,
    text: text || undefined,
    usage: { inputTokens: r.usage?.input_tokens ?? 0, outputTokens: r.usage?.output_tokens ?? 0 },
    latencyMs,
    raw: replay.length ? { provider, data: replay.map(stripOutputOnlyFields) } : undefined,
  };
}

/** Output items carry fields the API rejects as input (e.g. `status` on reasoning items when store=false). */
function stripOutputOnlyFields(item: OutputItem): OutputItem {
  const copy: OutputItem = { ...item };
  delete copy.status;
  if (copy.type === 'function_call') delete copy.id;
  return copy;
}
