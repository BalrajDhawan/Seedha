-- ANL-2 admin view: saved queries as SQL views in a schema the app can NEVER reach.
--
-- * Schema `admin` is not exposed by the Data API (only `public` / `graphql_public` are), and anon /
--   authenticated get no rights on it anyway. Read these views in the Supabase dashboard SQL editor
--   (it runs as `postgres`) — see docs/ADMIN-QUERIES.md.
-- * The views read across all users (they bypass RLS as their owner), which is why nobody but the
--   owner / service role may read them. They show counts and package names only — never command text.
-- * Times are in UTC.

create schema if not exists admin;
revoke all on schema admin from public, anon, authenticated;
grant usage on schema admin to service_role;

-- Daily active users: people who started at least one task that day.
create or replace view admin.daily_active_users as
select (t.started_at at time zone 'utc')::date as day,
       count(distinct t.user_id) as active_users,
       count(*) as tasks
from public.tasks t
group by 1
order by 1 desc;

-- Tasks per user (pseudonymous user id), all time and last 30 days.
create or replace view admin.tasks_per_user as
select t.user_id,
       count(*) as tasks_all_time,
       count(*) filter (where t.started_at > now() - interval '30 days') as tasks_30d,
       count(*) filter (where t.status = 'done') as done_all_time,
       min(t.started_at) as first_task_at,
       max(t.started_at) as last_task_at
from public.tasks t
group by t.user_id
order by tasks_30d desc, tasks_all_time desc;

-- Success rate per day: done / finished (running tasks are left out; old ones are counted as never_finished).
create or replace view admin.success_rate_daily as
select (t.started_at at time zone 'utc')::date as day,
       count(*) filter (where t.status <> 'running') as finished,
       count(*) filter (where t.status = 'done') as done,
       count(*) filter (where t.status = 'failed') as failed,
       count(*) filter (where t.status = 'cancelled') as cancelled,
       count(*) filter (where t.status = 'needs_user') as asked_user,
       -- Never finished: the app was killed, or analytics was switched off mid-task (the end row is then skipped).
       count(*) filter (where t.status = 'running' and t.started_at < now() - interval '1 hour') as never_finished,
       round(100.0 * count(*) filter (where t.status = 'done') / nullif(count(*) filter (where t.status <> 'running'), 0), 1) as success_pct
from public.tasks t
group by 1
order by 1 desc;

-- Tokens per day per provider / model, from the individual AI calls (USE-1).
create or replace view admin.tokens_daily as
select (a.created_at at time zone 'utc')::date as day,
       a.provider,
       a.model,
       count(*) as ai_calls,
       sum(a.input_tokens) as input_tokens,
       sum(a.output_tokens) as output_tokens,
       round(avg(a.latency_ms)) as avg_latency_ms
from public.ai_calls a
group by 1, 2, 3
order by 1 desc, 5 desc;

-- Failure categories, last 30 days.
create or replace view admin.failure_categories_30d as
select coalesce(t.failure_category, 'UNKNOWN') as failure_category,
       count(*) as tasks
from public.tasks t
where t.status = 'failed' and t.started_at > now() - interval '30 days'
group by 1
order by 2 desc;

-- Top failing apps, last 30 days: apps seen in failed tasks, with the most common reason.
create or replace view admin.top_failing_apps_30d as
with per_app as (
  select pkg, t.status, coalesce(t.failure_category, 'UNKNOWN') as category
  from public.tasks t, unnest(t.app_packages) as pkg
  where t.started_at > now() - interval '30 days' and t.status <> 'running'
)
select pkg as app_package,
       count(*) filter (where status = 'failed') as failed_tasks,
       count(*) as tasks,
       round(100.0 * count(*) filter (where status = 'failed') / count(*), 1) as failed_pct,
       mode() within group (order by category) filter (where status = 'failed') as top_reason
from per_app
group by pkg
having count(*) filter (where status = 'failed') > 0
order by failed_tasks desc
limit 50;

-- Quick actions used, last 30 days.
create or replace view admin.quick_actions_30d as
select t.quick_action,
       count(*) as tasks,
       round(100.0 * count(*) filter (where t.status = 'done') / nullif(count(*) filter (where t.status <> 'running'), 0), 1) as success_pct
from public.tasks t
where t.quick_action is not null and t.started_at > now() - interval '30 days'
group by 1
order by 2 desc;

-- Setup funnel (ONB-2): how many people reached each step, in order, and the drop from the step before.
-- Signed up and consent come from their own tables; the permission steps from setup_events; first
-- task / first success from tasks. Optional permissions (microphone, notifications, battery) are listed
-- after the main path.
create or replace view admin.setup_funnel as
with steps(ord, step, users) as (
  select 1, 'signed_up', (select count(*) from public.profiles)
  union all select 2, 'consent_given', (select count(distinct c.user_id) from public.consents c where c.kind = 'agent_data' and c.accepted)
  union all select 3, 'setup_shown', (select count(*) from public.setup_events where step = 'setup_shown')
  union all select 4, 'restricted_settings', (select count(*) from public.setup_events where step = 'restricted_settings')
  union all select 5, 'accessibility', (select count(*) from public.setup_events where step = 'accessibility')
  union all select 6, 'setup_finished', (select count(*) from public.setup_events where step = 'setup_finished')
  union all select 7, 'ai_connected', (select count(*) from public.setup_events where step = 'ai_connected')
  union all select 8, 'first_task', (select count(distinct t.user_id) from public.tasks t)
  union all select 9, 'first_success', (select count(distinct t.user_id) from public.tasks t where t.status = 'done')
  union all select 20, 'optional: microphone', (select count(*) from public.setup_events where step = 'microphone')
  union all select 21, 'optional: notifications', (select count(*) from public.setup_events where step = 'notifications')
  union all select 22, 'optional: battery', (select count(*) from public.setup_events where step = 'battery')
)
select ord, step, users,
       case when ord < 20 then users - lag(users) over (partition by ord < 20 order by ord) end as change_from_previous,
       round(100.0 * users / nullif((select count(*) from public.profiles), 0), 1) as pct_of_signed_up
from steps
order by ord;

-- Nobody but the owner (postgres) and the service role may read any of this.
revoke all on all tables in schema admin from public, anon, authenticated;
grant select on all tables in schema admin to service_role;
