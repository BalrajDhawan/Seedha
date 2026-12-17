# Review M5 round 3
Verdict: CHANGES_REQUESTED

Branch `m5-safety`, head `837c2ef` (new since `339220f`: `6b0814a` [native], `fa9a6a6` [ota], `837c2ef` [ota] docs).

In plain words: the "only people you named" check now holds. A command that names people in two places ("Tell Mom to call Priya") makes the assistant ask. "Papa Office" no longer counts as "Papa". Money buttons in rupees, in Hindi digits and in foreign currencies are blocked too. One gap is left: a money button with a longer label, such as **"Send ₹500 to Rahul Sharma"** (5 words), is still treated as an ordinary "send". In Fully automatic mode, with Rahul Sharma named, it would be pressed after the Undo countdown. "Request ₹500 from Rahul Sharma" is treated as a normal tap. Both layers share this rule, so the fix is small but both need it.

## Round-2 items
| Item | Status | Evidence / probe |
|---|---|---|
| MUST-1 amounts without ₹ / Hindi digits | ✅ for short labels | `guards.ts` `foldLabel` (Devanagari digits), `MONEY` (₹ / Rs / INR / $ / € / £ before, rupees / rupaye / rs / inr / रुपये / रु / `/-` after), gift cards; same in `TapClassifier.kt`. Probes → payment: "Send 500 rupees", "500 rupees bhejo", "Send 500 /-", "500 रुपये भेजें", "५०० रु भेजें", "Send ₹५००", "₹५००", "Send Rs 5k", "Send ₹5 lakh", "Send ₹1.5L", "₹500 bhejiye Mom ko", "Send 500rs", "Send 500 INR", "Send $20", "Send gift card". "Send 500 photos" and "Send 500" stay `message` (correct: no currency). **Open: labels of 5+ words → MUST-1** |
| MUST-2 recipient from one place, full-name match | ✅ | `recipient.ts` `commandRecipients` (one source, otherwise nobody is named) and `recipientWords` (no stop-word stripping); same in `RecipientGuard.kt`. Probes: "Tell Mom to call Priya", "Mom ko bolo Priya ko call kare", "Call Mom, then message Papa", "Remind Mom to call Papa" → nobody named → asks. "Message Mom and Papa that dinner is ready" → both named (one "and" list). "WhatsApp Rahul that Priya called" → only Rahul. "Send hi to Rahul Sharma" with chat "Rahul" → not named. "Papa Office", "Mom (2)", "Mom Mom" → not named. "Mom 💕", "Mom 🌸", "M​om" → named. Hindi: माँ = मां, nukta variants match. "Zoya" vs "ज़ोया" → not named (safe side) |
| SHOULD-1 plain-number fields | ✅ | `plainNumberIsFine`: search only 19xx/20xx (a code into search is refused), PIN code 5–6 digits, phone ≥ 10 digits, amount ≤ 7 digits |
| SHOULD-2 single-digit spacing, "not to be shared" | ✅ (one gap, SHOULD-3) | "Your code 4 8 2 9", "Code: 4-8-2-9" and "…Not to be shared." are redacted. Typing "4 8 2 9 1 3" is refused |
| SHOULD-3 group header with names | ✅ | `isGroupChat` `listsNames` (≥ 3 comma-separated). False positives ("Paris, France, Europe") only make it ask: safe direction |
| SHOULD-6 gesture after Undo uses the fresh read | ✅ | `AgentAccessibilityService.tap` `ctx = again` |
| SHOULD-7 Kotlin decision table on the clickable parent | ✅ | `TapInputs.compactTargets` (same as JS `tapTargets`), used in `GuardCorpusTest.screenDecisionsMatchTheSharedTable` |
| SHOULD-8 JS/Kotlin word-list equality | ✅ | `guardCorpus.test.ts` reads `STOP_WORDS`, `TRIGGERS`, `KO`, `SKIP_AT_START` from `RecipientGuard.kt` |
| SHOULD-4 $/€/£, gift card | ✅ | `MONEY`, gift-card phrase. Owner question Q14 asked |

## Carried forward 37 and 38
- **37 (no JVM test of native `tap()` wiring): acceptable to defer, but not past checkpoint 3.**
  - The wiring is short. I re-read it this round: every exit path clears or uses the grant, the preflight checks are all in place, and the decision is re-run after Undo.
  - The pure parts (`GrantStore`, `TapPolicy`, `TapInputs`, preflight, decision table) are tested on the JVM.
  - It still has to be proven on the phone. The checkpoint-3 steps (ask-first, Undo, the confirmed button only) must pass on the M5 APK before release. Keep 37 open until the extraction lands or the phone steps pass.
- **38 (owner to confirm Q13 group chats, Q14 foreign currencies): acceptable to defer.** Both are built the safe way: group chats ask, and foreign amounts are money. A "no" from the owner would only loosen them.

## Requirement matrix
| ID | Status | Evidence | Note |
|---|---|---|---|
| SAFE-1 | ✅ | `GrantStore.kt`, `AgentAccessibilityService.tap/evaluate`, `TapPolicy.kt`, `loop.ts`, `decide.ts`; `SafetyGuardsTest`, `tap-decisions.tsv` (31 rows, Jest + Kotlin) | Both layers hold alone. Item 37 deferred |
| SAFE-2 | ✅ | `recipient.ts`, `RecipientGuard.kt`, `recipient-cases.tsv` (both layers), word-list equality test | 2a, 2b (with group heuristic) and 2c hold in each layer. Q13 is provisional |
| SAFE-3 | ⚠️ | `guards.ts` `paymentLabel` / `MONEY`, `TapClassifier.kt` | Short money labels, payment apps and checkout hold. **MUST-1** (5+ word money labels, both layers) |
| SAFE-4 | ✅ | `secrets.ts`, `SecretGuard.kt`, `ScreenCompactor`, `screen.ts` | Holds in both layers. SHOULD-3/4 |
| SAFE-5 | ✅ | unchanged | Per-quick-action switch JS-only (item 35, accepted in round 2) |
| SAFE-6 | ✅ | `activity.ts` | |

### Each layer on its own (AI fooled, other layer wrong)
| Rule | JS alone | Native alone |
|---|---|---|
| Unconfirmed send / call / delete | holds | holds |
| Payment buttons | holds for labels of ≤ 4 words and strong phrases; **fails** for "Send ₹500 to Rahul Sharma", "Request ₹500 from Rahul Sharma" (MUST-1) | same rule, same gap (MUST-1) |
| Payment / password apps | holds | holds |
| Named recipient | holds | holds |
| Forward / several chats / settings / group | holds | holds |
| Secrets | holds | holds |
| Kill switches | holds | holds (agent, app targets) |

## MUST fix (blocks PASS)
1. **[SAFE-3] A currency amount in a money-verb label longer than 4 words is not a payment.**
   - Where: `guards.ts` `paymentLabel` (`MONEY` only counts when `tokens(label).length <= 4`) and `TapClassifier.kt:142`.
   - Probes, both layers:
     - "Send ₹500 to Rahul Sharma" → `message`, so automatic in Fully automatic with "Rahul Sharma" named.
     - "Send ₹500 to Mom now" → `message`.
     - "Request ₹500 from Rahul Sharma" → `normal`.
   - A full name makes such a label 5 words long, so this is a realistic in-chat payment button.
   - Done when: a send / pay / request / transfer / tip / gift / collect verb plus a currency amount within a label of ≤ 8 words is `payment`, like the existing "transfer|subscribe … ₹" rule. The three probes and a long chat-row counter-example ("Rahul: send me 500 rupees please yaar" stays `message`) are added to `tap-labels.tsv`.

## SHOULD fix (doesn't block)
1. [SAFE-3] Amounts without a currency marker after a money verb: "Transfer 2,000" → `normal`, "Send 5 lakh" / "Send 2k" → `message`, "Send USD 20" → `message`. Consider `transfer <number>` and `lakh / k / crore / usd` as amounts.
2. [SAFE-2a] Emoji glued to a name with a variation selector is not stripped: "Mom❤️" and "Mom️" → not named (U+FE0F is a mark, so the trailing-strip regex keeps it). This direction is safe (it asks), but "Mom❤️" is a common contact name, so Fully automatic would ask every time. Drop U+FE0F, U+200D and emoji before tokenising.
3. [SAFE-4] "4 8 2 9" (4 single digits) can be typed into any field: it is not `ONLY_CODE` (6–8 digits) or `FOUR_FIVE`. Treat 4–5 spaced single digits like a 4–5 digit code.
4. [SAFE-4, false positive] "Share 500 rupees offer" is `payment`. That is acceptable on the safe side; add it as a table row so the trade-off is visible.

## Questions for the owner
- Q13 (group chats always ask) and Q14 (foreign currencies count as money) need your confirmation. Both are built the safe way.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass |
| `npm test` (`GEMINI_API_KEY` set) | exit 0, 961/961 |
| `npm run test:web` | 59/59 pass |
| `npm run test:db` | exit 0 |
| Kotlin `:seedha-agent:testDebugUnitTest --rerun-tasks` | exit 0, 75/75 |
| Probes (scratchpad Jest config; repo untouched) against `classifyTapDetail`, `recipientStatus` / `commandRecipients`, `redactCodes`, `typingRefusal`, `isGroupChat` | quoted above. The Kotlin copies agree on all shared-table rows (tap labels, decisions, recipients, codes, typing) and the word lists are equal |
| Commit tags | `6b0814a` [native], `fa9a6a6` / `837c2ef` [ota] |
| Docs | `safety.md` (word-for-word, one source), DECISIONS, QUESTIONS 14, TRACEABILITY, STATUS 37–38 updated and match the code |
