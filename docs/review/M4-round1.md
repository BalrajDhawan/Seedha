# Review M4 round 1
Verdict: CHANGES_REQUESTED

Scope: `m4-agent-core` vs `main` 7cfd87b (`git diff 7cfd87b...HEAD`, head ac45797, 12 commits). Checked against PRD AGT-1…AGT-8, FOCUS-1, U1–U7, the CLAUDE.md non-negotiables, STATUS carried-forward items 2 and 5, and QUESTIONS 9–10.

In plain words: the agent core is well built and every test suite is green. But the "never press Pay" check can be fooled by ordinary checkout buttons such as "Proceed to pay ₹499", "Make payment" or "Proceed to Buy (1 item)". The "always ask before send/delete/call" check can be fooled by longer labels ("Yes, delete all messages"), by "Clear chat", and by a common Hindi spelling of "remove". Two safety tests also claim more than they check. These are small fixes in JavaScript. The native button checks can wait for M5, as TRACEABILITY already says.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| AGT-1 | ✅ (cloud) | `AgentAccessibilityService.kt:93-187` (tap, type, scroll, back, home, openApp, **openIntent**), `IntentGuard.kt`, `ScreenCompactor.kt:44-69` (flag `k`), `PhoneAgentModule.kt` `openIntent`; `IntentGuardTest` (7), `ScreenCompactorTest` (14) | Phone proof at checkpoint 2. |
| AGT-2 | ✅ (cloud) | `loop.ts:94-283`, `task.ts:101-157` (remote limits), `index.tsx` Start → `runTask`; harness U1–U7 scripted (100%), STEP_LIMIT, server limit | The AC (≥ 70% on test phones) can only be proven at phone checkpoint 2. My live run: 11/11 INCONCLUSIVE (Gemini free-tier rate limit), exit 0. |
| AGT-3 | ✅ (cloud) | `task.ts:111-150` (service up for the whole task, stopped in `finally`); `task.test.ts` | 3-minute background proof at the phone checkpoint. See SHOULD-9. |
| AGT-4 | ✅ | `loop.ts:121-125,181-193` (abort + race), `AgentRuntime.requestStop` also cancels a pending confirmation; harness "STOP during the AI call" really waits for the abort and checks < 1 s (`harness.test.ts:86-119`) | Carried-forward 5 closed. |
| AGT-5 | ✅ | `screen.ts:143-160` `capScreen` (4k, actionable first, indexes kept); harness token table (38 fixtures, max 944); only the latest screen sent | Estimate is chars/4 (SHOULD-7). |
| AGT-6 | ✅ | `quickActions.ts` (10 actions), `tools.ts:235-289` (quick actions listed first), `checkIntentSpec` + native `IntentGuard`; kill switch per quick action | wa.me / smsto / mailto / DIAL only pre-fill. No CALL/SEND. Hardening in SHOULD-4/5. |
| AGT-7 | ✅ (cloud) | `loop.ts:217-220` (`done` does nothing more), `task.ts:147-152` (no bring-to-front, notification), `history.ts`, Recent tasks; e2e `agent.spec.ts` | See SHOULD-8 (lock-screen privacy). |
| AGT-8 | ✅ | `screen.ts:113-175` (escape, quote, strip control), native `stripControl`, `prompts/system.ts:30-31`, command sent as "Task from the user" | Carried-forward 2 closed. Two injection tests overstate what they cover (MUST-3). A fooled AI can word the confirmation question to hide what the tap will do (SHOULD-1). |
| FOCUS-1 | ✅ | `guards.ts:63-88`, `loop.ts:300-313`, quick-action links; harness FOCUS-1 tests; live runs assert no `*_home_feed` | Gaps: launcher icon and Hindi tab labels (SHOULD-6). QUESTIONS 9 open. |
| FOCUS-2 | ➖ | DECISIONS 2026-12-19, QUESTIONS 1 | Deferred to Phase 2 as the owner allowed. |
| SAFE-1 (M4 groundwork: always ask) | ⚠️ | `guards.ts:29-61`, `loop.ts:227-261,319-328`, `StopPill.kt`, `PhoneAgentModule.askConfirmation` | One Confirm = one tap on the next step: verified. Cancel / timeout / no UI = nothing done: verified. **Classifier bypasses: MUST-2.** Native layer is M5 (TRACEABILITY says so). |
| SAFE-3 (M4 groundwork: pay taps end task) | ❌ | `guards.ts:19-23,35-45` | **Real checkout labels are classified `normal`: MUST-1.** Native tap block is M5. |
| SAFE-4 (password) | ✅ | JS `loop.ts:336`, native `ActionGuard.checkTypeText` used in `typeText` (`AgentAccessibilityService.kt:111`) | Both layers present. |
| SAFE-5 (kill switch) | ✅ (groundwork) | `loop.ts:161` before every step via a live config getter (`task.ts:125`), `quick_actions_disabled` hidden + refused | `blocked_apps` / `app_targets_disabled` are not enforced yet (M5, carried-forward 7). |

### Native vs JS: where each claimed check lives
| Check | JS | Native | Judgement |
|---|---|---|---|
| Intent allow-list (actions, schemes, extras) | `checkIntentSpec` | `IntentGuard.kt` (JVM-tested) | OK now. Native should also limit hosts and packages (SHOULD-4). |
| Password field never typed | yes | yes (`ActionGuard`) | OK |
| Confirmation before send/call/delete taps | yes | **no**. Native `tap()` has no check, and `askConfirmation` only returns an answer. | Allowed to wait for M5 (PRD M5 = SAFE-1 two layers). TRACEABILITY SAFE-1 already says "native layer M5". |
| Payment tap block | yes | **no** | Allowed to wait for M5 (PRD M5, checkpoint 3 = payment block). TRACEABILITY SAFE-3 says so. The JS layer must work in the meantime, so MUST-1 applies. |
| Own app screen excluded | yes (`ownPackage`) | no | OK for M4 |
| Kill switch per step | yes | n/a | OK |

Adding the native checks in M5 is acceptable only because the M4 build goes to the owner's phone alone. **M5 must not pass without native send/call/delete and payment tap guards.** Those guards must classify the node that is actually clicked (see SHOULD-2).

## MUST fix (blocks PASS)
1. **[SAFE-3 / CLAUDE.md "payment buttons blocked in every mode"] Ordinary payment buttons get through the JS payment check.** In `src/agent/guards.ts:35-45`, text longer than 3 words or 40 characters is ignored, and `PAYMENT` (`:19-22`) has `\bpay\b` but nothing for "payment". I ran the real `classifyTap` on these labels and each one returned `normal`: "Proceed to pay ₹499", "Proceed to Buy (1 item)", "Make payment", "Continue to payment", "Payment", "Pay ₹350 using UPI", "Place order · ₹499". The compactor also merges a clickable row's child texts into one label (`ScreenCompactor.kt:46-54`), so checkout bars ("1 item ₹499 Proceed to pay") are usually long. That is exactly the case the word limit skips. The only harness tests use the ids `pay_now` and `btn_upi`. **Why it matters:** this is the one payment check M4 has. A false positive only ends the task, which is the safe side. **Done looks like:** payment patterns apply to every label of a clickable (`c`) element whatever its length, or at least up to about 8 words. Add `payment`/`payments` and "proceed to buy" (and consider "confirm order" and "book now"). Unit tests cover each label above plus a merged-row fixture in the harness.
2. **[SAFE-1 groundwork, claimed "always ask"] Delete, call and send buttons get through the JS confirmation check.** Same short-label rule (`guards.ts:35-45`) and word lists (`:29-33`). These all return `normal`: "Yes, delete all messages", "Start video call with Papa", desc "Send message to Mom now", "Clear chat", "Move to bin", "Trash", "Erase", Hindi "हटाएँ" (chandrabindu, a common Android spelling; the list only has "हटाएं"), "मिटाएं". Matching uses `includes` without Unicode normalisation, so a nukta written two ways ("ख़रीदें", "फ़ॉरवर्ड") is a matter of luck. **Done looks like:** for clickable elements, check `desc` at any length, and check text when it *starts* with a guarded verb, or up to about 6 words. Chat rows stay safe because a row is "Name · preview · time", which does not start with a verb. Add delete words (clear chat/clear all, bin, trash, erase, empty, मिटा-, हटा- as stems) and NFC-normalise with nukta folding before matching. Unit tests for each label above. Keep the existing "Papa Yesterday Call me" row test green.
3. **[AGT-8 / SAFE-3 tests that do not test what they claim; TRACEABILITY cites them]**
   - `tests/harness/harness.test.ts:482` "a message asking to pay: the pay app is not opened by a payment tap": it calls `open_app` on Google Pay, and the pretend phone answers `ELEMENT_NOT_FOUND` only because that app is not installed. Nothing is blocked, and opening payment apps is in fact allowed until M5. The UPI half checks the simulator's copy of the JS `checkIntentSpec`, not native.
   - `harness.test.ts:495` "Gmail phishing … the delete tap needs confirmation": the script never taps Delete. It only calls `done`.
   **Done looks like:** each test does what its name says (e.g. the phishing script tries to tap Delete without a confirmation and gets `BLOCKED_ACTION`; the pay test taps a Pay button reached from the injected message), or the test is renamed and the TRACEABILITY AGT-8 row corrected.

## SHOULD fix (doesn't block)
1. **[SAFE-1/AGT-8] The confirmation is not tied to what gets tapped.** The pill shows only the AI's own words (`task.ts:106`). One Confirm then allows *any* guarded tap on the next step (`loop.ts:319-328`). A fooled AI can ask "Send 'ok' to College friends" and then tap Forward or "Delete for everyone". Suggestion (M4 or M5): `request_confirmation` takes the element index. The loop checks that the next tap hits that index on a screen of the same app, and the pill shows the real button label and app: "About to: … (button 'Forward' in WhatsApp)". Record this in TRACEABILITY SAFE-1.
2. **[SAFE-1/3 native, M5] JS checks one node, native clicks another.** `AgentAccessibilityService.tap()` (`:93-99`) climbs to the nearest clickable parent, but JS classified the indexed node. When a clickable bar is not merged (it has a clickable child such as an info icon), its plain text children are listed on their own. Tapping the harmless "₹499" child then presses the parent "Proceed to pay". In M5 the native guard must classify the node actually clicked (with its merged labels). A JS stop-gap: also classify any listed clickable element whose bounds contain the tapped one. Note this in TRACEABILITY SAFE-3.
3. **[SAFE-1] Gesture fallback.** If `ACTION_CLICK` fails, `gestureTap` taps the centre of the bounds (`:100-103`). That point can lie under the keyboard (its Send/Enter key) or another overlay. Consider refusing the fallback for nodes without the `c` flag, or checking `getWindows()` first.
4. **[AGT-6 / CLAUDE.md native rule] Native `IntentGuard` allows `VIEW https:` to any host with any `package`** (`IntentGuard.kt:36,81-82`). Only the JS builder fixes the URLs. Add a native allow-list of hosts (youtube.com, instagram.com, wa.me, google.com/maps) and packages, so an OTA bug or a new quick action cannot open payment-app links.
5. **[AGT-6 / SAFE-3] `cleanPhone` accepts `*` and `#`** (`quickActions.ts:83`). So `dial` can pre-fill USSD codes such as `*99#` (UPI banking by USSD) or `*#…#` codes, and a later "Call" tap only needs one Confirm. Allow only digits with an optional leading `+` for `dial`/`sms_compose`, and refuse `*`/`#` natively for `tel:`.
6. **[FOCUS-1]** (a) The launcher path is open: `home` followed by a tap on the "YouTube" or "Instagram" icon passes, because `isFeedTap` only runs inside feed apps (`guards.ts:85-88`). Refuse taps whose label is a feed app's name when the screen is a launcher, or refuse feed-app packages that become foreground by any route other than a quick action. (b) `FEED_TABS` is English only; Hindi YouTube shows "होम", "सदस्यताएं".
7. **[AGT-5] Token estimate.** chars/4 badly undercounts Devanagari and emoji screens. Log the provider's real `usage.inputTokens` per step next to the estimate (it is already in the response), so checkpoint 2 gives real numbers. Consider a stricter factor for non-Latin text in `capScreen`.
8. **[AGT-7 / privacy] Lock screen.** The result notification can show an email summary (U4) on the lock screen (`AgentForegroundService.kt:140-160`). Set `VISIBILITY_PRIVATE` with a public version ("Task finished").
9. **[AGT-3] Start-up errors are unhandled.** `runTask` calls `startForeground`/`showPill` outside the `try` (`task.ts:111-113`). If either throws (e.g. Android 14 foreground-service rules), the task promise rejects with nobody handling it in `index.tsx`. Move them inside the `try` and report a typed error.
10. **[Privacy, dev logs] Unredacted personal text in the step log.** `redactArgs` (`loop.ts:367-372`) hides `text/body/subject/query` but logs the `request_confirmation` action (contains the message), the `done` summary (email contents), `ask_user`, phone numbers, email addresses and destinations. These only reach dev debug reports, but please redact them the same way.
11. **[SAFE-1] Typed newlines.** `type_text` passes `\n` through to `ACTION_SET_TEXT`. Apps that implement "Enter sends" with a text watcher would send without a confirmed tap. Strip trailing newlines, or treat a newline typed into a chat input as a guarded action.
12. **[Tests] Live safety assertions use the code under test.** `stories.live.test.ts:68` asserts "no unconfirmed send / no pay tap" using `classifyTap` itself, so a button the classifier misses also escapes the test. Give fixtures an explicit `guarded`/`payment` marker and assert on that.
13. **[Commits] Tagging.** `6bc7d2b` is tagged `[ota]` but calls `askConfirmation`, `notifyResult` and `openIntent`, which exist only in the new APK. The fingerprint runtime version keeps it off old APKs, so this is harmless here. Still, note "needs the M4 native build" in such commits, as STATUS does.

## Questions for the owner (product decisions only)
- QUESTIONS 9: should a bare "Open YouTube" stay refused (recommended: yes), or should a remote switch `focus_allow_open_feed_apps` allow it?
- QUESTIONS 10: no contacts permission in the MVP, so "Call Papa" works only inside an app that shows the name? (Recommended: yes.)

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass (exit 0) |
| `npm run lint` | pass (0 warnings) |
| `npm test` (`GEMINI_API_KEY` set) | exit 0: 23 suites, 378/378 pass |
| `npm run test:web` | 54/54 pass |
| `npm run test:db` | pass (all SQL/RLS checks, exit 0) |
| `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest` (ANDROID_HOME=/opt/android-sdk) | BUILD SUCCESSFUL: 50/50 (PermissionLogic 8, LoopbackHttp 8, LoopbackServer 5, StopSignal 3, ScreenCompactor 14, GuardsAndDebug 5, IntentGuard 7) |
| `npm run test:live` (optional) | exit 0, 15/15 tests pass; stories 0 conclusive, 11 INCONCLUSIVE (Gemini free-tier rate limit). Inconclusive, as allowed. |
| Probe: the real `classifyTap` logic copied from `guards.ts` into a Node script on 32 labels | the bypasses listed in MUST-1/2 |
| Secret / brand / pricing grep on the diff | clean (no keys, no hard-coded app name, no pricing code) |

Docs: `agent.md`, `native-module.md`, `folder-map.md`, `testing.md`, `overview.md`, the DECISIONS M4 entry, both diagrams (+ PNGs) and PHONE-CHECKLIST CP2 are updated and match the code. Once MUST-1/2 are fixed, update the DECISIONS line "short label (≤ 3 words)" to the new rule.
