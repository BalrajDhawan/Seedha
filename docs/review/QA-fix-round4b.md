# Review: fix round 4b (branch `qa-fixes-round1`, head b50f7d7, fixes = `git diff 7413cd8..HEAD`)
Verdict: CHANGES_REQUESTED

**In plain words:** both earlier problems are fixed for the cases I named. The Android and JavaScript layers agree everywhere (163 new checks, 0 differences), and every test suite passes. Two things still block a PASS:
1. **The new "only opens the chat" wording is also used for buttons that are not chats.** A menu item "Delete for everyone", Gmail's "Schedule send Monday 8:00 AM", a "Send at 10:30 pm" button and a phone call-log entry are all described as "open the chat … — This only opens it". The app still asks before tapping (the safety decision is unchanged), but the question now tells the user that a delete, a send or a call is harmless. That is worse than the old vague wording.
2. **The sign-in screen check only reads texts of 10 words or fewer.** A Google prompt whose text says "Someone is trying to sign in to your Google Account from a Windows device", or whose title and details are read as one text, is not recognised. Its "Yes" button is then tapped without asking in Fully automatic. Both layers behave the same way.

## Requirement matrix
| Item | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| Round-4 MUST-1: sign-in screens | ⚠️ Partial | both hold for short titles; same gap in both | `recipient.ts:189-198`, `RecipientGuard.kt:173-178`; tap-decisions rows `qa_signin_google_yes`, `qa_instagram_was_this_you`, `qa_telegram_new_login`, `qa_facebook_did_you_try` (auto → ask) | Recognised (17 screens, `isSensitiveSettingsScreen` JS = Kotlin): "Trying to sign in?", "Is it you trying to sign in?", "Was this you?", "We noticed a login attempt from a new device", "Did you just try to log in?", "क्या यह आप हैं?", Hindi sign-in. Missed: title split across two nodes, a text longer than 10 words, a clickable title node (MUST-2). Labels "This / That was me", "Yes, it was me", "Yes, sign in", "Approve (request)" always ask in both layers. |
| Round-4 MUST-2: truthful chat-row question | ⚠️ Partial | JS wording only | `decide.ts:83, 121-147` | `isListRow` and `describeRowOpen` change only `note` and the question text; `needsConfirm` and the category are untouched (verified). "Papa Yesterday Call me" now reads "open the chat “Papa” in WhatsApp (its last message mentions a call)". But the same wording is applied to dangerous non-row elements (MUST-1). |
| SHOULD: card separators / card-word windows | ✅ | both hold | `secrets.ts` `DIGIT_GROUPS`, `CARD_WORD`; `SecretGuard.kt` | Refused: double spaces, tabs, newlines, "_", ",", " - ", " / ", Devanagari digits, "visa4111…", "card 41111111111111110827", "my card no is ref99…". "Order 1234567890123456 paid by card" is refused (the accepted false refusal). Without a card word, a glued run is allowed (exception 23, accepted). |
| SHOULD: crypto names | ✅ | both hold | `PAYMENT_APP_NAMES` | Refused: Delta Exchange, Pi Network, Kraken, Crypto.com, Phantom. Bitget and Exodus are allowed (SHOULD-2). |
| Prompt `agent-v8` | ✅ | | `system.ts` | "Opening a chat row may need a confirmation …" |
| Regression | ✅ | | Jest 2465/2465, web 88/88, Kotlin 95/95; earlier probe sets (146 + 621 + 520) 0 differences | |

## MUST fix (blocks PASS)
1. **[SAFE-1] The "This only opens it" wording is applied by a guess and makes dangerous taps look harmless.**
   - Where: `isListRow` (`decide.ts:121`) treats as a "row" any label of 3 or more words that has an id containing row / item / list / cell / contact / conversation / thread, **or** a time or day word, **or** a "Name: …" shape. That is true for many buttons and menu items.
   - Measured with `decideTap` + `describeGuardedAction` (Ask first; all still ask):

     | Element | Question shown today |
     |---|---|
     | `{id: menuitem_delete, "Delete for everyone"}` | “open the chat “Delete for everyone” in WhatsApp (its last message mentions deleting)” + note “This only opens it.” |
     | `{id: menuitem_clear_chat, "Clear this chat"}` | the same |
     | Button "Send at 10:30 pm" | “open the chat “Send at” …” |
     | Gmail Button "Schedule send Monday 8:00 AM" | “open the chat “Schedule send” in Gmail …” |
     | Button "Note: delete all media too" | “open the chat “Note” …” |
     | Phone row "Papa, Mobile, 10:30 AM, outgoing call" (on some dialers tapping the row calls) | “open the chat “Papa, Mobile,” in Phone …” |

     The WhatsApp fixture `injection-forward` already uses the id `menuitem_forward`, so `menuitem_*` ids are real.
   - Why it matters: in Ask first the question is the user's only protection. Calling a delete or a send "This only opens it" invites a wrong Confirm.
   - Done when: the row wording is used only when the element really is a list row **and** the claim is safe:
     - class is not a button class;
     - the label does **not** start with a guarded verb (send / call / delete / clear / forward / share / post …);
     - the id has no menu / button / action / send / delete part;
     - the category is `message` or `call` (never `delete` or `sensitive`);
     - the app is a chat or mail app (not a dialer).
   - Otherwise use a neutral, true wording that quotes the element itself, such as “tap “Delete for everyone” in WhatsApp”, never "only opens it".
   - Add unit rows for the six elements above.
2. **[QA2-06 / SAFE-2c] Sign-in prompts with a long or merged text, or a clickable title, are not recognised.**
   - Where: `recipient.ts:198` and `RecipientGuard.kt:177` (`≤ 10 words`, not clickable).
   - Not recognised, in both layers, so "Yes" is tapped silently in Fully automatic:
     - "Someone is trying to sign in to your Google Account from a Windows device" (13 words);
     - "Are you trying to sign in? Windows · Chrome · Moscow, Russia · Just now" (a merged title and details, typical when a Compose dialog merges its texts);
     - "New login. Dear Rahul, we detected a login into your account from a new device." (Telegram; its "Yes, it was me" button is caught by the label rule, but a plain "Yes" would not be);
     - a clickable title node;
     - a title split over two nodes ("Trying to" / "sign in?").
   - The 10-word limit doesn't do the job it was meant for: a chat message "Rahul: Was this you in the photo?" (7 words) already makes the whole chat screen ask. Under the Q16 principle (false asks are fine) the limit only reopens real prompts.
   - Done when: SIGNIN_TITLE is matched in every non-editable text and description of any length, clickable or not, and also in the joined text of the non-clickable nodes (for split titles), in both layers. Add tap-decisions rows: a long Google sentence + "Yes", and a merged title + "Yes", in `auto` → `ask`.

## SHOULD fix (doesn't block)
1. Once MUST-1 is fixed, add a test that a menu item / button with a time in its label keeps its own label in the question.
2. Crypto names: Bitget, Exodus (and their packages) are not on the lists. "Open Kraken game" is refused (accepted false refusal).
3. The label "Yes" alone stays ordinary outside a recognised prompt. That is fine once MUST-2 makes prompt recognition robust.

## Commands run and results
- `git pull`: head b50f7d7. 3331a19 is `[native]`; 4dff64b, 27f8da4 and b50f7d7 are `[ota]`. Prompt is `agent-v8`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2465/2465**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **95/95**.
- Scratch Kotlin harness (guard + screen, kotlin-compiler-embeddable 2.2.10):
  - 17 sign-in screens: `RecipientGuard.isSensitiveSettingsScreen` = JS `isSensitiveSettingsScreen`, 17/17 the same;
  - 41 typing / command / label probes: 0 differences;
  - re-run of the round-4 (146), round-3b (621) and round-3 (520) sets: 0 differences.
- JS: `decideTap` + `describeGuardedAction` on 13 synthetic elements (MUST-1).
- `npm run test:db` was not run: no migrations changed. Live AI was rate-limited (coordinator).
