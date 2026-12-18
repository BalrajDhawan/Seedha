import type { PhoneAgentCoreNative } from '../../modules/seedha-agent/src/PhoneAgentCore.types';

/**
 * OSS-4: comparing the certificate this installed app is signed with (read on the phone) with the one the
 * project publishes for official builds (`brand.officialSigningCertSha256`). Pure, unit-tested.
 *
 * Honest limits (said on the About screen too): a fake copy can change its own About screen, so this check
 * only helps with honest mistakes (a test build, an unofficial build). The real check is done on the APK file
 * BEFORE installing it — its SHA-256 against the release notes (docs/RELEASE.md section 6).
 */

/** "ab cd:EF…" → "AB:CD:EF:…" (32 pairs), or null when it is not a SHA-256 fingerprint. */
export function normalizeFingerprint(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const hex = raw.replace(/[\s:]/g, '').toUpperCase();
  if (!/^[0-9A-F]{64}$/.test(hex)) return null;
  return hex.match(/.{2}/g)!.join(':');
}

export type SigningCheck =
  /** The installed app is signed with the published official certificate. */
  | { kind: 'official'; installed: string }
  /** Signed with another certificate (a test build, a self-built copy — or a fake). */
  | { kind: 'different'; installed: string[]; official: string }
  /** No official fingerprint has been published yet (private beta). */
  | { kind: 'not-published'; installed: string[] }
  /** The phone could not tell (web, or an APK built before M9). */
  | { kind: 'unknown'; official: string | null };

export function checkSigning(installedRaw: readonly string[], officialRaw: string | null): SigningCheck {
  const installed = [...new Set(installedRaw.map(normalizeFingerprint).filter((f): f is string => f !== null))];
  const official = normalizeFingerprint(officialRaw);
  if (!installed.length) return { kind: 'unknown', official };
  if (!official) return { kind: 'not-published', installed };
  // Every signer must be the official one (an APK with an extra signer is not an official build).
  if (installed.length === 1 && installed[0] === official) return { kind: 'official', installed: official };
  return { kind: 'different', installed, official };
}

/** What the native module reports; [] on web, in tests and in APKs built before M9. */
export function readInstalledCerts(mod: Pick<PhoneAgentCoreNative, 'getSigningCertSha256'>): string[] {
  try {
    const r = typeof mod.getSigningCertSha256 === 'function' ? mod.getSigningCertSha256() : [];
    return Array.isArray(r) ? r.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
