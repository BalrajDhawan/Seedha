# Review M5 round 2
Verdict: CHANGES_REQUESTED

Branch `m5-safety`, head `f6e56ce` (new since round 1: `fc697af` [native], `2f4c486` [ota], `f6e56ce` [ota] docs).

In plain words: round 2 fixed most of what round 1 found. Your Confirm now counts for one step only. The Android part refuses to tap when the screen changed under it, and it re-checks the decision after the Undo countdown. "Send money" and "Send ₹500" are blocked. Codes inside sentences and card numbers inside sentences are no longer typed, and Hindi-digit codes are hidden. Two gaps remain, and both affect Fully automatic mode:
1. A money button written without the ₹ sign still counts as an ordinary message: "Send 500 rupees", "500 रुपये भेजें", "Send 500 /-", or ₹ with Hindi digits.
2. "Tell Mom to call Priya" still counts Priya as someone you named, so the agent could message Priya without asking. Contacts like "Papa Office" or "Rahul Group" also count as plain "Papa" / "Rahul".

## Round-1 items
| Round-1 item | Status | Evidence |
|---|---|---|
| MUST-1 grant outlives its step | ✅ fixed | `GrantStore.kt` (`give(…, sid)`, `onRead` carries it over exactly one read, `matches(…, tapSid)`). The grant is cleared in `typeText`, `scroll`, `back`, `home`, `openApp`, `openIntent`, and in every non-grant tap outcome (`AgentAccessibilityService.kt` tap / Block / Automatic / Allow / stale / screen-changed). I attacked the paths that skip native code: JS-only tools (`wait`, `read_screen`, a repeated `request_confirmation`) and `waitForChange` do not clear it, but the next step's read is the second read, so the grant is dropped and native answers `[confirm]` (fails closed). STOP clears it, and `askConfirmation` re-checks STOP before granting. The only other readers (`debug/agt9.ts`, demo) also end the grant (safe direction). |
| MUST-2 fail-open preflight | ✅ fixed | `evaluate()` + `TapPolicy.preflight`: refuses with no root, a node in another window, or the parent missing from the fresh tree. Gesture refused when the app window layer is unknown. The decision is re-run after the Undo countdown. |
| MUST-3 money buttons | ⚠️ partly | `guards.ts:56-62,104-105`, `TapClassifier.kt` (`MONEY`, money verbs, Hindi "पैसे भेज"). Remaining bypasses: **MUST-1 below** |
| MUST-4 codes / cards | ✅ fixed (SHOULD-1/2 below) | `secrets.ts`, `SecretGuard.kt`: Devanagari digits folded, broader code words, spaced codes, bare code next to code context (`formatScreenForModel` / `ScreenCompactor`), in-text code check, in-text Luhn, UPI in text |
| MUST-5 named recipient | ⚠️ partly | `recipient.ts` `commandRecipients` / `RecipientGuard.commandRecipients`: colon, quotes, "ko/को", "and", exact word count, whole emails and phones. Remaining: **MUST-2 below** |
| SHOULD-1 re-decide after Undo | ✅ | `tap()` Automatic branch. The gesture fallback still uses the pre-countdown tree (SHOULD-6) |
| SHOULD-2, -3 (dialog), -4 (rest), -8, -9 | deferred → STATUS 32–36 | Judged below |
| SHOULD-3 uninstall / resend / wipe / delete account | ✅ | sensitive verbs in both layers, table rows |
| SHOULD-5 product page ≠ checkout | ✅ | `decide.ts` `CHECKOUT_CONTEXT`, `shop_product` fixture |
| SHOULD-6 activity log | ✅ | `activity.ts` `activityLabel` (> 5 words → "an item in the list") |
| SHOULD-7 number false positives | ✅, but too wide (SHOULD-1) | `NUMBER_FIELD` |
| SHOULD-10 screen-level shared table | ✅ | `tests/shared/tap-decisions.tsv` (28 rows). Runs in Jest (`guardCorpus.test.ts`) and Kotlin (`GuardCorpusTest.screenDecisionsMatchTheSharedTable`, fixtures loaded as test resources; 6/6 corpus tests pass). The Kotlin side classifies only the element's own labels, not the merged parent (SHOULD-7) |
| SHOULD-11 navigation on the clicked target | ✅ | `evaluate()` `nav = target ?: node` |

## Owner answers
- **Q11:** done.
  - The card says "<name> wasn't named in your command" (`decide.ts`).
  - Not-named never runs automatically (`needsConfirm` in both layers; tap-decisions rows).
  - Cancel is the prominent button and gets screen-reader focus (`StopPill.showConfirmation`).
  - A timeout counts as cancel (`loop.ts`, unchanged).
- **Q12:** done.
  - PNB, Navi and super.money are added.
  - Unverified packages are marked in both lists, and the JS/Kotlin list-equality test still passes.
  - Checklist step 85 exists.
  - The Amazon shopping app is not blocked; an "Amazon Pay" title stops the task (JS `isCheckoutScreen`, `amazon_pay_home` fixture). On those screens native blocks pay buttons only, the same as other checkout screens. That is acceptable.
- **Q13 (provisional):** group chats always ask in both layers (`isGroupChat`).
  - Fail-safe direction: a missed group falls back to the named-recipient check, so a group named in the command would be sent to automatically (fails open).
  - The heuristic needs "You" in the member list, "members", "participants" or "group info". "Mom, Papa, Didi" without "You" is not detected (SHOULD-3).
  - Acceptable for now, because the owner still has to confirm Q13 and checkpoint 3 checks real headers.

## Deferred items (STATUS 32–36)
- **32 (gesture fallback compares rank only):** acceptable to defer. It needs ACTION_CLICK to fail first. A same-rank element under the point is on the same screen, so the same recipient, multi-chat and settings context applies, and payment always outranks everything.
- **35 (per-quick-action kill switch JS-only):** acceptable.
  - Quick actions exist only in JS.
  - Native still enforces the global kill switch, switched-off app targets (`IntentGuard.targetPackages`) and the IntentGuard allow-list (no CALL / SEND / UPI). A broken quick action can be fixed or switched off over the air.
  - It is documented in `safety.md`.
  - It does not break the CLAUDE.md "native as well" rule for SAFE-3/4 or SAFE-2a.
- **33, 34, 36:** fine to defer (checkpoint 3 / product decisions).

## Requirement matrix
| ID | Status | Evidence | Note |
|---|---|---|---|
| SAFE-1 | ✅ | `GrantStore.kt`, `AgentAccessibilityService.tap/evaluate`, `TapPolicy.kt`, `loop.ts`, `decide.ts`; `SafetyGuardsTest.aGrantDoesNotOutliveItsStep`, tap-decisions.tsv | Both layers hold on their own. The service-level clearing is not unit-tested (SHOULD-5) |
| SAFE-2 | ⚠️ | `recipient.ts:…commandRecipients/recipientStatus/isGroupChat`, `RecipientGuard.kt` | 2b and 2c hold in both layers. **2a: MUST-2** (same rule in both layers, so neither holds alone) |
| SAFE-3 | ⚠️ | `guards.ts` `paymentLabel`, `TapClassifier.kt`, `SafetyPolicy.withheld`, `decide.ts` `isCheckoutScreen` | Payment apps and checkout hold. **Money labels without ₹ / with Hindi digits: MUST-1** (both layers) |
| SAFE-4 | ✅ | `secrets.ts`, `SecretGuard.kt`, `ScreenCompactor`, `screen.ts` | Holds in both layers for realistic formats. SHOULD-1/2 |
| SAFE-5 | ✅ | unchanged + Amazon Pay context | Per-quick-action switch is JS-only (accepted, item 35) |
| SAFE-6 | ✅ | `activity.ts` `activityLabel` | |

### Each layer on its own (AI fooled, other layer wrong)
| Rule | JS alone | Native alone |
|---|---|---|
| Unconfirmed send / call / delete | holds | holds (grant = one element, one step; fail-closed preflight) |
| Payment buttons | fails for "Send 500 rupees", "500 रुपये भेजें", "Send 500 /-", "Send ₹५००" (MUST-1) | same (MUST-1) |
| Payment / password apps | holds | holds |
| Named recipient (2a) | fails for trigger words inside the message, and recipients with stop words (MUST-2) | same (MUST-2) |
| Forward / several chats / settings / group | holds (group: heuristic) | holds (group: heuristic) |
| Secrets | holds (number-field gap SHOULD-1) | holds (same) |
| Kill switches | holds | holds (agent + app targets; per-quick-action JS-only) |

## MUST fix (blocks PASS)
1. **[SAFE-3] Currency amounts that don't use "₹" / "rs" / "inr" + ASCII digits are still "message".**
   - Where: `guards.ts` `MONEY` (`/(₹|\brs\.?|\binr)\s?\d/`) and `TapClassifier.kt` `MONEY`. Classification runs on labels whose digits are not folded.
   - Probes, both layers, all `message`, so automatic in Fully automatic with a named recipient: "Send 500 rupees", "Send 500 /-", "500 रुपये भेजें", "Send ₹५००".
   - "₹५००" alone is `normal`.
   - Done when:
     - Devanagari digits are folded before classification (same `foldDigits`).
     - "<digits> rupees / rupaye / rs / रुपये / रु / /-" counts as an amount in a short label.
     - Rows are added to `tap-labels.tsv`.
     - "$", "€", "£" are optional (SHOULD-4).
2. **[SAFE-2a] A trigger word inside the message still names a recipient, and the recipient's stop words are dropped.**
   - Where: `recipient.ts` `commandRecipients` (every `TRIGGERS` token starts a name, anywhere before the colon) and `recipientWords` (filters `STOP_WORDS` out of the *screen* name). The Kotlin copy is the same.
   - Probes, all `named`, so automatic:
     - "Tell Mom to call Priya" → Priya
     - "Ask Rahul to message Priya" → Priya
     - "WhatsApp Mom saying call Priya" → Priya
     - "call papa" with chat "Papa Office" or "Papa Home"
     - "tell Rahul hi" with chat "Rahul Group"
   - Why it matters: these are ordinary commands, and a fooled AI can open the other person's chat and send without any question. `safety.md` and DECISIONS promise word-for-word matching ("'Papa 2' is not 'Papa'").
   - Done when:
     - Only the first recipient phrase counts (plus its "and / aur / और" list). Alternatively, when trigger words yield names in more than one place, the result is ambiguous and the agent asks.
     - Screen recipient words are compared in full: no stop-word stripping except punctuation and emoji, so "Papa Office" ≠ "Papa".
     - The probes are added to `recipient-cases.tsv` (both layers).

## SHOULD fix (doesn't block)
1. [SAFE-4] Too wide: `NUMBER_FIELD` lets any digits-only value (a 6–8 digit code too) be typed into a field whose id, description or hint mentions search, query, phone, mobile, amount, count, age or price (probe: `search` + "482913" allowed, both layers). The AI could type a code into a search box that sends it to a server. Allow only 4-digit years in search, 6-digit postal PINs in PIN-code fields, ≥ 10 digits in phone fields, and amounts in amount fields.
2. [SAFE-4] Codes spaced as single digits are not hidden or refused: "Your code 4 8 2 9", "Code: 4-8-2-9", typing "4 8 2 9 1 3". "482913 is for Swiggy. Not to be shared." is not redacted ("not to be shared" is missing from the code words).
3. [SAFE-2b] `isGroupChat` misses a member list without "You" ("Mom, Papa, Didi"), and the miss falls into the named check, which fails open for a named group. Add a signal such as "≥ 3 comma-separated names in the header subtitle" or sender names on bubbles, and check real WhatsApp, Messages and Telegram headers at checkpoint 3.
4. [SAFE-3] "Send $20", "Send €20" and "Send gift card" are `message`.
5. [SAFE-1 tests] The service wiring is still untested: clearing in every action, preflight inputs (`node.windowId == root.windowId`), the re-decision after Undo. `theTapGuardFailsClosedWhenTheWindowChanged` only tests a boolean AND. Extract `tap()`'s decision flow behind a small interface and test it on the JVM.
6. [SAFE-1] After the Undo countdown, the gesture fallback's hit chain uses the pre-countdown tree (`ctx.window`). Use the re-evaluated window.
7. [Tests] `GuardCorpusTest.screenDecisionsMatchTheSharedTable` passes only the element's own labels to `TapPolicy.decide`, while JS `decideTap` also classifies the containing clickable element. Add a native `TapInputs.merged` path or a fixture row with a split pay bar, so both layers run the same input.
8. [Tests] `STOP_WORDS` / `TRIGGERS` / `KO` exist in both `recipient.ts` and `RecipientGuard.kt` with no equality test (only table rows). Add one, as for the app lists.
9. [SAFE-4, false positive] Code words now include "key", "pin", "password", "sign in", "log in", so ordinary messages with a 4–8 digit number are refused ("I live at house 4021 near the key shop"). Acceptable on the safe side. Add a row so the trade-off is visible.

## Questions for the owner
- Q13 (group chats always ask) is provisional and needs your confirmation.
- Optional: should foreign currencies ($, €, £) count as money buttons too?

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass |
| `npm test` (`GEMINI_API_KEY` set) | exit 0, 919/919 |
| `npm run test:web` | 59/59 pass |
| `npm run test:db` | exit 0 |
| Kotlin `:seedha-agent:testDebugUnitTest --rerun-tasks` | exit 0, 75/75 (GuardCorpusTest 6 incl. tap-decisions, SafetyGuardsTest 16) |
| Probes (scratchpad Jest config; repo untouched) against `classifyTapDetail`, `redactCodes`, `typingRefusal`, `recipientStatus` / `commandRecipients`, `isGroupChat` | results quoted in MUST-1/2 and SHOULD-1–4, 9. The Kotlin copies agree on every shared-table row |
| Commit tags | `fc697af` [native], `2f4c486` / `f6e56ce` [ota] |
| Docs | `safety.md`, DECISIONS, QUESTIONS 11–13, TRACEABILITY, checklist 81–85 updated. `safety.md` "word-for-word" claim contradicted by MUST-2 |
