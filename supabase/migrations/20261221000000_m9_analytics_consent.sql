-- M9 / OSS-7: the "What we collect" switch (profiles.analytics_enabled) logs every change in the append-only
-- consent log, like "Help improve" does. Only widens the allowed `kind` values; nothing is removed or changed.
alter table public.consents drop constraint if exists consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind in ('agent_data', 'command_text', 'analytics'));

comment on column public.consents.kind is
  'agent_data = the ONB-3 consent screen; command_text = "Help improve" (ANL-1); analytics = the "What we collect" switch for usage numbers and crash reports (OSS-7).';
