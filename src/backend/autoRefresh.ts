/**
 * Supabase refreshes the access token on a JS timer, and JS timers pause while the
 * app is in the background on Android. Run the refresher only while the app is in
 * the foreground, and restart it on resume so the first request after a long break
 * never carries an expired token (Supabase's React Native guidance).
 */
type AutoRefresher = { startAutoRefresh(): Promise<void>; stopAutoRefresh(): Promise<void> };
type AppStateLike = {
  currentState: string | null | undefined;
  addEventListener(type: 'change', listener: (state: string) => void): { remove(): void };
};

export function bindAutoRefresh(auth: AutoRefresher, appState: AppStateLike): () => void {
  const apply = (state: string | null | undefined) => {
    if (state === 'active') void auth.startAutoRefresh();
    else void auth.stopAutoRefresh();
  };
  apply(appState.currentState);
  const sub = appState.addEventListener('change', apply);
  return () => {
    sub.remove();
    void auth.stopAutoRefresh();
  };
}
