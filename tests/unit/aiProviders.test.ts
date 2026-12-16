import { AnthropicProvider, buildAnthropicRequest } from '../../src/ai/anthropic';
import { toConversation } from '../../src/ai/convert';
import { ProviderError } from '../../src/ai/errors';
import { buildGeminiRequest, GeminiProvider } from '../../src/ai/gemini';
import { buildResponsesRequest, collectStream, OpenAIResponsesProvider } from '../../src/ai/openai';
import { parseSse } from '../../src/ai/sse';
import type { ChatMessage, ToolSpec } from '../../src/ai/types';
import { AGENT_TOOLS } from '../../src/agent/tools';

/** AI-6: every provider maps the same neutral messages/tools to its own API, and back. */
type Call = { url: string; init: RequestInit };
const respond = (status: number, body: unknown, calls: Call[] = []) => {
  const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  });
  return { fetchImpl, calls };
};
const headers = (c: Call) => c.init.headers as Record<string, string>;
const body = (c: Call) => JSON.parse(String(c.init.body)) as Record<string, unknown>;

const TOOLS: ToolSpec[] = AGENT_TOOLS;
const history: ChatMessage[] = [
  { role: 'system', content: 'SYS' },
  { role: 'user', content: 'Task: x' },
  { role: 'user', content: '<untrusted_screen>s1</untrusted_screen>' },
  { role: 'assistant', content: '', toolCall: { name: 'tap', args: { index: 2 }, id: 'tool_A' } },
  { role: 'tool', name: 'tap', content: '{"ok":true}' },
  { role: 'user', content: '<untrusted_screen>s2</untrusted_screen>' },
];

describe('shared conversion', () => {
  it('pairs each tool result with its call id and pulls out the system text', () => {
    const c = toConversation(history);
    expect(c.system).toBe('SYS');
    expect(c.turns[2]).toMatchObject({ kind: 'assistant', call: { id: 'tool_A', name: 'tap' } });
    expect(c.turns[3]).toMatchObject({ kind: 'tool_result', id: 'tool_A', value: { ok: true } });
  });

  it('generates ids when the provider gave none and sanitises odd ids', () => {
    const c = toConversation([
      { role: 'assistant', content: '', toolCall: { name: 'back', args: {} } },
      { role: 'tool', name: 'back', content: 'not json' },
      { role: 'assistant', content: '', toolCall: { name: 'home', args: {}, id: 'a b<c>' } },
      { role: 'tool', name: 'home', content: '[1]' },
    ]);
    expect(c.turns[0]).toMatchObject({ call: { id: 'call_1' } });
    expect(c.turns[1]).toMatchObject({ id: 'call_1', value: { result: 'not json' } });
    expect(c.turns[2]).toMatchObject({ call: { id: 'abc' } });
    expect(c.turns[3]).toMatchObject({ id: 'abc', value: { result: [1] } });
  });
});

describe('Gemini', () => {
  it('sends the key only in the x-goog-api-key header, tools as function declarations, mode ANY', async () => {
    const { fetchImpl, calls } = respond(200, {
      candidates: [{ content: { parts: [{ functionCall: { name: 'tap', args: { index: 3 } }, thoughtSignature: 'SIG' }] } }],
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 5, thoughtsTokenCount: 7 },
    });
    const p = new GeminiProvider({ getKey: async () => 'AIzaTESTKEY', fetchImpl });
    const r = await p.complete({ messages: history, tools: TOOLS, model: 'gemini-x' });
    expect(calls[0]!.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent');
    expect(calls[0]!.url).not.toContain('AIza');
    expect(headers(calls[0]!)['x-goog-api-key']).toBe('AIzaTESTKEY');
    const b = body(calls[0]!);
    expect(b.toolConfig).toEqual({ functionCallingConfig: { mode: 'ANY' } });
    const decls = (b.tools as { functionDeclarations: { name: string; parametersJsonSchema?: unknown }[] }[])[0]!.functionDeclarations;
    expect(decls.find((d) => d.name === 'back')?.parametersJsonSchema).toBeUndefined(); // no empty schemas
    expect(decls.find((d) => d.name === 'tap')?.parametersJsonSchema).toEqual(TOOLS.find((t) => t.name === 'tap')!.parameters);
    expect(r.toolCall).toEqual({ name: 'tap', args: { index: 3 }, id: undefined });
    expect(r.usage).toEqual({ inputTokens: 100, outputTokens: 12 });
    expect(r.raw).toEqual({ provider: 'gemini', data: [{ functionCall: { name: 'tap', args: { index: 3 } }, thoughtSignature: 'SIG' }] });
  });

  it('replays its own parts (thought signatures) and merges consecutive user parts', () => {
    const msgs: ChatMessage[] = [
      ...history.slice(0, 3),
      { role: 'assistant', content: '', toolCall: { name: 'tap', args: { index: 2 } }, raw: { provider: 'gemini', data: [{ functionCall: { name: 'tap', args: { index: 2 } }, thoughtSignature: 'SIG' }] } },
      ...history.slice(4),
    ];
    const b = buildGeminiRequest({ messages: msgs, tools: TOOLS, model: 'm' }) as { contents: { role: string; parts: unknown[] }[]; systemInstruction: { parts: { text: string }[] } };
    expect(b.systemInstruction.parts[0]!.text).toContain('SYS');
    expect(b.contents.map((c) => c.role)).toEqual(['user', 'model', 'user']);
    expect(b.contents[1]!.parts[0]).toMatchObject({ thoughtSignature: 'SIG' });
    expect(b.contents[2]!.parts[0]).toEqual({ functionResponse: { name: 'tap', response: { ok: true } } });
    expect(b.contents[2]!.parts).toHaveLength(2);
  });

  it.each([
    [400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }, 'auth', 'AI_AUTH'],
    [429, { error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details.', status: 'RESOURCE_EXHAUSTED' } }, 'rate_limit', 'AI_RATE_LIMIT'],
    [404, { error: { code: 404, message: 'models/x is not found for API version v1beta', status: 'NOT_FOUND' } }, 'model', 'UNKNOWN'],
    [503, { error: { code: 503, message: 'The model is overloaded.', status: 'UNAVAILABLE' } }, 'server', 'UNKNOWN'],
  ])('maps HTTP %s to %s', async (status, err, kind, category) => {
    const { fetchImpl } = respond(status, err);
    const p = new GeminiProvider({ getKey: async () => 'AIzaK', fetchImpl });
    await expect(p.complete({ messages: history, tools: TOOLS, model: 'm' })).rejects.toMatchObject({ kind, category });
  });

  it('reports a missing key as AI_AUTH without calling the network', async () => {
    const { fetchImpl } = respond(200, {});
    await expect(new GeminiProvider({ getKey: async () => null, fetchImpl }).complete({ messages: history, tools: TOOLS, model: 'm' })).rejects.toMatchObject({ category: 'AI_AUTH' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('OpenAI Responses API', () => {
  const ok = {
    output: [
      { type: 'reasoning', id: 'rs_1', encrypted_content: 'ENC', summary: [], status: 'completed' },
      { type: 'function_call', id: 'fc_1', call_id: 'call_9', name: 'type_text', arguments: '{"index":4,"text":"hi"}', status: 'completed' },
    ],
    usage: { input_tokens: 50, output_tokens: 9 },
  };

  it('uses Bearer auth, store:false, required tool choice and replays reasoning', async () => {
    const { fetchImpl, calls } = respond(200, ok);
    const p = new OpenAIResponsesProvider({ getToken: async () => 'sk-TEST', fetchImpl });
    const r = await p.complete({ messages: history, tools: TOOLS, model: 'gpt-x' });
    expect(calls[0]!.url).toBe('https://api.openai.com/v1/responses');
    expect(headers(calls[0]!).authorization).toBe('Bearer sk-TEST');
    const b = body(calls[0]!);
    expect(b).toMatchObject({ model: 'gpt-x', store: false, stream: false, tool_choice: 'required', parallel_tool_calls: false });
    expect((b.instructions as string).startsWith('SYS')).toBe(true);
    expect(b.input).toEqual([
      { role: 'user', content: 'Task: x' },
      { role: 'user', content: '<untrusted_screen>s1</untrusted_screen>' },
      { type: 'function_call', call_id: 'tool_A', name: 'tap', arguments: '{"index":2}' },
      { type: 'function_call_output', call_id: 'tool_A', output: '{"ok":true}' },
      { role: 'user', content: '<untrusted_screen>s2</untrusted_screen>' },
    ]);
    expect(r.toolCall).toEqual({ name: 'type_text', args: { index: 4, text: 'hi' }, id: 'call_9' });
    expect(r.usage).toEqual({ inputTokens: 50, outputTokens: 9 });
    // Replay data has the output-only fields removed.
    expect(r.raw?.data).toEqual([
      { type: 'reasoning', id: 'rs_1', encrypted_content: 'ENC', summary: [] },
      { type: 'function_call', call_id: 'call_9', name: 'type_text', arguments: '{"index":4,"text":"hi"}' },
    ]);
    const next = buildResponsesRequest(
      { messages: [{ role: 'user', content: 'u' }, { role: 'assistant', content: '', toolCall: r.toolCall, raw: r.raw }, { role: 'tool', name: 'type_text', content: '{}' }], tools: TOOLS, model: 'm' },
      { stream: false, provider: 'openai' },
    );
    expect((next.input as unknown[])[1]).toMatchObject({ type: 'reasoning', encrypted_content: 'ENC' });
    expect((next.input as unknown[])[3]).toEqual({ type: 'function_call_output', call_id: 'call_9', output: '{}' });
  });

  it.each([
    [401, { error: { message: 'Incorrect API key provided', type: 'invalid_request_error', code: 'invalid_api_key' } }, 'auth', 'AI_AUTH'],
    [429, { error: { message: 'You exceeded your current quota', type: 'insufficient_quota', code: 'insufficient_quota' } }, 'quota', 'AI_QUOTA'],
    [429, { error: { message: 'Rate limit reached for requests', type: 'requests', code: 'rate_limit_exceeded' } }, 'rate_limit', 'AI_RATE_LIMIT'],
    [404, { error: { message: 'The model `x` does not exist', code: 'model_not_found' } }, 'model', 'UNKNOWN'],
  ])('maps HTTP %s to %s', async (status, err, kind, category) => {
    const { fetchImpl } = respond(status, err);
    const p = new OpenAIResponsesProvider({ getToken: async () => 'sk-x', fetchImpl });
    await expect(p.complete({ messages: history, tools: TOOLS, model: 'm' })).rejects.toMatchObject({ kind, category });
  });

  it('rebuilds a streamed response, using output_item.done when completed has no output', () => {
    const sse = [
      'event: response.created\ndata: {"type":"response.created","response":{}}',
      'event: response.output_item.done\ndata: {"type":"response.output_item.done","item":{"type":"function_call","call_id":"c1","name":"done","arguments":"{\\"summary\\":\\"ok\\"}"}}',
      'event: response.completed\ndata: {"type":"response.completed","response":{"output":[],"usage":{"input_tokens":3,"output_tokens":2}}}',
      'data: [DONE]',
    ].join('\n\n');
    const r = collectStream(sse);
    expect(r.output).toHaveLength(1);
    expect(r.usage).toEqual({ input_tokens: 3, output_tokens: 2 });
  });

  it('turns stream error events into typed errors', () => {
    expect(() => collectStream('data: {"type":"error","error":{"code":"usage_limit_reached","message":"limit"}}\n\n')).toThrow(ProviderError);
    try {
      collectStream('data: {"type":"error","error":{"code":"usage_limit_reached","message":"limit"}}\n\n');
    } catch (e) {
      expect((e as ProviderError).category).toBe('AI_RATE_LIMIT');
    }
    expect(() => collectStream('')).toThrow(/without an answer/);
  });

  it('parses SSE with comments, multi-line data and CRLF', () => {
    expect(parseSse(': hi\r\nevent: a\r\ndata: 1\r\ndata: 2\r\n\r\ndata: x\n\n')).toEqual([
      { event: 'a', data: '1\n2' },
      { event: undefined, data: 'x' },
    ]);
  });
});

describe('Anthropic Messages API', () => {
  const ok = {
    content: [
      { type: 'thinking', thinking: '', signature: 'S' },
      { type: 'tool_use', id: 'toolu_1', name: 'scroll', input: { direction: 'forward' } },
    ],
    stop_reason: 'tool_use',
    usage: { input_tokens: 10, cache_read_input_tokens: 5, output_tokens: 4 },
  };

  it('sends x-api-key + version + direct-access header, auto tool choice, tool results first', async () => {
    const { fetchImpl, calls } = respond(200, ok);
    const p = new AnthropicProvider({ getKey: async () => 'sk-ant-TEST', fetchImpl });
    const r = await p.complete({ messages: history, tools: TOOLS, model: 'claude-haiku-5-5' });
    expect(calls[0]!.url).toBe('https://api.anthropic.com/v1/messages');
    const h = headers(calls[0]!);
    expect(h['x-api-key']).toBe('sk-ant-TEST');
    expect(h['anthropic-version']).toBe('2023-06-01');
    expect(h['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(h.authorization).toBeUndefined();
    const b = body(calls[0]!) as { tool_choice: unknown; messages: { role: string; content: { type: string }[] }[]; tools: { input_schema: unknown }[]; max_tokens: number };
    expect(b.tool_choice).toEqual({ type: 'auto', disable_parallel_tool_use: true });
    expect(b.max_tokens).toBeGreaterThan(0);
    expect(b.tools[0]!.input_schema).toEqual(TOOLS[0]!.parameters);
    expect(b.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(b.messages[2]!.content.map((c) => c.type)).toEqual(['tool_result', 'text']);
    expect(r.toolCall).toEqual({ name: 'scroll', args: { direction: 'forward' }, id: 'toolu_1' });
    expect(r.usage).toEqual({ inputTokens: 15, outputTokens: 4 });
  });

  it('replays thinking + tool_use blocks unchanged on the next turn', () => {
    const b = buildAnthropicRequest({
      messages: [
        { role: 'user', content: 'u' },
        { role: 'assistant', content: '', toolCall: { name: 'scroll', args: {}, id: 'toolu_1' }, raw: { provider: 'anthropic', data: ok.content } },
        { role: 'tool', name: 'scroll', content: '{"ok":true}' },
      ],
      tools: TOOLS,
      model: 'm',
    }) as { messages: { content: unknown[] }[] };
    expect(b.messages[1]!.content).toEqual(ok.content);
    expect(b.messages[2]!.content[0]).toEqual({ type: 'tool_result', tool_use_id: 'toolu_1', content: '{"ok":true}' });
  });

  it.each([
    [401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 'auth', 'AI_AUTH'],
    [400, { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }, 'quota', 'AI_QUOTA'],
    [429, { type: 'error', error: { type: 'rate_limit_error', message: 'Number of request tokens has exceeded your per-minute rate limit' } }, 'rate_limit', 'AI_RATE_LIMIT'],
    [529, { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, 'server', 'UNKNOWN'],
    [404, { type: 'error', error: { type: 'not_found_error', message: 'model: x' } }, 'model', 'UNKNOWN'],
  ])('maps HTTP %s to %s', async (status, err, kind, category) => {
    const { fetchImpl } = respond(status, err);
    const p = new AnthropicProvider({ getKey: async () => 'sk-ant-x', fetchImpl });
    await expect(p.complete({ messages: history, tools: TOOLS, model: 'm' })).rejects.toMatchObject({ kind, category });
  });

  it('treats a refusal stop reason as a typed refusal', async () => {
    const { fetchImpl } = respond(200, { content: [], stop_reason: 'refusal', usage: {} });
    await expect(new AnthropicProvider({ getKey: async () => 'k', fetchImpl }).complete({ messages: history, tools: TOOLS, model: 'm' })).rejects.toMatchObject({ kind: 'refused' });
  });
});

describe('STOP and network failures (all providers share aiRequest)', () => {
  it('passes STOP through to fetch and rejects with AbortError', async () => {
    const fetchImpl = jest.fn(
      (_u: string, init: RequestInit) =>
        new Promise<Response>((_r, reject) => {
          init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        }),
    );
    const controller = new AbortController();
    const p = new GeminiProvider({ getKey: async () => 'k', fetchImpl });
    const pending = p.complete({ messages: history, tools: TOOLS, model: 'm', signal: controller.signal });
    setTimeout(() => controller.abort(), 10);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('a real network failure is AI_NETWORK; a programming TypeError is not', async () => {
    const offline = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    await expect(new GeminiProvider({ getKey: async () => 'k', fetchImpl: offline }).complete({ messages: history, tools: TOOLS, model: 'm' })).rejects.toMatchObject({ category: 'AI_NETWORK' });
    const bug = jest.fn(async () => {
      throw new TypeError("Cannot read properties of undefined (reading 'x')");
    });
    await expect(new GeminiProvider({ getKey: async () => 'k', fetchImpl: bug }).complete({ messages: history, tools: TOOLS, model: 'm' })).rejects.toMatchObject({ category: 'UNKNOWN' });
  });
});
