import { abortError } from '../agent/errors';
import { classifyHttpError, isNetworkFailure, ProviderError } from './errors';

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export const DEFAULT_TIMEOUT_MS = 90_000;

/**
 * One HTTP call to an AI provider. Adds a timeout, passes STOP's AbortSignal through,
 * and turns every failure into a typed ProviderError:
 *  - could not reach the server → 'network' (only real network failures, see isNetworkFailure)
 *  - HTTP error → classifyHttpError
 * Returns the response body as text (JSON or SSE; the caller parses it).
 */
export async function aiRequest(
  url: string,
  init: { method?: string; headers: Record<string, string>; body: string },
  opts: { signal?: AbortSignal; fetchImpl?: FetchLike; timeoutMs?: number; provider?: string } = {},
): Promise<{ status: number; text: string }> {
  const fetchImpl = opts.fetchImpl ?? ((u, i) => fetch(u, i));
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const onStop = () => controller.abort();
  if (opts.signal?.aborted) {
    clearTimeout(timer);
    throw abortError();
  }
  opts.signal?.addEventListener('abort', onStop);
  try {
    let res: Response;
    let text: string;
    try {
      res = await fetchImpl(url, { method: init.method ?? 'POST', headers: init.headers, body: init.body, signal: controller.signal });
      text = await res.text();
    } catch (e) {
      if (opts.signal?.aborted) throw abortError();
      if (timedOut) throw new ProviderError('network', 'The AI took too long to answer (timed out).');
      if (isNetworkFailure(e)) throw new ProviderError('network', (e as Error).message);
      throw new ProviderError('unknown', (e as Error)?.message ?? String(e));
    }
    if (res.status >= 400) throw classifyHttpError(res.status, parseJsonOrText(text), opts.provider);
    return { status: res.status, text };
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onStop);
  }
}

export function parseJsonOrText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function parseJson<T>(text: string): T {
  const v = parseJsonOrText(text);
  if (typeof v !== 'object' || v === null) throw new ProviderError('unknown', 'The AI sent an answer we could not read.');
  return v as T;
}

/** Elapsed time helper (performance.now is not on every runtime). */
export const clock = (): number => Date.now();
