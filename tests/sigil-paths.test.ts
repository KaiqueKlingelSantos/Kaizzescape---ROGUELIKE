import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { CHARACTERS } from '../src/data/characters';
import { CONTENT_PT } from '../src/data/contentText';
import { FUSION_RECIPES } from '../src/data/fusions';
import { pathsOf, SIGIL_PATHS } from '../src/data/sigilPaths';
import { getSigil } from '../src/data/sigils';
import { RunState } from '../src/sim/run';
import { TEAM_ENEMY, TEAM_PLAYER } from '../src/sim/types';
import { DT, makeWorld, record, step } from './helpers';
import { simulateLoom, type LoomSimOptions } from './loomSim';

const SIGILS_WITH_PATHS = [...new Set(SIGIL_PATHS.map((p) => p.sigil))];
/** One foe near, a pack near, a pack that walks, a pack far away. */
const SCENES: Record<string, LoomSimOptions> = {
  one: { warm: 2, duration: 12 },
  pack: { warm: 2, duration: 12, pack: true },
  walking: { warm: 2, duration: 12, pack: true, walking: true },
  close: { warm: 2, duration: 12, pack: true, distance: 1.8 },
  around: { warm: 2, duration: 12, surround: true, distance: 3 },
  far: { warm: 2, duration: 12, pack: true, distance: 10 },
};
const measure = (sigil: string, path?: string) =>
  Object.values(SCENES).map((o) => simulateLoom([sigil, null, null, null, null, null], { ...o, paths: path ? [path] : [], noTrait: true }).dps);

/** Of 60 shots flown at the hero from all sides during the 5 s after one cast, how many the shards stop. */
function shotsStopped(path?: string): number {
  const w = makeWorld(4242);
  w.run.loom.fill(null);
  w.run.loom[0] = 'sigil.orbit_shards';
  if (path) w.run.takePath(path);
  w.run.recompile();
  const p = w.player;
  let hurt = 0;
  w.events.on('playerHurt', () => { hurt++; });
  step(w, 1, { castHeld: true });
  for (let i = 0; i < 300; i++) {
    p.hp = p.maxHp;
    p.invuln = 0;
    if (i % 5 === 0) {
      const a = i * 2.4;
      w.spawnProjectile({ team: TEAM_ENEMY, x: p.x + Math.cos(a) * 3, y: p.y + Math.sin(a) * 3, vx: -Math.cos(a) * 7, vy: -Math.sin(a) * 7, life: 2, radius: 0.24, packet: makePacket({ amount: 1, sourceTeam: TEAM_ENEMY }) });
    }
    step(w, 1);
  }
  return 60 - hurt;
}

const table = new Map(SIGILS_WITH_PATHS.map((id) => [id, { base: measure(id), paths: pathsOf(id).map((p) => ({ p, dps: measure(id, p.id) })) }]));

if (process.env.KZS_PATH_TABLE) for (const [id, { base, paths }] of table) console.log([[id, base], ...paths.map((x) => [x.p.name, x.dps])].map(([n, r]) => String(n).padEnd(24) + (r as number[]).map((v) => v.toFixed(1).padStart(8)).join('')).join('\n'));

describe('Sigil paths (LOOM_2 §6)', () => {
  it('six deliveries have three paths each, and every hero starts with one of them', () => {
    expect(SIGILS_WITH_PATHS).toHaveLength(6);
    for (const id of SIGILS_WITH_PATHS) expect(pathsOf(id)).toHaveLength(3);
    expect(new Set(SIGIL_PATHS.map((p) => p.id)).size).toBe(18);
    for (const c of CHARACTERS) expect(c.startLoom.some((id) => id && pathsOf(id).length > 0), c.id).toBe(true);
  });

  it('every path changes the shape of the delivery, never only its damage, and has text in both languages', () => {
    const NUMBERS = new Set(['damage']);
    for (const p of SIGIL_PATHS) {
      const shape = [...Object.keys(p.stats ?? {}).filter((k) => !NUMBERS.has(k)), ...Object.keys(p.builtIn ?? {}).filter((k) => k !== 'critBonus')];
      expect(shape.length, p.id).toBeGreaterThan(0);
      expect(p.builtIn?.damageBonus, p.id).toBeUndefined();
      expect(CONTENT_PT[p.id]?.name, p.id).toBeTruthy();
      expect(CONTENT_PT[p.id]?.description, p.id).toBeTruthy();
    }
  });

  it('on one foe no path deals more than 1.4 times the plain sigil; in no scene more than 2.4 times', () => {
    for (const [id, { base, paths }] of table) for (const { p, dps } of paths) {
      if (base[0] > 0) expect(dps[0] / base[0], `${p.id} on one foe`).toBeLessThanOrEqual(1.4);
      base.forEach((b, i) => { if (b > 0) expect(dps[i] / b, `${p.id} ${Object.keys(SCENES)[i]} (${id})`).toBeLessThanOrEqual(2.4); });
    }
  });

  it('no path beats another of the same sigil in every scene', () => {
    for (const { paths } of table.values()) for (const a of paths) for (const b of paths) {
      if (a === b) continue;
      expect((a.dps.some((x, i) => x > b.dps[i] * 1.02) || (a.p.sigil === 'sigil.orbit_shards' && shotsStopped(a.p.id) > shotsStopped(b.p.id) * 1.1)), `${a.p.id} never better than ${b.p.id}`).toBe(true);
    }
  });

  it('Bulwark is the shelter it says it is; Parting Volley gives shelter up', () => {
    const plain = shotsStopped();
    expect(shotsStopped('path.orbit_shards.bulwark')).toBeGreaterThan(plain * 1.3);
    expect(shotsStopped('path.orbit_shards.parting_volley')).toBeLessThan(plain);
  });

  it('a path reaches its own delivery and no other of the same cast', () => {
    const run = new RunState(1, 'char.kaizz', [], []);
    run.loom = ['sigil.twin_cast', 'sigil.spark_bolt', 'sigil.coil_bolt', null, null, null];
    expect(run.takePath('path.spark_bolt.chain_reaction')).toBe(true);
    const [spark, coil] = run.compiled.casts[0].nodes;
    expect(spark.mods.splits).toBe(3);
    expect(coil.mods.splits).toBe(0);
    expect(getSigil('sigil.spark_bolt').builtIn).toBeUndefined(); // the catalog stays as it is
  });

  it('works with a modifier of the same kind: the bonuses join, they do not replace each other', () => {
    const run = new RunState(1, 'char.kaizz', [], []);
    run.loom = ['sigil.piercing', 'sigil.heavy_orb', null, null, null, null];
    run.takePath('path.heavy_orb.undertow');
    expect(run.compiled.casts[0].nodes[0].mods.pierce).toBe(4);
  });

  it('is taken once, only for a held sigil, and holds for every copy of it', () => {
    const run = new RunState(1, 'char.kaizz', [], []);
    expect(run.pathOptions()).toEqual(['sigil.spark_bolt', 'sigil.arc_chain']);
    expect(run.takePath('path.heavy_orb.undertow')).toBe(false);
    expect(run.takePath('path.arc_chain.swarm')).toBe(true);
    expect(run.takePath('path.arc_chain.far_thread')).toBe(false);
    expect(run.sigilDef('sigil.arc_chain').stats!.count).toBe(7);
    expect(run.pathOptions()).toEqual(['sigil.spark_bolt']);
  });

  it('fusing the last copy consumes the path; another copy keeps it', () => {
    const recipe = FUSION_RECIPES.find((r) => pathsOf(r.a).length > 0 && r.a !== r.b)!;
    for (const copies of [1, 2]) {
      const run = new RunState(1, 'char.kaizz', [], []);
      run.loom.fill(null);
      run.bag = [...Array.from({ length: copies }, () => recipe.a), recipe.b];
      run.takePath(pathsOf(recipe.a)[0].id);
      run.fuse(recipe.a, recipe.b);
      expect(run.paths.has(recipe.a)).toBe(copies === 2);
    }
  });

  it('a knot waits after the second fight of a floor; it opens once and only for an offered path', () => {
    const w = makeWorld(61);
    const fights = w.floor.rooms.filter((r) => r.type === 'combat' && r.onCriticalPath).sort((a, b) => a.depth - b.depth);
    const knots = () => w.interactables.filter((i) => i.kind === 'pathKnot');
    fights.slice(0, 2).forEach((room, n) => {
      expect(knots()).toHaveLength(0);
      w.player.x = room.cx + 0.5;
      w.player.y = room.cy + 0.5;
      for (let i = 0; i < 90 / DT && w.rooms.state[room.index].phase !== 'cleared'; i++) {
        w.player.hp = w.player.maxHp;
        step(w, 1);
        for (const a of [...w.actors]) if (a !== w.player && a.alive) applyDamage(w, a, makePacket({ amount: 1e6, sourceTeam: TEAM_PLAYER }));
      }
      expect(knots()).toHaveLength(n);
    });
    const [knot] = knots();
    for (const o of w.interactables) if (o !== knot) expect(Math.hypot(o.x - knot.x, o.y - knot.y), `room for ${o.kind}`).toBeGreaterThan(1.2);
    const ev = record(w, ['interact', 'pathTaken']);
    w.rooms.interact(knot);
    expect(ev.interact).toHaveLength(1);
    expect(w.rooms.choosePath(knot.id, 'path.heavy_orb.undertow')).toBe(false);
    expect(knot.used).toBe(false);
    expect(w.rooms.choosePath(knot.id, 'path.spark_bolt.overcharge')).toBe(true);
    expect(w.rooms.choosePath(knot.id, 'path.arc_chain.swarm')).toBe(false);
    expect(ev.pathTaken).toHaveLength(1);
    expect(w.run.paths.get('sigil.spark_bolt')).toBe('path.spark_bolt.overcharge');
  });
});
