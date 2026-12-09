import { recipesUsing, type FusionRecipe } from '../data/fusions';
import { getSigil } from '../data/sigils';
import type { RunState } from '../sim/run';
import type { Screen } from './dom';
import { h, navButton } from './dom';
import { t, type StringKey } from './i18n';
import { icon, sigilIcon } from './icons';
import { rarityClass, sigilChip, sigilDesc, sigilName, sigilTint } from './widgets';

/**
 * Fusion Loom screen (docs/specs/CONTENT_EXPANSION.md §3.4). Lists every recipe the player can fuse now,
 * with its price (or the catalyst that pays it), then "threads to follow": recipes that use a held sigil
 * but miss the other half. A partner or result the player has never discovered shows as "???".
 * The screen only sends `fuse(a, b)`; the RoomDirector applies the rule and the price.
 */
export class FusionScreen implements Screen {
  readonly root: HTMLElement;
  onBack: () => void;

  constructor(run: RunState, price: number, discovered: (id: string) => boolean, fuse: (a: string, b: string) => void, leave: () => void) {
    this.onBack = leave;
    const free = run.fusionCatalysts > 0;
    const affordable = free || run.gold >= price;
    const ready = run.fusionOptions();
    const owned = new Set(run.ownedSigils());
    const known = (id: string): boolean => owned.has(id) || discovered(id);

    const readyCards = ready.map((r, i) => this.readyCard(r, i === 0, affordable, price, fuse));
    const hints = new Map<string, FusionRecipe>();
    for (const id of owned) for (const r of recipesUsing(id)) if (!ready.includes(r)) hints.set(r.result, r);

    this.root = h('div', { class: 'fusion-screen dim' },
      h('div', { class: 'panel fusion-panel', role: 'dialog', 'aria-label': t('fusion.title') },
        h('div', { class: 'row' }, icon('fusion', 'icon lg'), h('h2', { class: 'title-l', text: t('fusion.title') })),
        h('p', { class: 'small muted', text: t('fusion.sub') }),
        h('div', { class: 'row fusion-wallet' },
          h('span', { class: free ? 'good' : '', text: free ? t('fusion.free') : t('fusion.price', { price }) }),
          h('span', { class: 'muted', text: t('fusion.gold', { n: run.gold }) }),
          h('span', { class: 'muted', text: t('fusion.catalysts', { n: run.fusionCatalysts }) }),
        ),
        h('div', { class: 'section-title', text: t('fusion.ready') }),
        readyCards.length ? h('div', { class: 'fusion-row' }, ...readyCards) : h('p', { class: 'muted', text: t('fusion.none') }),
        h('div', { class: 'section-title', text: t('fusion.hints') }),
        hints.size
          ? h('div', { class: 'fusion-hints' }, ...[...hints.values()].map((r) => this.hintRow(r, owned, known)))
          : h('p', { class: 'small muted', text: t('fusion.noHints') }),
        h('div', { class: 'row end' }, navButton(t('common.leaveForLater'), leave, 'btn ghost', readyCards.length ? {} : { 'data-autofocus': true })),
      ),
    );
  }

  private readyCard(r: FusionRecipe, first: boolean, affordable: boolean, price: number, fuse: (a: string, b: string) => void): HTMLElement {
    const s = getSigil(r.result);
    const ic = sigilIcon(r.result, 'icon xl');
    const tint = sigilTint(s);
    if (tint) ic.style.color = tint;
    const card = h('button', {
      class: `choice-card fusion-card ${rarityClass(s.rarity)}${affordable ? '' : ' unaffordable'}`, type: 'button', 'data-nav': true,
      'data-fusion': r.result, 'aria-disabled': affordable ? undefined : 'true', 'data-autofocus': first ? true : undefined,
    },
      h('div', { class: 'row fusion-inputs' }, sigilChip(r.a, 'sigil-chip'), h('span', { class: 'muted', text: '+' }), sigilChip(r.b, 'sigil-chip')),
      ic,
      h('span', { class: 'name', text: sigilName(r.result) }),
      h('span', { class: `rlabel rl-${s.rarity}`, text: t(`rarity.${s.rarity}` as StringKey) }),
      h('p', { class: 'desc', text: sigilDesc(r.result) }),
      h('span', { class: 'meta', text: affordable ? t('fusion.fuse') : t('fusion.cantAfford', { price }) }),
    );
    card.addEventListener('click', () => fuse(r.a, r.b));
    return card;
  }

  private hintRow(r: FusionRecipe, owned: Set<string>, known: (id: string) => boolean): HTMLElement {
    const part = (id: string): HTMLElement =>
      known(id) ? sigilChip(id, `sigil-chip${owned.has(id) ? '' : ' missing'}`) : h('span', { class: 'sigil-chip unknown rframe', text: t('fusion.unknown') });
    const result = known(r.result)
      ? h('span', { class: 'small', text: sigilName(r.result) })
      : h('span', { class: 'small muted', text: t('fusion.unknown') });
    return h('div', { class: 'row fusion-hint', tabindex: 0, 'data-nav': true, 'data-hint': r.result },
      part(r.a), h('span', { class: 'muted', text: '+' }), part(r.b), h('span', { class: 'muted', text: '→' }), result);
  }
}
