import type { HistoryItem } from '../agent/history';
import { MAX_CLARIFICATIONS, type Clarification, type DoneAction } from '../agent/loop';

/**
 * The chat on the home screen (CMD-1) and clarifying questions (CMD-5). Pure, unit-tested.
 *
 * The chat is the on-phone task history (src/agent/history.ts; command, status, short result —
 * never screen contents), shown oldest first as "you" / "assistant" bubbles. When the newest task
 * ended with a question (ask_user, status `needs_user`), the next message the user types or speaks
 * is the ANSWER: the same task runs again with the first command plus every question and answer so
 * far (runAgent `clarifications`). The answer goes through every check a command does (payment
 * refusal, named recipients, …). "New task instead" or a question older than 30 minutes makes the
 * next message a new command.
 */
export const QUESTION_TTL_MS = 30 * 60_000;
export const CHAT_SHOWN = 20;

/** One task in the chat: what the user said (typed or spoken, or an answer) and the assistant's reply. */
export type ChatTurn = {
  id: string;
  user: { text: string; via: 'text' | 'voice'; answer: boolean };
  agent: { text: string; status: HistoryItem['status']; question: boolean };
};

/** History (newest first, as stored) → chat turns, oldest first, the last CHAT_SHOWN tasks. */
export function chatTurns(history: readonly HistoryItem[]): ChatTurn[] {
  return history
    .slice(0, CHAT_SHOWN)
    .reverse()
    .map((h) => ({
      id: h.id,
      user: { text: h.command, via: h.via ?? 'text', answer: !!h.answerTo },
      agent: { text: h.summary, status: h.status, question: h.status === 'needs_user' },
    }));
}

/** The question waiting for an answer, if the newest task asked one recently. */
export function pendingQuestion(history: readonly HistoryItem[], now: number, dismissedId?: string | null): HistoryItem | null {
  const h = history[0];
  if (!h || h.status !== 'needs_user' || h.id === dismissedId) return null;
  if (now - h.at > QUESTION_TTL_MS) return null;
  return h;
}

export type PlannedRun = {
  /** The task's first command (what the agent is doing). */
  command: string;
  clarifications: Clarification[];
  /** Sends / calls / deletes already done in this task before the question (never repeated). */
  alreadyDone: DoneAction[];
  /** Saved with the result so a later answer can continue it. */
  task: { command: string; clarifications: Clarification[] };
  /** Set when the message answers a question. */
  answerTo?: string;
};

/** What to run for the user's message [text]: a new task, or the waiting task continued with this answer. */
export function planRun(text: string, question: HistoryItem | null): PlannedRun {
  const answer = text.trim();
  if (question) {
    const prior: { command: string; clarifications: Clarification[]; done?: DoneAction[] } = question.task ?? { command: question.command, clarifications: [] };
    if (prior.clarifications.length < MAX_CLARIFICATIONS) {
      const clarifications = [...prior.clarifications, { question: question.summary, answer }];
      return { command: prior.command, clarifications, alreadyDone: (prior.done ?? []).filter((d) => !!d && typeof d === 'object' && typeof d.key === 'string' && typeof d.note === 'string'), task: { command: prior.command, clarifications }, answerTo: question.id };
    }
  }
  return { command: answer, clarifications: [], alreadyDone: [], task: { command: answer, clarifications: [] } };
}

export const statusWord = (s: HistoryItem['status']) =>
  s === 'done' ? 'Done' : s === 'needs_user' ? 'Question' : s === 'cancelled' ? 'Stopped' : 'Not finished';
export const statusIcon = (s: HistoryItem['status']) => (s === 'done' ? '✓' : s === 'needs_user' ? '?' : s === 'cancelled' ? '■' : '✗');
