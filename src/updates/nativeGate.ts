import { brand } from '../brand';
import type { RemoteConfig } from '../config/remoteConfigDefaults';

/**
 * UPD-2 native update gate (pure, unit-tested).
 *
 * The installed native build number is the Android `versionCode` (set in app.config.ts as NATIVE_BUILD and
 * bumped for every installable build). The server's `min_native_version` / `recommended_native_version` use
 * the same number:
 *  - installed < min          → "block": the "Update needed" screen (only privacy actions stay reachable);
 *  - installed < recommended  → "recommend": a dismissible "update available" banner;
 *  - otherwise                → "ok".
 *
 * Fail-safe (never lock someone out by mistake): an unknown installed number (web, tests, a build without a
 * versionCode) is always "ok"; remote config that never arrived means the built-in values (1 / 1), which no
 * build is below; development builds are never gated.
 */
export type NativeGate =
  | { kind: 'ok' }
  | { kind: 'recommend'; installed: number; recommended: number; downloadUrl: string }
  | { kind: 'block'; installed: number; min: number; downloadUrl: string };

/** Android's `nativeBuildVersion` is the versionCode as a string. Anything that is not a positive whole number → null. */
export function parseNativeBuild(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

export function downloadUrl(cfg: Pick<RemoteConfig, 'update_download_url'>): string {
  return cfg.update_download_url ?? brand.releasesUrl;
}

export function nativeGate(
  installed: number | null,
  cfg: Pick<RemoteConfig, 'min_native_version' | 'recommended_native_version' | 'update_download_url'>,
  opts: { buildProfile?: string } = {},
): NativeGate {
  if (installed === null || opts.buildProfile === 'development') return { kind: 'ok' };
  const url = downloadUrl(cfg);
  if (installed < cfg.min_native_version) return { kind: 'block', installed, min: cfg.min_native_version, downloadUrl: url };
  if (installed < cfg.recommended_native_version) {
    return { kind: 'recommend', installed, recommended: cfg.recommended_native_version, downloadUrl: url };
  }
  return { kind: 'ok' };
}

/** The banner stays hidden after "Not now" until the server recommends a newer build than the one dismissed. */
export const BANNER_DISMISSED_KEY = 'updates.banner_dismissed.v1';

export function showRecommendBanner(gate: NativeGate, dismissedFor: number | null): boolean {
  return gate.kind === 'recommend' && (dismissedFor === null || dismissedFor < gate.recommended);
}
