/**
 * The one AI provider interface (AI-6). Every provider (Gemini, OpenAI, Anthropic,
 * ChatGPT plan, and the ScriptedProvider for tests) implements `AIProvider.complete`:
 * (messages, tools, model) → { toolCall | text, usage, latencyMs }.
 * Adding a provider = one new file that converts these shapes to its HTTP API.
 */
export type ToolCall = {
  name: string;
  args: Record<string, unknown>;
  /** Provider's id for this call (Anthropic tool_use id, OpenAI call_id). Optional; ids are generated when missing. */
  id?: string;
};

/**
 * Provider-specific data for one assistant turn (e.g. Gemini thought signatures,
 * Anthropic thinking blocks, OpenAI encrypted reasoning items). Some models reject a
 * follow-up request unless these are sent back unchanged, so the loop keeps them on
 * the assistant message. Only the provider that produced it reads it.
 */
export type ProviderRaw = { provider: string; data: unknown };

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; toolCall?: ToolCall; raw?: ProviderRaw }
  | { role: 'tool'; name: string; content: string };

export type ToolSpec = {
  name: string;
  description: string;
  /** JSON-schema object for the arguments. */
  parameters: Record<string, unknown>;
};

export type Usage = { inputTokens: number; outputTokens: number };

export type ProviderResponse = {
  toolCall?: ToolCall;
  text?: string;
  usage: Usage;
  latencyMs: number;
  /** Data to replay with the next request (see ProviderRaw). */
  raw?: ProviderRaw;
};

export type CompleteInput = {
  messages: ChatMessage[];
  tools: ToolSpec[];
  model: string;
  /** Aborted when the user presses STOP; providers must pass it to fetch() and stop waiting. */
  signal?: AbortSignal;
};

/**
 * Providers report failures by throwing ProviderError (src/ai/errors.ts, an AgentError
 * with an AI_* category: AI_AUTH, AI_QUOTA, AI_RATE_LIMIT, AI_NETWORK); anything else
 * is treated as UNKNOWN.
 */
export interface AIProvider {
  readonly id: string;
  complete(input: CompleteInput): Promise<ProviderResponse>;
}
