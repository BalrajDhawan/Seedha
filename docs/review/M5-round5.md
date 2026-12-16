# Review M5 round 5 (final round under the stop rule)
Verdict: CHANGES_REQUESTED

Branch `m5-safety`, head `cf48251` (new since `ae95392`: `978a91c` [native], `cc364f7` [ota], `cf48251` [ota] docs).

In plain words: everything from round 4 is fixed, plus the developer's own extra fixes, and all test suites pass. One hole remains, and it blocks. It has the same cause as round 4's MUST, in a shape I did not probe in round 4. The new rule cuts off everything before a "Label: " in a button's text, up to three times, so that labels like "To: Rahul Sharma · Send ₹500" are judged on their real content. But the cut only stops at the **last** colon. On a payment card that ends with another field, such as **"To: Rahul Sharma · Send ₹500 · UPI ID: rahul@okaxis"**, the "Send ₹500" part is cut away. The card is then treated as an **ordinary tap**: no payment block, not even a "send" question. Round 4's code also judged this label `normal` (checked against `ae95392`), so it is not new, but it was not fixed either. Both layers use the same rule, so neither one catches it. The fix is one line in each layer: check the whole label as well as the cut-down one, and treat it as payment if either says so.

## What remains, and why it is a MUST
| # | Problem | Why MUST |
|---|---|---|
| 1 | `guards.ts` `moneyRule` / `TapClassifier.kt:82-96`: `PREFIX = /^[^:]{1,40}:\s/` is stripped up to 3 times, and each strip removes **any** text of up to 40 characters before a colon, including the segment that holds the money verb and amount. Probes, both layers: "To: Rahul Sharma · Send ₹500 · UPI ID: rahul@okaxis" → `normal`; "To: Rahul Sharma · Send ₹500 · Note: from me" → `normal`; "Send ₹500 · To: Rahul Sharma" → `message`; "Send ₹500 to Rahul · Ref: 123" → `message`. | CLAUDE.md: "Payment buttons (SAFE-3) … blocked in every mode", enforced natively. A clickable payment card is classified on its merged children ("To: …", "Send ₹500", "UPI ID: …"). Here it gets `normal`, so it is tapped **without any question, even in Ask first**, in both layers. Round 4's code (`ae95392`) gives the same `normal`, so round-4 MUST-1 is not fully closed. The sweep missed it because none of its 17 shapes has a "· Label: value" **after** the money part. |

**Done when:**
- The money rule runs on the whole label as well as on the stripped rest, and a hit on either means payment, in both layers. The first-person exception applies only when the whole label is also a first-person chat row.
- The four probes above are rows in `tap-labels.tsv`.
- The sweep gains trailing-field shapes ("To: {name} · {v} {a} · UPI ID: x@y", "{v} {a} · Ref: 123", "{v} {a} · To: {name}").

## Round-4 items and round-5 claims
| Item | Status | Evidence / probe |
|---|---|---|
| MUST-1 speaker prefix | ✅ for the round-4 probes | "To: Rahul Sharma · Send ₹500", "Rahul Sharma: Send ₹500 now", "Mom: Send ₹500 to Rahul Sharma", "Amount: ₹500 · Send to Rahul Sharma", "Note: Send ₹500 to Rahul Sharma now", "A: B: C: D: Send ₹500 …" → payment. **Trailing-field shapes still `normal` (same as round 4) → MUST-1 above** |
| First-person exception (> 4 words only) | ✅ | "Rahul: send me 500 rupees please yaar" → message. "Send me ₹500" and "Mujhe ₹500 bhejo" → payment. Residue: "Send me ₹500 now please" → message (still a guarded send), and "Rahul Sharma ko ₹500 bhejo mujhe batana" → normal (contrived; SHOULD-2) |
| Payment word within 3 words of a number | ✅ | "Please confirm and send ₹500 to Rahul Sharma for the dinner" → payment. Residue: "Rahul Sharma will receive the amount of ₹500 once you tap send now" → normal (13 words; documented limit) |
| SHOULD-1 Latin "bhej" | ✅ | "Mummy ko 500 bhej do", "Haan bhej do", "bhejo" → message |
| SHOULD-2 shared sweep | ✅ | `tests/shared/money-sweep.tsv` (13 × 25 × 17 = 5,525) read by `guardCorpus.test.ts` and `GuardCorpusTest.moneySweep`. This is a real single-source grid, and both layers must say payment for every cell |
| SHOULD-3 9+-word gap | ✅ narrowed | see above |
| Dev fixes: hints, agreeing answers, "Clear search history", long order bars, UPI/ATM/MPIN fields | ✅ | "Tap to send ₹500 to Rahul", "Slide to pay ₹500", "Hold to send money …" → payment. "Click here to delete chat", "Yes, I want to delete this chat", "Clear search history" → delete. "Clear search" → normal. "UPI PIN code", "Enter ATM PIN", "App PIN" fields → refused. "pincode" + "110001" → allowed |

### The ten exception branches (DECISIONS round 5), attacked
1. `NOT_PAYMENT` (app names / "Payment methods"): holds. "Google Pay ₹500", "Pay with Google Pay" and "Payment methods · Pay ₹499" → payment. "Payment methods" → normal.
2. Generic words only in short labels: holds. Long labels with an amount are caught by the money rule; long ones without an amount are not buttons.
3. First-person exception: holds for real buttons. Residue in SHOULD-2.
4. Hand-offs on a launcher: holds. The task stops on the payment app's first screen (withheld natively).
5. `NOT_CONFIRM`: holds. "End call", "Call log" and "Clear search" are normal; "Clear search history" is delete.
6. Long texts count the verb only at the start, after a hint, "yes", or in the last two words: the residue is mid-sentence verbs in long text, which are chat rows or titles. Acceptable.
7. Navigation on privacy screens: holds.
8. Aliases and undetected groups: unchanged since round 3. Acceptable (Q13 recorded).
9. Plain numbers in fitting fields: holds. STRICT_PIN closes "UPI PIN code".
10. Checkout needs context: holds. Every Pay / Buy tap is still refused. **Not on the list, but it should be:** the `PREFIX` strip itself (MUST-1).

### False positives vs normal tasks (U1–U7)
- `npm test` includes the 137+ harness scenarios (U1–U7 flows, SAFE scenarios) and exits 0, 1103/1103.
- Probes for normal rows stay normal: "Meditation for 10 minutes · 2.3M views", "10 minute meditation to stop overthinking", "Play the 2024 guided meditation video", "End call", "Call log".
- New false positives (safe side, SHOULD-1):
  - "How to pay ₹500 using UPI in 2 minutes | Tutorial" (a video title) → payment
  - "Your order of ₹499 has been delivered" and "Swiggy order 4 items ₹499 delivered yesterday at 9 pm" (order history rows) → payment
  - Tapping these ends the task. They affect "track my order" style tasks, not U1–U7.

## Requirement matrix
| ID | Status | Note |
|---|---|---|
| SAFE-1 | ✅ | Unchanged since round 3. Both layers hold alone (37: phone proof at checkpoint 3) |
| SAFE-2 | ✅ | Unchanged. Both layers hold alone |
| SAFE-3 | ❌ | MUST-1: the payment card with a trailing field is `normal` in both layers |
| SAFE-4 | ✅ | STRICT_PIN added. Both layers hold alone |
| SAFE-5 | ✅ | Unchanged (per-quick-action switch JS-only, accepted) |
| SAFE-6 | ✅ | Unchanged |

### Each layer on its own
| Rule | JS alone | Native alone |
|---|---|---|
| Unconfirmed send / call / delete | holds | holds |
| Payment buttons | **fails**: "To: … · Send ₹500 · UPI ID: …" is `normal` (MUST-1) | same `PREFIX` loop (`TapClassifier.kt:82-96`), same failure |
| Payment / password apps | holds | holds |
| Named recipient, forward / group / settings | holds | holds |
| Secrets | holds | holds |
| Kill switches | holds | holds |

## SHOULD fix (doesn't block)
1. [SAFE-3, false positive] Order-history rows and payment-tutorial titles are `payment`. Consider excluding past-tense rows ("delivered", "paid", "received", "has been") when the label has more than 6 words.
2. [SAFE-3] With the first-person exception, "Send me ₹500 now please" is a guarded send rather than a payment, and "… bhejo mujhe batana" is normal. Limit "mujhe" to right after or before the verb.
3. [Tests] Add trailing-field and two-field shapes to `money-sweep.tsv` (see MUST-1).

## Questions for the owner
This was the last review round under the stop rule. Recommendation: allow one more short fix round for MUST-1. It is one line per layer plus table rows, and the native part needs the M5 APK anyway. Do not merge with MUST-1 open: a payment card that is tapped without a question breaks the SAFE-3 "never in any mode" rule.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass |
| `npm test` (`GEMINI_API_KEY` set) | exit 0, 1103/1103 (incl. harness U1–U7 + SAFE, 5,525-label sweep) |
| `npm run test:web` | 59/59 pass |
| `npm run test:db` | exit 0 |
| Kotlin `:seedha-agent:testDebugUnitTest --rerun-tasks` | exit 0, 76/76 (incl. `moneySweep` over the shared TSV) |
| Probes (scratchpad Jest config; repo untouched) against `classifyTapDetail`, `typingRefusal` | quoted above. The Kotlin `PREFIX` / `FIRST_PERSON` / `MONEY_WORD` loop is a line-by-line copy (`TapClassifier.kt:82-104`), and the shared tables and sweep agree |
| Commit tags | `978a91c` [native], `cc364f7` / `cf48251` [ota] |
| Docs | DECISIONS round-5 exception list, `safety.md`, TRACEABILITY, STATUS updated. The exception list should add the `PREFIX` strip |
