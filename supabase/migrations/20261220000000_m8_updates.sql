-- M8 (updates & release prep): two new remote-config keys for UPD-1 / UPD-2, and clearer descriptions of the
-- native version gate. Non-destructive: new keys are inserted only if missing; existing values are not changed.
-- The app ships the same defaults in src/config/remoteConfigDefaults.ts for offline use, and validates every
-- value (a bad value falls back to the default, so a typo never locks anyone out).

insert into public.remote_config (key, value, description) values
  ('update_download_url', 'null',
   'UPD-2: https link behind "Download the new version" (Update needed screen and banner). null = the official releases page built into the app. Only plain https links without a user name are accepted.'),
  ('critical_updates', '{"beta": null, "production": null}',
   'UPD-1: per update channel, an ISO time (e.g. "2026-12-20T10:00:00Z"). Over-the-air updates published at or after it are CRITICAL for phones running older code: applied at once with a short notice, never during a task. null = none. See docs/RELEASE.md.')
on conflict (key) do nothing;

update public.remote_config
set description = 'UPD-2: installed native build numbers (Android versionCode, NATIVE_BUILD in app.config.ts) below this see the blocking "Update needed" screen. Raise only after the new APK is downloadable. See docs/RELEASE.md.'
where key = 'min_native_version';

update public.remote_config
set description = 'UPD-2: installed native build numbers (Android versionCode) below this see a dismissible "update available" banner. See docs/RELEASE.md.'
where key = 'recommended_native_version';
