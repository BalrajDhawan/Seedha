/**
 * Minimal Server-Sent Events parser. The ChatGPT-plan path must use `stream: true`
 * (AI-5); React Native's fetch cannot read a body as it arrives, so we read the whole
 * stream when it ends and parse the events afterwards (the agent needs the complete
 * tool call anyway).
 */
export type SseEvent = { event?: string; data: string };

export function parseSse(text: string): SseEvent[] {
  const events: SseEvent[] = [];
  for (const block of text.replace(/\r\n/g, '\n').split('\n\n')) {
    let event: string | undefined;
    const data: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith(':')) continue;
      const i = line.indexOf(':');
      const field = i === -1 ? line : line.slice(0, i);
      const value = i === -1 ? '' : line.slice(i + 1).replace(/^ /, '');
      if (field === 'event') event = value;
      else if (field === 'data') data.push(value);
    }
    if (data.length) events.push({ event, data: data.join('\n') });
  }
  return events;
}
