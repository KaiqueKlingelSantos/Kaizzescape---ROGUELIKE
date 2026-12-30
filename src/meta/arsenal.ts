import { hashString, Rng } from '../core/rng';
import { GEAR_ECONOMY as E, GEAR_SLOTS, getGear, type GearSlot } from '../data/gear';
import { CHARACTER_BY_ID } from '../data/characters';
import { RARITIES } from '../data/sigils';
import type { Profile } from '../save/save';
import { itemsIn, rollAffixes, savedGear, type GearItem, type WornGear } from '../sim/gearItems';
import type { RunState } from '../sim/run';

/**
 * The arsenal (docs/equipment/PROJETO.md §2, §8): every weapon and piece the profile owns, shared by all heroes, what
 * each hero wears, and the Forge's work on them. Pure functions over the Profile, like `meta/hearth.ts`.
 */
export interface Arsenal {
  items: GearItem[];
  /** What dismantled pieces leave; pays for tempering and reweaving. */
  filings: number;
  /** Counts names given to pieces and weavings made: neither ever repeats. */
  serial: number;
  /** Hero id → slot → uid of the piece worn. */
  loadouts: Record<string, Partial<Record<GearSlot, string>>>;
}

export const emptyArsenal = (): Arsenal => ({ items: [], filings: 0, serial: 0, loadouts: {} });

export function inArsenal(p: Profile, uid: string): GearItem | undefined {
  return p.arsenal.items.find((g) => g.uid === uid);
}

/** What a hero has on, as the pieces themselves. */
export function loadoutOf(p: Profile, hero: string): WornGear {
  const out: WornGear = {};
  for (const [slot, uid] of Object.entries(p.arsenal.loadouts[hero] ?? {})) {
    const it = inArsenal(p, uid);
    if (it) out[slot as GearSlot] = it;
  }
  return out;
}

export function setWorn(p: Profile, hero: string, uid: string): boolean {
  const it = inArsenal(p, uid);
  if (!it) return false;
  p.arsenal.loadouts[hero] = { ...p.arsenal.loadouts[hero], [getGear(it.def).slot]: uid };
  return true;
}

export function undress(p: Profile, hero: string, slot: GearSlot): void {
  const { [slot]: _off, ...rest } = p.arsenal.loadouts[hero] ?? {};
  p.arsenal.loadouts[hero] = rest;
}

/** Heroes that wear this piece. */
export function wearersOf(p: Profile, uid: string): string[] {
  return Object.entries(p.arsenal.loadouts).filter(([, l]) => Object.values(l).includes(uid)).map(([hero]) => hero);
}

export interface Homecoming {
  /** New in the arsenal, as they are named there. */
  found: GearItem[];
  /** Pieces the arsenal had no room for, and the filings they became. */
  scrapped: GearItem[];
  filings: number;
}

/** Plainest first: what goes when there is no room. */
const plainest = (a: GearItem, b: GearItem): number => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity) || a.temper - b.temper;

/** Ends a run for its gear: what was found joins the arsenal, and the hero keeps on what they had on. */
export function bringHome(p: Profile, run: RunState): Homecoming {
  const a = p.arsenal;
  const names = new Map<string, string>();
  const found: GearItem[] = [];
  for (const it of [...itemsIn(run.worn), ...run.gearPack]) {
    if (!run.gearFound.includes(it.uid) || names.has(it.uid)) continue;
    const uid = `a.${++a.serial}`;
    names.set(it.uid, uid);
    found.push({ ...it, uid, rolls: it.rolls.map((r) => ({ ...r })) });
  }
  // The pack lists first what was picked up first.
  found.sort((x, y) => run.gearFound.indexOf([...names].find(([, n]) => n === x.uid)![0]) - run.gearFound.indexOf([...names].find(([, n]) => n === y.uid)![0]));
  a.items.push(...found);
  const worn: Partial<Record<GearSlot, string>> = {};
  for (const slot of GEAR_SLOTS) {
    const it = run.worn[slot];
    const uid = it && (names.get(it.uid) ?? it.uid);
    if (uid && inArsenal(p, uid)) worn[slot] = uid;
  }
  if (Object.keys(worn).length > 0 || a.loadouts[run.character.id]) a.loadouts[run.character.id] = worn;
  const scrapped: GearItem[] = [];
  let filings = 0;
  if (a.items.length > E.room) {
    const loose = a.items.filter((g) => wearersOf(p, g.uid).length === 0).sort(plainest);
    for (const g of loose.slice(0, a.items.length - E.room)) {
      scrapped.push(g);
      filings += dismantleGain(g);
    }
    a.items = a.items.filter((g) => !scrapped.includes(g));
    a.filings += filings;
  }
  return { found: found.filter((g) => !scrapped.includes(g)), scrapped, filings };
}

// ---------------------------------------------------------------- the Forge
const temperStep = (it: GearItem, level: number): number => E.temper[level] * E.scrap[it.rarity];

/** Filings for the next temper level; null at the last. */
export function temperCost(it: GearItem): number | null {
  return it.temper < E.temper.length ? temperStep(it, it.temper) : null;
}

export function dismantleGain(it: GearItem): number {
  let spent = 0;
  for (let i = 0; i < it.temper; i++) spent += temperStep(it, i);
  return E.scrap[it.rarity] + Math.floor(spent / 2);
}

export function reweaveCost(it: GearItem): number {
  return Math.ceil(E.scrap[it.rarity] * E.reweave);
}

function pay(p: Profile, filings: number): boolean {
  if (p.arsenal.filings < filings) return false;
  p.arsenal.filings -= filings;
  return true;
}

/** Turns a piece nobody wears into filings. */
export function dismantle(p: Profile, uid: string): boolean {
  const it = inArsenal(p, uid);
  if (!it || wearersOf(p, uid).length > 0) return false;
  p.arsenal.items = p.arsenal.items.filter((g) => g !== it);
  p.arsenal.filings += dismantleGain(it);
  return true;
}

export function temper(p: Profile, uid: string): boolean {
  const it = inArsenal(p, uid);
  const cost = it && temperCost(it);
  if (!it || !cost || !pay(p, cost)) return false;
  it.temper++;
  return true;
}

/** Rolls one property again, into another. The outcome is set by what was woven before: reloading does not change it. */
export function reweave(p: Profile, uid: string, index: number): boolean {
  const it = inArsenal(p, uid);
  if (!it?.rolls[index] || !pay(p, reweaveCost(it))) return false;
  const rng = new Rng(hashString(`${uid}:${++p.arsenal.serial}`));
  const [next] = rollAffixes(rng, getGear(it.def).slot, 1, it.rolls.map((r) => r.affix));
  it.rolls = it.rolls.map((r, i) => (i === index ? next : r));
  return true;
}

/** The arsenal as a save says it is: known pieces, each once; heroes wear only what is there. */
export function sanitizeArsenal(v: unknown): Arsenal {
  const d = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const whole = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  const items = new Map<string, GearItem>();
  for (const x of Array.isArray(d.items) ? d.items : []) {
    const it = savedGear(x);
    if (it && !items.has(it.uid)) items.set(it.uid, it);
  }
  const loadouts: Arsenal['loadouts'] = {};
  for (const [hero, l] of Object.entries((d.loadouts && typeof d.loadouts === 'object' ? d.loadouts : {}) as Record<string, unknown>)) {
    if (!CHARACTER_BY_ID.has(hero) || !l || typeof l !== 'object') continue;
    const worn: Partial<Record<GearSlot, string>> = {};
    for (const slot of GEAR_SLOTS) {
      const it = items.get((l as Record<string, string>)[slot]);
      if (it && getGear(it.def).slot === slot) worn[slot] = it.uid;
    }
    loadouts[hero] = worn;
  }
  let serial = whole(d.serial);
  for (const uid of items.keys()) serial = Math.max(serial, whole(Number(uid.split('.')[1])));
  return { items: [...items.values()], filings: whole(d.filings), serial, loadouts };
}
