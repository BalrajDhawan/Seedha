import fs from 'fs';
import path from 'path';

import { parseMarkdown } from '../../src/legal/markdown';
import { LEGAL_TEXTS } from '../../src/legal/texts.generated';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { render } = require('../../scripts/build-legal.js');

describe('legal texts (PRIV-3)', () => {
  it('the bundled copy matches docs/legal (run `npm run legal:build`)', () => {
    const file = fs.readFileSync(path.join(__dirname, '../../src/legal/texts.generated.ts'), 'utf8');
    expect(file).toBe(render());
  });

  it('covers DPDP, GDPR, US basics and the in-app rights', () => {
    const p = LEGAL_TEXTS.privacy;
    for (const s of ['DPDP', 'GDPR', 'United States', 'Export my data', 'Delete my account', 'never** store', 'DRAFT']) {
      expect(p).toContain(s);
    }
    expect(LEGAL_TEXTS.terms).toContain('Apache License 2.0');
  });

  it('contains no hard-coded product name (filled from brand.ts)', () => {
    expect(LEGAL_TEXTS.privacy).toContain('{{APP_NAME}}');
    expect(LEGAL_TEXTS.privacy).not.toMatch(/Seedha/i);
  });
});

describe('parseMarkdown', () => {
  it('parses headings, lists, tables, bold and placeholders', () => {
    const blocks = parseMarkdown('# T\n\nHello {{X}} **bold** end\nsecond line\n\n- a\n1. b\n\n| h1 | h2 |\n|---|---|\n| c | d |\n## S', { X: 'Y' });
    expect(blocks).toEqual([
      { type: 'h1', text: 'T' },
      { type: 'p', inline: [{ text: 'Hello Y ', bold: false }, { text: 'bold', bold: true }, { text: ' end second line', bold: false }] },
      { type: 'li', marker: '•', inline: [{ text: 'a', bold: false }] },
      { type: 'li', marker: '1.', inline: [{ text: 'b', bold: false }] },
      { type: 'table', rows: [['h1', 'h2'], ['c', 'd']] },
      { type: 'h2', text: 'S' },
    ]);
  });

  it('leaves unknown placeholders visible', () => {
    expect(parseMarkdown('{{NOPE}}')).toEqual([{ type: 'p', inline: [{ text: '{{NOPE}}', bold: false }] }]);
  });
});
