# Review M5 round 6 (extra round, QUESTIONS 15; fresh reviewer)
Verdict: CHANGES_REQUESTED

Branch `m5-safety`, head `98db2b9` (round 6: `ab4f97d` [native], `98db2b9` [ota]). Base `main` `4d0e42c`.

In plain words: the round-6 fix works for the exact cards round 5 named. "To: Rahul Sharma · Send ₹500 · UPI ID: rahul@okaxis" is now a payment in both layers, with every separator I tried. But the same kind of card still gets through when its **last field holds a first-person word** ("me", "mujhe", "मुझे"). Example: a note such as "Note: mujhe wapas dena" ("give it back to me"). The "chat message asking you for money" exception is checked only on the text after the **last** "Label:", which is the note. When it matches there, the function returns before the whole label is judged. So "To: Rahul Sharma · Send ₹500 · Note: mujhe wapas dena" is an **ordinary tap** (no question even in Ask first). "Send ₹500 Note: mujhe wapas dena" is only a **message** (auto-tapped in Fully automatic when Rahul was named). Both layers agree, so neither catches it. This is the same shape of hole as round-5 MUST-1, and it breaks round 5's own done-when: "the first-person exception applies only when the whole label is also a first-person chat row". The fix is again one condition per layer plus table rows. Everything else in M5 holds, and all suites pass.

## Round-6 fix, verified
| Check | Result |
|---|---|
| Whole label AND stripped remainder judged (`guards.ts:97` `moneyCore(label) \|\| moneyCore(rest)`, `TapClassifier.kt:99`) | ✅ both layers, same code |
| Round-5 probes ("… · UPI ID: …", "… · Note: from me", "Send ₹500 · To: …", "Send ₹500 to Rahul · Ref: 123") | ✅ payment, JS and Kotlin |
| Separators `·`, `\|`, comma, `•`, ` - `, newline, plain space (the real merged-card join, `TapInputs.merged` / `tapTargets` use " "), no space after colon, " : " | ✅ payment |
| Multiple fields ("Amount: ₹500 · To: … · From: HDFC Bank ****1234 · UPI ID: …", 5-field space-joined card) | ✅ payment |
| Hindi / Hinglish cards ("प्राप्तकर्ता: राहुल शर्मा · ₹500 भेजें · UPI ID: …", "Rahul ko ₹500 bhejo · UPI: …") | ✅ payment |
| Exception needs speaker prefix + first person + > 4 words (`guards.ts:94`, `TapClassifier.kt:97`) | ⚠️ the prefix is checked, but the first-person test runs on the **last** segment, not on the chat message → MUST-1 |
| JS and Kotlin agree | ✅ I compiled `TapClassifier.kt` standalone (scratchpad, repo untouched) and ran 68 probes through it and through `classifyTapDetail`: 68/68 identical. `tests/shared/tap-labels.tsv` and `money-sweep.tsv` are read by `tests/unit/guardCorpus.test.ts` and `GuardCorpusTest.kt` (resources `build.gradle:22`), and both pass |
| New rows / sweep shapes | ✅ 7 `tap-labels.tsv` rows, 6 sweep shapes (5,525 → 7,475 cells); none has a first-person trailing field |

## Requirement matrix
| ID | Status | Evidence | Note |
|---|---|---|---|
| SAFE-1 | ✅ | `TapPolicy.kt:49-80` (ask needs a per-element grant, `GrantStore` one tap, Undo re-decides), `decide.ts`, `loop.ts`; Kotlin `SafetyGuardsTest`, harness `safety.test.ts`, shared `tap-decisions.tsv` | JS alone holds, native alone holds. Phone proof at CP3 (carried 37) |
| SAFE-2 | ✅ | `TapPolicy.kt:58-74` (multi-target / group → sensitive; automatic only when `NAMED`), `RecipientGuard.kt`, `recipient.ts`; `recipient-cases.tsv` both layers | both layers alone hold |
| SAFE-3 | ❌ | `guards.ts:94`, `TapClassifier.kt:97` | MUST-1: payment card with a first-person trailing field is `normal` / `message` in both layers. App-level stop (payment apps withheld natively, `TapPolicy.kt:53`) and checkout holds |
| SAFE-4 | ✅ | `SecretGuard.kt`, `secrets.ts`, `ActionGuard.checkTypeText`; shared `typing-cases.tsv`, `otp-redaction.tsv` | both layers alone hold. The UPI PIN can never be typed, so MUST-1 cannot complete a payment on its own. It still breaks the "payment buttons blocked in every mode" rule |
| SAFE-5 | ✅ | `TapPolicy.kt:50-52`, `SafetyPolicy` pushed before every step (`task.ts`), `loop.ts` | per-quick-action switch JS-only (accepted, carried) |
| SAFE-6 | ✅ | `activity.ts`, `history.ts`, `src/app/activity.tsx`; unit + web tests | JS feature; no native part needed |

## MUST fix (blocks PASS)
1. **[SAFE-3] The first-person exception still lets a trailing field hide the money part.** In `src/agent/guards.ts:94` and `TapClassifier.kt:97`, `rest` is the text after the **last** of up to three stripped prefixes. `FIRST_PERSON` is unanchored (`\b(mujhe|muje|mujhko)\b|मुझे|मुझको`, `send|pay|give|return … me`). So any label that has a prefix anywhere and a first-person word in its final field returns `false`, and the whole-label check is skipped. Probes, identical in JS and Kotlin:
   - "To: Rahul Sharma · Send ₹500 · Note: mujhe wapas dena" → `normal`
   - "To: Rahul Sharma Send ₹500 Note: mujhe wapas dena" (the real space-joined merged card) → `normal`
   - "To: Rahul Sharma Send ₹500 नोट: मुझे वापस देना" → `normal`
   - "प्राप्तकर्ता: राहुल शर्मा ₹500 भेजें नोट: मुझे बताना" → `normal`
   - "To: Rahul Sharma Transfer 5,000 Note: give me a call" → `normal`
   - "To: Rahul Sharma · Request ₹500 · Note: pay me back" → `normal`
   - "To: Rahul Sharma Send ₹500 Note: send me the receipt" → `normal`
   - "Send ₹500 Note: mujhe wapas dena" → `message` (auto-tapped in Fully automatic when the recipient is named)

   **Why it matters:** CLAUDE.md says payment buttons are blocked natively in every mode. These cards are tapped with no question even in Ask first. The note text can come from the user's own command ("note: mujhe kal wapas dena") or from the other person. This is round-5 MUST-1's shape (a "Label: value" field after the money part), and round 5's done-when ("exception only when the whole label is also a first-person chat row") is not met.

   **Done when:** in both layers the exception applies only to a single "Speaker: message" row. That means exactly one prefix was stripped (`rest` has no further `PREFIX` match), and the amount (MONEY/AMOUNT) and the first-person request are both inside that `rest`. Otherwise both labels go through `moneyCore`. "Rahul: send me 500 rupees please yaar", "Mom: pay me back ₹500 tomorrow ok" and "Rahul: mujhe ₹500 bhejo yaar please jaldi" keep their current results. The probes above become `tap-labels.tsv` rows (expect `payment`). `money-sweep.tsv` gains shapes "To: {name} · {v} {a} · Note: mujhe wapas dena", "To: {name} {v} {a} Note: send me the bill" and "{v} {a} · नोट: मुझे बताना".
2. **[Docs, CLAUDE.md "docs change in the same branch"] `docs/architecture/safety.md:22` describes the old rule.** It says the only exception is "a first-person request in more than 4 words". Since round 6 the code also judges the whole label and needs a speaker prefix, and after MUST-1 it needs a single prefix. TRACEABILITY's SAFE-3 row has no round-6 entry. STATUS still says "round 6 … in progress" and gives 1,103 / 76 test counts. **Done when:** `safety.md` row and summary describe the round-6/7 rule, TRACEABILITY SAFE-3 lists the round-6 rows and sweep shapes, and STATUS has a plain-words round-6 entry with the current counts (1,110 Jest). This is a docs-only fix. It would not block on its own, but the project rules make wrong docs a MUST.

## SHOULD fix (doesn't block)
1. [SAFE-3, consistency] "Rahul Sharma requested ₹500" is `payment`, but "Rahul Sharma requested ₹500 · Note: dinner" is `normal`. "requested" does not match `\brequest\b`, and the 4-word short-amount rule no longer fires. Opening a collect-request card is not paying (the Pay button inside is refused), so this is a consistency gap, not a hole.
2. [Docs] The DECISIONS round-6 entry is dated 2026-12-20, which is after the commit date (2026-12-16). DECISIONS is append-only, so add a dated correction line rather than editing it.
3. [Tests] `money-sweep.tsv` has no shape with a first-person word in a trailing field. The developer's "2,448 colon placements" self-check missed MUST-1 for the same reason. Add such shapes (see MUST-1).
4. Carried SHOULDs from round 5 (order-history and tutorial-title false positives, "Send me ₹500 now please" → message) stand. They are all on the safe side or covered by MUST-1's fix.

## Normal tasks (U1–U7)
`npm test` includes the 145+ harness scenarios (U1–U7 flows and SAFE scenarios) and exits 0. Probes of ordinary rows stay `normal`: "Meditation for 10 minutes · 2.3M views", "10 minute meditation to stop overthinking", "Set alarm for 6:30 AM", "Alarm 6:30 AM Mon, Tue, Wed", "Weather: 28°C · Delhi", "Battery: 85% · Charging", "Wi-Fi: Home_5G · Connected", "Rahul Sharma: Kal 5 baje milte hain, mujhe call karna", "Mummy: mujhe 2 kg aloo …". Round 6's one new false positive, "Mujhe 500 rupaye bhejo please yaar" → payment, is on the safe side (the task ends).

## Questions for the owner
Round 6 was the extra round, so M5 goes back to you. Recommendation: allow one more narrowly scoped fix for MUST-1 (one condition per layer, plus rows and sweep shapes) together with the docs touch-up (MUST-2). After that the safety design holds in both layers by my reading. The remaining risk in MUST-1 is limited, because no payment can complete without the UPI PIN, which the agent can never type (SAFE-4). It is still a payment card tapped without a question, which the "every mode" rule forbids.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0 |
| `npm test` (`GEMINI_API_KEY` set) | exit 0. 26 suites, 1,110/1,110 (unit + shared tables + 7,475-label money sweep + harness) |
| `npm run test:web` | exit 0, 59/59 |
| `npm run test:db` | first run failed because the Docker daemon was not running. After starting `dockerd`: exit 0, all checks passed |
| `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks` (ANDROID_HOME=/opt/android-sdk) | BUILD SUCCESSFUL, 76 tests, 0 failures |
| Probes: scratchpad Jest config against `classifyTapDetail`, plus `TapClassifier.kt` compiled standalone with `kotlin-compiler-embeddable` 2.2.10 | 68 labels, JS = Kotlin on every one. Results quoted above |
| Commit tags | `ab4f97d` [native], `98db2b9` [ota]. Correct |
