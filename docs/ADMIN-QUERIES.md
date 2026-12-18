# Admin queries — how many people use the app, and where it goes wrong

**In short:** The server keeps usage numbers for every task (never screen contents). To look at them, open the
Supabase dashboard, go to **SQL Editor**, paste one line from [`supabase/admin/queries.sql`](../supabase/admin/queries.sql)
and press **Run**. Each line reads a ready-made "view" (a saved query). Only you (the project owner) can run
them; the app cannot. There is no admin screen inside the app (PRD ANL-2: saved queries are enough for now).

## How to run
1. Open https://supabase.com/dashboard → your project → **SQL Editor** → **New query**.
2. Paste, for example, `select * from admin.daily_active_users limit 30;` and press **Run** (or Ctrl+Enter).
3. To keep one handy, press **Save** in the editor and give it a name ("DAU", "Funnel", …).

The numbers start after the M7 migrations are on the server (the orchestrator applies them) and the M7 app is
installed. Users who switched analytics off are not counted from then on. All times are UTC.

## The views
| View | Answers | Columns |
|---|---|---|
| `admin.daily_active_users` | How many people used it each day? | `day`, `active_users` (ran ≥ 1 task), `tasks` |
| `admin.tasks_per_user` | Who uses it a lot, who tried once? | `user_id` (random id, not a name), `tasks_all_time`, `tasks_30d`, `done_all_time`, first / last task time |
| `admin.success_rate_daily` | Does it work? | `day`, `finished`, `done`, `failed`, `cancelled`, `asked_user`, `never_finished` (still "running" after an hour), `success_pct` (done ÷ finished) |
| `admin.tokens_daily` | How much AI is used (and roughly what users pay their AI provider)? | `day`, `provider`, `model`, `ai_calls`, `input_tokens`, `output_tokens`, `avg_latency_ms` |
| `admin.top_failing_apps_30d` | Which apps does the agent struggle with? | `app_package` (e.g. `com.whatsapp`), `failed_tasks`, `tasks`, `failed_pct`, `top_reason` |
| `admin.failure_categories_30d` | Why do tasks fail? | `failure_category` (see below), `tasks` |
| `admin.quick_actions_30d` | Which shortcuts (YouTube search, alarm, …) are used and do they work? | `quick_action`, `tasks`, `success_pct` |
| `admin.setup_funnel` | Where do new people give up during setup? | `step`, `users`, `change_from_previous`, `pct_of_signed_up` |

**Setup funnel steps, in order:** signed up → agreed to the consent screen → saw the phone-setup checklist →
"Allow restricted settings" ✓ → Accessibility ✓ → finished setup → connected an AI → ran a first task → first
task that worked. The optional permissions (microphone, notifications, battery) are listed after the main path.
A big negative `change_from_previous` shows the step where people stop. (Restricted settings is ✓ on its own on
phones that don't need it, and "finished setup" includes people who pressed "Skip for now".)

**Failure categories:** `PERMISSION_MISSING` (Accessibility off), `AI_AUTH` (bad key), `AI_QUOTA` (no credit),
`AI_RATE_LIMIT` (AI busy), `AI_NETWORK` (no internet), `STEP_LIMIT` / `TIMEOUT` (gave up), `BLOCKED_APP`
(password, payment or switched-off app), `BLOCKED_ACTION` (payments paused, money on screen, kill switch),
`USER_CANCELLED` (STOP / Cancel), `ELEMENT_NOT_FOUND`, `UNKNOWN`.

**Tasks that stay "running":** a task first writes a "running" row and replaces it when it ends. If the app is killed mid-task, or the person switches analytics off before the task ends (the server then skips the end row), the row stays "running" for ever. The views leave running rows out of success rates and count old ones as `never_finished`; DAU and tasks-per-user still count them as tasks started.

## What is (and is not) in there
- Per task: start / end time, outcome, failure category, steps, duration, tokens, AI provider and model, the
  quick action used, the Android package names of the apps the agent saw, the app version and the version of
  the assistant's instructions. Per AI request: provider, model, tokens, how long it took. Setup steps reached.
- **Never:** screen text, what the AI said, names of people, messages, codes, money amounts, keys. Command text
  only for users who switched on "Help improve" (numbers and addresses removed) — it is in `public.tasks.command_text`,
  deliberately **not** in any admin view.
- Deleting an account deletes all of that person's rows.

## Safety notes
- The views read across all users, so they are kept away from the app: the `admin` schema is not published by
  Supabase's API and the app's roles (`anon`, `authenticated`) have no rights on it (tested in
  `supabase/tests/m7_analytics.sql`). Do not add `admin` to "Exposed schemas" in the API settings.
- Don't export these results to public places: `user_id` is a pseudonym but still personal data under DPDP / GDPR.
