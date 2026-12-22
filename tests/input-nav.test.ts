import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InputManager, type UiNav } from '../src/input/input';

// The input manager listens on `window`; in the node test environment a plain EventTarget stands in for it.
const g = globalThis as Record<string, unknown>;
const saved = { window: g.window, HTMLInputElement: g.HTMLInputElement, getGamepads: (globalThis.navigator as Navigator | undefined)?.getGamepads };
class FakeInputElement extends EventTarget {}

beforeAll(() => {
  g.window = new EventTarget();
  g.HTMLInputElement = FakeInputElement;
});
afterAll(() => {
  g.window = saved.window;
  g.HTMLInputElement = saved.HTMLInputElement;
  if (globalThis.navigator) Object.defineProperty(globalThis.navigator, 'getGamepads', { value: saved.getGamepads, configurable: true, writable: true });
});

const key = (code: string): Event => Object.assign(new Event('keydown', { cancelable: true }), { code, repeat: false });

describe('Keyboard UI navigation', () => {
  it('Enter becomes one UI confirm and never also clicks the focused button natively (double activation)', () => {
    const input = new InputManager(new EventTarget() as unknown as HTMLElement);
    const navs: UiNav[] = [];
    input.onUiNav = (n) => navs.push(n);
    const e = key('Enter');
    (window as unknown as EventTarget).dispatchEvent(e);
    expect(navs).toEqual(['confirm']);
    // Without this the browser fires its own click on whatever is focused after the confirm opened a screen:
    // Enter on "New Run" opened the hero select and then started a run with the focused hero.
    expect(e.defaultPrevented).toBe(true);
  });
});

describe('UI scrolling of a screen\'s detail region (hub spec H2: the hero panel overflows at UI scale 150%)', () => {
  it('PageDown and PageUp scroll by a fraction of the view, and are kept from scrolling the page natively', () => {
    const input = new InputManager(new EventTarget() as unknown as HTMLElement);
    const scrolls: number[] = [];
    input.onUiScroll = (f) => scrolls.push(f);
    const down = key('PageDown');
    const up = key('PageUp');
    (window as unknown as EventTarget).dispatchEvent(down);
    (window as unknown as EventTarget).dispatchEvent(up);
    expect(scrolls.length).toBe(2);
    expect(scrolls[0]).toBeGreaterThan(0);
    expect(scrolls[1]).toBe(-scrolls[0]);
    expect(down.defaultPrevented).toBe(true);
  });

  it('the right stick scrolls menus in proportion to its tilt and the frame time, never during gameplay', () => {
    const pad = { connected: true, axes: [0, 0, 0, 0.8], buttons: [] as { pressed: boolean; value: number }[] };
    Object.defineProperty(globalThis.navigator, 'getGamepads', { value: () => [pad], configurable: true, writable: true });
    const input = new InputManager(new EventTarget() as unknown as HTMLElement);
    const scrolls: number[] = [];
    input.onUiScroll = (f) => scrolls.push(f);
    input.gameplayEnabled = false;
    input.update(0.1);
    input.update(0.2);
    expect(scrolls.length).toBe(2);
    expect(scrolls[0]).toBeGreaterThan(0);
    expect(scrolls[1]).toBeCloseTo(scrolls[0] * 2, 6);
    pad.axes[3] = 0.1; // inside the dead zone
    input.update(0.1);
    expect(scrolls.length).toBe(2);
    pad.axes[3] = 0.8;
    input.gameplayEnabled = true; // the right stick aims in combat
    input.update(0.1);
    expect(scrolls.length).toBe(2);
  });
});

describe('Gamepads: several pads, disconnects and rebinding', () => {
  type FakePad = { connected: boolean; axes: number[]; buttons: { pressed: boolean; value: number }[] };
  const pad = (pressed: number[], axes = [0, 0, 0, 0]): FakePad => ({ connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });
  const plug = (list: (FakePad | null)[]): void => { Object.defineProperty(globalThis.navigator, 'getGamepads', { value: () => list, configurable: true, writable: true }); };
  const manager = (): InputManager => new InputManager(new EventTarget() as unknown as HTMLElement);

  it('a held button is one press, even with a second idle pad connected', () => {
    plug([pad([0]), pad([])]);
    const input = manager();
    const navs: UiNav[] = [];
    input.onUiNav = (n) => navs.push(n);
    let dashes = 0;
    for (let i = 0; i < 60; i++) { input.update(1 / 60); if (input.consume('dash')) dashes++; }
    expect(dashes).toBe(1);
    expect(navs).toEqual(['confirm']);
  });

  it('a held stick repeats menu navigation at the repeat rate, even with a second idle pad connected', () => {
    plug([pad([], [0, 1, 0, 0]), pad([])]);
    const input = manager();
    input.gameplayEnabled = false;
    const navs: UiNav[] = [];
    input.onUiNav = (n) => navs.push(n);
    for (let i = 0; i < 18; i++) input.update(1 / 60); // 0.3 s: before the first repeat
    expect(navs).toEqual(['down']);
  });

  it('unplugging a pad releases what it held and reports the loss once', () => {
    plug([pad([7])]);
    const input = manager();
    let lost = 0;
    input.onPadLost = () => lost++;
    input.update(1 / 60);
    expect(input.held('cast')).toBe(true);
    plug([null]);
    input.update(1 / 60);
    input.update(1 / 60);
    expect(input.held('cast')).toBe(false);
    expect(lost).toBe(1);
  });

  it('unplugging a pad nobody is using is not reported', () => {
    plug([pad([])]);
    const input = manager();
    let lost = 0;
    input.onPadLost = () => lost++;
    input.update(1 / 60);
    plug([]);
    input.update(1 / 60);
    expect(lost).toBe(0);
  });

  it('Esc cancels a gamepad rebind, so a player without a pad is never stuck in Settings', () => {
    plug([]);
    const input = manager();
    const before = JSON.stringify(input.bindings);
    const results: boolean[] = [];
    const navs: UiNav[] = [];
    input.onUiNav = (n) => navs.push(n);
    input.startRebind('cast', 'pad', (ok) => results.push(ok));
    (window as unknown as EventTarget).dispatchEvent(key('Escape'));
    expect(input.rebinding).toBe(false);
    expect(results).toEqual([false]);
    expect(navs).toEqual([]); // the Esc that cancels does not also leave the screen
    expect(JSON.stringify(input.bindings)).toBe(before);
  });
});

describe('Rebinding never leaves an action without a key', () => {
  it('an action that loses its only key takes the one given up', () => {
    const input = new InputManager(new EventTarget() as unknown as HTMLElement);
    input.startRebind('interact', 'key', () => {});
    (window as unknown as EventTarget).dispatchEvent(key('KeyM'));
    expect(input.bindings.keys.interact).toEqual(['KeyM']);
    expect(input.bindings.keys.map).toEqual(['KeyE']);
  });

  it('an action with another key left just loses the shared one', () => {
    const input = new InputManager(new EventTarget() as unknown as HTMLElement);
    input.startRebind('map', 'key', () => {});
    (window as unknown as EventTarget).dispatchEvent(key('KeyW'));
    expect(input.bindings.keys.map).toEqual(['KeyW', 'KeyM']);
    expect(input.bindings.keys.moveUp).toEqual(['ArrowUp']);
  });
});
