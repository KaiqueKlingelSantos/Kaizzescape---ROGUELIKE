import { describe, expect, it } from 'vitest';
import { BIOME_BY_ID } from '../src/data/biomes';
import { STATUS_INDEX, type ElementId } from '../src/data/elements';
import { getProp, PROP_PLACEMENT, PROP_TABLES, PROPS, type PropKindId, type PropRewardType, type PropSplit } from '../src/data/props';
import { hitPropsCircle, type Prop } from '../src/sim/props';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { readyEnemy, record, step } from './helpers';

/** Ruins objects (docs/world/DESTRUCTIBLE_OBJECTS.md §1.3): reading desk, ink well of light and the prism that splits a spell. */
const ID = 'biome.arcane_ruins';
const biome = BIOME_BY_ID.get(ID)!;
const DESK: PropKindId = 'prop.ruins.reading_desk';
const WELL: PropKindId = 'prop.ruins.ink_well';
const PRISM: PropKindId = 'prop.ruins.unstable_prism';
const seedOf = (i: number) => (i * 2654435761) >>> 0;

function ruins(seed = 4242): World {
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
/** A foe that never acts, so only the prism touches it. */
function idleFoe(w: World, id: string, dx: number, dy = 0) {
  const foe = readyEnemy(w, id, dx, dy);
  foe.ai!.state = 'recover';
  foe.ai!.timer = 99;
  return foe;
}

describe('the unstable prism', () => {
  const SPLIT = () => getProp(PRISM).blast!.effect as PropSplit;
  /** Strikes the prism from `srcX`, `srcY` with a spell of `element` and returns the ticks until it splits it. */
  const strike = (w: World, prism: Prop, elements: ElementId[], srcX: number, srcY: number) => {
    hitPropsCircle(w, prism.x, prism.y, 0.2, 1, elements, srcX, srcY);
    return Math.ceil(prism.def.blast!.fuse * 60) + 1;
  };

  it('marks every ray for its whole fuse, the first one carrying on from the blow', () => {
    const w = ruins();
    const [prism] = stage(w, [{ kind: PRISM, dx: 1.2 }]);
    const ev = record(w, ['telegraph', 'beam', 'propBreak']);
    const ticks = strike(w, prism, ['ice'], prism.x - 1, prism.y);
    const { rays, length, width } = SPLIT();
    expect(prism.def.blast!.fuse).toBeGreaterThanOrEqual(0.6);
    expect(ev.telegraph).toHaveLength(rays);
    const lines = ev.telegraph as unknown as Array<{ id: number; kind: string; angle: number; radius: number; width: number; duration: number }>;
    expect(new Set(lines.map((l) => l.id)).size).toBe(rays);
    for (const l of lines) {
      expect(l).toMatchObject({ kind: 'line', width: width * 2, duration: prism.def.blast!.fuse });
      expect(l.radius).toBeLessThanOrEqual(length);
    }
    expect(lines[0].angle).toBeCloseTo(0);
    // Whoever struck it stands between two rays.
    for (const l of lines) expect(Math.abs(Math.cos(l.angle) + 1)).toBeGreaterThan(0.1);
    step(w, ticks - 3);
    expect(ev.beam).toHaveLength(0);
    step(w, 6);
    expect(ev.beam).toHaveLength(1);
    const { segments } = ev.beam[0] as unknown as { segments: Array<{ x0: number; y0: number; x1: number; y1: number }> };
    segments.forEach((s, i) => expect(Math.hypot(s.x1 - s.x0, s.y1 - s.y0)).toBeCloseTo(lines[i].radius));
    expect(ev.propBreak).toHaveLength(1);
  });

  it('burns foes and hero in a ray once, with the element that struck it, and spares whoever stands between', () => {
    const w = ruins();
    const [prism] = stage(w, [{ kind: PRISM, dx: 1.4 }]);
    const { rays } = SPLIT();
    // Struck along +x: ray 0 runs along +x, and half a step round is a gap.
    const at = (a: number, d: number) => [prism.x + Math.cos(a) * d - w.player.x, prism.y + Math.sin(a) * d - w.player.y] as const;
    const hit = idleFoe(w, 'enemy.barkhide', ...at(0, 2));
    const spared = idleFoe(w, 'enemy.barkhide', ...at(Math.PI / rays, 2.6));
    const before = { hero: w.player.hp, hit: hit.hp, spared: spared.hp };
    const ticks = strike(w, prism, ['ice'], prism.x - 1, prism.y);
    step(w, ticks);
    expect(hit.hp).toBeLessThan(before.hit);
    expect(hit.status.time[STATUS_INDEX.chilled]).toBeGreaterThan(0);
    expect(spared.hp).toBe(before.spared);
    // The hero stood where the blow came from.
    expect(w.player.hp).toBe(before.hero);
  });

  it('hurts a hero who walks into a ray, and never by more than a quarter of their health', () => {
    const w = ruins();
    const [prism] = stage(w, [{ kind: PRISM, dx: 1.4 }]);
    const ticks = strike(w, prism, [], prism.x + 1, prism.y);
    step(w, ticks);
    expect(w.player.hp).toBeLessThan(w.player.maxHp);
    expect(w.player.maxHp - w.player.hp).toBeLessThan(w.player.maxHp * 0.25);
  });

  it('passes the spell on to the next prism and breaks the desks in its way, each paid once', () => {
    const w = ruins();
    const [first, second, desk] = stage(w, [
      { kind: PRISM, dx: 1.4 }, { kind: PRISM, dx: 4 }, { kind: DESK, dx: 2.8, reward: { type: 'mana', amount: 30 } },
    ]);
    const ticks = strike(w, first, ['fire'], first.x - 1, first.y);
    step(w, ticks);
    expect([first.broken, second.broken, desk.broken]).toEqual([true, false, true]);
    expect(second.lit).toMatchObject({ element: 'fire' });
    expect(second.lit!.angle).toBeCloseTo(0);
    step(w, ticks);
    expect(second.broken).toBe(true);
    expect(w.pickups).toHaveLength(1);
    expect(w.propsLeft).toBe(0);
  });
});

describe('the ink well and the reading desk', () => {
  it('the ink well always heals, and the heal waits until it is needed', () => {
    expect(getProp(WELL).rewards).toEqual([{ type: 'heal', weight: 100, min: 0.12, max: 0.12 }]);
    const w = ruins();
    const [well] = stage(w, [{ kind: WELL, dx: 1.2, reward: { type: 'heal', amount: 0.12 } }]);
    hitPropsCircle(w, well.x, well.y, 0.2, 99, [], well.x, well.y);
    step(w, 120);
    expect(w.pickups).toHaveLength(1);
    w.player.hp = w.player.maxHp - 3;
    step(w, 120);
    expect(w.pickups).toHaveLength(0);
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('a desk holds more mana than any other plain object, and fire opens it sooner', () => {
    const mana = (id: PropKindId) => getProp(id).rewards.find((r) => r.type === 'mana')!.weight;
    for (const id of ['prop.forest.cocoon', 'prop.catacombs.votive_jar', 'prop.citadel.war_trunk'] as const) expect(mana(DESK)).toBeGreaterThan(mana(id));
    expect(getProp(DESK).resist.fire).toBeLessThan(0);
  });
});

describe('placement and budget over 1,000 Ruins floors', () => {
  const floors = Array.from({ length: 1000 }, (_, i) => generateFloor(seedOf(i + 9000), biome));
  const all = floors.flatMap((f) => f.props);

  it('uses only Ruins objects, on floor clear of the Unstable Glyphs, clear of doors, the fight center and spawn points', () => {
    const P = PROP_PLACEMENT;
    const table = PROP_TABLES[ID];
    for (const f of floors) {
      const prisms = new Map<number, number>();
      let wells = 0;
      for (const p of f.props) {
        const at = `seed ${f.seed} prop ${p.index}`;
        const room = f.rooms[p.room];
        expect(getProp(p.kind).biome, at).toBe(ID);
        expect(['boss', 'secret', 'shop'], at).not.toContain(room.type);
        expect(f.map.circleFree(p.x, p.y, getProp(p.kind).radius, (t) => t === Tile.Floor), at).toBe(true);
        for (const d of room.doors) for (const t of d.tiles) expect(Math.hypot(t.x + 0.5 - p.x, t.y + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.doorClearance);
        expect(Math.hypot(room.cx + 0.5 - p.x, room.cy + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.centerClearance);
        for (const s of room.spawnPoints) expect(Math.hypot(s.x - p.x, s.y - p.y), at).toBeGreaterThanOrEqual(P.spawnClearance);
        if (p.kind === PRISM) {
          expect(['combat', 'elite'], at).toContain(room.type);
          prisms.set(p.room, (prisms.get(p.room) ?? 0) + 1);
        }
        if (p.kind === WELL) wells++;
      }
      for (const n of prisms.values()) expect(n).toBe(1);
      expect(wells).toBeGreaterThanOrEqual(table.healPerFloor[0]);
      expect(wells).toBeLessThanOrEqual(table.healPerFloor[1]);
      expect(f.props.length).toBeLessThanOrEqual(P.maxPerFloor);
    }
  }, 30_000); // about 3 s alone; the default 5 s is too close on a busy machine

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
    const kinds = [DESK, WELL, PRISM].map((k) => (all.filter((p) => p.kind === k).length / floors.length).toFixed(2));
    const most = Math.max(...floors.flatMap((f) => f.rooms.map((r) => f.props.filter((p) => p.room === r.index).length)));
    console.log(`ruins props per floor ${(all.length / floors.length).toFixed(1)} (desk/well/prism ${kinds.join('/')}, at most ${most} in a room) · gold ${per('gold', true).toFixed(1)} · heal ${(per('heal', true) * 100).toFixed(1)} % · mana ${per('mana', false).toFixed(2)} · boons ${per('boon', false).toFixed(2)} · sigils ${per('sigil', false).toFixed(3)}`);
    expect(per('gold', true)).toBeGreaterThan(24);
    expect(per('gold', true)).toBeLessThan(38);
    expect(per('heal', true)).toBeGreaterThan(0.12);
    expect(per('heal', true)).toBeLessThan(0.3);
    expect(per('sigil', false)).toBeLessThan(0.2);
  });
});
