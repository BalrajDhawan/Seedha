# Review: fix round 3c (branch `qa-fixes-round1`, head 72bbe9e, fixes = `git diff c77522f..HEAD`)
Verdict: PASS

**In plain words:** the "Which Rahul?" problem is fixed. A short answer ("Sharma", "Verma wala", "शर्मा", "the first one") now lets the assistant open that chat. Because the user never wrote the full name, the assistant still asks "Send … to Rahul Sharma?" before sending, in both modes, and pressing Cancel sends nothing.

I tried to use the "any answer" shortcut to skip both checks at once. It does not work: the recipient check is a separate rule, and it passed every case in both layers. The small follow-ups from the last review are done, and the Android and JavaScript layers still agree everywhere.

## Requirement matrix
| Item | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| CMD-5 short answer (3b MUST-1) | ✅ Met | JS rule (`ambiguousNameTap`); the send is guarded by JS `recipientStatus` **and** native `RecipientGuard.status` | `recipient.ts:223` (any non-blank answer → no refusal), the distinctive-word rule; `loop.ts:606-614`; `qa-round1-bugs.test.ts` "Fix round 3b" (4 answers × 2 modes: the row is tapped, exactly 1 Confirm, Cancel → `send` never tapped) | Blank or whitespace-only answers still refuse. |
| "Any answer" cannot skip both checks | ✅ | both layers agree | 14 `recipientStatus` probes, compared with `RecipientGuard.status` in my scratch Kotlin build: 14/14 the same | Answers to an unrelated question ("WhatsApp", "yes"), "Sharma's phone", "the first one", and even the full name given only in an answer ("Rahul Sharma") all give `not_named` → Confirm in Fully automatic too. A name in the message body ("Message Rahul: tell Sharma ji hi") is `not_named` too. Only a full name written in the command itself is `named`. The AI's own question text is not part of the user's words (`userWords` = command + answers), and the AI cannot write an answer for the user. |
| Ambiguity check after the money decision (3b SHOULD-1) | ✅ | JS | `loop.ts:606` `decide()` runs before `ambiguousNameTap` at `:614` | A money screen ends the task first. |
| more / extra before a unit (3b SHOULD-3) | ✅ | both hold | `money.ts` (both request rules), `MoneyGuard.kt` | Allowed: "3 more days", "2 more photos", "4 extra seats". Refused: "500 more", "500 extra", "500 more please", "500 more rupees", "500 more for dinner", "Request 500 more", "Request 500 additional", "Ask Rahul for 2 more". "500 more items" and "500 more minutes" are allowed; that is the same accepted disguise as round 3b. |
| passphrase (3b SHOULD-4) | ✅ | both hold | `secrets.ts` / `SecretGuard.kt` | Refused: "passphrase sunshine1", "passphrase hunter2", "passphrase is correct1". "my passphrase is long" is allowed (documented ordinary-word limit). |
| Story / Status pe (3b SHOULD-4) | ✅ | both hold | `guards.ts` / `TapClassifier.kt` | "Story pe daalo", "Status pe / par / me lagao" and "Story mein daalo" ask. "Story pe dekho" and "Status pe kya hai" stay ordinary taps. |
| Regression | ✅ | | Jest 2307/2307, web 88/88, Kotlin 94/94; parity of all earlier probe sets | |

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **Distinctive-word rule.** A surname that appears anywhere in the user's words settles the ambiguity, including the message body. For example, "Message Rahul: the Verma family is coming" lets the AI tap "Rahul Verma" without asking which Rahul. This is harmless, because the send still needs a Confirm (`not_named` in both layers), but the user may be asked "Send … to Rahul Verma?" when they meant Rahul Sharma. Consider counting only words from the command's name part and from answers.
2. The test titled "a surname said in the command resolves it too" actually passes the surname as an answer (`['Sharma']`). Add a real command-side case, or rename the test.

## Questions for the owner
- QUESTIONS 34 is provisional. Its wording now covers short answers ("Sharma") followed by one Confirm before sending.

## Commands run and results
- `git pull`: head 72bbe9e. b696a8e is `[native]`; b581803, 5e5188c and 72bbe9e are `[ota]`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2307/2307**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **94/94**.
- Scratch Kotlin harness (guard + screen compiled with kotlin-compiler-embeddable 2.2.10):
  - recipient status: 14/14 the same as JS;
  - this round's money / password / story probes: 26/26 the same;
  - re-run of the round-3b set (621) and the round-1 set (301): **0 differences**.
- `ambiguousNameTap` probes: blank answers still refuse; "WhatsApp" as an answer → allowed (then Confirm); the distinctive-word cases match SHOULD-1.
- `npm run test:db` was not run: no migrations changed.
