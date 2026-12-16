import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { nativeAgent } from '../native/agent';

/** Live accessibility-service state; re-checked when the app comes back to the foreground. */
export function useServiceEnabled(): boolean {
  const [enabled, setEnabled] = useState(() => nativeAgent.isServiceEnabled());
  useEffect(() => {
    const sub1 = AppState.addEventListener('change', (s) => {
      if (s === 'active') setEnabled(nativeAgent.isServiceEnabled());
    });
    const sub2 = nativeAgent.addListener('onServiceStateChanged', (e) => setEnabled(e.enabled));
    return () => {
      sub1.remove();
      sub2.remove();
    };
  }, []);
  return enabled;
}
