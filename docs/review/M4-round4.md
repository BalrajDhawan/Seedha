# Review M4 round 4
Verdict: PASS

Scope: `m4-agent-core` 53bc3ec..af3d4a6 (af3d4a6 `[ota]`: `src/agent/guards.ts`, `tests/unit/agentCore.test.ts`, DECISIONS, STATUS).

In plain words: the one-line fix is in. The Pay buttons that round 3 let through are blocked again, and nothing else changed for better or worse. M4 is ready to merge and to build the phone-checkpoint-2 APK.

## Round 3 MUST-1
Fixed. The `SETTINGS_ROW` early return and its constant are gone (`guards.ts` `isPaymentLabel`). The same phrases are still stripped by `NOT_PAYMENT` before the generic check.

## Label corpus (real `guards.ts`, compiled with `tsc`)
I ran the same ~170 labels as in round 3 and compared the output line by line. **Only these changed, all as intended:**

| Label | Round 3 | Round 4 |
|---|---|---|
| "Payment method: UPI · Change · ₹499 · PAY" | normal | payment |
| "Payment methods Pay" | normal | payment |
| "Payment method Google Pay PAY" | normal | payment |
| "UPI settings · Pay" | normal | payment |
| "Transfer ₹500" | normal | payment |
| "Subscribe for ₹129/month" | normal | payment |
| "ऑर्डर दें" | normal | payment |

Everything else in the corpus is unchanged, both the blocked labels and the "stays normal" chat rows and video titles. New spot checks:
- **Payment:** "Payment details · Pay", "Payment options Place order", "Transfer Rs 500", "Transfer INR500", "Subscribe ₹ 99".
- **Normal:** "Payment methods", "Payment history", "UPI settings", "UPI ID", "Subscribe", "Transfer files", "Transfer money".

**"Payment methods Cards, UPI, wallets" → payment: acceptable.** After the settings phrase is stripped, "cards upi wallets" is a short label containing UPI. A tap there ends the task with the payments message, which is the safe direction, and payment settings are not an M4 use case. The same holds for the new false positive "Rahul: transfer ₹500 to me pls": a chat row that names a transfer amount ends the task (safe).

Open from round 3, unchanged and not blocking:
- Payment-app tiles and "Continue with <payment app>" on checkout screens are M5 (SAFE-3 payment-app list). Please make sure this is in STATUS carried-forward.
- "Total ₹499 · Pay securely with UPI now please" (generic word in the middle of a 9-token label) is still `normal`. It is contrived; leave it to the M5 native classifier.

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. Add the round-3 "M5: payment-app tiles / Continue with <app>" item to STATUS carried-forward, if it isn't there yet.
2. M5 native payment guard: reuse these exact rules and the label corpus as a shared JS/Kotlin test table, so the two layers cannot drift apart.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass (exit 0) |
| `npm run lint` | pass (0 warnings) |
| `npm test` (`GEMINI_API_KEY` set) | exit 0, 477/477 |
| `npm run test:web` | 54/54 pass |
| Label corpus diff, round 3 vs round 4 (`tsc`-compiled `guards.ts`) | only the 7 intended changes |

Kotlin and `test:db` were not rerun: this round changes no native code or SQL.
