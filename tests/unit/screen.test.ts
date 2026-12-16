import { estimateTokens, findNode, formatScreenForModel, hasFlag, type ScreenSnapshot } from '../../src/agent/screen';

const screen: ScreenSnapshot = {
  v: 1,
  sid: 3,
  pkg: 'com.example',
  ts: 0,
  w: 1080,
  h: 2400,
  truncated: true,
  nodes: [
    { i: 0, text: 'Contacts', cls: 'Button', b: [0, 0, 10, 10], f: 'c' },
    { i: 1, id: 'message_input', desc: 'Message', cls: 'EditText', b: [0, 0, 10, 10], f: 'ce' },
    { i: 2, id: 'password', cls: 'EditText', b: [0, 0, 10, 10], f: 'cep' },
  ],
};

describe('screen helpers', () => {
  it('finds nodes by text, id, desc and flag', () => {
    expect(findNode(screen, { text: 'contacts' })?.i).toBe(0);
    expect(findNode(screen, { id: 'message_input' })?.i).toBe(1);
    expect(findNode(screen, { desc: /^Mess/ })?.i).toBe(1);
    expect(findNode(screen, { flag: 'p' })?.i).toBe(2);
    expect(findNode(screen, { text: 'nope' })).toBeUndefined();
  });

  it('reads flags', () => {
    expect(hasFlag(screen.nodes[2]!, 'p')).toBe(true);
    expect(hasFlag(screen.nodes[0]!, 'e')).toBe(false);
  });

  it('wraps the screen as untrusted data with one line per element', () => {
    const text = formatScreenForModel(screen);
    expect(text.split('\n')).toEqual([
      '<untrusted_screen app="com.example" sid="3" truncated="true">',
      '[0] Button "Contacts" {c}',
      '[1] EditText desc="Message" id=message_input {ce}',
      '[2] EditText id=password {cep}',
      '</untrusted_screen>',
    ]);
  });

  it('estimates tokens at ~4 characters each', () => {
    expect(estimateTokens('123456789')).toBe(3);
  });
});
