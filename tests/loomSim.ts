import { hasStatus, speedFactor } from '../src/combat/damage';
import { SIGILS, type Rarity } from '../src/data/sigils';
import type { GearItem } from '../src/sim/gearItems';
import type { Actor } from '../src/sim/types';
import { DT, makeWorld, readyEnemy } from './helpers';

/**
 * Measures what a Loom does to training dummies, with the real compiler and the real World (nothing is modelled).
 * Used by the opt-in `npm run probe:loom` and by the balance regression tests.
 *
 * The dummies cannot die, resist nothing and never attack; they walk back to their post at a Thornling's speed, so
 * slows, roots and pulls show. What it cannot tell: how a Loom feels, how safe it keeps the player, or how much
 * overkill is lost on foes that do die (a pack of immortal foes flatters every area effect).
 */
export interface LoomSimOptions {
  hero?: string;
  /** Six foes standing close together instead of one. */
  pack?: boolean;
  /** Six foes in a ring around the hero, `distance` metres away. */
  surround?: boolean;
  /** The foes keep walking up to the player and back (2 to 6 m) instead of holding a post: zones and slow bolts miss. */
  walking?: boolean;
  /** Metres to the first foe (default 5, or 1.8 when the Loom has shards that circle the player). */
  distance?: number;
  /** Seconds that are not measured (statuses build up), then seconds that are. */
  warm?: number;
  duration?: number;
  /** The hero's own health: prices paid in blood run out (default: more than can be spent). */
  realHealth?: boolean;
  /** Keeps the hero's stats but switches the trait off. */
  noTrait?: boolean;
  /** Dash every n ticks (0 = never). */
  dashEvery?: number;
  relics?: string[];
  /** Sigil paths taken before the measurement. */
  paths?: string[];
  /** Worn while measuring. */
  gear?: readonly GearItem[];
  /** Only spells (the default), only the weapon's sequence, only its gathered blow, or sequence and spells together. */
  play?: 'cast' | 'strike' | 'gather' | 'both';
  /** Share of its health the hero fights at (with `gear`; default 0.9, so that healing shows). */
  health?: number;
}

export interface LoomSimResult {
  dps: number;
  /** Damage per point of mana spent (Infinity never: 0 when nothing was spent). */
  damagePerMana: number;
  casts: number;
  reactionsPerSecond: number;
  /** Health paid per second (Blood Tithe, blood price). */
  healthPerSecond: number;
  /** Most player projectiles, zones, traps and shards alive at once. */
  peakObjects: number;
  /** Share of the measured time the first foe could not act (frozen or stunned). */
  locked: number;
  /** Health given back per second, whether or not it was missing. */
  healPerSecond: number;
}

/** Offsets of the pack from the first foe (m): a loose ring one Rune Burst covers. */
export const PACK: ReadonlyArray<readonly [number, number]> = [[0, 0], [1.3, 0.1], [-1.1, 0.8], [0.3, 1.5], [0.2, -1.5], [1.5, 1.4]];

export function simulateLoom(loom: ReadonlyArray<string | null>, o: LoomSimOptions = {}): LoomSimResult {
  const w = makeWorld(4242, { character: o.hero ?? 'char.kaizz' });
  w.hitStopEnabled = false;
  if (o.noTrait) (w.run as { character: unknown }).character = { ...w.run.character, trait: { kind: 'none' } };
  for (const r of o.relics ?? []) w.run.addRelic(r);
  w.run.loom = [...loom];
  for (const id of o.paths ?? []) if (!w.run.takePath(id)) throw new Error(`Cannot take ${id}`);
  w.run.recompile();
  for (const it of o.gear ?? []) w.run.equip(it);
  const p = w.player;
  const orbits = w.run.compiled.casts.some((c) => c.nodes.some((n) => n.kind === 'orbital'));
  const distance = o.distance ?? (orbits ? 1.8 : 5);
  const ring = PACK.map((_, i) => [Math.cos((i * Math.PI) / 3) * distance - distance, Math.sin((i * Math.PI) / 3) * distance] as const);
  const foes = (o.surround ? ring : o.pack ? PACK : PACK.slice(0, 1)).map(([dx, dy]) => {
    const a: Actor = readyEnemy(w, 'enemy.thornling', distance + dx, dy);
    a.def = { ...a.def!, resist: {}, knockbackResist: 0, attacks: [] };
    a.hp = a.maxHp = 1e12;
    a.poise = a.maxPoise = 1e12;
    a.armor = 0;
    a.ai!.state = 'stagger';
    a.ai!.timer = 1e9;
    return { a, x: a.x, y: a.y, near: true };
  });

  const play = o.play ?? 'cast';
  let holding = false;
  const warm = o.warm ?? 8;
  const duration = o.duration ?? 20;
  let measuring = false;
  let damage = 0, mana = 0, casts = 0, reactions = 0, paid = 0, healed = 0, peak = 0, lockedTicks = 0;
  w.events.on('hit', (h) => { if (measuring && !h.toPlayer) damage += h.amount; });
  w.events.on('cast', (c) => { if (measuring) { mana += c.mana; casts++; } });
  w.events.on('hpPaid', (h) => { if (measuring) paid += h.amount; });
  w.events.on('reaction', () => { if (measuring) reactions++; });
  const ticks = Math.round((warm + duration) / DT);
  for (let t = 0; t < ticks; t++) {
    measuring = t * DT >= warm;
    p.invuln = 1e9;
    for (const f of foes) {
      const end = !o.walking ? 0 : f.near ? 2 - distance : 6 - distance;
      const dx = f.x + end - f.a.x;
      const dy = f.y - f.a.y;
      const d = Math.hypot(dx, dy);
      if (o.walking && d < 0.2) f.near = !f.near;
      if (d <= 0) continue;
      const k = Math.min(1, (3.4 * speedFactor(f.a) * DT) / d);
      f.a.x += dx * k;
      f.a.y += dy * k;
    }
    const aim = foes[0].a;
    if (measuring && (hasStatus(aim, 'frozen') || hasStatus(aim, 'stunned'))) lockedTicks++;
    // A gathered blow: held until its charge is full, then let go; pressed again once the hero is free.
    const press: boolean = play === 'gather' ? w.swing.phase === 'idle' && !holding : play !== 'cast';
    holding = play === 'gather' && (press || (holding && w.swing.gathered < 1));
    // The game keeps health within the hero's stats, so what was spent is given back before every tick.
    if (!o.realHealth) p.hp = p.maxHp * (o.health ?? (o.gear ? 0.9 : 1));
    const before = p.hp;
    // Whoever fights with a weapon goes after a foe knocked away, and steps back from one too near.
    const dx = aim.x - p.x, dy = aim.y - p.y, away = Math.hypot(dx, dy) || 1;
    const go = play === 'cast' || Math.abs(away - distance) < 0.25 ? 0 : Math.sign(away - distance);
    w.update(DT, {
      moveX: (go * dx) / away, moveY: (go * dy) / away, aimX: aim.x, aimY: aim.y, castHeld: play === 'cast' || play === 'both', castPressed: false, strikePressed: press, strikeHeld: holding,
      dashPressed: !!o.dashEvery && t % o.dashEvery === 0, interactPressed: false,
    });
    if (measuring) healed += p.hp - before;
    peak = Math.max(peak, w.activeProjectiles + w.orbitals.length + w.traps.length + w.areas.length);
  }
  return {
    dps: damage / duration, damagePerMana: mana > 0 ? damage / mana : 0, casts,
    reactionsPerSecond: reactions / duration, healthPerSecond: paid / duration, peakObjects: peak,
    locked: lockedTicks / (duration / DT), healPerSecond: (healed + paid) / duration,
  };
}

/** `fire arc_chain` for `['sigil.element.fire', 'sigil.arc_chain']`: the short form used in reports and tests. */
export const loomOf = (text: string): string[] => text.split(' ').map((s) => {
  const id = [`sigil.${s}`, `sigil.element.${s}`, s].find((i) => SIGILS.some((d) => d.id === i));
  if (!id) throw new Error(`No sigil "${s}"`);
  return id;
});
export const shortLoom = (loom: ReadonlyArray<string | null>): string => loom.map((s) => (s ?? '-').replace('sigil.element.', '').replace('sigil.', '')).join(' ');

const RANK: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
/** A Loom is as rare as its rarest sigil. */
export function loomRarity(loom: readonly string[]): Rarity {
  return RANK[Math.max(...loom.map((id) => RANK.indexOf(SIGILS.find((s) => s.id === id)!.rarity)))];
}
