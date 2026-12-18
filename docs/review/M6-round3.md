# Review M6 round 3
Verdict: PASS

Branch `m6-voice-chat` @ 3613880, compared with the round-2 review 6ced614. Scope: round-2 MUST-1 and the three round-2 SHOULDs. Everything else is unchanged and stays as passed in rounds 1–2.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| CMD-1 | ✅ Met | round 2, unchanged | — |
| CMD-2 | ✅ Met | `src/app/index.tsx` `onFinal`: the safety settings are read when the spoken command finishes; if they can't be read, the "Heard" step is shown (`.catch(() => true)`) | Q18b holds on a cold start too. |
| CMD-3 | ✅ Met | `speakable.ts` (same money pattern); 8 new rows in `tests/shared/money-screen.tsv` | "Rupees five hundred only.", "₹ five hundred", "USD fifty.", "रुपये पांच सौ", "ek rupay" now count as money in both layers and in speech. |
| CMD-4 | ✅ Met | round 2, unchanged | — |
| CMD-5 | ✅ Met | `task.ts:174` `setTaskCommand(o.command, nativeAnswers(...))`; `guard/TaskWords.kt`; `PhoneAgentModule.kt:194-197`; Kotlin `aNameOnlyInAnAnswerNeedsAConfirmInFullyAutomatic`; `tests/unit/voiceChat.test.ts` (recipient command excludes answers; cleared with `null, null`) | Q20 is now enforced in both layers. |
| Carried fwd 40 | ✅ Met | round 2, unchanged | — |
| Payments pause | ✅ | Android: `paymentTask` = command plus answers (`TaskWords.paymentTask`); JS: `userWords` | — |

## MUST-1 (round 2) verification
- **Every Android-side reader of `taskCommand` now gets only the original command.** Readers:
  - `TapPolicy` (via `AgentAccessibilityService.kt:199`)
  - `ActionGuard.checkTypeText` (`:300`)

  Each also gets `paymentTask` explicitly from `AgentRuntime.paymentTask`, so the default `isPaymentCommand(command)` parameters (`TapPolicy.kt:52`, `ActionGuard.kt:41`) are never used with the shortened command. `readScreen` (`:97`), `openApp` / `openIntent` / `scroll` (`:347/358/381`) read only `paymentTask`. No Android path still reads the answers for recipients.
- **Callers:** the only JS callers are `task.ts:174` and `:215`. Both pass two arguments. The type change (`PhoneAgentCore.types.ts`), the mock and the unit-test UI were all updated, and tsc would flag any single-argument caller.
- **Null and empty values:**
  - `TaskWords.paymentTask(null, null)` → false.
  - A blank answer is ignored.
  - `nativeAnswers([])` → null.
  - Null command with a money answer → still refused.
  - Ending a task clears both values and the grant.
- **Behaviour:** in Fully automatic, a send to someone named only in an answer gets `[confirm]` on the Android side, and is allowed once a grant exists, which JS always asks for. A person named in the command is still sent automatically (Kotlin test).
- **Docs:** `safety.md` and DECISIONS (round 3) say both layers apply the rule.

## Round-2 SHOULDs
| Item | Result |
|---|---|
| SHOULD-1 currency before number words | Fixed in both layers (`guards.ts` and `MoneyGuard.kt` patterns are the same) and in speech; 8 shared rows pass in Jest and Kotlin. The new pattern will give some false stops ("Rs do …", "$ one"); the owner accepted false stops under Q16. |
| SHOULD-2 settings read at the moment of use | Fixed. |
| SHOULD-3 repeats by kind + app + whom | Fixed for after a question. Side effect: see SHOULD-1 below. |

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **[CMD-5 / AGT-2] "Never twice" also applies inside a single run, not only after a question.** `loop.ts:216` seeds `done` from earlier runs, but `:605` also adds this run's actions, and `:597` refuses any later guarded tap with the same `kind|app|whom`.
   - **With no recipient, the key is the element label**, so all of these are refused after the first one in the same run:
     - "Delete my last 3 emails" (second "Delete" in Gmail)
     - "Delete these two messages in Rahul's chat"
     - "Send Mom 'I'm late', then send 'bring milk'"
     - calling the same person again after a dropped call
   - **Is it safe?** Yes: it fails safe, the AI is told "Already done … Do not repeat it", and the user can start a new task.
   - **Why change it:** the round-2 SHOULD only asked about repeats *after a question*.
   - **Suggestion:** check only the keys from `alreadyDone` (earlier runs), and keep this run's actions only for saving with the task. Otherwise, add a phone-checklist line so the owner sees this limit.
2. Carried from round 2 (note only): an app the user has granted notification-listener or accessibility access can fire the "Ask" notification's Speak action. Accepted residual risk; the notification is off by default.

## Questions for the owner (product decisions only)
- Q18 / 18b / 19 / 20 are recorded as the watcher's answers on your behalf. Please confirm them at the M6 phone check (checklist steps 86–105).

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0 |
| `npm test` (`GEMINI_API_KEY` set) | exit 0: 1,596 passed |
| `npm run test:web` | exit 0: 70/70 passed |
| `npm run test:db` | exit 0 |
| `npm run prebuild:android` then `./gradlew :seedha-agent:testDebugUnitTest --rerun` | exit 0: 87 tests, 0 failures, 0 errors |
| Manual check: grep for Android readers of `taskCommand` / `isPaymentCommand` / `paymentTask`; grep for JS `setTaskCommand(` callers | Results in the MUST-1 verification section |
