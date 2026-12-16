// Deno entry point (Supabase Edge Function). Logic lives in handler.ts.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { handleRemoteConfig, type ConfigRow } from './handler.ts';

Deno.serve((req) =>
  handleRemoteConfig(req, {
    loadRows: async () => {
      // remote_config is public-read under RLS, so the anon key is enough.
      const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
      const { data, error } = await sb.from('remote_config').select('key, value, version');
      if (error) throw new Error(error.message);
      return (data ?? []) as ConfigRow[];
    },
  }),
);
