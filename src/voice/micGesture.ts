/**
 * CMD-2: one mic button, two ways to talk (pure, unit-tested).
 *  - Tap to talk: a short press starts listening; the recogniser stops by itself when you stop
 *    speaking, or a second tap stops it.
 *  - Hold to talk: keep pressing while you speak (at least HOLD_MS); letting go stops listening.
 * TalkBack's double-tap is a short press, so it is tap-to-talk.
 */
export const HOLD_MS = 450;

export type MicPhase = 'idle' | 'listening' | 'processing';
export type MicState = { phase: MicPhase; mode: 'tap' | 'hold' | null; pressedAt: number | null };
export type MicEffect = 'start' | 'stop' | null;

export const MIC_IDLE: MicState = { phase: 'idle', mode: null, pressedAt: null };

export function micPressIn(s: MicState, now: number): { state: MicState; effect: MicEffect } {
  if (s.phase === 'idle') return { state: { phase: 'listening', mode: null, pressedAt: now }, effect: 'start' };
  if (s.phase === 'listening' && s.mode === 'tap') return { state: { ...s, phase: 'processing' }, effect: 'stop' };
  return { state: s, effect: null };
}

export function micPressOut(s: MicState, now: number): { state: MicState; effect: MicEffect } {
  if (s.phase !== 'listening' || s.mode !== null) return { state: s, effect: null };
  if (s.pressedAt !== null && now - s.pressedAt >= HOLD_MS) {
    return { state: { ...s, phase: 'processing', mode: 'hold' }, effect: 'stop' };
  }
  return { state: { ...s, mode: 'tap' }, effect: null };
}

/** The recogniser finished (a result, an error, or cancelled). */
export function micEnded(): MicState {
  return MIC_IDLE;
}
