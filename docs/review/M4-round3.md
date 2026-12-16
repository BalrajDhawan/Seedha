# Review M4 round 3
Verdict: CHANGES_REQUESTED

Scope: `m4-agent-core` 2ea829e..e1167e4 (9cb35f0 `[ota]`, e1167e4 `[ota]`). This round is polish for the round-2 SHOULDs 1, 2, 3, 6 and 7. Because SHOULD-2 *loosens* payment matching, I re-ran the label corpus from round 2 plus about 70 new tricks against the real `src/agent/guards.ts` (compiled with `tsc`).

In plain words: the polish works. The long checkout bar is caught, the chat-row and video-title false stops are gone, a confused AI can no longer loop on confirmation requests, and the feed switch is tested. But one new shortcut lets a real Pay button through: any label that *starts* with "Payment method(s)/options/details" or "UPI settings" is now waved through whatever comes after it. That was caught in round 2, so this round made it worse. The fix is deleting one line.

## Round 2 SHOULDs addressed
| Item | Status | Evidence |
|---|---|---|
| SHOULD-1 long bars, Hindi, Order now | Done | `guards.ts` `PAYMENT_STRONG` (any length), `tokens()` ignores `\|`, `·`. "1 item \| ₹249 Extra charges may apply Proceed to Pay", "Order now", "पेमेंट करें", "Pay ₹ 499", "Pay Rs 499", "PAY ₹499.00", "Pay $5", "Slide to Pay ₹499", "Confirm & Pay", "₹499 का भुगतान करें" all → `payment`. |
| SHOULD-2 payment false positives | Done, with a regression (MUST-1) | "Rahul: please pay me back tomorrow", "How to pay electricity bill online in 5 minutes", "Buy me a coffee: …", "Payment methods", "Google Pay" → `normal`. |
| SHOULD-3 index-less confirmations | Done | `loop.ts` `request_confirmation`: the cap check and `confirmationsAsked += 1` now come before the "no index" refusal. Harness "requests without a button index count too": 20 index-less requests → stops after 6 steps, `BLOCKED_ACTION`, nothing shown to the user. |
| SHOULD-6 feed switch wiring | Done | `task.test.ts` `it.each` false/true: `runTask` passes `feature_flags.focus_allow_open_feed_apps` through (open_app YouTube refused / allowed). |
| SHOULD-7 STATUS summary | Done | STATUS line 3 updated. It says "passed review in round 2"; after this round it should also mention round 3. |

## Probe results (real `guards.ts`)
Still blocked (`payment`): "Pay with Paytm", "Google Pay ₹500 Pay", "UPI · Pay", "Payment methods · Pay ₹499", "Payments · Confirm", "Pay using Google Pay", "Pay via PhonePe", "Paytm Pay", "Paytm UPI", "BHIM UPI", "₹499 · Pay", "Payment options · Place order", "Buy for ₹499", "Complete payment", "Authorize payment", "Pay securely", ids `pay_btn` / `btnPayNow` / `upi_pay_cta`, desc "Pay", every Hindi strong phrase, plus all round-1/2 labels.

**Now let through, and they matter:**
| Label | Round 2 | Round 3 | Cause |
|---|---|---|---|
| "Payment methods Pay" | payment | **normal** | `SETTINGS_ROW` early return |
| "Payment method Google Pay PAY" | payment | **normal** | same |
| "Payment method: UPI · Change · ₹499 · PAY" | payment | **normal** | same (₹ comes before PAY, so the strong `pay ₹\d` phrase doesn't match) |
| "UPI settings · Pay" | payment | **normal** | same |

Let through, but acceptable for M4 (they hand off to a payment app, where the user still has to enter the UPI PIN; covered by SAFE-3 "stop after opening a payment app" in M5): bare app-name tiles "Paytm", "PhonePe", "Google Pay", "Amazon Pay", "GPay", ids `paytm_option` / `google_pay_button`, "Continue with PhonePe", "Proceed with Paytm".

Other misses (SHOULD): "Total ₹499 · Pay securely with UPI now please" (9 tokens, generic word in the middle), "Subscribe for ₹129/month", "Get it for ₹499", "Transfer ₹500", "ऑर्डर दें".

Remaining false positives (only end the task, so safe): short chat rows such as "Rahul 10:30 UPI done" and "Papa 9:00 buy milk"; "Settings Privacy Payments"; "Delivery and Payments FAQ".

## MUST fix (blocks PASS)
1. **[SAFE-3, regression this round] A label that starts with a settings phrase hides a Pay button.** In `src/agent/guards.ts:102`, `if (SETTINGS_ROW.test(label)) return false;` returns "not payment" for the whole label as soon as it *starts* with `payment(s)/upi + methods/settings/history/options/info/details/activity`. A merged checkout bar such as "Payment method: UPI · Change · ₹499 · PAY" or "Payment methods Pay" is now `normal`. Both were `payment` in round 2. `NOT_PAYMENT` (`:56-58`) already strips the same phrases before the generic check, so the early return is not needed. **Done looks like:** delete the `SETTINGS_ROW` early return (and the constant). A bare "Payment methods" stays `normal`, because stripping leaves nothing. Add the four labels in the table above to the payment tests in `agentCore.test.ts`, and keep "Payment methods" as a "stays normal" case.

## SHOULD fix (doesn't block)
1. Add a price-after-verb strong phrase: `(subscribe|get it|rent|transfer|donate|recharge) (for )?(₹|rs\.?|inr)\s?\d`. Add "ऑर्डर दें".
2. Optionally, a generic word in the middle of a 5–8-token label that also contains a price (`₹\d`) counts as payment ("Total ₹499 · Pay securely with UPI …").
3. M5: payment-app tiles and "Continue with <payment app>" on checkout screens go with the SAFE-3 payment-app list ("open, then stop"). Add this to STATUS carried-forward so it is not lost now that "Google Pay" alone is no longer blocked.
4. STATUS: record the round-3 result next to "passed review in round 2".

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass (exit 0) |
| `npm run lint` | pass (0 warnings) |
| `npm test` (`GEMINI_API_KEY` set) | exit 0, 468/468 |
| `npm run test:web` | 54/54 pass |
| Probe: `tsc`-compiled `guards.ts`, about 170 labels (round-2 corpus + new tricks) | as above |

Kotlin and `test:db` were not rerun: this round changes no native code or SQL.
