import { HERO_FIGURE } from '../data/artDirection';
import { HERO_ASSET_BY_CHARACTER } from '../data/heroAssets';
import { GEAR_SLOTS, getGear, VIRTUE_RULES, type GearSlot } from '../data/gear';
import { RARITIES } from '../data/sigils';
import type { Build } from '../sim/attributes';
import { gearLines, virtueAwake, type GearItem, type WornGear } from '../sim/gearItems';
import { addArt } from './art';
import type { HeroPortrayal } from './context';
import { clear, h, navButton, setTip, type UiSound } from './dom';
import { compareGear, gearLore, gearMove, gearName, gearVirtue, lineText, partText, sheetRows, statName, statValue, type ShownStat } from './gearText';
import { t } from './i18n';
import { icon } from './icons';
import { rarityClass } from './widgets';

/**
 * Weapons and equipment on the screen (docs/equipment/PROJETO.md §9): a piece as a picture, a card that says what
 * it is, the change it would make, and the wardrobe: the hero in the middle, each thing worn tied to them by a thread.
 * The Loom (during a journey) and the Arsenal (in the Hearth) both show the wardrobe; only its host differs.
 */
const PIP: Record<string, string> = { common: 'C', uncommon: 'U', rare: 'R', epic: 'E', legendary: 'L' };

export function gearSign(def: string): string {
  const g = getGear(def);
  return `gear.${g.weapon ?? g.slot}`;
}

export function gearChip(it: GearItem, cls: string, tag: 'div' | 'button' = 'div', attrs: Record<string, unknown> = {}): HTMLElement {
  const el = h(tag, { class: `gear-chip ${cls} ${rarityClass(it.rarity)}`, 'data-gear': it.def, 'data-uid': it.uid, ...(tag === 'button' ? { type: 'button', 'data-nav': true, 'aria-label': `${gearName(it.def)}, ${t(`rarity.${it.rarity}`)}` } : {}), ...attrs },
    icon(gearSign(it.def)), h('span', { class: 'rpip', text: PIP[it.rarity] }), it.temper > 0 ? h('span', { class: 'temper', text: `+${it.temper}` }) : null);
  addArt(el, it.def);
  return el;
}

/** What it is: name, kind, what it gives and takes, its rule. */
export function gearFacts(it: GearItem, lineExtra?: (affix: number) => HTMLElement | null): HTMLElement[] {
  const def = getGear(it.def);
  const kind = def.weapon ? `${t('slot.weapon')} · ${t(`weapon.${def.weapon}`)}` : t(`slot.${def.slot}`);
  let roll = 0;
  const list = h('ul', { class: 'gear-lines' }, ...gearLines(it).map((l) => {
    const { text, good } = lineText(l);
    return h('li', { class: `${l.from} ${good ? 'good' : 'bad'}` }, h('span', { text }), l.from === 'roll' ? lineExtra?.(roll++) : null);
  }));
  const awake = virtueAwake(it);
  return [
    h('span', { class: 'name', text: gearName(it.def) }),
    h('span', { class: 'gear-kind' }, h('span', { class: `rlabel rl-${it.rarity}`, text: t(`rarity.${it.rarity}`) }), h('span', { class: 'small muted', text: kind }), it.temper > 0 ? h('span', { class: 'small', text: t('gear.temper', { n: it.temper }) }) : null),
    list,
    ...(def.weapon ? [h('p', { class: 'gear-rule small', text: t(`weapon.${def.weapon}.rule`) })] : []),
    ...(def.moveText ? [h('p', { class: 'gear-rule virtue small', text: gearMove(it.def) })] : []),
    h('p', { class: `gear-rule virtue small${awake ? '' : ' asleep'}` }, gearVirtue(it.def), awake ? null : h('span', { class: 'muted', text: ` ${t('gear.asleep')}` })),
    h('p', { class: 'gear-lore small', text: gearLore(it.def) }),
  ];
}

/** What would change: every number that moves, and the rules that come and go. */
export function gearChange(build: Build, it: GearItem): HTMLElement {
  const cmp = compareGear(build, it);
  const slot = getGear(it.def).slot;
  const out = h('div', { class: 'gear-change', 'data-compare': it.uid },
    h('div', { class: 'small muted', text: cmp.replaced ? t('gear.replaces', { name: gearName(cmp.replaced.def) }) : slot === 'weapon' ? t('weapon.none') : t('gear.emptySlot') }));
  if (cmp.rows.length === 0) out.append(h('p', { class: 'small', text: t('gear.noChange') }));
  const table = h('div', { class: 'gear-deltas' });
  for (const r of cmp.rows) {
    table.append(h('span', { text: statName(r.stat) }), h('span', { class: 'was', text: statValue(r.stat, r.before) }),
      h('b', { class: r.better ? 'good' : 'bad' }, `${r.after > r.before ? '▲' : '▼'} ${statValue(r.stat, r.after)}`));
  }
  if (cmp.rows.length) out.append(table);
  for (const text of cmp.gained) out.append(h('p', { class: 'small good' }, h('b', { text: `${t('gear.gains')}: ` }), text));
  for (const text of cmp.lost) out.append(h('p', { class: 'small bad' }, h('b', { text: `${t('gear.loses')}: ` }), text));
  return out;
}

// ------------------------------------------------------------------ the wardrobe
export interface WardrobeHost {
  hero: string;
  /** The hero in 3D; without it, or while it is null, the painted portrait stands in. */
  figure?(canvas: HTMLCanvasElement): HeroPortrayal | null;
  build(): Build;
  /** Pieces at hand and not worn, oldest first. */
  loose(): GearItem[];
  wear(it: GearItem): boolean;
  takeOff(slot: GearSlot): boolean;
  /** Why nothing can be changed now, if so. */
  locked(): string | null;
  emptyText: string;
  packTitle: string;
  packNote?(): string;
  /** More to do with a piece (the Forge), under the wear button. */
  actions?(it: GearItem, worn: boolean, again: () => void): HTMLElement[];
  lineExtra?(it: GearItem, roll: number, again: () => void): HTMLElement | null;
}

/** Where the focus lands on a chosen piece: its first button, not the marks beside its properties. */
const ACTION = '.gear-acts [data-nav]';

type Sort = 'new' | 'rarity' | 'slot';
const SORTS: readonly Sort[] = ['new', 'rarity', 'slot'];
/** Where each thing sits beside the hero, and where on the hero its thread is tied (percent of the figure). */
const PLACE: Readonly<Record<GearSlot, readonly [number, number, number, number]>> = {
  head: [12, 9, 46, 14], weapon: [12, 33, 40, 50], hands: [12, 57, 41, 50], feet: [12, 81, 46, 88], neck: [88, 9, 52, 24], body: [88, 33, 55, 35], ring: [88, 57, 60, 40],
};

export class Wardrobe {
  readonly root = h('div', { class: 'wardrobe' });
  private readonly figure = h('div', { class: 'figure' });
  private readonly canvas = h('canvas', { class: 'figure-live', 'aria-hidden': 'true' }) as HTMLCanvasElement;
  private readonly trying = h('div', { class: 'figure-trying small', 'aria-live': 'polite' });
  private portrayal: HeroPortrayal | null = null;
  private readonly card = h('div', { class: 'gear-card' });
  private readonly pack = h('div', { class: 'gear-pack' });
  private readonly sheet = h('div', { class: 'gear-sheet' });
  private filter: GearSlot | 'all' = 'all';
  private sort: Sort = 'new';
  /** The piece on the card, and whether it was chosen (its buttons are live) or only passed over. */
  private shown: string | null = null;
  private pinned = false;

  constructor(private readonly host: WardrobeHost, private readonly sound: UiSound) {
    this.portrayal = host.figure?.(this.canvas) ?? null;
    this.letTurn();
    this.root.append(this.figure, h('div', { class: 'gear-side' }, this.pack, this.card), this.sheet);
    this.render();
  }

  /** Lets go of the chosen piece. False when there was none. */
  back(): boolean {
    if (!this.pinned) return false;
    const uid = this.shown;
    this.pinned = false;
    this.render(`[data-uid="${uid}"]`);
    return true;
  }

  private find(uid: string | null): { it: GearItem; worn: boolean } | null {
    const worn = Object.values(this.host.build().worn).find((g) => g?.uid === uid);
    if (worn) return { it: worn, worn: true };
    const it = this.host.loose().find((g) => g.uid === uid);
    return it ? { it, worn: false } : null;
  }

  private render(focus?: string): void {
    this.renderFigure(this.host.build().worn);
    this.renderPack();
    this.renderCard();
    this.renderSheet();
    if (focus) this.root.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }

  private hook(el: HTMLElement, it: GearItem): void {
    el.classList.toggle('chosen', this.pinned && this.shown === it.uid);
    el.addEventListener('focus', () => {
      if (this.pinned) return;
      this.shown = it.uid;
      this.renderCard();
    });
    el.addEventListener('mouseenter', () => { if (!this.pinned) el.focus({ preventScroll: true }); });
    el.addEventListener('click', () => {
      this.shown = it.uid;
      this.pinned = true;
      this.sound('open');
      this.render(ACTION);
    });
  }

  private renderFigure(worn: WornGear): void {
    clear(this.figure);
    const url = HERO_ASSET_BY_CHARACTER.get(this.host.hero)?.portrait?.url;
    const ns = 'http://www.w3.org/2000/svg';
    const threads = document.createElementNS(ns, 'svg');
    threads.setAttribute('viewBox', '0 0 100 100');
    threads.setAttribute('preserveAspectRatio', 'none');
    threads.setAttribute('class', 'figure-threads');
    threads.setAttribute('aria-hidden', 'true');
    for (const slot of GEAR_SLOTS) {
      const [x, y, atX, atY] = PLACE[slot];
      const line = document.createElementNS(ns, 'path');
      line.setAttribute('d', `M${atX} ${atY} Q${(atX + x) / 2} ${y} ${x} ${y}`);
      line.setAttribute('class', worn[slot] ? 'tied' : '');
      threads.append(line);
    }
    this.figure.append(h('div', { class: 'figure-hero', style: url ? { backgroundImage: `url("${import.meta.env.BASE_URL}${url}")` } : undefined }), this.canvas, threads, this.trying);
    if (this.portrayal) this.figure.append(navButton(icon('turn'), () => this.portrayal?.turn(HERO_FIGURE.quarter), 'figure-turn', { 'aria-label': t('gear.turn'), title: t('gear.turn') }));
    for (const slot of GEAR_SLOTS) {
      const it = worn[slot];
      const [x, y] = PLACE[slot];
      const place = h('div', { class: 'figure-slot', 'data-slot': slot, style: { left: `${x}%`, top: `${y}%` } });
      if (it) {
        const chip = gearChip(it, 'worn', 'button', { 'aria-label': `${t(`slot.${slot}`)}: ${gearName(it.def)}, ${t(`rarity.${it.rarity}`)}`, 'data-autofocus': slot === 'weapon' ? true : undefined });
        this.hook(chip, it);
        place.append(chip);
      } else {
        // An empty place shows the pack for that place.
        const el = h('button', { class: 'gear-chip empty', type: 'button', 'data-nav': true, 'aria-label': `${t(`slot.${slot}`)}: ${t('gear.emptySlot')}`, 'data-autofocus': slot === 'weapon' ? true : undefined }, icon(slot === 'weapon' ? 'gear.sword' : `gear.${slot}`));
        el.addEventListener('click', () => { this.filter = slot; this.pinned = false; this.sound('hover'); this.render(this.host.loose().some((g) => getGear(g.def).slot === slot) ? '.gear-pack .gear-chip' : `[data-slot="${slot}"] button`); });
        place.append(el);
      }
      place.append(h('span', { class: 'slot-name', text: t(`slot.${slot}`) }));
      this.figure.append(place);
    }
  }

  private renderPack(): void {
    clear(this.pack);
    const all = this.host.loose();
    const order = (g: GearItem) => GEAR_SLOTS.indexOf(getGear(g.def).slot);
    const rank = (g: GearItem) => RARITIES.indexOf(g.rarity);
    const list = all.map((it, i) => ({ it, i })).filter(({ it }) => this.filter === 'all' || getGear(it.def).slot === this.filter)
      .sort((a, b) => (this.sort === 'rarity' ? rank(b.it) - rank(a.it) || order(a.it) - order(b.it) : this.sort === 'slot' ? order(a.it) - order(b.it) || rank(b.it) - rank(a.it) : 0) || b.i - a.i);
    const filters = h('div', { class: 'gear-filters', role: 'group' });
    for (const f of ['all', ...GEAR_SLOTS] as const) {
      const n = f === 'all' ? all.length : all.filter((g) => getGear(g.def).slot === f).length;
      const name = f === 'all' ? t('loom.filterAll') : t(`slot.${f}`);
      filters.append(navButton(f === 'all' ? name : icon(f === 'weapon' ? 'gear.sword' : `gear.${f}`), () => { this.filter = f; this.render(`[data-filter="${f}"]`); }, `tab${this.filter === f ? ' active' : ''}${n ? '' : ' none'}`, { 'data-filter': f, 'aria-pressed': String(this.filter === f), 'aria-label': `${name} (${n})`, title: name }));
    }
    filters.append(navButton(t('gear.sortBy', { by: t(`gear.sort.${this.sort}`) }), () => {
      this.sort = SORTS[(SORTS.indexOf(this.sort) + 1) % SORTS.length];
      this.render('[data-sort]');
    }, 'tab sort', { 'data-sort': this.sort }));
    const grid = h('div', { class: 'gear-grid' });
    for (const { it } of list) {
      const chip = gearChip(it, '', 'button');
      this.hook(chip, it);
      grid.append(h('div', { class: 'gear-cell' }, chip));
    }
    if (all.length === 0) grid.append(h('p', { class: 'small muted', text: this.host.emptyText }));
    this.pack.append(h('div', { class: 'pouch-head' }, h('div', { class: 'section-title', text: this.host.packTitle }), this.host.packNote ? h('span', { class: 'small muted', text: this.host.packNote() }) : null), filters, grid);
  }

  private renderCard(): void {
    clear(this.card);
    const found = this.find(this.shown);
    this.portray(found);
    this.card.classList.toggle('pinned', this.pinned && !!found);
    if (!found) {
      this.pinned = false;
      this.card.className = 'gear-card';
      this.card.append(h('p', { class: 'small muted', text: t('gear.pick') }));
      return;
    }
    const { it, worn } = found;
    const again = () => this.render(ACTION);
    this.card.className = `gear-card rl-${it.rarity}${this.pinned ? ' pinned' : ''}`;
    const locked = this.host.locked();
    const main = navButton(locked ?? t(worn ? 'gear.takeOff' : 'gear.wear'), () => {
      if (locked || !(worn ? this.host.takeOff(getGear(it.def).slot) : this.host.wear(it))) { this.sound('error'); return; }
      this.sound('confirm');
      this.pinned = false;
      this.render(worn ? `[data-uid="${it.uid}"]` : `[data-slot="${getGear(it.def).slot}"] button`);
    }, 'btn primary', { 'data-act': worn ? 'off' : 'wear', 'aria-disabled': locked ? 'true' : undefined });
    this.card.append(
      h('div', { class: 'gear-about' }, ...gearFacts(it, this.pinned ? (i) => this.host.lineExtra?.(it, i, again) ?? null : undefined)),
      h('div', { class: 'gear-then' },
        worn ? h('div', { class: 'small muted', text: t('gear.worn') }) : gearChange(this.host.build(), it),
        this.pinned ? h('div', { class: 'gear-acts' }, main, ...(this.host.actions?.(it, worn, again) ?? [])) : null),
    );
  }

  /** The hero as worn, with the piece on the card tried on. */
  private portray(found: { it: GearItem; worn: boolean } | null): void {
    const worn = this.host.build().worn, on = found && !found.worn ? found.it : null;
    this.portrayal?.wear(on ? { ...worn, [getGear(on.def).slot]: on } : worn);
    this.trying.textContent = on && this.portrayal ? t('gear.trying', { name: gearName(on.def) }) : '';
  }

  /** The hero turns under the hand. */
  private letTurn(): void {
    let from: number | null = null;
    this.canvas.addEventListener('pointerdown', (e) => { from = e.clientX; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => {
      if (from === null) return;
      this.portrayal?.turn((e.clientX - from) * HERO_FIGURE.drag, true);
      from = e.clientX;
    });
    for (const end of ['pointerup', 'pointercancel'] as const) this.canvas.addEventListener(end, () => { from = null; });
  }

  private renderSheet(): void {
    clear(this.sheet);
    this.sheet.append(attributeList(this.host.build()));
  }
}

/** Every attribute, each opening on where it comes from. */
export function attributeList(b: Build): HTMLElement {
  const list = h('div', { class: 'attr-list' });
  for (const r of sheetRows(b)) {
    const moved = r.parts.length > 1;
    const row = h('div', { class: `attr${moved ? ' moved' : ''}${r.limited ? ' limited' : ''}`, tabindex: 0, 'data-nav': true, 'data-attr': r.stat }, h('span', { text: statName(r.stat as ShownStat) }), h('b', { text: r.text }), r.limited ? icon('lock') : null);
    setTip(row, () => h('div', null, h('div', { class: 'tip-title', text: `${statName(r.stat)}: ${r.text}` }), ...r.parts.map((p) => h('p', { class: 'small', text: partText(p) })), r.stat === 'lifesteal' ? h('p', { class: 'small', text: t('attr.stealCeiling', { n: VIRTUE_RULES.stealPerSecond }) }) : null, r.limited ? h('p', { class: 'small', text: t('attr.limited') }) : null));
    list.append(row);
  }
  return h('div', null, h('div', { class: 'pouch-head' }, h('div', { class: 'section-title', text: t('attr.title') }), h('span', { class: 'small muted', text: t('attr.hint') })), list);
}
