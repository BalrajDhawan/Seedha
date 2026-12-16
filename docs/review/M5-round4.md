# Review M5 round 4
Verdict: CHANGES_REQUESTED

Branch `m5-safety`, head `3a93efb` (new since `eabb526`: `c73cf49` [native], `91d69fe` [ota], `3a93efb` [ota] docs).

In plain words: the long money buttons from round 3 are now blocked ("Send ₹500 to Rahul Sharma", "Request ₹500 from Rahul Sharma", "Pay Rahul Sharma ₹500 for dinner tonight please"), along with lakh, k, USD and "2,000" amounts. Names with emoji glued on ("Mom❤️", "Mom👍🏽", "Mom🇮🇳") now match, and spaced codes ("4 8 2 9") are refused in every field. One hole is left, and it is in the new rule itself. Any label that starts with "something:" is treated as a chat message and skipped by the money check. So a button or card that reads **"To: Rahul Sharma · Send ₹500"**, **"Rahul Sharma: Send ₹500 now"** or **"Amount: ₹500 · Send to Rahul Sharma"** is not treated as a payment. Both layers share the rule.

## Round-3 items
| Item | Status | Evidence / probe |
|---|---|---|
| MUST-1 money verb + amount in longer labels | ⚠️ | `guards.ts:74-76,120-125` (`MONEY_VERB`, `AMOUNT`, `SPEAKER`) and `TapClassifier.kt:77-82,149`. Payment now: "Send ₹500 to Rahul Sharma", "Request ₹500 from Rahul Sharma", "Pay Rahul Sharma ₹500 for dinner tonight please", "Send Rs 500 to Rahul Kumar Sharma of Delhi tonight please", "Send ₹500 → Rahul Sharma (HDFC Bank)", "Rahul Sharma — Send ₹500", "Send ₹1,000.50 …", "₹ 1 ,000", "UPI ₹500 → Mom", "Send money", "मम्मी को 500 रुपये भेज दो", "Mummy ko 500 rupaye bhej do". **The speaker-prefix exclusion is too broad → MUST-1** |
| SHOULD-1 lakh / k / USD / grouped numbers | ✅ | `AMOUNT`. False positives "Send 1,200 likes" and "Send 10 messages to 3,000 people" → payment (safe side, acceptable) |
| SHOULD-2 glued emoji | ✅ | `recipient.ts` `EMOJI` (So / Sk, skin tones, VS15/16, ZWJ, keycap), same in `RecipientGuard.kt`. "Mom❤️", "Mom‍❤️", "Mom👍🏽", "Mom🇮🇳", "Mom ♥" → named. "Mom 1️⃣" → not named (safe side) |
| SHOULD-3 single-digit-spaced codes | ✅ | `secrets.ts` / `SecretGuard.kt`: "4 8 2 9", "4-8-2-9", "4 8 2 9 1" refused even in search. "Table for 4 8 2" allowed |
| SHOULD-4 "Share 500 rupees offer" row | ✅ | `tap-labels.tsv` |

**Money sweep:** `guardCorpus.test.ts` and `GuardCorpusTest.moneySweep` each check the same 13 × 25 × 8 grid (2,600 labels) and require every label to be `payment`. Both pass, so the two layers agree on those labels. But the grid is written out twice (TS and Kotlin), not read from `tests/shared`, so the two copies can drift without a test noticing (SHOULD-2). The grid has no speaker-prefix shapes and no merged-card shapes, which is why MUST-1 was not caught.

## Carried forward 39 and owner answers
- **39 ("Send 500" with no currency marker stays a send button): acceptable.**
  - A bare number is usually a count ("Send 500 photos").
  - The button still needs a named recipient, plus a Confirm (Ask first) or the Undo countdown (Fully automatic).
  - Real money still needs the UPI PIN, which the agent never types or reads.
  - Revisit at checkpoint 3 with real payment screens, as planned.
- **Q13 / Q14:** recorded in `docs/QUESTIONS.md`. Group chats always ask, and foreign currencies count as money. Both are the safe defaults, answered by the session watcher on the owner's behalf, and the owner can override at the phone test.

## Requirement matrix
| ID | Status | Evidence | Note |
|---|---|---|---|
| SAFE-1 | ✅ | unchanged since round 3 (`GrantStore`, `tap()`/`evaluate`, `TapPolicy`, `loop.ts`, `decide.ts`) | Both layers hold alone. Item 37 deferred to checkpoint 3 (accepted in round 3) |
| SAFE-2 | ✅ | `recipient.ts` / `RecipientGuard.kt` + emoji stripping; `recipient-cases.tsv` (both layers); word-list equality | Both layers hold alone |
| SAFE-3 | ⚠️ | `guards.ts` `paymentLabel`, `TapClassifier.kt` | Short labels, long labels, payment apps and checkout all hold. **The speaker prefix lets money cards through (MUST-1), in both layers** |
| SAFE-4 | ✅ | `secrets.ts`, `SecretGuard.kt` | Both layers hold alone |
| SAFE-5 | ✅ | unchanged | |
| SAFE-6 | ✅ | unchanged | |

### Each layer on its own (AI fooled, other layer wrong)
| Rule | JS alone | Native alone |
|---|---|---|
| Unconfirmed send / call / delete | holds | holds |
| Payment buttons | **fails** for labels starting "X: " that hold a money verb and amount in 5+ words (MUST-1) | same rule (`SPEAKER`), same gap. On the phone the merged parent label is what gets classified, so a clickable card "To: Rahul Sharma" + "Send ₹500" is the realistic case |
| Payment / password apps | holds | holds |
| Named recipient | holds | holds |
| Forward / several chats / settings / group | holds | holds |
| Secrets | holds | holds |
| Kill switches | holds | holds |

## MUST fix (blocks PASS)
1. **[SAFE-3] The speaker-prefix exclusion skips the money rule for any label that starts with "<up to 40 chars>: ".**
   - Where: `guards.ts:76,120` (`SPEAKER = /^[^:]{1,40}:\s/`) and `TapClassifier.kt:82,149`.
   - Probes, both layers:
     - "To: Rahul Sharma · Send ₹500" → text `normal`, desc `message`
     - "Rahul Sharma: Send ₹500 now" → `normal`
     - "Mom: Send ₹500 to Rahul Sharma" → `message`
     - "Amount: ₹500 · Send to Rahul Sharma" → `message`
     - "Note: Send ₹500 to Rahul Sharma now" → `message`
   - "Mom: Send ₹500" is caught only because it is ≤ 4 words.
   - Why it matters: a clickable payment card whose child texts merge into "To: <name> … Send ₹<amount>" is classified on its merged label. That label gets no payment block, and in Fully automatic, with the person named, it is pressed after the Undo countdown. Any label of the form "Label: value" defeats the rule.
   - Done when:
     - The exclusion is narrowed so it only skips real chat rows. For example, after removing the prefix, run the money rule on the rest, and skip only first-person requests ("send me / pay me / mujhe … bhejo") and labels of more than 8 words.
     - Both layers change.
     - The five probes go into `tap-labels.tsv` as `payment`, and "Rahul: send me 500 rupees please yaar" stays `message`.
     - Speaker-prefix shapes ("{name}: {v} {a}", "To: {name} · {v} {a}") are added to the sweep.

## SHOULD fix (doesn't block)
1. [SAFE-3] Hinglish with a bare number and a Latin-script verb is `normal`, not even `message`: "Mummy ko 500 bhej do", "500 bhej do mummy ko". Same reasoning as item 39 (no currency marker), but Latin "bhej" should at least be a message verb, as "भेज" is.
2. [Tests] Move the sweep grid (verbs, amounts, templates) to `tests/shared/money-sweep.tsv` so Jest and Kotlin read one copy, like the other tables.
3. [SAFE-3] Labels of 9+ words with the money verb in the middle ("Please confirm and send ₹500 to Rahul Sharma for the dinner") → `normal`. Unlikely as a button, so acceptable, but add a row documenting the limit.

## Questions for the owner
None new. Q13 and Q14 are recorded as safe defaults, open to override at the phone test.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass |
| `npm test` (`GEMINI_API_KEY` set) | exit 0, 1053/1053 (incl. the money sweep) |
| `npm run test:web` | 59/59 pass |
| `npm run test:db` | exit 0 |
| Kotlin `:seedha-agent:testDebugUnitTest --rerun-tasks` | exit 0, 76/76 (incl. `moneySweep`) |
| Probes (scratchpad Jest config; repo untouched) against `classifyTapDetail`, `recipientStatus`, `typingRefusal` | quoted above. The Kotlin rule is a line-by-line copy (`TapClassifier.kt:77-82,149`), and the shared tables and sweep agree |
| Commit tags | `c73cf49` [native], `91d69fe` / `3a93efb` [ota] |
| Docs | `safety.md`, DECISIONS, QUESTIONS 13/14, TRACEABILITY, STATUS 39 updated. `safety.md` should mention the speaker-prefix rule once it is narrowed |
