import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { NativePermissionStates } from '../../modules/seedha-agent/src/PhoneAgentCore.types';
import { trackSetupStep } from '../analytics/client';
import type { SetupStep } from '../analytics/events';
import { nativeAgent } from '../native/agent';
import { buildChecklist, type PermissionId } from './checklist';

/** ANL-2 setup funnel: the checklist step each permission belongs to. */
const FUNNEL_STEP: Record<PermissionId, SetupStep> = {
  accessibility: 'accessibility',
  restrictedSettings: 'restricted_settings',
  microphone: 'microphone',
  notifications: 'notifications',
  battery: 'battery',
};

/** The funnel steps reached (✓ or "not needed on this phone"). */
export function reachedSetupSteps(states: NativePermissionStates): SetupStep[] {
  return buildChecklist(states)
    .filter((i) => i.state === 'done' || i.state === 'not_needed')
    .map((i) => FUNNEL_STEP[i.id]);
}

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
  // ANL-2: each step is reported once per account the first time it is ✓ (no other detail).
  useEffect(() => {
    reachedSetupSteps(states).forEach((step) => trackSetupStep(step));
  }, [states]);
  return { states, refresh };
}
