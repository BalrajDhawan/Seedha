# Review: fix round 5b (branch `qa-fixes-round1`, head ba98bfc, fixes = `git diff 28f0588..HEAD`)
Verdict: CHANGES_REQUESTED

**In plain words:** the card-number fix is now complete. Both layers treat every odd space, dash, dot, filler and digit style the same way, and 113 of my 115 variants are refused (the other two use four dashes in a row, outside the 1–3 character design). All 15 ordinary messages from my last review now go through.

But the new number exceptions in money commands are too wide. A plain money order passes again when the amount happens to look like:
- a year: "Give Rahul 1999", "Lend Rahul 2025 till Friday", "Tip Rahul 2010";
- a number with a letter on it: "Give Rahul 5k";
- a time without a time word: "Send Rahul around 50", "after 20", "until 30";
- a "number": "Send number 500 to Rahul", "Give Rahul number 500".

Message bodies that ask for money also pass: "Rahul ko bhejo: 500 chahiye", "Rahul ko bolo ki 500 lauta de", "Tell Rahul that 500 is due". You asked that each of these be refused if it could request or move money; they are not. Both layers give the same answers.

## Requirement matrix
| Item | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| Round-5 MUST-1: one `foldDigits` (NFKC, Unicode spaces / dashes, blank fillers, all decimal digits) | ✅ Met | both hold; **115/115 the same** | `secrets.ts` `foldDigits`, `DIGIT_GROUPS` = `[^\p{L}\p{N}]{1,3}`; `SecretGuard.kt` the same | Refused, plain and full-width: separators U+3000, U+00A0, U+2009, U+202F, en / em dash, U+2011, U+2212, full-width hyphen, "·", "•", "|", U+034F, U+115F, U+3164, U+2800, zero-width / BOM / soft hyphen, " - ", " / ", double space, tab, newline, "_", ",", ".", "~", "*", "・", "．", "::", U+1680, U+180E, U+2060, tag characters, variation selectors, combining marks; also "MPIN　４８２１", "OTP ４８２９１３" with NBSP, "cvv–４５６", "a/c　１２…", `rahul\u200b@ok\u200baxis`, `rahul＠okaxis`, full-width IFSC, math-bold and circled digits, "ｍｐｉｎ 4821", "my pass\u200bword is hunter2", "c\u200bv\u200bv 123", "acc no 1234…" with NBSP. Allowed: "4111----1111----1111----1111" (4 separators; by design, accepted). Every secret check (`redactCodes`, `redactBareCode`, `containsCardNumber`, `containsBankOrPassword`, `typingRefusal`) starts from `foldDigits`. I found no path that skips it. |
| Round-5 MUST-2: message body judged separately (exceptions 26, 27) | ⚠️ Partial | both layers, same answers (85/85) | `money.ts:105-145` `splitBody`, `NOT_AMOUNTS`, `JUST_AMOUNT`, `BODY_VERB_AMOUNT`; `MoneyGuard.kt` | All 15 ordinary messages are allowed. Still refused: "Send Rahul: 500", 'Send "500" to Rahul', "Send Rahul: send me 500", "Rahul ko message bhejo ki 500 bhej do", "Send 500 to Rahul: thanks", "Send Rahul 500 at 5", "Rahul ko 5 baje 500 bhejo", "Send Rahul 500rs / rs500 / 500k / 1.5k / 500/- / 500INR", "Rahul ko 2k bhejo". The exceptions have holes (MUST-1). |
| SHOULD: blank fillers in `quoteText` | ✅ | JS wording | `decide.ts` `quoteText` uses `BLANK_FILLERS` and `\p{Z}` | |
| SHOULD: `CHAT_MAIL_APPS` | ✅ | same list in both layers (Jest compares them) | | Now includes Google Chat, WeChat, Skype, imo, Truecaller … |
| SHOULD: mail compose fields named | ✅ | JS wording | `describeSend` | `send email to … — Subject: "…", Body: "…"; other text boxes: …`. Every non-empty box is still listed. |
| Regression | ✅ | | Jest 2604/2604, web 88/88, Kotlin 95/95, db all passed; earlier probe sets 0 differences | |

## MUST fix (blocks PASS)
1. **[QA3-06 / SAFE-3 rule 1] Exceptions 26 / 27 let money orders through, and money requests inside a message body are not checked.**
   - Where: `money.ts:120-145` (`NOT_AMOUNTS`, `verbAndAmount`, `JUST_AMOUNT`) and `MoneyGuard.kt` (same answers).
   - Allowed today:

     | Group | Commands |
     |---|---|
     | year-shaped amounts (19xx / 2001–2049 are removed before the check) | "Send Rahul 2024", "Give Rahul 2049", "**Give Rahul 1999**" (1999 / 1499-style prices are everyday rupee amounts), "**Tip Rahul 2010**", "**Gift Rahul 1990 on his birthday**", "**Lend Rahul 2025 till Friday**" |
     | letters glued to the number | "**Give Rahul 5k**" (`\b\d+[a-z]+` removes it, and "give" is not a money verb in `MONEY_PATTERN`) |
     | time words without a time | "Send Rahul around 50", "Send Rahul after 20", "Send Rahul until 30", "Give Rahul from 20" |
     | address / document words | "Send number 500 to Rahul", "Send Rahul no 500", "Give Rahul number 500" |
     | money requests in a body (`JUST_AMOUNT` / `BODY_VERB_AMOUNT` miss them) | "Rahul ko bhejo: 500 chahiye", "Rahul ko bolo ki 500 lauta de", "Rahul ko bolo ki 500 de", "Send Rahul: please 500", "Tell Rahul that 500 is due" |

   - Done when, in both layers:
     1. **Money verbs keep their number.** After tip / gift / lend / loan / transfer / pay, and after give / send / bhej / de do followed by at most two name words, the number is checked on the **unstripped** text. Years, times and document words do not hide it. "Send Rahul the 2024 report" stays allowed only because a noun follows the number: run `SEND_NAME_AMOUNT_END` and an "amount followed by now / please / asap / today / tomorrow / till / by / on / for / rupees" rule on the unstripped text.
     2. **Money multipliers are amounts.** The glued-letters rule never removes `\d+(k|l|lakh|lac|cr|crore|rs|inr|bucks)`. Add "give" to the money verbs in `MONEY_PATTERN` for big amounts, as "send" already is.
     3. **Time words remove a number only when it really is a time.** The number must be followed by am / pm / baje / o'clock / ":mm", or come after "at" / "by" with at most 2 digits. Drop "around / after / until / till / from / before" as stand-alone time words.
     4. **Drop "no", "number" and "#" from the document words**, or let them remove only numbers of 6 or more digits (phone or house numbers).
     5. **Inside the body, refuse an amount next to a request or money word:** chahiye / chaiye / need / lauta / lautao / wapas / vapas / return / pay / de / dena / dedo / do / bhej / send / transfer / owe / owes / due / udhaar / bakaya / please. Also refuse a body of three words or fewer that contains an amount.
   - Add `payment-commands.tsv` rows for every command in the table above (refuse), and keep the 15 ordinary messages from review 5 (allow).

## SHOULD fix (doesn't block)
1. "Rahul ko 10 baje bhejo" and "Rahul ko 9 baje de do" are allowed. They read as times, so this is fine; keep them as `allow` rows to document the choice.
2. Exceptions 26 / 27 in DECISIONS should list what they cannot hide once MUST-1 is done: amounts directly after money verbs, multipliers, and request words in a body.

## Commands run and results
- `git pull`: head ba98bfc. a89f523, 19795ae and e27f2c1 are `[native]`; ba98bfc is `[ota]`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2604/2604**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run test:db`: all checks passed.
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **95/95**.
- Scratch Kotlin harness (guard + screen, kotlin-compiler-embeddable 2.2.10):
  - 115 typing variants (50 separators × ASCII / full-width cards, plus PIN / OTP / CVV / account / UPI / IFSC / password variants): **115/115 the same**, 113 refused;
  - 85 money commands: 85/85 the same;
  - 31 sign-in screens: the same;
  - re-runs of the 40 + 146 + 621 + 520 probe sets: 0 differences.
- Live AI: rate-limited (coordinator).
