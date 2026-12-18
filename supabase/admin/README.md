# Admin queries (owner only)

Saved SQL for the usage numbers (PRD ANL-2): daily active users, tasks per user, success rate, tokens per
day, top failing apps and the setup funnel. Copy a query from `queries.sql` into the Supabase dashboard
(SQL Editor) and press **Run**. How to read each result: [`docs/ADMIN-QUERIES.md`](../../docs/ADMIN-QUERIES.md).

The views behind them are created by `supabase/migrations/20261219000100_admin_views.sql` in a schema
(`admin`) that the app and its public key can never reach. There is no admin screen in the app.
