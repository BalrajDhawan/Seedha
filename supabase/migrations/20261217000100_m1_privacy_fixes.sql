-- M1 review fixes (privacy promises in docs/legal/privacy-policy.md).

-- 1. Switching "Help improve" off deletes command text already stored for that user,
--    so "kept until you switch it off" is true.
create or replace function private.forget_command_text_on_opt_out()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.share_command_text and not new.share_command_text then
    update public.tasks set command_text = null where user_id = new.id and command_text is not null;
  end if;
  return new;
end $$;
revoke all on function private.forget_command_text_on_opt_out() from public;
create trigger profiles_forget_command_text after update of share_command_text on public.profiles
  for each row execute function private.forget_command_text_on_opt_out();

-- 2. Export also lists the account email and sign-in method (both are stored by Auth).
--    Taken from the caller's own token, so no access to auth.users is needed.
create or replace function public.export_my_data()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'user_id', auth.uid(),
    'account', jsonb_build_object(
      'email', auth.jwt() ->> 'email',
      'sign_in_method', auth.jwt() -> 'app_metadata' ->> 'provider',
      'sign_in_methods', coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb)
    ),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'devices', coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at) from public.devices d where d.user_id = auth.uid()), '[]'::jsonb),
    'consents', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.consents c where c.user_id = auth.uid()), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) order by t.started_at) from public.tasks t where t.user_id = auth.uid()), '[]'::jsonb),
    'ai_calls', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at) from public.ai_calls a where a.user_id = auth.uid()), '[]'::jsonb)
  );
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
