import { CHARACTER_BY_ID } from '../data/characters';
import { RELICS } from '../data/relics';
import { SIGILS } from '../data/sigils';
import type { UiNav } from '../input/input';
import { ACHIEVEMENTS, buyNode, CONSTELLATION, NODE_BY_ID, nodeState, type ConstellationNode } from '../meta/progression';
import { clear, focusFirst, h, navButton, setTip, type Screen } from './dom';
import { contentDescription, contentName, formatNumber, formatTime, t, type StringKey } from './i18n';
import { addArt } from './art';
import { icon, sigilIcon } from './icons';
import type { UiContext } from './context';
import { seamTargetName } from './hearthText';
import { rarityClass, relicGlyph, relicName, relicTip, sigilName, sigilTint, sigilTip } from './widgets';

/** Sanctum: the Weaver's Constellation (skill tree), collection codex, achievements and run history. */
export type SanctumTab = 'constellation' | 'collection' | 'achievements' | 'history';
const ORDER: SanctumTab[] = ['constellation', 'collection', 'achievements', 'history'];

/** The sign of each star that gives a trait; a star that gives a sigil wears the sigil's own. */
export const NODE_SIGN: Readonly<Record<string, string>> = {
  'node.kindled': 'kindled', 'node.flow': 'flow', 'node.edge': 'crit', 'node.vigor': 'heart', 'node.fleet': 'velocity', 'node.gilded': 'purse', 'node.dash': 'stride', 'node.second': 'again',
};

export class SanctumScreen implements Screen {
  readonly root: HTMLElement;
  private readonly tabs = h('div', { class: 'tabs', role: 'tablist' });
  private readonly body = h('div', { class: 'sanctum-body' });
  private readonly balance = h('span', { class: 'echo-total', style: { fontSize: 'var(--fs-h3)' } });
  private selected: ConstellationNode = CONSTELLATION[0];

  /** `leave` closes the screen; the Hearth passes its own, which also hands the controls back. */
  constructor(private readonly ctx: UiContext, private tab: SanctumTab, private readonly leave: () => void = () => { ctx.stack.pop(); }) {
    this.root = h('div', { class: 'sanctum-screen dim' },
      h('div', { class: 'panel sanctum-panel', role: 'dialog' },
        h('div', { class: 'row' }, h('h2', { class: 'title-l', text: t('sanctum.title') }), h('div', { class: 'spacer' }), this.balance, navButton(t('common.close'), () => this.leave(), 'btn ghost')),
        this.tabs,
        this.body,
      ),
    );
    this.render();
  }

  onBack(): void {
    this.leave();
  }

  onNav(nav: UiNav): boolean {
    if (nav === 'tabPrev' || nav === 'tabNext') {
      const i = ORDER.indexOf(this.tab);
      this.tab = ORDER[(i + (nav === 'tabNext' ? 1 : ORDER.length - 1)) % ORDER.length];
      this.render();
      focusFirst(this.body);
      return true;
    }
    return false;
  }

  private render(focusSel?: string): void {
    clear(this.balance);
    this.balance.append(icon('echoes'), t('sanctum.balance', { n: formatNumber(this.ctx.profile.echoes) }));
    clear(this.tabs);
    const names: Record<SanctumTab, StringKey> = { constellation: 'sanctum.tabConstellation', collection: 'sanctum.tabCollection', achievements: 'sanctum.tabAchievements', history: 'sanctum.tabHistory' };
    for (const id of ORDER) this.tabs.append(navButton(t(names[id]), () => { this.tab = id; this.render(); this.tabs.querySelector<HTMLElement>('.tab.active')?.focus({ preventScroll: true }); }, `tab${this.tab === id ? ' active' : ''}`, { role: 'tab', 'aria-selected': String(this.tab === id) }));
    clear(this.body);
    if (this.tab === 'constellation') this.renderConstellation();
    else if (this.tab === 'collection') this.renderCollection();
    else if (this.tab === 'achievements') this.renderAchievements();
    else this.renderHistory();
    if (focusSel) this.body.querySelector<HTMLElement>(focusSel)?.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- constellation
  private renderConstellation(): void {
    const p = this.ctx.profile;
    const sky = h('div', { class: 'sky' });
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('class', 'links');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    for (const n of CONSTELLATION) {
      for (const r of n.requires) {
        const o = NODE_BY_ID.get(r)!;
        const line = document.createElementNS(svgNs, 'line');
        line.setAttribute('x1', String(o.x)); line.setAttribute('y1', String(o.y));
        line.setAttribute('x2', String(n.x)); line.setAttribute('y2', String(n.y));
        line.setAttribute('vector-effect', 'non-scaling-stroke');
        if (p.constellation.includes(n.id) && p.constellation.includes(r)) line.setAttribute('class', 'lit');
        svg.appendChild(line);
      }
    }
    sky.append(svg);
    for (const n of CONSTELLATION) {
      const state = nodeState(p, n);
      const star = h('button', { class: `star ${state}`, type: 'button', 'data-nav': true, 'data-node': n.id, style: { left: `${n.x}%`, top: `${n.y}%` }, 'data-autofocus': n === this.selected ? true : undefined },
        h('span', { class: 'star-disc', 'aria-hidden': 'true' }, n.unlockSigils ? sigilIcon(n.unlockSigils[0]) : icon(NODE_SIGN[n.id]), state === 'available' ? null : h('i', null, icon(state === 'locked' ? 'lock' : 'check'))),
        h('span', { class: 'star-name', text: contentName(n.id, n.name) }));
      star.addEventListener('focus', () => { this.selected = n; this.renderDetail(detail); });
      star.addEventListener('click', () => this.buy(n));
      sky.append(star);
    }
    const detail = h('div', { class: 'node-detail' });
    this.renderDetail(detail);
    this.body.append(h('div', { class: 'constellation' }, sky, detail));
  }

  private renderDetail(el: HTMLElement): void {
    const p = this.ctx.profile;
    const n = this.selected;
    const state = nodeState(p, n);
    clear(el);
    el.append(
      h('h3', { class: 'title-m', text: contentName(n.id, n.name) }),
      h('span', { class: 'small', style: { color: state === 'owned' ? 'var(--gold)' : state === 'available' ? 'var(--accent)' : 'var(--faint)' }, text: state === 'owned' ? t('common.owned') : state === 'locked' ? t('common.locked') : `${t('common.cost')}: ${n.cost}` }),
      h('p', { class: 'muted', text: contentDescription(n.id, n.description) }),
    );
    if (n.unlockSigils?.length) el.append(h('p', { class: 'small muted', text: t('sanctum.unlocksSigils', { list: n.unlockSigils.map((id) => sigilName(id)).join(', ') }) }));
    if (state === 'available') {
      const btn = navButton([icon('echoes'), t('sanctum.buy', { cost: n.cost })], () => this.buy(n), 'btn primary', { id: 'btn-buy-node' });
      if (p.echoes < n.cost) { btn.disabled = true; el.append(btn, h('p', { class: 'small', style: { color: 'var(--danger)' }, text: t('sanctum.needEchoes') })); }
      else el.append(btn);
    } else if (state === 'locked') el.append(h('p', { class: 'small faint', text: t('sanctum.needPrereq') }));
  }

  private buy(n: ConstellationNode): void {
    if (buyNode(this.ctx.profile, n.id)) {
      this.ctx.sound('confirm');
      this.ctx.saveProfile();
      this.render(`[data-node="${n.id}"]`);
    } else this.ctx.sound('error');
  }

  // ---------------------------------------------------------------- collection
  private renderCollection(): void {
    const p = this.ctx.profile;
    const sigils = h('div', { class: 'collection-grid' });
    for (const s of SIGILS) {
      const found = p.discoveredSigils.includes(s.id);
      const el = h('div', { class: `coll-item ${found ? rarityClass(s.rarity) : 'rframe silhouette'}${s.fusion ? ' fusion' : ''}`, tabindex: 0, 'data-nav': true, 'data-sigil': s.id, 'aria-label': found ? sigilName(s.id) : t('sanctum.undiscovered') });
      if (s.fusion && !found) {
        // An undiscovered fusion keeps its recipe and shape secret: "???" until it is made once.
        el.append(h('span', { text: '???' }));
      } else {
        const ic = sigilIcon(s.id);
        const tint = sigilTint(s);
        if (found && tint) ic.style.color = tint;
        el.append(ic);
        if (found) addArt(el, s.id);
      }
      setTip(el, () => (found ? sigilTip(s.id) : t('sanctum.undiscovered')));
      sigils.append(el);
    }
    const relics = h('div', { class: 'collection-grid' });
    for (const r of RELICS) {
      const found = p.discoveredRelics.includes(r.id);
      const el = h('div', { class: `coll-item ${found ? rarityClass(r.rarity) : 'rframe silhouette'}`, tabindex: 0, 'data-nav': true, 'aria-label': found ? relicName(r.id) : t('sanctum.undiscovered') },
        found ? relicGlyph(r.id) : h('span', { text: '?' }));
      if (found) addArt(el, r.id);
      setTip(el, () => (found ? relicTip(r.id) : t('sanctum.undiscovered')));
      relics.append(el);
    }
    const nSig = SIGILS.filter((s) => p.discoveredSigils.includes(s.id)).length;
    const nRel = RELICS.filter((r) => p.discoveredRelics.includes(r.id)).length;
    this.body.append(
      h('div', { class: 'row' }, h('div', { class: 'section-title', text: t('sanctum.sigils') }), h('span', { class: 'small muted', text: t('sanctum.discovered', { n: nSig, total: SIGILS.length }) })),
      sigils,
      h('div', { class: 'row' }, h('div', { class: 'section-title', text: t('sanctum.relics') }), h('span', { class: 'small muted', text: t('sanctum.discovered', { n: nRel, total: RELICS.length }) })),
      relics,
    );
  }

  // ---------------------------------------------------------------- achievements
  private renderAchievements(): void {
    const p = this.ctx.profile;
    const grid = h('div', { class: 'ach-grid' });
    for (const a of ACHIEVEMENTS) {
      const done = p.achievements.includes(a.id);
      grid.append(h('div', { class: `ach-card${done ? ' done' : ''}`, tabindex: 0, 'data-nav': true },
        icon(done ? 'star' : 'lock'),
        h('div', { class: 'col', style: { gap: 'var(--sp-0)' } },
          h('b', { text: contentName(a.id, a.name) }),
          h('span', { class: 'small muted', text: contentDescription(a.id, a.description) }),
          ...(a.echoes ? [h('span', { class: 'small', style: { color: 'var(--accent)' }, text: t('sanctum.achievementReward', { n: a.echoes }) })] : []),
        ),
      ));
    }
    this.body.append(grid);
  }

  // ---------------------------------------------------------------- history
  private renderHistory(): void {
    const list = this.ctx.profile.history.slice().reverse();
    if (list.length === 0) { this.body.append(h('p', { class: 'muted', text: t('sanctum.noHistory') })); return; }
    for (const r of list) {
      this.body.append(h('div', { class: 'history-row', tabindex: 0, 'data-nav': true, text: t('sanctum.historyRow', {
        char: contentName(r.character, CHARACTER_BY_ID.get(r.character)?.name ?? r.character),
        result: `${r.biome ? `${seamTargetName(r.biome)} · ` : ''}${!r.victory ? t('result.defeat') : t(r.biome ? 'result.cleared' : 'result.victory')}`,
        time: formatTime(r.time), rooms: r.rooms, kills: r.kills, echoes: r.echoes,
      }) }));
    }
  }
}
