import * as WebBrowser from 'expo-web-browser';

import { brand } from '../../brand';
import type { SiwcConfig } from '../../config/remoteConfigDefaults';
import { log } from '../../debug/log';
import { nativeAgent } from '../../native/agent';
import type { SecretStore } from '../secrets';
import { ChatGptSession } from './flow';

/**
 * Wires the ChatGPT sign-in (AI-5) to the phone: Chrome Custom Tab (expo-web-browser),
 * the native 127.0.0.1 listener, and the foreground service that keeps the app alive
 * while the user is in the browser (Android may freeze a background app otherwise).
 */
export function createChatGptSession(config: SiwcConfig, secrets: SecretStore): ChatGptSession {
  return new ChatGptSession({
    config,
    secrets,
    agentName: brand.displayName,
    returnUrl: `${brand.scheme}://ai`,
    openBrowser: async (url) => {
      // Not awaited to completion on Android: the promise ends when the tab closes.
      void WebBrowser.openBrowserAsync(url, { showTitle: true, createTask: false }).catch(() => {});
    },
    closeBrowser: () => {
      try {
        WebBrowser.dismissBrowser();
      } catch {
        // Not supported everywhere; the page offers a "Return to the app" link.
      }
    },
    awaitCallback: (o) => nativeAgent.awaitLoopbackCallback(o.port, o.path, o.state, o.timeoutMs, o.returnUrl),
    cancelCallback: () => nativeAgent.cancelLoopbackCallback(),
    keepAlive: {
      start: () => nativeAgent.startForeground('Waiting for you to finish signing in to ChatGPT…'),
      stop: () => nativeAgent.stopForeground(),
    },
    log,
  });
}
