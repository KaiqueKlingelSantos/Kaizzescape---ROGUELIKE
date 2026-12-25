import type { InputManager } from '../input/input';
import type { DesktopWindow } from '../platform/desktop';
import type { Profile } from '../save/save';
import type { ScreenStack, UiSound } from './dom';

/** Services the UI screens need from the application (implemented by the composition root). */
export interface UiContext {
  readonly profile: Profile;
  readonly input: InputManager;
  readonly stack: ScreenStack;
  readonly sound: UiSound;
  readonly version: string;
  /** Persists the profile (settings, unlocks). */
  saveProfile(): void;
  /** Re-applies profile.settings to renderer, audio, input, language and UI scale. */
  applySettings(): void;
  /** Play: to the Weavers' Hearth, with the last hero played. */
  enterHearth(): void;
  /** Continue: back to the journey left open, on the floor it was left on. */
  continueRun(): void;
  /** Play with a journey open: ends it, paid, and goes to the Hearth. */
  giveUpOpenRun(): void;
  /** Settings → Gameplay → "Show the hints again". */
  restartLessons(): void;
  goToMenu(): void;
  openSettings(): void;
  openCredits(): void;
  openSanctum(tab?: 'constellation' | 'collection' | 'achievements' | 'history'): void;
  resetProgress(): void;
  /** Playtest builds only: extra rows for Settings → Gameplay. */
  readonly playtestSettings: ((refresh: (focusId?: string) => void) => HTMLElement[]) | null;
  /** Desktop builds only: full screen and window size, for Settings → Video. */
  readonly window: DesktopWindow | null;
  /** Desktop builds only (browser tabs cannot close themselves). */
  readonly quit: (() => void) | null;
}
