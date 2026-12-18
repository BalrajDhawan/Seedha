# Run your own copy (self-hosting)

**In short:** the app talks to one backend — a Supabase project — for sign-in, consent records, usage numbers
and remote settings. AI requests never go through it (they go straight from the phone to the AI provider the
user picks). To run your own copy, create your own Supabase project, apply the SQL migrations in
`supabase/migrations/`, deploy the two Edge Functions, and build the app with your project's public URL and
"anon" key. You can leave analytics and crash reports out of your build completely. If you publish your copy,
give it your own name and icon (`TRADEMARK.md`).

## What you need

- Node 22 + npm, the Supabase CLI (`npx supabase …` works), an Expo account for cloud builds (or a local
  Android SDK), and a free Supabase account — or Docker for a local Supabase.
- Only two values go into the app: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The anon key
  is public by design: every table has row-level security, so each user reaches only their own rows. The
  **service-role** key must never go into the app, the repository or a build — only into Supabase itself.

## 1. The backend

```
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push                                              # applies supabase/migrations/* in order
npx supabase functions deploy remote-config --no-verify-jwt       # public settings (no sign-in needed)
npx supabase functions deploy delete-account                      # "Delete my account" (needs sign-in)
```

No direct database connection? Paste each file of `supabase/migrations/` into the dashboard's SQL editor, in
file-name order. Local only: `npx supabase start` gives you a local URL and anon key instead.

Check: `curl -s https://<ref>.supabase.co/functions/v1/remote-config -H "apikey: <anon key>"` returns
`{"version":…,"config":{…}}`.

Then in the Supabase dashboard → **Authentication**:
- Providers: **Email** (sign-in codes, length 6) and, if you want, **Google** (a Google OAuth web client).
- URL configuration → Redirect URLs: `<scheme>://auth-callback` (the `scheme` in `src/brand.ts`). Site URL: an
  `https://` page of yours — never the app scheme (see `docs/HUMAN-TODO.md` item 9 for why).

## 2. The app

```
cp .env.example .env.local
# fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
npm ci
npm run android        # development build on your phone or emulator
```

For cloud builds with Expo (EAS), set the same two values as EAS environment variables (`preview` /
`production`, visibility "plain text") and run `npx eas-cli build --platform android --profile preview`.
Before publishing your copy: rename it (`TRADEMARK.md` → "Renaming a fork"), set
`officialSigningCertSha256` in `src/brand.ts` to `null` or your own key's fingerprint, and point
`releasesUrl` / `officialDownloadPrefixes` at your own download page.

## 3. Analytics and crash reports — on, off, or left out

| You want | Do this |
|---|---|
| No analytics and no crash reports in your build at all | Build with `EXPO_PUBLIC_ANALYTICS=off` and without `EXPO_PUBLIC_SENTRY_DSN`. The "What we collect" screen then says so. "My usage" (counted on the phone) still works. |
| Usage numbers in **your** database | Nothing to do: rows go to your Supabase project (`tasks`, `ai_calls`, `setup_events`); read totals with the views in `docs/ADMIN-QUERIES.md`. |
| Crash reports in **your** Sentry | Set `EXPO_PUBLIC_SENTRY_DSN` for your builds (`docs/HUMAN-TODO.md` item 19 shows the privacy settings to switch on). |

Every user can also switch analytics and crash reports off in the app: Settings → **What we collect**.

## 4. Settings you can change without a new build

The `remote_config` table (edit in the SQL editor; phones pick changes up within about 15 minutes):
default AI models, step and time limits, blocked apps, payment apps, kill switches, feature flags such as
`siwc_enabled`, the price table for "My usage", and the update gates (`min_native_version`,
`recommended_native_version`, `critical_updates`, `update_download_url` — see `docs/RELEASE.md`). Built-in
safety minimums cannot be removed from the server (`docs/architecture/safety.md`).

## 5. Optional

- Debug reports from test builds: add your e-mail to the private allow-list —
  `insert into private.debug_reporters (email) values ('you@example.com');` (SQL editor).
- Over-the-air updates: your own EAS project id in `app.config.ts`, then `docs/RELEASE.md`.
