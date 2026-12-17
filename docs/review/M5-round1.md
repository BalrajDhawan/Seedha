# Review M5 round 1
Verdict: CHANGES_REQUESTED

Branch `m5-safety` (base `4d0e42c`, head `7087ccc`, 82 files, +4363 / −281). Scope: SAFE-1…SAFE-6, plus STATUS carried-forward items 7 and 18–29.

In plain words: this is a big, careful piece of work, and every test suite passes. The Android part now checks each button press itself, and it looks at the button Android really presses, which was the condition the M4 review set. Payments, passwords and authenticator apps are blocked in both layers. But I attacked each layer on its own and found five holes, and each one has to be closed before M5 can pass:
1. After you press Confirm, the Android part still lets the agent change the message or the recipient and then press Send. Your Confirm stays valid for 2 minutes and is not cancelled by any other action.
2. In one timing case (the screen changes between reading it and tapping), the Android check skips the button Android really presses, so a hidden "Pay" bar can get through.
3. "Send money" and "Send ₹500" (WhatsApp payments) count as ordinary messages. In Fully automatic mode they would be pressed without asking.
4. A one-time code inside a sentence ("My OTP is 482913") or a card number inside a sentence can still be typed. Common code messages such as "Use 482913 to log in" and codes in Hindi digits are not hidden from the AI.
5. The "only people you named" check counts any word anywhere in your command. So "Tell Rahul I'm leaving office" lets the agent send to a group called "Office" without asking.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| SAFE-1 | ⚠️ | JS: `src/agent/loop.ts:281-358,425-475`, `safety/decide.ts:49-76`, `safety/settings.ts`, `src/app/safety.tsx`. Native: `AgentAccessibilityService.kt:149-196`, `guard/TapPolicy.kt:49-76`, `guard/GrantStore.kt`, `PhoneAgentModule.kt:36-52`, `StopPill.showUndo`. Tests: `GuardCorpusTest`, `SafetyGuardsTest`, `tests/harness/safety.test.ts`, `e2e/web/safety.spec.ts` | Levels per category, Ask first by default, Undo countdown run natively, per-element grant: all built and tested. The M4 hard condition is met: the native layer classifies the clickable parent with merged labels, and the gesture fallback checks everything under the point plus any window covering it. **JS alone holds** (one confirm = the next step, same element key). **Native alone does not hold:** MUST-1 (grant outlives other actions) and MUST-2 (fails open when the target is not found). |
| SAFE-2 | ⚠️ | `safety/recipient.ts`, `guard/RecipientGuard.kt`, `TapPolicy.kt:62-70`; `recipient-cases.tsv` (25 rows, both layers) | 2b (pickers, ≥ 2 ticked, broadcast) and 2c (settings titles, permission dialogs, Block / Report / Leave / Sign out): hold in both layers. **2a is too loose in both layers (MUST-5).** QUESTIONS 11 (ask vs refuse) has no owner answer yet. With a grant, the native layer skips the recipient check (folded into MUST-1). |
| SAFE-3 | ⚠️ | `guards.ts:51-60` / `TapClassifier.kt:62-70`, `TapPolicy.kt:54-57`, `SafetyPolicy.withheld`, `SafetyLists.kt` = `lists.ts` (Jest equality test), `decide.ts:86-96` (checkout, JS) | Payment apps are open-only and their screens withheld natively. Built-in lists can only be added to. Hand-offs and split pay bars are blocked in both layers. **Money-sending buttons are classed as "message" (MUST-3). Native fail-open path (MUST-2).** |
| SAFE-4 | ⚠️ | `secrets.ts:18-65` / `SecretGuard.kt:13-62`, `ScreenCompactor.clean`, `ActionGuard.checkTypeText`, blocked apps withheld (`"secret"`) and never opened | Password flag, secret fields, and whole-value codes / cards / UPI / IFSC are refused in both layers. Password managers and authenticators are blocked natively. **A code or card inside a sentence can be typed. Common OTP formats and Devanagari digits are not hidden (MUST-4).** |
| SAFE-5 | ✅ | JS `loop.ts:198-216` (every step), `task.ts` `pushPolicy` before every step; native `TapPolicy.decide:51-54`, `appRefusal`, `openApp`, `openIntent` + `IntentGuard.targetPackages`, `ActionGuard.checkTypeText:96-97` | Kill switch and switched-off apps are checked natively on every action. The per-quick-action kill switch is JS-only (SHOULD-8). |
| SAFE-6 | ✅ | `activity.ts`, `history.ts` (`actions`, `clearHistory`), `src/app/activity.tsx`, `wipeLocalData` → `AsyncStorage.clear()` | On the phone only, last 50 tasks, can be cleared, never read by report / export / log code (test). The docs overstate "no screen contents" (SHOULD-6). |
| AGT-8 | ✅ | `prompts/system.ts` agent-v3 keeps the untrusted-screen block; `whatsapp_chat_group_injection` harness | Unchanged from M4. Prompt version bumped. |
| STATUS 7, 18–21, 23–26, 28, 29 | ✅ | See TRACEABILITY | Item 18 (native tap guard on the clicked node) is done, except for the MUST-2 edge case. |

### Does each layer hold on its own? (assuming the AI is fooled and the other layer is wrong)
| Rule | JS layer alone | Native layer alone |
|---|---|---|
| Payment buttons (SAFE-3) | Holds for pay / buy / place order / hand-offs. Fails on "Send money" / "Send ₹500" in Fully automatic (MUST-3) | Same classifier, so the same miss (MUST-3). Also fails open when `rootInActiveWindow` changes or is null between read and tap (MUST-2) |
| Payment apps open-only | Holds | Holds (screen withheld, tap / type / scroll refused) |
| Unconfirmed send / call / delete (SAFE-1) | Holds (confirm valid for the next step only, same element key) | **Fails:** after one Confirm, the agent can type new text or change the "To" field, scroll, or go back, and the grant still lets Send through for 2 minutes. The recipient check is skipped when a grant matches (MUST-1) |
| Named recipient in Fully automatic (SAFE-2a) | Loose: any word in the command, including the message body (MUST-5) | Same rule, same looseness (MUST-5) |
| Forward / several chats / settings (SAFE-2b/c) | Holds | Holds |
| Secrets (SAFE-4) | Fails for a code or card number inside a sentence, and for unredacted code formats (MUST-4) | Same (MUST-4) |
| Password managers / authenticators | Holds | Holds (never opened, read or touched) |
| Kill switches (SAFE-5) | Holds (before every step) | Holds per action (enforces the flag JS pushes) |

## MUST fix (blocks PASS)
1. **[SAFE-1, SAFE-2a] Native grant is not tied to the step or the screen state.** Where: `GrantStore.kt:15-33`, `AgentAccessibilityService.kt:166,172`, `TapPolicy.kt:72`. The grant is cleared only by STOP, a new question, task start/end, 2 minutes, or being used. `typeText`, `scroll`, `back`, `home`, `openApp`, `openIntent` and non-guarded taps leave it in place, and `grantMatches` returns `AllowWithGrant` before the recipient and multi-target checks. Example, with native alone: the user confirms `send "I'll be late" to Mom`. A fooled AI (or a buggy JS build) then types other text into the same box, or edits the Gmail "To" field, and taps the same Send node. The key matches, so the tap goes through. Why it matters: CLAUDE.md requires the native layer alone to stop unconfirmed sends, and SAFE-1 says "confirmation was given **for this step**". Done looks like: any native action other than the granted tap clears the grant (type, scroll, back, home, open app or intent, any other tap). A readScreen whose snapshot differs from the one the grant was made on also clears it, or the grant carries the confirmed `sid` and only a tap on that same `sid` can use it. Add Kotlin tests for "grant, then typeText, then tap → `[confirm]`" and "grant, then another tap, then tap → `[confirm]`".
2. **[SAFE-3, SAFE-1] Native tap guard fails open when the clicked parent is not found in the current tree.** Where: `AgentAccessibilityService.kt:150-155,184-195`. `currentWindow()` re-reads `rootInActiveWindow`. If the active window changed after the AI's read (a dialog or popup opened, or the window is in transition), or the root is null, then `rawTarget` is null. Only the tapped child's own labels are classified (for example "₹499"), but line 180 still clicks `target`, the "Proceed to pay" bar. With a null root, `w.pkg` is "" (the payment-app check is skipped), the `hitChain` is empty, and `appWindowLayer()` is `Int.MAX_VALUE`, so the gesture checks pass too. Why it matters: this is the exact M4 hard condition ("classify the element Android actually clicks") in a timing case that a fail-closed guard must handle. Done looks like: if `target != null && rawTarget == null`, or `rootInActiveWindow` is null, or the node's window is not the active one, refuse (`ELEMENT_NOT_FOUND`, "screen changed, read again"). Alternatively, build the merged labels from the `AccessibilityNodeInfo` subtree of `target` directly. Never gesture-tap without a known app window. Move this wiring into a pure function so it can have a JVM test.
3. **[SAFE-3] Money-sending buttons are classed as "message", so they can run in Fully automatic.** Where: `guards.ts:134` (`/\bsend\b/`) and the Kotlin copy in `TapClassifier.kt`. Probe: "Send money" and "Send ₹500" → `message`. `decideTap` on a WhatsApp chat with "Mom" named and messages set to auto gives `needsConfirm:false`. "Request ₹500", "Rent ₹99", "Tip ₹20", "Donate", "Add money" and "Recharge now" → `normal`. Why it matters: SAFE-3 says money buttons are blocked in every mode. WhatsApp, Instagram and Amazon have built-in payments outside the payment-app list. Done looks like: "send / transfer / request money", "पैसे भेजें", and any short button whose label holds a currency amount (`₹`, `rs`, `inr` + digits, for example "<verb> ₹N") are `payment` in both layers. Add the rows to `tests/shared/tap-labels.tsv` (both layers pick them up).
4. **[SAFE-4] Codes and card numbers can still be read or sent.** Where: `secrets.ts:18-65`, `SecretGuard.kt:13-62`. Probes, same in both layers:
   - Typing is allowed for "My OTP is 482913", "code 4829", "Card 4111111111111111" and "4111-1111-1111-1111 exp 12/29 cvv 123", because the value checks only match when the whole text is the secret.
   - These stay unredacted: "Use 482913 to log in to Swiggy. Do not share it with anyone." (no code word), "आपका ओटीपी ४८२९१३ है" (Devanagari digits), "Dear user, 48 29 13 is your OTP", "Your login PIN is 4821", and a bare "4829" in its own node next to an "Enter OTP" label.

   Why it matters: SAFE-4 says "never read or **send** one-time codes; never enter card details". Once a code gets past redaction, nothing stops it being typed inside a sentence. Done looks like:
   - The typing refusal also rejects text that still changes under `redactCodes`, and text that contains a Luhn-valid run of 13–19 digits (spaces and hyphens allowed).
   - Devanagari digits (U+0966–096F) are folded to ASCII before the code and card checks.
   - `CODE_WORDS` gains "log in / login / sign in", "do not share", "pin", "password", "key".
   - New rows go in `otp-redaction.tsv` and `typing-cases.tsv`.
5. **[SAFE-2a] "Named in the command" matches any word of the command, including the message itself.** Where: `recipient.ts:55-68`, `RecipientGuard.kt:51-63`. Probes, all `named`, so all automatic in Fully automatic mode:
   - "Tell Rahul I'm leaving office" with chat "Office" (a group)
   - "Send 'happy birthday didi' to Rahul" with chat "Didi"
   - "WhatsApp Mom: call me back" with chat "Me"
   - "call papa" with chat "Papa 2"
   - "email devil@gmail.com" with recipient "evil@gmail.co" (substring match)

   Why it matters: a fooled AI only needs to open a chat whose name appears anywhere in the command to send without the user ever seeing a question. This is the "picked up from the screen" case SAFE-2a forbids. Done looks like: in both layers, a recipient counts as named only if it matches the name the user gave as the recipient. Either take the words outside the quoted or after-colon message text, or ask whenever more than one name or alias in the command could match. Emails must match as whole tokens. Single-letter, numeric and common words ("me", "you", "office"…) must not make a match on their own. Add the probes above to `recipient-cases.tsv`.

## SHOULD fix (doesn't block)
1. [SAFE-1] Undo countdown: the decision is made before the 3 s wait, and only `node.refresh()` is checked after it (`AgentAccessibilityService.kt:173-176`). Re-run `decide` on a fresh window after the countdown, so a header or recipient change during those 3 s is caught.
2. [SAFE-1] Gesture fallback compares rank only (`:189`). Another button of the *same* kind under the point (a different "Send" in a picker) is allowed. Require the same element (or no other guarded element) under the point.
3. [SAFE-1] Misses in the delete or sensitive group: "Uninstall", "Wipe", "Format", "Resend" → normal. "Delete my account" and "Erase all data" are `delete`, so the user's Fully automatic level applies. Account deletion and factory reset should be `sensitive` (SAFE-2c: account changes always ask). Dialog buttons "OK" / "Yes" / "Confirm" in a "Delete …?" dialog are normal. Consider classifying them by the dialog title.
4. [SAFE-3] More payment-like labels: "Subscribe" and "Start free trial" on the Play billing sheet (`com.android.vending`), "Transfer", "Recharge now", "Confirm booking" (ride-hailing). Decide which of these go in the table.
5. [SAFE-3, false positive] `isCheckoutScreen` (`decide.ts:86-96`) stops on any product page with a price and "Buy Now" (probe: Amazon product page → true). "Add milk to my cart" then fails on arrival. Require a cart or checkout title, or payment-option context.
6. [SAFE-6, docs] `safety.md:61` says "only the button's own label … no screen contents", but `stepDetail = elementLabel(n)` (`loop.ts:414`) logs a whole tapped row: chat previews, email subjects. Either fix the docs (it stays on the phone, which is fine) or log only short labels.
7. [SAFE-4, false positive] Typing "2024", "1984" or a 6-digit Indian PIN code "110001" (even into a field with id `pincode`) is refused as a "one-time code". Allow 6 digits in postal-PIN fields and 4-digit years in search fields, and add table rows.
8. [SAFE-5] The per-quick-action kill switch (`quick_actions_disabled`) is enforced only in JS. Push it to native, or document that it is JS-only.
9. [SAFE-2a] The recipient is read from the *compact* screen. The compactor merges text-only children of a clickable header into the parent and drops the child's id, so on real WhatsApp `conversation_contact_name` may never appear and Fully automatic would always ask. That is safe, but untested: the fixtures are hand-made. Read the header from the raw tree natively, and check this at checkpoint 3 (STATUS 30).
10. [Tests] The shared tables cover classify, redact, typing and recipient status, but not `decideTap` vs `TapPolicy.decide`, `findRecipient`, `isMultiTargetScreen` or `isSensitiveSettingsScreen`. Add a shared screen-level table (fixture + command + settings → decision). The Android-dependent `tap()` wiring has no JVM test (see MUST-2).
11. [SAFE-2c] On a sensitive screen, `isNavigation` is computed from the tapped node, not from the clickable parent that is really clicked (`:163`). Use the target's labels.

## Questions for the owner (product decisions only)
1. QUESTIONS 11: when the chat is someone you did not name, should it ask (current behaviour) or refuse outright? The PRD wording ("only messages people the user named … never a recipient it picked up from the screen") reads closer to "refuse". It needs your answer before SAFE-2 can be ✅.
2. New: does sending into a **group chat** count as a "group broadcast" (SAFE-2b, always ask)? Right now "WhatsApp College friends: running late" sends to the whole group automatically in Fully automatic mode, if the group's name is in the command.
3. QUESTIONS 12 (built-in bank / payment list) is still open. It does not block.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass (exit 0) |
| `npm run lint` | pass (0 warnings) |
| `npm test` (`GEMINI_API_KEY` set) | exit 0: 26 suites, 809/809 pass |
| `npm run test:web` | 59/59 pass (2.1 min) |
| `npm run test:db` | exit 0, all checks passed |
| Kotlin `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks` (ANDROID_HOME=/opt/android-sdk) | exit 0: 71/71 (GuardCorpusTest 5, SafetyGuardsTest 13, others 53); shared TSVs loaded as test resources |
| `npm run test:live` | not run (optional; STATUS reports Gemini rate limits) |
| Ad-hoc probes (Jest config in the scratchpad, repo untouched) against `classifyTapDetail`, `redactCodes`, `typingRefusal`, `recipientStatus`, `decideTap`, `isCheckoutScreen` | results quoted in MUST-3/4/5 and SHOULD-3/4/5/7. The Kotlin copies give the same answers by construction (shared tables pass) |
| Secrets / name / pricing grep over the diff | clean. The only key-like string is the split fake `'AIza' + 'SyFAKE-…'` in `e2e/web/safety.spec.ts` |
| Commit tags | `[native]` on 2b29d17. `[ota]` commits that need the new native functions say so (68db186, e553e89) |
| Docs | `safety.md` added, README index, agent / native / testing / folder-map / overview updated, both diagrams + PNGs updated, TRACEABILITY SAFE-1..6 current. One inaccuracy (SHOULD-6) |
