import { getGear } from '../data/gear';
import type { GearItem } from '../sim/gearItems';
import type { RunState } from '../sim/run';
import type { Interactable } from '../sim/types';
import type { HeroPortrayal } from './context';
import { h, navButton, type Screen } from './dom';
import { gearName } from './gearText';
import { t } from './i18n';
import { icon } from './icons';
import { rarityClass } from './widgets';
import { gearChange, gearChip, gearFacts } from './wardrobe';

/**
 * A piece found on the floor or for sale, beside what it would change (docs/equipment/PROJETO.md §9): wear it, take it
 * along, or leave it. A boss leaves two, and only one may be taken. The hero stands by and has on whichever is looked at.
 */
export class GearFindScreen implements Screen {
  readonly root: HTMLElement;

  constructor(it: Interactable, run: RunState, take: (uid: string, wear: boolean) => void, private readonly leave: () => void,
    figure?: (canvas: HTMLCanvasElement) => HeroPortrayal | null) {
    const items = it.gear!;
    const shop = it.kind === 'shopGear';
    const poor = shop && run.gold < it.price;
    const price = `${it.price}`;
    const canvas = h('canvas', { class: 'figure-live', 'aria-hidden': 'true' }) as HTMLCanvasElement;
    const hero = figure?.(canvas) ?? null, trying = h('div', { class: 'figure-trying small', 'aria-live': 'polite' });
    const tryOn = (g: GearItem): void => {
      hero?.wear({ ...run.worn, [getGear(g.def).slot]: g });
      trying.textContent = t('gear.trying', { name: gearName(g.def) });
    };
    const cards = items.map((g, i) => h('div', { class: `panel gear-find-card rl-${g.rarity}`, 'data-find': g.def },
      h('div', { class: `gear-find-art ${rarityClass(g.rarity)}` }, gearChip(g, 'big')),
      h('div', { class: 'gear-find-body' },
        h('div', { class: 'gear-about' }, ...gearFacts(g)),
        h('div', { class: 'gear-then' }, gearChange(run, g),
          h('div', { class: 'gear-acts' },
            navButton(shop ? [icon('gold'), t('gear.buyWear', { price })] : t('gear.wear'), () => take(g.uid, true), 'btn primary', { 'data-act': 'wear', 'data-autofocus': i === 0 ? true : undefined, 'aria-disabled': poor ? 'true' : undefined, 'aria-label': `${shop ? t('gear.buyWear', { price }) : t('gear.wear')}: ${gearName(g.def)}` }),
            navButton(shop ? t('gear.buyPack', { price }) : t('gear.pack'), () => take(g.uid, false), 'btn', { 'data-act': 'pack', 'aria-disabled': poor ? 'true' : undefined, 'aria-label': `${shop ? t('gear.buyPack', { price }) : t('gear.pack')}: ${gearName(g.def)}` }),
            poor ? h('span', { class: 'small bad', text: t('toast.noGold') }) : null))),
    ));
    if (hero) {
      for (const [i, g] of items.entries()) for (const e of ['focusin', 'mouseenter']) cards[i].addEventListener(e, () => tryOn(g));
      tryOn(items[0]);
    }
    this.root = h('div', { class: 'choice-screen gear-find dim' },
      h('h2', { class: 'title-l', text: t(shop ? 'gear.forSale' : items.length > 1 ? 'gear.foundBoss' : 'gear.found') }),
      h('div', { class: 'gear-finds' }, hero ? h('div', { class: 'figure gear-find-hero' }, canvas, trying) : null, ...cards),
      navButton(t('gear.leave'), leave, 'btn ghost', { 'data-act': 'leave' }),
    );
  }

  onBack(): void {
    this.leave();
  }
}
