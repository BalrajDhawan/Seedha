// Deno entry point (Supabase Edge Function). Logic lives in handler.ts.
// SUPABASE_SERVICE_ROLE_KEY is provided by Supabase to Edge Functions; it never ships in the app.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { handleDeleteAccount } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve((req) =>
  handleDeleteAccount(req, {
    getUserId: async (token) => {
      const { data, error } = await admin.auth.getUser(token);
      return error ? null : (data.user?.id ?? null);
    },
    deleteUser: async (id) => {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw new Error(error.message);
    },
    log: (m) => console.error(m),
  }),
);
