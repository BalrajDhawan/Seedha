-- ANL-2 admin queries. Paste one at a time into the Supabase dashboard → SQL Editor and press Run.
-- The views live in the `admin` schema (migration 20261219000100_admin_views.sql); the app can never
-- read them. Explanations: docs/ADMIN-QUERIES.md. Times are UTC.

-- 1. Daily active users (people who ran at least one task), last 30 days
select * from admin.daily_active_users limit 30;

-- 2. Tasks per user (pseudonymous ids), busiest first
select * from admin.tasks_per_user limit 50;

-- 3. Success rate per day
select * from admin.success_rate_daily limit 30;

-- 4. AI tokens per day, per provider and model
select * from admin.tokens_daily limit 60;

-- 5. Top failing apps, last 30 days
select * from admin.top_failing_apps_30d;

-- 6. Why tasks fail, last 30 days
select * from admin.failure_categories_30d;

-- 7. Quick actions used, last 30 days
select * from admin.quick_actions_30d;

-- 8. Setup funnel (ONB-2): where people drop off
select * from admin.setup_funnel;

-- 9. Weekly active users (not a view: change the interval as you like)
select date_trunc('week', started_at at time zone 'utc')::date as week, count(distinct user_id) as active_users
from public.tasks group by 1 order by 1 desc limit 12;
