import { onPath, pathsOf, SIGIL_PATHS, type SigilPath } from '../data/sigilPaths';
import { getSigil } from '../data/sigils';
import type { UiNav } from '../input/input';
import type { RunState } from '../sim/run';
import { clear, focusFirst, h, navButton, type Screen, type UiSound } from './dom';
import { t, type StringKey } from './i18n';
import { sigilIcon } from './icons';
import { pathDiagram } from './pathArt';
import { pathDesc, pathName, rarityClass, sigilName } from './widgets';

/**
 * A knot in the Weave: one held sigil takes one of its three paths (docs/specs/LOOM_2.md §6). A tab per sigil that can
 * take one, then three cards: a diagram of what the spell will do, the words, and the numbers that change.
 */
export class PathScreen implements Screen {
  readonly root: HTMLElement;
  private readonly body = h('div', { class: 'col path-body' });
  private readonly options: string[];
  private sigil = 0;

  constructor(run: RunState, private readonly take: (path: string) => void, private readonly sound: UiSound, readonly onBack: () => void) {
    this.options = run.pathOptions();
    this.root = h('div', { class: 'choice-screen path-screen dim', role: 'dialog', 'aria-label': t('path.title') },
      h('h2', { class: 'title-l', text: t('path.title') }),
      h('p', { class: 'small muted', text: t('path.sub') }),
      this.body,
      navButton(t('common.leaveForLater'), onBack, 'btn ghost', this.options.length ? {} : { 'data-autofocus': true }),
    );
    this.render();
  }

  onNav(nav: UiNav): boolean {
    if ((nav !== 'tabPrev' && nav !== 'tabNext') || this.options.length < 2) return false;
    this.show((this.sigil + (nav === 'tabNext' ? 1 : this.options.length - 1)) % this.options.length);
    focusFirst(this.root);
    return true;
  }

  private show(index: number): void {
    this.sigil = index;
    this.sound('hover');
    this.render();
  }

  private render(): void {
    clear(this.body);
    if (this.options.length === 0) {
      const list = [...new Set(SIGIL_PATHS.map((p) => p.sigil))].map(sigilName).join(', ');
      this.body.append(h('p', { class: 'path-none', text: t('path.none', { list }) }));
      return;
    }
    const tabs = h('div', { class: 'tabs', role: 'tablist' }, ...this.options.map((id, i) => {
      const b = navButton([sigilIcon(id), sigilName(id)], () => {
        this.show(i);
        this.root.querySelector<HTMLElement>('.tab.active')?.focus({ preventScroll: true });
      }, `tab${i === this.sigil ? ' active' : ''}`, { role: 'tab', 'aria-selected': String(i === this.sigil), 'data-sigil': id });
      return b;
    }));
    this.body.append(tabs, h('div', { class: 'choice-row' }, ...pathsOf(this.options[this.sigil]).map((p, i) => this.card(p, i === 0))));
  }

  private card(p: SigilPath, first: boolean): HTMLElement {
    const el = h('button', { class: `choice-card path-card ${rarityClass(getSigil(p.sigil).rarity)}`, type: 'button', 'data-nav': true, 'data-choice': p.id, 'data-autofocus': first ? true : undefined },
      h('span', { class: 'card-art' }, pathDiagram(p.id)),
      h('span', { class: 'name', text: pathName(p.id) }),
      h('p', { class: 'desc', text: pathDesc(p.id) }),
      h('span', { class: 'meta' }, ...changes(p).map((c) => h('span', { text: c }))),
    );
    el.addEventListener('click', () => this.take(p.id));
    return el;
  }
}

/** The numbers of the tooltip that this path moves: "Damage 9 → 6.5". */
export function changes(p: SigilPath): string[] {
  const a = getSigil(p.sigil);
  const b = onPath(p);
  const n = (x: number): string => String(Math.round(x * 100) / 100);
  const rows: Array<[StringKey, number, number]> = [['stat.damage', a.stats!.damage, b.stats!.damage], ['stat.mana', a.mana, b.mana]];
  return rows.filter(([, x, y]) => x !== y).map(([what, from, to]) => t('path.change', { what: t(what), from: n(from), to: n(to) }));
}
