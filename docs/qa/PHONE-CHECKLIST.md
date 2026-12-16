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

---

## M2 screens — phone setup, sample commands, text and display (run with the first build made after M2 is merged)

**Needs a new APK** (M2 added native code). Not part of checkpoint 1; it is folded into the next phone checkpoint. Best done on a phone where the app was **freshly installed** (or after Settings → Delete my account), so you see first-run setup.

**You need:** about 15 minutes. If you can, note your phone maker and Android version (Settings → About phone).

### F. First-run setup (ONB-2)
17. Sign in and agree to the consent screen. Expected: **Set up your phone** opens (not the home screen), saying **0 of 5 ready** or similar, with five cards: Allow restricted settings, Screen access (required), Microphone, Notifications, Battery.
    - Each card shows **✓ Done**, **✗ Not yet**, **✓ Not needed on this phone**, or **?**. Write down what each shows before you change anything.
    - **Check (MUST):** on a fresh install, before you allow anything, the **Allow restricted settings** card shows **✗ Not yet** or **?** — never **✓**. (Android 12 or older: "✓ Not needed on this phone" is correct.) If it shows ✓ Done, note your Android version and send a debug report.
18. **Allow restricted settings** card (Android 13+): tap **Open App info** → ⋮ (top right) → **Allow restricted settings** → confirm. Press Back to return.
    - Expected: the card turns **✓ Done** by itself within a second or two of coming back. If the ⋮ menu has no such option, first do step 19 once (Android will say "Restricted setting"), then try again.
19. **Screen access** card: tap **Open Accessibility settings** → the app → On → Allow. Come back.
    - Expected: **✓ Done** without pressing anything. The bottom button changes from **Skip for now** to **Continue**.
20. **Microphone**: tap **Allow microphone** → choose "While using the app". Expected: **✓ Done**.
21. **Notifications**: tap **Allow notifications** → Allow. Expected: **✓ Done**.
22. **Battery**: tap **Allow background use** → Allow. Expected: **✓ Done**.
    - Under it, check the heading **Extra steps for …** matches your phone maker (Pixel → "Your phone"; Samsung → "Samsung phones"; Xiaomi/Redmi/POCO, Oppo/Realme, Vivo/iQOO, OnePlus likewise). Tap **Open the phone maker's settings** and note which screen opens (or "App info").
23. Now go to Android Settings → Accessibility and turn the app **off**. Come back. Expected: Screen access shows **✗ Not yet** again.

### G. Tasks blocked without screen access (ONB-2)
24. With screen access still off, tap **Continue / Skip for now** → **Try one of these first** → **Go to the home screen**.
    - Expected: a red **Screen access is off** banner. **Run practice demo** is greyed out. Typing a command and tapping **Start** says "Turn on screen access (Accessibility) first".
25. Tap **Finish phone setup** on the banner → turn screen access on again → back on home the banner is gone and the status says **ON ✓**.

### H. Sample commands (ONB-4)
25a. (Fresh install only) On **Try one of these first**, the **Voice-first home screen** switch is **Off**. Turn it On → **Go to the home screen** → the big **Tap to speak** button is first. Turn it off again in Settings → Text and display if you prefer.
26. Settings → **Sample commands**. Expected: three cards — meditation video on YouTube, alarm 6:30 am, what's in my email. Tap **Try this** on the alarm → home opens with the command already in the box. (Running it needs the AI, M3/M4.)
27. Close the app fully and reopen: it goes straight to home (setup is remembered).

### I. Text and display (PRIV-4)
28. Settings → **Text and display** → turn on **Large text**: text and buttons get bigger at once. Turn on **High contrast**: black text, dark buttons, black borders. Turn on **Voice-first home screen**, go home: a big **Tap to speak** button comes first (tapping it says voice is coming in a later update).
29. Close and reopen the app: the three settings are kept. Turn them off again if you prefer.

### J. Send the debug report
30. Debug screen (Settings → Version ×7) → write your phone maker/model, Android version, and anything that showed the wrong ✓/✗ → **Send debug report**.

| Step | Proves | Requirement |
|---|---|---|
| 17–22 | Each permission's real state is detected and re-checked on return | ONB-2 |
| 17 (MUST check) | Restricted settings is never a false ✓ on a fresh sideloaded install (Android 15+ `MODE_DEFAULT`) | ONB-2 (b) |
| 25a | Voice-first offered during setup, off by default | PRIV-4 |
| 18 | Restricted-settings detection on Android 13+ (AppOps) | ONB-2 (b) |
| 22 | Battery exemption + phone-maker tips/screens | ONB-2 (e) |
| 23 | No stale ✓ after a permission is turned off | ONB-2 |
| 24–25 | Tasks can't start until Accessibility is on | ONB-2 AC |
| 26–27 | Three safe sample commands; setup remembered | ONB-4 |
| 28–29 | Large text, high contrast, voice-first home | PRIV-4 |

**Pass rule (P1):** 17 (including the "never ✓ on a fresh install" check), 19, 23, 24, 26, 28 as expected. 18 and 22 (phone-specific) are P2 — report what happened.

## M3 — AI connection (run with the first build made after M3 is merged; needs a new APK)
You need: a Gemini key (free, see the app's "How to get a key"), optionally an OpenAI or Claude key with a little credit, and for the last part a ChatGPT Plus account. Never paste a key anywhere except the app's key box.

### K. Choose an AI and save a key (AI-1, AI-2, AI-4)
31. Settings → **AI connection**. Expected: cards for Google Gemini, OpenAI (API key) and Anthropic Claude (API key). **Continue with ChatGPT is not shown yet** (it is switched off on the server).
32. Open Gemini → **How to get a key**: numbered steps and buttons that open Google AI Studio. Follow them, copy the key, come back.
33. Paste the key → the box shows dots, not the key. Tap **Save key**. Expected: "Saved key: ••••••••" plus the last 4 characters; Gemini shows **✓ In use**; the model list has **gemini-3.5-flash-lite (recommended)** selected.
34. Close the app fully and reopen → Settings → AI connection: the key is still saved (masked).

### L. Test connection (AI-3)
35. Tap **Test connection**. Expected: "✓ Connected. Google Gemini answered in … s using gemini-3.5-flash-lite."
36. Wrong key: **Remove key**, paste the key with the last character changed, save, test. Expected: "✗ The key was not accepted…". Put the right key back.
37. No internet: turn on airplane mode, test. Expected: "✗ Could not reach the AI. Check your internet connection…". Turn airplane mode off.
38. (Optional, if you have one) OpenAI key with **no** credit → "no credit left, or billing is not set up". Claude key → test works.

### M. Practice with your AI (AI-6, end to end)
39. Home → **Practice with your AI** (shown in test/preview builds only). Expected: the practice app opens, your AI goes to Contacts → Mom, types "I'll be late", and stops **without** pressing Send. The pill shows the steps; STOP works at any time.
40. Debug screen → **Send debug report** (the log shows the AI calls but never the key).

### N. Continue with ChatGPT (AI-5) — only after the owner turns it on for testing
The developer will tell you when `siwc_enabled` is on for your account/build (it is a server switch).
41. Settings → AI connection → **Continue with ChatGPT** → a browser page from OpenAI opens. Sign in with the ChatGPT Plus account and approve the app.
42. Expected: the page says "You're signed in"; tap **Return to the app** (or switch back yourself). The app shows "Signed in to ChatGPT as …" and ChatGPT **✓ In use**. A notification "Waiting for you to finish signing in…" was shown while you were in the browser and is gone now.
43. **Test connection** → ✓ Connected. Then **Practice with your AI** → same result as step 39, with no API key saved.
44. Token refresh: leave the phone for **more than 1 hour**, then run **Test connection** again → still ✓ (the app refreshed the sign-in by itself).
45. **Sign out of ChatGPT** → the button "Continue with ChatGPT" is back; **Test connection** is greyed out. Sign in again: it should not ask you to register the app again.
46. Cancel: start Continue with ChatGPT, then press **Cancel/Deny** on OpenAI's page (or close it and wait 10 minutes) → the app says "Sign-in was cancelled" (or "took too long").
47. Send a debug report and write down anything OpenAI's page said (error text, the name it showed for the app).

| Step | Proves | Requirement |
|---|---|---|
| 31–32 | Provider choice + how-to walkthrough with official links | AI-1 |
| 33–34, 40 | Key stored on the phone only, masked, survives restart, never in logs | AI-2 |
| 35–38 | Clear test-connection messages | AI-3 |
| 33 | Default model comes from remote config | AI-4 |
| 39, 43 | One interface works with a real AI on the real phone | AI-6 |
| 41–46 | ChatGPT plan with no key; token refresh; sign-out removes tokens | AI-5 AC |

**Pass rule (P1):** 33, 35, 36, 37, 39. AI-5 (41–46) decides whether `siwc_enabled` can be turned on; failures there are expected to need fixes (the endpoints are assumptions until tested).
