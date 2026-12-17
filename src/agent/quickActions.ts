/**
 * Quick actions (AGT-6): direct Android links/intents the AI can use before driving the
 * screen. Pure functions: tool arguments -> an IntentSpec, validated here and again by
 * the native IntentGuard (modules/seedha-agent/.../guard/IntentGuard.kt), which only
 * allows the actions and URI schemes below.
 *
 * Safety: actions that contact people ONLY open and pre-fill (wa.me link, ACTION_DIAL,
 * ACTION_SENDTO). Nothing here can send a message or start a call (no ACTION_CALL, no
 * ACTION_SEND). The user, or a confirmed tap (request_confirmation), does that.
 * FOCUS-1: YouTube and Instagram go straight to a search page / profile, never the feed.
 */
export type IntentAction = 'VIEW' | 'DIAL' | 'SENDTO' | 'SET_ALARM' | 'SET_TIMER';

export type IntentSpec = {
  action: IntentAction;
  /** URI (https:, tel:, smsto:, mailto:, geo:, google.navigation:). */
  data?: string;
  /** Prefer this app; if it is not installed, `fallback` is tried. */
  package?: string;
  /** Only the keys listed in INTENT_EXTRA_KEYS. */
  extras?: Record<string, string | number | boolean>;
  /** Tried when the first intent has no app to open it (e.g. YouTube not installed -> browser). */
  fallback?: IntentSpec;
};

export const EXTRA = {
  TEXT: 'android.intent.extra.TEXT',
  SUBJECT: 'android.intent.extra.SUBJECT',
  SMS_BODY: 'sms_body',
  HOUR: 'android.intent.extra.alarm.HOUR',
  MINUTES: 'android.intent.extra.alarm.MINUTES',
  MESSAGE: 'android.intent.extra.alarm.MESSAGE',
  LENGTH: 'android.intent.extra.alarm.LENGTH',
  SKIP_UI: 'android.intent.extra.alarm.SKIP_UI',
} as const;
export const INTENT_EXTRA_KEYS: readonly string[] = Object.values(EXTRA);

/** Allowed URI schemes per action; mirrored by the native IntentGuard. */
export const INTENT_SCHEMES: Record<IntentAction, readonly string[]> = {
  VIEW: ['https', 'geo', 'google.navigation'],
  DIAL: ['tel'],
  SENDTO: ['smsto', 'sms', 'mailto'],
  SET_ALARM: [],
  SET_TIMER: [],
};

export const PKG = {
  youtube: 'com.google.android.youtube',
  instagram: 'com.instagram.android',
  whatsapp: 'com.whatsapp',
  maps: 'com.google.android.apps.maps',
} as const;

export const QUICK_ACTION_NAMES = [
  'youtube_search',
  'instagram_profile',
  'whatsapp_chat',
  'dial',
  'sms_compose',
  'email_compose',
  'maps_navigate',
  'set_alarm',
  'set_timer',
  'open_app',
] as const;
export type QuickActionName = (typeof QUICK_ACTION_NAMES)[number];
export const isQuickAction = (name: string): name is QuickActionName =>
  (QUICK_ACTION_NAMES as readonly string[]).includes(name);

export type BuiltIntent = { ok: true; spec: IntentSpec; describe: string } | { ok: false; message: string };

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const int = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) ? n : null;
};
const enc = encodeURIComponent;
const bad = (message: string): BuiltIntent => ({ ok: false, message });
const MAX_TEXT = 1000;

/**
 * Phone number as the user would type it: digits with an optional leading +, spaces, - ( ) .
 * 3..20 digits. No * or #: USSD codes (e.g. *99# UPI banking) are never dialled (review SHOULD-5).
 */
export function cleanPhone(raw: string): string | null {
  if (!/^\+?[0-9()\s.-]{3,30}$/.test(raw)) return null;
  const n = raw.replace(/[\s().-]/g, '');
  if (!/^\+?[0-9]{3,20}$/.test(n)) return null;
  return n;
}

/**
 * https hosts and app packages quick actions may open (mirrored by the native IntentGuard).
 * google.com only for /maps. Anything else is refused, so an update bug or a new quick action
 * cannot open e.g. a payment link (review SHOULD-4).
 */
export const INTENT_HTTPS_HOSTS: Record<string, string | null> = {
  'www.youtube.com': null,
  'm.youtube.com': null,
  'youtube.com': null,
  'www.instagram.com': null,
  'instagram.com': null,
  'wa.me': null,
  'www.google.com': '/maps',
  'maps.google.com': null,
};
export const INTENT_PACKAGES: readonly string[] = [PKG.youtube, PKG.instagram, PKG.whatsapp, PKG.maps];

/**
 * Builds the intent for a quick action from the AI's tool arguments. `open_app` is not
 * an intent (handled by device.openApp) and returns an error here.
 */
export function buildQuickAction(name: string, args: Record<string, unknown>): BuiltIntent {
  switch (name) {
    case 'youtube_search': {
      const q = str(args.query);
      if (!q || q.length > 200) return bad('query is required (max 200 characters)');
      const url = `https://www.youtube.com/results?search_query=${enc(q)}`;
      return {
        ok: true,
        spec: { action: 'VIEW', data: url, package: PKG.youtube, fallback: { action: 'VIEW', data: url } },
        describe: `YouTube search: ${q}`,
      };
    }
    case 'instagram_profile': {
      const u = str(args.username).replace(/^@/, '');
      if (!/^[A-Za-z0-9._]{1,30}$/.test(u)) return bad('username must be an Instagram handle (letters, digits, . and _)');
      const url = `https://www.instagram.com/${u}/`;
      return {
        ok: true,
        spec: { action: 'VIEW', data: url, package: PKG.instagram, fallback: { action: 'VIEW', data: url } },
        describe: `Instagram profile @${u}`,
      };
    }
    case 'whatsapp_chat': {
      // wa.me opens the chat with the text PRE-FILLED. It never sends.
      const digits = str(args.phone).replace(/[^0-9]/g, '');
      if (digits.length < 8 || digits.length > 15) {
        return bad('phone must be a full number with country code. If you only have a name, use open_app com.whatsapp and find the chat on screen.');
      }
      const text = str(args.text).slice(0, MAX_TEXT);
      const url = `https://wa.me/${digits}${text ? `?text=${enc(text)}` : ''}`;
      return { ok: true, spec: { action: 'VIEW', data: url, package: PKG.whatsapp }, describe: 'WhatsApp chat (not sent)' };
    }
    case 'dial': {
      // ACTION_DIAL shows the number in the dialer; the user presses Call. Never ACTION_CALL.
      const n = cleanPhone(str(args.number));
      if (!n) return bad('number must be a phone number');
      return { ok: true, spec: { action: 'DIAL', data: `tel:${enc(n)}` }, describe: `Dialer with ${n} (not called)` };
    }
    case 'sms_compose': {
      const n = cleanPhone(str(args.number));
      if (!n) return bad('number must be a phone number');
      const body = str(args.body).slice(0, MAX_TEXT);
      return {
        ok: true,
        spec: { action: 'SENDTO', data: `smsto:${enc(n)}`, extras: body ? { [EXTRA.SMS_BODY]: body } : undefined },
        describe: `SMS to ${n} (not sent)`,
      };
    }
    case 'email_compose': {
      const to = str(args.to);
      if (to && !/^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/.test(to)) return bad('to must be one email address');
      const subject = str(args.subject).slice(0, 300);
      const body = str(args.body).slice(0, MAX_TEXT * 4);
      const q = [subject && `subject=${enc(subject)}`, body && `body=${enc(body)}`].filter(Boolean).join('&');
      const extras: Record<string, string> = {};
      if (subject) extras[EXTRA.SUBJECT] = subject;
      if (body) extras[EXTRA.TEXT] = body;
      return {
        ok: true,
        spec: { action: 'SENDTO', data: `mailto:${to ? enc(to).replace(/%40/g, '@') : ''}${q ? `?${q}` : ''}`, extras },
        describe: `Email draft${to ? ` to ${to}` : ''} (not sent)`,
      };
    }
    case 'maps_navigate': {
      const dest = str(args.destination);
      if (!dest || dest.length > 200) return bad('destination is required');
      const modes: Record<string, [string, string]> = {
        driving: ['d', 'driving'],
        walking: ['w', 'walking'],
        bicycling: ['b', 'bicycling'],
        transit: ['l', 'transit'],
      };
      const [m, travel] = modes[str(args.mode)] ?? modes.driving!;
      return {
        ok: true,
        spec: {
          action: 'VIEW',
          data: `google.navigation:q=${enc(dest)}&mode=${m}`,
          package: PKG.maps,
          fallback: { action: 'VIEW', data: `https://www.google.com/maps/dir/?api=1&destination=${enc(dest)}&travelmode=${travel}` },
        },
        describe: `Directions to ${dest}`,
      };
    }
    case 'set_alarm': {
      const hour = int(args.hour);
      const minute = int(args.minute ?? 0);
      if (hour === null || hour < 0 || hour > 23 || minute === null || minute < 0 || minute > 59) {
        return bad('hour must be 0-23 and minute 0-59 (24-hour clock)');
      }
      const label = str(args.label).slice(0, 100);
      return {
        ok: true,
        spec: {
          action: 'SET_ALARM',
          extras: { [EXTRA.HOUR]: hour, [EXTRA.MINUTES]: minute, [EXTRA.SKIP_UI]: true, ...(label ? { [EXTRA.MESSAGE]: label } : {}) },
        },
        describe: `Alarm ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      };
    }
    case 'set_timer': {
      const seconds = int(args.seconds);
      if (seconds === null || seconds < 1 || seconds > 24 * 3600) return bad('seconds must be 1-86400');
      const label = str(args.label).slice(0, 100);
      return {
        ok: true,
        spec: { action: 'SET_TIMER', extras: { [EXTRA.LENGTH]: seconds, [EXTRA.SKIP_UI]: true, ...(label ? { [EXTRA.MESSAGE]: label } : {}) } },
        describe: `Timer ${seconds} s`,
      };
    }
    default:
      return bad(`${name} is not an intent quick action`);
  }
}

/** Same checks the native IntentGuard makes; used by the loop before calling the device. */
export function checkIntentSpec(spec: IntentSpec): string | null {
  const allowed = INTENT_SCHEMES[spec.action];
  if (!allowed) return `action ${String(spec.action)} is not allowed`;
  if (allowed.length === 0) {
    if (spec.data) return `${spec.action} takes no URI`;
  } else {
    const scheme = /^([a-z][a-z0-9.+-]*):/i.exec(spec.data ?? '')?.[1]?.toLowerCase();
    if (!scheme || !allowed.includes(scheme)) return `URI scheme not allowed for ${spec.action}`;
    if (scheme === 'https') {
      // The host must end at / ? # or the end: "https://wa.me@evil.example" is refused.
      const m = /^https:\/\/([^/?#:@]+)(?=[/?#]|$)(\/[^?#]*)?/i.exec(spec.data ?? '');
      const host = m?.[1]?.toLowerCase() ?? '';
      if (!m || !(host in INTENT_HTTPS_HOSTS)) return `host ${host} is not allowed`;
      const path = m?.[2] ?? '';
      // M5 (review M4-round2 SHOULD-5): no "..", also percent-encoded; no YouTube redirect links.
      if (/(^|\/)(\.|%2e){2}(\/|$)/i.test(path) || /%2f|%5c|\\/i.test(path)) return 'path not allowed';
      if (/youtube\.com$/.test(host) && /^\/redirect(\/|$)/i.test(path)) return 'YouTube redirect links are not allowed';
      const prefix = INTENT_HTTPS_HOSTS[host];
      // "/maps" only as a whole path segment: /maps or /maps/… ("/mapsevil" is refused).
      if (prefix && !(path === prefix || path.startsWith(`${prefix}/`))) return `host ${host} is only allowed for ${prefix}`;
    }
    if (['tel', 'smsto', 'sms'].includes(scheme) && !/^[a-z]+:(\+|%2B)?[0-9]{3,20}$/i.test(spec.data ?? '')) {
      return 'only a plain phone number is allowed';
    }
  }
  if (spec.package !== undefined && !INTENT_PACKAGES.includes(spec.package)) return `package ${spec.package} is not allowed`;
  for (const k of Object.keys(spec.extras ?? {})) if (!INTENT_EXTRA_KEYS.includes(k)) return `extra ${k} not allowed`;
  return spec.fallback ? checkIntentSpec(spec.fallback) : null;
}

/** Apps a quick-action intent can land in (SAFE-5: a switched-off app target is refused). */
const HOST_PACKAGES: Record<string, string> = {
  'www.youtube.com': PKG.youtube,
  'm.youtube.com': PKG.youtube,
  'youtube.com': PKG.youtube,
  'www.instagram.com': PKG.instagram,
  'instagram.com': PKG.instagram,
  'wa.me': PKG.whatsapp,
  'www.google.com': PKG.maps,
  'maps.google.com': PKG.maps,
};
export function intentTargetPackages(spec: IntentSpec): string[] {
  const out = new Set<string>();
  for (let s: IntentSpec | undefined = spec; s; s = s.fallback) {
    if (s.package) out.add(s.package);
    const host = /^https:\/\/([^/?#:@]+)/i.exec(s.data ?? '')?.[1]?.toLowerCase();
    if (host && HOST_PACKAGES[host]) out.add(HOST_PACKAGES[host]!);
    if (/^(google\.navigation|geo):/i.test(s.data ?? '')) out.add(PKG.maps);
  }
  return [...out];
}
