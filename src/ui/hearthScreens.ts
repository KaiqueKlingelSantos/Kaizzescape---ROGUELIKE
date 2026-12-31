import type { Profile } from '../save/save';
import { BIOME_BY_ID } from '../data/biomes';
import { CHARACTER_BY_ID } from '../data/characters';
import { ENEMY_BY_ID } from '../data/enemies';
import { EXPEDITION, HEARTH_UPGRADES, SEAM_BY_BIOME, SEAMS, TRAVERSAL, type HearthUpgrade, type HearthVendor } from '../data/hearth';
import { buyUpgrade, expeditionKit, seamState, traversalKit, traversalOpen, upgradeCost, upgradeLevel, upgradePreview, type SeamState } from '../meta/hearth';
import { canRetrace } from '../meta/seeds';
import type { RunKit } from '../sim/run';
import type { UiContext } from './context';
import type { UiNav } from '../input/input';
import { clear, focusFirst, h, navButton, type Screen } from './dom';
import { seamTargetName, upgradeLabel, upgradeValueText } from './hearthText';
import { contentDescription, contentName, formatNumber, formatTime, t, type StringKey } from './i18n';
import { keeperLines, keeperThanks } from '../narrative/voices';
import { keyArt } from './art';
import { spoken } from './voice';
import { icon } from './icons';
import { sigilChip } from './widgets';
import { ArsenalPanel } from './arsenalScreen';

/**
 * The Weavers' Hearth screens (spec `docs/specs/HUB_AND_PROGRESSION.md` §4, steps H4 and H5): the Forge and the
 * Peddler share one vendor screen, and every seam opens the expedition screen. The rules live in `meta/hearth.ts`;
 * these screens show them and send the choice back.
 */

function heroName(id: string): string {
  return contentName(id, CHARACTER_BY_ID.get(id)?.name ?? id);
}

function echoBalance(n: number): HTMLElement {
  return h('span', { class: 'hearth-balance', 'aria-live': 'polite' }, icon('echoes'), ` ${formatNumber(n)}`);
}

// ------------------------------------------------------------------ Forge and Peddler
/** Buys permanent upgrades with Echoes: each card shows the exact value before and after, and saves at once. */
export class VendorScreen implements Screen {
  readonly root: HTMLElement;
  private readonly list = h('div', { class: 'vendor-list' });
  private readonly balance = h('div');
  private readonly says = h('p', { class: 'keeper-says', 'aria-live': 'polite' });
  private sold = 0;
  private readonly tabs = h('div', { class: 'tabs', role: 'tablist' });
  private readonly panel: HTMLElement;
  private arsenal: ArsenalPanel | null = null;

  constructor(private readonly ctx: UiContext, private readonly vendor: HearthVendor, private readonly heroId: string, private readonly leave: () => void, private tab: 'upgrades' | 'arsenal' = 'upgrades', visit = 0) {
    const forge = vendor === 'forge';
    const title = t(forge ? 'hearth.forgeTitle' : 'hearth.peddlerTitle');
    this.root = h('div', { class: 'center dim' },
      this.panel = h('div', { class: 'panel hearth-panel', role: 'dialog', 'aria-label': title },
        h('div', { class: 'row hearth-head' },
          h('img', { class: 'keeper-face', src: `./portraits/${forge ? 'garrow' : 'sel'}.png`, alt: '' }),
          h('div', null, h('h2', { class: 'title-l', text: title }), h('p', { class: 'small muted', text: t(forge ? 'hearth.forgeLine' : 'hearth.peddlerLine') }), this.says),
          h('div', { class: 'spacer' }), forge ? this.tabs : null, this.balance,
        ),
        this.list,
        h('div', { class: 'row end' }, navButton(t('common.close'), leave, 'btn ghost')),
      ),
    );
    const lines = keeperLines(vendor, ctx.profile, heroId);
    this.says.textContent = spoken(lines[visit % lines.length]);
    this.render();
  }

  onBack(): void {
    if (this.tab === 'arsenal' && this.arsenal?.back()) return;
    this.leave();
  }

  onNav(nav: UiNav): boolean {
    if (this.vendor !== 'forge' || (nav !== 'tabPrev' && nav !== 'tabNext')) return false;
    this.show(this.tab === 'arsenal' ? 'upgrades' : 'arsenal');
    focusFirst(this.root);
    return true;
  }

  private show(tab: 'upgrades' | 'arsenal'): void {
    this.tab = tab;
    this.ctx.sound('hover');
    this.render();
  }

  private render(focusId?: string): void {
    clear(this.balance);
    this.balance.append(echoBalance(this.ctx.profile.echoes));
    clear(this.list);
    clear(this.tabs);
    for (const id of ['upgrades', 'arsenal'] as const) this.tabs.append(navButton(t(id === 'arsenal' ? 'arsenal.tab' : 'arsenal.upgrades'), () => { this.show(id); this.tabs.querySelector<HTMLElement>('.active')?.focus(); }, `tab${this.tab === id ? ' active' : ''}`, { role: 'tab', 'aria-selected': String(this.tab === id), 'data-tab': id }));
    this.panel.classList.toggle('wide', this.tab === 'arsenal');
    this.list.classList.toggle('open', this.tab === 'arsenal');
    if (this.vendor === 'forge') this.list.append(h('p', { class: 'small muted vendor-hero', text: t(this.tab === 'arsenal' ? 'arsenal.for' : 'hearth.forHero', { hero: heroName(this.heroId) }) }));
    if (this.tab === 'arsenal') {
      this.arsenal ??= new ArsenalPanel(this.ctx, this.heroId);
      this.list.append(this.arsenal.root);
      return;
    }
    const items = HEARTH_UPGRADES.filter((u) => u.vendor === this.vendor);
    items.forEach((u, i) => this.list.append(this.card(u, i === 0)));
    if (focusId) this.list.querySelector<HTMLElement>(`[data-upgrade="${focusId}"]`)?.focus({ preventScroll: true });
  }

  private card(up: HearthUpgrade, first: boolean): HTMLElement {
    const p = this.ctx.profile;
    const level = upgradeLevel(p, up.id);
    const cost = upgradeCost(p, up.id);
    const { before, after } = upgradePreview(p, up.id, this.heroId);
    const affordable = cost !== null && p.echoes >= cost;
    const inert = after !== null && after === before;
    const pips = h('span', { class: 'level-pips', 'aria-hidden': 'true' }, ...up.costs.map((_, i) => h('i', { class: i < level ? 'on' : '' })));
    const status = cost === null
      ? h('span', { class: 'upgrade-cost good' }, icon('check'), ` ${t('hearth.maxed')}`)
      : affordable
        ? h('span', { class: 'upgrade-cost' }, icon('echoes'), ` ${t('hearth.buy', { cost })}`)
        : h('span', { class: 'upgrade-cost short' }, icon('lock'), ` ${cost} · ${t('hearth.needMore', { n: cost - p.echoes })}`);
    const card = h('button', {
      class: `upgrade-card${cost === null ? ' maxed' : affordable ? '' : ' unaffordable'}`, type: 'button', 'data-nav': true, 'data-upgrade': up.id,
      'data-level': level, 'data-autofocus': first ? true : undefined, 'aria-disabled': affordable ? undefined : 'true',
    },
      h('span', { class: 'upgrade-sign', 'aria-hidden': 'true' }, icon(up.id)),
      h('span', { class: 'upgrade-name', text: contentName(up.id, up.name) }),
      h('span', { class: 'upgrade-level small muted' }, pips, ` ${t('hearth.level', { n: level, max: up.costs.length })}`),
      h('span', { class: 'upgrade-desc small', text: contentDescription(up.id, up.description) }),
      h('span', { class: 'upgrade-value' },
        h('span', { class: 'muted', text: `${upgradeLabel(up)} ` }), h('b', { text: upgradeValueText(up, before) }),
        after === null ? null : h('span', { class: 'muted', text: ' → ' }), after === null ? null : h('b', { class: inert ? '' : 'good', text: upgradeValueText(up, after) }),
      ),
      inert ? h('span', { class: 'upgrade-note small' }, icon('warning'), ` ${t('hearth.noEffect', { hero: heroName(this.heroId) })}`) : null,
      up.traversal ? null : h('span', { class: 'upgrade-note small muted', text: t('hearth.expeditionsOnly') }),
      status,
    );
    card.addEventListener('click', () => this.buy(up));
    return card;
  }

  private buy(up: HearthUpgrade): void {
    if (!buyUpgrade(this.ctx.profile, up.id)) {
      this.ctx.sound('error');
      return;
    }
    this.ctx.sound('confirm');
    this.ctx.saveProfile();
    this.says.textContent = spoken(keeperThanks(this.vendor, this.sold++));
    this.render(up.id);
  }
}

// ------------------------------------------------------------------ seams
/** Every state has an icon and a label: never color alone. */
const STATE_ICON: Record<SeamState, string> = { sealed: 'lock', new: 'star', open: 'door', cleared: 'check' };

/** What waits behind a seam and what the player starts with; confirming begins the expedition (or the Traversal). */
export class SeamScreen implements Screen {
  readonly root: HTMLElement;

  constructor(ctx: UiContext, target: string, heroId: string, enter: () => void, private readonly leave: () => void, read?: () => void, retrace?: () => void) {
    const p = ctx.profile;
    const traversal = target === TRAVERSAL.id;
    const state: SeamState = traversal ? (!traversalOpen(p) ? 'sealed' : p.wins > 0 ? 'cleared' : 'open') : seamState(p, target);
    const sealed = state === 'sealed';
    const requires = traversal ? TRAVERSAL.requires : SEAM_BY_BIOME.get(target)?.requires;
    const name = seamTargetName(target);
    const hero = CHARACTER_BY_ID.get(heroId)!;
    const facts = h('dl', { class: 'seam-facts' });
    const fact = (key: StringKey, value: string | HTMLElement) => facts.append(h('dt', { text: t(key) }), h('dd', null, value));
    if (traversal) {
      if (p.bestTime > 0) fact('seam.best', formatTime(p.bestTime));
    } else {
      const seam = SEAM_BY_BIOME.get(target)!;
      const cleared = state === 'cleared';
      const boss = ENEMY_BY_ID.get(BIOME_BY_ID.get(target)?.bossId ?? '');
      fact('seam.depth', t('seam.depthValue', { n: seam.tier + 1, total: SEAMS.length }));
      fact('seam.boss', boss && (cleared || p.chronicles.read.includes(target)) ? contentName(boss.id, boss.name) : t('seam.bossUnknown'));
      if (p.biomeBest[target] !== undefined) fact('seam.best', formatTime(p.biomeBest[target]));
      fact('seam.reward', cleared ? t('seam.rewardPaid') : t('seam.rewardValue', { n: seam.firstClearEchoes }));
      if (seam.tier > 0) fact('seam.clearBonus', t('seam.rewardValue', { n: EXPEDITION.clearPerTier * seam.tier }));
    }
    fact('seam.kit', kitText(traversal ? traversalKit(p) : expeditionKit(p, target)));
    this.root = h('div', { class: 'seam-screen' },
      keyArt(traversal ? 'biome.hearth' : target, sealed ? 'sealed' : 'open'),
      sealed ? h('div', { class: 'seam-seal', 'aria-hidden': 'true' }, icon('lock')) : null,
      h('div', { class: 'panel hearth-panel seam-panel', role: 'dialog', 'aria-label': name },
        h('div', { class: 'row hearth-head' },
          h('h2', { class: 'title-l', text: name }), h('div', { class: 'spacer' }),
          h('span', { class: `seam-state ${state}`, 'data-seam-state': state }, icon(STATE_ICON[state]), ` ${t(`seam.state.${state}` as StringKey)}`),
        ),
        sealed && requires ? h('p', { class: 'char-lockbox', text: t('seam.condition', { biome: seamTargetName(requires) }) }) : null,
        traversal ? h('p', { class: 'muted', text: t('seam.traversalText') }) : null,
        facts,
        h('div', { class: 'seam-hero' },
          h('span', { class: 'small muted', text: t('seam.hero') }), h('b', { text: heroName(heroId) }),
          h('div', { class: 'chip-row' }, ...hero.startLoom.filter((x): x is string => !!x).map((id) => sigilChip(id, 'mini-sigil', 'div', { tabindex: -1 }))),
        ),
        h('div', { class: 'row end' },
          navButton(t('common.back'), leave, 'btn ghost', sealed ? { 'data-autofocus': true } : {}),
          retrace && canRetrace(p, target) ? navButton(t('seam.seed'), retrace, 'btn', { id: 'btn-seam-seed' }) : null,
          read ? navButton(t('book.readAgain'), read, 'btn', { id: 'btn-read-chronicle' }) : null,
          sealed ? null : navButton(t(traversal ? 'seam.enterTraversal' : 'seam.enter'), enter, 'btn primary big', { id: 'btn-enter-seam', 'data-autofocus': true }),
        ),
      ),
    );
  }

  onBack(): void {
    this.leave();
  }
}

/** What an expedition through this seam starts with, for the chronicle's last page. */
export const seamKitText = (p: Profile, target: string): string => t('seam.kitLine', { kit: kitText(expeditionKit(p, target)) });

function kitText(kit: RunKit): string {
  const parts: string[] = [];
  if (kit.sigilChoices) parts.push(t('seam.kit.sigils', { n: kit.sigilChoices }));
  if (kit.relicChoices) parts.push(t('seam.kit.relics', { n: kit.relicChoices }));
  if (kit.gold) parts.push(t('seam.kit.gold', { n: kit.gold }));
  if (kit.catalysts) parts.push(t('seam.kit.catalysts', { n: kit.catalysts }));
  return parts.length ? parts.join(' · ') : t('seam.kit.nothing');
}
