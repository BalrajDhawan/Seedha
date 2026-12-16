import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { NativePermissionStates } from '../../modules/seedha-agent/src/PhoneAgentCore.types';
import { nativeAgent } from '../native/agent';

/**
 * Live permission state (ONB-2). Read from the phone on mount, every time the app comes
 * back to the foreground (the user usually just changed something in Settings), and when
 * the accessibility service connects or disconnects.
 */
export function usePermissionStates(): { states: NativePermissionStates; refresh: () => void } {
  const [states, setStates] = useState<NativePermissionStates>(() => nativeAgent.getPermissionStates());
  const refresh = useCallback(() => setStates(nativeAgent.getPermissionStates()), []);
  useEffect(() => {
    const sub1 = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    const sub2 = nativeAgent.addListener('onServiceStateChanged', () => refresh());
    return () => {
      sub1.remove();
      sub2.remove();
    };
  }, [refresh]);
  return { states, refresh };
}
