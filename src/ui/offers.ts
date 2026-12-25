import { getRelic } from '../data/relics';
import { getSigil } from '../data/sigils';
import { getSynergy } from '../data/synergies';
import { synergiesWithinReach } from '../magic/insight';
import type { RunState } from '../sim/run';
import type { Interactable } from '../sim/types';
import { h } from './dom';
import { contentName, t, type StringKey } from './i18n';
import { icon } from './icons';
import { rarityClass, relicCardArt, relicDesc, relicName, setName, sigilCardArt, sigilDesc, sigilName } from './widgets';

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

export function offerNotes(run: RunState, sigil: string): OfferNotes {
  const owned = run.loom.filter((s) => s === sigil).length + run.bag.filter((s) => s === sigil).length;
  const loom = run.loom.map((s) => (s ? run.sigilDef(s) : null));
  const reach = synergiesWithinReach(loom, [sigil], (id) => run.sigilDef(id), 1, (slot) => run.slotLocked(slot));
  return { owned, synergy: reach[0]?.synergy ?? null };
}

function noteLines(run: RunState | null, sigil: string): HTMLElement[] {
  if (!run) return [];
  const n = offerNotes(run, sigil);
  return [
    ...(n.synergy ? [h('span', { class: 'offer-note weaves' }, icon('star'), t('offer.synergy', { name: contentName(n.synergy, getSynergy(n.synergy).name) }))] : []),
    ...(n.owned ? [h('span', { class: 'offer-note' }, icon('check'), t('offer.owned', { n: n.owned }))] : []),
  ];
}

export function relicOffer(id: string): HTMLElement[] {
  const r = getRelic(id);
  return [
    relicCardArt(id),
    h('span', { class: 'name', text: relicName(id) }),
    h('span', { class: `rlabel rl-${r.rarity}`, text: t(`rarity.${r.rarity}` as StringKey) }),
    ...(r.category === 'cursed' ? [h('span', { class: 'small cursed-tag', text: t('relic.cursed') })] : r.set ? [h('span', { class: 'small muted', text: setName(r.set) })] : []),
    h('p', { class: 'desc', text: relicDesc(id) }),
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
    ...(relic ? relicOffer(it.itemId) : sigilOffer(it.itemId, run)),
    h('span', { class: `offer-price${run.gold < it.price ? ' cant' : ''}` }, icon('gold'), `${it.price}`),
  );
}
