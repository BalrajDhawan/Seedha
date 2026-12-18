# Review: fix round 5d (branch `qa-fixes-round1`, head 94c253c, fixes = `git diff 86ddea6..HEAD`)
Verdict: PASS

**In plain words:** the money check inside a written message now works as the owner decided. Short money requests are refused ("500 by Friday ok", "500?", "can you spare 500"). Ordinary messages with times, room numbers or scores go through ("please call me at 5", "room 304, please come", "I owe you one, see you at 6", "score was 3-1"). The Android and JavaScript layers give the same answer on every case I tried.

A few odd wordings can still slip an amount through, for example "Send Rahul: number 500 chahiye" or "Send Rahul: room 500 please". These are the user's own words, shown word for word in the Send question, and no money can move anywhere in the app. I list them as SHOULD, not as blockers.

## Requirement matrix
| Item | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| Round-5c MUST: body rule (`bodyIsMoney`) | ✅ Met | both hold (55 new probes, all the same in both layers) | `money.ts:131-165`; `MoneyGuard.kt` `bodyIsMoney` | Refused: "500 by Friday ok", "500 kal tak", "500 by tomorrow", "500?", "can you spare 500", "500 mil sakte hain?", "thanks, and also 500". Allowed: "please call me at 5", "please pick me up at 7", "room 304, please come", "meet at gate 4 please", "I owe you one, see you at 6", "the meeting is due at 3", "score was 3-1". |
| Lone "one" / "ek" set aside | ✅ | both | | "I owe you one", "ek chahiye", "one more chance please", "one, please" are allowed. "one lakh chahiye", "ek lakh", "one hundred", "ek sau" and "ek hazaar chahiye" are refused. |
| Debt words judged only outside the body | ✅ (SHOULD-2) | both | `money.ts:146` | Outside the body: "Remind Rahul he owes me 500" and "Check my balance" are refused. Inside: "you owe me 500", "balance 500 hai", "please return the money" and "you still owe me money" are refused (amount or money word). Without an amount, "Remind Rahul: he owes me" and "Tell Rahul: udhaar wapas kar" are allowed (SHOULD-2). |
| JS check order: secret answers first | ✅ | JS | `loop.ts` (`SECRET_ANSWER_MESSAGE` before `isPaymentCommand`) | Only changes which refusal message the user sees; both end the task. |
| Accepted false refusal "Send Rahul: the 2024 report is ready" | ✅ accepted | | | 3 other words → refused. Recorded in DECISIONS. |
| Regression | ✅ | | Jest 2643/2643, web 88/88, Kotlin 95/95, db all passed; probe sets 81 + 85 + 40 + 146 + 621 + 520 + 115 (card / secret), 0 differences | |

**The set-aside list, attacked (judged proportionately):**
- **Refused:** "500 minutes of your money" (money word), "at 500" (only 1–2 digits count as a time), "no 500 bhejo", "500th time, pay me", "50 by 5".
- **Allowed:** "room 500 please", "gate 2000 kal tak", "number 500 chahiye", "bus 500 please", "floor 2000", "500 items chahiye", "500 points please", "10-20 chahiye", "by 50 please", "at 50 please".
- These only work with wording a person wouldn't normally use for money. The text is the user's own, shown word for word in the Send question, it is only a chat message, and payment apps, pay buttons and money screens stay blocked.
- Under the owner's "marked only" choice (numbers in a marked message are the user's words) they are not blockers. SHOULD-1 tightens them cheaply.

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **Set-aside rules can be used as a disguise.** Inside a body, set aside a number after room / gate / bus / floor / no. / number only if it has **at most 4 digits and no request word within two words** of it. That refuses "number 500 chahiye" and "room 500 please" while keeping "room 304, please come" (the "please" is three words away).
   - Also treat "points" as a money-like unit (loyalty and reward points), and a score (`\d-\d`) only when both sides have at most 2 digits and no request word follows.
2. **Debt reminders without an amount**, inside a body ("Tell Rahul: udhaar wapas kar", "Remind Rahul: he owes me"), are allowed. Consider refusing a debt word (owe / udhaar / bakaya) together with a return word (wapas / lauta / return / de), while keeping "I owe you one".

## Commands run and results
- `git pull`: head 94c253c. abdf4c1 is `[native]`; 18c00c1 and 94c253c are `[ota]`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2643/2643**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run test:db`: all checks passed.
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **95/95**.
- Scratch Kotlin harness (guard + screen, kotlin-compiler-embeddable 2.2.10):
  - 55 round-5d money commands: all the same in JS and Kotlin;
  - re-runs of the 81 + 85 + 40 + 146 + 621 + 520 sets and the 115 card / secret variants: 0 differences.
- Live AI: rate-limited (coordinator). Live U1–U7 still needs a run before GO (prompts `agent-v8` / `agent-v9` and the chat-row questions have not been measured live).
