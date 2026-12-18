# Review: fix round 4c (branch `qa-fixes-round1`, head 16c8914, fixes = `git diff 4e5d59f..HEAD`)
Verdict: CHANGES_REQUESTED

**In plain words:** both problems from last time are fixed. Questions now quote the real button ("tap “Delete for everyone” in WhatsApp (it mentions “delete”)"). Sign-in prompts are recognised however their text is written. The Android and JavaScript layers agree on all 1,354 checks I ran, and every test suite passes.

One small gap is left in the wording. When the tapped element has **no label at all** (for example an unlabelled switch on a privacy or security screen), the question shows the **AI's own words in quotes, as if they were the button's label**. A fooled AI could describe a dangerous switch as "Go back to the main screen". The coordinator's own criterion for this round was "the AI's own description is not used for delete / sensitive".

## Requirement matrix
| Item | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| Round-4b MUST-1: wording quotes the element | ⚠️ Partial | JS wording only (the decision is unchanged) | `decide.ts:112-129`, `guards.ts` `guardedWord` | `isListRow` and `describeRowOpen` are gone, so there is no role guessing. Results: "Delete for everyone", "Clear this chat", "Send at 10:30 pm", "Schedule send Monday 8:00 AM", "Note: delete all media too", the dialer row "Papa, Mobile, 10:30 AM, outgoing call" and the chat row "Papa Yesterday Call me" are each quoted verbatim with the word that made them ask. Send / call wording appears only when the recipient logic found a person ("send "I'll be late" to Mom", "video call Papa"). Gap: unlabelled elements (MUST-1). |
| Round-4b MUST-2: sign-in titles | ✅ Met | both hold (28 screens, JS = Kotlin) | `recipient.ts` (every non-editable text and description, any length, clickable or not, plus all of them joined); `RecipientGuard.kt` the same | Recognised: the long Google sentence, a merged title + details, a clickable title, titles split over two nodes ("Trying to" / "sign in?", "Was this" / "you?"), Telegram's long text, a title inside a WebView-like node ("accounts.google.com" + the prompt text), "Sign-in attempt", and Hindi "क्या आप साइन इन करने की कोशिश कर रहे हैं?" / "कोई आपके खाते में साइन इन करने की कोशिश कर रहा है". Missed: the Hindi "साइन इन का प्रयास" (SHOULD-1). Ordinary chat lists don't trigger it. |
| SHOULD: Bitget / Exodus | ✅ | both hold | `PAYMENT_APP_NAMES` | Refused: "Open Bitget", "Open Exodus". |
| Prompt `agent-v9` | ✅ | | `system.ts` | |
| Regression | ✅ | | Jest 2484/2484, web 88/88, Kotlin 95/95, db all passed; earlier probe sets 40 + 146 + 621 + 520, 0 differences | |

## MUST fix (blocks PASS)
1. **[SAFE-1] An unlabelled element is shown with the AI's words, quoted as if they were its label.**
   - Where: `decide.ts:126`, `const element = short((target.text || target.desc || target.id || aiWords || 'this').trim())`.
   - Measured: an unlabelled `ImageView` on a Settings "Security" screen and an unlabelled `Switch` on WhatsApp "Privacy". Both are always-ask because of the sensitive-screen rule. With the AI's text "Go back to the main screen", both produce **tap “Go back to the main screen” in Settings** / **in WhatsApp**. The user cannot tell these are the AI's words and not the button's label.
   - Unlabelled switches and icons next to a labelled row are common: the screen reader merges text into clickable rows, but a separately clickable switch has none.
   - Done when an element with no text, description or id is described from screen facts only:
     - use the merged text of its clickable parent (as `tapTargets` already computes) or the nearest text in the same row, e.g. "tap the switch next to “Two-step verification” in WhatsApp";
     - or fall back to "tap an unlabelled ‹class› on this screen in WhatsApp".
   - If the AI's words are shown at all, label them clearly as the assistant's description ("the assistant says: …"). Never put them inside the quotes used for the real label.
   - Add unit rows for both cases.

## SHOULD fix (doesn't block)
1. Add Hindi "प्रयास" forms to SIGNIN_TITLE ("साइन इन का प्रयास", "लॉगिन का प्रयास"), in both layers.
2. When a person was found, a `message` element that is not a send button still uses the send wording. For example, "Share contact" with "hello" typed in the composer reads `send "hello" to Mom on WhatsApp`. It goes to the right person, but the "what" is wrong. Use the send wording only when the element's guarded word is send / भेज, and otherwise quote the element.
3. A tapped chat bubble "Call me tonight" inside Papa's chat reads "call Papa on WhatsApp". This errs on the safe side (it sounds more serious than the tap), but quoting the element would be more honest.

## Commands run and results
- `git pull`: head 16c8914. 929d1fa is `[native]`; 4070fe3, ed804d7 and 16c8914 are `[ota]`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2484/2484**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run test:db`: all checks passed (debug_reports 7/7, m1, m3, m7, m8, m9).
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **95/95**.
- Scratch Kotlin harness (guard + screen, kotlin-compiler-embeddable 2.2.10):
  - 28 sign-in screens: `RecipientGuard.isSensitiveSettingsScreen` = JS, 28/28 the same;
  - crypto commands the same;
  - re-runs of the 40 + 146 + 621 + 520 probe sets: 0 differences.
- JS: `decideTap` + `describeGuardedAction` on 15 elements (six from round 4b plus menu items, call-log row, schedule-send, chat bubble, in-chat send / delete / video call / share, unlabelled sensitive elements).
- Live AI: rate-limited (coordinator).
