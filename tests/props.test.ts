import { describe, expect, it } from 'vitest';
import { BIOMES, BIOME_BY_ID } from '../src/data/biomes';
import { CONTENT_PT } from '../src/data/contentText';
import { getSigil, LOOT_SIGILS, RARITIES } from '../src/data/sigils';
import { BOONS, PROP_PLACEMENT, PROP_TABLES, PROPS, getProp, type PropKindId, type PropRewardType } from '../src/data/props';
import { explode, castBeam } from '../src/sim/deliveries';
import { hitPropsCircle, type Prop } from '../src/sim/props';
import { hasLineOfSight } from '../src/sim/motion';
import { makePacket } from '../src/combat/damage';
import { TEAM_ENEMY, TEAM_PLAYER } from '../src/sim/types';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor, type Floor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { forest, makeWorld, SINGLE_FOREST, readyEnemy, record, step } from './helpers';

/** Destructible objects (docs/world/DESTRUCTIBLE_OBJECTS.md): data, placement, hits, rewards, reward odds. */
const COCOON: PropKindId = 'prop.forest.cocoon';
const BLOOM: PropKindId = 'prop.forest.sap_bloom';
const SWELL: PropKindId = 'prop.forest.sporeswell';
const seedOf = (i: number) => (i * 2654435761) >>> 0;
const FLOORS = Array.from({ length: 400 }, (_, i) => generateFloor(seedOf(i + 1), forest));

/** A world whose start room holds exactly one object of `kind`, `dx` tiles east of the hero, with a fixed reward. */
function staged(kind: PropKindId, reward: { type: PropRewardType; amount: number; boon?: string } = { type: 'gold', amount: 4 }, dx = 3, w = makeWorld(4242)): { w: World; prop: Prop } {
  const def = getProp(kind);
  const prop: Prop = {
    index: 0, kind, x: w.player.x + dx, y: w.player.y, room: w.floor.startRoom, angle: 0, reward: { boon: null, ...reward },
    def, hp: def.hp, broken: false, fuse: -1,
  };
  w.props.length = 0;
  w.props.push(prop);
  w.propsLeft = 1;
  return { w, prop };
}
const breaks = (w: World, p: Prop) => hitPropsCircle(w, p.x, p.y, 0.3, 999, [], p.x, p.y);
const packet = (amount: number, team = TEAM_PLAYER) => makePacket({ amount, sourceTeam: team });

describe('data', () => {
  it('every object belongs to an implemented biome, has a reward table and a Portuguese name', () => {
    for (const p of PROPS) {
      expect(BIOME_BY_ID.has(p.biome), p.id).toBe(true);
      expect(p.hp).toBeGreaterThan(0);
      expect(p.rewards.reduce((s, r) => s + r.weight, 0), `${p.id} weights are percentages`).toBe(100);
      expect(CONTENT_PT[p.id]?.name, p.id).toBeTruthy();
    }
    for (const b of BOONS) expect(CONTENT_PT[b.id]?.name && CONTENT_PT[b.id]?.description, b.id).toBeTruthy();
  });

  it('boons never touch maximum health, dashes or revives (a timed change there would hurt or be farmed)', () => {
    for (const b of BOONS) for (const m of b.modifiers) expect(['maxHp', 'dashCharges', 'revives']).not.toContain(m.stat);
  });
});

describe('placement', () => {
  it('is deterministic, and leaves every other biome, the Prison Heart and the Hearth without objects', () => {
    expect(generateFloor(77, forest).props).toEqual(generateFloor(77, forest).props);
    for (const b of BIOMES) if (!PROP_TABLES[b.id]) expect(generateFloor(77, b).props, b.id).toEqual([]);
  });

  it('never blocks a door, the fight center, a spawn point or another object, and stays off hazards and boss rooms', () => {
    const P = PROP_PLACEMENT;
    for (const f of FLOORS) {
      f.props.forEach((p, i) => {
        const at = `seed ${f.seed} prop ${i}`;
        const room = f.rooms[p.room];
        expect(p.index).toBe(i);
        expect(['boss', 'secret', 'shop'], at).not.toContain(room.type);
        expect(f.map.roomAt(p.x, p.y), at).toBe(room.index);
        expect(f.map.circleFree(p.x, p.y, getProp(p.kind).radius, (t) => t === Tile.Floor), at).toBe(true);
        for (const d of room.doors) for (const t of d.tiles) expect(Math.hypot(t.x + 0.5 - p.x, t.y + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.doorClearance);
        expect(Math.hypot(room.cx + 0.5 - p.x, room.cy + 0.5 - p.y), at).toBeGreaterThanOrEqual(P.centerClearance);
        for (const s of room.spawnPoints) expect(Math.hypot(s.x - p.x, s.y - p.y), at).toBeGreaterThanOrEqual(P.spawnClearance);
        for (let k = 0; k < i; k++) expect(Math.hypot(f.props[k].x - p.x, f.props[k].y - p.y), at).toBeGreaterThanOrEqual(P.spacing);
      });
    }
  });

  it('puts explosive objects in fight rooms only, at most one per room, and one or two healing ones per floor', () => {
    for (const f of FLOORS) {
      const perRoom = new Map<number, number>();
      for (const p of f.props) if (p.kind === SWELL) {
        expect(['combat', 'elite']).toContain(f.rooms[p.room].type);
        perRoom.set(p.room, (perRoom.get(p.room) ?? 0) + 1);
      }
      for (const n of perRoom.values()) expect(n).toBe(1);
      const blooms = f.props.filter((p) => p.kind === BLOOM).length;
      expect(blooms).toBeGreaterThanOrEqual(1);
      expect(blooms).toBeLessThanOrEqual(2);
      expect(f.props.length).toBeLessThanOrEqual(PROP_PLACEMENT.maxPerFloor);
    }
  });
});

describe('hits', () => {
  it('breaks to a strike, an explosion, a beam and a dash; a weak hit only shakes it', () => {
    const strike = staged(COCOON, undefined, 1.6);
    const ev = record(strike.w, ['propHit', 'propBreak']);
    const aim = { aimX: strike.prop.x, aimY: strike.prop.y };
    step(strike.w, 1, { ...aim, strikePressed: true });
    expect(ev.propHit).toHaveLength(1);
    expect(strike.prop.broken).toBe(false);
    step(strike.w, 30, aim);
    step(strike.w, 1, { ...aim, strikePressed: true });
    expect(strike.prop.broken).toBe(true);
    expect(ev.propBreak).toHaveLength(1);

    const boom = staged(COCOON);
    explode(boom.w, boom.prop.x + 1, boom.prop.y, 2, packet(30), 0xffffff);
    expect(boom.prop.broken).toBe(true);

    const beam = staged(COCOON);
    castBeam(beam.w, beam.w.player.x, beam.w.player.y, 1, 0, 8, 0.3, 0, false, 0xffffff, packet(30));
    expect(beam.prop.broken).toBe(true);

    const dash = staged(COCOON);
    step(dash.w, 15, { moveX: 1, dashPressed: true });
    expect(dash.prop.broken).toBe(true);
  });

  it('a strike on an object gives no mana', () => {
    const { w, prop } = staged(COCOON, undefined, 1.6);
    w.ps.mana = 10;
    const regen = w.stats.manaRegen / 60;
    step(w, 1, { aimX: prop.x, aimY: prop.y, strikePressed: true });
    expect(w.ps.mana).toBeCloseTo(10 + regen, 5);
  });

  it('a projectile hits an object once and flies on without spending pierce or bounces', () => {
    const { w, prop } = staged(COCOON);
    prop.hp = 1000;
    const p = w.spawnProjectile({ team: TEAM_PLAYER, x: w.player.x, y: w.player.y, vx: 12, vy: 0, life: 0.5, pierce: 1, bounces: 1, packet: packet(10) })!;
    step(w, 25);
    expect(prop.hp).toBe(990);
    expect(p.x).toBeGreaterThan(prop.x + 0.5);
    expect([p.pierce, p.bounces, p.active]).toEqual([1, 1, true]);
  });

  it('resists by element, and a wall between the blast and the object protects it', () => {
    const { w, prop } = staged(COCOON);
    prop.hp = 100;
    hitPropsCircle(w, prop.x, prop.y, 1, 10, ['fire'], prop.x, prop.y);
    expect(100 - prop.hp).toBeCloseTo(10 * (1 - (prop.def.resist.fire ?? 0)), 5);
    const room = w.floor.rooms[w.floor.startRoom];
    prop.hp = 100;
    prop.x = room.x + 0.5;
    const wallY = prop.y;
    if (!hasLineOfSight(w.map, prop.x - 2, wallY, prop.x, wallY)) hitPropsCircle(w, prop.x - 2, wallY, 4, 10, [], prop.x - 2, wallY);
    expect(prop.hp).toBe(100);
  });

  it('an enemy slam breaks it too', () => {
    const { w, prop } = staged(COCOON, undefined, 4);
    const brute = readyEnemy(w, 'enemy.barkhide', 3, 0);
    for (let i = 0; i < 600 && !prop.broken; i++) { brute.hp = brute.maxHp; w.player.hp = w.player.maxHp; step(w, 1); }
    expect(prop.broken).toBe(true);
  });

  it('nudges the hero around it when walking, and never traps them', () => {
    const { w, prop } = staged(COCOON, undefined, 1.5);
    prop.y += 0.1;
    step(w, 60, { moveX: 1 });
    expect(prop.broken).toBe(false);
    expect(w.player.x).toBeGreaterThan(prop.x + 0.5);
  });
});

describe('the explosive object', () => {
  it('warns before it bursts, hurts both sides once, and lights its neighbors', () => {
    const { w, prop } = staged(SWELL, { type: 'none', amount: 0 }, 1.2);
    const other: Prop = { ...prop, index: 1, x: prop.x + 1.6 };
    w.props.push(other);
    w.propsLeft = 2;
    const foe = readyEnemy(w, 'enemy.barkhide', 2, 0.6);
    foe.ai!.state = 'recover';
    foe.ai!.timer = 99;
    const ev = record(w, ['telegraph', 'propFuse', 'propBreak', 'playerHurt']);
    hitPropsCircle(w, prop.x, prop.y, 0.2, 1, [], prop.x, prop.y);
    hitPropsCircle(w, prop.x, prop.y, 0.2, 1, [], prop.x, prop.y);
    expect(ev.propFuse).toHaveLength(1);
    expect(prop.broken).toBe(false);
    expect((ev.telegraph[0] as { duration: number; radius: number }).duration).toBeGreaterThanOrEqual(0.6);
    expect((ev.telegraph[0] as { radius: number }).radius).toBe(prop.def.blast!.radius);
    step(w, Math.ceil(prop.def.blast!.fuse * 60) + 1);
    expect(prop.broken).toBe(true);
    expect(foe.hp).toBeLessThan(foe.maxHp);
    expect(ev.playerHurt).toHaveLength(1);
    expect(ev.propFuse).toHaveLength(2);
    step(w, Math.ceil(prop.def.blast!.fuse * 60) + 2);
    expect(other.broken).toBe(true);
    expect(ev.propBreak).toHaveLength(2);
  });

  it('can be dodged by walking away after a strike', () => {
    const { w, prop } = staged(SWELL, { type: 'none', amount: 0 }, 1.6);
    step(w, 1, { aimX: prop.x, aimY: prop.y, strikePressed: true });
    expect(prop.fuse).toBeGreaterThan(0);
    step(w, 80, { moveX: -1 });
    expect(prop.broken).toBe(true);
    expect(w.player.hp).toBe(w.player.maxHp);
  });
});

describe('rewards', () => {
  it('pays exactly once, however many hits land in the same tick', () => {
    const { w, prop } = staged(COCOON, { type: 'gold', amount: 4 });
    const ev = record(w, ['propBreak']);
    for (let i = 0; i < 20; i++) breaks(w, prop);
    expect(ev.propBreak).toHaveLength(1);
    expect(w.pickups.reduce((s, k) => s + k.amount, 0)).toBeCloseTo(4 * w.stats.goldMul * w.run.floorGoldMul(), 5);
    expect(w.propsLeft).toBe(0);
    const n = w.pickups.length;
    step(w, 60);
    breaks(w, prop);
    expect(w.pickups.length).toBeLessThanOrEqual(n);
  });

  it('gold goes to the run purse; scatter never touches the combat stream', () => {
    const { w, prop } = staged(COCOON, { type: 'gold', amount: 5 }, 2);
    const twin = makeWorld(4242);
    breaks(w, prop);
    expect(w.rngCombat.next()).toBe(twin.rngCombat.next());
    step(w, 120, { moveX: 1 });
    expect(w.run.gold).toBeGreaterThanOrEqual(5);
  });

  it('a heal waits on the floor until it is needed, and never passes maximum health', () => {
    const { w, prop } = staged(BLOOM, { type: 'heal', amount: 0.12 }, 1.2);
    breaks(w, prop);
    step(w, 60 * 60);
    expect(w.pickups).toHaveLength(1);
    w.player.hp = w.player.maxHp - 3;
    step(w, 120);
    expect(w.pickups).toHaveLength(0);
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('a mana mote refills mana only when some is missing', () => {
    const { w, prop } = staged(COCOON, { type: 'mana', amount: 30 }, 1.2);
    breaks(w, prop);
    step(w, 30);
    expect(w.pickups).toHaveLength(1);
    w.ps.mana = 20;
    step(w, 20);
    expect(w.pickups).toHaveLength(0);
    expect(w.ps.mana).toBeGreaterThanOrEqual(50);
  });

  it('a boon changes a stat for its duration, refreshes without stacking and ends with the floor', () => {
    const boon = BOONS.find((b) => b.modifiers.some((m) => m.stat === 'moveSpeed'))!;
    const { w, prop } = staged(COCOON, { type: 'boon', amount: 0, boon: boon.id }, 1.2);
    const base = w.stats.moveSpeed;
    breaks(w, prop);
    step(w, 60);
    const raised = w.stats.moveSpeed;
    expect(raised).toBeGreaterThan(base);
    w.run.grantBoon(boon.id);
    expect(w.stats.moveSpeed).toBe(raised);
    expect(w.run.boons).toHaveLength(1);
    step(w, Math.ceil(boon.duration * 60) + 2);
    expect(w.stats.moveSpeed).toBe(base);
    w.run.grantBoon(boon.id);
    w.run.clearBoons();
    expect(w.stats.moveSpeed).toBe(base);
  });

  it('a rare sigil is a choice of two through the existing choice dialog', () => {
    // With every sigil unlocked; a young profile that owns no rare one yet is offered what it has (RunState.rollSigilChoices).
    const run = new RunState(4242, 'char.kaizz', [], LOOT_SIGILS.map((s) => s.id), 0, SINGLE_FOREST);
    const { w, prop } = staged(COCOON, { type: 'sigil', amount: 2 }, 3, new World(generateFloor(4242, forest), run));
    const before = w.interactables.length;
    breaks(w, prop);
    expect(w.interactables).toHaveLength(before + 1);
    const it = w.interactables[before];
    expect(it.kind).toBe('sigilChoice');
    expect(it.choices).toHaveLength(2);
    for (const id of it.choices) expect(RARITIES.indexOf(getSigil(id).rarity)).toBeGreaterThanOrEqual(RARITIES.indexOf('rare'));
    const bag = w.run.bag.length;
    expect(w.rooms.choose(it.id, it.choices[0])).toBe(true);
    expect(w.rooms.choose(it.id, it.choices[1])).toBe(false);
    expect(w.run.bag).toHaveLength(bag + 1);
  });

  it('an enemy breaking it still leaves the reward for the hero', () => {
    const { w, prop } = staged(COCOON, { type: 'gold', amount: 4 });
    explode(w, prop.x, prop.y, 1, packet(30, TEAM_ENEMY), 0xffffff);
    expect(prop.broken).toBe(true);
    expect(w.pickups.length).toBeGreaterThan(0);
  });
});

describe('reward odds over many floors', () => {
  const big: Floor[] = Array.from({ length: 2000 }, (_, i) => generateFloor(seedOf(i + 5000), forest));
  const all = big.flatMap((f) => f.props);

  it('match each table within one and a half points', () => {
    for (const def of PROPS.filter((p) => p.biome === forest.id)) {
      const mine = all.filter((p) => p.kind === def.id);
      expect(mine.length, def.id).toBeGreaterThan(1000);
      const total = def.rewards.reduce((s, r) => s + r.weight, 0);
      for (const row of def.rewards) {
        const share = mine.filter((p) => p.reward.type === row.type).length / mine.length;
        expect(Math.abs(share - row.weight / total), `${def.id} ${row.type}`).toBeLessThan(0.015);
      }
    }
  });

  it('stay inside the floor budget: about 30 gold, about one heal, rare sigils rare', () => {
    const per = (f: (p: (typeof all)[number]) => number) => all.reduce((s, p) => s + f(p), 0) / big.length;
    const gold = per((p) => (p.reward.type === 'gold' ? p.reward.amount : 0));
    const heal = per((p) => (p.reward.type === 'heal' ? p.reward.amount : 0));
    const sigils = per((p) => (p.reward.type === 'sigil' ? 1 : 0));
    const boons = per((p) => (p.reward.type === 'boon' ? 1 : 0));
    console.log(`props per floor ${(all.length / big.length).toFixed(1)} · gold ${gold.toFixed(1)} · heal ${(heal * 100).toFixed(1)} % of max HP · boons ${boons.toFixed(2)} · sigils ${sigils.toFixed(3)}`);
    expect(gold).toBeGreaterThan(24);
    expect(gold).toBeLessThan(33);
    expect(heal).toBeGreaterThan(0.12);
    expect(heal).toBeLessThan(0.3);
    // One in a hundred plain objects: about one floor in six (the owner's sketch allowed twice that share).
    expect(sigils).toBeLessThan(0.2);
  });
});
