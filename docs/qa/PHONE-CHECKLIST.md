# Phone checklist

Short steps to follow on your own Android phone. Each checkpoint ends with "send debug report", so Claude can read exactly what happened.

---

## Checkpoint 1 (end of M0, run with the M1 build) — "Can it see and tap on a real phone? Does it keep running in the background? Does sign-in work?"

**You need:** your phone (Android 9 or newer; Pixel 8 is fine), about 20 minutes, Wi-Fi.
**Claude gives you:** two download links — the **app** (preview build) and the **Sandbox** practice app.

### A. Install (5 min)
1. On the phone, open the **app** link → Download → open the file. If asked, allow "Install unknown apps" for your browser. Install.
2. Open the **Sandbox** link → download → install the same way. Its icon is called **Agent Sandbox**.
3. Open Agent Sandbox once. You should see "Practice app" with four buttons (Contacts, Videos, Checkout, Login). Close it.

### A2. Sign in and agree (5 min) — new in M1
3a. Open the app. You see **Welcome** with **Continue with Google** and an email box.
3b. Tap **Continue with Google** → a browser tab opens → pick your Google account → it returns to the app by itself.
   - Expected: the **Before you start** (consent) screen. If the tab stays open or shows an error, note the message.
3c. Read it, tap **I understand and agree** → the home screen appears.
3d. Close the app completely (swipe it away from recent apps), open it again → you are still signed in (home screen, no sign-in).
3e. Settings → **Sign out** → you are back on the sign-in screen. Now try email: type your email → **Email me a code**.
   - Expected: an email arrives within a minute or two. Right now it contains a **link** (codes arrive after the SMTP setup, HUMAN-TODO 9). Open the email **on this phone** and tap the link → the app opens and signs you in (you may see the consent screen again only if you never agreed before).
   - If the email has a 6-digit code instead, type it in the app and tap **Sign in**.
3f. Settings → **Export my data** → the share sheet opens with your data (you can just close it). Settings → **Privacy policy** opens and mentions Mumbai.

### B. Turn on screen access (3 min)
4. On the home screen, the card says **Screen access (Accessibility): OFF ✗**.
5. Tap **Open Accessibility settings** → **Installed apps** (or "Downloaded apps") → the app → turn it **On** → Allow.
   - **If the switch is greyed out / says "Restricted setting"** (Android 13+): go to phone Settings → Apps → the app → ⋮ (top-right) → **Allow restricted settings** → confirm with your PIN. Then repeat step 5.
6. Go back to the app. The card should now say **ON ✓**.
   - Expected: ✓ appears within a few seconds. If not, close and reopen the app.

### C. Scripted 6-step demo — see, tap, type, stop before Send (2 min)
7. Tap **Run practice demo**. If Android asks to allow notifications, tap **Allow**.
8. Watch (don't touch the screen). Expected, in order:
   - A dark **pill with a red STOP button** appears at the top ("Step 1/6 · open_app" …).
   - Agent Sandbox opens → **Contacts** opens → **Mom** chat opens → the text box gets **"I'll be late"**.
   - It **stops before pressing Send**. The message is NOT sent (no new bubble on the right).
   - The pill disappears. Go back to the app: it shows **Result: done — Typed "I'll be late" to Mom and stopped before Send.**
9. Run the demo again, and this time press **STOP** on the pill as soon as Contacts opens.
   - Expected: it stops within about a second. The app shows **Result: cancelled (USER_CANCELLED)**.

### D. Background test (AGT-9) — 6 minutes, mostly waiting
10. In the app: **Settings** → tap the **Version** line **7 times** → the **Debug** screen opens.
11. Tap **Run both (6 min)**. Allow notifications if asked.
12. Immediately press the phone's **Home** button and use other apps normally for **6 minutes** (open YouTube, scroll, open WhatsApp…). Don't swipe the app away from recent apps.
   - Expected: the pill stays at the top, counting seconds ("JS loop test · 42s / 180s", then "Native loop test · …"). A notification "Background test … running" is visible.
13. After about 6 minutes the pill disappears. Open the app → Settings → Version ×7 → Debug.
   - Expected: two lines, **JS loop: SURVIVED ✓** and **Native loop: SURVIVED ✓**, each about 90/90 ticks, longest gap 2–4 s.
   - If either says FAILED ✗, that's useful information — not a problem for you to fix.

### E. Send the debug report (3 min)
14. On the Debug screen it should say **Signed in as** your email (you signed in at step 3). If not, use the email box there.
   (Your email is put on the debug allow-list by the next cloud session — HUMAN-TODO item 5.)
15. In "What happened?", write anything odd you noticed (or "all fine"). Tap **Send debug report**.
   - Expected: "Debug report sent. Tell Claude in the session."
16. Tell Claude in the session: "Checkpoint 1 done, report sent" plus your phone model and Android version.

### What each step proves
| Step | Proves | Requirement |
|---|---|---|
| 3b | Google sign-in on Android: Custom Tab, PKCE code, `expo-crypto` on the phone | ONB-1 |
| 3c | Consent cannot be skipped and is saved | ONB-3 |
| 3d | Login survives restart | ONB-1 |
| 3e | Email sign-in link returns to the app (`phoneagent://auth-callback`) | ONB-1 |
| 3f | Export and policy reachable | PRIV-2, PRIV-3 |
| 5–6 | Accessibility service installs, enables and connects | AGT-1 |
| 8 | Reads other apps' screens as compact JSON; opens an app; taps; types | AGT-1, AGT-5 |
| 8 | Floating pill drawn over other apps; foreground notification | AGT-3, AGT-4 |
| 9 | STOP halts within ~1 s | AGT-4 |
| 11–13 | Which loop survives 3 minutes in the background → decides AGT-9 | AGT-9, AGT-3 |
| 14–15 | Debug report reaches Supabase with logs + last 20 screens | Debug tooling |

**Pass rule (P1):** steps 3b, 3c, 3d, 6, 8, 9, 13 (at least one loop SURVIVED) and 15 all behave as expected. Step 3e (email link) is P2 until custom SMTP is set up.
