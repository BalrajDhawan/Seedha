import { AgentError, type ErrorCategory } from '../agent/errors';
import { redact } from '../debug/redact';

/**
 * Typed AI provider failures. `kind` is finer than the analytics category so the
 * "Test connection" button (AI-3) can say exactly what went wrong in plain words.
 */
export type ProviderErrorKind =
  | 'auth' // key wrong, revoked, or the account may not use this API
  | 'quota' // no credit / billing not set up / quota used up
  | 'rate_limit' // too many requests right now, or the free/plan limit for now
  | 'network' // no internet, DNS, TLS, timeout
  | 'model' // model id does not exist or this key cannot use it
  | 'server' // provider is down / overloaded (5xx)
  | 'bad_request' // our request was refused (bug or unsupported option)
  | 'refused' // the model declined to answer (safety)
  | 'unknown';

const CATEGORY: Record<ProviderErrorKind, ErrorCategory> = {
  auth: 'AI_AUTH',
  quota: 'AI_QUOTA',
  rate_limit: 'AI_RATE_LIMIT',
  network: 'AI_NETWORK',
  model: 'UNKNOWN',
  server: 'UNKNOWN',
  bad_request: 'UNKNOWN',
  refused: 'UNKNOWN',
  unknown: 'UNKNOWN',
};

export class ProviderError extends AgentError {
  constructor(
    readonly kind: ProviderErrorKind,
    message: string,
    readonly status?: number,
  ) {
    // Provider messages can echo parts of the request; redact before they reach logs.
    super(CATEGORY[kind], redact(message).slice(0, 300));
    this.name = 'ProviderError';
  }
}

/**
 * True only for a failure to reach the server at all (offline, DNS, TLS, refused
 * connection, timeout). React Native and browsers report these as TypeError, but a
 * TypeError can also be a plain bug ("x is not a function") — those must NOT be
 * reported to the user or analytics as a network problem (STATUS carried-forward 3).
 */
const NETWORK_MESSAGE =
  /network request failed|failed to fetch|fetch failed|networkerror|load failed|network connection was lost|internet connection appears to be offline|could not connect|\btimed out\b|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|socket hang up|\b(?:ssl|tls)\b.*\b(?:handshake|error|failed|alert)\b|\bcertificate\b.*\b(?:invalid|expired|verify|verification|untrusted|unknown|failed)\b|\b(?:UNABLE_TO_VERIFY_LEAF_SIGNATURE|CERT_HAS_EXPIRED|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN|ERR_SSL_\w+|ERR_TLS_\w+)\b/i;

export function isNetworkFailure(e: unknown): boolean {
  if (e instanceof ProviderError) return e.kind === 'network';
  if (!(e instanceof Error)) return false;
  const cause = (e as Error & { cause?: { code?: unknown; message?: unknown } }).cause;
  const causeText = cause ? `${String(cause.code ?? '')} ${String(cause.message ?? '')}` : '';
  if (e.name === 'TimeoutError') return true;
  if (!(e instanceof TypeError)) return false;
  return NETWORK_MESSAGE.test(e.message) || NETWORK_MESSAGE.test(causeText);
}

/** Classifies an HTTP error response from any provider. `body` is the parsed JSON (or text). */
export function classifyHttpError(status: number, body: unknown, provider?: string): ProviderError {
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? '');
  const err = (body && typeof body === 'object' ? (body as { error?: unknown }).error : undefined) as
    | { message?: unknown; code?: unknown; type?: unknown; status?: unknown }
    | string
    | undefined;
  const message = typeof err === 'string' ? err : String(err?.message ?? text ?? `HTTP ${status}`);
  const code = typeof err === 'object' && err ? `${String(err.code ?? '')} ${String(err.type ?? '')} ${String(err.status ?? '')}` : '';
  const all = `${code} ${message} ${text}`.toLowerCase();

  // Gemini answers its free-tier per-minute/per-day limits with 429 + "exceeded your current
  // quota … billing": that is a rate limit for the user, not missing credit.
  if (provider === 'gemini' && status === 429) return new ProviderError('rate_limit', message, status);
  if (/insufficient_quota|credit balance|billing|exceeded your current quota|payment required|no credit/.test(all) || status === 402) {
    return new ProviderError('quota', message, status);
  }
  if (status === 401 || /api_key_invalid|api key not valid|invalid_api_key|authentication_error|invalid x-api-key|incorrect api key/.test(all)) {
    return new ProviderError('auth', message, status);
  }
  if (status === 429 || /resource_exhausted|rate_limit|usage_limit/.test(all)) return new ProviderError('rate_limit', message, status);
  if (status === 403) return new ProviderError('auth', message, status);
  if (status === 404 || /model_not_found|not_found_error|is not found for api version|does not exist/.test(all)) {
    return new ProviderError('model', message, status);
  }
  if (status === 529 || status >= 500) return new ProviderError('server', message, status);
  if (status >= 400) return new ProviderError('bad_request', message, status);
  return new ProviderError('unknown', message, status);
}
