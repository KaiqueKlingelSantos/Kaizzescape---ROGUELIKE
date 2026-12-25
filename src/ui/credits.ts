import { CREDITS, DESKTOP_CREDITS, type Credit } from '../data/credits';
import type { UiContext } from './context';
import { clear, h, navButton, type Screen } from './dom';
import { t } from './i18n';

/** Main menu → Credits (spec docs/specs/SAFETY_AND_CREDITS.md §2): the game, then each third-party work with its license. */
export class CreditsScreen implements Screen {
  readonly root: HTMLElement;
  private readonly page = h('div', { class: 'credits-page', id: 'credits-page', 'data-scroll': true, 'aria-live': 'polite' });
  private readonly tabs: HTMLButtonElement[];

  constructor(private readonly ctx: UiContext) {
    const entries: Array<Credit | null> = [null, ...CREDITS, ...(ctx.quit ? DESKTOP_CREDITS : [])];
    this.tabs = entries.map((c, i) => {
      const b = navButton(c?.name ?? t('credits.game'), () => this.show(c, i), 'btn credits-tab', { role: 'tab', 'aria-controls': 'credits-page', 'data-autofocus': i === 0 });
      // Moving to an entry opens it: the text is what the player came for.
      b.addEventListener('focus', () => this.show(c, i));
      return b;
    });
    this.root = h('div', { class: 'center dim' },
      h('div', { class: 'panel credits-panel', role: 'dialog', 'aria-labelledby': 'credits-title' },
        h('div', { class: 'row' }, h('h2', { id: 'credits-title', class: 'title-l', text: t('credits.title') }), h('div', { class: 'spacer' }), navButton(t('common.close'), () => ctx.stack.pop(), 'btn ghost')),
        h('div', { class: 'credits-body' }, h('div', { class: 'credits-list', role: 'tablist', 'aria-orientation': 'vertical' }, ...this.tabs), this.page),
        h('p', { class: 'small muted', text: t('credits.scroll') })));
    this.show(null, 0);
  }

  private show(c: Credit | null, index: number): void {
    if (this.tabs[index].getAttribute('aria-selected') === 'true') return;
    this.tabs.forEach((b, i) => b.setAttribute('aria-selected', String(i === index)));
    clear(this.page);
    this.page.append(...(c ? component(c) : [h('h3', { class: 'title-m', text: `KAIZZESCAPE ${this.ctx.version}` }), h('p', { text: t('credits.made') }), h('p', { text: t('credits.thanks') })]));
    this.page.scrollTop = 0;
  }
}

function component(c: Credit): HTMLElement[] {
  return [
    h('h3', { class: 'title-m', text: `${c.name} ${c.version}` }),
    h('p', { text: t(`credits.use.${c.use}`) }),
    h('p', { class: 'small muted' }, c.copyright, h('br'), t('credits.license', { name: c.license }), h('br'), c.source),
    c.text ? h('pre', { class: 'license-text', lang: 'en', text: c.text }) : h('p', { text: t('credits.beside') }),
  ];
}
