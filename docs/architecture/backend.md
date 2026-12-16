# Backend (Supabase)

**In short:** Supabase holds accounts, consent records, usage numbers and the app's remote settings. Every table has Row Level Security, so each person can only reach their own rows, even though the app's key is public. Screen contents and AI keys are never stored. Deleting an account deletes every row about that person. Two small server functions exist: `remote-config` (public settings) and `delete-account`.

Diagram: [`../diagrams/data-model.drawio`](../diagrams/data-model.drawio) ([png](../diagrams/data-model.png)).

## Tables
| Table | Purpose | Who can do what (RLS) | Notes |
|---|---|---|---|
| `profiles` | One row per user | Own row: read; update only `display_name`, `share_command_text`, `analytics_enabled` | Created by a trigger on `auth.users`. `share_command_text` (default **off**) is the "Help improve" opt-in; switching it off deletes stored command text (trigger) |
| `devices` | Phones a user signed in on | Own rows: all | `install_id` is random per install (not a hardware id). Unique per user |
| `consents` | ONB-3 decisions | Own rows: read, insert. **No update/delete** (append-only log) | `kind`, `version`, `accepted`, `created_at` |
| `tasks` | One row per command (filled from M4/M7) | Own rows: read, insert, update | `command_text` is set to NULL by a trigger unless the user opted in |
| `ai_calls` | Per AI call tokens/latency (USE-1, M7) | Own rows: read; insert only for own tasks | |
| `remote_config` | Key/value settings | Everyone (also signed out): read. Nobody via API: write | Seeded with limits, kill switches, feature flags, version gates, … M3: `default_models` filled, `model_options` and `siwc` added (`20261218000000_m3_ai_defaults.sql`, also adds `AI_QUOTA` to `tasks.failure_category`). |
| `app_versions` | Released builds (UPD-2, OSS-4) | Everyone: read. Nobody via API: write | download URL, SHA-256 |
| `debug_reports` | M0 debug uploads | Insert only for allow-listed emails; no reads | Dev/preview builds only |
| `private.debug_reporters` | Debug allow-list | Not reachable via API | Owner fills by hand |

All user tables reference `auth.users(id) on delete cascade`.

**Never stored:** screen contents (except owner-only debug reports from test builds), AI keys, passwords, one-time codes, command text without opt-in.

## Functions
| Name | Kind | What it does |
|---|---|---|
| `export_my_data()` | SQL (security invoker, so RLS applies) | Returns the caller's account (email, sign-in method(s), and the name/picture Google shared — all from their token), profile, devices, consents, tasks and AI calls as one JSON document (PRIV-2) |
| `remote-config` | Edge Function, public (`verify_jwt: false`) | `GET` → `{version, etag, config}`; supports `If-None-Match` → 304; `Cache-Control: max-age=60` |
| `delete-account` | Edge Function, needs sign-in | `POST {"confirm":"DELETE"}` → verifies the caller's token, deletes the auth user with the service role (cascade removes everything) |

Edge Function code: `supabase/functions/<name>/handler.ts` (pure logic, unit-tested with Jest) + `index.ts` (Deno entry, `npm run check:functions` runs `deno check`). The service-role key exists only inside Supabase's function runtime.

## Client
`src/backend/supabase.ts` (see `app.md`). Only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` ship in the app.

## Tests
- `scripts/test-db.sh` (`npm run test:db`) — starts the `supabase/postgres` image, applies all migrations, runs `supabase/tests/*.sql`: debug_reports (7 checks) and M1 core (50 checks: profile trigger, own-row access, cross-user denial incl. consent-for-another-user and profile updates, anon denial, append-only consents, command-text opt-in trigger and deletion on opt-out, export account fields incl. Google name and picture, public config read but no writes, `export_my_data` scoping, RLS on every public table, cascade delete).
- `tests/unit/edgeFunctions.test.ts` — both function handlers (auth, confirmation, errors, ETag/304, CORS).
- The full `supabase start` stack and `supabase functions serve` could not run in the cloud VM (some images are blocked), so functions are tested at the handler level; deployment steps are in HUMAN-TODO.
