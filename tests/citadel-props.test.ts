import { describe, expect, it } from 'vitest';
import { BIOME_BY_ID } from '../src/data/biomes';
import { STATUS_INDEX } from '../src/data/elements';
import { getProp, PROP_PLACEMENT, PROP_TABLES, PROPS, type PropKindId, type PropRewardType } from '../src/data/props';
import { hitPropsCircle, type Prop } from '../src/sim/props';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { readyEnemy, record, step } from './helpers';

/** Citadel objects (docs/world/DESTRUCTIBLE_OBJECTS.md §1.2): war trunk, surgeon's basin and the blood cask that bursts. */
const ID = 'biome.crimson_citadel';
const biome = BIOME_BY_ID.get(ID)!;
const TRUNK: PropKindId = 'prop.citadel.war_trunk';
const BASIN: PropKindId = 'prop.citadel.surgeon_basin';
const CASK: PropKindId = 'prop.citadel.blood_cask';
const seedOf = (i: number) => (i * 2654435761) >>> 0;

function citadel(seed = 4242): World {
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
/** Strikes the cask and returns the ticks until it bursts. */
const light = (w: World, cask: Prop) => {
  hitPropsCircle(w, cask.x, cask.y, 0.2, 1, [], cask.x, cask.y);
  return Math.ceil(cask.def.blast!.fuse * 60) + 1;
};
/** A foe that never acts, so only the ring moves it. */
function idleFoe(w: World, id: string, dx: number, dy = 0) {
  const foe = readyEnemy(w, id, dx, dy);
  foe.ai!.state = 'recover';
  foe.ai!.timer = 99;
  return foe;
}

describe('the blood cask', () => {
  it('warns on the ground for its whole fuse, then hurts foes and hero and leaves foes bleeding', () => {
    const w = citadel();
    const [cask] = stage(w, [{ kind: CASK, dx: 1.2 }]);
    const foe = idleFoe(w, 'enemy.barkhide', 2.4);
    const ev = record(w, ['telegraph', 'explosion', 'propBreak', 'playerHurt']);
    const before = { hero: w.player.hp, foe: foe.hp };
    const ticks = light(w, cask);
    expect(ev.telegraph).toHaveLength(1);
    expect(ev.telegraph[0] as object).toMatchObject({ radius: cask.def.blast!.radius, duration: cask.def.blast!.fuse });
    expect(cask.def.blast!.fuse).toBeGreaterThanOrEqual(0.6);
    step(w, ticks - 3);
    expect(ev.explosion).toHaveLength(0);
    step(w, 6);
    expect(ev.explosion).toHaveLength(1);
    expect(ev.explosion[0] as object).toMatchObject({ element: 'blood' });
    expect(ev.propBreak).toHaveLength(1);
    expect(ev.playerHurt).toHaveLength(1);
    expect(w.player.hp).toBeLessThan(before.hero);
    // A burst is a mistake the hero survives several times over.
    expect(before.hero - w.player.hp).toBeLessThan(w.player.maxHp * 0.25);
    expect(foe.hp).toBeLessThan(before.foe);
    expect(foe.status.time[STATUS_INDEX.bleeding]).toBeGreaterThan(0);
  });

  it('spares a hero who steps out in time', () => {
    const w = citadel();
    const [cask] = stage(w, [{ kind: CASK, dx: 1.2 }]);
    const ticks = light(w, cask);
    w.player.x = cask.x - cask.def.blast!.radius - 1;
    const hp = w.player.hp;
    step(w, ticks + 5);
    expect(cask.broken).toBe(true);
    expect(w.player.hp).toBe(hp);
  });

  it('lights the next cask and breaks the trunks it reaches, each paid once', () => {
    const w = citadel();
    const [first, second, trunk] = stage(w, [
      { kind: CASK, dx: 4 }, { kind: CASK, dx: 5.8 }, { kind: TRUNK, dx: 4, dy: 1, reward: { type: 'mana', amount: 30 } },
    ]);
    const ticks = light(w, first);
    step(w, ticks);
    expect([first.broken, second.broken, trunk.broken]).toEqual([true, false, true]);
    expect(second.fuse).toBeGreaterThan(0);
    step(w, ticks);
    expect(second.broken).toBe(true);
    expect(w.pickups).toHaveLength(1);
    expect(w.propsLeft).toBe(0);
  });
});

describe("the surgeon's basin and the war trunk", () => {
  it('the basin always heals, and the heal waits until it is needed', () => {
    expect(getProp(BASIN).rewards).toEqual([{ type: 'heal', weight: 100, min: 0.12, max: 0.12 }]);
    const w = citadel();
    const [basin] = stage(w, [{ kind: BASIN, dx: 1.2, reward: { type: 'heal', amount: 0.12 } }]);
    hitPropsCircle(w, basin.x, basin.y, 0.2, 99, [], basin.x, basin.y);
    step(w, 120);
    expect(w.pickups).toHaveLength(1);
    w.player.hp = w.player.maxHp - 3;
    step(w, 120);
    expect(w.pickups).toHaveLength(0);
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('a trunk is the sturdiest plain object so far, and fire opens it sooner', () => {
    const trunk = getProp(TRUNK);
    expect(trunk.hp).toBeGreaterThanOrEqual(getProp('prop.forest.cocoon').hp);
    expect(trunk.hp).toBeLessThanOrEqual(24);
    expect(trunk.resist.fire).toBeLessThan(0);
  });
});

describe('placement and budget over 1,000 Citadel floors', () => {
  const floors = Array.from({ length: 1000 }, (_, i) => generateFloor(seedOf(i + 9000), biome));
  const all = floors.flatMap((f) => f.props);

  it('uses only Citadel objects, on floor clear of the Bloodfont, clear of doors, the fight center and spawn points', () => {
    const P = PROP_PLACEMENT;
    const table = PROP_TABLES[ID];
    for (const f of floors) {
      const casks = new Map<number, number>();
      let basins = 0;
      for (const p of f.props) {
        const at = `seed ${f.seed} prop ${p.index}`;
        const room = f.rooms[p.room];
        expect(getProp(p.kind).biome, at).toBe(ID);
        expect(['boss', 'secret', 'shop'], at).not.toContain(room.type);
        expect(f.map.circleFree(p.x, p.y, getProp(p.kind).radius, (t) => t === Tile.Floor), at).toBe(true);
        for (const d of room.doors) for (const t of d.tiles) expect(Math.hypot(t.x + 0.5 - p.x, t.y + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.doorClearance);
        expect(Math.hypot(room.cx + 0.5 - p.x, room.cy + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.centerClearance);
        for (const s of room.spawnPoints) expect(Math.hypot(s.x - p.x, s.y - p.y), at).toBeGreaterThanOrEqual(P.spawnClearance);
        if (p.kind === CASK) {
          expect(['combat', 'elite'], at).toContain(room.type);
          casks.set(p.room, (casks.get(p.room) ?? 0) + 1);
        }
        if (p.kind === BASIN) basins++;
      }
      for (const n of casks.values()) expect(n).toBe(1);
      expect(basins).toBeGreaterThanOrEqual(table.healPerFloor[0]);
      expect(basins).toBeLessThanOrEqual(table.healPerFloor[1]);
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
    const kinds = [TRUNK, BASIN, CASK].map((k) => (all.filter((p) => p.kind === k).length / floors.length).toFixed(2));
    const most = Math.max(...floors.flatMap((f) => f.rooms.map((r) => f.props.filter((p) => p.room === r.index).length)));
    console.log(`citadel props per floor ${(all.length / floors.length).toFixed(1)} (trunk/basin/cask ${kinds.join('/')}, at most ${most} in a room) · gold ${per('gold', true).toFixed(1)} · heal ${(per('heal', true) * 100).toFixed(1)} % · mana ${per('mana', false).toFixed(2)} · boons ${per('boon', false).toFixed(2)} · sigils ${per('sigil', false).toFixed(3)}`);
    expect(per('gold', true)).toBeGreaterThan(24);
    expect(per('gold', true)).toBeLessThan(38);
    expect(per('heal', true)).toBeGreaterThan(0.12);
    expect(per('heal', true)).toBeLessThan(0.3);
    expect(per('sigil', false)).toBeLessThan(0.2);
  });
});
