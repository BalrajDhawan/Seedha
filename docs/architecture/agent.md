# Agent

**In short:** The agent loop looks at the screen, asks the AI for one action, does it, and repeats. In M0 it is deliberately minimal — enough to drive the practice demo on the phone and the pretend-phone tests. Quick actions, the versioned system prompt, confirmations and safety layers come in M4/M5.

## M0 loop (`src/agent/loop.ts`)
- Input: command, an `AgentDevice` (real phone via `src/native/agent.ts`, or `tests/harness/simulator.ts`), an `AIProvider`, limits (default 25 steps, 3 minutes).
- Each step: check STOP → read screen → format as `<untrusted_screen>` block (`formatScreenForModel`) → `provider.complete(messages, tools)` → check STOP again → run the tool → record the step (tool, args, result, screen package, screen token estimate).
- Ends with `done` / `ask_user` (status `needs_user`) / `fail`, or `USER_CANCELLED`, `STEP_LIMIT`, `TIMEOUT`, `PERMISSION_MISSING`.
- Token usage from the provider is summed per task (groundwork for USE-1).
- Default system prompt is a 3-sentence placeholder that already forbids following on-screen instructions; the real versioned prompt goes in `src/agent/prompts/` in M4.

## Tools in M0 (`src/agent/tools.ts`)
`open_app`, `tap`, `type_text`, `scroll`, `back`, `home`, `wait`, `done`, `ask_user`, `fail`.

## Error categories (`src/agent/errors.ts`)
`PERMISSION_MISSING`, `AI_AUTH`, `AI_RATE_LIMIT`, `AI_NETWORK`, `STEP_LIMIT`, `TIMEOUT`, `BLOCKED_APP`, `BLOCKED_ACTION`, `USER_CANCELLED`, `ELEMENT_NOT_FOUND`, `UNKNOWN`. (`BLOCKED_ACTION` was added for native guard refusals such as typing into a password field — see DECISIONS.md.)

## Practice demo (`src/agent/demo.ts`)
Six scripted steps: open the Sandbox app → Contacts → Mom → message box → type "I'll be late" → `done` (never Send). The same script runs on the phone (Home screen button) and in the harness.
