import { Playtest } from './playtest';
import { GROUP_CODES, type DeviceInfo, type GroupCode } from './schema';
import type { PlaytestKv } from './store';
import { organizerReady } from './text';

/** The only playtest file that touches the page: storage, clock, listeners and downloads. No request ever leaves it. */

/**
 * A session no person is playing: the dev server, `?debug` (which also enables autopilot, god mode and the capture
 * stage) or a browser driven by a test tool. `webdriver` is the standard flag such browsers set.
 */
export function isAutomated(search: string, dev: boolean, webdriver: boolean): boolean {
  return dev || webdriver || new URLSearchParams(search).has('debug');
}

/** The organizer can put the group in the link: `?grupo=A`. */
export function groupFromUrl(search: string): GroupCode | null {
  const g = new URLSearchParams(search).get('grupo')?.toUpperCase();
  return GROUP_CODES.find((x) => x === g) ?? null;
}

export function browserStore(): PlaytestKv {
  // Any access can throw when the browser blocks storage; the callers handle it.
  return {
    keys: () => { try { return Object.keys(window.localStorage); } catch { return []; } },
    getItem: (k) => { try { return window.localStorage.getItem(k); } catch { return null; } },
    setItem: (k, v) => window.localStorage.setItem(k, v),
    removeItem: (k) => { try { window.localStorage.removeItem(k); } catch { /* blocked: nothing was stored */ } },
  };
}

/** `crypto.randomUUID` exists on https and localhost only; a playtest may run from a plain address on a local network. */
function randomId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function device(): DeviceInfo {
  const pad = navigator.getGamepads?.().some((p) => p !== null) ?? false;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  return { platform: pad ? 'gamepad' : touch ? 'touch' : 'desktop', width: window.innerWidth, height: window.innerHeight, pixelRatio: Math.round(window.devicePixelRatio * 100) / 100 };
}

/**
 * The playtest collection wired to this page: timer, visibility, keyboard and pointer. The app reports the rest,
 * and the end of the page itself, because its own `pagehide` must end the run first (INTEGRATION.md §3).
 */
export function createBrowserPlaytest(gameVersion: string, dev: boolean): Playtest {
  const p = new Playtest({
    store: browserStore(), now: () => performance.now(), iso: () => new Date().toISOString(), id: randomId, gameVersion,
    automated: isAutomated(location.search, dev, navigator.webdriver === true), device, canAsk: organizerReady(),
  });
  window.setInterval(() => p.tick(), 1000);
  document.addEventListener('visibilitychange', () => p.visible(!document.hidden));
  const passive = { capture: true, passive: true } as const;
  const pointer = (e: PointerEvent) => p.input(e.pointerType === 'touch' ? 'touch' : 'kbm');
  window.addEventListener('keydown', () => p.input('kbm'), passive);
  window.addEventListener('pointerdown', pointer, passive);
  window.addEventListener('pointermove', pointer, passive);
  window.addEventListener('wheel', () => p.input('kbm'), passive);
  return p;
}

/** Hands the player a file. */
export function download(name: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
