import { useCallback, useEffect, useRef, useState } from 'react';

import type { NativeSpeechEvent } from '../../modules/seedha-agent/src/PhoneAgentCore.types';
import { log } from '../debug/log';
import { nativeAgent } from '../native/agent';
import { fixPermission } from '../permissions/actions';
import { HOLD_MS, MIC_IDLE, micEnded, micPressIn, micPressOut, type MicState } from './micGesture';
import { speechErrorMessage } from './speechErrors';

/**
 * CMD-2: the mic button's logic. Uses the phone's own speech recogniser through the native module
 * (audio never reaches this app's server: nothing is uploaded; the text goes into the command box
 * like typed text). Tap to talk or hold to talk (micGesture.ts). The recognised text is handed to
 * `onFinal` — it then goes through exactly the same checks as a typed command.
 */
export type VoiceInput = {
  phase: MicState['phase'];
  /** What the recogniser heard so far (shown while listening). */
  partial: string;
  /** A plain-English problem (no microphone, nothing heard …), or ''. */
  error: string;
  pressIn: () => void;
  pressOut: () => void;
  /**
   * The button's onPress. A press that came with pressIn / pressOut was already handled there; a press
   * without them (TalkBack double-tap, keyboard, or a click shorter than the web press delay) is a tap.
   */
  press: () => void;
  /** Start listening now (deep link / notification "Speak"). Tap-to-talk mode. */
  listenNow: () => void;
  cancel: () => void;
};

export function useVoiceInput(opts: { language: string; onFinal: (text: string) => void; onStart?: () => void; busy?: boolean }): VoiceInput {
  const [state, setStateRaw] = useState<MicState>(MIC_IDLE);
  const stateRef = useRef<MicState>(MIC_IDLE);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState('');
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });
  const setState = (s: MicState) => {
    stateRef.current = s;
    setStateRaw(s);
  };

  useEffect(() => {
    const sub = nativeAgent.addListener('onSpeech', (e: NativeSpeechEvent) => {
      switch (e.type) {
        case 'partial':
          setPartial(e.text);
          return;
        case 'final':
          setPartial('');
          if (e.text && e.text.trim()) optsRef.current.onFinal(e.text.trim());
          else setError(speechErrorMessage('NO_MATCH'));
          return;
        case 'error':
          setPartial('');
          log(`voice: recogniser error ${e.error}`);
          setError(speechErrorMessage(e.error));
          return;
        case 'end':
          setState(micEnded());
          return;
        default:
          return;
      }
    });
    return () => {
      sub.remove();
      nativeAgent.cancelListening();
    };
  }, []);

  /** Microphone allowed and a recogniser present? Asks for the permission if needed. */
  const ready = useCallback(async (): Promise<boolean> => {
    const perms = nativeAgent.getPermissionStates();
    if (!perms.microphone) {
      await fixPermission('microphone', perms.sdkInt);
      if (!nativeAgent.getPermissionStates().microphone) {
        setError(speechErrorMessage('PERMISSION'));
        return false;
      }
    }
    if (!nativeAgent.isSpeechAvailable()) {
      setError(speechErrorMessage('UNAVAILABLE'));
      return false;
    }
    return true;
  }, []);

  const begin = useCallback(
    async (s: MicState) => {
      setError('');
      setPartial('');
      setState(s);
      if (!(await ready())) return setState(MIC_IDLE);
      optsRef.current.onStart?.();
      nativeAgent.stopSpeaking();
      nativeAgent.startListening(optsRef.current.language);
    },
    [ready],
  );

  /** Set by pressIn, cleared by press: was this gesture already handled by pressIn / pressOut? */
  const gesture = useRef({ hadPressIn: false, pressOutAt: 0 });

  const pressIn = useCallback(() => {
    gesture.current.hadPressIn = true;
    const r = micPressIn(stateRef.current, Date.now());
    if (r.effect === 'start') {
      // Review M6-round1 SHOULD-7: never listen while a task runs (the answer would be dropped).
      if (optsRef.current.busy) return;
      return void begin(r.state);
    }
    setState(r.state);
    if (r.effect === 'stop') nativeAgent.stopListening();
  }, [begin]);

  const pressOut = useCallback(() => {
    gesture.current.pressOutAt = Date.now();
    const r = micPressOut(stateRef.current, Date.now());
    setState(r.state);
    if (r.effect === 'stop') nativeAgent.stopListening();
  }, []);

  const press = useCallback(() => {
    const g = gesture.current;
    const handled = g.hadPressIn && Date.now() - g.pressOutAt < 1_000;
    g.hadPressIn = false;
    if (handled) return;
    // A whole tap at once: start listening (tap mode), or stop if already listening.
    const s = stateRef.current;
    if (s.phase === 'idle') return void (optsRef.current.busy ? undefined : begin({ phase: 'listening', mode: 'tap', pressedAt: Date.now() - HOLD_MS }));
    if (s.phase === 'listening') {
      setState({ ...s, phase: 'processing' });
      nativeAgent.stopListening();
    }
  }, [begin]);

  const listenNow = useCallback(() => {
    if (stateRef.current.phase !== 'idle' || optsRef.current.busy) return;
    void begin({ phase: 'listening', mode: 'tap', pressedAt: Date.now() - HOLD_MS });
  }, [begin]);

  const cancel = useCallback(() => {
    nativeAgent.cancelListening();
    setPartial('');
    setState(MIC_IDLE);
  }, []);

  return { phase: state.phase, partial, error, pressIn, pressOut, press, listenNow, cancel };
}
