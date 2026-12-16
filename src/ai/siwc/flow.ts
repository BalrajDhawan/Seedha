import type { SiwcConfig } from '../../config/remoteConfigDefaults';
import { classifyHttpError, isNetworkFailure, ProviderError } from '../errors';
import { parseJsonOrText, scrubSecrets, type FetchLike } from '../http';
import { SECRET_NAMES, type SecretStore } from '../secrets';
import { createPkce, randomUrlSafe, randomUuid } from './pkce';

/**
 * "Continue with ChatGPT" (AI-5): OpenAI's sign-in for open-source apps.
 *
 *  1. First sign-in registers this install with OpenAI: client_id = "dynamic_agent_client"
 *     plus a stable ext_agent_host_id (random per install) and agent_name_hint (our name).
 *     The callback returns the client_id OpenAI issued; we keep it and use it from then on.
 *  2. Authorization code + PKCE (S256), state and nonce; the browser is a Chrome Custom Tab.
 *  3. The redirect goes to http://127.0.0.1:<port><path>, served for a few minutes by a
 *     tiny listener inside the app (native, modules/seedha-agent/.../loopback). It only
 *     accepts a request with our state.
 *  4. The code is exchanged for tokens (scope must include chatgpt.tokens.use.direct);
 *     tokens live only in secure storage. Refresh rotates the refresh token.
 *
 * Endpoints and parameter names are ASSUMPTIONS until checked against OpenAI's docs
 * (docs/QUESTIONS.md 6); they come from remote config so they can be fixed without an
 * app update. The whole feature stays behind the `siwc_enabled` flag (off).
 */
export const DYNAMIC_CLIENT_ID = 'dynamic_agent_client';
export const REQUIRED_SCOPE = 'chatgpt.tokens.use.direct';
export const SIGN_IN_TIMEOUT_MS = 10 * 60_000;
/** Refresh this long before the access token expires. */
export const REFRESH_MARGIN_MS = 2 * 60_000;

export type StoredTokens = {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms. */
  expiresAt: number;
  scope?: string;
  /** From the id token, only to show "Signed in as …". */
  email?: string;
};

export type CallbackResult = { ok: true; query: Record<string, string> } | { ok: false; error: string };

export type SiwcDeps = {
  config: SiwcConfig;
  secrets: SecretStore;
  agentName: string;
  /** Deep link shown on the "you can go back" page. */
  returnUrl: string;
  /** Opens the authorize URL in a Custom Tab (web: a popup). */
  openBrowser: (url: string) => Promise<void>;
  /** Closes the Custom Tab if the platform allows it. */
  closeBrowser?: () => void;
  /** Binds 127.0.0.1:port and resolves with the first valid callback (native). */
  awaitCallback: (o: { port: number; path: string; state: string; timeoutMs: number; returnUrl: string }) => Promise<CallbackResult>;
  cancelCallback: () => void;
  /** Keeps the app process alive while the user is in the browser (foreground service). */
  keepAlive?: { start(): void; stop(): void };
  fetchImpl?: FetchLike;
  now?: () => number;
  log?: (line: string) => void;
};

export type SignInResult =
  | { status: 'signed_in'; email?: string }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

export function buildAuthorizeUrl(
  config: SiwcConfig,
  p: { clientId: string; hostId: string; agentName: string; challenge: string; state: string; nonce: string },
): string {
  const params: [string, string][] = [
    ['response_type', 'code'],
    ['client_id', p.clientId],
    ['redirect_uri', redirectUri(config)],
    ['scope', config.scope],
    ['resource', config.resource],
    ['code_challenge', p.challenge],
    ['code_challenge_method', 'S256'],
    ['state', p.state],
    ['nonce', p.nonce],
    ['ext_agent_host_id', p.hostId],
    ['agent_name_hint', p.agentName],
  ];
  return `${config.authorize_url}?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

export const redirectUri = (c: SiwcConfig): string => `http://127.0.0.1:${c.redirect_port}${c.redirect_path}`;

const form = (o: Record<string, string>) =>
  Object.entries(o)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

/** Reads the email claim from an id token (no signature check: display only). */
export function emailFromIdToken(idToken: unknown): string | undefined {
  if (typeof idToken !== 'string') return undefined;
  const part = idToken.split('.')[1];
  if (!part) return undefined;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeBase64(b64);
    const claims = JSON.parse(json) as { email?: unknown };
    return typeof claims.email === 'string' && claims.email.length <= 200 ? claims.email : undefined;
  } catch {
    return undefined;
  }
}

function decodeBase64(b64: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const c of b64.replace(/=+$/, '')) {
    const i = chars.indexOf(c);
    if (i < 0) throw new Error('bad base64');
    value = (value << 6) | i;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >> bits) & 0xff);
    }
  }
  return decodeURIComponent(bytes.map((b) => `%${b.toString(16).padStart(2, '0')}`).join(''));
}

export class ChatGptSession {
  private refreshing: Promise<StoredTokens> | null = null;

  constructor(private readonly deps: SiwcDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  async loadTokens(): Promise<StoredTokens | null> {
    const raw = await this.deps.secrets.get(SECRET_NAMES.chatgptTokens);
    if (!raw) return null;
    try {
      const t = JSON.parse(raw) as StoredTokens;
      return typeof t.accessToken === 'string' && typeof t.refreshToken === 'string' ? t : null;
    } catch {
      return null;
    }
  }

  async isSignedIn(): Promise<boolean> {
    return (await this.loadTokens()) !== null;
  }

  private async hostId(): Promise<string> {
    const s = this.deps.secrets;
    let id = await s.get(SECRET_NAMES.chatgptHostId);
    if (!id) {
      id = `urn:uuid:${randomUuid()}`;
      await s.set(SECRET_NAMES.chatgptHostId, id);
    }
    return id;
  }

  async signIn(): Promise<SignInResult> {
    const { config, secrets } = this.deps;
    const log = this.deps.log ?? (() => {});
    const savedClient = await secrets.get(SECRET_NAMES.chatgptClientId);
    const clientId = savedClient ?? DYNAMIC_CLIENT_ID;
    const pkce = await createPkce();
    const state = randomUrlSafe(32);
    const nonce = randomUrlSafe(32);
    const url = buildAuthorizeUrl(config, { clientId, hostId: await this.hostId(), agentName: this.deps.agentName, challenge: pkce.challenge, state, nonce });

    this.deps.keepAlive?.start();
    try {
      const pending = this.deps.awaitCallback({
        port: config.redirect_port,
        path: config.redirect_path,
        state,
        timeoutMs: SIGN_IN_TIMEOUT_MS,
        returnUrl: this.deps.returnUrl,
      });
      // If the port cannot be opened, the listener fails at once: don't open the browser then.
      const early = await Promise.race([pending, new Promise<null>((r) => setTimeout(() => r(null), 250))]);
      if (early && !early.ok) return this.callbackFailure(early.error);
      log(`chatgpt sign-in: opening browser (${savedClient ? 'saved client' : 'first registration'})`);
      await this.deps.openBrowser(url);
      const cb = early ?? (await pending);
      this.deps.closeBrowser?.();
      if (!cb.ok) return this.callbackFailure(cb.error);
      const q = cb.query;
      if (q.error) return q.error === 'access_denied' ? { status: 'cancelled' } : { status: 'failed', message: `ChatGPT sign-in failed (${q.error.slice(0, 60)}).` };
      if (q.state !== state || !q.code) return { status: 'failed', message: 'The sign-in answer did not match. Please try again.' };
      const issued = q.client_id && /^[A-Za-z0-9._:-]{1,200}$/.test(q.client_id) ? q.client_id : savedClient;
      if (!issued || issued === DYNAMIC_CLIENT_ID) {
        return { status: 'failed', message: 'OpenAI did not finish registering this app. Please try again.' };
      }
      const tokens = await this.tokenRequest({
        grant_type: 'authorization_code',
        code: q.code,
        redirect_uri: redirectUri(config),
        client_id: issued,
        code_verifier: pkce.verifier,
        resource: config.resource,
      });
      await secrets.set(SECRET_NAMES.chatgptClientId, issued);
      await this.saveTokens(tokens);
      log('chatgpt sign-in: done');
      return { status: 'signed_in', email: tokens.email };
    } catch (e) {
      log(`chatgpt sign-in failed: ${(e as Error).message}`);
      if (e instanceof ProviderError && e.kind === 'network') return { status: 'failed', message: 'No internet connection. Check it and try again.' };
      return { status: 'failed', message: e instanceof ProviderError ? e.message : 'ChatGPT sign-in failed. Please try again.' };
    } finally {
      this.deps.cancelCallback();
      this.deps.keepAlive?.stop();
    }
  }

  private callbackFailure(error: string): SignInResult {
    if (error === 'TIMEOUT') return { status: 'failed', message: 'Sign-in took too long. Please try again.' };
    if (error === 'CANCELLED') return { status: 'cancelled' };
    if (error === 'PORT_BUSY') return { status: 'failed', message: 'Another app is using the sign-in port. Close other AI apps and try again.' };
    return { status: 'failed', message: 'ChatGPT sign-in is not available on this phone.' };
  }

  private async tokenRequest(body: Record<string, string>): Promise<StoredTokens> {
    const fetchImpl = this.deps.fetchImpl ?? ((u, i) => fetch(u, i));
    let res: Response;
    let text: string;
    try {
      res = await fetchImpl(this.deps.config.token_url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: form(body),
      });
      text = await res.text();
    } catch (e) {
      if (isNetworkFailure(e)) throw new ProviderError('network', (e as Error).message);
      throw new ProviderError('unknown', (e as Error).message);
    }
    // Never let a token we sent (code, verifier, refresh token) come back in an error message.
    const json = parseJsonOrText(scrubSecrets(text, [body.code, body.code_verifier, body.refresh_token].filter((v): v is string => !!v)));
    if (res.status >= 400) {
      // invalid_grant / revoked refresh tokens come back as 400–403: sign in again.
      if (res.status >= 400 && res.status <= 403) throw new ProviderError('auth', 'Your ChatGPT sign-in has expired. Please sign in again.', res.status);
      throw classifyHttpError(res.status, json);
    }
    const t = (json ?? {}) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; scope?: unknown; id_token?: unknown };
    if (typeof t.access_token !== 'string' || typeof t.refresh_token !== 'string' || typeof t.expires_in !== 'number' || t.expires_in <= 0) {
      throw new ProviderError('auth', 'OpenAI sent an incomplete sign-in answer.');
    }
    const scope = typeof t.scope === 'string' ? t.scope : undefined;
    if (scope !== undefined && !scope.split(' ').includes(REQUIRED_SCOPE)) {
      throw new ProviderError('auth', 'This ChatGPT account did not allow plan usage. Check that you have a Plus or Pro plan.');
    }
    return { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: this.now() + t.expires_in * 1000, scope, email: emailFromIdToken(t.id_token) };
  }

  private async saveTokens(t: StoredTokens): Promise<void> {
    await this.deps.secrets.set(SECRET_NAMES.chatgptTokens, JSON.stringify(t));
  }

  /** Valid access token, refreshed when it is about to expire. Null when not signed in. */
  async getAccessToken(force = false): Promise<string | null> {
    const t = await this.loadTokens();
    if (!t) return null;
    if (!force && t.expiresAt - this.now() > REFRESH_MARGIN_MS) return t.accessToken;
    return (await this.refresh(t)).accessToken;
  }

  /** Single flight: refresh tokens rotate, so two parallel refreshes would log the user out. */
  private refresh(t: StoredTokens): Promise<StoredTokens> {
    this.refreshing ??= (async () => {
      try {
        const clientId = await this.deps.secrets.get(SECRET_NAMES.chatgptClientId);
        if (!clientId) {
          await this.signOut();
          throw new ProviderError('auth', 'Please sign in to ChatGPT again.');
        }
        let next: StoredTokens;
        try {
          next = await this.tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refreshToken, client_id: clientId, resource: this.deps.config.resource });
        } catch (e) {
          if (e instanceof ProviderError && e.kind === 'auth') await this.signOut();
          throw e;
        }
        next.email ??= t.email;
        await this.saveTokens(next);
        return next;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  /**
   * Removes the tokens from the phone (AC: "sign-out removes tokens"). The issued client id
   * and host id stay so the next sign-in reuses this app's registration. OpenAI's token
   * revocation endpoint is not confirmed yet (QUESTIONS 6), so nothing is revoked remotely;
   * the user can disconnect the app in their ChatGPT settings.
   */
  async signOut(): Promise<void> {
    await this.deps.secrets.remove(SECRET_NAMES.chatgptTokens);
  }
}
