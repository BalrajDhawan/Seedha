import type { UpdateState } from './controller';

/** Settings → App updates: plain-English status of over-the-air updates (UPD-1). */
export function updateStatusText(s: UpdateState): string {
  switch (s.phase) {
    case 'off':
      return 'Over-the-air updates are off in this build.';
    case 'checking':
      return 'Checking for updates…';
    case 'downloading':
      return 'Downloading an update…';
    case 'ready':
      return 'An update is downloaded. It is used the next time you open the app.';
    case 'waiting-to-apply':
      return 'An important update is ready. It is installed as soon as no task is running.';
    case 'applying':
      return 'Installing the update…';
    case 'idle':
      if (s.lastError) return 'Could not check for updates. It tries again later.';
      return s.lastCheckedAt === null ? 'Checks for updates in the background.' : 'You have the latest update.';
  }
}

/** One line for support and phone checks: native build, update channel, running update id and runtime. */
export function updateInfoLine(s: UpdateState, nativeBuild: number | null): string {
  const parts = [`Build ${nativeBuild ?? '–'}`];
  if (s.channel) parts.push(`channel ${s.channel}`);
  parts.push(!s.runningEmbedded && s.runningId ? `update ${s.runningId.slice(0, 8)}` : 'built-in code');
  if (s.runtimeVersion) parts.push(`runtime ${s.runtimeVersion.slice(0, 8)}`);
  return parts.join(' · ');
}
