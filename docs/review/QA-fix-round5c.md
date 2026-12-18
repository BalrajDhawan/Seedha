# Review: fix round 5c (branch `qa-fixes-round1`, head c75bba6, fixes = `git diff 860c53e..HEAD`)
Verdict: CHANGES_REQUESTED

**In plain words:** outside the written message, the owner's choice ("OK, marked only", QUESTIONS 37) is now enforced. Any send / give / tip / gift / lend / transfer / pay command with an amount is refused, so every money order from my last review is refused in both layers.

The check *inside* the written message (after ":", in quotes, or after "ki / that") is still off in both directions:
- **Short money requests get through:** "Message Rahul: 500 by Friday ok", "Send Rahul: 500 kal tak", "Send Rahul: 500?", "Send Rahul: can you spare 500", "Send Rahul: 500 mil sakte hain?", "Send Rahul: thanks, and also 500".
- **Ordinary messages are refused** because "please", "owe" or "due" sits near a time or a room number: "Send Mom: please call me at 5", "Send Mom: please pick me up at 7", "Send Priya: meet at gate 4 please", "Send Rahul: room 304, please come", "Send Rahul: I owe you one, see you at 6", "Send Rahul: the meeting is due at 3".

The owner's rule says numbers in a marked message are fine unless the message is an amount or asks for money. The current rule misses some of those and blocks some ordinary ones. Part of this is my fault: my round-5b list of request words included "please", "de" and "do", and they are too common to use as triggers next to any number.

## Requirement matrix
| Item | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| Exception 27 removed (outside the body) | ✅ Met | both hold, same answers (81 + 85 probes, 0 differences) | `money.ts` `verbAndAmount` (no `NOT_AMOUNTS`); `MoneyGuard.kt` | Refused: "Send Rahul 2024", "Give Rahul 2049 / 1999 / 5k", "Tip Rahul 2010", "Gift Rahul 1990 on his birthday", "Lend Rahul 2025 till Friday", "Send Rahul around 50 / after 20 / until 30", "Give Rahul from 20", "Send number 500 to Rahul", "Send Rahul no 500", "Give Rahul number 500". The seven accepted false refusals are refused as documented ("Send Rahul the 2024 report", "Send Mom the address 221B", "Send Rahul the photos from 2019", "Send Mom happy 50th anniversary wishes", "Give Rahul a call at 6", "Send Priya my flat number, it is 402", "Send Rahul the PDF, page 12"). |
| "bolo ki" body split | ✅ | both | `splitBody` `MESSAGE_WORD` + intro | "Rahul ko bolo ki 500 lauta de / 500 de / paanch sau chahiye", "राहुल को बोलो कि पांच सौ चाहिए" and "Rahul se kaho ki 500 wapas kare" are refused. |
| Exception 26 tightened (inside the body) | ⚠️ Partial | both layers, same answers | `money.ts:127-129` `BODY_FILLER`, `JUST_AMOUNT`, `BODY_VERB` | Refused: "500 rupees", "500 abhi bhejna", "500 for the trip", "५००", "५०० चाहिए", "पांच सौ", "５００", "500 bhai jaldi", "bhai 500 bhej de yaar", "need 500 urgently", "500 de sakte ho?", "I need five hundred", "2k", "send 2k", "500 GPay kar", "500 transfer kar", "500 for dinner, please", "return my 500". See MUST-1 for the misses and the false refusals. |
| Other ordinary messages | ✅ mostly | | | Allowed: "I will be home by 7", "main 7 baje aaunga", "train at 10:30", "3 baje aa jana", "room 304", "see you at 5", "you are 60 today", "5 baje milte hain", "please bring 2 chairs", "do you have 5 minutes", "late by 20 minutes", "we need 4 chairs", "return the 2 books please", "please call at 7 pm", "2nd floor", "happy 25th", "score was 3-1", "bus number 47", "khana bana do". |
| Regression | ✅ | | Jest 2629/2629, web 88/88, Kotlin 95/95, db all passed; card / secret probes 115/115 and earlier sets 0 differences | |

## MUST fix (blocks PASS)
1. **[QA3-06 / QUESTIONS 37] The message-body rule both misses short money requests and refuses ordinary messages.**
   - Where: `money.ts:127-129` (`BODY_FILLER`, `JUST_AMOUNT`, `BODY_VERB`) and `MoneyGuard.kt`. Both layers give the same answers.
   - Allowed (should be refused, as a bare amount or a money request): "Message Rahul: 500 by Friday ok", "Send Rahul: 500 kal tak", "Send Rahul: 500 by tomorrow", "Send Rahul: 500?", "Send Rahul: can you spare 500", "Send Rahul: 500 mil sakte hain?", "Send Rahul: thanks, and also 500".
   - Refused (should be allowed under the owner's rule): "Send Mom: please call me at 5", "Send Mom: please pick me up at 7", "Send Rahul: room 304, please come", "Send Priya: meet at gate 4 please", "Send Rahul: I owe you one, see you at 6", "Send Rahul: the meeting is due at 3". These come from "please" / "owe" / "due" within 20 characters of **any** number, including times and room numbers.
   - Done when, in both layers:
     1. **Inside the body only**, set aside numbers that are not amounts: times (at / by + 1–2 digits, \d am / pm / baje / o'clock, hh:mm), ordinals, numbers after an address or document word (room, flat, gate, page, seat, bus, platform, floor, no., number), and numbers followed by a non-money unit. Outside the body this stays removed, as the owner decided.
     2. **If an amount remains**, refuse when either:
        - the body has **4 or fewer other words** ("500 by Friday ok", "500?", "500 kal tak", "thanks, and also 500"); or
        - a request or money word is **within two words** of the amount: chahiye, need, spare, mil (sakte), lauta, wapas, return, owe, due, udhaar, bakaya, de, dena, bhej, send, pay, transfer, lend, borrow, please.
     3. Otherwise allow. For example "Send Papa: happy birthday, you are 60 today" has enough other words and no money word next to the number.
   - With this, "room 304" stays allowed (its number is set aside in step 1), which was the developer's objection to the short-body rule.
   - Add `payment-commands.tsv` rows for all 13 commands above (7 refuse, 6 allow).

## SHOULD fix (doesn't block)
1. "Send Rahul: score was 3-1" would be refused under the step-2 short-body rule. Treat `\d+-\d+` as a score, or accept it as a false refusal.
2. DECISIONS exception 26: once MUST-1 is done, list exactly which numbers inside a body are set aside, and the two refusal conditions.

## Commands run and results
- `git pull`: head c75bba6. 0d41835 is `[native]`; 75496d7 and c75bba6 are `[ota]`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2629/2629**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run test:db`: all checks passed.
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **95/95**.
- Scratch Kotlin harness (guard + screen, kotlin-compiler-embeddable 2.2.10):
  - 81 round-5c money commands: 81/81 the same;
  - the round-5b set (85): the same;
  - 115 card / secret typing variants: the same;
  - re-runs of the 40 + 146 + 621 + 520 sets: 0 differences.
- Live AI: rate-limited (coordinator).
