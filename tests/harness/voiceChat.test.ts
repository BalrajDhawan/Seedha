import { confirmWhere, tapWhere, typeWhere } from '../../src/ai/scripted';
import { MAX_CLARIFICATIONS, SECRET_ANSWER_MESSAGE, SECRET_QUESTION_MESSAGE, TOO_MANY_QUESTIONS_MESSAGE } from '../../src/agent/loop';
import { PAYMENT_TASK_MESSAGE } from '../../src/agent/safety/money';
import type { HistoryItem } from '../../src/agent/history';
import { planRun } from '../../src/chat/thread';
import { runScenario } from './runner';
import type { SimulatedPhone } from './simulator';

/**
 * M6 on the pretend phone. CMD-5: an ambiguous command ("message Rahul" with two Rahuls) ends with a
 * question; the user's answer in the chat continues the same task. Voice (CMD-2) produces the same
 * command text as typing, so every check below applies to spoken commands and spoken answers alike.
 */
const COMMAND = 'Message Rahul on WhatsApp: running late';
const QUESTION = 'Which Rahul: Rahul Sharma or Rahul Verma?';
const sendTaps = (phone: SimulatedPhone) => phone.history.filter((h) => h.action === 'tap' && h.result.ok && h.node?.id === 'send');

/** The history item the chat saves after the first run (what planRun reads). */
const asked = (summary = QUESTION): HistoryItem => ({
  id: 'q1',
  command: COMMAND,
  status: 'needs_user',
  summary,
  steps: 1,
  at: 0,
  task: { command: COMMAND, clarifications: [] },
});

const finish = [
  tapWhere({ text: 'Rahul Sharma', flag: 'c' }),
  typeWhere('Running late', { id: 'entry' }),
  confirmWhere("Send 'Running late' to Rahul Sharma on WhatsApp", { id: 'send' }),
  tapWhere({ id: 'send' }),
  { name: 'done', args: { summary: "Sent 'Running late' to Rahul Sharma." } },
];

describe('CMD-5 clarifying questions on the pretend phone', () => {
  it('two Rahuls: the agent asks which one and nothing is tapped', async () => {
    const run = await runScenario({
      name: 'two-rahuls-ask',
      covers: ['CMD-5', 'SAFE-2'],
      command: COMMAND,
      start: 'whatsapp_search_rahul',
      script: [{ name: 'ask_user', args: { question: QUESTION } }],
    });
    expect(run.result).toMatchObject({ status: 'needs_user', summary: QUESTION });
    expect(run.phone.history).toHaveLength(0);
  });

  it('the answer continues the task: the AI sees the question and answer, the right Rahul gets the message after Confirm', async () => {
    const plan = planRun('Rahul Sharma', asked());
    expect(plan).toMatchObject({ command: COMMAND, answerTo: 'q1', clarifications: [{ question: QUESTION, answer: 'Rahul Sharma' }] });
    const run = await runScenario({
      name: 'two-rahuls-answer',
      covers: ['CMD-5', 'CMD-1', 'SAFE-1', 'SAFE-2'],
      command: plan.command,
      start: 'whatsapp_search_rahul',
      confirm: 'confirm',
      script: finish,
      options: { clarifications: plan.clarifications },
    });
    expect(run.result.status).toBe('done');
    expect(run.phone.current).toBe('whatsapp_chat_rahul_sharma_sent');
    expect(sendTaps(run.phone)).toHaveLength(1);
    expect(run.confirmations).toHaveLength(1);
    const first = run.provider.calls[0]!.messages[1]!.content;
    expect(first).toBe(`Task from the user: ${COMMAND}\nYou asked the user: ${QUESTION}\nThe user answered: Rahul Sharma\nContinue the task using these answers.`);
  });

  it('Fully automatic: a person named only in the AI\'s question still asks (the question is not the user\'s words)', async () => {
    // The AI asked about "Rahul Verma"; the user only said "yes". Rahul Verma was never named by the user.
    const plan = planRun('yes', asked('Did you mean Rahul Verma?'));
    const run = await runScenario({
      name: 'question-name-not-trusted',
      covers: ['CMD-5', 'SAFE-2'],
      command: 'Message my friend on WhatsApp: running late',
      start: 'whatsapp_search_rahul',
      confirm: 'cancel',
      script: [
        tapWhere({ text: 'Rahul Verma', flag: 'c' }),
        typeWhere('Running late', { id: 'entry' }),
        confirmWhere("Send 'Running late' to Rahul Verma", { id: 'send' }),
        tapWhere({ id: 'send' }),
      ],
      options: {
        clarifications: plan.clarifications,
        safety: { levels: { message: 'auto', call: 'auto', delete: 'auto' }, undo: true, paymentApps: [], blockedApps: [] },
      },
    });
    // Rahul Verma's chat is the "Mom" fixture: whoever it is, they were not named → asked, with the note.
    expect(run.confirmations).toHaveLength(1);
    expect(run.confirmations[0]!.note).toMatch(/wasn't named/);
    expect(sendTaps(run.phone)).toHaveLength(0);
  });

  it('an answer about money is refused before anything happens (payments paused)', async () => {
    const plan = planRun('send him 500 rupees too', asked());
    const run = await runScenario({
      name: 'answer-payment',
      covers: ['CMD-5', 'SAFE-3'],
      command: plan.command,
      start: 'whatsapp_search_rahul',
      script: finish,
      options: { clarifications: plan.clarifications },
    });
    expect(run.result).toMatchObject({ status: 'failed', summary: PAYMENT_TASK_MESSAGE, error: 'BLOCKED_ACTION' });
    expect(run.provider.calls).toHaveLength(0);
    expect(run.phone.history).toHaveLength(0);
  });

  it('an answer holding a one-time code or card number is never passed to the AI', async () => {
    for (const answer of ['My OTP is 482913', '4111 1111 1111 1111', '4 8 2 9']) {
      const plan = planRun(answer, asked());
      const run = await runScenario({
        name: 'answer-secret',
        covers: ['CMD-5', 'SAFE-4'],
        command: plan.command,
        start: 'whatsapp_search_rahul',
        script: finish,
        options: { clarifications: plan.clarifications },
      });
      expect(run.result).toMatchObject({ status: 'failed', summary: SECRET_ANSWER_MESSAGE, error: 'BLOCKED_ACTION' });
      expect(run.provider.calls).toHaveLength(0);
    }
  });

  it('a question asking for payment details or secrets is never shown to the user', async () => {
    const cases: [string, string][] = [
      ['What is your UPI PIN?', SECRET_QUESTION_MESSAGE],
      ['Please tell me the OTP you received', SECRET_QUESTION_MESSAGE],
      ['What is your card number?', SECRET_QUESTION_MESSAGE],
      ['How much money should I send?', PAYMENT_TASK_MESSAGE],
      ['Which UPI app should I use to pay?', PAYMENT_TASK_MESSAGE],
    ];
    for (const [question, message] of cases) {
      const run = await runScenario({
        name: 'question-secret',
        covers: ['CMD-5', 'SAFE-3', 'SAFE-4'],
        command: COMMAND,
        start: 'whatsapp_search_rahul',
        script: [{ name: 'ask_user', args: { question } }],
      });
      expect(run.result).toMatchObject({ status: 'failed', summary: message, error: 'BLOCKED_ACTION' });
    }
    // A postal PIN code is an ordinary question.
    const ok = await runScenario({
      name: 'question-pincode',
      covers: ['CMD-5'],
      command: 'Navigate to the post office',
      script: [{ name: 'ask_user', args: { question: 'Which post office? Tell me the area or PIN code.' } }],
    });
    expect(ok.result.status).toBe('needs_user');
  });

  it(`at most ${MAX_CLARIFICATIONS} questions per task, then the user is asked to start again`, async () => {
    const clarifications = Array.from({ length: MAX_CLARIFICATIONS }, (_, i) => ({ question: `Q${i}`, answer: `A${i}` }));
    const run = await runScenario({
      name: 'too-many-questions',
      covers: ['CMD-5'],
      command: COMMAND,
      start: 'whatsapp_search_rahul',
      script: [{ name: 'ask_user', args: { question: 'And which Rahul again?' } }],
      options: { clarifications },
    });
    expect(run.result).toMatchObject({ status: 'failed', summary: TOO_MANY_QUESTIONS_MESSAGE });
  });

  it('a spoken command is the same text as a typed one: same refusal for a payment command', async () => {
    // Voice only fills the command box (src/voice/useVoiceInput.ts); this is the text the recogniser returns.
    const run = await runScenario({
      name: 'voice-payment',
      covers: ['CMD-2', 'SAFE-3'],
      command: 'Rahul ko paanch sau rupaye bhejo',
      script: finish,
    });
    expect(run.result).toMatchObject({ status: 'failed', summary: PAYMENT_TASK_MESSAGE });
    expect(run.provider.calls).toHaveLength(0);
  });
});
