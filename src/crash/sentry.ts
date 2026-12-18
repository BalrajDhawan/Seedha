import type * as SentryType from '@sentry/react-native';

import { buildInfo } from '../config/build';
import { scrubBreadcrumb, scrubEvent } from './scrub';

/**
 * ANL-3: crash reporting with Sentry, switched on only when the build has a DSN in
 * `EXPO_PUBLIC_SENTRY_DSN` (set as an EAS environment variable — never committed; see HUMAN-TODO).
 * Without it nothing is initialised and nothing is sent (self-hosters, tests, web).
 *
 * Privacy settings: no default PII, no screenshots, no view hierarchy (both would show screen text),
 * no performance tracing, no failed-request capture, and every event / breadcrumb goes through
 * src/crash/scrub.ts first. Native Android crashes are caught by the same SDK once it is initialised;
 * they do not pass through the JS scrubber, so the Sentry project's server-side data scrubbing must be
 * on too (HUMAN-TODO) — see docs/architecture/analytics.md.
 */
export function sentryDsn(env: Record<string, string | undefined> = { EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN }): string | null {
  const dsn = env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  return dsn && /^https:\/\/[A-Za-z0-9]+@[A-Za-z0-9.-]+\/[0-9]+$/.test(dsn) ? dsn : null;
}

/** The options passed to Sentry.init (exported for tests). */
export function sentryOptions(dsn: string, allowed: () => boolean = () => true): SentryType.ReactNativeOptions {
  return {
    dsn,
    environment: buildInfo.buildProfile,
    release: buildInfo.appVersion,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    attachStacktrace: true,
    enableAutoPerformanceTracing: false,
    enableUserInteractionTracing: false,
    enableCaptureFailedRequests: false,
    tracesSampleRate: 0,
    maxBreadcrumbs: 30,
    // QUESTIONS 22 (owner-agreed): nothing is sent while the account has analytics switched off.
    beforeSend: (event) => (allowed() ? scrubEvent(event) : null),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
  };
}

let started = false;

/**
 * Called once the signed-in user has accepted the CURRENT consent (which mentions crash reports) — not at
 * module load (review M7-round1 SHOULD-4, QUESTIONS 22). Returns true when crash reporting is on.
 */
export function initCrashReporting(allowed: () => boolean = () => true): boolean {
  if (started) return true;
  const dsn = sentryDsn();
  if (!dsn) return false;
  try {
    // Loaded only when crash reporting is on (keeps the SDK out of tests and DSN-less builds' start-up).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Sentry = require('@sentry/react-native') as typeof SentryType;
    Sentry.init(sentryOptions(dsn, allowed));
    started = true;
  } catch {
    started = false;
  }
  return started;
}

/**
 * Debug screen (dev / preview builds): sends one handled test error so the owner can see what a report
 * contains (phone checklist M7, step 112). The message includes a fake name and code on purpose: the
 * report must arrive without them. Returns false when crash reporting is off.
 */
export function sendTestCrash(): boolean {
  if (!started) return false;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Sentry = require('@sentry/react-native') as typeof SentryType;
  Sentry.captureException(new Error('Test crash from the Debug screen for Rahul Sharma, code 482913'));
  return true;
}

/**
 * Debug screen: a real NATIVE crash (the app closes), to check on the phone that native crash reports —
 * which do not pass through the JS scrubber — hold nothing personal (review M7-round1 SHOULD-2; phone
 * checklist M7). Returns false when crash reporting is off.
 */
export function sendNativeTestCrash(): boolean {
  if (!started) return false;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Sentry = require('@sentry/react-native') as typeof SentryType;
  Sentry.nativeCrash();
  return true;
}
