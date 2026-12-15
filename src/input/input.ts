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

export function keyLabel(code: string): string {
  if (code === 'Mouse0') return 'LMB';
  if (code === 'Mouse1') return 'MMB';
  if (code === 'Mouse2') return 'RMB';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', Escape: 'Esc', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', ControlLeft: 'Ctrl', AltLeft: 'Alt' };
  return map[code] ?? code;
}

export function padLabel(index: number): string {
  return PAD_NAMES[index] ?? `B${index}`;
}

const DEADZONE = 0.22;
/** Menu scrolling of a screen's detail region, in fractions of that region's visible height. */
export const UI_SCROLL = { pageFraction: 0.8, stickViewsPerSecond: 1.5, stickDeadzone: 0.35 } as const;

export class InputManager {
  bindings: Bindings = cloneBindings(DEFAULT_BINDINGS);
  lastDevice: Device = 'kbm';
  readonly move = { x: 0, y: 0 };
  readonly aimStick = { x: 0, y: 0, active: false };
  readonly mouseNdc = { x: 0, y: 0 };
  readonly mouseClient = { x: 0, y: 0 };
  onUiNav: ((nav: UiNav) => void) | null = null;
  /** Scrolls the top screen's detail region by a signed fraction of its visible height (PageUp/PageDown, right stick in menus). */
  onUiScroll: ((fraction: number) => void) | null = null;
  onDeviceChange: ((d: Device) => void) | null = null;
  /** While false, gameplay actions are ignored (menus open). */
  gameplayEnabled = true;
  private readonly down = new Set<string>();
  private readonly padDown = new Set<number>();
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
    for (const a of ACTIONS) this.bindings.keys[a] = this.bindings.keys[a].filter((c) => c !== code);
    this.bindings.keys[action] = [code, ...this.bindings.keys[action].filter((c) => c !== code)].slice(0, 2);
  }

  private assignPad(action: Action, button: number): void {
    for (const a of ACTIONS) this.bindings.pad[a] = this.bindings.pad[a].filter((c) => c !== button);
    this.bindings.pad[action] = [button, ...this.bindings.pad[action]].slice(0, 2);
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
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const lx = pad.axes[0] ?? 0;
      const ly = pad.axes[1] ?? 0;
      const rx = pad.axes[2] ?? 0;
      const ry = pad.axes[3] ?? 0;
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
      pad.buttons.forEach((b, i) => {
        const isDown = b.pressed || b.value > 0.5;
        const was = this.padDown.has(i);
        if (isDown && !was) {
          this.padDown.add(i);
          this.setDevice('gamepad');
          if (this.rebind?.kind === 'pad') {
            const r = this.rebind;
            this.rebind = null;
            if (i !== 9) this.assignPad(r.action, i);
            r.done(i !== 9);
            return;
          }
          for (const a of ACTIONS) if (this.bindings.pad[a].includes(i)) this.pressed.add(a);
          const nav: Record<number, UiNav> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right', 0: 'confirm', 1: 'back', 4: 'tabPrev', 5: 'tabNext' };
          if (nav[i]) this.onUiNav?.(nav[i]);
        } else if (!isDown && was) this.padDown.delete(i);
      });
      // Left stick navigates menus with repeat.
      const dir: UiNav | null = lmag > 0.6 ? (Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? 'right' : 'left') : ly > 0 ? 'down' : 'up') : null;
      if (dir && !this.gameplayEnabled) {
        if (dir !== this.navDir) { this.navDir = dir; this.navRepeat = 0.38; this.onUiNav?.(dir); }
        else if ((this.navRepeat -= dt) <= 0) { this.navRepeat = 0.12; this.onUiNav?.(dir); }
      } else if (!dir) this.navDir = null;
      // Right stick scrolls a menu's detail region (it aims during gameplay).
      if (!this.gameplayEnabled && Math.abs(ry) > UI_SCROLL.stickDeadzone) this.onUiScroll?.(ry * UI_SCROLL.stickViewsPerSecond * dt);
      for (const a of ['moveUp', 'moveDown', 'moveLeft', 'moveRight'] as const) {
        if (this.bindings.pad[a].some((i) => this.padDown.has(i))) {
          if (a === 'moveUp') my += 1;
          if (a === 'moveDown') my -= 1;
          if (a === 'moveLeft') mx -= 1;
          if (a === 'moveRight') mx += 1;
        }
      }
    }
    const len = Math.hypot(mx, my);
    this.move.x = len > 1 ? mx / len : mx;
    this.move.y = len > 1 ? my / len : my;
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
    return keyLabel(this.bindings.keys[action][0] ?? '');
  }
}
