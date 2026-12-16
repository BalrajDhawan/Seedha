/**
 * The one AI provider interface (AI-6). M3 adds Gemini, OpenAI, Anthropic and
 * ChatGPT-plan providers behind it; M0 has only the ScriptedProvider for tests.
 */
export type ToolCall = { name: string; args: Record<string, unknown> };

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; toolCall?: ToolCall }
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
};

export type CompleteInput = {
  messages: ChatMessage[];
  tools: ToolSpec[];
  model: string;
  /** Aborted when the user presses STOP; providers must pass it to fetch() and stop waiting. */
  signal?: AbortSignal;
};

/**
 * Providers report failures by throwing AgentError with an AI_* category
 * (AI_AUTH, AI_RATE_LIMIT, AI_NETWORK); anything else is treated as UNKNOWN.
 */
export interface AIProvider {
  readonly id: string;
  complete(input: CompleteInput): Promise<ProviderResponse>;
}
