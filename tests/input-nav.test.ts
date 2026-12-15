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
