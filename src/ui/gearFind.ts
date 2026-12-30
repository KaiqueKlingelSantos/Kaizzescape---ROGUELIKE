import type { RunState } from '../sim/run';
import type { Interactable } from '../sim/types';
import { h, navButton, type Screen } from './dom';
import { gearName } from './gearText';
import { t } from './i18n';
import { icon } from './icons';
import { rarityClass } from './widgets';
import { gearChange, gearChip, gearFacts } from './wardrobe';

/**
 * A piece found on the floor or for sale, beside what it would change (docs/equipment/PROJETO.md §9): wear it, take it
 * along, or leave it. A boss leaves two, and only one may be taken.
 */
export class GearFindScreen implements Screen {
  readonly root: HTMLElement;

  constructor(it: Interactable, run: RunState, take: (uid: string, wear: boolean) => void, private readonly leave: () => void) {
    const items = it.gear!;
    const shop = it.kind === 'shopGear';
    const poor = shop && run.gold < it.price;
    const price = `${it.price}`;
    this.root = h('div', { class: 'choice-screen gear-find dim' },
      h('h2', { class: 'title-l', text: t(shop ? 'gear.forSale' : items.length > 1 ? 'gear.foundBoss' : 'gear.found') }),
      h('div', { class: 'gear-finds' }, ...items.map((g, i) => h('div', { class: `panel gear-find-card rl-${g.rarity}`, 'data-find': g.def },
        h('div', { class: `gear-find-art ${rarityClass(g.rarity)}` }, gearChip(g, 'big')),
        h('div', { class: 'gear-find-body' },
          h('div', { class: 'gear-about' }, ...gearFacts(g)),
          h('div', { class: 'gear-then' }, gearChange(run, g),
            h('div', { class: 'gear-acts' },
              navButton(shop ? [icon('gold'), t('gear.buyWear', { price })] : t('gear.wear'), () => take(g.uid, true), 'btn primary', { 'data-act': 'wear', 'data-autofocus': i === 0 ? true : undefined, 'aria-disabled': poor ? 'true' : undefined, 'aria-label': `${shop ? t('gear.buyWear', { price }) : t('gear.wear')}: ${gearName(g.def)}` }),
              navButton(shop ? t('gear.buyPack', { price }) : t('gear.pack'), () => take(g.uid, false), 'btn', { 'data-act': 'pack', 'aria-disabled': poor ? 'true' : undefined, 'aria-label': `${shop ? t('gear.buyPack', { price }) : t('gear.pack')}: ${gearName(g.def)}` }),
              poor ? h('span', { class: 'small bad', text: t('toast.noGold') }) : null))),
      ))),
      navButton(t('gear.leave'), leave, 'btn ghost', { 'data-act': 'leave' }),
    );
  }

  onBack(): void {
    this.leave();
  }
}
