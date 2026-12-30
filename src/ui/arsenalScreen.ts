import { CHARACTER_BY_ID } from '../data/characters';
import { GEAR_ECONOMY } from '../data/gear';
import { dismantle, dismantleGain, loadoutOf, reweave, reweaveCost, setWorn, temper, temperCost, undress, wearersOf } from '../meta/arsenal';
import { heroBuild } from '../meta/runSetup';
import type { GearItem } from '../sim/gearItems';
import type { UiContext } from './context';
import { h, navButton, setTip } from './dom';
import { contentName, t } from './i18n';
import { icon } from './icons';
import { Wardrobe } from './wardrobe';

/** The arsenal at the Forge: what the hero sets out with, and the work done on a piece (docs/equipment/PROJETO.md §8). */
export class ArsenalPanel {
  readonly root: HTMLElement;
  private readonly wardrobe: Wardrobe;
  /** Dismantling asks twice: the piece whose button was pressed once. */
  private sure: string | null = null;

  constructor(private readonly ctx: UiContext, hero: string) {
    const p = ctx.profile;
    const name = (id: string) => contentName(id, CHARACTER_BY_ID.get(id)?.name ?? id);
    const saved = (done: boolean): boolean => {
      if (done) ctx.saveProfile();
      return done;
    };
    this.wardrobe = new Wardrobe({
      hero,
      figure: (canvas) => ctx.figure(hero, canvas),
      build: () => heroBuild(p, hero),
      loose: () => { const worn = new Set(Object.values(loadoutOf(p, hero)).map((g) => g?.uid)); return p.arsenal.items.filter((g) => !worn.has(g.uid)); },
      wear: (it) => saved(setWorn(p, hero, it.uid)),
      takeOff: (slot) => { undress(p, hero, slot); return saved(true); },
      locked: () => null,
      emptyText: t('arsenal.empty'),
      packTitle: t('arsenal.title'),
      packNote: () => `${t('arsenal.room', { n: p.arsenal.items.length, max: GEAR_ECONOMY.room })} · ${t('arsenal.filings', { n: p.arsenal.filings })}`,
      actions: (it, _worn, again) => this.forge(it, again, name),
      lineExtra: (it, i, again) => {
        const cost = reweaveCost(it);
        const b = navButton(icon('conversion'), () => this.work(reweave(p, it.uid, i), again), 'reweave', { 'data-act': 'reweave', 'aria-label': `${t('arsenal.reweave', { n: cost })}. ${t('arsenal.reweaveTip')}`, 'aria-disabled': p.arsenal.filings < cost ? 'true' : undefined });
        setTip(b, () => `${t('arsenal.reweave', { n: cost })}. ${t('arsenal.reweaveTip')}${p.arsenal.filings < cost ? ` ${t('arsenal.short', { n: cost - p.arsenal.filings })}` : ''}`);
        return b;
      },
    }, ctx.sound);
    this.root = h('div', { class: 'arsenal' }, this.wardrobe.root);
  }

  back(): boolean {
    return this.wardrobe.back();
  }

  private work(done: boolean, again: () => void): void {
    this.ctx.sound(done ? 'confirm' : 'error');
    if (!done) return;
    this.sure = null;
    this.ctx.saveProfile();
    again();
  }

  private forge(it: GearItem, again: () => void, name: (id: string) => string): HTMLElement[] {
    const p = this.ctx.profile;
    const cost = temperCost(it);
    const wearers = wearersOf(p, it.uid);
    const short = cost !== null && p.arsenal.filings < cost;
    const temperBtn = navButton([icon('hammer'), cost === null ? t('arsenal.temperMax') : t('arsenal.temperDo', { n: cost })], () => this.work(temper(p, it.uid), again), 'btn', { 'data-act': 'temper', 'aria-disabled': cost === null || short ? 'true' : undefined });
    setTip(temperBtn, () => `${t('arsenal.temperTip')}${short ? ` ${t('arsenal.short', { n: cost! - p.arsenal.filings })}` : ''}`);
    if (wearers.length) return [temperBtn, h('span', { class: 'small muted', text: t('arsenal.wornBy', { list: wearers.map(name).join(', ') }) })];
    const sure = this.sure === it.uid;
    const apart = navButton(sure ? t('arsenal.dismantleSure') : t('arsenal.dismantle', { n: dismantleGain(it) }), () => {
      if (!sure) { this.sure = it.uid; again(); this.root.querySelector<HTMLElement>('[data-act="dismantle"]')?.focus({ preventScroll: true }); return; }
      this.work(dismantle(p, it.uid), again);
    }, `btn ${sure ? 'danger' : 'ghost'}`, { 'data-act': 'dismantle' });
    return [temperBtn, apart];
  }
}
