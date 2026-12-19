# Things only you (the owner) can do

Each item has exact steps. Status: after the server deploy (the session following the M1 merge). Items marked **(next session)** are done by Claude in the next cloud session, which has the keys.

## Done
- ✅ **1. Expo account + token** — `EXPO_TOKEN` is set in the environment.
- ✅ **2. Gemini API key** — `GEMINI_API_KEY` is set.
- ✅ **3. Supabase project** — project ref `segbxlrmspfinytjqdrw`, region Mumbai (ap-south-1), free plan; `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` are set.
- ✅ **4. Cloud setup script** — pasted into the environment's Setup script box.
- ✅ **10. Google sign-in** — Google provider enabled in Supabase with a web OAuth client; redirect allow-list has `phoneagent://auth-callback` and `http://localhost:8081`.
- ✅ **13. Notion uploads** — `api.notion.com` allowed.
- ✅ **5. Debug reports allowed for your email** — added to the server's private list.
- ✅ **7. Expo projects** — `@balrajdhawan/phone-agent` and `@balrajdhawan/phone-agent-sandbox` (your personal Expo account, not the team one); build settings for the server address set on Expo.
- ✅ **11. Server deployed** — database tables (4 migrations) and both server functions are live on the Mumbai project; web-testing redirect `http://localhost:8081/**` added.

## Partly done

### 9. Email sign-in (Supabase)
- ✅ Email provider on, "Confirm email" on, code length 6.
- ⏳ **Custom SMTP (you, in progress):** Authentication → SMTP Settings → your Gmail SMTP (needs a Gmail "app password"). Until custom SMTP is on, Supabase does not let you edit the email templates, so the emails contain **a sign-in link, not a code**.
  - The app handles this: after "Email me a code", tapping the link **on the same phone** signs you in (the link comes back to the app at `phoneagent://auth-callback` and finishes securely with PKCE). The code box is still there for when codes arrive.
  - After SMTP works: Authentication → Emails → Templates → **Magic Link** and **Confirm signup** → add a line `Your sign-in code: {{ .Token }}` (keep the link too). Then both code and link work.
- ✅ **Site URL — leave it as it is for now** (`http://localhost:3000`). The app always tells Supabase where to send people back, so normal sign-in never uses it. Do **not** set it to `phoneagent://auth-callback`: flows the app didn't start (dashboard magic links, invites, email-change confirmations) fall back to the Site URL *with login tokens in the link*, and any other app could claim that link name. When the landing page exists, set the Site URL to its `https://` address (item 25).
  - **Redirect URLs:** done — `http://localhost:8081/**` was added (nothing for you).

## Still open for you

### 12. Legal texts — lawyer review before public release
Your edits are in (`docs/legal/`). The texts stay marked **DRAFT** until a lawyer has looked at them, before the app goes public.

### 14. Phone checkpoint 1 — now part of item 26 (use build 2)
1. Open the two build pages (links in STATUS.md → "Phone checkpoint 1") on your phone and install both APKs (allow "install unknown apps" for your browser when asked).
2. Follow `docs/qa/PHONE-CHECKLIST.md` (covers Google and email sign-in).
3. At the end, send a debug report from the hidden Debug screen, then tell Claude.

### 15. Allow OpenAI's developer docs in the cloud environment (M3) — still open
**Status:** the domains were reported as added, but from the session developers.openai.com still answers with a bot-check page ("Vercel Security Checkpoint"), so the docs could not be read. Claude will **not** use a headless browser to get past that check (the watcher ruled it out: it would sidestep the environment's network allowlist). The OpenAI docs check waits until the site is readable from the session, or until you paste the relevant doc sections. Original request:
Add `developers.openai.com` (and `cdn.openai.com`) to the cloud environment's **allowed domains**. The "Continue with ChatGPT" sign-in was built from third-party summaries because the official pages could not be opened from the build sandbox. With access, Claude will check the endpoints and parameter names against OpenAI's docs (QUESTIONS 6) and correct them through remote config if needed.

### 16. ChatGPT Plus test account for "Continue with ChatGPT" (M3, AI-5)
The PRD's test for AI-5 needs a ChatGPT **Plus or Pro** account on your phone. When the M3 build is on your phone, tell Claude; it will switch `siwc_enabled` on for testing (server setting) and you follow PHONE-CHECKLIST section N. Until then the button stays hidden and keys work as before.

### 17. AI keys for your own phone test (M3)
Create a free Gemini key (the app's "How to get a key" explains it) and, if you like, OpenAI / Claude keys with a little credit. Paste them **only in the app** (Settings → AI connection) — never in chat, GitHub or a document.

### 18. Phone checkpoint 2 — real tasks in YouTube, WhatsApp, Gmail — now part of item 26 (use build 2)
When M4 has passed review and is merged, Claude builds a new preview APK (it includes M2 + M3 + M4). Then:
1. Install the new APK over the old one (the practice app stays as it is).
2. Make sure YouTube, WhatsApp, Gmail, Google Maps and the Clock app are on the phone (Instagram optional). In WhatsApp, the commands use chats named "Mom" and "Papa" — use any two real names you like instead and change the commands.
3. Follow `docs/qa/PHONE-CHECKLIST.md` → "Checkpoint 2" (each command 3 times, ✓/✗ per run), then send a debug report from the Debug screen and tell Claude.
4. Please also answer QUESTIONS 9 ("Open YouTube" and feeds) and 10 (calling by name without contacts access).

### 19. Crash reporting with Sentry (M7, ANL-3) — optional, but needed before the public beta
Crash reports are built but **off** until the app is built with a Sentry address (DSN). Nothing secret goes into the repo.
1. Create a free account at https://sentry.io (Developer plan, free). Create a project: platform **React Native**, name e.g. `phone-agent`. Choose the data region you prefer (EU or US) — mention it in the privacy policy review (item 12).
2. In the project: **Settings → Client Keys (DSN)** → copy the DSN (looks like `https://abc123@o123.ingest.sentry.io/456`). The DSN is not a password, but keep it out of GitHub anyway.
3. In the project: **Settings → Security & Privacy**: switch on **Data Scrubber**, **Use Default Scrubbers** and **Prevent Storing of IP Addresses**; under Advanced Data Scrubbing add the rule *Mask* · *Credit card numbers* and *Password fields* (defaults). Set **Data retention** to 90 days or less (Settings → Organization if your plan offers it). This is the backstop for native Android crashes, which do not pass the app's own scrubber.
4. Put the DSN into EAS as an environment variable for the builds that should report crashes: https://expo.dev → project `phone-agent` → **Environment variables** → Add → name `EXPO_PUBLIC_SENTRY_DSN`, value = the DSN, environments **preview** and **production**, visibility *Plain text* (it ends up inside the app anyway). Or tell Claude and it runs `eas env:create --name EXPO_PUBLIC_SENTRY_DSN --value <DSN> --environment preview --environment production --visibility plaintext`.
5. The next build includes it. Test: the phone checklist M7 section has a crash test step.
6. Later (optional): readable stack traces of release builds need source-map upload — a `SENTRY_AUTH_TOKEN` secret in EAS and the Sentry Expo plugin; ask Claude when you want it.

### 20. Check the AI token prices for "My usage" (M7, QUESTIONS 21) — when convenient
The cost estimate uses rough, unverified prices (Gemini 0.10 / 0.40, OpenAI 0.25 / 2.00, Claude 1.00 / 5.00 USD per million tokens in / out). Look up the current list prices on each provider's pricing page for the default models, then either tell Claude the numbers or edit the `price_table` row in Supabase → Table editor → `remote_config` (set `"verified": true` and update `"note"`). No app update needed.

### 21. Over-the-air updates and releases (M8) — at the next phone checkpoint, not before
Full steps: `docs/RELEASE.md`. Nothing is published by Claude; these are yours:
1. ✅ **Build 2 made and its fingerprint recorded** (M0–M9, from main 868c463; `native-fingerprint.json`: preview `663a7a8e…` = the build's runtime version on the `beta` channel).
2. **EAS environment for production:** before the first production build or update, add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` to the EAS **production** environment (same values as preview; expo.dev → project → Environment variables), otherwise a production bundle has no server.
3. **First over-the-air test (phone checklist M8):** after build 2 is on your phone, publish a tiny beta update with `scripts/publish-update.sh beta "Test update"` (or ask Claude to prepare the change and give you the command), then follow PHONE-CHECKLIST M8.
4. **Download link (QUESTIONS 23):** while the repository is private, set remote config `update_download_url` to the newest APK's page before raising `recommended_native_version` / `min_native_version`.
5. **Signing (your decision):** keep using EAS-managed credentials or hold the key yourself; never put the keystore in GitHub. Publish the APK's SHA-256 and the certificate fingerprint with every release (RELEASE.md section 6). Optional later: expo-updates code signing (a certificate in the app + a private key you keep) so phones only accept updates signed by you.
6. **Free plan limits:** check the EAS Update free-plan limit on expo.dev/pricing before inviting many beta testers.

### 22. Signing key fingerprint for the About screen (M9, OSS-4) — before the first public release
1. Decide where the release signing key lives (RELEASE.md section 6): keep it **EAS-managed** (simplest) or download it once and keep it on your laptop + one offline backup. Never in GitHub, Drive or chat.
2. Get its certificate fingerprint: `npx eas-cli credentials` → Android → `production` → the keystore's **SHA-256 fingerprint** (or, with any APK built with it: `apksigner verify --print-certs app.apk` → "Signer #1 certificate SHA-256 digest").
3. Tell Claude the fingerprint (it is public, not a secret) — or put it yourself into `src/brand.ts` → `officialSigningCertSha256: 'AB:CD:…'` (32 pairs). This is a `[native]` change: it goes into the next APK. Until then the About screen says "Not published yet".
4. Paste the same fingerprint into every GitHub release note, next to the APK's SHA-256.
Note: the private test builds so far are signed with EAS's **preview** key; if the production key is different, testers' About screens will (correctly) say "Different".

### 23. Demo GIF for the README (M9, OSS-6) — when the app works well on your phone
1. On the phone: start Android's screen recorder (Quick settings → Screen record), give one short command (e.g. "WhatsApp <a family member>: I'll be late" in Ask-first mode, then press Confirm), stop recording. Use a chat with no private messages visible, or the practice app.
2. Send the video to Claude in a session (or convert it yourself to a GIF under 5 MB, about 10 seconds, 360 px wide) — Claude saves it as `docs/media/demo.gif` and links it in README.md (the placeholder comment says where).

### 24. Before making the repository public (M9, OSS-1/2/3/5) — about 30 minutes, in this order
1. Merge the M9 pull request. Watch the first run of the new checks on it: GitHub → Actions → **ci** and **codeql** must be green (they run without any secrets). If a check fails only on GitHub, tell Claude the job name.
2. Do the whole checklist in `docs/GITHUB-SECURITY.md` (2FA / passkey, the `main` ruleset with the required checks `ci`, `web`, `db`, `native`, `secrets`, `dco`, `codeql`, Actions settings, security features, the `v*` tag rule). The required checks can only be picked after they have run once (step 1).
3. Check the history once more for secrets: `npm run scan:secrets -- --history` (needs Docker; Claude can run it). It was clean on 2026-12-21 (215 commits, one fake test value ignored in `.gitleaksignore`).
4. Rotate anything that was ever pasted into chat or logs by mistake (Supabase service-role key, Expo token) — making a repository public also publishes its whole history.
5. Settings → General → Danger Zone → **Change visibility → Public**.
6. Right after: Settings → Code security → check that secret scanning + push protection and private vulnerability reporting are **on** (some only appear for public repositories).
7. Your GitHub addresses (`BalrajDhawan@users.noreply.github.com`, `84228622+BalrajDhawan@users.noreply.github.com`) are already in `.github/dco-exempt-authors`. If your own commits use any other email (`git config user.email`), add it there (or ask Claude), so they pass the `dco` check without `-s`.
8. **Confirm the licence at go-public time** (QUESTIONS 25): Apache-2.0 is built (OSS-1); PRD §14 keeps Apache-2.0 vs GPL-3.0 as your decision. The copyright line "Copyright 2026 Balraj Dhawan" was chosen on your behalf by the session watcher — change `NOTICE` if you want something else.

### 25. Website: landing page, legal texts, Site URL (M9; QUESTIONS 3) — before strangers install the app
1. Turn on GitHub Pages for the public repository (Settings → Pages → Deploy from branch `main`, folder `/docs`) — or ask Claude for a tiny landing page on GitHub Pages / Vercel. It should link only to the official releases page and show the privacy policy and terms (`docs/legal/`).
2. Then in Supabase → Authentication → URL Configuration set the **Site URL** to that page's `https://` address (never the app scheme; see item 9).
3. Tell Claude the address so the README and the privacy policy can link to it.

### 26. Phone checkpoints 1–4 in one go — build 2 is ready (all milestones M0–M9)
One app has everything, so you can do all four checkpoints with it (it replaces the M5 build `c5c31fd8` if you haven't finished with that one).
1. On your phone, open and install the app (version 0.9.0, build 2): https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/14293c15-7f31-4f90-9d84-9d0b722fad09
   Keep the practice app you have; if you don't have it: https://expo.dev/accounts/balrajdhawan/projects/phone-agent-sandbox/builds/31a49a5c-b8e7-4484-bb7d-dcf48242ca7d
   Allow "install unknown apps" for your browser when asked. Install over the old app.
2. Add your own Gemini key in the app (AI connection screen) — type it only in the app, never in chat.
3. Follow `docs/qa/PHONE-CHECKLIST.md` in order: checkpoint 1 sections, then "Checkpoint 2", "Checkpoint 3", the M6–M9 sections, and "Checkpoint 4 — full run-through". ✓/✗ per step is enough; note anything odd.
4. Things to look at specially:
   - Step 85: the list of blocked payment and bank apps — anything missing or wrong?
   - Step 114: the Debug screen's "Native test crash" — only matters once you set up Sentry (item 19).
   - The consent screen will ask you to agree again (the privacy draft changed) — expected.
5. At the end, send a debug report from the hidden Debug screen (tap the version 7 times in Settings), then tell Claude.
6. While testing, confirm or change the answers that were given on your behalf: QUESTIONS 16–17 (payments paused and its trade-offs, incl. the Amazon app being blocked), 18–20 (voice), 21–22 (prices, crash reports), 25–26 (copyright line, sign-off) — and update the PRD's SAFE-3 text for "payments paused" when you're ready.
7. Optional: an over-the-air test (item 21 step 3) — ask Claude to prepare a tiny change first.
8. Before going public, consider a separate project contact email instead of your personal one in `src/brand.ts` (it becomes public with the repo).

## Optional
### 8. Full local Supabase stack in cloud sessions
Not needed. `supabase start` could not download some images (blocked host `pkg-containers.githubusercontent.com`, Docker Hub rate limits); tests use a lighter setup. To enable it, add `pkg-containers.githubusercontent.com` to the allowed domains.

### 6. (Merged into item 9.)

## Check the crypto app package names (QA round 2 fixes, QUESTIONS 35)
On your phone, open the Play Store pages of **ZebPay** and **Mudrex**, tap Share → Copy link, and check the `id=` part: the app blocks `zebpay.Application` and `com.mudrex`. If either is different, tell Claude the right name (or add it in Settings → Safety → "Payment and banking (never opened)"; remote config `payment_apps` also works without an app update).
