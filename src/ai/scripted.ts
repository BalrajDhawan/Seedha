import type { ScreenSnapshot, NodeMatch } from '../agent/screen';
import { findNode } from '../agent/screen';
import { abortError } from '../agent/errors';
import type { AIProvider, ChatMessage, CompleteInput, ProviderResponse, ToolCall, ToolSpec } from './types';

/** Context a scripted step can look at to decide its tool call. */
export type ScriptContext = { screen: ScreenSnapshot | null; step: number; messages: ChatMessage[] };
export type ScriptStep = ToolCall | ((ctx: ScriptContext) => ToolCall);

/**
 * A fake AI that replays a fixed script (same result every run). Used by unit tests,
 * the phone simulator harness and the on-phone scripted demo. Token usage is a
 * deterministic function of the prompt size so usage tracking can be asserted.
 */
export class ScriptedProvider implements AIProvider {
  readonly id = 'scripted';
  private index = 0;
  readonly calls: { messages: ChatMessage[]; tools: ToolSpec[] }[] = [];

  constructor(
    private readonly steps: ScriptStep[],
    private readonly getScreen: () => ScreenSnapshot | null = () => null,
  ) {}

  async complete(input: CompleteInput): Promise<ProviderResponse> {
    if (input.signal?.aborted) throw abortError();
    this.calls.push({ messages: input.messages, tools: input.tools });
    const promptChars = input.messages.reduce((sum, m) => sum + m.content.length, 0);
    const step = this.steps[this.index];
    this.index += 1;
    const toolCall: ToolCall =
      step === undefined
        ? { name: 'fail', args: { reason: 'Script ran out of steps' } }
        : typeof step === 'function'
          ? step({ screen: this.getScreen(), step: this.index, messages: input.messages })
          : step;
    return {
      toolCall,
      usage: { inputTokens: Math.ceil(promptChars / 4), outputTokens: Math.ceil(JSON.stringify(toolCall).length / 4) },
      latencyMs: 0,
    };
  }
}

/** Script helper: tap the first element matching `m` on the current screen. */
export const tapWhere =
  (m: NodeMatch): ScriptStep =>
  ({ screen }) => {
    const node = screen ? findNode(screen, m) : undefined;
    return { name: 'tap', args: { index: node?.i ?? -1 } };
  };

/** Script helper: type into the first element matching `m` (defaults to the first editable). */
export const typeWhere =
  (text: string, m: NodeMatch = { flag: 'e' }): ScriptStep =>
  ({ screen }) => {
    const node = screen ? findNode(screen, m) : undefined;
    return { name: 'type_text', args: { index: node?.i ?? -1, text } };
  };

/** Script helper: request_confirmation for the first element matching `m` (its index is the target). */
export const confirmWhere =
  (action: string, m: NodeMatch): ScriptStep =>
  ({ screen }) => {
    const node = screen ? findNode(screen, m) : undefined;
    return { name: 'request_confirmation', args: { action, index: node?.i ?? -1 } };
  };
