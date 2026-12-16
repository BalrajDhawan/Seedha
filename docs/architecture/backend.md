# Backend (Supabase)

**In short:** In M0 the backend has one table, `debug_reports`, so the owner's phone can send logs and recorded screens back for remote debugging. Only signed-in users whose email is on a private allow-list can write to it, and nobody can read it through the app's public key — the owner reads it in the Supabase dashboard. Accounts, usage and remote config arrive in M1.

## Tables (M0)
| Table | Who can insert | Who can read | Contents |
|---|---|---|---|
| `public.debug_reports` | Signed-in users whose JWT email is in `private.debug_reporters`, only for their own `user_id`, only `build_profile` development/preview | Nobody via API (no select grant/policy); owner via dashboard / service role | app version, build profile, phone model + Android version, redacted log lines, last 20 compact screens, AGT-9 results, optional note. Max ~3 MB per row |
| `private.debug_reporters` | Owner by hand (SQL editor) | Nobody via API | Allow-listed emails (lowercase) |

The insert policy calls `private.is_debug_reporter()` (security definer, empty `search_path`) so the allow-list stays private.

**Never stored:** AI keys, password-field text (dropped natively), anything from production builds.

## Client
`src/backend/supabase.ts` creates the client from `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the only values that may ship in the app). Without them the Debug screen shows "Backend not configured".

## Tests
`scripts/test-db.sh` starts the `supabase/postgres` image in Docker, applies `supabase/migrations/*.sql`, and runs `supabase/tests/*.sql` (7 RLS checks: owner insert OK; owner cannot read; stranger, wrong user id, production profile, anon insert/read, allow-list read all refused). The full `supabase start` stack could not be downloaded in the cloud VM (some image hosts are blocked), so this lighter setup is used.
