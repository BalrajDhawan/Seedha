import type { ChatMessage, ProviderRaw, ToolCall, ToolSpec } from './types';

/**
 * Shared conversion helpers (AI-6). Our neutral message list becomes a list of "turns"
 * every provider can map 1:1 to its own format:
 *  - system text is pulled out (all providers take it separately),
 *  - each assistant tool call gets a stable id, and the tool result that follows it
 *    carries the same id (OpenAI call_id / Anthropic tool_use_id need them),
 *  - tool results are parsed back to JSON objects where possible (Gemini wants objects).
 */
export type Turn =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string; call?: ToolCall & { id: string }; raw?: ProviderRaw }
  | { kind: 'tool_result'; id: string; name: string; output: string; value: Record<string, unknown> };

export type Conversation = { system: string; turns: Turn[] };

export function toConversation(messages: ChatMessage[]): Conversation {
  const system: string[] = [];
  const turns: Turn[] = [];
  let pending: { id: string; name: string } | null = null;
  let n = 0;
  for (const m of messages) {
    switch (m.role) {
      case 'system':
        system.push(m.content);
        break;
      case 'user':
        turns.push({ kind: 'user', text: m.content });
        break;
      case 'assistant': {
        if (m.toolCall) {
          n += 1;
          const id = sanitizeId(m.toolCall.id) ?? `call_${n}`;
          turns.push({ kind: 'assistant', text: m.content, call: { ...m.toolCall, id }, raw: m.raw });
          pending = { id, name: m.toolCall.name };
        } else {
          turns.push({ kind: 'assistant', text: m.content, raw: m.raw });
        }
        break;
      }
      case 'tool': {
        n += pending ? 0 : 1;
        const id = pending?.id ?? `call_${n}`;
        turns.push({ kind: 'tool_result', id, name: m.name, output: m.content, value: toObject(m.content) });
        pending = null;
        break;
      }
    }
  }
  return { system: system.join('\n\n'), turns };
}

/** Provider ids are echoed back; keep them to a safe character set and length. */
function sanitizeId(id: string | undefined): string | undefined {
  if (!id) return undefined;
  const clean = id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  return clean || undefined;
}

function toObject(content: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(content);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
    return { result: v };
  } catch {
    return { result: content };
  }
}

/** True when the tool's JSON schema has at least one property. */
export function hasParameters(t: ToolSpec): boolean {
  const props = (t.parameters as { properties?: Record<string, unknown> }).properties;
  return !!props && Object.keys(props).length > 0;
}

/** Parses tool-call arguments that arrive as a JSON string (OpenAI). Bad JSON → empty args. */
export function parseArgs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Instruction every provider appends so the model always answers with exactly one tool call. */
export const ONE_TOOL_RULE = 'Always answer by calling exactly one of the provided tools.';

export const withToolRule = (system: string): string => (system ? `${system}\n\n${ONE_TOOL_RULE}` : ONE_TOOL_RULE);
