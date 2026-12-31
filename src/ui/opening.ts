import type { UiNav } from '../input/input';
import type { StudioDef } from '../data/opening';
import { OPENING } from '../data/opening';
import { h, navButton, type Screen } from './dom';
import { t, type StringKey } from './i18n';
import { foldedCloth, wordmark } from './weave';

export interface OpeningControls {
  next(): void;
  skip(): void;
  /** What the buttons are called on the device in use. */
  keys(): { next: string; skip: string };
}

/** Lint in the light: start (%), drift (vw), seconds and turn of each thread. Written down, so it is the same every time. */
const LINT: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [18, 62, 7, 11, 20], [27, 78, -4, 9, 70], [34, 58, 5, 12, 130], [41, 82, 3, 10, 40], [47, 66, -6, 13, 95], [53, 76, 6, 9, 10],
  [59, 60, -3, 11, 150], [66, 80, 5, 12, 60], [72, 64, -7, 10, 110], [80, 74, 4, 13, 35],
];

/** What is over the world during the opening: the cloth, the name, one line of text and the two ways out. */
export class OpeningScreen implements Screen {
  readonly root: HTMLElement;
  private readonly line = h('p', { class: 'opening-line', 'aria-live': 'polite' });
  private readonly name = h('div', { class: 'opening-name' });
  private readonly nextKey = h('kbd');
  private readonly skipKey = h('kbd');
  private readonly skipButton: HTMLElement;
  private readonly sound = h('p', { class: 'opening-sound', text: t('opening.listen'), hidden: true });
  private saying: StringKey | null = null;

  constructor(private readonly controls: OpeningControls, still: boolean) {
    const { firstLetter, letterEvery } = OPENING.title;
    this.skipButton = navButton([t('opening.skip'), this.skipKey], () => controls.skip(), 'btn opening-btn', { id: 'btn-opening-skip' });
    this.root = h('div', { class: `opening${still ? ' still' : ''}`, style: { '--first': `${firstLetter}s`, '--every': `${letterEvery}s` } },
      ...foldedCloth(),
      h('div', { class: 'opening-light', 'aria-hidden': 'true' }),
      ...LINT.map(([x, y, drift, seconds, turn], i) => h('i', { class: 'lint', 'aria-hidden': 'true', style: { left: `${x}%`, top: `${y}%`, '--x': `${drift}vw`, '--t': `${seconds}s`, '--d': `${-i * 1.3}s`, '--r': `${turn}deg` } })),
      h('div', { class: 'opening-seam', 'aria-hidden': 'true' }, h('i')),
      this.name, this.line, this.sound,
      h('div', { class: 'opening-controls' },
        navButton([t('opening.next'), this.nextKey], () => controls.next(), 'btn opening-btn', { id: 'btn-opening-next', 'data-autofocus': true }),
        this.skipButton),
    );
    this.refreshKeys();
  }

  /** Space is not a menu key, but here it goes on like Enter. */
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code === 'Space' && !e.repeat) this.controls.next();
  };

  onShow(): void {
    window.addEventListener('keydown', this.onKey);
  }

  onHide(): void {
    window.removeEventListener('keydown', this.onKey);
  }

  onNav(nav: UiNav): boolean {
    if (nav !== 'confirm' || document.activeElement === this.skipButton) return false;
    this.controls.next();
    return true;
  }

  onBack(): void {
    this.controls.skip();
  }

  refreshKeys(): void {
    const { next, skip } = this.controls.keys();
    this.nextKey.textContent = next;
    this.skipKey.textContent = skip;
  }

  /** Whether to say that a click brings the sound (a browser gives none before one). */
  askForSound(on: boolean): void {
    this.sound.hidden = !on;
  }

  studio(def: StudioDef): void {
    this.name.replaceChildren(h('p', { class: 'opening-studio', text: def.name }));
  }

  title(): void {
    this.name.replaceChildren(wordmark('KAIZZESCAPE', true));
    this.root.classList.add('naming');
  }

  /** The cloth closes over the world. */
  close(): void {
    this.say(null);
    this.name.replaceChildren();
    this.root.classList.remove('open');
  }

  /** Behind the cloth something is being made. */
  wait(on: boolean): void {
    this.root.classList.toggle('waiting', on);
  }

  open(): void {
    this.root.classList.remove('waiting', 'naming');
    this.root.classList.add('open');
  }

  /** The line of the moment, over the world or on the closed cloth. Asked for every frame: it only acts on a change. */
  say(line: StringKey | null, onCloth = false): void {
    if (line === this.saying) return;
    this.saying = line;
    this.line.classList.remove('shown');
    if (!line) return;
    this.line.classList.toggle('on-cloth', onCloth);
    this.line.textContent = t(line);
    void this.line.offsetWidth; // so that it fades in from nothing in its new place
    this.line.classList.add('shown');
  }
}
