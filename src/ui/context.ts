import type { InputManager } from '../input/input';
import type { DesktopWindow } from '../platform/desktop';
import type { Profile } from '../save/save';
import type { WornGear } from '../sim/gearItems';
import type { ScreenStack, UiSound } from './dom';
import type { ProgressCopy } from './progressCopy';

/** The hero as shown on an equipment screen. */
export interface HeroPortrayal {
  wear(worn: WornGear): void;
  /** Turns the hero (rad); `now`: with the hand that drags. */
  turn(by: number, now?: boolean): void;
}

/** Services the UI screens need from the application (implemented by the composition root). */
export interface UiContext {
  readonly profile: Profile;
  readonly input: InputManager;
  readonly stack: ScreenStack;
  readonly sound: UiSound;
  readonly version: string;
  /** The hero in 3D for an equipment screen, drawn into `canvas` while it is on the page; null while the hero's file has not loaded. */
  figure(hero: string, canvas: HTMLCanvasElement): HeroPortrayal | null;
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
  /** Null in a playtest build. */
  readonly progressCopy: ProgressCopy | null;
  /** Plays the opening again; null anywhere but at the menu. */
  readonly replayOpening: (() => void) | null;
  /** Playtest builds only: extra rows for Settings → Gameplay. */
  readonly playtestSettings: ((refresh: (focusId?: string) => void) => HTMLElement[]) | null;
  /** Desktop builds only: full screen and window size, for Settings → Video. */
  readonly window: DesktopWindow | null;
  /** Desktop builds only (browser tabs cannot close themselves). */
  readonly quit: (() => void) | null;
}
