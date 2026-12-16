import AsyncStorage from '@react-native-async-storage/async-storage';

import type { LoopTestResult } from './agt9';

/**
 * Persists AGT-9 results so they survive an app restart. A JS run that was started
 * but never finished (process killed) is reported as "not survived" on next launch.
 */
const KEY = 'debug.agt9.v1';

export type Agt9State = { js: LoopTestResult | null; native: LoopTestResult | null };

export async function loadAgt9(): Promise<Agt9State> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return { js: null, native: null };
  const state = JSON.parse(raw) as Agt9State;
  if (state.js && state.js.running) {
    state.js = { ...state.js, running: false, completed: false, survived: false };
  }
  return state;
}

export async function saveAgt9(state: Agt9State): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
}
