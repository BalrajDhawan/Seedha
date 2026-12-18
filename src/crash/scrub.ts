import { textsShowMoney } from '../agent/safety/money';
import { ERROR_CATEGORIES } from '../agent/errors';
import { redact } from '../debug/redact';

/**
 * ANL-3: personal data is removed from every crash report BEFORE it leaves the phone (Sentry `beforeSend`
 * and `beforeBreadcrumb`). What stays: the error type, our own code's stack trace, the app version and the
 * phone model / Android version. What goes:
 *  - screen text, commands, messages, recipient names: anything in quotes, all "extra" data, all console /
 *    touch / input breadcrumbs, the user block, request bodies, cookies and headers;
 *  - keys and tokens (src/debug/redact.ts patterns), and URL query strings (Gemini puts the key there);
 *  - codes, phone numbers and money amounts: every digit becomes "#"; a text that still reads as money is
 *    removed whole; e-mail / UPI-style addresses become "[address]".
 * Pure functions, unit-tested in tests/unit/crash.test.ts.
 */
const QUOTED = /"[^"]*"|'[^'\s][^']*'|“[^”]*”|‘[^’]*’|«[^»]*»/g;
const ADDRESS = /[^\s@"'()<>[\]{}]+@[^\s@"'()<>[\]{}]+/g;
const DIGIT = /[0-9०-९੦-੯૦-૯০-৯௦-௯౦-౯೦-೯൦-൯٠-٩۰-۹０-９]/g;
const MAX_TEXT = 300;

/**
 * Words an error message may keep. Anything else that reads like a plain word (a name such as "Mom" or
 * "Rahul", words of a message, any non-Latin script) becomes "…". Code-like tokens (runAgent, TypeError,
 * AI_NETWORK, a.b) stay, so the message still says where it broke.
 */
const SAFE_WORDS = new Set(
  `a an the of to in on at by for from with without into onto over under is are was were be been being not no
  can cannot could would should will may might must do does did done has have had it its this that these those
  there here than then and or but if else when while after before during because so as all any some none
  each every one two few many more most less least only also again still yet already just very too
  undefined null nan infinity true false object objects function functions property properties value values
  type types error errors exception exceptions failed fail failure fails unexpected unknown invalid missing
  expected token tokens end input output json parse parsing syntax reference range eval uri internal aggregate
  read reading write writing call calling called calls apply bind constructor prototype instance length index
  array string number boolean symbol bigint date map set promise rejection rejected unhandled handled resolve
  network request requests response responses timeout timed out aborted abort cancelled canceled offline
  connection connect connected disconnected refused reset socket host server status code codes http https
  fetch load loading loaded module modules native bridge component components render rendering hook hooks
  state props context provider providers screen screens view views text button node nodes tap type typing
  scroll back home open opening opened close closed start started stop stopped task tasks step steps agent
  service services accessibility permission permissions denied allowed blocked access storage key keys secure
  maximum minimum stack size exceeded memory too large small empty full not found missing limit limits
  file files path directory url uri id ids name names list item items element elements window windows
  supabase gemini openai anthropic chatgpt sentry expo hermes react android kotlin java
  redacted address removed bearer api auth authorization unauthorized forbidden quota rate model models
  new old first last next previous current already ready busy running stuck lost expired expire otp pin
  get post put patch delete head options mail email sms message messages send sent test crash debug`.split(/\s+/).filter(Boolean),
);
const TOKEN = /([A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*)|([^\u0000-\u007F\s…]+)/g;
/**
 * Tokens kept besides SAFE_WORDS (review M7-round1 SHOULD-1): only error class names ("TypeError",
 * "java.lang.IllegalStateException", "AgentError") and our own failure categories ("AI_NETWORK").
 * Any other CamelCase, dotted, underscore or file-name-like token ("RahulSharma", "rahul.sharma",
 * "Rahul_Sharma_resume.pdf") becomes "…" — the stack trace still says where it broke.
 */
const ERROR_TYPE = /^(?:[a-z][a-z0-9]*\.)*[A-Z][A-Za-z0-9]*(?:Error|Exception)$/;
const CATEGORY = new Set<string>(ERROR_CATEGORIES);
const codeLike = (w: string) => ERROR_TYPE.test(w) || CATEGORY.has(w);

function keepSafeWords(s: string): string {
  return s
    .replace(TOKEN, (w: string, ascii?: string) => (ascii && (SAFE_WORDS.has(ascii.toLowerCase()) || codeLike(ascii)) ? w : '…'))
    .replace(/…(?:[\s,'’-]*…)+/g, '…');
}

/** One piece of free text from an error or breadcrumb. */
export function scrubText(input: unknown): string {
  if (typeof input !== 'string') return '';
  // Money anywhere (also in words: "five hundred rupees") → the whole text goes.
  if (textsShowMoney([input])) return '[removed]';
  let s = redact(input).replace(/\bhttps?:\/\/[^\s"']+/g, (u) => stripUrl(u));
  s = s.replace(QUOTED, '[text]').replace(ADDRESS, '[address]').replace(DIGIT, '#').replace(/#(?:[\s.,:/-]*#)+/g, '#');
  // URLs (already reduced to scheme + host) are kept as they are.
  const urls: string[] = [];
  s = s.replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"']*/gi, (u) => `\u0001${urls.push(u) - 1}\u0001`);
  s = keepSafeWords(s).replace(/\u0001(\d+)\u0001/g, (_m, i: string) => urls[Number(i)] ?? '');
  return s.length > MAX_TEXT ? `${s.slice(0, MAX_TEXT)}…` : s;
}

/**
 * Keeps only the scheme and host of a URL; any path becomes "/…" (path segments can hold names, ids or
 * tokens — review M7-round1 SHOULD-1). The query string and fragment always go.
 */
export function stripUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const m = /^([a-z][a-z0-9+.-]*:\/\/[^/?#\s]*)([^?#\s]*)/i.exec(url);
  if (!m) return scrubRoute(url);
  const path = m[2] ?? '';
  return `${m[1]}${path && path !== '/' ? '/…' : ''}`;
}

/** The app's own screen names: a navigation path made only of these is kept, anything else is "/…". */
const ROUTE_WORDS = new Set(
  `index settings usage safety activity ai ai-help voice display permissions tutorial consent sign-in auth-callback
  delete-account legal privacy terms debug ask gemini openai anthropic chatgpt`.split(/\s+/).filter(Boolean),
);
export function scrubRoute(path: unknown): string {
  if (typeof path !== 'string') return '';
  const p = path.split(/[?#]/)[0] ?? '';
  if (p === '' || p === '/') return p;
  const segs = p.replace(/^\//, '').split('/');
  return segs.every((x) => ROUTE_WORDS.has(x)) ? p : '/…';
}

const noQuery = (s: string) => s.split(/[?#]/)[0] ?? '';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Contexts that describe the phone and the app, never the user or the screen. */
const KEEP_CONTEXTS = new Set(['app', 'device', 'os', 'runtime', 'react_native_context', 'trace']);
const CONTEXT_DROP_KEYS = /name|user|email|ip|locale|timezone|id$/i;
/** Breadcrumb categories kept (with scrubbed text). Everything else (console, touch, ui.*, xhr …) is dropped. */
const KEEP_BREADCRUMBS = new Set(['navigation', 'app.lifecycle', 'device.event', 'sentry.event', 'fetch', 'http', 'xhr']);
const HTTP = new Set(['fetch', 'http', 'xhr']);

export function scrubBreadcrumb<T>(crumb: T): T | null {
  if (!isObj(crumb)) return null;
  const category = typeof crumb.category === 'string' ? crumb.category : '';
  if (!KEEP_BREADCRUMBS.has(category)) return null;
  const out: Obj = { type: crumb.type, category, level: crumb.level, timestamp: crumb.timestamp };
  if (crumb.message !== undefined) out.message = scrubText(crumb.message);
  if (isObj(crumb.data)) {
    const d = crumb.data;
    if (HTTP.has(category)) {
      // Only where the call went and how it ended; never bodies or the query string.
      out.data = { method: typeof d.method === 'string' ? d.method : undefined, url: stripUrl(d.url), status_code: d.status_code };
    } else if (category === 'navigation') {
      out.data = { from: scrubRoute(d.from), to: scrubRoute(d.to) };
    }
  }
  return out as T;
}

function scrubStack(st: unknown): unknown {
  if (!isObj(st) || !Array.isArray(st.frames)) return undefined;
  return {
    frames: st.frames.filter(isObj).map((f) => ({
      // Code file names are kept as they are (needed to read the stack trace); only a query string goes.
      filename: typeof f.filename === 'string' ? noQuery(f.filename) : undefined,
      abs_path: typeof f.abs_path === 'string' ? noQuery(f.abs_path) : undefined,
      module: f.module,
      function: f.function,
      lineno: f.lineno,
      colno: f.colno,
      in_app: f.in_app,
      platform: f.platform,
      instruction_addr: f.instruction_addr,
      package: f.package,
      // Never `vars` (local variable values can hold screen text or keys).
    })),
  };
}

/** Sentry `beforeSend`: returns a copy of the event with only non-personal fields. */
export function scrubEvent<T>(event: T): T {
  if (!isObj(event)) return event;
  const e: Obj = { ...event };
  delete e.user;
  delete e.extra;
  delete e.server_name;
  delete e.modules;
  if (isObj(e.request)) e.request = { url: stripUrl(e.request.url), method: e.request.method };
  if (e.message !== undefined) e.message = typeof e.message === 'string' ? scrubText(e.message) : isObj(e.message) ? { formatted: scrubText(e.message.formatted ?? e.message.message) } : undefined;
  if (isObj(e.logentry)) e.logentry = { message: scrubText(e.logentry.formatted ?? e.logentry.message) };
  if (isObj(e.exception) && Array.isArray(e.exception.values)) {
    e.exception = {
      values: e.exception.values.filter(isObj).map((x) => ({
        type: typeof x.type === 'string' ? scrubText(x.type) : x.type,
        value: scrubText(x.value),
        module: x.module,
        mechanism: isObj(x.mechanism) ? { type: x.mechanism.type, handled: x.mechanism.handled } : undefined,
        stacktrace: scrubStack(x.stacktrace),
      })),
    };
  }
  if (isObj(e.threads) && Array.isArray(e.threads.values)) {
    e.threads = {
      values: e.threads.values.filter(isObj).map((t) => ({ id: t.id, crashed: t.crashed, current: t.current, stacktrace: scrubStack(t.stacktrace) })),
    };
  }
  if (Array.isArray(e.breadcrumbs)) e.breadcrumbs = e.breadcrumbs.map((b) => scrubBreadcrumb(b)).filter((b) => b !== null);
  if (isObj(e.contexts)) {
    const c: Obj = {};
    for (const [k, v] of Object.entries(e.contexts)) {
      if (!KEEP_CONTEXTS.has(k) || !isObj(v)) continue;
      c[k] = Object.fromEntries(Object.entries(v).filter(([kk, vv]) => !CONTEXT_DROP_KEYS.test(kk) && (typeof vv !== 'string' || vv.length <= 200)));
    }
    e.contexts = c;
  }
  if (isObj(e.tags)) {
    e.tags = Object.fromEntries(Object.entries(e.tags).map(([k, v]) => [k, typeof v === 'string' ? scrubText(v) : v]));
  }
  if (e.transaction !== undefined) e.transaction = scrubRoute(e.transaction);
  return e as T;
}
