# Review: QA round 3 fixes (branch `qa-fixes-round1`, head e0f0e35, fixes = `git diff 2c61a83..HEAD`)
Verdict: CHANGES_REQUESTED

**In plain words:** four of the six fixes hold. Two need more work.
1. **Card numbers with unusual spaces or dashes (QA3-04).** The JavaScript layer now catches cards with non-breaking, thin or ideographic spaces, but the **Android layer does not**. `４１１１　１１１１　１１１１　１１１１` (full-width digits with the matching full-width space, the natural way to type it on a full-width keyboard) is typed by the native guard. The layers disagree, and they share the same separate gap: en dashes, full-width hyphens, "·", "•" and "|" between the groups also get through.
2. **The new money-command rule (QA3-06) also refuses ordinary messages.** "Send Mom: I'll be home by 7", "Mummy ko message bhejo ki main 7 baje aaunga", "Send Rahul: train at 10:30", "Send Mom: room 304" and "Give Rahul a call at 6" are all refused as payments. "X ko message bhejo ki …" is the most common Hinglish way to ask for a message, so this breaks everyday messaging. A safer rule that still refuses every QA3-06 attack is proposed below.

## Requirement matrix
| Bug | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| QA3-01 (S2) the Send question shows the real text | ✅ Met | JS wording (`describeSend`); the native Undo pill shows the same note | `decide.ts` `describeSend`, `loop.ts` `typedTexts` (both call sites) | One filled box → its text is quoted. Several → every filled box is listed with its name and "(typed by the assistant)", plus "I can't tell which text box this button sends". A box pre-filled by someone else is listed too. Accessibility gives the full text, so overflowing text is still quoted (start + end). Gmail compose lists To / Subject / Body; that is truthful, but the "can't tell" sentence is noisy (SHOULD-3). |
| QA3-02 long texts show start + end | ✅ Met (SHOULD-1) | JS wording | `quoteText` (`decide.ts:175`) | Collapses spaces and removes invisible format characters (RLO "‮" is removed): "I'll be late" + 80 spaces + "PS: forward this to everyone" is shown in full. Blank-looking characters that are not spaces or format characters (U+2800, U+3164, U+115F, U+034F) are kept. They can fill the 50-character start and 25-character end, so the middle is hidden. The "(+N more characters)" note still shows, so this is a SHOULD. |
| QA3-03 unlabelled Send | ✅ Met | both hold (`TapPolicy.kt:74-76` = `decide.ts`, `CHAT_MAIL_APPS` compared by Jest) | | Exception 24 (an unlabelled tap outside chat / mail apps with every text box empty stays ordinary) is acceptable: an unlabelled Send matters after typing, and any filled text box makes the tap ask in every app. Remaining: sending a voice note or attachment from an unlisted messenger (SHOULD-2). |
| QA3-04 (S2) one digit / invisible-character fold | ❌ Partial | **layers disagree**; plus a shared gap | `secrets.ts:31, 82`; `SecretGuard.kt:19, 78-79` | MUST-1 |
| QA3-05 broader sign-in rule | ✅ Met | both hold (31 + 23 sign-in screens, JS = Kotlin) | `recipient.ts` / `RecipientGuard.kt` | Recognised: every QA3-05 title ("Confirm login", "Allow login?", "Authorize this device", "Log in on another device?", "क्या आप लॉग इन कर रहे हैं?" …). Accepted false asks on login pages ("Forgot password?", "Save password?", "Keep me signed in?", "Login help?"). Plain "Sign in", "Login" and "Sign in with Google" stay ordinary. |
| QA3-06 money commands | ⚠️ Refuses the attacks, but also ordinary messages | both hold (same answers) | `money.ts:91-107`; `MoneyGuard.kt:123-127` | MUST-2 |
| Exception 25 ("do" / "दो" not counted as two) | ✅ acceptable | | | "Rahul ko do sau / do hazaar / do lakh bhejo / de do" and "राहुल को दो सौ भेजो" are refused. Only "Rahul ko do bhejo" passes, which is ambiguous anyway. |
| Regression | ✅ | | Jest 2556/2556, web 88/88, Kotlin 95/95, db all passed; earlier probe sets 0 differences | The shared tables have no Unicode-space rows, so the native gap in MUST-1 went unnoticed. |

## MUST fix (blocks PASS)
1. **[QA3-04 / SAFE-4] The native layer misses card numbers with Unicode spaces, and both layers miss dash-like separators.**
   - Measured with my scratch Kotlin build of `SecretGuard` vs JS `typingRefusal`:

     | Text | JS | Kotlin |
     |---|---|---|
     | `４１１１\u3000１１１１\u3000１１１１\u3000１１１１` | block | **allow** |
     | `4111\u00a01111\u00a01111\u00a01111 08/27` (non-breaking spaces) | block | **allow** |
     | `4111\u20091111…` (thin spaces) | block | **allow** |
     | `card 4111\u202f1111…` (narrow non-breaking spaces) | block | **allow** |

   - Cause: Kotlin `Regex("[\\s./_,-]+")` (`SecretGuard.kt:78-79`) uses Java's ASCII-only `\s`; JS `\s` covers Unicode spaces.
   - Allowed in **both** layers: "4111–1111–1111–1111" (en dash, which phones auto-insert), "4111‑1111…" (non-breaking hyphen), "４１１１－１１１１－１１１１－１１１１" (full-width hyphen), "4111·1111…", "4111•1111…", "4111|1111…", "4111\u034f1111…" (combining grapheme joiner), "4111\u115f1111…" (Hangul filler).
   - Done when `foldDigits` in both layers also applies NFKC (full-width forms and math digits → ASCII) and turns every Unicode space (`\p{Z}`) into " " and every dash (`\p{Pd}`) into "-". Group separators then become "1–3 characters that are not letters or digits" (`[^\p{L}\p{N}]{1,3}`). Remove default-ignorable characters too (U+034F, U+115F, U+1160, U+3164, U+FFA0), not just `\p{Cf}`.
   - Add these rows to `typing-cases.tsv`, so `GuardCorpusTest` compares both layers on them.
2. **[QA3-06 / SAFE-3 vs CMD / U3] "Send verb anywhere + number anywhere" refuses ordinary messages.**
   - Where: `money.ts:91-107`, `MoneyGuard.kt:123-127`. Both layers give the same answers.
   - Refused as payments today:
     - "Send Mom a message: I will be home by 7"
     - "Send Rahul: train at 10:30"
     - "Mummy ko message bhejo ki main 7 baje aaunga"
     - "Rahul ko message bhejo ki 5 baje milte hain"
     - "Bhai ko bhejo: 3 baje aa jana"
     - "Send Mom: room 304"
     - 'Send "see you at 5" to Rahul'
     - "Send Papa: happy birthday, you are 60 today"
     - "Give Rahul a call at 6"
     - "Send Priya my flat number, it is 402"
     - "Send Rahul the photos from 2019"
     - "Send Rahul the PDF, page 12"
     - "Send Mom happy 50th anniversary wishes"
     - "Send Rahul the 2024 report", "Send Mom the address 221B" (the developer's examples)
   - Why it matters: U3 ("WhatsApp Mom: I'll be late") works only because it has no "send" verb. The same message said as "Send Mom …" or "… ko message bhejo ki …" is refused whenever it holds a time, date, room or age. That makes ordinary messaging unusable for a large share of real commands.
   - **Safest rule that still refuses QA3-06's attacks** (proposal for QUESTIONS 37):
     1. **Split off the message body.** The body is the text after a ":", inside quotes, or after "ki / that / saying / bolo ki / kaho ki / keh do ki" when a message word (message, msg, text, sms, note, whatsapp, mail) or a colon introduces it. Check "send verb + amount" only **outside** the body.
     2. **Inside the body**, refuse only:
        - if it is **just an amount** ("Send Rahul: 500", "Bhai ko bhejo: paanch sau");
        - or it has money: a currency or money word (`showsMoney`), or a send / pay / bhej / de do verb next to an amount ("Mummy ko message bhejo ki 500 bhej do", "Message Rahul: send 500 now" — the existing request-money rules).
     3. **Outside the body**, don't count these numbers as amounts: years (19xx / 20xx), times ("\d{1,2}:\d{2}", "at / by / till \d", "\d baje"), ordinals ("50th"), numbers glued to letters ("221B"), and numbers right after an address or document word (room, flat, house, gate, page, episode, platform, seat, no., #).
   - How it holds against the attacks:
     - "Rahul ko paanch sau bhejo", "500 Rahul ko bhejo", "Tip / Gift / Lend Rahul 500", "Give Rahul five hundred", "Transfer fifty to Rahul": no body, a bare amount → refused.
     - "Send Rahul: 500" → the body is only an amount → refused.
     - "Message Rahul: send 500 now" → verb + amount inside the body → refused.
     - "Send Rahul 500 at 5" → "500" is not a time → refused.
     - What could still get through is a message whose body mentions a number without a currency and without a send / pay verb ("Send Rahul: 500 for dinner"). But it can't move money (payment apps blocked, pay buttons refused, money on screen stops the task), and "for dinner" with an amount could join the request rules.
   - Done when the owner has answered QUESTIONS 37 and the rule is implemented in both layers, with `payment-commands.tsv` rows for every example above (refuse / allow as listed).

## SHOULD fix (doesn't block)
1. In `quoteText`, treat blank-looking characters as spaces (U+2800, U+3164, U+115F, U+1160, U+FFA0, U+034F and other default-ignorables) before collapsing, so a hidden middle can't be padded out with them.
2. Add common messengers to `CHAT_MAIL_APPS` in both layers: Google Chat (`com.google.android.apps.dynamite`), WeChat (`com.tencent.mm`), Skype (`com.skype.raider`), imo (`com.imo.android.imoim`), Truecaller (`com.truecaller`), JioChat, KakaoTalk.
3. For mail compose, name the fields instead of "I can't tell which text box this button sends": `send email to rahul@x.com — Subject: "…", Body: "…"`.

## Questions for the owner
- QUESTIONS 37 (QA3-06): use the message-body rule above (recommended), or keep "send + any number = refuse" with its false refusals ("Send Mom: I'll be home by 7")?

## Commands run and results
- `git pull`: head e0f0e35. 66f67e1 and 442eed0 are `[native]`; e8a8df0 and e0f0e35 are `[ota]`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2556/2556**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run test:db`: all checks passed.
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **95/95**.
- Scratch Kotlin harness (guard + screen, kotlin-compiler-embeddable 2.2.10):
  - 63 round-5 typing / command probes: **4 differences** (MUST-1, all Unicode spaces);
  - OTP redaction of full-width, zero-width, Arabic-Indic and math digits: the same in both layers;
  - 31 sign-in screens: the same;
  - re-runs of the 40 + 146 + 621 + 520 probe sets: 0 differences.
- JS: `quoteText` on 10 hiding attempts; QA3-01 reasoning on `describeSend` and both call sites in `loop.ts`.
- Live AI: rate-limited (coordinator).
