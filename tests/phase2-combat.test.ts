import { describe, expect, it } from 'vitest';
import { FEEL, ROOMS } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { getSigil } from '../src/data/sigils';
import { PAD_AIM, padAim } from '../src/input/padAim';
import { settleRun } from '../src/meta/runSetup';
import { unlockMet } from '../src/narrative/progress';
import { RunTracker } from '../src/app/runTracker';
import { defaultProfile, freshProgress } from '../src/save/save';
import { openRift } from '../src/sim/arena';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { forest, makeWorld, readyEnemy, record, step } from './helpers';

/** The defects the whole-game audit confirmed (docs/quality-transformation/FULL_GAME_AUDIT.md), one rule each. */

const voidBiome = BIOMES.find((b) => b.id === 'biome.void_dimension')!;

function voidArena(seed = 77): World {
  const w = new World(generateFloor(seed, voidBiome), new RunState(seed, 'char.kaizz', [], [], 0, [{ biomeId: voidBiome.id, kind: 'floor' }]));
  const room = w.floor.rooms.find((r) => r.type === 'boss')!;
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) w.map.set(x, y, Tile.Floor);
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 0.5;
  return w;
}

describe('KZS-080: a dash never ends on the chasm', () => {
  it('sixteen directions, 0 to 30 steps after a cut opens under the hero, single and crossed', () => {
    const bad: string[] = [];
    for (const cross of [false, true]) for (let dir = 0; dir < 16; dir++) for (let wait = 0; wait <= 30; wait += 5) {
      const w = voidArena();
      const px = Math.floor(w.player.x), py = Math.floor(w.player.y);
      const tiles: number[] = [];
      for (let y = 0; y < w.map.height; y++) for (let x = 0; x < w.map.width; x++) {
        if (w.map.get(x, y) === Tile.Floor && (Math.abs(x - px) <= 1 || (cross && Math.abs(y - py) <= 1))) tiles.push(y * w.map.width + x);
      }
      openRift(w, tiles, 6);
      step(w, wait);
      const a = (dir / 16) * Math.PI * 2;
      step(w, 1, { moveX: Math.cos(a), moveY: Math.sin(a), dashPressed: true });
      step(w, Math.ceil(FEEL.dashDuration * 60) + 3);
      if (!w.map.circleFree(w.player.x, w.player.y, w.player.radius, w.map.walkablePredicate)) bad.push(`${cross ? 'cross' : 'cut'} dir ${dir} wait ${wait}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('KZS-081: a gamepad reaches the foe in front of it', () => {
  const placed = ['sigil.rune_burst', 'sigil.meteor_rune', 'sigil.mire_field', 'sigil.gravity_well', 'sigil.glyph_mine', 'sigil.thread_snare'];
  const damage = (sigil: string, dist: number, pad: boolean): number => {
    const w = makeWorld();
    w.run.loom.fill(null);
    w.run.loom[0] = sigil;
    w.run.recompile();
    const e = readyEnemy(w, 'enemy.barkhide', dist, 0);
    e.maxHp = e.hp = 1e6;
    let dealt = 0;
    step(w, 1);
    w.events.on('hit', (h) => { if (h.targetId === e.id) dealt += h.amount; });
    const at = { x: e.x, y: e.y };
    for (let t = 0; t < 360; t++) {
      e.x = at.x; e.y = at.y; e.vx = e.vy = e.kx = e.ky = 0;
      e.ai!.state = 'chase';
      w.player.hp = w.player.maxHp;
      const p = w.player;
      const aim = pad ? padAim(w, 1, 0, 1, 0.5) : null;
      const reach = aim ? aim.distance : dist;
      w.ps.mana = w.stats.maxMana;
      step(w, 1, { castHeld: true, aimX: p.x + (aim?.dirX ?? 1) * reach, aimY: p.y + (aim?.dirY ?? 0) * reach });
    }
    return dealt;
  };

  it('the six placed deliveries deal at least 90 % of the mouse result at 2, 4, 6 and 8 m', () => {
    for (const id of placed) for (const d of [2, 4, 6, 8]) {
      expect(getSigil(id).kind).toBe('delivery');
      const mouse = damage(id, d, false);
      const pad = damage(id, d, true);
      expect(mouse, `${id} mouse ${d} m`).toBeGreaterThan(0);
      expect(pad / mouse, `${id} at ${d} m`).toBeGreaterThanOrEqual(0.9);
    }
  }, 30_000);

  it('with nobody ahead the stick sets the distance, and aim assist off still finds the distance without bending the aim', () => {
    const w = makeWorld();
    expect(padAim(w, 1, 0, 0, 0.5).distance).toBeCloseTo(PAD_AIM.idle);
    expect(padAim(w, 1, 0, PAD_AIM.stickMin, 0.5).distance).toBeCloseTo(PAD_AIM.near);
    expect(padAim(w, 1, 0, 1, 0.5).distance).toBeCloseTo(PAD_AIM.far);
    readyEnemy(w, 'enemy.thornling', 3, 0.3);
    step(w, 1); // foes are found through the grid each step fills
    const off = padAim(w, 1, 0, 1, 0);
    expect([off.dirX, off.dirY]).toEqual([1, 0]);
    expect(off.distance).toBeCloseTo(Math.hypot(3, 0.3), 1);
  });
});

describe('CMB-4: a tap of cast is kept like a dash or a strike', () => {
  /** Casts once, then taps `before` seconds ahead of the moment the Loom can fire again. Returns the casts it brought. */
  const tapped = (before: number): number => {
    const w = makeWorld();
    const ev = record(w, ['cast']);
    step(w, 1, { castPressed: true });
    expect(ev.cast).toHaveLength(1);
    w.ps.recharge = 0;
    w.ps.castCooldown = before;
    step(w, 1, { castPressed: true });
    step(w, 60);
    return ev.cast.length - 1;
  };
  it('fires once when the Loom is ready within the buffer, and not at all when it is not', () => {
    expect(tapped(0.1)).toBe(1);
    expect(tapped(FEEL.inputBuffer - 0.03)).toBe(1);
    expect(tapped(FEEL.inputBuffer + 0.05)).toBe(0);
  });
  it('a tap during hit stop fires after it', () => {
    const w = makeWorld();
    const ev = record(w, ['cast']);
    w.requestHitStop(0.1);
    step(w, 2, { castPressed: true });
    expect(ev.cast).toHaveLength(0);
    step(w, 20);
    expect(ev.cast).toHaveLength(1);
  });
});

describe('KZS-082: a secret boss is written in the codex', () => {
  const run = (ids: string[]) => {
    const p = defaultProfile();
    const w = makeWorld();
    const tr = new RunTracker(w);
    for (const id of ids) {
      const a = readyEnemy(w, id);
      a.hp = 0;
      w.killActor(a);
    }
    settleRun(p, tr.facts(false));
    return { p, w };
  };
  it('Your Echo opens its pages; the Wax Twins count when both have fallen', () => {
    const { p, w } = run(['enemy.echo']);
    expect(p.chronicles.bosses).toContain('enemy.echo');
    expect(unlockMet(p, { kind: 'boss', enemy: 'enemy.echo' })).toBe(true);
    // The run's own list decides achievements and best times: secret bosses stay out of it.
    expect(w.run.bossesDefeated).toEqual([]);
    expect(p.achievements).not.toContain('ach.warden_slain');
    expect(run(['enemy.wax_ember', 'enemy.wax_tallow']).p.chronicles.bosses.sort()).toEqual(['enemy.wax_ember', 'enemy.wax_tallow']);
  });
});

describe('KZS-083: erasing progress keeps the settings', () => {
  it('every setting survives and every piece of progress goes', () => {
    const p = defaultProfile('pt');
    p.settings.reduceFlashing = true; p.settings.colorblind = true; p.settings.uiScale = 1.3; p.settings.music = 0;
    p.settings.quality = 'low'; p.settings.aimAssist = 0.9; p.settings.bindings.keys.dash = ['KeyZ'];
    p.echoes = 400; p.runs = 9; p.biomesCleared.push(forest.id); p.chronicles.read.push(forest.id);
    const fresh = freshProgress(p);
    expect(fresh.settings).toEqual(p.settings);
    expect({ ...fresh, settings: null }).toEqual({ ...defaultProfile('pt'), settings: null });
  });
});

describe('KZS-088: the shrine keeps its price', () => {
  const at = (extra: number) => {
    const w = makeWorld(Array.from({ length: 400 }, (_, i) => i + 1).find((s) => generateFloor(s, forest).rooms.some((r) => r.type === 'event'))!);
    const it = w.interactables.find((i) => i.kind === 'shrine')!;
    const cost = Math.round(w.player.maxHp * ROOMS.shrineHpCost);
    w.player.hp = extra === -Infinity ? 1 : cost + extra;
    const hp = w.player.hp;
    return { ok: w.rooms.acceptShrine(it.id), it, paid: hp - w.player.hp, cost };
  };
  it('closed at 1 health and at exactly the price, open one point above', () => {
    for (const x of [-Infinity, 0]) expect(at(x)).toMatchObject({ ok: false, paid: 0, it: { paid: false } });
    const open = at(1);
    expect(open.ok).toBe(true);
    expect(open.paid).toBe(open.cost);
  });
});

describe('KZS-090: a spell placed on the floor lands where the cursor is', () => {
  it('at 2 to 8 m, and never past its range', () => {
    for (const d of [2, 4, 6, 8]) {
      const w = voidArena();
      w.run.loom.fill(null);
      w.run.loom[0] = 'sigil.mire_field';
      w.run.recompile();
      step(w, 1, { castHeld: true, castPressed: true, aimX: w.player.x + d, aimY: w.player.y });
      step(w, 30, { aimX: w.player.x + d, aimY: w.player.y });
      expect(w.areas.length, `${d} m`).toBeGreaterThan(0);
      expect(w.areas[0].x - w.player.x, `${d} m`).toBeCloseTo(d, 1);
    }
  });
});
