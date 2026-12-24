import { markRevealed } from '../../narrative/progress';
import type { HeroChapter } from '../../narrative/types';
import type { Profile } from '../../save/save';
import { h, navButton, type Screen } from '../dom';
import { t } from '../i18n';
import { corner, divider, emblem } from './ornaments';
import { chapterName, chapterText, heroTitle } from './pages';
import { plate } from './plates';

/**
 * A new Weaver (spec §2): the figure comes out of the dark, then the name, the title and one line of their own. The
 * hero is already unlocked and stays so, however this screen is closed (R9).
 */
export class HeroRevealScreen implements Screen {
  readonly root: HTMLElement;
  private shownFor = 0;
  private readonly line = h('p', { class: 'reveal-line' });

  constructor(private readonly chapter: HeroChapter, private readonly profile: Profile, still: boolean, private readonly read: () => void, private readonly leave: () => void) {
    this.line.textContent = chapterText(chapter).reveal ?? '';
    this.root = h('div', { class: `chronicle reveal${still ? ' still' : ''}`, role: 'dialog', 'aria-label': t('reveal.label', { name: chapterName(chapter) }), style: { '--ink-orn': chapter.ink, '--light': chapter.light } },
      h('div', { class: 'reveal-rays', 'aria-hidden': 'true' }),
      h('div', { class: 'reveal-card' },
        h('div', { class: 'reveal-picture' }, corner(chapter.ornament, 'tl'), corner(chapter.ornament, 'tr'), corner(chapter.ornament, 'bl'), corner(chapter.ornament, 'br'), plate(chapter.portrait, 'tall', chapterName(chapter))),
        h('div', { class: 'reveal-words' },
          h('p', { class: 'reveal-over', text: t('reveal.over') }),
          h('div', { class: 'reveal-emblem' }, emblem(chapter.id)),
          h('h2', { class: 'reveal-name', text: chapterName(chapter) }),
          h('p', { class: 'reveal-title', text: heroTitle(chapter.id) }),
          divider(chapter.ornament),
          this.line,
          h('p', { class: 'reveal-unlock', text: t('reveal.unlocked', { name: chapterName(chapter) }) }),
          h('div', { class: 'row reveal-actions' },
            navButton(t('reveal.read'), () => this.close(this.read), 'btn primary big', { id: 'btn-reveal-read', 'data-autofocus': true }),
            navButton(t('reveal.skip'), () => this.close(this.leave), 'btn ghost', { id: 'btn-reveal-skip' })))));
    // Any press shows the whole card at once; the buttons always work.
    this.root.addEventListener('pointerdown', () => this.root.classList.add('shown-all'));
  }

  onNav(): boolean {
    this.root.classList.add('shown-all');
    return false;
  }

  get hidesWorld(): boolean {
    return this.shownFor > 0.4;
  }

  update(dt: number): void {
    this.shownFor += dt;
  }

  onBack(): void {
    this.close(this.leave);
  }

  private close(then: () => void): void {
    markRevealed(this.profile, this.chapter.id);
    then();
  }
}
