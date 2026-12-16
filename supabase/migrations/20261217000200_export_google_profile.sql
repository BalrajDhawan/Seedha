-- The privacy policy says Google sign-in shares name, email and profile picture.
-- Include what Auth stores of those in the export (PRIV-2), from the caller's own token.
create or replace function public.export_my_data()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'user_id', auth.uid(),
    'account', jsonb_build_object(
      'email', auth.jwt() ->> 'email',
      'sign_in_method', auth.jwt() -> 'app_metadata' ->> 'provider',
      'sign_in_methods', coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb),
      'name', coalesce(auth.jwt() -> 'user_metadata' ->> 'full_name', auth.jwt() -> 'user_metadata' ->> 'name'),
      'picture_url', coalesce(auth.jwt() -> 'user_metadata' ->> 'avatar_url', auth.jwt() -> 'user_metadata' ->> 'picture')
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
