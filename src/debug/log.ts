import { redact } from './redact';

/**
 * In-memory ring buffer of app log lines for the Debug screen and debug reports.
 * Lines are redacted on the way in. Nothing is written to disk.
 */
const MAX_LINES = 500;
const lines: string[] = [];
const listeners = new Set<() => void>();

export function log(message: string): void {
  const line = `${new Date().toISOString().slice(11, 23)} ${redact(message)}`;
  lines.push(line);
  if (lines.length > MAX_LINES) lines.splice(0, lines.length - MAX_LINES);
  listeners.forEach((l) => l());
}

export const getLogLines = (): string[] => [...lines];

export function clearLog(): void {
  lines.length = 0;
  listeners.forEach((l) => l());
}

export function subscribeLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
