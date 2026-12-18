# Review M6 round 2
Verdict: CHANGES_REQUESTED

Branch `m6-voice-chat` @ 4e0d383 (developer c2d6e67 + coordinator type declarations), compared with round-1 review 8b3da60. Scope: every item of `docs/review/M6-round1.md`, plus owner answers Q18 / 18b / 19 / 20 (given by the watcher; the owner can change them at the phone test).

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| CMD-1 | ✅ Met | unchanged from round 1; `history.ts` adds `task.done` (capped at 20 × 300 characters) | — |
| CMD-2 | ✅ Met | `src/app/index.tsx` (`onFinal`: Heard card when `listenSource==='assist' \|\| anyAuto`); `useVoiceInput.ts` (`busy` blocks pressIn / press / listenNow); `e2e/web/voice.spec.ts` | Q18b is built as the owner agreed. |
| CMD-3 | ✅ Met (SHOULD-1) | `src/voice/speakable.ts` checks the whole reply, sentence pairs, `ABBREV`, and `hideCodes`; shared rows in `tests/shared/money-screen.tsv` | Probe: "Pay Rs. 1,299 now.", "Mr. Sharma owes INR 500.", "Total: Rs. 499. Thanks.", spaced 16-digit card, "rahul@okaxis.", IFSC, "OTP 4 8 2 9" and "४८२९" are all suppressed. E-mail addresses are still read (intended). |
| CMD-4 | ✅ Met | `launch/LaunchToken.kt`, `LaunchLogic.kt`, `AssistActivity.kt`, `src/voice/entry.ts`, `src/app/ask.tsx`, `src/app/tutorial.tsx`; Kotlin `VoiceLaunchLogicTest`; web `voice.spec.ts` (unverified link → keyboard only) | Q19 is recorded as the owner agreed (no wake word, no always-listening), with the limitation noted in DECISIONS. |
| CMD-5 | ⚠️ Partial | `loop.ts` (`taskMessage` `<untrusted_question>`, `decide()` answer-only names, `alreadyDone`), `thread.ts`, `index.tsx` (clock read in `send`) | The answer-only-name rule (Q20) exists only in JS: MUST-1. |
| Carried fwd 40 | ✅ Met | `GrantStore.renew` + `AgentAccessibilityService.renewConfirmation`; `loop.ts` asks native before "already confirmed"; Kotlin `renewalOnlyCarriesTheIdenticalElementOneMoreRead`; the harness simulator now enforces one-read grants (`harness.test.ts:752`) | See the attack notes below. |
| Payments pause on entry points | ✅ | unchanged; every path still ends in `runTask` / `runAgent` | — |

### Round-1 items
| Round-1 item | Result |
|---|---|
| MUST-1 entry-point injection | **Fixed.** Attacks tried, all held:<br>- A link without the token, or with an upper-case, longer, empty or doubled `t`+`a` token, classifies as `type`.<br>- `?listen=` and `?prefill=` from outside do nothing: their meaning is kept in memory, single-use, with a 10 s TTL.<br>- `?command=` is gone.<br>- Token: 128-bit `SecureRandom`, private SharedPreferences, wiped by `clearLocalData`, constant-time compare.<br>- The token isn't logged (no `log(` of URLs; no Sentry navigation breadcrumbs in `src`).<br>- The token is only placed in explicit (`setPackage`) intents, shortcut intents (launchers get them stripped) and immutable PendingIntents.<br>- `AssistActivity` hands over only for `ACTION_ASSIST` while `isDefaultAssistant`, and the `assist` kind always waits for Start.<br>- Residual (accepted, note only): an app the user has granted notification-listener or accessibility access can *fire* the "Ask" notification's Speak action without reading the token. In Ask first mode, what it then plays as audio runs straight away. That needs a highly privileged app and the notification is off by default. |
| MUST-2 speech | **Fixed** (probe above). Number words next to a currency word now count in both layers (`guards.ts` `NUM_WORDS*`, `MoneyGuard.kt`), with 11 shared rows passing in Jest and Kotlin. |
| MUST-3 grant renewal | **Fixed.** `renew` needs an existing, unexpired grant already carried onto exactly the snapshot just read, for the same `element` (node) and the same label key. It sets `carried=false` so exactly one more read is allowed, never touches `expiresAt`, allows at most 3 renewals, and never creates a grant. A different or newly guarded element fails both the `renew` and `matches` checks. Any other action, STOP, or a new question still clears the grant. JS asks again when renewal returns false (fail closed), and Fully automatic skips renewal (no grant is needed there; `mustAsk` elements are excluded). |
| SHOULD-1 untrusted question | Fixed (`escapeUntrusted(stripControl(...))`). |
| SHOULD-2 answer-only names | JS fixed; the Android side doesn't apply it (MUST-1). |
| SHOULD-3 no repeats after a question | Fixed: `alreadyDone` is listed for the AI, and an identical guarded tap (same note) is refused. |
| SHOULD-4 question filters | Fixed. False positives such as "code word" and "zip code" are on the safe side; postal "PIN code" is still allowed, as intended. |
| SHOULD-5 expiry clock | Fixed (`pendingQuestion(history, Date.now(), …)` in `send`). |
| SHOULD-6 amounts in words | Partial: see SHOULD-1 below. |
| SHOULD-7 microphone during a task | Fixed (`busy`). |
| SHOULD-8 testing.md counts | Fixed (web 70, Kotlin 86, unit and harness counts). |

## MUST fix (blocks PASS)
1. **[SAFE-2 / Q20 / CLAUDE.md "safety rules enforced in native code as well"] The Android-side guard counts names from your answers as "named", so the owner-agreed rule (a name given only in an answer asks once) lives in JS only.**
   - **Where:** `src/agent/task.ts:168` passes `userWords(command, clarifications)` to `setTaskCommand`. Native `TapPolicy` (`AgentAccessibilityService.kt:199`, `TapPolicy.kt:76`) then treats a person named only in an answer as NAMED, so in Fully automatic the Android side would allow a send to them without a grant.
   - **Why it matters:** the JS loop (`decide()`) is now the only layer holding this rule. Q20 exists because the answer can be steered by a question that echoed injected screen text, which is exactly the case the second layer is for.
   - **Done looks like:** native gets the original command for the recipient check and the full user words for the payment flag. For example, `setTaskCommand(command, userWords)` → `AgentRuntime.taskCommand = command` and `paymentTask = isPaymentCommand(userWords)`, with typing checks keeping whatever they need today. A person found only in the answers then gets `[confirm]` natively in Fully automatic. JS already asks for such a person, so a grant exists and behaviour doesn't change. Add a Kotlin test (command "Message Rahul", answer "Priya", Fully automatic, screen chat with Priya → needs a grant) and a harness or unit test that `setTaskCommand` receives the command without the answers. Update `safety.md:97` and DECISIONS to say both layers apply the rule.

## SHOULD fix (doesn't block)
1. [CMD-3 / payments pause, money check] Currency **before** number words is not money in either layer, so it is spoken and doesn't stop the task. Probe: "Rupees five hundred only.", "Rs five hundred.", "₹ five hundred", "USD fifty." are spoken as-is. `textsShowMoney` catches none of them. Add the mirror pattern (currency word or symbol, then a number word) to `MONEY_PATTERN` / `MoneyGuard` plus shared rows. The same applies to "ek rupay" (spelling not covered).
2. [CMD-4] `anyAuto` is loaded asynchronously on focus. A cold start from the app's own shortcut could finish recognising before it loads and run without the Heard step in Fully automatic. That is unlikely, since recognition takes seconds, but reading `loadSafetySettings` inside `onFinal` (or defaulting `anyAuto` to true until it loads) closes it.
3. [CMD-5] The `alreadyDone` duplicate check compares the exact `describeGuardedAction` note. If a label shifts slightly between runs ("Send" vs "Send message"), a repeat isn't caught. In Ask first that is still confirmed by the user; in Fully automatic it is a duplicate. Acceptable for now; note it on the phone checklist.

## Questions for the owner (product decisions only)
- None new. Q18 / 18b / 19 / 20 are recorded as watcher answers on your behalf. Please confirm them at the M6 phone check.

## Commands run and results
| Command | Result |
|---|---|
| `git pull` (to 4e0d383, which includes the coordinator's type declarations) | `PhoneAgentCore.types.ts` `renewConfirmation(sid, index): boolean` / `getLaunchToken(): string` match `src/native/agent.ts:48` (wrapped async) and `src/native/mock.ts:145-146` |
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0 |
| `npm test` (`GEMINI_API_KEY` set) | exit 0: 28 suites, 1,587 passed |
| `npm run test:web` | exit 0: 70/70 passed |
| `npm run test:db` | exit 0, all checks passed |
| `npm run prebuild:android` then `./gradlew :seedha-agent:testDebugUnitTest --rerun` | exit 0: 86 tests, 0 failures, 0 errors |
| Probe (temporary Jest file, deleted): `speakableText`, `textsShowMoney`, `asksForSecret`, `classifyLaunch` | Results quoted in the round-1 items table and SHOULD-1 |
