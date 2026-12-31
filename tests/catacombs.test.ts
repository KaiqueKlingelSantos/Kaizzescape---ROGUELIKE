import { describe, expect, it } from 'vitest';
import { applyDamage, hasStatus, makePacket } from '../src/combat/damage';
import { BOSS_RULES, ENEMY_RULES, ROOMS } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { STATUS_INDEX } from '../src/data/elements';
import { getEnemy } from '../src/data/enemies';
import { activeRunPlan } from '../src/data/runPlan';
import { Autopilot } from '../src/dev/autopilot';
import { runEchoes } from '../src/meta/progression';
import { hostilePacket, launchRingWave, raiseWax } from '../src/sim/arena';
import { bossBarHp, startEchoReplay } from '../src/sim/bossRules';
import { isFleeing, ruleState } from '../src/sim/enemyRules';
import { nextFloorWorld, worldForRun } from '../src/sim/floorFlow';
import { RunState } from '../src/sim/run';
import { TEAM_PLAYER, type Actor } from '../src/sim/types';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { DT, makeWorld, readyEnemy, record, step } from './helpers';

const catacombs = BIOMES.find((b) => b.id === 'biome.abyssal_catacombs')!;
const CATACOMBS_ONLY = [{ biomeId: catacombs.id, kind: 'floor' as const }];
const hit = (amount: number) => makePacket({ amount, sourceTeam: TEAM_PLAYER, elements: [], flags: 0, critChance: 0 });

function catacombWorld(seed: number): World {
  return new World(generateFloor(seed, catacombs), new RunState(seed, 'char.kaizz', [], [], 0, CATACOMBS_ONLY));
}

function seedWith(pred: (seed: number) => boolean): number {
  for (let s = 1; s < 400; s++) if (pred(s)) return s;
  throw new Error('no seed matched');
}

/** A sturdy player: hits still land (so on-hit effects apply) but never end the test. */
function sturdy(w: World): void {
  w.stats.maxHp = 1e6;
  w.player.maxHp = 1e6;
  w.player.hp = 1e6;
}

/** Spawns an enemy at a room position, past its spawn portal. */
function placeEnemy(w: World, id: string, x: number, y: number, room: number): Actor {
  const a = w.spawnEnemy(id, x, y, { room });
  a.ai!.state = 'chase';
  a.ai!.timer = 0;
  return a;
}

describe('Abyssal Catacombs: data', () => {
  it('is implemented with its own boss, a secret boss pair and a full art kit', () => {
    expect(catacombs.implemented).toBe(true);
    expect(catacombs.bossId).toBe('enemy.morvane');
    expect(catacombs.secretBoss).toEqual(['enemy.wax_ember', 'enemy.wax_tallow']);
    for (const e of catacombs.encounters) expect(getEnemy(e.enemyId).archetype).not.toBe('boss');
    expect(activeRunPlan().map((f) => f.biomeId).slice(0, 2)).toEqual(['biome.forgotten_forest', 'biome.abyssal_catacombs']);
  });

  it('every damaging catacomb attack is telegraphed (0.35 s, 0.5 s for area and boss big hits)', () => {
    const ids = ['enemy.lamplighter', 'enemy.carillon', 'enemy.crawler', 'enemy.crawler_half', 'enemy.echo_thief', 'enemy.morvane', 'enemy.wax_ember', 'enemy.wax_tallow'];
    for (const id of ids) {
      const def = getEnemy(id);
      for (const atk of def.attacks) {
        if (atk.damage <= 0 && atk.kind !== 'wall') continue;
        const min = def.archetype === 'boss' || atk.kind === 'ringWave' || atk.kind === 'rootSlam' ? 0.5 : 0.35;
        expect(atk.telegraph, `${id} ${atk.id}`).toBeGreaterThanOrEqual(min);
      }
    }
  });

  it('the twins share one title and point at each other', () => {
    const ember = getEnemy('enemy.wax_ember');
    const tallow = getEnemy('enemy.wax_tallow');
    expect(ember.boss?.pair).toBe(tallow.id);
    expect(tallow.boss?.pair).toBe(ember.id);
    expect(ember.boss?.titleId).toBe('boss.wax_twins');
    expect(tallow.boss?.titleId).toBe('boss.wax_twins');
  });
});

describe('Catacomb enemies', () => {
  it('Drowned Lamplighter: its lantern sweep chills (stacking, capped below a freeze)', () => {
    const w = makeWorld(4242);
    sturdy(w);
    const ev = record(w, ['enemyBeam', 'status']);
    readyEnemy(w, 'enemy.lamplighter', 4, 0);
    let chilledSeen = false;
    for (let t = 0; t < 60 * 20; t++) {
      step(w, 1);
      if (hasStatus(w.player, 'chilled')) chilledSeen = true;
      expect(hasStatus(w.player, 'frozen')).toBe(false);
      expect(w.player.status.stacks[STATUS_INDEX.chilled]).toBeLessThanOrEqual(4);
    }
    expect(ev.enemyBeam.length).toBeGreaterThan(0);
    expect(chilledSeen).toBe(true);
  });

  it('ring waves stun outside their gaps and spare a player standing in a gap', () => {
    const w = makeWorld(4242);
    sturdy(w);
    const p = w.player;
    const src = readyEnemy(w, 'enemy.carillon', -3, 0);
    src.ai!.state = 'dormant'; // inert source: only the waves launched below act
    const spec = getEnemy('enemy.carillon').attacks[0].wave!;
    // Gap pointing at the player (east of the origin): no damage.
    launchRingWave(w, src.x, src.y, spec, hostilePacket(src, { id: 'atk.test', damage: 10 }), 0xffffff);
    w.waves[0].gapAngles = [Math.atan2(p.y - src.y, p.x - src.x)];
    const hp0 = p.hp;
    p.invuln = 0;
    step(w, 60);
    expect(p.hp).toBe(hp0);
    expect(hasStatus(p, 'stunned')).toBe(false);
    // Gap on the far side: the band lands and stuns.
    launchRingWave(w, src.x, src.y, spec, hostilePacket(src, { id: 'atk.test', damage: 10 }), 0xffffff);
    w.waves[w.waves.length - 1].gapAngles = [Math.atan2(p.y - src.y, p.x - src.x) + Math.PI];
    let stunned = false;
    for (let t = 0; t < 60 && !stunned; t++) { p.invuln = 0; step(w, 1); stunned = hasStatus(p, 'stunned'); }
    expect(p.hp).toBeLessThan(hp0);
    expect(stunned).toBe(true);
  });

  it('Bone Carillon tolls ring waves on its own', () => {
    const w = makeWorld(4242);
    sturdy(w);
    const ev = record(w, ['ringWave', 'telegraph']);
    readyEnemy(w, 'enemy.carillon', 4, 0);
    step(w, 60 * 12);
    expect(ev.ringWave.length).toBeGreaterThan(0);
    expect((ev.telegraph as Array<{ kind: string }>).some((t) => t.kind === 'ring')).toBe(true);
  });

  it('Vertebra Crawler splits into two halves on death; halves never split again', () => {
    const w = makeWorld(4242);
    const crawler = readyEnemy(w, 'enemy.crawler', 4, 0);
    applyDamage(w, crawler, hit(1e6));
    expect(crawler.alive).toBe(false);
    const halves = w.actors.filter((a) => a.alive && a.def?.id === 'enemy.crawler_half');
    expect(halves).toHaveLength(2);
    for (const h of halves) {
      expect(h.splitChild).toBe(true);
      expect(h.roomIndex).toBe(crawler.roomIndex);
      // Spawn grace: they cannot attack straight away.
      expect(h.ai!.timer).toBeGreaterThanOrEqual(ENEMY_RULES.splitGrace - 1e-9);
    }
    for (const h of halves) { h.ai!.state = 'chase'; applyDamage(w, h, hit(1e6)); }
    expect(w.actors.filter((a) => a.alive && a.def?.id === 'enemy.crawler_half')).toHaveLength(0);
    expect(w.run.kills).toBe(3);
  });

  it('Echo Thief steals Echoes and flees; killing it returns twice what it took', () => {
    const w = makeWorld(4242);
    sturdy(w);
    const ev = record(w, ['echoStolen', 'echoReturned']);
    const thief = readyEnemy(w, 'enemy.echo_thief', 2, 0);
    const before = runEchoes(w.run);
    for (let t = 0; t < 60 * 20 && ev.echoStolen.length === 0; t++) { w.player.invuln = 0; step(w, 1); }
    const steal = getEnemy('enemy.echo_thief').attacks[0].steal!;
    expect(ev.echoStolen).toHaveLength(1);
    expect(w.run.echoesLost).toBe(steal);
    expect(isFleeing(thief)).toBe(true);
    // Fleeing: it keeps away instead of attacking.
    step(w, 60);
    expect(thief.ai!.state === 'windup' || thief.ai!.state === 'active').toBe(false);
    applyDamage(w, thief, hit(1e6));
    expect(thief.alive).toBe(false);
    expect(w.run.echoesLost).toBe(0);
    expect(w.run.bonusEchoes).toBe(steal * ENEMY_RULES.thiefRefundMul);
    expect(ev.echoReturned).toEqual([expect.objectContaining({ amount: steal * ENEMY_RULES.thiefRefundMul })]);
    expect(runEchoes(w.run)).toBeGreaterThanOrEqual(before + steal * ENEMY_RULES.thiefRefundMul);
  });

  it('an Echo Thief that is not caught escapes with the Echoes (no kill credit)', () => {
    const w = makeWorld(4242);
    sturdy(w);
    const ev = record(w, ['echoStolen', 'thiefEscaped', 'kill']);
    const thief = readyEnemy(w, 'enemy.echo_thief', 2, 0);
    for (let t = 0; t < 60 * 20 && ev.echoStolen.length === 0; t++) { w.player.invuln = 0; step(w, 1); }
    expect(ev.echoStolen).toHaveLength(1);
    step(w, Math.ceil((ENEMY_RULES.thiefEscapeTime + 0.5) / DT));
    expect(thief.alive).toBe(false);
    expect(ev.thiefEscaped).toHaveLength(1);
    expect(ev.kill).toHaveLength(0);
    expect(w.run.kills).toBe(0);
    expect(w.run.echoesLost).toBe(getEnemy('enemy.echo_thief').attacks[0].steal);
    // The run payout never goes negative.
    expect(runEchoes(w.run)).toBeGreaterThanOrEqual(0);
  });

  it('wax walls never form under an actor and melt back to floor', () => {
    const w = makeWorld(4242);
    const p = w.player;
    const map = w.map;
    const px = Math.floor(p.x);
    const py = Math.floor(p.y);
    const tiles = [-2, -1, 0, 1, 2].map((dx) => py * map.width + px + dx).filter((i) => map.tiles[i] === Tile.Floor);
    const raised = raiseWax(w, tiles, BOSS_RULES.waxTwins.wallLife);
    expect(raised).not.toContain(py * map.width + px);
    expect(raised.length).toBeGreaterThan(0);
    for (const idx of raised) expect(map.tiles[idx]).toBe(Tile.Wax);
    expect(map.walkableAt((raised[0] % map.width) + 0.5, Math.floor(raised[0] / map.width) + 0.5)).toBe(false);
    step(w, Math.ceil((BOSS_RULES.waxTwins.wallLife + 0.1) / DT));
    for (const idx of raised) expect(map.tiles[idx]).toBe(Tile.Floor);
  });
});

describe('Morvane, the Drowned Bellringer', () => {
  function arena(seed = 1234) {
    const w = catacombWorld(seed);
    sturdy(w);
    w.player.invuln = 1e9;
    const room = w.floor.rooms[w.floor.bossRoom];
    w.player.x = room.cx + 0.5;
    w.player.y = room.cy + 4.5;
    const boss = placeEnemy(w, 'enemy.morvane', room.cx + 0.5, room.cy + 0.5, room.index);
    return { w, room, boss };
  }

  it('runs three phases; phase 2 floods one half of the arena, never near a door', () => {
    const { w, room, boss } = arena();
    const ev = record(w, ['bossPhase', 'arenaWarning']);
    applyDamage(w, boss, hit(1e6));
    expect(boss.hp).toBeCloseTo(boss.maxHp * 0.66, 3);
    step(w, Math.ceil(2.2 / DT));
    expect(boss.phase).toBe(2);
    const map = w.map;
    const flooded: Array<{ x: number; y: number }> = [];
    for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) if (map.get(x, y) === Tile.Hazard) flooded.push({ x, y });
    expect(flooded.length).toBeGreaterThan(10);
    const mid = room.x + room.w / 2;
    const west = flooded.every((t) => t.x + 0.5 < mid);
    const east = flooded.every((t) => t.x + 0.5 >= mid);
    expect(west || east).toBe(true);
    for (const t of flooded) for (const d of room.doors) for (const dt of d.tiles) expect(Math.hypot(dt.x - t.x, dt.y - t.y)).toBeGreaterThanOrEqual(3);
    applyDamage(w, boss, hit(1e6));
    step(w, Math.ceil(2.2 / DT));
    expect(boss.phase).toBe(3);
    expect(ev.bossPhase).toEqual([{ phase: 2 }, { phase: 3 }]);
    applyDamage(w, boss, hit(1e6));
    expect(boss.alive).toBe(false);
    expect(w.run.bossDefeated).toBe(true);
  });

  it('its echo replays every remembered impact at the same spot, each telegraphed first', () => {
    const { w, boss } = arena();
    boss.phase = 3;
    const ev = record(w, ['telegraph', 'ringWave']);
    const st = ruleState(boss);
    const sx = boss.x + 3;
    const rx = boss.x - 4;
    st.marks = [
      { kind: 'strike', x: sx, y: boss.y + 2, radius: 1.8 },
      { kind: 'ring', x: rx, y: boss.y, radius: 21 },
    ];
    const echo = getEnemy('enemy.morvane').attacks.find((a) => a.kind === 'echoReplay')!;
    startEchoReplay(w, boss, echo);
    step(w, Math.ceil((BOSS_RULES.morvane.echoStagger * 2 + BOSS_RULES.morvane.echoTelegraph + 0.2) / DT));
    const tele = ev.telegraph as Array<{ kind: string; x: number; y: number; duration: number }>;
    expect(tele.some((t) => t.kind === 'circle' && Math.abs(t.x - sx) < 1e-6 && t.duration >= 0.6)).toBe(true);
    expect(tele.some((t) => t.kind === 'ring' && Math.abs(t.x - rx) < 1e-6 && t.duration >= 0.6)).toBe(true);
    const rings = ev.ringWave as Array<{ x: number; heavy: boolean }>;
    expect(rings.some((r) => Math.abs(r.x - rx) < 1e-6 && r.heavy)).toBe(true);
  });

  it('remembers at most the configured number of impacts and exposes its core after big swings', () => {
    const { w, boss } = arena();
    let exposedAfterSwing = false;
    for (let t = 0; t < 60 * 40; t++) {
      step(w, 1);
      if (boss.ai!.state === 'recover' && boss.ai!.attack?.exposesCore && boss.coreExposed > 0) exposedAfterSwing = true;
      expect(ruleState(boss).marks.length).toBeLessThanOrEqual(BOSS_RULES.morvane.echoMarks);
    }
    expect(exposedAfterSwing).toBe(true);
    expect(ruleState(boss).marks.length).toBeGreaterThan(0);
  });
});

describe('The Wax Twins (secret boss)', () => {
  const seed = seedWith((s) => generateFloor(s, catacombs).rooms.some((r) => r.type === 'secret'));

  it('the catacomb secret room is a 16×16 arena holding both twins and guarding the chest', () => {
    const floor = generateFloor(seed, catacombs);
    const secret = floor.rooms.find((r) => r.type === 'secret')!;
    expect(secret.w).toBe(16);
    expect(secret.h).toBe(16);
    expect(secret.reward).toBe('chest');
    expect(secret.waves).toHaveLength(1);
    expect(secret.waves[0].map((s) => s.enemyId).sort()).toEqual(['enemy.wax_ember', 'enemy.wax_tallow']);
    for (const s of secret.waves[0]) expect(floor.map.walkableAt(s.x, s.y)).toBe(true);
  });

  function twins() {
    const w = catacombWorld(seed);
    sturdy(w);
    w.player.invuln = 1e9;
    const room = w.floor.rooms.find((r) => r.type === 'secret')!;
    w.player.x = room.cx + 0.5;
    w.player.y = room.cy + 4.5;
    const ember = placeEnemy(w, 'enemy.wax_ember', room.cx - 2.5, room.cy - 1.5, room.index);
    const tallow = placeEnemy(w, 'enemy.wax_tallow', room.cx + 3.5, room.cy - 1.5, room.index);
    return { w, room, ember, tallow };
  }

  function toPhase3(w: World, ember: Actor): void {
    applyDamage(w, ember, hit(1e6));
    step(w, Math.ceil(2.2 / DT));
    applyDamage(w, ember, hit(1e6));
    step(w, Math.ceil(2.2 / DT));
  }

  it('change phase together and fuse back to back at the center in phase 3', () => {
    const { w, room, ember, tallow } = twins();
    applyDamage(w, ember, hit(1e6));
    step(w, 1);
    expect(ember.phase).toBe(2);
    expect(tallow.phase).toBe(2);
    expect(tallow.ai!.state).toBe('transition');
    step(w, Math.ceil(2.2 / DT));
    applyDamage(w, ember, hit(1e6));
    step(w, Math.ceil(4 / DT));
    expect(tallow.phase).toBe(3);
    expect(ember.ai!.anchored && tallow.ai!.anchored).toBe(true);
    expect(ember.ai!.anchorX).toBeLessThan(room.cx + 0.5);
    expect(tallow.ai!.anchorX).toBeGreaterThan(room.cx + 0.5);
    expect(Math.hypot(ember.x - ember.ai!.anchorX, ember.y - ember.ai!.anchorY)).toBeLessThan(1.2);
  });

  it('a twin put out alone relights at 35% after the snuff window', () => {
    const { w, ember, tallow } = twins();
    toPhase3(w, ember);
    const ev = record(w, ['twinFlame', 'kill']);
    applyDamage(w, ember, hit(1e6));
    expect(ember.alive).toBe(true);
    expect(ember.ai!.state).toBe('dormant');
    expect(applyDamage(w, ember, hit(50))).toBe(0);
    expect(bossBarHp(w, ember).hp).toBeCloseTo(tallow.hp, 6);
    step(w, Math.ceil((BOSS_RULES.waxTwins.snuffWindow + 0.1) / DT));
    expect(ember.ai!.state).not.toBe('dormant');
    expect(ember.hp).toBeCloseTo(ember.maxHp * BOSS_RULES.waxTwins.relightFraction, 6);
    expect(ev.twinFlame).toEqual([expect.objectContaining({ relit: false }), expect.objectContaining({ relit: true })]);
    expect(ev.kill).toHaveLength(0);
  });

  it('putting both out within the window ends them; the room clears with the chest and cursed relics', () => {
    const w = catacombWorld(seed);
    sturdy(w);
    w.player.invuln = 1e9;
    const room = w.floor.rooms.find((r) => r.type === 'secret')!;
    const ev = record(w, ['bossIntro', 'roomCleared', 'kill']);
    // Open the secret wall and walk in.
    const owner = w.floor.rooms.find((r) => r.doors.some((d) => d.secret))!;
    const door = owner.doors.find((d) => d.secret)!;
    w.rooms.tryRevealSecret(door.tiles[1].x + 0.5, door.tiles[1].y + 0.5, 0.6);
    w.player.x = room.cx + 0.5;
    w.player.y = room.cy + 4.5;
    step(w, Math.ceil(2.5 / DT));
    expect(ev.bossIntro).toEqual([{ name: 'The Wax Twins', id: 'boss.wax_twins' }]);
    const ember = w.actors.find((a) => a.alive && a.def?.id === 'enemy.wax_ember')!;
    const tallow = w.actors.find((a) => a.alive && a.def?.id === 'enemy.wax_tallow')!;
    expect(ember && tallow).toBeTruthy();
    toPhase3(w, ember);
    applyDamage(w, ember, hit(1e6));
    step(w, 60);
    applyDamage(w, tallow, hit(1e6));
    expect(ember.alive).toBe(false);
    expect(tallow.alive).toBe(false);
    expect((ev.kill as Array<{ boss: boolean }>).filter((k) => k.boss)).toHaveLength(2);
    step(w, Math.ceil((ROOMS.waveDelay + 0.2) / DT));
    expect(ev.roomCleared).toEqual([expect.objectContaining({ room: room.index, reward: 'chest' })]);
    const inRoom = w.interactables.filter((i) => w.map.roomAt(i.x, i.y) === room.index);
    expect(inRoom.some((i) => i.kind === 'chest')).toBe(true);
    const cursed = inRoom.find((i) => i.kind === 'relicChoice');
    expect(cursed?.choices.length).toBe(2);
    // A secret boss never ends the floor.
    expect(w.run.bossDefeated).toBe(false);
    expect(w.interactables.some((i) => i.kind === 'exitPortal')).toBe(false);
  });
});

describe('Real plan: Forest, then Catacombs', () => {
  it('god-mode autopilot clears the Forest, then the Catacombs and Morvane, and moves on', () => {
    const run = new RunState(8919, 'char.kaizz', [], []);
    const w1 = worldForRun(run);
    const bot1 = new Autopilot(w1, { godMode: true });
    for (let t = 0; t < 600 * 60 && !w1.floorComplete && !w1.victory; t++) w1.update(DT, bot1.next(DT));
    expect(w1.floorComplete).toBe(true);
    const w2 = nextFloorWorld(w1)!;
    expect(w2.biome.id).toBe('biome.abyssal_catacombs');
    const ev = record(w2, ['bossPhase', 'victory']);
    const bot2 = new Autopilot(w2, { godMode: true });
    let t = 0;
    for (; t < 600 * 60 && !w2.floorComplete && !w2.victory && !w2.gameOver; t++) {
      w2.update(DT, bot2.next(DT));
      for (const a of w2.actors) if (a.alive && !Number.isFinite(a.x + a.y + a.hp)) throw new Error(`non-finite ${a.def?.id}`);
    }
    // The Citadel follows (tests/citadel.test.ts runs the whole plan to the win).
    expect(w2.floorComplete).toBe(true);
    expect(w2.victory).toBe(false);
    expect(ev.bossPhase).toEqual([{ phase: 2 }, { phase: 3 }]);
    expect(run.bossesDefeated).toEqual(['enemy.warden', 'enemy.morvane']);
    expect(t / 60).toBeLessThan(400);
  });
});
