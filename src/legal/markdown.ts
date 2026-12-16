/**
 * Tiny Markdown subset for the in-app legal pages: headings, paragraphs, bullet /
 * numbered lists, simple tables and **bold**. Enough for docs/legal/*.md; no HTML.
 */
export type Inline = { text: string; bold: boolean };
export type Block =
  | { type: 'h1' | 'h2'; text: string }
  | { type: 'p'; inline: Inline[] }
  | { type: 'li'; marker: string; inline: Inline[] }
  | { type: 'table'; rows: string[][] };

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const parts = text.split('**');
  parts.forEach((t, i) => {
    if (t) out.push({ text: t, bold: i % 2 === 1 });
  });
  return out;
}

export function parseMarkdown(md: string, vars: Record<string, string> = {}): Block[] {
  const filled = md.replace(/\{\{(\w+)\}\}/g, (m, k: string) => vars[k] ?? m);
  const blocks: Block[] = [];
  let para: string[] = [];
  let table: string[][] | null = null;
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', inline: parseInline(para.join(' ')) });
    para = [];
    if (table) blocks.push({ type: 'table', rows: table });
    table = null;
  };
  for (const raw of filled.split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (line.startsWith('|')) {
      if (para.length) flush();
      const cells = line.slice(1, line.endsWith('|') ? -1 : undefined).split('|').map((c) => c.trim());
      if (cells.every((c) => /^-+$/.test(c))) continue; // header separator
      table = table ?? [];
      table.push(cells);
      continue;
    }
    if (table) flush();
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      blocks.push({ type: h[1]!.length === 1 ? 'h1' : 'h2', text: h[2]! });
      continue;
    }
    const li = /^(-|\d+\.)\s+(.*)$/.exec(line);
    if (li) {
      flush();
      blocks.push({ type: 'li', marker: li[1] === '-' ? '•' : li[1]!, inline: parseInline(li[2]!) });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}
