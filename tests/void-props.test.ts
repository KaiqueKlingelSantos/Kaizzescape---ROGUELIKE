import { describe, expect, it } from 'vitest';
import { BIOME_BY_ID } from '../src/data/biomes';
import { CHARACTERS } from '../src/data/characters';
import { getProp, PROP_PLACEMENT, PROP_TABLES, PROPS, type PropKindId, type PropRewardType, type PropCollapse } from '../src/data/props';
import { hitPropsCircle, type Prop } from '../src/sim/props';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { readyEnemy, record, step } from './helpers';

/** Void objects (docs/world/DESTRUCTIBLE_OBJECTS.md §1.4): thread spool, star seed and the knot that pulls before it bursts. */
const ID = 'biome.void_dimension';
const biome = BIOME_BY_ID.get(ID)!;
const SPOOL: PropKindId = 'prop.void.thread_spool';
const SEED: PropKindId = 'prop.void.star_seed';
const KNOT: PropKindId = 'prop.void.collapsing_knot';
const seedOf = (i: number) => (i * 2654435761) >>> 0;

function nowhere(seed = 4242): World {
  return new World(generateFloor(seed, biome), new RunState(seed, 'char.kaizz', [], [], 0, [{ biomeId: ID, kind: 'floor' as const }]));
}

/** Leaves only `list` standing, each `dx`, `dy` from the hero; the reward is nothing unless given. */
function stage(w: World, list: Array<{ kind: PropKindId; dx: number; dy?: number; reward?: { type: PropRewardType; amount: number } }>): Prop[] {
  w.props.length = 0;
  list.forEach(({ kind, dx, dy = 0, reward }, index) => {
    const def = getProp(kind);
    w.props.push({ index, kind, x: w.player.x + dx, y: w.player.y + dy, room: w.floor.startRoom, angle: 0, reward: { type: 'none', amount: 0, boon: null, ...reward }, def, hp: def.hp, broken: false, fuse: -1 });
  });
  w.propsLeft = w.props.length;
  return w.props;
}
/** A foe that never acts, so only the knot touches it. */
function idleFoe(w: World, id: string, dx: number, dy = 0) {
  const foe = readyEnemy(w, id, dx, dy);
  foe.ai!.state = 'recover';
  foe.ai!.timer = 99;
  return foe;
}

describe('the collapsing knot', () => {
  const blast = () => getProp(KNOT).blast!;
  const effect = () => blast().effect as PropCollapse;
  const light = (w: World, knot: Prop) => { hitPropsCircle(w, knot.x, knot.y, 0.2, 1, [], knot.x, knot.y); return Math.ceil(blast().fuse * 60) + 1; };
  const away = (knot: Prop, a: { x: number; y: number }) => Math.hypot(a.x - knot.x, a.y - knot.y);

  it('warns with one ring for its whole fuse, then bursts once', () => {
    const w = nowhere();
    const [knot] = stage(w, [{ kind: KNOT, dx: 6 }]);
    const ev = record(w, ['telegraph', 'explosion', 'propBreak']);
    const ticks = light(w, knot);
    expect(blast().fuse).toBeGreaterThanOrEqual(0.6);
    expect(ev.telegraph).toEqual([expect.objectContaining({ kind: 'circle', radius: blast().radius, duration: blast().fuse })]);
    step(w, ticks - 3);
    expect(ev.explosion).toHaveLength(0);
    step(w, 6);
    expect(ev.explosion).toHaveLength(1);
    expect(ev.propBreak).toHaveLength(1);
  });

  it('pulls foes and hero in while it burns, then hurts both and throws the foes out', () => {
    const w = nowhere();
    const [knot] = stage(w, [{ kind: KNOT, dx: 2.4 }]);
    const foe = idleFoe(w, 'enemy.unthreaded_weaver', 2.4, 2);
    foe.hp = foe.maxHp = 200;
    const start = { hero: away(knot, w.player), foe: away(knot, foe), hp: foe.hp };
    const ticks = light(w, knot);
    step(w, ticks - 4);
    const drawn = { hero: away(knot, w.player), foe: away(knot, foe) };
    expect(drawn.hero).toBeLessThan(start.hero - 0.8);
    expect(drawn.foe).toBeLessThan(start.foe - 0.5);
    // Never through the middle: they stop beside it.
    expect(drawn.hero).toBeGreaterThan(0.6);
    expect(foe.hp).toBe(start.hp);
    step(w, 30);
    expect(foe.hp).toBeLessThan(start.hp);
    expect(away(knot, foe)).toBeGreaterThan(drawn.foe + 0.5);
    expect(w.player.hp).toBeLessThan(w.player.maxHp);
    expect(w.player.maxHp - w.player.hp).toBeLessThan(w.player.maxHp * 0.25);
  });

  it('can always be walked out of: the pull is well below the slowest hero', () => {
    for (const c of CHARACTERS) expect(effect().pull, c.id).toBeLessThan(c.stats.moveSpeed * 0.6);
    const w = nowhere();
    const [knot] = stage(w, [{ kind: KNOT, dx: 1 }]);
    const ticks = light(w, knot);
    step(w, ticks, { moveX: -1 });
    expect(away(knot, w.player)).toBeGreaterThan(blast().radius);
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('leaves alone whoever is out of reach, behind a wall, or still arriving', () => {
    const w = nowhere();
    const [knot] = stage(w, [{ kind: KNOT, dx: 6 }]);
    const far = { x: w.player.x, y: w.player.y };
    const arriving = idleFoe(w, 'enemy.unthreaded_weaver', 6, 1.8);
    arriving.ai!.state = 'spawning';
    const at = { x: arriving.x, y: arriving.y };
    light(w, knot);
    step(w, 20);
    expect({ x: w.player.x, y: w.player.y }).toEqual(far);
    expect({ x: arriving.x, y: arriving.y }).toEqual(at);
    // A wall between: every tile of the column at the knot's side.
    const w2 = nowhere();
    const [k2] = stage(w2, [{ kind: KNOT, dx: 2.5 }]);
    const cx = Math.floor(w2.player.x + 1.25);
    for (let y = 0; y < w2.map.height; y++) w2.map.tiles[y * w2.map.width + cx] = Tile.Wall;
    const x = w2.player.x;
    const ticks = light(w2, k2);
    step(w2, ticks);
    expect(w2.player.x).toBeCloseTo(x);
    expect(w2.player.hp).toBe(w2.player.maxHp);
  });

  it('sets off the next knot and breaks the spools it reaches, each paid once', () => {
    const w = nowhere();
    const [first, second, spool] = stage(w, [{ kind: KNOT, dx: 5 }, { kind: KNOT, dx: 7.4 }, { kind: SPOOL, dx: 5, dy: 1.6, reward: { type: 'mana', amount: 30 } }]);
    const ticks = light(w, first);
    step(w, ticks);
    expect([first.broken, second.broken, spool.broken]).toEqual([true, false, true]);
    step(w, ticks);
    expect(second.broken).toBe(true);
    expect(w.pickups).toHaveLength(1);
    expect(w.propsLeft).toBe(0);
  });
});

describe('the star seed and the thread spool', () => {
  it('the star seed always heals, and the heal waits until it is needed', () => {
    expect(getProp(SEED).rewards).toEqual([{ type: 'heal', weight: 100, min: 0.12, max: 0.12 }]);
    const w = nowhere();
    const [seed] = stage(w, [{ kind: SEED, dx: 1.2, reward: { type: 'heal', amount: 0.12 } }]);
    hitPropsCircle(w, seed.x, seed.y, 0.2, 99, [], seed.x, seed.y);
    step(w, 120);
    expect(w.pickups).toHaveLength(1);
    w.player.hp = w.player.maxHp - 3;
    step(w, 120);
    expect(w.pickups).toHaveLength(0);
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('a spool holds more boons than any other plain object, and fire opens it sooner', () => {
    const boon = (id: PropKindId) => getProp(id).rewards.find((r) => r.type === 'boon')!.weight;
    for (const t of Object.values(PROP_TABLES)) if (t.plainId !== SPOOL) expect(boon(SPOOL)).toBeGreaterThan(boon(t.plainId));
    expect(getProp(SPOOL).resist.fire).toBeLessThan(0);
  });
});

describe('placement and budget over 1,000 Void floors', () => {
  const floors = Array.from({ length: 1000 }, (_, i) => generateFloor(seedOf(i + 12000), biome));
  const all = floors.flatMap((f) => f.props);

  it('uses only Void objects, on floor clear of the Null Rifts, clear of doors, the fight center and spawn points', () => {
    const P = PROP_PLACEMENT;
    const table = PROP_TABLES[ID];
    for (const f of floors) {
      const knots = new Map<number, number>();
      let seeds = 0;
      for (const p of f.props) {
        const at = `seed ${f.seed} prop ${p.index}`;
        const room = f.rooms[p.room];
        expect(getProp(p.kind).biome, at).toBe(ID);
        expect(['boss', 'secret', 'shop'], at).not.toContain(room.type);
        expect(f.map.circleFree(p.x, p.y, getProp(p.kind).radius, (t) => t === Tile.Floor), at).toBe(true);
        for (const d of room.doors) for (const t of d.tiles) expect(Math.hypot(t.x + 0.5 - p.x, t.y + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.doorClearance);
        expect(Math.hypot(room.cx + 0.5 - p.x, room.cy + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.centerClearance);
        for (const s of room.spawnPoints) expect(Math.hypot(s.x - p.x, s.y - p.y), at).toBeGreaterThanOrEqual(P.spawnClearance);
        if (p.kind === KNOT) {
          expect(['combat', 'elite'], at).toContain(room.type);
          knots.set(p.room, (knots.get(p.room) ?? 0) + 1);
        }
        if (p.kind === SEED) seeds++;
      }
      for (const n of knots.values()) expect(n).toBe(1);
      expect(seeds).toBeGreaterThanOrEqual(table.healPerFloor[0]);
      expect(seeds).toBeLessThanOrEqual(table.healPerFloor[1]);
      expect(f.props.length).toBeLessThanOrEqual(P.maxPerFloor);
    }
  });

  it('matches each reward table within two points', () => {
    for (const def of PROPS.filter((p) => p.biome === ID)) {
      const mine = all.filter((p) => p.kind === def.id);
      expect(mine.length, def.id).toBeGreaterThan(1000);
      for (const row of def.rewards) {
        const share = mine.filter((p) => p.reward.type === row.type).length / mine.length;
        expect(Math.abs(share - row.weight / 100), `${def.id} ${row.type}`).toBeLessThan(0.02);
      }
    }
  });

  it('stays inside the floor budget', () => {
    const per = (type: PropRewardType, amount: boolean) => all.reduce((s, p) => s + (p.reward.type === type ? (amount ? p.reward.amount : 1) : 0), 0) / floors.length;
    const kinds = [SPOOL, SEED, KNOT].map((k) => (all.filter((p) => p.kind === k).length / floors.length).toFixed(2));
    const most = Math.max(...floors.flatMap((f) => f.rooms.map((r) => f.props.filter((p) => p.room === r.index).length)));
    console.log(`void props per floor ${(all.length / floors.length).toFixed(1)} (spool/seed/knot ${kinds.join('/')}, at most ${most} in a room) · gold ${per('gold', true).toFixed(1)} · heal ${(per('heal', true) * 100).toFixed(1)} % · mana ${per('mana', false).toFixed(2)} · boons ${per('boon', false).toFixed(2)} · sigils ${per('sigil', false).toFixed(3)}`);
    expect(per('gold', true)).toBeGreaterThan(24);
    expect(per('gold', true)).toBeLessThan(38);
    expect(per('heal', true)).toBeGreaterThan(0.12);
    expect(per('heal', true)).toBeLessThan(0.3);
    expect(per('sigil', false)).toBeLessThan(0.2);
  });
});
