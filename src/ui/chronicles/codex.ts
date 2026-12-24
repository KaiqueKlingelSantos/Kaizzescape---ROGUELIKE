import { CHAPTERS } from '../../narrative/chapters';
import { chapterProgress, chapterSealed } from '../../narrative/progress';
import type { ChapterDef } from '../../narrative/types';
import type { UiNav } from '../../input/input';
import { seamTargetName } from '../hearthText';
import { SEAM_BY_BIOME } from '../../data/hearth';
import type { Profile } from '../../save/save';
import { clear, h, navButton, type Screen } from '../dom';
import { t } from '../i18n';
import { icon } from '../icons';
import { corner, divider, emblem, seal } from './ornaments';
import { chapterName, chapterText, heroCondition } from './pages';
import { plate } from './plates';

export type CodexShelf = 'biome' | 'hero';

/** The codex's index (spec §2, "The lectern"): the chapters that exist, what was found in each and what stays closed. */
export class CodexScreen implements Screen {
  readonly root: HTMLElement;
  private shownFor = 0;
  private readonly tabs = h('div', { class: 'codex-tabs', role: 'tablist' });
  private readonly shelf = h('div', { class: 'codex-shelf', role: 'tabpanel', 'data-scroll': '' });

  constructor(private readonly profile: Profile, private current: CodexShelf, private readonly read: (c: ChapterDef) => void, private readonly leave: () => void) {
    this.root = h('div', { class: 'chronicle codex dim', role: 'dialog', 'aria-label': t('codex.title') },
      h('div', { class: 'codex-page' },
        corner('roots', 'tl'), corner('stars', 'tr'), corner('stars', 'bl'), corner('roots', 'br'),
        h('header', { class: 'codex-head' }, h('h2', { class: 'page-title', text: t('codex.title') }), h('p', { class: 'page-caption', text: t('codex.lead') }), divider('roots')),
        this.tabs, this.shelf),
      h('div', { class: 'book-top' }, navButton(['‹\u00a0', t('book.toHearth')], () => this.leave(), 'btn ghost', { id: 'btn-codex-close' })));
    this.render();
  }

  /** Called when a chapter closes over the index: new pages may have been read. */
  refresh(): void {
    this.render();
  }

  get hidesWorld(): boolean {
    return this.shownFor > 0.4;
  }

  update(dt: number): void {
    this.shownFor += dt;
  }

  onBack(): void {
    this.leave();
  }

  onNav(nav: UiNav): boolean {
    if (nav !== 'tabNext' && nav !== 'tabPrev') return false;
    this.show(this.current === 'biome' ? 'hero' : 'biome');
    return true;
  }

  private show(shelf: CodexShelf): void {
    this.current = shelf;
    this.render();
    this.shelf.querySelector<HTMLElement>('[data-nav]')?.focus();
  }

  private render(): void {
    clear(this.tabs);
    clear(this.shelf);
    for (const s of ['biome', 'hero'] as const) {
      const fresh = CHAPTERS.filter((c) => c.kind === s && !chapterSealed(this.profile, c)).reduce((n, c) => n + chapterProgress(this.profile, c).fresh, 0);
      this.tabs.append(navButton([t(s === 'biome' ? 'codex.worlds' : 'codex.weavers'), fresh ? h('span', { class: 'fresh', text: String(fresh) }) : null], () => this.show(s), `codex-tab${s === this.current ? ' on' : ''}`, { role: 'tab', 'aria-selected': String(s === this.current), id: `codex-tab-${s}` }));
    }
    const list = CHAPTERS.filter((c) => c.kind === this.current);
    list.forEach((c, i) => this.shelf.append(this.card(c, i === 0)));
  }

  private card(c: ChapterDef, first: boolean): HTMLElement {
    const sealed = chapterSealed(this.profile, c);
    const attrs = { 'data-chapter': c.id, 'data-autofocus': first ? true : undefined, style: { '--ink-orn': c.ink, '--light': c.light } };
    if (sealed) {
      const need = c.kind === 'hero' ? heroCondition(c.id) : t('seam.condition', { biome: seamTargetName(SEAM_BY_BIOME.get(c.id)!.requires!) });
      return h('div', { class: 'codex-card sealed', 'data-nav': true, tabindex: 0, role: 'group', ...attrs },
        h('div', { class: 'codex-cover blank', 'aria-hidden': 'true' }, seal()),
        h('div', { class: 'codex-info' }, h('h3', { text: t(c.kind === 'hero' ? 'codex.unknownHero' : 'codex.unknownWorld') }), h('p', { class: 'page-caption' }, icon('lock'), ` ${need}`)));
    }
    const p = chapterProgress(this.profile, c);
    const card = navButton([
      h('div', { class: 'codex-cover' }, plate(c.cover, 'cover', '', true)),
      h('div', { class: 'codex-info' },
        h('div', { class: 'codex-emblem' }, emblem(c.id)),
        h('h3', null, chapterName(c), p.fresh ? h('span', { class: 'fresh', text: t('codex.newCount', { n: p.fresh }) }) : null),
        h('p', { class: 'page-caption', text: chapterText(c).subtitle }),
        h('div', { class: 'codex-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': p.total, 'aria-valuenow': p.found }, h('i', { style: { transform: `scaleX(${(p.found / p.total).toFixed(3)})` } })),
        h('p', { class: 'codex-count', text: t('codex.found', { found: p.found, total: p.total }) })),
    ], () => this.read(c), 'codex-card', attrs);
    return card;
  }
}
