# Things only you (the owner) can do

Each item has exact steps. Status as of 17 Dec 2026. Items marked **(next session)** are done by Claude in the next cloud session, which has the keys.

## Done
- ✅ **1. Expo account + token** — `EXPO_TOKEN` is set in the environment.
- ✅ **2. Gemini API key** — `GEMINI_API_KEY` is set.
- ✅ **3. Supabase project** — project ref `segbxlrmspfinytjqdrw`, region Mumbai (ap-south-1), free plan; `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` are set.
- ✅ **4. Cloud setup script** — pasted into the environment's Setup script box.
- ✅ **10. Google sign-in** — Google provider enabled in Supabase with a web OAuth client; redirect allow-list has `phoneagent://auth-callback` and `http://localhost:8081`.
- ✅ **13. Notion uploads** — `api.notion.com` allowed.

## Partly done

### 9. Email sign-in (Supabase)
- ✅ Email provider on, "Confirm email" on, code length 6.
- ⏳ **Custom SMTP (you, in progress):** Authentication → SMTP Settings → your Gmail SMTP (needs a Gmail "app password"). Until custom SMTP is on, Supabase does not let you edit the email templates, so the emails contain **a sign-in link, not a code**.
  - The app handles this: after "Email me a code", tapping the link **on the same phone** signs you in (the link comes back to the app at `phoneagent://auth-callback` and finishes securely with PKCE). The code box is still there for when codes arrive.
  - After SMTP works: Authentication → Emails → Templates → **Magic Link** and **Confirm signup** → add a line `Your sign-in code: {{ .Token }}` (keep the link too). Then both code and link work.
- ⏳ **Site URL (you, 1 minute — or the next session via the API):** Authentication → URL Configuration → **Site URL** is still the default `http://localhost:3000`. The app always tells Supabase where to send people back, so normal flows don't use the Site URL, but Supabase falls back to it if anything goes wrong — and on a phone `localhost:3000` is a dead end. Set it to:
  - **Site URL:** `phoneagent://auth-callback`
  - **Redirect URLs:** keep `phoneagent://auth-callback`; change `http://localhost:8081` to `http://localhost:8081/**` (the web version now returns to `/auth-callback`, which the exact entry does not match). Only matters for testing the web version on a laptop.

## Next session (Claude does these; nothing for you)

### 5. Allow your email to send debug reports (next session)
Runs once, against the hosted database, with your address read from `src/brand.ts` (it is not written anywhere else). See STATUS.md → "Handoff", step 2.

### 7. Expo projects for both apps (next session)
`eas init` for the app and for `sandbox-target-app/`, project ids written into `app.config.ts` and `sandbox-target-app/app.json`, EAS environment variables `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` for the preview builds. See STATUS.md → "Handoff", step 3.

### 11. Deploy database and functions (next session)
`supabase link`, `supabase db push`, deploy `remote-config` and `delete-account`. See STATUS.md → "Handoff", step 1.
- If the session reports a blocked site while doing this (the Supabase command-line tool talks to `api.supabase.com` and, for `db push`, to `*.pooler.supabase.com`), add those to the environment's **Allowed domains** and start a new session. It may also ask for the **database password** you saved when creating the project: add it as `SUPABASE_DB_PASSWORD` in the environment variables (never in chat).

## Still open for you

### 12. Legal texts — lawyer review before public release
Your edits are in (`docs/legal/`). The texts stay marked **DRAFT** until a lawyer has looked at them, before the app goes public.

### 14. Phone checkpoint 1 (after the next session builds the APKs)
Install the two APKs from the links Claude gives you and follow `docs/qa/PHONE-CHECKLIST.md` (now also covers Google and email sign-in).

## Optional
### 8. Full local Supabase stack in cloud sessions
Not needed. `supabase start` could not download some images (blocked host `pkg-containers.githubusercontent.com`, Docker Hub rate limits); tests use a lighter setup. To enable it, add `pkg-containers.githubusercontent.com` to the allowed domains.

### 6. (Merged into item 9.)
