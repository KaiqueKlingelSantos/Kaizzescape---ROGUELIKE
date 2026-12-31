import type { KeyValueStore } from '../save/envelope';

/**
 * What the desktop shell (`desktop/`) hands to the page, and all it hands: saves, the window, the way out and the log.
 * In a browser there is no bridge and the game plays as always.
 */
export interface DesktopBridge {
  /** Files in the player's folder. A write that fails throws, like a full localStorage. */
  readonly saves: KeyValueStore;
  readonly window: DesktopWindow;
  quit(): void;
  /** A line in the local log file. */
  log(message: string): void;
}

export interface WindowInfo {
  fullscreen: boolean;
  /** Size of the picture in real pixels, `<width>x<height>`. */
  size: string;
  /** The sizes that fit this screen, the present one included. */
  sizes: string[];
}

export interface DesktopWindow {
  info(): WindowInfo;
  setFullscreen(on: boolean): void;
  setSize(size: string): void;
  /** Called after the window changed by any means: the settings, F11 or the mouse. */
  onChange(listener: () => void): void;
  /** Called when the player goes to another window. */
  onBlur(listener: () => void): void;
  /** The last call before the window goes, by any way out. The shell waits for it; `pagehide` may never come. */
  onClose(listener: () => void): void;
}

export function desktopBridge(): DesktopBridge | null {
  return typeof window === 'undefined' ? null : (window as unknown as { kzsDesktop?: DesktopBridge }).kzsDesktop ?? null;
}
