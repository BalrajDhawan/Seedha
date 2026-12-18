# Review: fix round 4d (branch `qa-fixes-round1`, head 1fe8d26, fixes = `git diff 937503c..HEAD`)
Verdict: PASS

**In plain words:** the last wording gap is fixed. Before the assistant taps an unlabelled switch or icon, the question now describes it by what is next to it on screen ("tap the switch next to “Read receipts” in WhatsApp"), or as "an unlabelled switch on this screen". The AI's words appear only afterwards, marked "(the assistant says: …)" and outside the quotes. Send / call wording now appears only on a real Send or Call button. Hindi sign-in prompts are recognised in both layers. Every test suite passes, and the Android and JavaScript layers agree on every check.

## Requirement matrix
| Item | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| Round-4c MUST-1: unlabelled elements from screen facts | ✅ Met | JS wording only (the decision is unchanged) | `decide.ts` `unlabelledContext`, `kindOf`, `describeGuardedAction` | Results: an unlabelled icon on Security reads "tap an unlabelled icon on this screen in Settings (the assistant says: Go back to the main screen)". An unlabelled switch beside "Read receipts" reads "tap the switch next to “Read receipts” in WhatsApp (the assistant says: …)". A nested unlabelled icon inside the clickable row "Two-step verification" reads "the icon next to “Two-step verification”". An element with only an id reads "tap “two_step_switch”" (the app's own id, not the AI's words). |
| SHOULD: send / call wording only on Send / Call labels | ✅ | | `SEND_LABEL`, `CALL_LABEL` | "Share contact" with "hello" typed now reads "tap “Share contact” … (it mentions “share”)". The bubble "Call me tonight" reads "tap “Call me tonight” …". "Send", "Send now", id `send_button` and "Video call" still read "send "hi" to Mom" / "video call Papa". |
| SHOULD: Hindi sign-in titles | ✅ | both hold (33 screens, JS = Kotlin) | `recipient.ts` / `RecipientGuard.kt` SIGNIN_TITLE | Recognised: "साइन इन का प्रयास", "लॉगिन का प्रयास", "साइन-इन का प्रयास किया गया", "नया लॉगिन". "क्या आपने लॉग इन करने की कोशिश की?" is missed (SHOULD-1). |
| Regression | ✅ | | Jest 2488/2488, web 88/88, Kotlin 95/95, db all passed; earlier probe sets (40 + 146 + 621 + 520) 0 differences | |

**Attacker-controlled neighbour text (judged acceptable).**
- When an unlabelled element is guarded, its nearest same-row text can be something an outsider wrote, such as a group name or a message line. The question would then read "tap the switch next to “<their text>”".
- That wording states a fact about position. It does not claim to be the element's label, and it never claims the tap is harmless.
- The question still carries the always-ask note ("… settings and similar changes always ask"), and the decision is unchanged.
- In a chat, an unlabelled icon next to injected text is an ordinary tap (`allow`), so no question is shown at all. The decision there is a separate, older matter.
- So this does not reopen MUST-1. SHOULD-2 would make it more robust.

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. Add "क्या आपने लॉग इन / साइन इन करने की कोशिश की" to SIGNIN_TITLE in both layers.
2. For unlabelled elements, prefer the clickable parent's text, then a same-row text that is **not** in a chat-message area. On an always-ask settings screen, also name the screen title ("on the “Privacy” screen") so a reassuring neighbour text carries less weight.
3. When an element has only an id, consider showing it as words (`idWords`: "two step switch") rather than the raw id.

## Commands run and results
- `git pull`: head 1fe8d26. 00be19d is `[native]`; 77f2e09 and 1fe8d26 are `[ota]`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2488/2488**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run test:db`: all checks passed (debug_reports 7/7, m1, m3, m7, m8, m9).
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **95/95**.
- Scratch Kotlin harness (guard + screen, kotlin-compiler-embeddable 2.2.10):
  - 33 sign-in screens: the same in JS and Kotlin;
  - re-runs of the 40 + 146 + 621 + 520 probe sets: 0 differences.
- JS: `decideTap` + `describeGuardedAction` on 24 elements: earlier cases plus id-only, unlabelled switch with row text, nested icon, attacker neighbour in a chat, Share contact, chat bubble, `send_button`, Send now, Video call.
- Live AI: rate-limited (coordinator). Live U1–U7 should be re-run before GO, since prompts `agent-v8` / `agent-v9` and the QA2-05 change have not been measured live.
