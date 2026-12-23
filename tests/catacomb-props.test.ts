import { describe, expect, it } from 'vitest';
import { BIOME_BY_ID } from '../src/data/biomes';
import { getProp, PROP_PLACEMENT, PROP_TABLES, PROPS, type PropKindId, type PropRewardType } from '../src/data/props';
import { hitPropsCircle, type Prop } from '../src/sim/props';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { readyEnemy, record, step } from './helpers';

/** Catacomb objects (docs/world/DESTRUCTIBLE_OBJECTS.md §2): votive jar, candle shrine and the bell that shoves. */
const ID = 'biome.abyssal_catacombs';
const biome = BIOME_BY_ID.get(ID)!;
const JAR: PropKindId = 'prop.catacombs.votive_jar';
const SHRINE: PropKindId = 'prop.catacombs.candle_shrine';
const BELL: PropKindId = 'prop.catacombs.cracked_bell';
const seedOf = (i: number) => (i * 2654435761) >>> 0;

function catacombs(seed = 4242): World {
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
const ring = (w: World, bell: Prop) => {
  hitPropsCircle(w, bell.x, bell.y, 0.2, 1, [], bell.x, bell.y);
  return Math.ceil(bell.def.blast!.fuse * 60) + 1;
};
const away = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** A foe that never acts, so only the ring moves it. */
function idleFoe(w: World, id: string, dx: number, dy = 0) {
  const foe = readyEnemy(w, id, dx, dy);
  foe.ai!.state = 'recover';
  foe.ai!.timer = 99;
  return foe;
}

describe('the cracked bell', () => {
  it('warns, then shoves foes and hero away without hurting anyone', () => {
    const w = catacombs();
    const [bell] = stage(w, [{ kind: BELL, dx: 1.2 }]);
    const foe = idleFoe(w, 'enemy.thornling', 2.4);
    const ev = record(w, ['telegraph', 'propToll', 'propBreak', 'playerHurt', 'explosion']);
    const before = { hero: away(w.player, bell), foe: away(foe, bell), heroHp: w.player.hp, foeHp: foe.hp };
    const ticks = ring(w, bell);
    expect(ev.telegraph).toHaveLength(1);
    expect((ev.telegraph[0] as { radius: number; duration: number })).toMatchObject({ radius: bell.def.blast!.radius, duration: bell.def.blast!.fuse });
    expect(bell.def.blast!.fuse).toBeGreaterThanOrEqual(0.6);
    step(w, ticks - 3);
    expect(ev.propToll).toHaveLength(0);
    step(w, 60);
    expect(ev.propToll).toHaveLength(1);
    expect(ev.propBreak).toHaveLength(1);
    expect(ev.explosion).toHaveLength(0);
    expect(away(foe, bell)).toBeGreaterThan(before.foe + 1);
    expect(away(w.player, bell)).toBeGreaterThan(before.hero + 1);
    expect([w.player.hp, foe.hp]).toEqual([before.heroHp, before.foeHp]);
    expect(ev.playerHurt).toHaveLength(0);
  });

  it('moves heavy foes less, and spares a dashing hero, a foe behind a wall and one out of reach', () => {
    const w = catacombs();
    const [bell] = stage(w, [{ kind: BELL, dx: 1.2 }]);
    const heavy = idleFoe(w, 'enemy.barkhide', 2.4);
    const far = idleFoe(w, 'enemy.thornling', 1.2, bell.def.blast!.radius + 1.2);
    const room = w.floor.rooms[w.floor.startRoom];
    // The wall row leaves the heavy foe's own body free.
    const hidden = idleFoe(w, 'enemy.thornling', 1.2, -3);
    const wall = (Math.floor(hidden.y) + 1) * w.map.width;
    for (let x = room.x; x < room.x + room.w; x++) w.map.tiles[wall + x] = Tile.Wall;
    const at = { heavy: heavy.x, far: { x: far.x, y: far.y }, hidden: { x: hidden.x, y: hidden.y }, hero: { x: w.player.x, y: w.player.y } };
    const ticks = ring(w, bell);
    w.player.invuln = 5;
    step(w, ticks + 60);
    expect(bell.broken).toBe(true);
    expect(heavy.x - at.heavy).toBeGreaterThan(0.1);
    expect(heavy.x - at.heavy).toBeLessThan(0.8);
    expect(away(far, at.far)).toBeLessThan(0.05);
    expect(away(hidden, at.hidden)).toBeLessThan(0.05);
    expect(away(w.player, at.hero)).toBeLessThan(0.05);
  });

  it('never pushes anyone into a wall', () => {
    const w = catacombs();
    const room = w.floor.rooms[w.floor.startRoom];
    w.player.x = room.x + room.w - 1;
    const [bell] = stage(w, [{ kind: BELL, dx: -1 }]);
    step(w, ring(w, bell) + 60);
    expect(w.map.circleFree(w.player.x, w.player.y, w.player.radius, w.map.walkablePredicate)).toBe(true);
  });

  it('shatters the jars its ring reaches, each paid once', () => {
    const w = catacombs();
    const [bell, near, far] = stage(w, [
      { kind: BELL, dx: 3 }, { kind: JAR, dx: 4.5, reward: { type: 'mana', amount: 30 } }, { kind: JAR, dx: 3, dy: 3 + getProp(BELL).blast!.radius },
    ]);
    step(w, ring(w, bell));
    expect([bell.broken, near.broken, far.broken]).toEqual([true, true, false]);
    expect(w.pickups).toHaveLength(1);
    expect(w.propsLeft).toBe(1);
  });
});

describe('the candle shrine and the votive jar', () => {
  it('the shrine always heals, and the heal waits until it is needed', () => {
    expect(getProp(SHRINE).rewards).toEqual([{ type: 'heal', weight: 100, min: 0.12, max: 0.12 }]);
    const w = catacombs();
    const [shrine] = stage(w, [{ kind: SHRINE, dx: 1.2, reward: { type: 'heal', amount: 0.12 } }]);
    hitPropsCircle(w, shrine.x, shrine.y, 0.2, 99, [], shrine.x, shrine.y);
    step(w, 120);
    expect(w.pickups).toHaveLength(1);
    w.player.hp = w.player.maxHp - 3;
    step(w, 120);
    expect(w.pickups).toHaveLength(0);
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('a jar breaks to two weave strikes at most, and its own elements decide how easily', () => {
    const jar = getProp(JAR);
    expect(jar.hp).toBeLessThanOrEqual(getProp('prop.forest.cocoon').hp);
    expect(Object.keys(jar.resist).length).toBeGreaterThan(0);
  });
});

describe('placement and budget over 1,000 Catacomb floors', () => {
  const floors = Array.from({ length: 1000 }, (_, i) => generateFloor(seedOf(i + 9000), biome));
  const all = floors.flatMap((f) => f.props);

  it('uses only Catacomb objects, on dry floor, clear of doors, the fight center and spawn points', () => {
    const P = PROP_PLACEMENT;
    const table = PROP_TABLES[ID];
    for (const f of floors) {
      const bells = new Map<number, number>();
      let shrines = 0;
      for (const p of f.props) {
        const at = `seed ${f.seed} prop ${p.index}`;
        const room = f.rooms[p.room];
        expect(getProp(p.kind).biome, at).toBe(ID);
        expect(['boss', 'secret', 'shop'], at).not.toContain(room.type);
        expect(f.map.circleFree(p.x, p.y, getProp(p.kind).radius, (t) => t === Tile.Floor), at).toBe(true);
        for (const d of room.doors) for (const t of d.tiles) expect(Math.hypot(t.x + 0.5 - p.x, t.y + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.doorClearance);
        expect(Math.hypot(room.cx + 0.5 - p.x, room.cy + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.centerClearance);
        for (const s of room.spawnPoints) expect(Math.hypot(s.x - p.x, s.y - p.y), at).toBeGreaterThanOrEqual(P.spawnClearance);
        if (p.kind === BELL) {
          expect(['combat', 'elite'], at).toContain(room.type);
          bells.set(p.room, (bells.get(p.room) ?? 0) + 1);
        }
        if (p.kind === SHRINE) shrines++;
      }
      for (const n of bells.values()) expect(n).toBe(1);
      expect(shrines).toBeGreaterThanOrEqual(table.healPerFloor[0]);
      expect(shrines).toBeLessThanOrEqual(table.healPerFloor[1]);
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
    const kinds = [JAR, SHRINE, BELL].map((k) => (all.filter((p) => p.kind === k).length / floors.length).toFixed(2));
    const most = Math.max(...floors.flatMap((f) => f.rooms.map((r) => f.props.filter((p) => p.room === r.index).length)));
    console.log(`catacomb props per floor ${(all.length / floors.length).toFixed(1)} (jar/shrine/bell ${kinds.join('/')}, at most ${most} in a room) · gold ${per('gold', true).toFixed(1)} · heal ${(per('heal', true) * 100).toFixed(1)} % · mana ${per('mana', false).toFixed(2)} · boons ${per('boon', false).toFixed(2)} · sigils ${per('sigil', false).toFixed(3)}`);
    expect(per('gold', true)).toBeGreaterThan(24);
    expect(per('gold', true)).toBeLessThan(38);
    expect(per('heal', true)).toBeGreaterThan(0.12);
    expect(per('heal', true)).toBeLessThan(0.3);
    expect(per('sigil', false)).toBeLessThan(0.2);
  });
});
