import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { isBusy, onIdle } from '../agent/busy';
import { buildInfo } from '../config/build';
import { getRemoteConfigClient, useRemoteConfig } from '../config/RemoteConfigProvider';
import { log } from '../debug/log';
import { UpdateController, type UpdateState } from './controller';
import { loadExpoUpdatesApi } from './expoUpdatesApi';
import { BANNER_DISMISSED_KEY, nativeGate, parseNativeBuild, showRecommendBanner, type NativeGate } from './nativeGate';

let singleton: UpdateController | null = null;

/** The one update controller (UPD-1). Off in development, web and tests. */
export function getUpdateController(): UpdateController {
  if (!singleton) {
    singleton = new UpdateController({
      api: loadExpoUpdatesApi(buildInfo.buildProfile),
      isBusy,
      onIdle,
      isForeground: () => AppState.currentState === 'active',
      critical: () => getRemoteConfigClient().current.config.critical_updates,
      log,
    });
  }
  return singleton;
}

export const INSTALLED_NATIVE_BUILD = parseNativeBuild(buildInfo.nativeBuild);

type UpdatesContext = {
  update: UpdateState;
  /** UPD-2 gate from the latest remote config (cached / built-in when offline). */
  gate: NativeGate;
  bannerVisible: boolean;
  dismissBanner: () => void;
  checkNow: () => Promise<void>;
  restartNow: () => Promise<boolean>;
};

const Ctx = createContext<UpdatesContext | null>(null);

/** Must sit inside RemoteConfigProvider. */
export function UpdatesProvider({ children }: { children: ReactNode }) {
  const controller = getUpdateController();
  const remote = useRemoteConfig();
  const [update, setUpdate] = useState<UpdateState>(controller.current);
  const [dismissedFor, setDismissedFor] = useState<number | null>(null);

  useEffect(() => {
    const unsub = controller.subscribe(setUpdate);
    // Background check shortly after launch, so it never slows the first screen.
    const t = setTimeout(() => void controller.check(), 5000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') controller.onForeground();
    });
    return () => {
      unsub();
      clearTimeout(t);
      sub.remove();
    };
  }, [controller]);

  // A critical marker may arrive with fresh remote config after the update was downloaded.
  useEffect(() => controller.reevaluate(), [controller, remote.config.critical_updates]);

  useEffect(() => {
    void AsyncStorage.getItem(BANNER_DISMISSED_KEY).then((v) => setDismissedFor(v === null ? null : Number(v) || null), () => {});
  }, []);

  const gate = useMemo(
    () => nativeGate(INSTALLED_NATIVE_BUILD, remote.config, { buildProfile: buildInfo.buildProfile }),
    [remote.config],
  );

  const value: UpdatesContext = {
    update,
    gate,
    bannerVisible: showRecommendBanner(gate, dismissedFor),
    dismissBanner: () => {
      if (gate.kind !== 'recommend') return;
      setDismissedFor(gate.recommended);
      void AsyncStorage.setItem(BANNER_DISMISSED_KEY, String(gate.recommended)).catch(() => {});
    },
    checkNow: () => controller.check({ manual: true }),
    restartNow: () => controller.restartNow(),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUpdates(): UpdatesContext {
  const v = useContext(Ctx);
  if (!v) throw new Error('useUpdates must be used inside UpdatesProvider');
  return v;
}
