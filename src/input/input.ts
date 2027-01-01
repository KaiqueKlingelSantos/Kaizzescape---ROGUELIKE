/**
 * Device-agnostic input: keyboard + mouse and standard-mapping gamepads, with rebindable actions,
 * edge-detected presses buffered until the fixed-step simulation consumes them, last-used device
 * tracking (for glyphs) and UI navigation events (d-pad / stick / arrows with key repeat).
 */
export type Action = 'moveUp' | 'moveDown' | 'moveLeft' | 'moveRight' | 'cast' | 'strike' | 'dash' | 'interact' | 'loom' | 'map' | 'pause';
export const ACTIONS: Action[] = ['moveUp', 'moveDown', 'moveLeft', 'moveRight', 'cast', 'strike', 'dash', 'interact', 'loom', 'map', 'pause'];
export type UiNav = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'tabPrev' | 'tabNext';
export type Device = 'kbm' | 'gamepad';

export interface Bindings {
  keys: Record<Action, string[]>;
  pad: Record<Action, number[]>;
}

export const DEFAULT_BINDINGS: Bindings = {
  keys: {
    moveUp: ['KeyW', 'ArrowUp'], moveDown: ['KeyS', 'ArrowDown'], moveLeft: ['KeyA', 'ArrowLeft'], moveRight: ['KeyD', 'ArrowRight'],
    cast: ['Mouse0'], strike: ['Mouse2', 'KeyF'], dash: ['Space', 'ShiftLeft'], interact: ['KeyE'], loom: ['Tab', 'KeyI'], map: ['KeyM'], pause: ['Escape', 'KeyP'],
  },
  pad: { moveUp: [12], moveDown: [13], moveLeft: [14], moveRight: [15], cast: [7], strike: [5], dash: [6, 0], interact: [2], loom: [8], map: [3], pause: [9] },
};

export function cloneBindings(b: Bindings): Bindings {
  return JSON.parse(JSON.stringify(b)) as Bindings;
}

const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →'];

/** Keys whose name is a word; letters, digits and arrows are the same everywhere. */
const KEY_WORDS: Record<'en' | 'pt', Record<string, string>> = {
  en: { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Space: 'Space', ShiftRight: 'R-Shift' },
  pt: { Mouse0: 'Clique esq.', Mouse1: 'Clique meio', Mouse2: 'Clique dir.', Space: 'Espaço', ShiftRight: 'Shift dir.' },
};

export function keyLabel(code: string, language: 'en' | 'pt' = 'en'): string {
  const word = KEY_WORDS[language][code];
  if (word) return word;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = { ShiftLeft: 'Shift', Escape: 'Esc', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', ControlLeft: 'Ctrl', AltLeft: 'Alt' };
  return map[code] ?? code;
}

export function padLabel(index: number): string {
  return PAD_NAMES[index] ?? `B${index}`;
}

const PAD_NAV: Record<number, UiNav> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right', 0: 'confirm', 1: 'back', 4: 'tabPrev', 5: 'tabNext' };
const DEADZONE = 0.22;
/** Menu scrolling of a screen's detail region, in fractions of that region's visible height. */
export const UI_SCROLL = { pageFraction: 0.8, stickViewsPerSecond: 1.5, stickDeadzone: 0.35 } as const;

/**
 * Gives `code` to `action`. An action that would be left with no binding takes the one `action` gives up, so a rebind
 * never silently disables something else.
 */
function rebindSwap<C>(map: Record<Action, C[]>, action: Action, code: C): void {
  const before = map[action];
  for (const a of ACTIONS) {
    if (a === action || !map[a].includes(code)) continue;
    const rest = map[a].filter((c) => c !== code);
    map[a] = rest.length > 0 || before.length === 0 ? rest : [before[0]];
  }
  const taken = new Set(ACTIONS.filter((a) => a !== action).flatMap((a) => map[a]));
  map[action] = [code, ...before.filter((c) => c !== code && !taken.has(c))].slice(0, 2);
}

export class InputManager {
  bindings: Bindings = cloneBindings(DEFAULT_BINDINGS);
  /** The language the names of keys are shown in. */
  language: 'en' | 'pt' = 'en';
  lastDevice: Device = 'kbm';
  readonly move = { x: 0, y: 0 };
  readonly aimStick = { x: 0, y: 0, active: false };
  readonly mouseNdc = { x: 0, y: 0 };
  readonly mouseClient = { x: 0, y: 0 };
  onUiNav: ((nav: UiNav) => void) | null = null;
  /** Scrolls the top screen's detail region by a signed fraction of its visible height (PageUp/PageDown, right stick in menus). */
  onUiScroll: ((fraction: number) => void) | null = null;
  onDeviceChange: ((d: Device) => void) | null = null;
  /** Any gamepad button went down (the audio starts on the first user gesture it can use). */
  onPadPress: (() => void) | null = null;
  /** The gamepad in use was unplugged or ran out of battery. */
  onPadLost: (() => void) | null = null;
  /** While false, gameplay actions are ignored (menus open). */
  gameplayEnabled = true;
  private readonly down = new Set<string>();
  /** Buttons down on any connected pad: every pad drives the same player. */
  private readonly padDown = new Set<number>();
  private readonly padWas = new Set<number>();
  private padCount = 0;
  private readonly pressed = new Set<Action>();
  private rebind: { action: Action; kind: 'key' | 'pad'; done: (ok: boolean) => void } | null = null;
  private navRepeat = 0;
  private navDir: UiNav | null = null;
  private suppressClick = false;

  constructor(private readonly target: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('mousedown', this.onMouseDown);
    // Rebinding must capture mouse buttons anywhere (the settings UI covers the canvas).
    window.addEventListener('mousedown', this.onRebindMouse, true);
    window.addEventListener('click', this.onCaptureClick, true);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { this.down.clear(); this.padDown.clear(); });
  }

  private setDevice(d: Device): void {
    if (d === this.lastDevice) return;
    this.lastDevice = d;
    this.onDeviceChange?.(d);
  }

  private actionsFor(code: string): Action[] {
    return ACTIONS.filter((a) => this.bindings.keys[a].includes(code));
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.setDevice('kbm');
    if (this.rebind?.kind === 'key') {
      e.preventDefault();
      if (e.code !== 'Escape') this.assignKey(this.rebind.action, e.code);
      const r = this.rebind;
      this.rebind = null;
      r.done(e.code !== 'Escape');
      return;
    }
    if (this.rebind && e.code === 'Escape') {
      // Waiting for a gamepad button: Esc must still cancel, or a player without a pad is stuck in Settings.
      e.preventDefault();
      const r = this.rebind;
      this.rebind = null;
      r.done(false);
      return;
    }
    // Enter is the UI confirm below: the browser must not also click whatever is focused once the confirm has
    // opened a screen (Enter on "New Run" used to open the hero select and start a run at once, KZS-046).
    if (e.code === 'Tab' || e.code === 'Space' || e.code === 'Enter' || e.code === 'PageUp' || e.code === 'PageDown' || e.code.startsWith('Arrow')) {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
    }
    if (!e.repeat) {
      this.down.add(e.code);
      for (const a of this.actionsFor(e.code)) this.pressed.add(a);
    }
    const nav: Record<string, UiNav> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'confirm', Escape: 'back', KeyQ: 'tabPrev', KeyR: 'tabNext' };
    const n = nav[e.code];
    if (n) this.onUiNav?.(n);
    if (e.code === 'PageDown') this.onUiScroll?.(UI_SCROLL.pageFraction);
    else if (e.code === 'PageUp') this.onUiScroll?.(-UI_SCROLL.pageFraction);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.down.delete(e.code);
  };

  private onRebindMouse = (e: MouseEvent): void => {
    if (this.rebind?.kind !== 'key') return;
    e.preventDefault();
    e.stopPropagation();
    this.suppressClick = true;
    this.assignKey(this.rebind.action, `Mouse${e.button}`);
    const r = this.rebind;
    this.rebind = null;
    r.done(true);
  };

  private onCaptureClick = (e: MouseEvent): void => {
    if (!this.suppressClick) return;
    this.suppressClick = false;
    e.preventDefault();
    e.stopPropagation();
  };

  private onMouseDown = (e: MouseEvent): void => {
    this.setDevice('kbm');
    const code = `Mouse${e.button}`;
    this.down.add(code);
    for (const a of this.actionsFor(code)) this.pressed.add(a);
  };

  private onMouseUp = (e: MouseEvent): void => {
    this.down.delete(`Mouse${e.button}`);
  };

  private onMouseMove = (e: MouseEvent): void => {
    const rect = this.target.getBoundingClientRect();
    this.mouseClient.x = e.clientX;
    this.mouseClient.y = e.clientY;
    this.mouseNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.mouseNdc.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.setDevice('kbm');
  };

  private assignKey(action: Action, code: string): void {
    rebindSwap(this.bindings.keys, action, code);
  }

  private assignPad(action: Action, button: number): void {
    rebindSwap(this.bindings.pad, action, button);
  }

  /** Captures the next key/mouse button (kind 'key') or gamepad button (kind 'pad'). Esc cancels. */
  startRebind(action: Action, kind: 'key' | 'pad', done: (ok: boolean) => void): void {
    this.rebind = { action, kind, done };
  }

  get rebinding(): boolean {
    return this.rebind !== null;
  }

  /** Polls gamepads and recomputes the move vector. Call once per rendered frame. */
  update(dt: number): void {
    let mx = 0;
    let my = 0;
    const k = this.bindings.keys;
    const anyDown = (codes: string[]) => codes.some((c) => this.down.has(c));
    if (anyDown(k.moveRight)) mx += 1;
    if (anyDown(k.moveLeft)) mx -= 1;
    if (anyDown(k.moveUp)) my += 1;
    if (anyDown(k.moveDown)) my -= 1;
    this.aimStick.active = false;
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    // All pads are read as one: buttons are the union, each stick comes from the pad that tilts it most. Reading
    // them one by one made an idle second pad release, and so press again, what the first one held.
    let lx = 0, ly = 0, rx = 0, ry = 0;
    let count = 0;
    this.padWas.clear();
    for (const i of this.padDown) this.padWas.add(i);
    this.padDown.clear();
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      count++;
      const px = pad.axes[0] ?? 0, py = pad.axes[1] ?? 0;
      const qx = pad.axes[2] ?? 0, qy = pad.axes[3] ?? 0;
      if (Math.hypot(px, py) > Math.hypot(lx, ly)) { lx = px; ly = py; }
      if (Math.hypot(qx, qy) > Math.hypot(rx, ry)) { rx = qx; ry = qy; }
      for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i].pressed || pad.buttons[i].value > 0.5) this.padDown.add(i);
    }
    const lost = count < this.padCount && this.lastDevice === 'gamepad';
    this.padCount = count;
    if (count > 0) {
      const lmag = Math.hypot(lx, ly);
      if (lmag > DEADZONE) {
        const s = (Math.min(1, lmag) - DEADZONE) / (1 - DEADZONE) / lmag;
        mx += lx * s;
        my -= ly * s;
        this.setDevice('gamepad');
      }
      if (Math.hypot(rx, ry) > 0.35) {
        this.aimStick.x = rx;
        this.aimStick.y = -ry;
        this.aimStick.active = true;
        this.setDevice('gamepad');
      }
      for (const i of this.padDown) if (!this.padWas.has(i)) this.padPressed(i);
      // Left stick navigates menus with repeat.
      const dir: UiNav | null = lmag > 0.6 ? (Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? 'right' : 'left') : ly > 0 ? 'down' : 'up') : null;
      if (dir && !this.gameplayEnabled) {
        if (dir !== this.navDir) { this.navDir = dir; this.navRepeat = 0.38; this.onUiNav?.(dir); }
        else if ((this.navRepeat -= dt) <= 0) { this.navRepeat = 0.12; this.onUiNav?.(dir); }
      } else if (!dir) this.navDir = null;
      // Right stick scrolls a menu's detail region (it aims during gameplay).
      if (!this.gameplayEnabled && Math.abs(ry) > UI_SCROLL.stickDeadzone) this.onUiScroll?.(ry * UI_SCROLL.stickViewsPerSecond * dt);
      const padHeld = (a: Action) => this.bindings.pad[a].some((i) => this.padDown.has(i));
      if (padHeld('moveUp')) my += 1;
      if (padHeld('moveDown')) my -= 1;
      if (padHeld('moveLeft')) mx -= 1;
      if (padHeld('moveRight')) mx += 1;
    } else this.navDir = null;
    if (lost) this.onPadLost?.();
    const len = Math.hypot(mx, my);
    this.move.x = len > 1 ? mx / len : mx;
    this.move.y = len > 1 ? my / len : my;
  }

  /** One press edge of a gamepad button: rebind capture, else its actions and its menu navigation. */
  private padPressed(i: number): void {
    this.setDevice('gamepad');
    this.onPadPress?.();
    if (this.rebind?.kind === 'pad') {
      const r = this.rebind;
      this.rebind = null;
      if (i !== 9) this.assignPad(r.action, i);
      r.done(i !== 9);
      return;
    }
    for (const a of ACTIONS) if (this.bindings.pad[a].includes(i)) this.pressed.add(a);
    const nav = PAD_NAV[i];
    if (nav) this.onUiNav?.(nav);
  }

  held(action: Action): boolean {
    if (!this.gameplayEnabled) return false;
    if (this.bindings.keys[action].some((c) => this.down.has(c))) return true;
    return this.bindings.pad[action].some((i) => this.padDown.has(i));
  }

  /** Returns true once per physical press (buffered until consumed). */
  consume(action: Action): boolean {
    if (!this.pressed.has(action)) return false;
    this.pressed.delete(action);
    return true;
  }

  /** Drops buffered presses (e.g. when a menu closes, so the click that closed it does not cast). */
  flush(): void {
    this.pressed.clear();
  }

  glyph(action: Action): string {
    if (this.lastDevice === 'gamepad') return padLabel(this.bindings.pad[action][0] ?? -1);
    return keyLabel(this.bindings.keys[action][0] ?? '', this.language);
  }
}
