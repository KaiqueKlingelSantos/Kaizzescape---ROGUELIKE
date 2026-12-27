import { describe, expect, it } from 'vitest';
import { RunTracker } from '../src/app/runTracker';
import { CHEST_REWARDS, ECONOMY, ROOMS } from '../src/data/balance';
import { EVENTS } from '../src/data/events';
import { getEnemy } from '../src/data/enemies';
import { LOOT_SIGILS, RARITIES, getSigil } from '../src/data/sigils';
import { Autopilot } from '../src/dev/autopilot';
import { generateRunFloor } from '../src/sim/floorFlow';
import { hasLineOfSight } from '../src/sim/motion';
import { RunState } from '../src/sim/run';
import type { Interactable } from '../src/sim/types';
import { World } from '../src/sim/world';
import { generateFloor, type Floor, type Room } from '../src/world/dungeon';
import { gateTiles } from '../src/world/explore';
import { Tile } from '../src/world/tilemap';
import { DT, forest, record, SINGLE_FOREST, step } from './helpers';

/** Events and root gates in play (docs/biome-exploration/ARCHITECTURE.md §6, §4.3). */
const on = { explore: { seenEvents: [] as string[] } };

function floorWhere(ok: (f: Floor) => boolean): Floor {
  for (let seed = 1; seed < 400; seed++) {
    const f = generateFloor(seed * 7717, forest, undefined, on);
    if (ok(f)) return f;
  }
  throw new Error('no such floor');
}

/** Everything the Star Table can unlock: a new profile holds no rare sigil at all. */
const ALL = LOOT_SIGILS.map((s) => s.id);

function worldOn(floor: Floor, character = 'char.kaizz', unlocked = ALL): World {
  return new World(floor, new RunState(floor.seed, character, [], unlocked, 0, SINGLE_FOREST));
}

/** A floor whose event room holds `eventId`, with the hero beside it. */
function atEvent(eventId: string, unlocked = ALL): { w: World; it: Interactable; room: Room } {
  const floor = floorWhere((f) => f.rooms.some((r) => r.type === 'event'));
  const room = floor.rooms.find((r) => r.type === 'event')!;
  room.eventId = eventId;
  const w = worldOn(floor, undefined, unlocked);
  const it = w.interactables.find((i) => i.kind === 'feature' && i.itemId === eventId)!;
  standBy(w, it);
  return { w, it, room };
}

/** A floor with a root gate, with the hero in front of it. */
function atGate(character = 'char.kaizz') {
  const floor = floorWhere((f) => f.forks!.some((k) => k.gated));
  const fork = floor.forks!.find((k) => k.gated)!;
  const w = worldOn(floor, character);
  const it = w.interactables.find((i) => i.itemId === 'event.gate.forest' && i.room === fork.via)!;
  w.player.x = floor.rooms[fork.via].cx + 0.5;
  w.player.y = floor.rooms[fork.via].cy + 0.5;
  step(w, 1);
  return { w, it, fork, tiles: gateTiles(floor.rooms, fork) };
}

function standBy(w: World, it: Interactable): void {
  w.player.x = it.x + 0.9;
  w.player.y = it.y;
  step(w, 1);
}

const option = (w: World, it: Interactable, id: string) => w.rooms.explore.quote(it.id)!.options.find((o) => o.id === id)!;
/** Everything a player owns that an event may touch. */
const purse = (w: World) => JSON.stringify([w.run.gold, w.player.hp, w.run.bag, w.run.loom, w.run.relics, w.run.fusionCatalysts, w.interactables.length, w.rooms.explore.floorRead]);
const fightRooms = (w: World) => w.floor.rooms.filter((r) => r.type === 'combat' || r.type === 'elite');

function enterFight(w: World, room: Room): void {
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 0.5;
  step(w, 2);
}

describe('Events', () => {
  it('every Forest event room holds its event, and no old shrine', () => {
    const { w } = atEvent('event.forest.lamp');
    expect(w.interactables.some((i) => i.kind === 'shrine')).toBe(false);
    expect(new World(generateFloor(3, forest), new RunState(3, 'char.kaizz', [], [], 0, SINGLE_FOREST)).interactables.some((i) => i.kind === 'feature')).toBe(false);
  });

  it('using one asks the presentation for its screen and pays nothing', () => {
    const { w, it } = atEvent('event.forest.lamp');
    const seen = record(w, ['interact']);
    const before = purse(w);
    w.rooms.interact(it);
    expect(seen.interact).toEqual([{ interactable: it }]);
    expect(purse(w)).toBe(before);
    expect(it.used).toBe(false);
  });

  it('the shrine answers before its relics cover the screen, and they open once', () => {
    const { w, it } = atEvent('event.shrine');
    const seen = record(w, ['interact', 'offering']);
    w.player.hp = w.player.maxHp;
    expect(w.rooms.explore.resolve(it.id, 'offer').ok).toBe(true);
    expect(seen.offering).toEqual([{ x: it.x, y: it.y }]);
    step(w, Math.floor(ROOMS.shrineAnswer * 60) - 2);
    expect(seen.interact).toHaveLength(0);
    step(w, 120);
    expect(seen.interact).toHaveLength(1);
    expect((seen.interact[0] as { interactable: Interactable }).interactable.kind).toBe('relicChoice');
  });

  it('a price that cannot be paid changes nothing and says why', () => {
    const { w, it } = atEvent('event.forest.lamp');
    w.run.gold = ECONOMY.sigilPrice.common - 1;
    const before = purse(w);
    expect(option(w, it, 'hang').closed).toBe('gold');
    expect(w.rooms.explore.resolve(it.id, 'hang')).toEqual({ ok: false, reason: 'gold' });
    expect(purse(w)).toBe(before);
    expect(it.used).toBe(false);
  });

  it('a lamp: gold is paid once and the whole floor can be read', () => {
    const { w, it } = atEvent('event.forest.lamp');
    w.run.gold = 100;
    expect(option(w, it, 'hang').costs).toEqual([{ op: 'gold', amount: 35 }]);
    expect(w.rooms.explore.resolve(it.id, 'hang')).toEqual({ ok: true });
    expect(w.run.gold).toBe(65);
    expect(w.rooms.explore.floorRead).toBe(true);
    // Used up: a second answer is refused.
    expect(w.rooms.explore.resolve(it.id, 'coins').ok).toBe(false);
    expect(w.run.gold).toBe(65);
    expect(w.run.eventsSeen).toEqual(['event.forest.lamp']);
  });

  it('the coins: the gold on the screen is the gold received, and one more wave comes', () => {
    const { w, it } = atEvent('event.forest.lamp');
    const effect = option(w, it, 'coins').effects[0];
    expect(effect).toEqual({ op: 'gold', amount: Math.round(CHEST_REWARDS.purseGold * w.stats.goldMul) });
    w.rooms.explore.resolve(it.id, 'coins');
    expect(w.run.gold).toBe(effect.op === 'gold' ? effect.amount : -1);

    const [first, second] = fightRooms(w);
    const [a, b] = [first.waves.length, second.waves.length];
    enterFight(w, first);
    expect(first.waves).toHaveLength(a + 1);
    for (const s of first.waves.at(-1)!) {
      expect(w.map.walkableAt(s.x, s.y)).toBe(true);
      expect(getEnemy(s.enemyId).archetype).not.toBe('boss');
    }
    expect(second.waves).toHaveLength(b);
    // Once: the fight after it is an ordinary one.
    for (const x of w.actors) if (x !== w.player && x.alive) w.killActor(x);
    w.rooms.state[first.index].phase = 'cleared';
    enterFight(w, second);
    expect(second.waves).toHaveLength(b);
  });

  it('a voice: rare sigils or better now, an elite in the next fight', () => {
    const { w, it } = atEvent('event.forest.voice');
    const seen = record(w, ['interact']);
    expect(w.rooms.explore.resolve(it.id, 'answer')).toEqual({ ok: true });
    const offer = w.interactables.at(-1)!;
    expect(offer.kind).toBe('sigilChoice');
    expect(offer.choices).toHaveLength(3);
    expect(new Set(offer.choices).size).toBe(3);
    for (const id of offer.choices) expect(RARITIES.indexOf(getSigil(id).rarity)).toBeGreaterThanOrEqual(RARITIES.indexOf('rare'));
    expect(seen.interact).toEqual([{ interactable: offer }]);
    const room = fightRooms(w).find((r) => r.type === 'combat')!;
    const n = room.waves[0].length;
    enterFight(w, room);
    expect(room.waves[0]).toHaveLength(n + 1);
    expect(room.waves[0].filter((s) => s.elite)).toHaveLength(1);
    expect(w.actors.filter((a) => a.elite)).toHaveLength(1);
  });

  it('a voice promises a new profile only what it can be offered', () => {
    const { w, it } = atEvent('event.forest.voice', []);
    const promised = option(w, it, 'answer').effects[0];
    expect(promised).toEqual({ op: 'sigilChoice', count: 3, min: 'uncommon' });
    w.rooms.explore.resolve(it.id, 'answer');
    const offer = w.interactables.at(-1)!;
    expect(offer.choices).toHaveLength(3);
    for (const id of offer.choices) expect(getSigil(id).rarity).toBe('uncommon');
  });

  it('a voice: health for a catalyst, exactly as quoted', () => {
    const { w, it } = atEvent('event.forest.voice');
    const cost = option(w, it, 'give').costs[0];
    expect(cost).toEqual({ op: 'hpShare', amount: Math.round(w.player.maxHp * ROOMS.shrineHpCost) });
    const hp = w.player.hp;
    w.rooms.explore.resolve(it.id, 'give');
    expect(hp - w.player.hp).toBe(cost.op === 'hpShare' ? cost.amount : -1);
    expect(w.run.fusionCatalysts).toBe(1);
  });

  it('a stone: one sigil of the player\'s choosing turns into a choice above it', () => {
    const { w, it } = atEvent('event.forest.stone');
    w.run.bag.length = 0;
    expect(option(w, it, 'leave').closed).toBe('emptyBag');
    const common = 'sigil.spark_bolt';
    w.run.bag.push(common, 'sigil.heavy_orb');
    expect(option(w, it, 'leave').picks).toEqual([common, 'sigil.heavy_orb']);
    expect(w.rooms.explore.resolve(it.id, 'leave')).toEqual({ ok: false, reason: 'pick' });
    expect(w.rooms.explore.resolve(it.id, 'leave', 'sigil.not_held')).toEqual({ ok: false, reason: 'pick' });
    expect(w.rooms.explore.resolve(it.id, 'leave', 'sigil.heavy_orb')).toEqual({ ok: true });
    expect(w.run.bag).toEqual([common]);
    const offer = w.interactables.at(-1)!;
    expect(offer.choices).toHaveLength(3);
    for (const id of offer.choices) {
      const rank = RARITIES.indexOf(getSigil(id).rarity);
      expect(rank).toBeGreaterThan(RARITIES.indexOf(getSigil('sigil.heavy_orb').rarity));
      expect(rank).toBeLessThanOrEqual(RARITIES.indexOf('epic'));
    }
  });

  it('a stone: takes nothing that has nothing above it', () => {
    const { w, it } = atEvent('event.forest.stone');
    w.run.bag.length = 0;
    w.run.bag.push('sigil.triple_cast');
    expect(option(w, it, 'leave').closed).toBe('noHigher');
  });

  it('a stone: resting heals what it says, and not a hero without a scratch', () => {
    const { w, it } = atEvent('event.forest.stone');
    w.run.gold = 60;
    expect(option(w, it, 'rest').closed).toBe('unhurt');
    w.player.hp = 20;
    const heal = option(w, it, 'rest').effects[0];
    w.rooms.explore.resolve(it.id, 'rest');
    expect(w.player.hp - 20).toBeCloseTo(heal.op === 'healShare' ? heal.amount : -1, 6);
    expect(w.run.gold).toBe(60 - ECONOMY.healPrice);
  });

  it('the shrine keeps its price and prize, and closes when it would take all the hero has', () => {
    const { w, it } = atEvent('event.shrine');
    const cost = Math.round(w.player.maxHp * ROOMS.shrineHpCost);
    const tracker = new RunTracker(w);
    w.player.hp = cost;
    expect(option(w, it, 'offer').closed).toBe('health');
    expect(w.rooms.explore.resolve(it.id, 'offer')).toEqual({ ok: false, reason: 'health' });
    expect(w.player.hp).toBe(cost);
    w.player.hp = cost + 1;
    expect(w.rooms.explore.resolve(it.id, 'offer')).toEqual({ ok: true });
    expect(w.player.hp).toBe(1);
    expect(w.interactables.at(-1)!.kind).toBe('relicChoice');
    expect(w.interactables.at(-1)!.choices).toHaveLength(3);
    // The Blood Price achievement counts it, as it counts the old shrine.
    expect(tracker.facts(false).shrinesAccepted).toBe(1);
  });

  it('nothing that promises a harder fight stays open when only the boss is left', () => {
    const { w, it } = atEvent('event.forest.voice');
    for (const r of fightRooms(w)) w.rooms.state[r.index].phase = 'cleared';
    expect(option(w, it, 'answer').closed).toBe('noFight');
    expect(option(w, it, 'give').closed).toBeNull();
  });

  it('a harder next fight never falls on the boss', () => {
    const { w, it } = atEvent('event.forest.lamp');
    w.rooms.explore.resolve(it.id, 'coins');
    const boss = w.floor.rooms[w.floor.bossRoom];
    enterFight(w, boss);
    expect(boss.waves).toHaveLength(1);
  });

  it('the same seed and the same answers give the same offers', () => {
    const run = () => {
      const { w, it } = atEvent('event.forest.voice');
      w.rooms.explore.resolve(it.id, 'answer');
      const room = fightRooms(w)[0];
      enterFight(w, room);
      return JSON.stringify([w.interactables.at(-1)!.choices, room.waves]);
    };
    expect(run()).toBe(run());
  });

  it('every option of every event can be answered in play', () => {
    for (const e of EVENTS) for (const o of e.options) {
      const at = e.presentation === 'gate' ? atGate() : atEvent(e.id);
      at.w.run.gold = 500;
      at.w.player.hp = at.w.player.maxHp - 1;
      at.w.run.bag.push('sigil.spark_bolt');
      const q = option(at.w, at.it, o.id);
      expect(q.closed, `${e.id} ${o.id}`).toBeNull();
      expect(at.w.rooms.explore.resolve(at.it.id, o.id, q.picks[0]), `${e.id} ${o.id}`).toEqual({ ok: true });
      expect(at.it.used).toBe(true);
    }
  });
});

describe('Root gates', () => {
  it('block walking, flying, shots and sight until they open', () => {
    const { w, it, fork, tiles } = atGate();
    const t = w.map.get(tiles[1].x, tiles[1].y);
    expect(t).toBe(Tile.Gate);
    expect(w.map.isWalkableTile(t)).toBe(false);
    expect(w.map.isFlyableTile(t)).toBe(false);
    expect(w.map.dashablePredicate(t)).toBe(false);
    expect(w.map.isSolidTile(t)).toBe(true);
    const door = w.floor.rooms[fork.via].doors.find((d) => d.toRoom === fork.to)!;
    const [dx, dy] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[door.dir];
    const [x, y] = [tiles[1].x + 0.5, tiles[1].y + 0.5];
    expect(hasLineOfSight(w.map, x - dx, y - dy, x + dx, y + dy)).toBe(false);
    w.rooms.explore.resolve(it.id, 'blood');
    for (const g of tiles) expect(w.map.get(g.x, g.y)).toBe(Tile.DoorOpen);
    expect(hasLineOfSight(w.map, x - dx, y - dy, x + dx, y + dy)).toBe(true);
  });

  it('take a tenth of the hero\'s health, never the last of it', () => {
    const { w, it } = atGate();
    const seen = record(w, ['gateOpened', 'doorsChanged']);
    const cost = Math.round(w.player.maxHp * 0.1);
    expect(option(w, it, 'blood').costs).toEqual([{ op: 'hpShare', amount: cost }]);
    w.player.hp = cost;
    expect(option(w, it, 'blood').closed).toBe('health');
    w.player.hp = w.player.maxHp;
    w.rooms.explore.resolve(it.id, 'blood');
    expect(w.player.hp).toBe(w.player.maxHp - cost);
    expect(seen.gateOpened).toEqual([{ room: it.room, by: 'blood' }]);
    expect(seen.doorsChanged.length).toBeGreaterThan(0);
  });

  it('burn for a hero with fire in the Loom, and the smoke calls one more wave', () => {
    const { w, it } = atGate('char.brann');
    w.run.loom.fill(null);
    expect(option(w, it, 'fire').closed).toBe('element');
    expect(w.rooms.explore.resolve(it.id, 'fire')).toEqual({ ok: false, reason: 'element' });
    w.run.loom[0] = 'sigil.element.fire';
    expect(option(w, it, 'fire').closed).toBeNull();
    w.rooms.explore.resolve(it.id, 'fire');
    const room = fightRooms(w)[0];
    const n = room.waves.length;
    enterFight(w, room);
    expect(room.waves).toHaveLength(n + 1);
  });

  it('are never opened by a spell, a strike or a fight that ends', () => {
    const { w, tiles, fork } = atGate();
    const [x, y] = [tiles[1].x + 0.5, tiles[1].y + 0.5];
    for (const id of ['sigil.element.fire', 'sigil.spark_bolt']) w.run.bag.push(id);
    step(w, 180, { castHeld: true, strikePressed: true, aimX: x, aimY: y });
    w.rooms.tryRevealSecret(x, y, 3);
    const next = w.floor.rooms[fork.to];
    enterFight(w, next);
    for (const a of w.actors) if (a !== w.player && a.alive) w.killActor(a);
    for (const g of tiles) expect(w.map.get(g.x, g.y)).toBe(Tile.Gate);
  });

  it('stay shut during a sealed fight', () => {
    const { w, it } = atGate();
    enterFight(w, fightRooms(w)[0]);
    expect(w.rooms.explore.resolve(it.id, 'blood')).toEqual({ ok: false, reason: 'fighting' });
  });
});

describe('Exploration in a run', () => {
  it('is off unless the run asks for it, and passes on what the run has seen', () => {
    const run = new RunState(77, 'char.kaizz', [], [], 0, SINGLE_FOREST);
    expect(run.explore).toBe(false);
    expect(generateRunFloor(run).forks).toBeUndefined();
    run.explore = true;
    run.eventsSeen.push('event.forest.lamp', 'event.forest.voice', 'event.forest.stone');
    const f = generateRunFloor(run);
    expect(f.forks!.length).toBeGreaterThan(0);
    for (const r of f.rooms) if (r.eventId) expect(r.eventId).toBe('event.shrine');
  });

  it('the plain bot still finishes every floor, and opens no gate', () => {
    for (let i = 0; i < 6; i++) {
      const w = worldOn(generateFloor(9000 + i * 7717, forest, undefined, on));
      const gates = Array.from(w.map.tiles).filter((t) => t === Tile.Gate).length;
      const bot = new Autopilot(w, { godMode: true });
      for (let k = 0; k < 60 * 600 && !w.victory; k++) w.update(DT, bot.next(DT));
      expect(w.victory, `floor ${i}`).toBe(true);
      expect(Array.from(w.map.tiles).filter((t) => t === Tile.Gate)).toHaveLength(gates);
    }
  }, 60_000);
});
