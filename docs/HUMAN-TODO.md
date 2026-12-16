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

### 4. Cloud setup script — ready now
The file exists: `scripts/cloud-setup.sh`. Paste this into the environment's **Setup script** box (claude.ai/code → your `seedha` environment → Setup script), so future sessions start with the Android tools ready (about 1 minute):
```
for d in Seedha seedha; do
  if [ -f "$d/scripts/cloud-setup.sh" ]; then bash "$d/scripts/cloud-setup.sh"; break; fi
done
```
(The setup script starts in the folder that holds the repo checkout, so it looks for the repo folder first. The script installs the Android SDK, JDK 17 and a Gradle setting that avoids Maven Central rate limits.)

### 5. Allow your email to send debug reports (after item 3)
1. Supabase dashboard → your project → **SQL Editor** → New query.
2. Paste and run (use your own email, all lowercase):
   `insert into private.debug_reporters (email) values ('you@example.com');`
3. (Claude applies the `debug_reports` migration to your project once `SUPABASE_ACCESS_TOKEN` is set. If you run this before that, it will say the table does not exist — just run it again later.)

### 6. Let the email sign-in send a 6-digit code (after item 3)
Supabase dashboard → Authentication → **Emails** → Templates → **Magic Link** → make sure the body contains `{{ .Token }}` (for example add the line `Your code: {{ .Token }}`). Save. The Debug screen asks for this code.

### 7. Expo projects for the two apps (after item 1) — Claude can do this once `EXPO_TOKEN` is set
Claude will run `eas init` for the app and for `sandbox-target-app/`, put the two project ids in `app.config.ts` / `sandbox-target-app/app.json`, and add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` as EAS environment variables for the `preview` builds. Nothing for you to do unless Claude asks.

### 8. Allowed domains (only if you want the full local Supabase stack in cloud sessions)
Not needed right now. `supabase start` could not download some of its images here (blocked host `pkg-containers.githubusercontent.com`, plus Docker Hub rate limits). Tests use a lighter setup instead. If you want the full stack later, add `pkg-containers.githubusercontent.com` to the environment's allowed domains.

## Later
- Phone checkpoint 1 (end of M0): install two APKs and follow `docs/qa/PHONE-CHECKLIST.md`.
