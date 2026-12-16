# Status

**In plain words:** Setup is done. The team is now building Milestone 0 (the app skeleton and the "can it see and tap on a phone?" test).

| | |
|---|---|
| Current milestone | M0 — Foundations + proof of the hard part |
| Review round | 1 |
| Working branch | `claude/compassionate-cori-r3wwlb` (see note below) |
| Blocked on owner | Keys/accounts — see `docs/HUMAN-TODO.md` |

## Done
- Setup (16 Dec 2026): tools checked; `eas-cli` 28.4.1 and `supabase` CLI 3.6.0 installed; tracking docs, `.gitignore` and `.env.example` created.

## In progress
- M0 round 1 (developer).

## Blocked / waiting
- No `EXPO_TOKEN` yet → can't build phone APKs (needed at end of M0).
- No `GEMINI_API_KEY` yet → live AI tests skipped until then.
- No `SUPABASE_ACCESS_TOKEN` / project → debug reports tested on local Supabase only.

## Note on branches
CLAUDE.md asks for one branch per milestone (`m<N>-<slug>`). This cloud session may only push to `claude/compassionate-cori-r3wwlb`, so M0 work goes there. The owner merges it to `main`; later milestones can use `m<N>-…` branches once the owner allows it.

## Notion
Notion sync pending for M0.
