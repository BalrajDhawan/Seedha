# Review M5 round 8
Verdict: PASS

Scope: branch `m5-safety` at e39c32e (round 8 = `git diff 56e5b1a...HEAD`), against the owner decision "payments paused" (QUESTIONS 16, DECISIONS 2026-12-17), SAFE-1/2/4/5/6 and the CLAUDE.md non-negotiables. Fresh reviewer. Besides reading the code, I probed both layers directly: the JS guards compiled to a scratch folder and run with Node, and the compiled Kotlin guard classes (`build/tmp/kotlin-classes/debug`) called from a scratch Java program. The JS and Kotlin layers gave the same answer on every probe below.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| Owner pt 1: payment tasks refused before any step | ✅ | JS `src/agent/loop.ts:181` → `safety/money.ts` `isPaymentCommand` (new: balances/debts `:44`, "send/give X N" at the end, `OPEN_TARGET` `:48,:74`). Native `PhoneAgentModule.kt:170` sets `AgentRuntime.paymentTask` from the **full** command (round-7 SHOULD-6). It is then used by `readScreen` (withheld "payment"), `appRefusal`, `openApp`, `openIntent`, `TapPolicy.decide`, `ActionGuard.checkTypeText` and `scroll`. `payment-commands.tsv` (108 rows) runs in Jest and in `GuardCorpusTest` | Probed in both layers: "Open BHIM", "Navi kholo", "Open the HDFC Bank app", "check my balance", "send rahul 500", "Open Kotak811" are refused. "Call Bhim", "Navigate to Navi Mumbai" and "Tell Rahul hi" are allowed. Kotlin test: a payment word after 3,000 characters is still caught |
| Owner pt 2: payment / UPI / bank / wallet apps never opened (add-only block list) | ✅ (built-in list) | `open_app` / quick actions: JS `loop.ts:408-410, 524-526` (task ends), native `openApp` / `openIntent`. Launcher icons (round-7 MUST-2): JS `guards.ts:231-247` (`isPaymentAppIcon` in `classifyTapDetail`), native `TapClassifier.kt:170-179`. Label maps: `safety/lists.ts:59`, `SafetyLists.kt:44`. Jest checks that the two maps are equal and that every built-in package has a label. `tap-labels.tsv` (+24 launcher rows) and `tap-decisions.tsv` (+8 `launcher_payment_apps` rows) run in both layers. Kotlin test `everyBuiltInPaymentAppIconIsRefusedOnALauncher`. Harness `safety.test.ts` "home-screen icon … is never tapped" ×7 | Probed in both layers: "NAVI", "Navi\u200E", " Kite ", "Navi, 3 notifications", "Paytm has 3 notifications", "भीम", "HDFC\u00A0Bank", "Wallet" on a launcher → payment. "Navi Mumbai Weather" → normal. The gesture fallback classifies what is under the point with the same `pkg` (`AgentAccessibilityService.kt:238`), so it cannot get round the check. Remaining gaps are listed as SHOULD-1 and SHOULD-2 |
| Owner pt 3: money on screen → stop, no exceptions | ✅ | Fold: JS `guards.ts:55` `\p{Cf}` + `DIGIT_ZEROS`. Kotlin `TapClassifier.kt:50` `FORMAT = \p{Cf}` + the same `DIGIT_ZEROS` (Jest checks both lists are equal). `\p{Sc}` in both patterns. Split money: JS `money.ts:98` `textsShowMoney` (texts joined in screen order). Native `MoneyGuard.kt:114,132`: whole raw tree, depth first, joined, including non-clickable containers and clickable rows. Checked at JS `loop.ts:228` every step, and natively in `readScreen`, tap, `typeText` and (new) `scroll` `:311`. `money-screen.tsv` (218 rows, multi-column = neighbouring elements) is read by Jest and by `GuardCorpusTest` | Probed in both layers. **Stop:** ₹ with every bidi/format character (U+200E/F, 202A–E, 2066–9, 061C, 00AD, 2060, FEFF), NBSP, narrow NBSP, thin space, ₨, ￥, ＄, ﹩, Bengali, Tamil, Gurmukhi, Arabic-Indic and Devanagari digits, "Amount\n500", ["₹","1,299"], ["Total","499"]. **Go:** "10K likes" / views, "Due 5 Dec". Remaining exotic gaps are listed as SHOULD-3 |
| Owner pt 4: payment-specific features removed, not patched | ✅ | The round-7 stale launcher "hand-off" comment and the unused `_pkg` parameter are gone (`guards.ts:240-246`). No new exception branches: the icon rule and the money words only add refusals | — |
| SAFE-1 (per-action level, Ask-first native, per-step grant) | ✅ | `decide.ts`, `TapPolicy` grant logic and `GrantStore` are not changed in round 8. The ask/auto rows of `tap-decisions.tsv` pass in both layers. `SafetyGuardsTest.askFirstNeedsAGrantForThatElement` | Unchanged |
| SAFE-2 (named recipient even in Fully automatic; multi / forward / settings always ask) | ✅ | `recipient.ts` and `RecipientGuard` are not changed. `recipient-cases.tsv` passes in both layers. Fixture `whatsapp_chat_group_injection.json:51` only lost the "500". The SAFE-2/AGT-8 harness tests that use it still assert the open is refused and that forward/broadcast asks | The fixture edit does not weaken coverage. With "500" in it the screen would now stop on money (correct), which would hide the recipient assertions. The amount case is covered by `money-screen.tsv` |
| SAFE-3 (as superseded by the owner decision) | ✅ | Owner pts 1–4 above | — |
| SAFE-4 (no passwords / OTP / card / UPI typed) | ✅ | `ActionGuard.checkTypeText`: password and `SecretGuard` checks still run. The only change is that `paymentTask` is now passed in. `typing-cases.tsv` and `otp-redaction.tsv` pass in both layers | Unchanged |
| SAFE-5 (blocked apps / kill switch before every step) | ✅ | `agentDisabled` is still checked first in `appRefusal`, `openApp`, `openIntent`, `TapPolicy.decide` and `checkTypeText`. JS `loop.ts:203-226` | Unchanged |
| SAFE-6 (activity log) | ✅ | `stepDetail` "refused: payment app" (`loop.ts:409`). Payment stops end the task with their message | Unchanged |
| AGT-8 (screen text untrusted) | ✅ | Prompt `agent-v4` unchanged. Enforcement is in code in both layers | — |
| Docs | ✅ | `safety.md` (rules 1–3, deliberate limits including the user-added-app gap, the fold description, table counts), TRACEABILITY SAFE-3, STATUS (round-8 results), DECISIONS (round 8 + fixture change), QUESTIONS 17(e), PHONE-CHECKLIST #75/#83, `testing.md`, `native-module.md`, `folder-map.md` | Counts match my runs: Kotlin 79 (SafetyGuardsTest 18), Jest 1,528, web 60 |

Does each layer hold on its own?
- **Command refusal:** JS yes. Native yes (full command, `setTaskCommand`).
- **Payment app opened via `open_app` or a link:** JS yes, native yes.
- **Payment app opened via a launcher icon:** JS yes and native yes for every built-in app, matched on the whole label. User- or remote-added apps: neither layer (SHOULD-1). For any app, if it does open, its screen is withheld natively and JS ends the task (`loop.ts:226`).
- **Money stop:** JS yes, native yes. That includes Cf characters, other digit scripts, every currency symbol, and money split across elements.
- **SAFE-1/2/4/5/6:** both layers, unchanged since round 7. Every shared table is read by Jest and by Kotlin: all 7 `tests/shared/*.tsv` files are referenced in `tests/unit` and in `modules/seedha-agent/android/src/test`.

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **[Owner pt 2] User- or remote-added payment apps can be opened by tapping their launcher icon, in both layers.**
   - **Where:** `PAYMENT_APP_LABELS` covers built-in packages only (`lists.ts:59`, `SafetyLists.kt:44`).
   - **Why this is not a MUST:**
     - The owner's instruction names the built-in list, and that list is fully covered.
     - `open_app` and links into added apps are refused in both layers, and JS ends the task on the first refusal (`loop.ts:408-410`). The AI cannot fall back from `open_app` to the icon within the same task.
     - If an added app does open, nothing in it is read or touched, and the task stops.
     - The gap is written up for the owner in QUESTIONS 17(e) and `safety.md`.
   - **A fix is feasible:** the config plugin already declares `<queries>` for `MAIN`/`LAUNCHER` (`modules/seedha-agent/plugin/withPhoneAgent.js:66-77`). So `PackageManager.getApplicationLabel(getApplicationInfo(pkg, 0))` can read the label of every launchable app on the device. That means `SafetyPolicy` can resolve the labels of all `extraPaymentApps` when the policy is set, and hand them to JS through the module. As an alternative, remote config could carry `payment_app_labels`.
   - **Same class of gap:** a built-in app opened from places other than the launcher, such as the Play Store "Open" button, the share sheet, or a notification for apps whose name is not in `PAYMENT_APP_NAMES`. These rely on the arrival stop only.
   - **Done when:** labels are resolved on the device for every payment package, with a Kotlin test using a fake label source.
2. **[Owner pt 2] An icon whose clickable container joins the title with a badge-count child is not a whole-label match.**
   - **Where:** `TapInputs.merged` (`TapInputs.kt:25-35`) joins the non-clickable children's texts with spaces. For example, a title "Navi" plus a badge TextView "3" becomes "navi 3". The JS compactor merges children in the same way.
   - **Why:** some launchers (MIUI-style `ShortcutIcon` view groups) may be built like this. The whole-label check then misses the icon and only the arrival stop catches it.
   - **Suggestion:** on a launcher, also match when **any single part**, or the merged text with trailing digits removed, equals a payment label.
   - **Next step:** PHONE-CHECKLIST #75 will show whether this happens on the owner's phone. Ask the owner to note his launcher.
3. **[Owner pt 3] Exotic hiding characters and formats get past both layers.** Neither layer can be fooled by normal apps, but these get through in both (probed):
   - Invisible characters outside category Cf: U+FE0F (variation selector), U+034F (combining grapheme joiner), U+3164 / U+115F / U+1160 (Hangul fillers), U+2800 (braille blank).
   - Full-width letters "Ｒｓ 500" and "ＩＮＲ500" (no NFKC).
   - Mathematical digits "₹𝟓𝟎𝟎", and Myanmar or Khmer digits.
   - "Total — 500", "Total = 500", "Amount – 500", and "₹-500" / "Rs-500".

   Normal apps don't produce any of these, and payment buttons and apps are blocked separately, so this is adversarial-only. Suggestion: in both layers, apply NFKC before NFC, strip default-ignorable code points (the list above), and allow `[:·=–—-]` between a money word or currency and the digits. Add rows to `money-screen.tsv`.
4. **[Carried forward 40] Live U5 / U6-maps over-asking.** This fails safe, and STATUS reports 9/11 live. I did not re-run `test:live` in this review. Fix before the phone checkpoint.

Judgement calls I agree with (owner confirms in QUESTIONS 17(e)): "Total 5 items" and "Give me 5" as false stops/refusals fit "false stops are fine". Leaving out "due" is reasonable. "Due 500" without a currency does not stop, but real bills show "₹" or "Rs" next to the amount, and that is caught.

## Questions for the owner (product decisions only)
- QUESTIONS 17(e) already asks this; I am repeating it so you see it. An app **you add yourself** to the payment list can still be opened from its home-screen icon. It shows nothing and the task stops at once. Is that acceptable for now, or should the next round read the app names from the phone (SHOULD-1)?

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0 (0 warnings) |
| `npm test` (GEMINI_API_KEY set) | exit 0. 26 suites, **1,528 pass** |
| `npm run test:web` | **60/60 pass** |
| `npm run test:db` (dockerd started) | exit 0. debug_reports RLS 7/7, m1 core RLS pass, m3 AI defaults pass |
| `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks` (ANDROID_HOME=/opt/android-sdk) | BUILD SUCCESSFUL. **79/79** (GuardCorpusTest 8, SafetyGuardsTest 18, …), 0 skipped |
| Scratch probes (Node on the compiled JS guards; Java on the compiled Kotlin guards) | Same result in both layers on 27 money texts, 11 commands and 12 launcher labels (see matrix and SHOULD-3) |
| `git diff 56e5b1a...HEAD` grep for key patterns | none |
| `npm run test:live` | not re-run (STATUS: exit 0, 9/11) |
