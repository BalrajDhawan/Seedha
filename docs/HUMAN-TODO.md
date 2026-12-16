# Things only you (the owner) can do

Each item has exact steps. Tick it off when done and tell Claude in the session.

## Needed now (Milestone 0)

### 1. Expo account + token (needed to build the phone app)
1. Go to expo.dev → sign up (free).
2. Account settings → Access tokens → Create token → name it `seedha-cloud`.
3. claude.ai/code → your `seedha` environment → Environment variables → add `EXPO_TOKEN=<the token>`.
4. Start a new session (variables load at session start) and tell Claude "Expo token added".

### 2. Gemini API key (free, for live AI tests)
1. Go to aistudio.google.com → Get API key → Create API key.
2. Add it to the environment as `GEMINI_API_KEY=<key>` (same place as above). Never paste it in chat or code.

### 3. Supabase project (for debug reports from your phone; full use from M1)
1. supabase.com → sign up → New project → name `seedha`, region close to you (e.g. Mumbai), save the database password in your password manager.
2. Account → Access tokens → Generate token → add as `SUPABASE_ACCESS_TOKEN`.
3. Copy the short project id from the project URL (`https://supabase.com/dashboard/project/<this part>`) → add as `SUPABASE_PROJECT_REF`.

### 4. Cloud setup script (after M0 creates it)
Paste the contents of `scripts/cloud-setup.sh` into the environment's **Setup script** box so future sessions start with the Android tools ready. (Claude will tell you when the file exists.)

## Later
- Phone checkpoint 1 (end of M0): install two APKs and follow `docs/qa/PHONE-CHECKLIST.md`.
