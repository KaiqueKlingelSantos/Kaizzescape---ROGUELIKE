import { h, navButton, type Screen } from './dom';
import { t, type StringKey } from './i18n';

/**
 * The few times the game itself must stop and say why: something failed, the picture was lost, or the game went on in
 * another window. Each says what is safe and gives one way on. Back is not an answer.
 */
export type NoticeKind = 'trouble' | 'video' | 'elsewhere' | 'open' | 'touch';

/** What the browser says of the pointers at hand. Asked of the machine, never of its name: a tablet with a mouse plays. */
export interface Pointers { fine: boolean; coarse: boolean; pads: number }

/** A screen that can only be touched, and nothing plugged in: the game has no touch controls, and must say so (PRF-5). */
export const onlyTouch = (p: Pointers): boolean => p.coarse && !p.fine && p.pads === 0;

export function pointersAtHand(): Pointers {
  const has = (q: string) => window.matchMedia(q).matches;
  return { fine: has('(any-pointer: fine)'), coarse: has('(any-pointer: coarse)'), pads: navigator.getGamepads?.().filter(Boolean).length ?? 0 };
}

export class NoticeScreen implements Screen {
  readonly root: HTMLElement;

  constructor(readonly kind: NoticeKind, answer: () => void) {
    this.root = h('div', { class: 'center dim', 'data-notice': kind },
      h('div', { class: 'panel modal', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': `notice-${kind}` },
        h('h2', { id: `notice-${kind}`, class: 'title-m', text: t(`notice.${kind}.title` as StringKey) }),
        h('p', { class: 'modal-text', text: t(`notice.${kind}.text` as StringKey) }),
        h('div', { class: 'row end' }, navButton(t(`notice.${kind}.answer` as StringKey), answer, 'btn primary', { id: 'btn-notice', 'data-autofocus': true }))));
  }

  onBack(): void {}
}
