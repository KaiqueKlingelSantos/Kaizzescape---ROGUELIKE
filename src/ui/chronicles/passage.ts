import { h } from '../dom';
import { plateUrl } from './plates';

/**
 * The way from the last page into the world (spec CHRONICLES_SPEC §2): the picture leaves its page, fills the window, and stays
 * over the game while the floor is built, so there is never a black screen. It lives outside the screen stack, which
 * a run start clears. It moves on the compositor only: building a floor holds the main thread for a moment.
 */
export interface Passage {
  /** Settles when the picture covers the window (at once when `still`). */
  readonly covered: Promise<void>;
  /** The world is on screen: let it through, then leave nothing behind. */
  release(): void;
}

const GROW = 720;
const FADE = 760;

export function startPassage(host: HTMLElement, plate: string, from: DOMRect | null, title: string, light: string, still: boolean): Passage {
  const picture = h('img', { src: plateUrl(plate), alt: '', draggable: 'false' });
  const root = h('div', { class: 'passage', 'aria-live': 'polite', style: { '--light': light } }, h('div', { class: 'passage-picture' }, picture, h('img', { class: 'passage-glow', src: plateUrl(`${plate}.glow`), alt: '', draggable: 'false' })), h('div', { class: 'passage-shade' }), h('p', { class: 'passage-title', text: title }));
  host.append(root);
  let covered: Promise<void>;
  const frame = root.firstElementChild as HTMLElement;
  if (still || !from || from.width < 1) {
    covered = root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: still ? 160 : 320, easing: 'ease' }).finished.then(() => {}, () => {});
  } else {
    const w = window.innerWidth, hgt = window.innerHeight;
    const start = `translate(${from.left + from.width / 2 - w / 2}px, ${from.top + from.height / 2 - hgt / 2}px) scale(${from.width / w}, ${from.height / hgt})`;
    covered = frame.animate([{ transform: start }, { transform: 'none' }], { duration: GROW, easing: 'cubic-bezier(0.6, 0, 0.2, 1)' }).finished.then(() => {}, () => {});
    for (const img of frame.children) img.animate([{ transform: 'scale(1.1)' }, { transform: 'scale(1.28)' }], { duration: 9000, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)', fill: 'forwards' });
  }
  let released = false;
  return {
    covered,
    release() {
      if (released) return;
      released = true;
      root.classList.add('leaving');
      const gone = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still ? 200 : FADE, easing: 'ease', fill: 'forwards' });
      // The floor's own banner says the name from here on.
      root.lastElementChild!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
      gone.onfinish = () => root.remove();
    },
  };
}
