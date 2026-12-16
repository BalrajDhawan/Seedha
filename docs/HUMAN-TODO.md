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
- ✅ **Site URL — leave it as it is for now** (`http://localhost:3000`). The app always tells Supabase where to send people back, so normal sign-in never uses it. Do **not** set it to `phoneagent://auth-callback`: flows the app didn't start (dashboard magic links, invites, email-change confirmations) fall back to the Site URL *with login tokens in the link*, and any other app could claim that link name. When the landing page exists (M9), set the Site URL to its `https://` address.
  - **Redirect URLs:** done — `http://localhost:8081/**` was added (nothing for you).

## Still open for you

### 12. Legal texts — lawyer review before public release
Your edits are in (`docs/legal/`). The texts stay marked **DRAFT** until a lawyer has looked at them, before the app goes public.

### 14. Phone checkpoint 1 — ready when the builds finish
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

### 18. Phone checkpoint 2 — real tasks in YouTube, WhatsApp, Gmail (end of M4)
When M4 has passed review and is merged, Claude builds a new preview APK (it includes M2 + M3 + M4). Then:
1. Install the new APK over the old one (the practice app stays as it is).
2. Make sure YouTube, WhatsApp, Gmail, Google Maps and the Clock app are on the phone (Instagram optional). In WhatsApp, the commands use chats named "Mom" and "Papa" — use any two real names you like instead and change the commands.
3. Follow `docs/qa/PHONE-CHECKLIST.md` → "Checkpoint 2" (each command 3 times, ✓/✗ per run), then send a debug report from the Debug screen and tell Claude.
4. Please also answer QUESTIONS 9 ("Open YouTube" and feeds) and 10 (calling by name without contacts access).

## Optional
### 8. Full local Supabase stack in cloud sessions
Not needed. `supabase start` could not download some images (blocked host `pkg-containers.githubusercontent.com`, Docker Hub rate limits); tests use a lighter setup. To enable it, add `pkg-containers.githubusercontent.com` to the allowed domains.

### 6. (Merged into item 9.)
