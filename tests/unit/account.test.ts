import AsyncStorage from '@react-native-async-storage/async-storage';

import { exportFileName, registerLocalWiper, summarizeExport, wipeLocalData } from '../../src/backend/account';
import { getLogLines, log } from '../../src/debug/log';
import { nativeAgent } from '../../src/native/agent';

jest.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: async (k: string) => m.get(k) ?? null,
      setItem: async (k: string, v: string) => void m.set(k, v),
      clear: async () => m.clear(),
    },
  };
});

describe('account helpers (PRIV-1, PRIV-2)', () => {
  it('names and summarises the export', () => {
    expect(exportFileName(new Date('2026-12-17T10:00:00Z'))).toBe('my-data-2026-12-17.json');
    expect(summarizeExport({ tasks: [1, 2], ai_calls: [1], devices: [1], consents: [] })).toBe(
      '2 tasks, 1 AI calls, 1 devices, 0 consent records.',
    );
  });

  it('wipes local storage, registered wipers and the log', async () => {
    await AsyncStorage.setItem('install_id.v1', 'abc');
    log('something');
    const clearNative = jest.spyOn(nativeAgent, 'clearLocalData');
    const wiper = jest.fn();
    registerLocalWiper(wiper);
    await wipeLocalData();
    expect(await AsyncStorage.getItem('install_id.v1')).toBeNull();
    expect(wiper).toHaveBeenCalled();
    expect(getLogLines()).toEqual([]);
    expect(clearNative).toHaveBeenCalled();
  });
});
