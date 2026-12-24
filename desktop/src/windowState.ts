/** The window between sessions. It belongs to the machine, so it lives apart from the save and never goes to a cloud. */
export interface WindowState {
  /** Size of the picture, without the frame, in display units. */
  width: number;
  height: number;
  x: number | null;
  y: number | null;
  fullscreen: boolean;
  maximized: boolean;
}

export const DEFAULT_WINDOW: WindowState = { width: 1280, height: 720, x: null, y: null, fullscreen: true, maximized: false };
/** Below this the interface no longer fits. */
export const MIN_WINDOW = { width: 800, height: 480 } as const;

/** The part of a screen a window may use, in display units; `scale` is real pixels per unit (Windows scaling). */
export interface DisplayArea { x: number; y: number; width: number; height: number; scale: number }
export type Size = [width: number, height: number];

/** Window sizes offered in the settings, in real pixels. */
const SIZES: readonly Size[] = [[1024, 576], [1280, 720], [1280, 800], [1366, 768], [1600, 900], [1920, 1080], [1920, 1200], [2560, 1080], [2560, 1440], [3440, 1440], [3840, 2160]];

export function readWindow(raw: string | null): WindowState {
  let v: Partial<Record<keyof WindowState, unknown>> = {};
  try { v = (raw && JSON.parse(raw)) || {}; } catch { /* unreadable: defaults */ }
  const d = DEFAULT_WINDOW;
  const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && Math.abs(n) < 32768;
  const sized = whole(v.width) && whole(v.height) && v.width >= MIN_WINDOW.width && v.height >= MIN_WINDOW.height;
  const placed = whole(v.x) && whole(v.y);
  return {
    width: sized ? (v.width as number) : d.width, height: sized ? (v.height as number) : d.height,
    x: placed ? (v.x as number) : d.x, y: placed ? (v.y as number) : d.y,
    fullscreen: typeof v.fullscreen === 'boolean' ? v.fullscreen : d.fullscreen,
    maximized: typeof v.maximized === 'boolean' ? v.maximized : d.maximized,
  };
}

/** Where to open: the old place if a screen still shows its title bar, otherwise centered on the main one (the first). */
export function startBounds(s: WindowState, screens: readonly DisplayArea[]): { width: number; height: number; x?: number; y?: number } {
  const on = s.x === null || s.y === null ? undefined : screens.find((d) => s.x! + 100 < d.x + d.width && s.x! + s.width - 100 > d.x && s.y! >= d.y - 40 && s.y! + 40 < d.y + d.height);
  const area = on ?? screens[0];
  const size = { width: Math.min(s.width, area.width), height: Math.min(s.height, area.height) };
  return on ? { ...size, x: s.x!, y: s.y! } : size;
}

/** The sizes that fit the screen with the window's frame, plus the present one, smallest first. */
export function sizesFor(d: DisplayArea, now: Size, frame: Size): Size[] {
  const fits = ([w, h]: Size) => w + frame[0] * d.scale <= d.width * d.scale + 1 && h + frame[1] * d.scale <= d.height * d.scale + 1;
  const list = SIZES.filter(fits);
  if (!list.some((s) => s[0] === now[0] && s[1] === now[1])) list.push(now);
  return list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
