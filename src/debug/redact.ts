/**
 * Removes anything that looks like a secret before a line is logged or uploaded.
 * Defence in depth: code must never log keys in the first place (AI-2).
 */
const PATTERNS: [RegExp, string][] = [
  [/sk-(?:proj-|ant-)?[A-Za-z0-9_-]{16,}/g, '[redacted-key]'], // OpenAI / Anthropic
  [/AIza[0-9A-Za-z_-]{30,}/g, '[redacted-key]'], // Google / Gemini
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{10,}/gi, 'Bearer [redacted]'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[redacted-jwt]'],
  [/\b(api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret)\b(["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1$2[redacted]'],
];

export function redact(input: string): string {
  return PATTERNS.reduce((s, [re, rep]) => s.replace(re, rep), input);
}
