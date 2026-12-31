import { getRelic, RELIC_SET_BY_ID } from '../data/relics';
import { getSigil } from '../data/sigils';
import { getSynergy } from '../data/synergies';
import { joinedLoom, joinLoom, type LoomJoin } from '../magic/insight';
import type { RunState } from '../sim/run';
import type { Interactable } from '../sim/types';
import { h } from './dom';
import { contentName, t, type StringKey } from './i18n';
import { icon } from './icons';
import { rarityClass, relicCardArt, relicDesc, relicName, setBonusText, setName, sigilCardArt, sigilChip, sigilDesc, sigilName } from './widgets';

/**
 * What is on offer, said the same way everywhere it is offered: the reward cards and the Peddler's counter. A price is
 * a decision only when the effect is on the table (UX-3), and a sigil is judged against the Loom it would join (UX-5).
 */
export interface OfferNotes {
  /** Copies already held, in the Loom or the bag. */
  owned: number;
  /** Synergy the sigil would weave into the Loom as it stands, with one move. */
  synergy: string | null;
}

const loomOf = (run: RunState) => run.loom.map((s) => (s ? run.sigilDef(s) : null));

export function offerJoin(run: RunState, sigil: string): LoomJoin | null {
  return joinLoom(loomOf(run), run.sigilDef(sigil), (slot) => run.slotLocked(slot));
}

export function offerNotes(run: RunState, sigil: string): OfferNotes {
  const owned = run.loom.filter((s) => s === sigil).length + run.bag.filter((s) => s === sigil).length;
  return { owned, synergy: offerJoin(run, sigil)?.synergies[0] ?? null };
}

/** Where the sigil would go to weave what its card promises, or an empty text when it promises nothing. */
export function joinText(run: RunState, sigil: string): string {
  const j = offerJoin(run, sigil);
  if (!j) return '';
  const slot = j.slot + 1;
  if (j.how === 'empty') return t('offer.join.empty', { slot });
  return t(j.how === 'before' ? 'offer.join.before' : 'offer.join.instead', { slot, other: sigilName(j.other!) });
}

function noteLines(run: RunState | null, sigil: string): HTMLElement[] {
  if (!run) return [];
  const n = offerNotes(run, sigil);
  return [
    ...(offerJoin(run, sigil)?.synergies ?? []).map((id) => h('span', { class: 'offer-note weaves' }, icon('star'), t('offer.synergy', { name: contentName(id, getSynergy(id).name) }))),
    ...(n.owned ? [h('span', { class: 'offer-note' }, icon('check'), t('offer.owned', { n: n.owned }))] : []),
  ];
}

/**
 * The Loom the cards are judged against, under them: as it is, or with the sigil in focus on the peg where it would
 * weave. Nothing moves until the player moves it; the line below says which of the two is being shown.
 */
export class OfferLoom {
  private readonly pegs = h('div', { class: 'offer-pegs', 'aria-hidden': 'true' });
  private readonly line = h('p', { class: 'offer-where', 'aria-live': 'polite' });
  readonly root = h('div', { class: 'offer-loom' }, this.pegs, this.line);

  constructor(private readonly run: RunState) {
    this.show(null);
  }

  show(sigil: string | null): void {
    const join = sigil ? offerJoin(this.run, sigil) : null;
    const loom = join ? joinedLoom(loomOf(this.run), this.run.sigilDef(sigil!), join) : loomOf(this.run);
    this.pegs.replaceChildren(...loom.map((s, i) => (s
      ? sigilChip(s.id, `mini-sigil${join?.slot === i ? ' joins' : ''}`, 'div', { tabindex: -1 })
      : h('div', { class: 'mini-sigil peg-empty' }))));
    this.line.textContent = join ? t('offer.loomWith', { name: sigilName(sigil!), where: joinText(this.run, sigil!) }) : t('offer.loom');
  }
}

/** Pieces of a set the hero would hold with this one. */
function setPieces(run: RunState, set: string, id: string): number {
  return RELIC_SET_BY_ID.get(set)!.pieces.filter((p) => p === id || run.relics.includes(p)).length;
}

export function relicOffer(id: string, run: RunState | null = null): HTMLElement[] {
  const r = getRelic(id);
  const pieces = r.set && run ? setPieces(run, r.set, id) : 0;
  return [
    relicCardArt(id),
    h('span', { class: 'name', text: relicName(id) }),
    h('span', { class: `rlabel rl-${r.rarity}`, text: t(`rarity.${r.rarity}` as StringKey) }),
    ...(r.category === 'cursed' ? [h('span', { class: 'small cursed-tag', text: t('relic.cursed') })] : r.set ? [h('span', { class: 'small muted', text: pieces ? t('relic.set', { name: setName(r.set), n: pieces }) : setName(r.set) })] : []),
    h('p', { class: 'desc', text: relicDesc(id) }),
    ...(r.set && pieces > 1 ? [h('span', { class: 'offer-note weaves' }, icon('star'), t(pieces === 3 ? 'relic.setBonus3' : 'relic.setBonus2', { text: setBonusText(r.set, pieces as 2 | 3) }))] : []),
  ];
}

export function sigilOffer(id: string, run: RunState | null): HTMLElement[] {
  const s = getSigil(id);
  return [
    sigilCardArt(id),
    h('span', { class: 'name', text: sigilName(id) }),
    h('span', { class: `rlabel rl-${s.rarity}`, text: t(`rarity.${s.rarity}` as StringKey) }),
    h('span', { class: 'small muted', text: t(`kind.${s.kind}` as StringKey) }),
    h('p', { class: 'desc', text: sigilDesc(id) }),
    ...noteLines(run, id),
    h('span', { class: 'meta', text: `${t('stat.mana')} ${s.mana}${s.stats?.damage ? ` · ${t('stat.damage')} ${s.stats.damage}` : ''}` }),
  ];
}

/** The card the HUD shows beside the Peddler's goods, or null when the thing has nothing to explain. */
export function shopCard(it: Interactable, run: RunState): HTMLElement | null {
  if (!it.itemId || (it.kind !== 'shopSigil' && it.kind !== 'shopRelic')) return null;
  const relic = it.kind === 'shopRelic';
  const rarity = relic ? getRelic(it.itemId).rarity : getSigil(it.itemId).rarity;
  return h('div', { class: `choice-card shop-card ${rarityClass(rarity)}`, 'data-offer': it.itemId },
    ...(relic ? relicOffer(it.itemId, run) : sigilOffer(it.itemId, run)),
    ...(!relic && offerJoin(run, it.itemId) ? [h('span', { class: 'offer-where', text: joinText(run, it.itemId) })] : []),
    h('span', { class: `offer-price${run.gold < it.price ? ' cant' : ''}` }, icon('gold'), `${it.price}`),
  );
}
