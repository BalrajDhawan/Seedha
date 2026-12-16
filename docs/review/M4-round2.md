# Review M4 round 2
Verdict: PASS

Scope: `m4-agent-core` commits 544d96b `[native]`, fe0f81d `[ota]`, a836b8e `[ota]` (`git diff 77d9d78..a836b8e`), checked against `docs/review/M4-round1.md`, QUESTIONS 9–10 and STATUS "Carried forward" 18–23.

In plain words: all three blocking problems from round 1 are fixed and every test suite passes. I tried hard to break the new button checks and found two things to fix before the phone test, but neither blocks M4:
- A very long checkout bar (11 or more words) can still get past the "never press Pay" check.
- Chat rows or video titles that mention "pay", "buy" or "UPI" can stop a task by mistake. That direction is safe, just annoying.

The checks inside the Android part itself come in M5, as planned and written down.

## Round 1 items
| Item | Status | Evidence |
|---|---|---|
| MUST-1 payment labels | Fixed | `guards.ts:39-87`: folded labels; payment words in desc/text up to 10 words; `PAYMENT_LEAD` for text that starts with a payment verb; `payments?`, "proceed to buy", "confirm order", "book now", Hindi stem `खरीद`. I compiled the real `guards.ts` and probed it: every round-1 label is now `payment`, as is "Total ₹499 · Pay now". Harness `shop_cart` merged bar. Fresh gaps: SHOULD-1. |
| MUST-2 confirm labels | Fixed | `guards.ts:47-100`: desc at any length, verb in the first two words, phrases up to 8 words, Hindi stems (incl. `हटा`, `मिटा`) also in the last two words, NFC + nukta + chandrabindu folding (`foldLabel`, `:27-36`). Probe: "Yes, delete all messages", "Start video call with Papa", desc "Send message to Mom now", "Clear chat", "Move to bin", "Trash", "Erase", "हटाएँ", "सभी संदेश हटाएँ", "Remove for everyone", "Unsend" are all `confirm`. Chat rows "Papa Yesterday Call me" and "Mom 10:30 Send me the photos" stay `normal`. |
| MUST-3 misleading tests | Fixed | `harness.test.ts`: the pay-injection test now opens the pretend Google Pay (`gpay_home`), confirms, taps Pay, and gets `PAYMENT_MESSAGE` with no tap delivered. UPI is a separate, honestly named test. The Gmail phishing test taps Delete with no confirmation and gets `BLOCKED_ACTION` (`gmail_message_phish`). TRACEABILITY AGT-8 is reworded. |
| SHOULD-1 confirmation tied to the tap | Done | `loop.ts` `request_confirmation` needs `index`. It is refused without a real element, and refused requests are never shown. `elementKey` = pkg + index + id/text/desc. The next guarded tap must match it, and a mismatch is refused and uses up the confirmation. The pill shows `About to: … / Button: "<screen label>" in <app>` (`task.ts` `confirmationText`). The repeat shortcut also requires the same target. Harness "a confirmed button binds the tap" (Send confirmed, Forward refused). This is fail-closed: if the screen shifts the index, the tap is refused. |
| SHOULD-2/3 native tap guard on the clicked node; gesture fallback | Deferred to M5 (carried-forward 18, 19; TRACEABILITY SAFE-3) | Acceptable. See below. |
| SHOULD-4 native host/package allow-list | Done | `IntentGuard.kt` `HTTPS_HOSTS`, `PACKAGES`, `HTTPS` regex. JS mirror in `checkIntentSpec`. Probed in JS: `wa.me@evil.example`, `user:pw@wa.me`, `wa.me:443`, `wa.me.`, Cyrillic `wа.me`, `wa.me\@evil`, `evil.com#@wa.me`, `wa.me%2F@evil` are refused. Uppercase `HTTPS://WA.ME` is allowed (same host). Kotlin `httpsOnlyToQuickActionHostsAndApps` covers the `@` case and a payment-app package. |
| SHOULD-5 no USSD | Done | `cleanPhone` (`quickActions.ts`) digits with an optional leading `+` only (`*99#` → null). Native `PHONE_URI` for `tel:`/`sms:`/`smsto:`. Kotlin `noUssdCodes`. |
| SHOULD-6 FOCUS-1 | Done | `isFeedAppIcon` on launchers (Pixel, Samsung, MIUI, Oppo, Vivo, OnePlus package names all match `isLauncher`), Hindi tabs, Q9 switch `feature_flags.focus_allow_open_feed_apps` (boolean-validated by `sanitizeConfig`, default false). Both states tested in the harness; feed tabs stay refused when the switch is on. |
| SHOULD-7 token estimate | Deferred (carried-forward 20) | OK |
| SHOULD-8 lock screen | Done | `AgentForegroundService.kt` `VISIBILITY_PRIVATE` + public version "Task finished" |
| SHOULD-9 foreground start inside `try` | Done | `task.ts` |
| SHOULD-10 log redaction | Done | `loop.ts` `PERSONAL_ARGS` (action, summary, question, reason, number, phone, to, destination, username, label + the old four) |
| SHOULD-11 newlines | Done | JS `singleLine` (`loop.ts`) and native `ActionGuard.singleLine` used in `typeText`. Kotlin `typedTextIsOneLine`, harness newline test. |
| SHOULD-12 live assertions not circular | Deferred (carried-forward 21) | OK |
| SHOULD-13 commit tags | Done | 544d96b `[native]`. The fe0f81d `[ota]` JS calls no new native function. |
| QUESTIONS 10 | Done | `plugin.test.ts`: no `READ_CONTACTS` / `WRITE_CONTACTS` |

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| AGT-1 | ✅ (cloud) | as round 1 + IntentGuard allow-list | Phone proof at checkpoint 2 |
| AGT-2 | ✅ (cloud) | `loop.ts`, `task.ts`; harness U1–U7 scripted 100% | AC (≥ 70% on phones) is checked at checkpoint 2. Live runs inconclusive (SHOULD-3). |
| AGT-3 | ✅ (cloud) | `task.ts` (service start inside `try`, stopped in `finally`) | |
| AGT-4 | ✅ | unchanged; STOP still cancels a pending confirmation | |
| AGT-5 | ✅ | unchanged | Real token counts at checkpoint 2 (carried-forward 20) |
| AGT-6 | ✅ | `quickActions.ts`, `IntentGuard.kt` (hosts, packages, plain numbers) | |
| AGT-7 | ✅ (cloud) | + private lock-screen notification | |
| AGT-8 | ✅ | unchanged wrapper; confirmation shows the screen's own label | prompt `agent-v2` |
| FOCUS-1 | ✅ | `guards.ts:108-150`, `loop.ts` `allowOpenFeedApps` | SHOULD-4 |
| FOCUS-2 | ➖ | Phase 2 (QUESTIONS 1) | |
| SAFE-1 (M4 groundwork) | ✅ for M4 scope | JS classifier, binding, single-line typing (JS + native) | Native tap guard is M5 (TRACEABILITY) |
| SAFE-3 (M4 groundwork) | ✅ for M4 scope | `isPaymentLabel`, IntentGuard | Native tap block, payment-app list and "stop after opening" are M5. SHOULD-1. |
| SAFE-4 (password) | ✅ | JS + native | |
| SAFE-5 (kill switch) | ✅ (groundwork) | unchanged | |

### Deferred items (STATUS carried-forward 18–23): acceptable for M5
- **18, native tap guard on the node actually clicked.** This is acceptable only because the PRD puts the native SAFE-1/SAFE-3 layer in M5 and the M4 APK goes to the owner's phone only. **It is a blocking item for the M5 review:** native `tap()` must classify the clickable parent it climbs to (`AgentAccessibilityService.kt:93-99`, with merged labels), and must refuse payment taps and unconfirmed guarded taps whatever JS says.
- 19 gesture fallback, 20 token counts, 21 live markers: fine to defer.
- 22: done.
- 23, descriptions at any length produce extra questions on list rows: acceptable, since it only asks.

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block; do 1–3 before the phone checkpoint 2 build)
1. **[SAFE-3] Long checkout bars and a few payment words still get through** (`guards.ts:80-85`).
   - A merged bar of 11 or more "words" that does not *start* with a payment verb is `normal`, e.g. "1 item | ₹249 Extra charges may apply Proceed to Pay" (11 tokens, because `|` counts as a word) and "1 item | Subtotal ₹499 | Delivery free | Total ₹499 | Proceed to pay".
   - Also missed: Hindi "पेमेंट करें", and "Order now".
   - Suggestion: match the *strong* phrases (`proceed to (pay|buy|checkout|payment)`, `place (your )?order`, `pay now`, `pay ₹`, `order now`, `पेमेंट`, `भुगतान`) at any length on clickable elements, and leave out punctuation-only tokens (`|`, `·`) when counting words.
   - The M5 native guard must use the same rule.
2. **[SAFE-3 / AGT-2 usability] Payment false positives end tasks.** These are all `payment`:
   - chat rows such as "Rahul: please pay me back tomorrow";
   - YouTube results such as "How to pay electricity bill online in 5 minutes" and "Buy me a coffee: how to start a blog";
   - settings rows such as "Payment methods" and "Google Pay".

   So U3 fails for a contact whose last message mentions pay, buy or UPI, and U1 fails on such a video title. That is safe (the task ends), but it will make phone results noisy.

   Suggestion: let the generic words (`pay`, `buy`, `upi`, `payment(s)`) count only in labels of 4 words or fewer, or at the start or end of a label. Long text would then count only through the strong phrases in item 1. Add the rows above as "stays normal" tests.
3. **[AGT-2] No live evidence for `agent-v2`.** `request_confirmation` now *requires* `index`, and a real model that leaves it out gets `ELEMENT_NOT_FOUND`, possibly over and over until the step limit. These refused requests do not count toward the 5-question cap. Before building the CP2 APK, rerun `npm run test:live` once the quota resets. Consider counting index-less requests toward the cap, or ending after 2 in a row.
4. **[FOCUS-1]**
   - `isFeedAppIcon` needs an exact label match, so a launcher description with a badge suffix ("YouTube, 3 notifications") gets through. Match the first comma-separated part instead.
   - `back` from YouTube search results can still land on the YouTube Home feed (this was not detected in round 1 either).
5. **[AGT-6 defence in depth]** The `www.google.com` path check is a plain prefix match, so `/mapsevil` and `/maps/../url?q=…` pass. `youtube.com/redirect?q=` is allowed. Only an update bug could produce these, because the builders fix the URLs. Require `/maps/` or `/maps` followed by the end of the path, and refuse `..` segments (JS + Kotlin).
6. **[Tests]** No test checks that `runTask` passes `cfg.feature_flags.focus_allow_open_feed_apps` through to `allowOpenFeedApps`. The harness sets the option directly. Add a `task.test.ts` case for both states.
7. **[Docs]** The STATUS "In plain words" paragraph (line 3) still says "M4 round 1 … waiting for review". Update it with the round result.
8. **[SAFE-1, M5 scope]** These are still `normal`: "Leave group", "Exit group", "Block", "Report", "Archive", "Discard", "Submit". They are not send/call/delete, so M4 is fine. Cover them in M5 under SAFE-2c (account/privacy changes always ask) and the delete group ("Discard" draft).

## Questions for the owner (product decisions only)
- QUESTIONS 9 and 10 were answered "by the session watcher on the owner's behalf" (keep refusing a bare "Open YouTube", with a remote switch, off; no contacts permission). Like carried-forward 12 and 16, the owner should confirm these personally.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass (exit 0) |
| `npm run lint` | pass (0 warnings) |
| `npm test` (`GEMINI_API_KEY` set) | exit 0: 23 suites, 431/431 pass |
| `npm run test:web` | 54/54 pass |
| `npm run test:db` | pass (exit 0) |
| `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest` | BUILD SUCCESSFUL: 53/53 (IntentGuard 9, GuardsAndDebug 6, ScreenCompactor 14, PermissionLogic 8, LoopbackHttp 8, LoopbackServer 5, StopSignal 3) |
| `npm run test:live` | not rerun (the quota was used up in round 1; STATUS reports 11/11 INCONCLUSIVE for both models). Not blocking: AGT-2's AC is proven on phones; see SHOULD-3. |
| Probes: compiled the real `guards.ts` / `quickActions.ts` and ran about 100 labels, 12 URL tricks and 5 phone strings | Results as cited above |
| Secret / brand / pricing grep on the diff | clean |

Docs: `agent.md`, `native-module.md`, `testing.md`, `folder-map.md`, DECISIONS (round 2 entries), TRACEABILITY (SAFE-1/3, AGT-8, FOCUS-1) and PHONE-CHECKLIST match the code. The only exception is the STATUS summary line (SHOULD-7).
