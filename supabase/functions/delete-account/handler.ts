import { bearerToken, corsHeaders, json } from '../_shared/http.ts';

/**
 * POST /functions/v1/delete-account  body: {"confirm":"DELETE"}  (PRIV-1)
 * Deletes the calling user from Supabase Auth. Every table references auth.users
 * with ON DELETE CASCADE, so all of the user's rows go with it (tested in
 * supabase/tests/m1_core_rls.sql). The app then wipes its local data.
 */
export type DeleteDeps = {
  /** Returns the user id for a valid access token, or null. */
  getUserId: (accessToken: string) => Promise<string | null>;
  /** Deletes the auth user (service role). Throws on failure. */
  deleteUser: (userId: string) => Promise<void>;
  log?: (msg: string) => void;
};

export async function handleDeleteAccount(req: Request, deps: DeleteDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const token = bearerToken(req);
  if (!token) return json({ error: 'not_signed_in' }, 401);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'confirmation_required' }, 400);
  }
  if ((body as { confirm?: unknown } | null)?.confirm !== 'DELETE') {
    return json({ error: 'confirmation_required' }, 400);
  }

  const userId = await deps.getUserId(token).catch(() => null);
  if (!userId) return json({ error: 'not_signed_in' }, 401);

  try {
    await deps.deleteUser(userId);
  } catch (e) {
    // Never log tokens or personal data; the user id is enough to investigate.
    deps.log?.(`delete-account failed for ${userId}: ${(e as Error).message}`);
    return json({ error: 'delete_failed' }, 500);
  }
  return json({ deleted: true });
}
