# Review M6 round 3b (follow-up)
Verdict: PASS

Follow-up on round-3 SHOULD-1, commit bf05a47 ([ota], JS only), compared with 9bbe2ba.

## What changed
`src/agent/loop.ts:215-220, 598-610`: the "never twice" set (`doneBefore`) now holds only the actions from **earlier runs** (`alreadyDone`). This run's completed sends, calls and deletes are still recorded in `guardedDone` (saved with the task), but they no longer block later taps in the same run. This run's code changes nothing else: `decide`, the confirm and grant logic, payments and SAFE-1…6 are untouched.

## Abuse check
- **A task split by a question:** `index.tsx:143` saves `done = [...plan.alreadyDone, ...r.guardedDone]`, so every run's actions build up across questions. Run 3 refuses what runs 1 and 2 did, and an action done before a question is never repeated by any later continuation.
- **The AI asking a question mid-task to "reset":** asking a question *ends* the run and moves its actions into the next run's `doneBefore`. That makes the next run stricter, not looser, so there's nothing to reset.
- **Repeats within one run:** these were allowed before round 2 (M5 behaviour). Each still goes through the normal rules: Ask first asks for every tap (one-read native grant), and Fully automatic uses the SAFE-2 named-recipient check plus Undo. The new harness test checks that "Delete my last 3 emails" gives 3 confirmations and 3 deletes.
- **No new bypass:** the refusal path is the only code that moved, and it now refuses less only within a single run.

## Note (no action needed)
After a question, the key for actions without a recipient is the button label (`delete|gmail|@Delete`). So a continuation can't delete a *different* email in the same app once one delete happened before the question; the harness test shows this. It errs on the safe side and is acceptable for the beta. Mention it on the phone checklist if it shows up.

## MUST fix
None.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0 |
| `npm test` (`GEMINI_API_KEY` set) | exit 0: 1,600 passed |
| `npm run test:web` | exit 0: 70/70 passed |
| `npm run prebuild:android` then `./gradlew :seedha-agent:testDebugUnitTest --rerun` | exit 0: 87 tests, 0 failures (new `gmail_mail_*` fixtures are included in the Kotlin test resources) |
