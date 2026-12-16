# Safety (SAFE-1 … SAFE-6)

**In short:** You choose, separately for messages/emails, calls and deleting, whether the assistant asks you first ("About to: send 'I'll be late' to Mom on WhatsApp — Confirm / Cancel", the default) or does it by itself with a 3-second Undo on the floating pill. Some limits stay on whatever you choose: it only messages or calls people you named, forwarding and sending to several chats always ask, privacy/security settings always ask, payments are never made, and passwords, one-time codes and card/UPI/bank details are never touched. Every rule is checked **twice**: by the app (JavaScript, can be updated over the air) and again by the Android part that actually presses the button (Kotlin, needs a new APK). Both layers are tested against the same tables, so they can't drift apart. Everything the assistant did is kept in an activity log on your phone (last 50 tasks), never uploaded.

Diagram: `../diagrams/agent-loop.drawio` (safety checks and the native guard). Code: `src/agent/safety/`, `src/agent/guards.ts`, `src/agent/loop.ts`; native `modules/seedha-agent/android/.../core/guard/`.

## The two layers
| | JavaScript layer (`src/agent/`) | Native layer (`modules/seedha-agent/.../guard/`) |
|---|---|---|
| Runs | In the agent loop, before the app calls the phone | Inside the accessibility service's `tap` / `typeText` / `scroll` / `openApp` / `openIntent` / `readScreen`, on what it is really about to touch |
| Knows | The compact screen the AI saw, the command, the user's settings, remote config | The real window tree: the tapped node, the **clickable parent Android clicks** (with its child labels merged), every clickable under the gesture point, other windows (keyboard, overlays); the policy JS pushed before the step (`setSafetyPolicy`) and the command (`setTaskCommand`) |
| Job | Ask the user at the right time, explain refusals to the AI, stop the task cleanly, write the activity log | Refuse anything unsafe even if the JS layer were wrong (bug, bad update, fooled AI) |
| Tests | Jest unit + pretend-phone harness (`tests/harness/safety.test.ts`) + Playwright | Kotlin JVM tests (`SafetyGuardsTest`, `GuardCorpusTest`) |

**Shared tables (`tests/shared/*.tsv`)** are read by both `tests/unit/guardCorpus.test.ts` and `GuardCorpusTest.kt`: 365 button labels plus the money sweep `money-sweep.tsv` (5,525 labels incl. prefixed and merged-card shapes) run in both layers (every label from the M4 and M5 reviews, Hindi variants, hand-off and money buttons) with the expected kind, 33 one-time-code redactions, 61 typing cases, 65 recipient cases, and (round 2) `tap-decisions.tsv` — 31 whole-screen decisions (fixture + command + setting → allow / payment / ask / auto) compared between JS `decideTap` and Kotlin `TapPolicy.decide` (both classify the containing clickable element). A Jest test also checks the recipient word lists are identical in both layers. A Jest test also checks the built-in app lists are identical in `lists.ts` and `SafetyLists.kt`, and that the payment message and the `[confirm]` marker match.

## Button kinds (`guards.ts` / `TapClassifier.kt`)
Labels are folded first (Unicode NFC, Hindi nukta removed, chandrabindu → anusvara, zero-width characters removed, lower case). JavaScript regex semantics are kept in Kotlin on purpose (ASCII word boundary, JS whitespace).

| Kind | Examples | Rule |
|---|---|---|
| `payment` (SAFE-3) | Pay now, Proceed to pay ₹499, Place order, भुगतान करें, "Continue with PhonePe", a "Paytm" option tile, Send money, Send ₹500, Tip ₹20, पैसे भेजें | Strong phrases at any length; generic words (pay, buy, UPI, …) only in short labels or first/last word; hand-off = a payment-app name in a label of ≤ 4 words, or "Continue/Proceed/Pay with <app>" (not on a launcher, where opening the app is allowed); round 2–4: money phrases, "send gift card", any label of ≤ 4 words with an amount (₹ / Rs / INR / $ / € / £ before it, or rupees / रुपये / रु / "/-" after it; Devanagari digits folded), and a money verb (send, pay, request, transfer, tip, gift, collect, bhejo, भेजें, दें …) plus an amount (also lakh / crore / k / USD / "2,000") in ≤ 8 words, at any length when the label starts or ends with the verb, or with a money verb / payment word within 3 words of a number (round 5); "<label>: " prefixes are stripped first, and the only exception is a first-person request in more than 4 words ("Rahul: send me 500 rupees please") |
| `sensitive` (SAFE-2b/c) | Forward, Broadcast, Block, Report, Leave/Exit group, Submit, Sign out, Uninstall, Resend, Delete my account, Erase all data, फॉरवर्ड | Always asks |
| `delete` | Delete, Remove, Clear chat, Move to bin, Discard, Archive, हटाएँ | User's "Deleting" level |
| `call` | Call, Video call, Voice call, कॉल करें | User's "Calls" level |
| `message` | Send, Post, Share, Reply all, भेजें, bhejo / bhej do (Hinglish, also last) | User's "Messages and emails" level |
| `normal` | Chat rows ("Papa · Yesterday · Call me"), video titles, "Clear search", "End call", "Payment methods" | Ordinary tap |

Content descriptions of ≤ 8 words are checked anywhere; longer ones like text; hints such as "Double tap / Click here / Hold to …" are dropped first, and an agreeing answer ("Yes, I want to delete this chat") counts any guarded verb in ≤ 8 words (round 5). Every remaining exception branch and why it is safe is listed in DECISIONS (M5 round 5) (STATUS item 23: a YouTube or Gmail row that merely mentions "call" no longer asks), after dropping an accessibility hint "Double tap to …".

## One tap, step by step (`decideTap` / `TapPolicy.decide`)
1. Kill switch on, or the app on screen is blocked / switched off / a payment app → refused.
2. Classify the tapped element **and** what Android will really click (JS: the smallest listed clickable element that contains it, with the texts inside; native: the real clickable parent with merged child labels). The worst kind wins.
3. Payment → refused in every mode; the task ends with "Payments aren't automated — please finish this yourself."
4. On an account / privacy / security screen (title like Privacy, Security, Accounts, Passwords, Permissions, Last seen, …; or a system permission dialog) every tap except back / up / search / menu is `sensitive`.
5. A send or call on a "Forward to…" / "Send to…" picker, with two or more chats ticked, or **in a group chat** (header lists members "…, You" or 3+ comma-separated names, a member count or "group info"; owner decision, provisional — QUESTIONS 13) → `sensitive` (SAFE-2b).
6. For messages and calls, the recipient is read from the screen header by element id (chat title, "To" field, dialer number, call screen name) and compared with **the recipient phrase of the command** (round 2): the words after to / tell / message / call / WhatsApp / email … (or before "ko" / "को") up to a stop word; quoted text and everything after a colon are the message, not names. **Only one place in the command may name recipients** (round 3): "Tell Mom to call Priya" names people in two places, so nobody counts as named and it asks. The name on screen must equal that phrase **word for word, in full** — no word of the on-screen name is dropped, only punctuation and emoji (also when glued on: "Mom❤️" = "Mom") (family words match as whole names: Mom = Mummy = माँ, Papa = Dad, Bhai, Didi; "Papa 2", "Papa Office" ≠ "Papa"; "Rahul Group" ≠ "Rahul"), or the phone number (last 10 digits) / whole email address. Not named or not visible → asks; the pill says "<name> wasn't named in your command." and the default answer is No (QUESTIONS 11).
7. Needs confirmation = `sensitive`, or the user's level is Ask first, or (message/call) the person is not named. Otherwise Fully automatic.

**Ask first:** the AI must call `request_confirmation` with the button's index. The pill shows `About to: send "I'll be late" to Mom on WhatsApp` / `Button: "Send"` (+ the reason if a SAFE-2 limit applies), built from screen facts, not the AI's words. On Confirm, the native module records a **grant for exactly that element on that step** (`GrantStore`: the clickable node + its merged labels + the snapshot id; the next screen read carries it on once, a second read ends it; any other action — typing, scrolling, back, home, opening an app or link, another tap — ends it; one tap; at most 2 minutes). The next tap must hit the same element in both layers; any other guarded tap is refused natively with a message starting `[confirm]`. On the pill, **Cancel (No)** is the prominent button and gets the screen reader's focus; no answer = Cancel.

**Fully automatic:** no question. The native tap shows `send "I'll be late" to Mom on WhatsApp — In 3 s, tap Undo to stop it` on the pill and waits 3 seconds; Undo (or STOP) cancels, the task ends with "Undone — nothing was sent, called or deleted." After the countdown the native guard decides again on the screen as it is then. The Undo countdown can be switched off (then the tap happens at once). If the native guard sees a reason to ask that JS did not (e.g. a different header), it refuses with `[confirm]`, and the loop asks the user properly next time.

**Fail closed (round 2):** if the active window cannot be read, the tapped element is in another window, or the clickable parent is not in the fresh tree, the tap is refused ("screen changed, read again").

**Gesture fallback (review SHOULD-3):** if Android's click action fails, a tap gesture at the centre is used only if nothing under that point is more dangerous than what was decided, and no other window (keyboard, system bar, overlay — including our pill) covers it.

## Apps (`lists.ts` / `SafetyLists.kt` + `SafetyPolicy.kt`)
- **Payment, UPI, wallet, banking, broker apps** (Google Pay, PhonePe, Paytm, BHIM, CRED, SBI YONO, HDFC, ICICI, … 20 built in): the agent may open them; at the next screen the task stops with the payment message. Their screens are withheld natively (`"blocked":"payment"`, no elements) and nothing is tapped, typed or scrolled there.
- **Password managers and authenticators** (Google Authenticator, Microsoft Authenticator, Authy, Bitwarden, 1Password, LastPass, … 24 built in): never opened (`BLOCKED_APP`), never read (`"blocked":"secret"`), never touched.
- **Remote config** `payment_apps` / `blocked_apps` **add** to the built-in lists; nothing can remove a built-in entry (STATUS item 7). **Users** add apps in Settings → Safety (Play Store link or package name).
- **Checkout screens** (SAFE-3) in other apps: a UPI / card field; an Amazon Pay screen (Amazon Pay lives inside the Amazon shopping app, which is not blocked); a price next to a payment-app hand-off; or a price next to a short Pay / Place order button on a screen titled cart / checkout / payment → the task stops on arrival, before the AI sees the screen. A product page with a price and "Buy now" is not a checkout screen: browsing goes on, the Buy tap is refused.
- Package names that could not be checked against Google Play from the build sandbox are marked "unverified" in both lists; the owner checks them at phone checkpoint 3 (QUESTIONS 12).

## Secrets (SAFE-4, `secrets.ts` / `SecretGuard.kt`)
- Never typed into password fields (flag `p`), nor into fields for PIN, OTP, CVV, card number, expiry, UPI ID / VPA, account number, IFSC, IBAN (field id, description and hint are checked; "PIN code" for addresses is fine).
- Never typed: a 4–8 digit code, a card number (Luhn check), a UPI ID (`name@bank`), an IFSC code — and since round 2 also **inside a sentence** ("My OTP is 482913", "Card 4111 1111 1111 1111"). A plain number is typed only where it fits (round 3): a 4-digit year in a search box, a 5–6 digit postal code in a PIN-code / ZIP field, a 10+ digit number in a phone field, an amount in an amount field — never a bare code into a search box.
- One-time codes are hidden: Devanagari digits are folded to 0–9 first; the native screen reader replaces 4–8 digit groups (also "48 29 13") (also "4 8 2 9", which is never typed into any field) in any text that mentions a code (OTP, verification, login, PIN, password, key, do not share, not to be shared, ओटीपी, कोड, लॉगिन, …), a text that is only a 6–8 digit number, and — on a screen that talks about codes — any bare 4–8 digit text, with `[code hidden]`; the JS formatter does it again.

## Kill switches (SAFE-5)
`kill_switches.agent_disabled`, `quick_actions_disabled` and `app_targets_disabled` from remote config are read live before **every** step (JS) and pushed to the native guard before every step, so a switch fetched mid-task applies from the next step. Natively, `agentDisabled` refuses every action; a switched-off app is refused for `openApp`, quick-action intents into it (target packages from the intent's package and host), and any action on its screen.

## Activity log (SAFE-6, `activity.ts`, `history.ts`, `src/app/activity.tsx`)
Every step becomes one plain line ("Tapped "Send" — confirmed by you", "Typed "I'll be late" into "Message"", "Tapped "Pay now" — refused: payment"), stored with the task in the on-device history (AsyncStorage, last 50 tasks). It keeps the button's own short label (≤ 5 words; a longer label — a whole chat row or email subject — is written as "an item in the list"), the user's typed words and the AI's confirmation wording; no other screen contents. Viewable in Settings → Activity log (also from Safety and Recent tasks), clearable there, wiped by "Delete my account", never in debug reports, exports or the backend (a test checks no upload path reads it).

## Settings (`settings.ts`, `src/app/safety.tsx`)
`safety.settings.v1` in AsyncStorage: `levels` (message / call / delete: `ask` | `auto`, default `ask`), `undo` (default on), `paymentApps`, `blockedApps`. Anything unreadable becomes the safe default. The screen lists the always-on limits in plain words.

## Known limits (honest)
- The per-quick-action kill switch is enforced in JS only (the native side sees intents, not tool names; its intents are limited by `IntentGuard` anyway).
- Recipient detection uses element ids of common apps (WhatsApp, Messages, Gmail, the dialer, the practice app); in other apps the recipient is "not visible", so Fully automatic falls back to asking. Real-app ids are checked at phone checkpoint 3.
- The built-in app lists hold only well-known package names; more come through remote config.
- A label the rules miss would still be shown to the AI, but the native guard decides on the same rules — the shared table is how new misses are added to both.
