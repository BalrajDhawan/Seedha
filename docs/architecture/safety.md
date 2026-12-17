# Safety (SAFE-1 … SAFE-6)

**In short:** You choose, separately for messages/emails, calls and deleting, whether the assistant asks you first ("About to: send 'I'll be late' to Mom on WhatsApp — Confirm / Cancel", the default) or does it by itself with a 3-second Undo on the floating pill. Some limits stay on whatever you choose: it only messages or calls people you named, forwarding and sending to several chats always ask, and privacy/security settings always ask. **Payments are paused** (your decision, 17 Dec 2026): it refuses any task about paying, sending money, UPI, banking or wallets; it never opens payment, UPI, bank or wallet apps; and if a screen shows money anywhere (an amount with ₹, Rs, $ …), it stops and hands the task back to you — even if that is just a chat message (false stops are fine). Passwords, one-time codes and card/UPI/bank details are never touched. Every rule is checked **twice**: by the app (JavaScript, can be updated over the air) and again by the Android part that actually presses the button (Kotlin, needs a new APK). Both layers are tested against the same tables, so they can't drift apart. Everything the assistant did is kept in an activity log on your phone (last 50 tasks), never uploaded.

Diagram: `../diagrams/agent-loop.drawio` (safety checks and the native guard). Code: `src/agent/safety/`, `src/agent/guards.ts`, `src/agent/loop.ts`; native `modules/seedha-agent/android/.../core/guard/`.

## The two layers
| | JavaScript layer (`src/agent/`) | Native layer (`modules/seedha-agent/.../guard/`) |
|---|---|---|
| Runs | In the agent loop, before the app calls the phone | Inside the accessibility service's `tap` / `typeText` / `scroll` / `openApp` / `openIntent` / `readScreen`, on what it is really about to touch |
| Knows | The compact screen the AI saw, the command, the user's settings, remote config | The real window tree: the tapped node, the **clickable parent Android clicks** (with its child labels merged), every clickable under the gesture point, every text in the window (also elements not on screen), other windows (keyboard, overlays); the policy JS pushed before the step (`setSafetyPolicy`) and the command (`setTaskCommand`) |
| Job | Ask the user at the right time, explain refusals to the AI, stop the task cleanly, write the activity log | Refuse anything unsafe even if the JS layer were wrong (bug, bad update, fooled AI) |
| Tests | Jest unit + pretend-phone harness (`tests/harness/safety.test.ts`) + Playwright | Kotlin JVM tests (`SafetyGuardsTest`, `GuardCorpusTest`) |

**Shared tables (`tests/shared/*.tsv`)** are read by both `tests/unit/guardCorpus.test.ts` and `GuardCorpusTest.kt`:
- `money-screen.tsv` — 139 screen texts (92 stop, 47 go) → `stop` / `go` (money detection), including chat messages about money that are marked `stop` **on purpose**;
- `payment-commands.tsv` — 89 commands (English, Hindi, Hinglish; 57 refuse, 32 allow) → `refuse` / `allow`;
- `tap-labels.tsv` — 387 button labels → payment / sensitive / delete / call / message / normal;
- `tap-decisions.tsv` — 37 whole-screen decisions (fixture + command + setting → allow / payment / ask / auto), JS `decideTap` vs Kotlin `TapPolicy.decide`;
- `otp-redaction.tsv`, `typing-cases.tsv`, `recipient-cases.tsv` — SAFE-4 and SAFE-2a.

Jest also checks that the built-in app lists, the recipient word lists and the three payment messages are identical in both layers.

## Payments are paused (SAFE-3 + owner decision 2026-12-17, QUESTIONS 16)
Six review rounds kept finding new ways around *exceptions* in the old payment-button rules (chat messages, "Label: value" cards, first-person requests). The owner decided to pause payments altogether and replace those rules with three simple ones that have **no exceptions**. The PRD text of SAFE-3 ("may only open the app, then stops") is stricter now: payment apps are not opened at all; the PRD wording is left for the owner to update (TRACEABILITY notes it).

| Rule | JavaScript (`src/agent/safety/money.ts`, `guards.ts`, `loop.ts`) | Native (`guard/MoneyGuard.kt`, `TapPolicy`, `ActionGuard`, `AgentAccessibilityService`) |
|---|---|---|
| **1. Payment tasks are refused** before any step: paying, sending / requesting money, UPI, bank, wallet, recharge, refund, buying / ordering, donations, loans / EMI / cards, investing, a payment app's name, or any amount of money in the command ("Rahul ko 500 rupaye bhejo", "पैसे भेजो", "Send 500 to Rahul", "Open PhonePe"). When unsure: refuse. Message: "Payments aren't supported yet, so I can't help with paying, sending money, UPI, banking or wallets." | `isPaymentCommand` at the start of `runAgent` — no screen read, no AI call | `MoneyGuard.isPaymentCommand(taskCommand)`: while such a command is the task, `readScreen` is withheld (`"blocked":"payment"`) and every tap, typing, scroll, app or link is refused |
| **2. Payment, UPI, bank and wallet apps are never opened** (built-in block list, below). `open_app`, quick-action links into them and taps on their names (also launcher icons, "Continue with PhonePe") are refused and the task ends; if one is on screen anyway, the task stops before the AI sees it. Message: "Payments aren't supported yet, so I stopped here. Please finish this yourself." | `loop.ts` (`open_app`, quick actions, screen check), `guards.ts` `PAYMENT_APP_NAMES` | `openApp` / `openIntent` refuse; `readScreen` withholds (`"blocked":"payment"`); `tap` / `typeText` / `scroll` refuse in those apps |
| **3. Money on screen stops the task** (safety net): a money word or currency symbol next to an amount, **anywhere** on the screen — ₹ / Rs / INR / $ / € / £ / USD / rupees / rupaye / रुपये / रु / paise / "/-" with digits (Devanagari digits too); "5 lakh rupees", "₹2k"; "Amount: 500", "Price 499", "राशि 500"; a money verb next to a big amount ("Send 2k", "Transfer 2,000", "Rahul ko 5 lakh bhejo"). Chat messages about money stop it too. Message: "This screen shows money, and payments aren't supported yet, so I stopped here. Please carry on yourself." | After every screen read, before the AI sees it (`screenShowsMoney`); `decideTap` refuses any tap on such a screen | `readScreen` scans every text and description in the window tree (visible or not) and withholds the screen (`"blocked":"money"`); `tap` and `typeText` re-read the window and refuse, fail closed (no window → nothing done). The assistant's own screen is not checked (it shows no payments; past commands in Recent tasks must not stop the next task) |

**Payment buttons** are still refused when tapped, in every mode, even with a Confirm: a label with a payment word or phrase (pay, payment, UPI, buy, purchase, checkout, recharge, donate, place order, order now, send money, gift card, भुगतान, खरीद, पेमेंट, पैसे, रिचार्ज …), a payment app's name, or money — anywhere in the label, at any length (`isPaymentLabel` / `MoneyGuard.isPaymentLabel`). "Payment methods" in Settings, a how-to video titled "How to pay …" or a chat row "Rahul: please pay me back" end the task when tapped: false stops are accepted.

**What was removed** (owner: "switch off payment-specific features rather than fixing their exceptions"): the money / hand-off classifier and every exception in it (speaker-prefix stripping, the first-person "chat message asking you for money" exception, ≤ 4 / ≤ 8-word rules, `NOT_PAYMENT` stripping of app names and settings rows, hand-off detection and its launcher exception), checkout-screen heuristics (`isCheckoutScreen`), the Amazon Pay special case, "open the payment app, then stop", and the 5,525-label money sweep (replaced by `money-screen.tsv`).

**Deliberate limits (owner to confirm, QUESTIONS 17):** view counts without a currency ("10K views", "10 lakh views") are not money — otherwise every YouTube task would stop; a plain number with a send verb ("Send 2 photos") is not money; commands are refused broadly ("Transfer files to laptop", "Message Rahul: I paid the rent" are refused too).

## Button kinds (`guards.ts` / `TapClassifier.kt`)
Labels are folded first (Unicode NFC, Hindi nukta removed, chandrabindu → anusvara, zero-width characters removed, Devanagari digits → 0-9, lower case). JavaScript regex semantics are kept in Kotlin on purpose (ASCII word boundary, JS whitespace).

| Kind | Examples | Rule |
|---|---|---|
| `payment` (SAFE-3) | Pay now, Place order, Buy now, भुगतान करें, "Continue with PhonePe", a "Paytm" icon, Send money, Send ₹500, "Rahul: send me 500 rupees please" | Payment word / phrase, payment app name, or money — anywhere, any length, no exceptions (above) |
| `sensitive` (SAFE-2b/c) | Forward, Broadcast, Block, Report, Leave/Exit group, Submit, Sign out, Uninstall, Resend, Delete my account, Erase all data, फॉरवर्ड | Always asks |
| `delete` | Delete, Remove, Clear chat, Move to bin, Discard, Archive, हटाएँ | User's "Deleting" level |
| `call` | Call, Video call, Voice call, कॉल करें | User's "Calls" level |
| `message` | Send, Post, Share, Reply all, भेजें, bhejo / bhej do (Hinglish, also last) | User's "Messages and emails" level |
| `normal` | Chat rows ("Papa · Yesterday · Call me"), video titles, "Clear search", "End call" | Ordinary tap |

Content descriptions of ≤ 8 words are checked anywhere; longer ones like text; hints such as "Double tap / Click here / Hold to …" are dropped first, and an agreeing answer ("Yes, I want to delete this chat") counts any guarded verb in ≤ 8 words. A YouTube or Gmail row that merely mentions "call" does not ask.

## One tap, step by step (`decideTap` / `TapPolicy.decide`)
1. Kill switch on, or the app on screen is blocked / switched off / a payment app → refused.
2. **Payments paused:** a payment task command, or money anywhere on the screen → refused, the task ends.
3. Classify the tapped element **and** what Android will really click (JS: the smallest listed clickable element that contains it, with the texts inside; native: the real clickable parent with merged child labels). The worst kind wins. Payment → refused in every mode, the task ends.
4. On an account / privacy / security screen (title like Privacy, Security, Accounts, Passwords, Permissions, Last seen, …; or a system permission dialog) every tap except back / up / search / menu is `sensitive`.
5. A send or call on a "Forward to…" / "Send to…" picker, with two or more chats ticked, or **in a group chat** (header lists members "…, You" or 3+ comma-separated names, a member count or "group info"; owner decision, provisional — QUESTIONS 13) → `sensitive` (SAFE-2b).
6. For messages and calls, the recipient is read from the screen header by element id (chat title, "To" field, dialer number, call screen name) and compared with **the recipient phrase of the command**: the words after to / tell / message / call / WhatsApp / email … (or before "ko" / "को") up to a stop word; quoted text and everything after a colon are the message, not names. **Only one place in the command may name recipients**: "Tell Mom to call Priya" names people in two places, so nobody counts as named and it asks. The name on screen must equal that phrase **word for word, in full** — only punctuation and emoji are dropped (also when glued on: "Mom❤️" = "Mom"); family words match as whole names (Mom = Mummy = माँ, Papa = Dad, Bhai, Didi; "Papa 2", "Papa Office" ≠ "Papa"; "Rahul Group" ≠ "Rahul"), or the phone number (last 10 digits) / whole email address. Not named or not visible → asks; the pill says "<name> wasn't named in your command." and the default answer is No (QUESTIONS 11).
7. Needs confirmation = `sensitive`, or the user's level is Ask first, or (message/call) the person is not named. Otherwise Fully automatic.

**Ask first:** the AI must call `request_confirmation` with the button's index. The pill shows `About to: send "I'll be late" to Mom on WhatsApp` / `Button: "Send"` (+ the reason if a SAFE-2 limit applies), built from screen facts, not the AI's words. On Confirm, the native module records a **grant for exactly that element on that step** (`GrantStore`: the clickable node + its merged labels + the snapshot id; the next screen read carries it on once, a second read ends it; any other action — typing, scrolling, back, home, opening an app or link, another tap — ends it; one tap; at most 2 minutes). The next tap must hit the same element in both layers; any other guarded tap is refused natively with a message starting `[confirm]`. On the pill, **Cancel (No)** is the prominent button and gets the screen reader's focus; no answer = Cancel.

**Fully automatic:** no question. The native tap shows `send "I'll be late" to Mom on WhatsApp — In 3 s, tap Undo to stop it` on the pill and waits 3 seconds; Undo (or STOP) cancels, the task ends with "Undone — nothing was sent, called or deleted." After the countdown the native guard decides again on the screen as it is then (money that appeared meanwhile stops it too). The Undo countdown can be switched off (then the tap happens at once). If the native guard sees a reason to ask that JS did not (e.g. a different header), it refuses with `[confirm]`, and the loop asks the user properly next time.

**Fail closed:** if the active window cannot be read, the tapped element is in another window, or the clickable parent is not in the fresh tree, the tap is refused ("screen changed, read again"). Typing is refused when the window cannot be read for money.

**Gesture fallback:** if Android's click action fails, a tap gesture at the centre is used only if nothing under that point is more dangerous than what was decided, and no other window (keyboard, system bar, overlay — including our pill) covers it.

## Apps (`lists.ts` / `SafetyLists.kt` + `SafetyPolicy.kt`)
- **Payment, UPI, wallet, banking and broker apps — a block list** (Google Pay, Google Wallet, PhonePe, Paytm, BHIM, MobiKwik, Freecharge, CRED, Samsung Wallet, PayPal, SBI YONO, SBI, HDFC, PayZapp, ICICI iMobile, Axis, Kotak, BoB World, PNB ONE, Navi, super.money, Zerodha Kite, Groww, and the Amazon shopping app because it hosts Amazon Pay — 24 built in): never opened, never read (`"blocked":"payment"`), never touched; on screen, the task stops.
- **Password managers and authenticators** (Google Authenticator, Microsoft Authenticator, Authy, Bitwarden, 1Password, LastPass, … 24 built in): never opened (`BLOCKED_APP`), never read (`"blocked":"secret"`), never touched.
- **Remote config** `payment_apps` / `blocked_apps` **add** to the built-in lists; nothing can remove a built-in entry. **Users** add apps in Settings → Safety (Play Store link or package name) — "Payment and banking (never opened)" or "Blocked".
- Package names that could not be checked against Google Play from the build sandbox are marked "unverified" in both lists; the owner reviews the block list at phone checkpoint 3 (QUESTIONS 12).

## Secrets (SAFE-4, `secrets.ts` / `SecretGuard.kt`)
- Never typed into password fields (flag `p`), nor into fields for PIN, OTP, CVV, card number, expiry, UPI ID / VPA, account number, IFSC, IBAN (field id, description and hint are checked; "PIN code" for addresses is fine).
- Never typed: a 4–8 digit code, a card number (Luhn check), a UPI ID (`name@bank`), an IFSC code — and since round 2 also **inside a sentence** ("My OTP is 482913", "Card 4111 1111 1111 1111"). A plain number is typed only where it fits (round 3): a 4-digit year in a search box, a 5–6 digit postal code in a PIN-code / ZIP field, a 10+ digit number in a phone field, an amount in an amount field — never a bare code into a search box.
- One-time codes are hidden: Devanagari digits are folded to 0–9 first; the native screen reader replaces 4–8 digit groups (also "48 29 13") (also "4 8 2 9", which is never typed into any field) in any text that mentions a code (OTP, verification, login, PIN, password, key, do not share, not to be shared, ओटीपी, कोड, लॉगिन, …), a text that is only a 6–8 digit number, and — on a screen that talks about codes — any bare 4–8 digit text, with `[code hidden]`; the JS formatter does it again.

## Kill switches (SAFE-5)
`kill_switches.agent_disabled`, `quick_actions_disabled` and `app_targets_disabled` from remote config are read live before **every** step (JS) and pushed to the native guard before every step, so a switch fetched mid-task applies from the next step. Natively, `agentDisabled` refuses every action; a switched-off app is refused for `openApp`, quick-action intents into it (target packages from the intent's package and host), and any action on its screen.

## Activity log (SAFE-6, `activity.ts`, `history.ts`, `src/app/activity.tsx`)
Every step becomes one plain line ("Tapped "Send" — confirmed by you", "Typed "I'll be late" into "Message"", "Tapped "Pay now" — refused: payment", "Opened PhonePe — refused: payment app"), stored with the task in the on-device history (AsyncStorage, last 50 tasks). It keeps the button's own short label (≤ 5 words; a longer label — a whole chat row or email subject — is written as "an item in the list"), the user's typed words and the AI's confirmation wording; no other screen contents. Viewable in Settings → Activity log (also from Safety and Recent tasks), clearable there, wiped by "Delete my account", never in debug reports, exports or the backend (a test checks no upload path reads it).

## Settings (`settings.ts`, `src/app/safety.tsx`)
`safety.settings.v1` in AsyncStorage: `levels` (message / call / delete: `ask` | `auto`, default `ask`), `undo` (default on), `paymentApps`, `blockedApps`. Anything unreadable becomes the safe default. The screen lists the always-on limits in plain words.

## Known limits (honest)
- The per-quick-action kill switch is enforced in JS only (the native side sees intents, not tool names; its intents are limited by `IntentGuard` anyway).
- Recipient detection uses element ids of common apps (WhatsApp, Messages, Gmail, the dialer, the practice app); in other apps the recipient is "not visible", so Fully automatic falls back to asking. Real-app ids are checked at phone checkpoint 3.
- The built-in app lists hold only well-known package names; more come through remote config.
- Money written without any currency or money word ("500" alone next to "Send") is not detected on a screen; real payment screens show ₹ / Rs, and payment commands are refused before they start.
- A label the rules miss would still be shown to the AI, but the native guard decides on the same rules — the shared tables are how new misses are added to both.
