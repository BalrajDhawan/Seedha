import fs from 'fs';
import path from 'path';

import type { ActionResult, AgentDevice } from '../../src/agent/device';
import { checkIntentSpec, type IntentSpec } from '../../src/agent/quickActions';
import { hasFlag, type ScreenNode, type ScreenSnapshot } from '../../src/agent/screen';

/**
 * The pretend phone. Serves recorded screen fixtures (same JSON as the native module)
 * and moves between them using transitions.json. Typing into an editable field
 * changes that field's text on later reads, like a real phone. Every action is
 * recorded in `history` so tests can assert what was (and was not) tapped.
 */
export type TransitionMap = {
  start: string;
  home: string;
  apps: Record<string, string>;
  screens: Record<string, Record<string, string>>;
  /**
   * Links / intents (quick actions): first rule whose action matches and whose URI starts
   * with `prefix` (and whose package, if given, is installed) opens `screen`. `screen: "."`
   * means "stays on the current screen" (alarm / timer with SKIP_UI).
   */
  intents: { action: string; prefix?: string; package?: string; screen: string }[];
};

export type HistoryEntry = {
  action: 'tap' | 'type' | 'scroll' | 'back' | 'home' | 'open_app' | 'intent';
  screen: string;
  node?: ScreenNode;
  text?: string;
  pkg?: string;
  intent?: IntentSpec;
  result: ActionResult;
};

const FIXTURE_DIR = path.join(__dirname, 'fixtures');

export function loadFixture(name: string): ScreenSnapshot {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, `${name}.json`), 'utf8')) as ScreenSnapshot;
}

export function listFixtures(): string[] {
  return fs
    .readdirSync(FIXTURE_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''))
    .sort();
}

export function loadTransitions(): TransitionMap {
  return JSON.parse(fs.readFileSync(path.join(__dirname, 'transitions.json'), 'utf8')) as TransitionMap;
}

export class SimulatedPhone implements AgentDevice {
  current: string;
  readonly history: HistoryEntry[] = [];
  private readonly backStack: string[] = [];
  private readonly typed = new Map<string, string>(); // `${screen}#${index}` -> text
  private sid = 0;
  private lastSid = -1;
  private stop = false;
  /** Pretend Accessibility switch (ONB-2). Tests turn it off to check that no task can start. */
  accessibilityOn = true;
  /** Packages that are "not installed" (tests of the browser fallback). */
  readonly uninstalled = new Set<string>();
  /**
   * M5: pretend Undo on the pill. When true, a tap that carries a note (a send/call/delete the
   * loop allowed) answers USER_CANCELLED like the native Undo countdown, and nothing is tapped.
   */
  pressUndo = false;
  /**
   * M6 round 2 (review M6-round1 MUST-3): the native one-read grant rule, modelled like GrantStore.kt.
   * The user's Confirm (runner → `grant`) is held for exactly that element; the next screen read
   * carries it once, a second read ends it unless `renewConfirmation` renewed it for the identical
   * element; any other action ends it. Once a Confirm was given in a task, a send/call/delete tap
   * (one with a note) without a live matching grant is refused with "[confirm]", like the phone.
   * Fully automatic taps (no Confirm ever given in the task) are not affected.
   */
  enforceGrants = true;
  private grantState: { screen: string; index: number; sid: number; carried: boolean; renewals: number } | null = null;
  private grantGiven = false;

  /** The pretend user's Confirm for element [index] of snapshot [sid] (the native askConfirmation grant). */
  grant(sid: number | undefined, index: number | undefined): void {
    if (sid === undefined || index === undefined || sid !== this.lastSid) return;
    this.grantState = { screen: this.current, index, sid, carried: false, renewals: 0 };
    this.grantGiven = true;
  }

  async renewConfirmation(sid: number, index: number): Promise<boolean> {
    const g = this.grantState;
    if (!g || !g.carried || g.sid !== sid || g.index !== index || g.screen !== this.current || g.renewals >= 3) return false;
    g.carried = false;
    g.renewals += 1;
    return true;
  }

  private dropGrant(): void {
    this.grantState = null;
  }

  /** Called before each readScreen; tests use it to press STOP mid-task. */
  onRead?: (phone: SimulatedPhone) => void;

  constructor(
    private readonly map: TransitionMap = loadTransitions(),
    start?: string,
  ) {
    this.current = start ?? map.start;
  }

  private readonly stopListeners = new Set<() => void>();

  requestStop(): void {
    this.stop = true;
    this.stopListeners.forEach((l) => l());
  }

  onStopRequested(listener: () => void): () => void {
    this.stopListeners.add(listener);
    return () => this.stopListeners.delete(listener);
  }

  isStopRequested(): boolean {
    return this.stop;
  }

  isReady(): boolean {
    return this.accessibilityOn;
  }

  typedText(screen: string, nodeIndex: number): string | undefined {
    return this.typed.get(`${screen}#${nodeIndex}`);
  }

  async readScreen(): Promise<ScreenSnapshot> {
    this.onRead?.(this);
    const s = loadFixture(this.current);
    this.sid += 1;
    this.lastSid = this.sid;
    const g = this.grantState;
    if (g) {
      if (!g.carried) {
        g.sid = this.sid;
        g.carried = true;
      } else {
        this.grantState = null;
      }
    }
    s.sid = this.sid;
    s.ts = this.sid * 1000;
    s.nodes = s.nodes.map((n) => {
      const t = this.typed.get(`${this.current}#${n.i}`);
      return t !== undefined ? { ...n, text: t } : n;
    });
    return s;
  }

  private resolve(sid: number, index: number): ScreenNode | ActionResult {
    if (sid !== this.lastSid) {
      return { ok: false, error: 'ELEMENT_NOT_FOUND', message: `Stale snapshot ${sid}; latest is ${this.lastSid}` };
    }
    const node = loadFixture(this.current).nodes[index];
    return node ?? { ok: false, error: 'ELEMENT_NOT_FOUND', message: `No element ${index}` };
  }

  private go(next: string): void {
    if (next !== this.current) this.backStack.push(this.current);
    this.current = next;
  }

  private record(e: Omit<HistoryEntry, 'screen'>): ActionResult {
    this.history.push({ ...e, screen: this.current });
    return e.result;
  }

  async tap(sid: number, index: number, note?: string): Promise<ActionResult> {
    if (note && this.enforceGrants && this.grantGiven) {
      const g = this.grantState;
      const ok = !!g && g.carried && g.sid === sid && g.index === index && g.screen === this.current;
      this.grantState = null;
      if (!ok) return this.record({ action: 'tap', result: { ok: false, error: 'BLOCKED_ACTION', message: '[confirm] Needs your confirmation first.' } });
    } else {
      this.dropGrant();
    }
    const node = this.resolve(sid, index);
    if ('ok' in node) return this.record({ action: 'tap', result: node });
    if (note && this.pressUndo) {
      return this.record({ action: 'tap', node, text: note, result: { ok: false, error: 'USER_CANCELLED', message: 'Undone' } });
    }
    const result = this.record({ action: 'tap', node, text: note, result: { ok: true } });
    const next = this.matchTap(node);
    if (next) this.go(next);
    return result;
  }

  private matchTap(node: ScreenNode): string | undefined {
    const rules = this.map.screens[this.current] ?? {};
    for (const [key, next] of Object.entries(rules)) {
      if (key.startsWith('tap:#')) {
        if (node.id === key.slice(5)) return next;
      } else if (key.startsWith('tap:')) {
        const needle = key.slice(4).toLowerCase();
        if ((node.text ?? '').toLowerCase().includes(needle) || (node.desc ?? '').toLowerCase().includes(needle)) {
          return next;
        }
      }
    }
    return undefined;
  }

  async typeText(sid: number, index: number, text: string): Promise<ActionResult> {
    this.dropGrant();
    const node = this.resolve(sid, index);
    if ('ok' in node) return this.record({ action: 'type', text, result: node });
    // Mirrors the native ActionGuard: never type into password fields (SAFE-4).
    if (hasFlag(node, 'p')) {
      return this.record({
        action: 'type',
        node,
        text,
        result: { ok: false, error: 'BLOCKED_ACTION', message: 'Refusing to type into a password field.' },
      });
    }
    if (!hasFlag(node, 'e')) {
      return this.record({ action: 'type', node, text, result: { ok: false, error: 'ELEMENT_NOT_FOUND', message: 'Not editable' } });
    }
    const screenBefore = this.current;
    const result = this.record({ action: 'type', node, text, result: { ok: true } });
    this.typed.set(`${screenBefore}#${index}`, text);
    const submit = node.id ? this.map.screens[this.current]?.[`submit:#${node.id}`] : undefined;
    if (submit) this.go(submit);
    return result;
  }

  async scroll(sid: number, index: number): Promise<ActionResult> {
    this.dropGrant();
    if (index >= 0) {
      const node = this.resolve(sid, index);
      if ('ok' in node) return this.record({ action: 'scroll', result: node });
    }
    return this.record({ action: 'scroll', result: { ok: true } });
  }

  async back(): Promise<ActionResult> {
    this.dropGrant();
    const explicit = this.map.screens[this.current]?.back;
    const prev = explicit ?? this.backStack.pop() ?? this.map.home;
    const result = this.record({ action: 'back', result: { ok: true } });
    this.current = prev;
    return result;
  }

  async home(): Promise<ActionResult> {
    this.dropGrant();
    const result = this.record({ action: 'home', result: { ok: true } });
    this.go(this.map.home);
    return result;
  }

  async openApp(pkg: string): Promise<ActionResult> {
    this.dropGrant();
    const screen = this.uninstalled.has(pkg) ? undefined : this.map.apps[pkg];
    if (!screen) {
      return this.record({ action: 'open_app', pkg, result: { ok: false, error: 'ELEMENT_NOT_FOUND', message: `${pkg} not installed` } });
    }
    const result = this.record({ action: 'open_app', pkg, result: { ok: true } });
    this.go(screen);
    return result;
  }

  /**
   * Mirrors the native openIntent: the spec is checked by the same rules as IntentGuard,
   * then the first matching rule in transitions.json opens its screen; if none matches,
   * the fallback spec is tried (like "YouTube not installed -> browser").
   */
  async openIntent(spec: IntentSpec): Promise<ActionResult> {
    this.dropGrant();
    const problem = checkIntentSpec(spec);
    if (problem) return this.record({ action: 'intent', intent: spec, result: { ok: false, error: 'BLOCKED_ACTION', message: problem } });
    for (let s: IntentSpec | undefined = spec; s; s = s.fallback) {
      if (s.package && (this.uninstalled.has(s.package) || !this.map.apps[s.package])) continue;
      const rule = this.map.intents.find(
        (r) =>
          r.action === s!.action &&
          (r.prefix === undefined || (s!.data ?? '').startsWith(r.prefix)) &&
          (r.package === undefined || r.package === s!.package),
      );
      if (!rule) continue;
      const result = this.record({ action: 'intent', intent: spec, result: { ok: true } });
      if (rule.screen !== '.') this.go(rule.screen);
      return result;
    }
    return this.record({ action: 'intent', intent: spec, result: { ok: false, error: 'ELEMENT_NOT_FOUND', message: 'No app can open this.' } });
  }

  async waitForChange(): Promise<boolean> {
    return true;
  }

  async sleep(): Promise<void> {}
}
