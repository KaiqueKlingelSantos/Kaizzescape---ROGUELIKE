import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { BOSS_RULES, ENEMY_RULES } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { ELEMENTS, type ElementId } from '../src/data/elements';
import { getEnemy } from '../src/data/enemies';
import { activeRunPlan } from '../src/data/runPlan';
import { Autopilot } from '../src/dev/autopilot';
import { drawGlyphs, tracePrism } from '../src/sim/arena';
import { mostUsedDelivery } from '../src/sim/bossRules';
import { adoptedElement, ruleState } from '../src/sim/enemyRules';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import { RunState } from '../src/sim/run';
import { DMG_DOT, DMG_NO_STATUS, DMG_REACTION, TEAM_ENEMY, TEAM_PLAYER, type Actor } from '../src/sim/types';
import { World } from '../src/sim/world';
import { generateFloor, type Room } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { DT, record, step } from './helpers';

const ruins = BIOMES.find((b) => b.id === 'biome.arcane_ruins')!;
const RUINS_ONLY = [{ biomeId: ruins.id, kind: 'floor' as const }];
const packet = (amount: number, elements: ElementId[] = [], flags = 0, x = 0, y = 0) =>
  makePacket({ amount, sourceTeam: TEAM_PLAYER, elements, flags, critChance: 0, sourceX: x, sourceY: y });

function ruinsWorld(seed = 2026): World {
  return new World(generateFloor(seed, ruins), new RunState(seed, 'char.kaizz', [], [], 0, RUINS_ONLY));
}

function sturdy(w: World): void {
  w.stats.maxHp = 1e6;
  w.player.maxHp = 1e6;
  w.player.hp = 1e6;
}

function placeEnemy(w: World, id: string, x: number, y: number, room: number): Actor {
  const a = w.spawnEnemy(id, x, y, { room });
  a.ai!.state = 'chase';
  a.ai!.timer = 0;
  return a;
}

/**
 * The Ruins boss room with the player parked at its center. The room is marked cleared so the director does
 * not seal it and spawn its own Archivist next to the actors a test places.
 */
function arena(seed = 2026) {
  const w = ruinsWorld(seed);
  sturdy(w);
  const room = w.floor.rooms[w.floor.bossRoom];
  w.rooms.state[room.index].phase = 'cleared';
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 0.5;
  return { w, room };
}

/** Clears a square patch around the room center to plain floor (removes generated crystals and pillars). */
function clearPatch(w: World, room: Room, half: number): void {
  for (let y = room.cy - half; y <= room.cy + half; y++) for (let x = room.cx - half; x <= room.cx + half; x++) w.map.set(x, y, Tile.Floor);
}

/** Steps until `seconds` of sim time have passed (hit stop pauses `world.time` while ticks still run). */
function simFor(w: World, seconds: number): void {
  const end = w.time + seconds;
  while (w.time < end - 1e-9) step(w, 1);
}

const doorDist = (room: Room, x: number, y: number) => Math.min(...room.doors.flatMap((d) => d.tiles.map((t) => Math.hypot(t.x - x, t.y - y))));

describe('Arcane Ruins: data', () => {
  it('is implemented, ends in the Archivist, and is the fourth floor of a normal run', () => {
    expect(ruins.implemented).toBe(true);
    expect(ruins.bossId).toBe('enemy.archivist');
    expect(ruins.hazard).toEqual({ name: 'Unstable Glyph', dps: 10, slow: 0 });
    for (const e of ruins.encounters) expect(getEnemy(e.enemyId).archetype).not.toBe('boss');
    expect(activeRunPlan().map((f) => f.biomeId).slice(0, 4)).toEqual(['biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins']);
  });

  it('every damaging ruins attack is telegraphed (0.35 s; 0.5 s for area and boss hits)', () => {
    const ids = ['enemy.wandering_glyph', 'enemy.prism_sentinel', 'enemy.bibliophage', 'enemy.paper_bird', 'enemy.scribe', 'enemy.archivist'];
    for (const id of ids) {
      const def = getEnemy(id);
      for (const atk of def.attacks) {
        if (atk.damage <= 0) continue;
        const min = def.archetype === 'boss' || atk.kind === 'rootSlam' || atk.kind === 'glyph' ? 0.5 : 0.35;
        expect(atk.telegraph, `${id} ${atk.id}`).toBeGreaterThanOrEqual(min);
      }
    }
    // The glyph trap's own fuse is its telegraph; the Storm read's strikes are warned again when they are called.
    expect(ENEMY_RULES.glyph.fuse).toBeGreaterThanOrEqual(0.35);
    expect(BOSS_RULES.archivist.strikeTelegraph).toBeGreaterThanOrEqual(0.5);
  });

  it('the Archivist has one copy attack per delivery kind and its three reads come first, in order', () => {
    const def = getEnemy('enemy.archivist');
    const mimics = def.attacks.filter((a) => a.mimic).map((a) => a.mimic);
    expect(new Set(mimics).size).toBe(8);
    expect(mimics.length).toBe(8);
    expect(def.attacks.filter((a) => a.grimoire).map((a) => a.id)).toEqual(['atk.school_fire', 'atk.school_ice', 'atk.school_storm']);
  });
});

describe('Wandering Glyph: element adoption', () => {
  function glyph() {
    const { w, room } = arena();
    const a = placeEnemy(w, 'enemy.wandering_glyph', room.cx + 4.5, room.cy + 0.5, room.index);
    a.hp = a.maxHp = 1e5;
    return { w, a };
  }

  it('starts as Arcane; a Fire hit adopts Fire and the next Fire hit deals about a fifth', () => {
    const { w, a } = glyph();
    const ev = record(w, ['glyphAdopt']);
    expect(adoptedElement(a)).toBe('arcane');
    expect(applyDamage(w, a, packet(10, ['fire']))).toBeCloseTo(10, 5);
    expect(adoptedElement(a)).toBe('fire');
    expect(ev.glyphAdopt).toEqual([{ actorId: a.id, x: a.x, y: a.y, element: 'fire' }]);
    expect(applyDamage(w, a, packet(10, ['fire']))).toBeCloseTo(10 * (1 - ENEMY_RULES.adoptResist), 5);
  });

  it('an Ice hit then lands at the old resistance and swaps it to Ice; Fire lands at full again', () => {
    const { w, a } = glyph();
    applyDamage(w, a, packet(10, ['fire']));
    expect(applyDamage(w, a, packet(10, ['ice']))).toBeCloseTo(10, 5);
    expect(adoptedElement(a)).toBe('ice');
    expect(applyDamage(w, a, packet(10, ['fire']))).toBeCloseTo(10, 5);
  });

  it('DoT ticks, reactions and physical hits leave the element unchanged and emit nothing', () => {
    const { w, a } = glyph();
    applyDamage(w, a, packet(10, ['fire']));
    const ev = record(w, ['glyphAdopt']);
    applyDamage(w, a, packet(5, ['ice'], DMG_DOT));
    applyDamage(w, a, packet(5, ['lightning'], DMG_REACTION));
    applyDamage(w, a, packet(5));
    expect(adoptedElement(a)).toBe('fire');
    expect(ev.glyphAdopt).toHaveLength(0);
  });

  it('its bolts take the adopted color and element but carry no status', () => {
    const { w, a } = glyph();
    applyDamage(w, a, packet(10, ['poison']));
    w.player.invuln = 1e9;
    let bolt = null as null | (typeof w.projectiles)[number];
    for (let t = 0; t < 60 * 8 && !bolt; t++) {
      step(w, 1);
      bolt = w.projectiles.find((p) => p.active && p.team === TEAM_ENEMY) ?? null;
    }
    expect(bolt).not.toBeNull();
    expect(bolt!.color).toBe(ELEMENTS.poison.color);
    expect(bolt!.packet.elements).toEqual(['poison']);
    expect(bolt!.packet.flags & DMG_NO_STATUS).toBe(DMG_NO_STATUS);
  });
});

describe('Prismatic Sentinel: reflected beam', () => {
  it('a crystal mirrors the path into a second segment; a wall ends it', () => {
    const { w, room } = arena();
    clearPatch(w, room, 7);
    const x0 = room.cx - 2.5;
    const y0 = room.cy + 0.5;
    const ang = 0.3;
    // A crystal column 4 tiles east: the beam bounces back west, keeping its north-south direction.
    for (let y = room.cy - 7; y <= room.cy + 7; y++) w.map.set(room.cx + 4, y, Tile.Obstacle);
    const path: number[] = [];
    const n = tracePrism(w, x0, y0, ang, 16, 2, path);
    expect(n).toBeGreaterThanOrEqual(2);
    expect(Math.abs(path[2] - (room.cx + 4))).toBeLessThan(0.15);
    const d1x = path[2] - path[0];
    const d1y = path[3] - path[1];
    const d2x = path[6] - path[4];
    const d2y = path[7] - path[5];
    expect(Math.sign(d2x)).toBe(-Math.sign(d1x));
    expect(Math.sign(d2y)).toBe(Math.sign(d1y));
    expect(Math.abs(Math.atan2(d2y, -d2x) - Math.atan2(d1y, d1x))).toBeLessThan(0.05);
    let total = 0;
    for (let k = 0; k < n; k++) total += Math.hypot(path[k * 4 + 2] - path[k * 4], path[k * 4 + 3] - path[k * 4 + 1]);
    expect(total).toBeLessThanOrEqual(16 + 0.2);
    // The same column as a wall ends the path at the first segment.
    for (let y = room.cy - 7; y <= room.cy + 7; y++) w.map.set(room.cx + 4, y, Tile.Wall);
    expect(tracePrism(w, x0, y0, ang, 16, 2, path)).toBe(1);
    expect(Math.abs(path[2] - (room.cx + 4))).toBeLessThan(0.15);
  });

  it('telegraphs every segment, hits a player on the mirrored segment, and hits once per beam', () => {
    const { w, room } = arena();
    clearPatch(w, room, 7);
    for (let y = room.cy - 7; y <= room.cy + 7; y++) w.map.set(room.cx + 4, y, Tile.Obstacle);
    const s = placeEnemy(w, 'enemy.prism_sentinel', room.cx - 2.5, room.cy - 1.5, room.index);
    w.player.x = room.cx + 3.2;
    w.player.y = room.cy + 0.5;
    const ev = record(w, ['telegraph', 'prismBeam']);
    for (let t = 0; t < 60 * 8 && !(s.ai!.state === 'windup' && s.ai!.attack?.kind === 'prism'); t++) step(w, 1);
    expect(s.ai!.state).toBe('windup');
    const st = ruleState(s);
    expect(st.pathCount).toBeGreaterThanOrEqual(2);
    const lines = (ev.telegraph as Array<{ kind: string; actorId: number; id: number }>).filter((t) => t.kind === 'line' && t.id >= s.ai!.telegraphId);
    expect(lines).toHaveLength(st.pathCount);
    // Stand on the second segment (off the first one) before the beam fires.
    const k = 1;
    const mx = (st.path[k * 4] + st.path[k * 4 + 2]) / 2;
    const my = (st.path[k * 4 + 1] + st.path[k * 4 + 3]) / 2;
    w.player.x = st.path[k * 4] + (mx - st.path[k * 4]) * 0.5;
    w.player.y = st.path[k * 4 + 1] + (my - st.path[k * 4 + 1]) * 0.5;
    let hits = 0;
    let last = w.player.hp;
    for (let t = 0; t < 60 * 3 && s.ai!.state !== 'recover'; t++) {
      w.player.invuln = 0;
      step(w, 1);
      if (w.player.hp < last) hits++;
      last = w.player.hp;
    }
    expect(ev.prismBeam).toHaveLength(1);
    expect(hits).toBe(1);
  });
});

describe('Bibliophage: paper swarm', () => {
  const birds = (w: World, owner: Actor) => w.actors.filter((a) => a.alive && a.def?.id === 'enemy.paper_bird' && a.summonerId === owner.id);

  it('a call forms 4 birds and one Bibliophage never has more than 6 alive', () => {
    const { w, room } = arena();
    w.player.invuln = 1e9;
    const b = placeEnemy(w, 'enemy.bibliophage', room.cx + 6.5, room.cy + 0.5, room.index);
    const ev = record(w, ['summon']);
    let first = 0;
    let culled = false;
    let most = 0;
    for (let t = 0; t < 60 * 40; t++) {
      step(w, 1);
      // It calls again only when at most two still fly (INIMIGOS_COMUNS.md §3): two are taken from the first swarm.
      if (first && !culled) { culled = true; for (const bird of birds(w, b).slice(0, 2)) w.killActor(bird); }
      const n = birds(w, b).length;
      if (!first && n) first = n;
      most = Math.max(most, n);
    }
    expect(first).toBe(4);
    expect(ev.summon[0]).toMatchObject({ actorId: b.id, enemyId: 'enemy.paper_bird', count: 4 });
    expect(most).toBeGreaterThan(4);
    expect(most).toBeLessThanOrEqual(6);
  });

  it('its birds fall on the tick it dies, and Fire deals double to a bird', () => {
    const { w, room } = arena();
    w.player.invuln = 1e9;
    const b = placeEnemy(w, 'enemy.bibliophage', room.cx + 6.5, room.cy + 0.5, room.index);
    for (let t = 0; t < 60 * 10 && birds(w, b).length === 0; t++) step(w, 1);
    const swarm = birds(w, b);
    expect(swarm.length).toBe(4);
    // Past their spawn portals, so they can be hit.
    for (const bird of swarm) { bird.ai!.state = 'chase'; bird.ai!.timer = 0; }
    expect(applyDamage(w, swarm[0], packet(3, ['fire']))).toBeCloseTo(6, 5);
    expect(applyDamage(w, swarm[1], packet(3))).toBeCloseTo(3, 5);
    applyDamage(w, b, packet(1e6));
    expect(b.alive).toBe(false);
    for (const bird of swarm) expect(bird.alive).toBe(false);
  });
});

describe('Faceless Scribe: glyph traps', () => {
  const draw = getEnemy('enemy.scribe').attacks.find((a) => a.kind === 'glyph')!;
  const strike = () => makePacket({ amount: draw.damage, sourceTeam: TEAM_ENEMY, elements: ['lightning'], flags: 0 });

  function scribe() {
    const { w, room } = arena();
    clearPatch(w, room, 7);
    const s = placeEnemy(w, 'enemy.scribe', room.cx + 6.5, room.cy + 0.5, room.index);
    s.ai!.state = 'stagger';
    s.ai!.timer = 1e9;
    return { w, room, s };
  }

  it('draws 3 glyphs across the player: one on them and two to the sides', () => {
    const { w, room } = arena();
    clearPatch(w, room, 7);
    w.player.invuln = 1e9;
    const s = placeEnemy(w, 'enemy.scribe', room.cx + 6.5, room.cy + 0.5, room.index);
    const ev = record(w, ['glyph']);
    for (let t = 0; t < 60 * 10 && ev.glyph.length < 3; t++) step(w, 1);
    const drawn = (ev.glyph as Array<{ x: number; y: number; state: string }>).filter((g) => g.state === 'drawn');
    expect(drawn).toHaveLength(3);
    const px = w.player.x;
    const py = w.player.y;
    const d = drawn.map((g) => Math.hypot(g.x - px, g.y - py)).sort((a, b) => a - b);
    expect(d[0]).toBeLessThan(0.01);
    expect(d[1]).toBeCloseTo(ENEMY_RULES.glyph.spacing, 3);
    expect(d[2]).toBeCloseTo(ENEMY_RULES.glyph.spacing, 3);
    for (const g of w.glyphs) expect(g.ownerId).toBe(s.id);
  });

  it('an unarmed glyph never strikes; an armed one fuses when the player is on it and strikes after the fuse', () => {
    const { w, s } = scribe();
    const ev = record(w, ['glyph', 'telegraph']);
    drawGlyphs(w, s, { ...draw, glyphs: 1 }, w.player.x, w.player.y, 0, strike());
    const hp0 = w.player.hp;
    step(w, Math.floor((ENEMY_RULES.glyph.arm - 0.05) / DT));
    expect((ev.glyph as Array<{ state: string }>).map((g) => g.state)).toEqual(['drawn']);
    expect(w.player.hp).toBe(hp0);
    step(w, Math.ceil(0.1 / DT));
    expect((ev.glyph as Array<{ state: string }>).map((g) => g.state)).toEqual(['drawn', 'armed', 'fused']);
    const tele = (ev.telegraph as Array<{ kind: string; radius: number; duration: number }>).at(-1)!;
    expect(tele.kind).toBe('circle');
    expect(tele.radius).toBe(draw.radius);
    expect(tele.duration).toBeCloseTo(ENEMY_RULES.glyph.fuse, 5);
    expect(w.player.hp).toBe(hp0);
    step(w, Math.ceil(ENEMY_RULES.glyph.fuse / DT) + 1);
    expect((ev.glyph as Array<{ state: string }>).at(-1)!.state).toBe('struck');
    expect(w.player.hp).toBeLessThan(hp0);
    expect(w.glyphs).toHaveLength(0);
  });

  it('a player who leaves the blast during the fuse takes nothing', () => {
    const { w, s } = scribe();
    drawGlyphs(w, s, { ...draw, glyphs: 1 }, w.player.x, w.player.y, 0, strike());
    const ev = record(w, ['glyph']);
    for (let t = 0; t < 60 && !ev.glyph.some((g) => (g as { state: string }).state === 'fused'); t++) step(w, 1);
    const hp0 = w.player.hp;
    w.player.x += draw.radius + w.player.radius + 0.5;
    step(w, Math.ceil(ENEMY_RULES.glyph.fuse / DT) + 2);
    expect((ev.glyph as Array<{ state: string }>).at(-1)!.state).toBe('struck');
    expect(w.player.hp).toBe(hp0);
  });

  it('glyphs fade after their life and when the scribe dies; a scribe keeps at most 6', () => {
    const { w, room, s } = scribe();
    const far = (k: number) => [room.cx - 5.5, room.cy - 5.5 + k * 1.2] as const;
    drawGlyphs(w, s, { ...draw, glyphs: 1 }, ...far(0), Math.PI / 2, strike());
    step(w, Math.ceil((ENEMY_RULES.glyph.life + 0.1) / DT));
    expect(w.glyphs).toHaveLength(0);
    for (let k = 0; k < 3; k++) drawGlyphs(w, s, { ...draw, glyphs: 3 }, room.cx - 5.5 + k * 4, room.cy - 5.5, 0, strike());
    expect(w.glyphs.filter((g) => g.ownerId === s.id)).toHaveLength(ENEMY_RULES.glyph.maxPerOwner);
    const ev = record(w, ['glyph']);
    w.hitStopEnabled = false; // the pause of a kill is not what is timed here
    applyDamage(w, s, packet(1e6));
    step(w, 1);
    expect(w.glyphs).toHaveLength(0);
    expect((ev.glyph as Array<{ state: string }>).filter((g) => g.state === 'faded')).toHaveLength(ENEMY_RULES.glyph.maxPerOwner);
  });
});

describe('The Archivist of a Thousand Hands', () => {
  function archivist(seed = 2026) {
    const { w, room } = arena(seed);
    w.player.invuln = 1e9;
    w.player.y = room.cy + 5.5;
    const boss = placeEnemy(w, 'enemy.archivist', room.cx + 0.5, room.cy + 0.5, room.index);
    return { w, room, boss };
  }

  function toPhase(w: World, boss: Actor, phase: number): void {
    while (boss.phase < phase) {
      applyDamage(w, boss, packet(1e6, [], 0, boss.x, boss.y));
      step(w, Math.ceil(2.4 / DT));
    }
  }

  /** Steps until the boss is winding up a grimoire read; returns false if none starts in `seconds`. */
  function untilRead(w: World, boss: Actor, seconds = 20): boolean {
    for (let t = 0; t < 60 * seconds; t++) {
      if (boss.ai!.state === 'windup' && boss.ai!.attack?.grimoire) return true;
      step(w, 1);
    }
    return false;
  }

  /** Raw amount that deals `dealt` after the Archivist's armor. */
  const raw = (dealt: number) => dealt / (1 - getEnemy('enemy.archivist').armor);

  it('three phases are always seen and its death ends the floor', () => {
    const { w, boss } = archivist();
    const ev = record(w, ['bossPhase']);
    toPhase(w, boss, 3);
    expect(ev.bossPhase).toEqual([{ phase: 2 }, { phase: 3 }]);
    applyDamage(w, boss, packet(1e6, [], 0, boss.x, boss.y));
    expect(boss.alive).toBe(false);
    expect(w.run.bossDefeated).toBe(true);
  });

  it('reads rotate Fire → Ice → Storm', () => {
    const { w, boss } = archivist();
    const ev = record(w, ['grimoire']);
    const reads = () => (ev.grimoire as Array<{ actorId: number; state: string; school: number }>).filter((g) => g.actorId === boss.id && g.state === 'read').map((g) => g.school);
    for (let t = 0; t < 60 * 60 && reads().length < 6; t++) step(w, 1);
    expect(reads().slice(0, 6)).toEqual([0, 1, 2, 0, 1, 2]);
  });

  it('enough direct damage during a read interrupts it: the read is cancelled, it staggers and its core opens', () => {
    const { w, boss } = archivist();
    expect(untilRead(w, boss)).toBe(true);
    const need = boss.maxHp * BOSS_RULES.archivist.interruptFraction;
    const ev = record(w, ['grimoire', 'telegraphCancel', 'bossCore']);
    const tele = boss.ai!.telegraphId;
    applyDamage(w, boss, packet(raw(need * 0.6), [], 0, boss.x, boss.y));
    expect(boss.ai!.state).toBe('windup');
    applyDamage(w, boss, packet(raw(need * 0.5), [], 0, boss.x, boss.y));
    expect(boss.ai!.state).toBe('stagger');
    expect(boss.ai!.timer).toBeCloseTo(BOSS_RULES.archivist.interruptStagger, 5);
    expect(boss.coreExposed).toBeCloseTo(BOSS_RULES.archivist.interruptCore, 5);
    expect(ev.telegraphCancel).toContainEqual({ id: tele });
    expect((ev.grimoire as Array<{ state: string }>).map((g) => g.state)).toEqual(['fill', 'fill', 'interrupted']);
    expect(ev.bossCore).toContainEqual({ exposed: true });
  });

  it('too little damage does not interrupt, and DoT alone never does (it counts at half)', () => {
    const { w, boss } = archivist();
    expect(untilRead(w, boss)).toBe(true);
    const need = boss.maxHp * BOSS_RULES.archivist.interruptFraction;
    applyDamage(w, boss, packet(raw(need * 0.5), [], 0, boss.x, boss.y));
    // A DoT tick worth 3× the threshold fills the grimoire (at half weight) but never interrupts on its own.
    applyDamage(w, boss, packet(raw(need * 3), ['poison'], DMG_DOT, boss.x, boss.y));
    expect(boss.ai!.state).toBe('windup');
    expect(ruleState(boss).readDamage).toBeCloseTo(need * 0.5 + need * 3 * BOSS_RULES.archivist.dotWeight, 3);
    const ev = record(w, ['grimoire']);
    for (let t = 0; t < 60 * 3 && boss.ai!.state === 'windup'; t++) step(w, 1);
    expect(boss.ai!.state).not.toBe('stagger');
    expect((ev.grimoire as Array<{ state: string }>).map((g) => g.state)).toContain('cast');
  });

  it('phase 2 copies the most-used delivery of the floor and uses only that copy', () => {
    const { w, boss } = archivist();
    w.player.y = boss.y + 4;
    expect(mostUsedDelivery(w)).toBe('projectile');
    w.deliveryUse.projectile = 3;
    w.deliveryUse.beam = 7;
    w.deliveryUse.trap = 7;
    expect(mostUsedDelivery(w)).toBe('beam');
    const ev = record(w, ['mimic']);
    toPhase(w, boss, 2);
    expect(ev.mimic).toEqual([{ actorId: boss.id, delivery: 'beam' }]);
    expect(ruleState(boss).mimic).toBe('beam');
    const copies = new Set<string>();
    let prev = boss.ai!.state;
    for (let t = 0; t < 60 * 60; t++) {
      step(w, 1);
      const ai = boss.ai!;
      if (ai.state === 'windup' && prev !== 'windup' && ai.attack?.mimic) copies.add(ai.attack.id);
      prev = ai.state;
    }
    expect([...copies]).toEqual(['atk.mimic_beam']);
  });

  it('casting counts every delivery node of the cast toward the copy', () => {
    const { w } = archivist();
    const before = { ...w.deliveryUse };
    w.player.invuln = 1e9;
    w.ps.mana = 1e6;
    step(w, 30, { castHeld: true, aimX: w.player.x + 3, aimY: w.player.y });
    const total = (u: Record<string, number>) => Object.values(u).reduce((s, v) => s + v, 0);
    expect(total(w.deliveryUse)).toBeGreaterThan(total(before));
  });

  it('phase 3 shelves rise clear of actors and doors, keep the center reachable, step every 4 s after a 0.8 s warning, and fall on death', () => {
    const { w, room, boss } = archivist();
    const cfg = BOSS_RULES.archivist.shelves;
    toPhase(w, boss, 2);
    const ev = record(w, ['shelves', 'waxChanged', 'telegraph']);
    applyDamage(w, boss, packet(1e6, [], 0, boss.x, boss.y));
    let raised: number[] = [];
    let start = -1;
    for (let t = 0; t < 60 * 3 && raised.length === 0; t++) {
      step(w, 1);
      raised = (ev.waxChanged as Array<{ tiles: number[]; raised: boolean }>).filter((c) => c.raised).flatMap((c) => c.tiles);
      if (raised.length) start = w.time;
    }
    expect(ev.shelves).toEqual([{ room: room.index, step: 0 }]);
    expect(raised.length).toBeGreaterThan(cfg.count * cfg.length - 3);
    expect(raised.length).toBeLessThanOrEqual(cfg.count * cfg.length);
    const map = w.map;
    for (const idx of raised) {
      const x = idx % map.width;
      const y = (idx / map.width) | 0;
      expect(Math.max(Math.abs(x - room.cx), Math.abs(y - room.cy))).toBe(cfg.inner);
      expect(doorDist(room, x, y)).toBeGreaterThanOrEqual(cfg.doorClearance);
      for (const a of w.actors) if (a.alive) expect(Math.abs(a.x - (x + 0.5)) < 0.5 + a.radius && Math.abs(a.y - (y + 0.5)) < 0.5 + a.radius).toBe(false);
    }
    const reachable = () => {
      // The center connects to every door of the room.
      const seen = new Set<number>([room.cy * map.width + room.cx]);
      const queue = [room.cy * map.width + room.cx];
      while (queue.length) {
        const i = queue.shift()!;
        const x = i % map.width;
        const y = (i / map.width) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = (y + dy) * map.width + (x + dx);
          const tile = map.get(x + dx, y + dy);
          if (seen.has(j) || (map.solidAt(x + dx + 0.5, y + dy + 0.5) && tile !== Tile.DoorClosed)) continue;
          seen.add(j);
          queue.push(j);
        }
      }
      return room.doors.every((d) => d.tiles.some((t) => seen.has(t.y * map.width + t.x)));
    };
    expect(reachable()).toBe(true);
    // Before the first step: no warning yet; then the line warnings, then the move, 4 s after the rise.
    const lines = () => (ev.telegraph as Array<{ kind: string; actorId: number; duration: number }>).filter((t) => t.kind === 'line' && t.actorId === 0 && Math.abs(t.duration - cfg.warn) < 1e-6);
    simFor(w, cfg.interval - cfg.warn - 0.1);
    expect(lines()).toHaveLength(0);
    simFor(w, 0.2);
    expect(lines()).toHaveLength(cfg.count);
    expect(ev.shelves).toContainEqual({ room: room.index, step: 1 });
    const offsets = () => ruleState(boss).shelves.map((s) => s.offset);
    expect(offsets()).toEqual([cfg.inner, cfg.inner, cfg.inner]);
    simFor(w, cfg.warn);
    expect(w.time - start).toBeGreaterThan(cfg.interval - 0.1);
    expect(offsets()).toEqual([cfg.inner + cfg.step, cfg.inner + cfg.step, cfg.inner + cfg.step]);
    expect(reachable()).toBe(true);
    // Walk to the edge and back: offsets stay between inner and outer.
    for (let k = 0; k < 4; k++) {
      simFor(w, cfg.interval);
      for (const o of offsets()) {
        expect(o).toBeGreaterThanOrEqual(cfg.inner);
        expect(o).toBeLessThanOrEqual(cfg.outer);
      }
      expect(reachable()).toBe(true);
    }
    applyDamage(w, boss, packet(1e6, [], 0, boss.x, boss.y));
    expect(ev.shelves).toContainEqual({ room: room.index, step: -1 });
    step(w, Math.ceil(0.5 / DT));
    for (let i = 0; i < map.tiles.length; i++) if (map.roomOf[i] === room.index) expect(map.tiles[i]).not.toBe(Tile.Wax);
  });
});

describe('Four-floor run (real plan: Forest, Catacombs, Citadel, Ruins, then the Void)', () => {
  it('god-mode autopilot clears the first four floors; the Archivist opens the way to the Void', () => {
    const run = new RunState(8919, 'char.kaizz', [], []);
    let w = worldForRun(run);
    let seconds = 0;
    for (let floor = 0; floor < 4; floor++) {
      const bot = new Autopilot(w, { godMode: true });
      let t = 0;
      for (; t < 600 * 60 && !w.floorComplete && !w.victory && !w.gameOver; t++) {
        w.update(DT, bot.next(DT));
        for (const a of w.actors) if (a.alive && !Number.isFinite(a.x + a.y + a.hp)) throw new Error(`non-finite ${a.def?.id}`);
      }
      seconds += t / 60;
      expect(w.floorComplete, `floor ${floor + 1}`).toBe(true);
      expect(w.victory).toBe(false);
      if (floor < 3) w = nextFloorWorld(w)!;
    }
    expect(w.biome.id).toBe('biome.arcane_ruins');
    expect(run.bossesDefeated).toEqual(['enemy.warden', 'enemy.morvane', 'enemy.hemora', 'enemy.archivist']);
    // The five-floor run through the Void is covered in void.test.ts.
    expect(nextFloorWorld(w)!.biome.id).toBe('biome.void_dimension');
    expect(seconds).toBeLessThan(1200);
  });
});
