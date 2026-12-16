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

export interface AIProvider {
  readonly id: string;
  complete(input: { messages: ChatMessage[]; tools: ToolSpec[]; model: string }): Promise<ProviderResponse>;
}
