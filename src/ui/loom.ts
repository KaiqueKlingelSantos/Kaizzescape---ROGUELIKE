import { LOOM } from '../data/balance';
import { getRelic, setProgress } from '../data/relics';
import { getSigil, RARITIES, type SigilKind } from '../data/sigils';
import { ELEMENTS, type ReactionDef } from '../data/elements';
import { getSynergy } from '../data/synergies';
import { joinLoom, possibleReactions, synergiesWithinReach, synergySources } from '../magic/insight';
import { castDelayOf, manaCostOf, type CompiledCast } from '../magic/compiler';
import type { UiNav } from '../input/input';
import type { GearSlot } from '../data/gear';
import type { GearItem } from '../sim/gearItems';
import type { RunState } from '../sim/run';
import { clear, focusFirst, h, navButton, setTip, type Screen, type UiSound } from './dom';
import { contentDescription, contentName, decimal, t, type StringKey } from './i18n';
import type { HeroPortrayal } from './context';
import { icon } from './icons';
import { castSpans, castThreads, threadPlan } from './weave';
import { Wardrobe } from './wardrobe';
import { relicChip, relicDesc, relicName, setBonusText, setName, sigilChip, sigilName } from './widgets';

/**
 * The Loom: spell crafting + inventory. The slots are pegs on an open warp, in cast order and grouped by compiled
 * cast (with per-cast mana and delay); threads run from each modifier, element and multicast into the payloads it
 * feeds. Under the warp, on the finished cloth: the sigil bag, compiler diagnostics and active synergies. All of it
 * is read from the real compiler output, so what the screen shows is exactly what the player will cast.
 * Input: HTML drag-and-drop with the mouse, or select-then-place with mouse/keyboard/gamepad.
 * Commands go through RunState (placeInSlot / swapSlots / removeFromSlot); the UI holds no rules.
 */
type Held = { from: 'bag'; index: number } | { from: 'slot'; index: number } | null;
type Filter = 'all' | SigilKind;
type Tab = 'loom' | 'gear' | 'relics';
const TABS: ReadonlyArray<{ id: Tab; key: StringKey }> = [{ id: 'loom', key: 'loom.tabLoom' }, { id: 'gear', key: 'gear.tab' }, { id: 'relics', key: 'loom.tabRelics' }];
const KIND_ORDER: SigilKind[] = ['delivery', 'multicast', 'modifier', 'element'];

/** What the equipment tab may do to the run (`RoomDirector`): the screen holds no rules. */
export interface GearCommands {
  wear(it: GearItem): boolean;
  takeOff(slot: GearSlot): boolean;
  locked(): string | null;
  figure(canvas: HTMLCanvasElement): HeroPortrayal | null;
}

export class LoomScreen implements Screen {
  readonly root: HTMLElement;
  private readonly body = h('div', { class: 'loom-body' });
  private readonly tabs = h('div', { class: 'tabs', role: 'tablist' });
  private tab: Tab = 'loom';
  private readonly wardrobe: Wardrobe | null;
  private held: Held = null;
  private filter: Filter = 'all';
  private changed = false;
  private dragging: Held = null;

  constructor(private readonly run: RunState, private readonly sound: UiSound, private readonly close: () => void, private readonly padHint: () => string, gear: GearCommands | null = null) {
    this.wardrobe = gear && new Wardrobe({
      hero: run.character.id, build: () => run, loose: () => run.gearPack, wear: gear.wear, takeOff: gear.takeOff, locked: gear.locked, figure: gear.figure,
      emptyText: t('gear.packEmpty'), packTitle: t('gear.packTitle'),
    }, sound);
    this.root = h('div', { class: 'loom-screen dim' },
      h('div', { class: 'panel loom-panel', role: 'dialog', 'aria-label': t('loom.title') },
        h('div', { class: 'loom-head' },
          h('h2', { class: 'title-l', text: t('loom.title') }),
          h('span', { class: 'small muted', text: t('loom.paused') }),
          h('div', { class: 'spacer' }),
          this.tabs,
          navButton(t('common.close'), () => this.close(), 'btn ghost'),
        ),
        h('div', { class: 'loom-beam', 'aria-hidden': 'true' }),
        this.body,
      ),
    );
    this.render();
  }

  /** True when the Loom layout changed since the screen opened. */
  get modified(): boolean {
    return this.changed;
  }

  onBack(): void {
    if (this.held) {
      this.held = null;
      this.render();
      return;
    }
    if (this.tab === 'gear' && this.wardrobe?.back()) return;
    this.close();
  }

  onNav(nav: UiNav): boolean {
    if (nav === 'tabPrev' || nav === 'tabNext') {
      const n = TABS.length;
      this.tab = TABS[(TABS.findIndex((x) => x.id === this.tab) + (nav === 'tabNext' ? 1 : n - 1)) % n].id;
      this.held = null;
      this.sound('hover');
      this.render();
      focusFirst(this.root);
      return true;
    }
    return false;
  }

  private renderTabs(): void {
    clear(this.tabs);
    for (const { id, key } of TABS) {
      const b = navButton(t(key), () => { this.tab = id; this.held = null; this.render('.loom-head .tab.active'); }, `tab${this.tab === id ? ' active' : ''}`, { role: 'tab', 'aria-selected': String(this.tab === id) });
      this.tabs.append(b);
    }
  }

  private render(focusSel?: string): void {
    this.renderTabs();
    clear(this.body);
    if (this.tab === 'loom') this.renderLoom();
    else if (this.tab === 'gear' && this.wardrobe) this.body.append(this.wardrobe.root);
    else this.renderRelics();
    if (focusSel) {
      const el = this.root.querySelector<HTMLElement>(focusSel);
      el?.focus({ preventScroll: true });
    }
  }

  // ---------------------------------------------------------------- interactions
  private apply(target: { to: 'slot'; index: number } | { to: 'bag' }, src: Held): void {
    if (!src) return;
    const run = this.run;
    // The Unraveler's severed slot is locked until it returns (RunState refuses the move too).
    if ((src.from === 'slot' && run.slotLocked(src.index)) || (target.to === 'slot' && run.slotLocked(target.index))) {
      this.sound('error');
      return;
    }
    if (target.to === 'slot') {
      if (src.from === 'bag') run.placeInSlot(src.index, target.index);
      else run.swapSlots(src.index, target.index);
    } else if (src.from === 'slot') run.removeFromSlot(src.index);
    else return;
    this.changed = true;
    this.sound('confirm');
  }

  /** Makes the move a hint describes. */
  private weave(r: { sigil: string; slot: number; room: number }): void {
    const bag = this.run.bag.indexOf(r.sigil);
    if (r.room === r.slot) this.run.placeInSlot(bag, r.slot);
    else this.run.insertInSlot(bag, r.slot, r.room);
    this.held = null;
    this.changed = true;
    this.sound('confirm');
    this.render(`[data-slot="${r.slot}"]`);
  }

  private clickSlot(index: number): void {
    const id = this.run.loom[index];
    if (!this.held && this.run.slotLocked(index)) {
      this.sound('error');
      this.render(`[data-slot="${index}"]`);
      return;
    }
    if (this.held) {
      if (this.held.from === 'slot' && this.held.index === index) this.held = null;
      else { this.apply({ to: 'slot', index }, this.held); this.held = null; }
    } else if (id) {
      this.held = { from: 'slot', index };
      this.sound('open');
    } else {
      this.sound('error');
    }
    this.render(`[data-slot="${index}"]`);
  }

  private clickBag(index: number): void {
    if (this.held && this.held.from === 'bag' && this.held.index === index) this.held = null;
    else if (this.held && this.held.from === 'slot') { this.apply({ to: 'bag' }, this.held); this.held = null; }
    else { this.held = { from: 'bag', index }; this.sound('open'); }
    this.render(this.held ? `[data-slot="0"]` : `[data-bag="${index}"]`);
  }

  private dropTarget(el: HTMLElement, target: { to: 'slot'; index: number } | { to: 'bag' }): void {
    el.addEventListener('dragover', (e) => {
      if (!this.dragging) return;
      e.preventDefault();
      el.classList.add('drop-target');
    });
    el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('drop-target');
      const src = this.dragging;
      this.dragging = null;
      this.held = null;
      this.apply(target, src);
      this.render(target.to === 'slot' ? `[data-slot="${target.index}"]` : undefined);
    });
  }

  private draggable(el: HTMLElement, src: Held): void {
    el.setAttribute('draggable', 'true');
    el.addEventListener('dragstart', (e) => {
      this.dragging = src;
      e.dataTransfer?.setData('text/plain', 'sigil');
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('dragend', () => { this.dragging = null; });
  }

  // ---------------------------------------------------------------- weave tab
  private renderLoom(): void {
    const run = this.run;
    const compiled = run.compiled;
    const castOfSlot = castSpans(compiled);
    const diagSlots = new Set(compiled.diagnostics.filter((d) => d.slot >= 0).map((d) => d.slot));

    // Slots grouped by cast.
    const sigilAt = (s: number) => (run.loom[s] ? run.sigilDef(run.loom[s]!) : null);
    const threads = compiled.casts.map((c) => castThreads(c, sigilAt, compiled.diagnostics));
    const payloads = new Set(compiled.casts.flatMap((c) => c.nodes.map((n) => n.slot)));
    const feeds = new Map(threads.flat().map((th) => [th.from, th.to]));
    const slotsRow = h('div', { class: 'loom-slots' });
    slotsRow.style.setProperty('--n', String(run.loom.length));
    let group: { el: HTMLElement; inner: HTMLElement; cast: number } | null = null;
    for (let s = 0; s < run.loom.length; s++) {
      const cast = castOfSlot.get(s) ?? -1;
      if (!group || group.cast !== cast || cast === -1) {
        const inner = h('div', { class: 'slots-inner' });
        const c: CompiledCast | null = cast >= 0 ? compiled.casts[cast] : null;
        const label: HTMLElement = c
          ? h('div', { class: 'group-label' }, h('b', { text: t('loom.cast', { n: cast + 1 }) }), h('span', { text: t('loom.mana', { n: Math.round(manaCostOf(c, run.getStats())) }) }), h('span', { text: t('loom.delay', { n: decimal(castDelayOf(c, run.getStats()), 2, false) }) }), c.hpCost > 0 ? h('span', { class: 'health', text: t('loom.health', { n: c.hpCost }) }) : null)
          : h('div', { class: 'group-label', style: { visibility: run.loom[s] ? 'visible' : 'hidden' } }, h('span', { text: '—' }));
        const plan: Element = c ? threadPlan([...castOfSlot.keys()].filter((x) => castOfSlot.get(x) === cast), threads[cast]) : h('div', { class: 'peg-threads' });
        group = { el: h('div', { class: `group-wrap${c ? '' : ' wasted'}` }, plan, inner, label), inner, cast };
        slotsRow.append(group.el);
      }
      const id = run.loom[s];
      const held = this.held?.from === 'slot' && this.held.index === s;
      const into = feeds.get(s);
      let el: HTMLElement;
      if (id) {
        el = sigilChip(id, `slot${payloads.has(s) ? ' payload' : ''}${held ? ' held' : ''}${diagSlots.has(s) ? ' diag' : ''}`, 'button', { type: 'button', 'data-nav': true, 'data-slot': s, 'aria-label': `${s + 1}: ${sigilName(id)}${into?.length ? `, ${t('loom.feeds', { list: into.map((x) => x + 1).join(', ') })}` : ''}`, 'data-autofocus': s === 0 && !this.held ? true : undefined }, run.paths.get(id));
        this.draggable(el, { from: 'slot', index: s });
      } else {
        el = h('button', { class: 'slot empty', type: 'button', 'data-nav': true, 'data-slot': s, 'aria-label': `${s + 1}: ${t('loom.empty')}`, 'data-autofocus': s === 0 && !this.held ? true : undefined }, icon('mana'));
        setTip(el, () => t('loom.empty'));
      }
      el.append(h('span', { class: 'slot-index', text: String(s + 1) }));
      if (run.slotLocked(s)) {
        el.classList.add('severed');
        el.setAttribute('aria-label', `${el.getAttribute('aria-label')} — ${t('loom.severed')}`);
        el.append(icon('scissors', 'sever-scissors'));
        setTip(el, () => t('loom.severed'));
      }
      el.dataset.tip = 'below';
      el.addEventListener('click', () => this.clickSlot(s));
      this.dropTarget(el, { to: 'slot', index: s });
      group.inner.append(h('div', { class: 'peg' }, el));
    }

    // Bag with kind filter.
    const filters = h('div', { class: 'row wrap' });
    for (const f of ['all', ...KIND_ORDER] as Filter[]) {
      filters.append(navButton(f === 'all' ? t('loom.filterAll') : t(`kind.${f}` as StringKey), () => { this.filter = f; this.render('.loom-pouch .tab.active'); }, `tab${this.filter === f ? ' active' : ''}`));
    }
    const bag = h('div', { class: 'bag', 'data-bag-zone': true });
    const entries = run.bag.map((id, index) => ({ id, index, def: getSigil(id) }))
      .filter((e) => this.filter === 'all' || e.def.kind === this.filter)
      .sort((a, b) => KIND_ORDER.indexOf(a.def.kind) - KIND_ORDER.indexOf(b.def.kind) || RARITIES.indexOf(b.def.rarity) - RARITIES.indexOf(a.def.rarity) || a.def.name.localeCompare(b.def.name));
    if (run.bag.length === 0) bag.append(h('p', { class: 'small muted', text: t('loom.bagEmpty') }));
    for (const e of entries) {
      const held = this.held?.from === 'bag' && this.held.index === e.index;
      const el = sigilChip(e.id, `slot${held ? ' held' : ''}`, 'button', { type: 'button', 'data-nav': true, 'data-bag': e.index, 'aria-label': sigilName(e.id) }, run.paths.get(e.id));
      el.addEventListener('click', () => this.clickBag(e.index));
      this.draggable(el, { from: 'bag', index: e.index });
      bag.append(h('div', { class: 'peg' }, el));
    }
    if (this.held?.from === 'slot') {
      const back = navButton([icon('conversion'), t('loom.toBag')], () => { this.apply({ to: 'bag' }, this.held); this.held = null; this.render(); }, 'btn', { 'data-autofocus': true });
      bag.append(back);
    }
    this.dropTarget(bag, { to: 'bag' });

    // Diagnostics + synergies.
    const diag = h('div', null, h('div', { class: 'section-title', text: t('loom.diagnostics') }));
    if (compiled.diagnostics.length === 0) diag.append(h('div', { class: 'diag-item info' }, icon('check'), t('loom.noDiagnostics')));
    for (const d of compiled.diagnostics) {
      diag.append(h('div', { class: `diag-item ${d.severity}` }, icon(d.severity === 'warning' ? 'warning' : 'info'), t(`diag.${d.code}` as StringKey, { slot: d.slot + 1 })));
    }
    const syn = h('div', null, h('div', { class: 'section-title', text: t('loom.synergies') }));
    const sources = synergySources(compiled, run.loom.map((_, i) => sigilAt(i)));
    if (sources.length === 0) syn.append(h('p', { class: 'small muted', text: t('loom.noSynergies') }));
    for (const id of new Set(sources.map((x) => x.synergy))) {
      const s = getSynergy(id);
      const wove = sources.filter((x) => x.synergy === id).map((x) => t('loom.wove', { cast: x.cast + 1, slots: x.slots.map((i) => i + 1).join(', ') })).join(' · ');
      syn.append(h('div', { class: 'syn-item' }, h('b', { text: contentName(id, s.name) }), h('span', { text: contentDescription(id, s.description) }), h('span', { class: 'wove', text: wove })));
    }
    const notes = [diag, syn];
    const reach = synergiesWithinReach(run.loom.map((_, i) => sigilAt(i)), run.bag, (id) => run.sigilDef(id), 2, (s) => run.slotLocked(s))
      .map((r) => ({ synergy: r.synergy, sigil: r.sigil, slot: r.slot, room: r.slot, move: t('loom.reachMove', { sigil: sigilName(r.sigil), slot: r.slot + 1 }) }));
    // What a reward card promised (ui/offers.ts) is still said here when it takes making room.
    for (const id of new Set(run.bag)) {
      if (reach.length >= 2) break;
      const j = joinLoom(run.loom.map((_, i) => sigilAt(i)), run.sigilDef(id), (s) => run.slotLocked(s));
      const synergy = j?.how === 'before' && j.synergies.find((x) => !reach.some((r) => r.synergy === x));
      if (synergy) reach.push({ synergy, sigil: id, slot: j.slot, room: j.room, move: t('loom.reachBefore', { sigil: sigilName(id), other: sigilName(j.other!) }) });
    }
    if (reach.length > 0) {
      notes.push(h('div', null, h('div', { class: 'section-title', text: t('loom.reach') }), ...reach.map((r) =>
        h('button', { class: 'reach-item', type: 'button', 'data-nav': true, 'data-reach': r.synergy, onclick: () => this.weave(r) },
          h('b', { text: contentName(r.synergy, getSynergy(r.synergy).name) }), `: ${r.move}`))));
    }
    const reactions = possibleReactions(compiled);
    if (reactions.length > 0) {
      const list = h('div', { class: 'react-list' });
      for (const r of reactions) {
        const chip = h('span', { class: 'react-chip', tabindex: 0, 'data-nav': true, 'data-react': r.id, text: contentName(`react.${r.id}`, r.name), style: { '--rc': `#${r.color.toString(16).padStart(6, '0')}` } });
        setTip(chip, () => h('div', null, h('p', { class: 'small muted', text: reactionRecipe(r) }), h('p', { class: 'tip-desc', text: contentDescription(`react.${r.id}`, r.description) })));
        list.append(chip);
      }
      notes.push(h('div', null, h('div', { class: 'section-title', text: t('loom.reactions') }), list));
    }

    const filled = run.loom.filter(Boolean).length;
    const recharge = (LOOM.baseRecharge + 0.03 * filled) * run.getStats().rechargeMul;
    const holding = this.held
      ? t('loom.selected', { name: sigilName(this.held.from === 'bag' ? run.bag[this.held.index] : run.loom[this.held.index]!) })
      : '';

    this.body.append(
      h('div', { class: 'loom-warp' },
        h('div', { class: 'row loom-order' },
          h('div', { class: 'section-title', text: t('loom.slots') }),
          h('div', { class: 'spacer' }),
          h('span', { class: 'small muted', text: t('loom.cycle', { mana: Math.round(compiled.cycleMana * run.getStats().manaCostMul), recharge: decimal(recharge, 2, false) }) }),
        ),
        slotsRow,
      ),
      h('div', { class: 'loom-cloth' },
        h('div', { class: 'loom-pouch' },
          h('div', { class: 'pouch-head' },
            h('div', { class: 'section-title', text: t('loom.bag') }),
            h('p', { class: `loom-help${holding ? ' holding' : ''}`, 'aria-live': 'polite', text: holding || `${t('loom.help')} ${this.padHint()}` }),
          ),
          bag,
          filters, // under the bag, so "down" from the pegs above it lands on a sigil
        ),
        h('div', { class: 'loom-notes' }, ...notes),
      ),
    );
  }

  // ---------------------------------------------------------------- relics tab
  private renderRelics(): void {
    const cloth = h('div', { class: 'loom-cloth relics' });
    this.body.append(cloth);
    const grid = h('div', { class: 'relic-grid' });
    if (this.run.relics.length === 0) grid.append(h('p', { class: 'muted', text: t('loom.noRelics') }));
    for (const id of this.run.relics) {
      const r = getRelic(id);
      grid.append(h('div', { class: 'relic-card', tabindex: 0, 'data-nav': true },
        relicChip(id, 'relic-icon', {}, this.run.relics),
        h('div', { class: 'col', style: { gap: 'var(--sp-0)' } },
          h('b', { text: relicName(id), style: { fontFamily: 'var(--title)' } }),
          h('span', { class: `rlabel rl-${r.rarity}`, text: t(`rarity.${r.rarity}` as StringKey) }),
          r.category === 'cursed' ? h('span', { class: 'small cursed-tag', text: t('relic.cursed') }) : r.category === 'boss' ? h('span', { class: 'small muted', text: t('relic.boss') }) : null,
          h('span', { class: 'small muted', text: relicDesc(id) }),
        ),
      ));
    }
    cloth.append(grid);
    // Relic sets: pieces owned and which bonuses are active.
    for (const p of setProgress(this.run.relics)) {
      cloth.append(h('div', { class: 'set-card', 'data-set': p.set.id, tabindex: 0, 'data-nav': true },
        h('b', { text: t('relic.set', { name: setName(p.set.id), n: p.owned }), style: { color: p.set.color } }),
        h('span', { class: `small ${p.owned >= 2 ? 'set-on' : 'muted'}`, text: t('relic.setBonus2', { text: setBonusText(p.set.id, 2) }) }),
        h('span', { class: `small ${p.owned >= 3 ? 'set-on' : 'muted'}`, text: t('relic.setBonus3', { text: setBonusText(p.set.id, 3) }) }),
      ));
    }
  }
}

/** "Ice on a Burning foe": what sets a reaction off, in the words of the game. */
export function reactionRecipe(r: ReactionDef): string {
  const status = t(`status.${r.requires}` as StringKey);
  if (r.incoming === '*') return t('loom.recipeAny', { status });
  return t('loom.recipe', { list: r.incoming.map((e) => contentName(`sigil.element.${e}`, ELEMENTS[e].name)).join(' / '), status });
}
