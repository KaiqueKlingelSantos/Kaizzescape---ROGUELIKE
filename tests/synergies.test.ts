import { describe, expect, it } from 'vitest';
import { applyDamage, hasStatus, makePacket } from '../src/combat/damage';
import { FEEL, SYNERGY } from '../src/data/balance';
import { STATUS_INDEX, type ElementId, type StatusId } from '../src/data/elements';
import { SIGILS, getSigil } from '../src/data/sigils';
import { ENEMIES } from '../src/data/enemies';
import { SYNERGIES } from '../src/data/synergies';
import { LOOM_LIMITS, compileLoom } from '../src/magic/compiler';
import { buildPacket } from '../src/sim/spells';
import { DMG_DOT, TEAM_ENEMY, type Actor, type Projectile } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { makeWorld, readyEnemy, record, step } from './helpers';
import { loomOf } from './loomSim';

/** The seven synergies of docs/specs/LOOM_2.md §3: one test per rule and per limit. */
interface Cue { id: string; x: number; y: number; toX: number; toY: number; value: number }

function still(w: World, dx: number, dy = 0): Actor {
  const a = readyEnemy(w, 'enemy.thornling', dx, dy);
  a.def = { ...a.def!, resist: {}, attacks: [], knockbackResist: 1 };
  a.hp = a.maxHp = a.poise = a.maxPoise = 1e9;
  a.armor = 0;
  a.ai!.state = 'stagger';
  a.ai!.timer = 1e9;
  return a;
}
function world(loom: string): World {
  const w = makeWorld(4242, { shapes: false });
  w.hitStopEnabled = false;
  w.run.loom = loomOf(loom);
  w.run.recompile();
  return w;
}
const cast = (w: World, dx = 5) => step(w, 1, { castHeld: true, aimX: w.player.x + dx, aimY: w.player.y });
/** A boss that shoots. */
const BOSS = ENEMIES.find((e) => e.archetype === 'boss' && e.attacks.some((k) => k.projectile))!.id;
const names = (loom: string) => compileLoom(loomOf(loom).map(getSigil)).casts[0].nodes[0].synergies.map((s) => s.id);
/** Hits with the packet the first cast of the Loom would carry. */
const strike = (w: World, a: Actor, over = {}) =>
  applyDamage(w, a, { ...buildPacket(w, w.run.compiled.casts[0].nodes[0], 1), critChance: 0, sourceX: w.player.x, sourceY: w.player.y, ...over });
const give = (a: Actor, s: StatusId, time = 3, stacks = 0) => { a.status.time[STATUS_INDEX[s]] = time; a.status.stacks[STATUS_INDEX[s]] = stacks; };
const cues = (w: World, id: string) => { const ev = record(w, ['synergy']); return () => (ev.synergy as Cue[]).filter((c) => c.id === id); };
function shot(w: World, dx: number, over: Partial<Projectile> = {}): Projectile {
  return w.spawnProjectile({ team: TEAM_ENEMY, x: w.player.x + dx, y: w.player.y, vx: 0, vy: 0.001, radius: 0.2, life: 60, packet: makePacket({ amount: 1, sourceTeam: TEAM_ENEMY }), ...over })!;
}

describe('activation', () => {
  it.each([
    ['syn.briar_conduit', 'nature lightning spark_bolt', 'nature spark_bolt'],
    ['syn.gilded_blight', 'poison light spark_bolt', 'poison light rune_burst'],
    ['syn.nightfall_anchor', 'shadow gravity rune_burst', 'shadow gravity spark_bolt'],
    ['syn.winter_briar', 'ice nature mire_field', 'ice mire_field'],
    ['syn.debt_current', 'blood lightning arc_chain', 'blood lightning spark_bolt'],
    ['syn.silent_command', 'arcane wisp_familiar', 'arcane spark_bolt'],
    ['syn.ashen_mirror', 'fire light prism_lance', 'light prism_lance'],
  ])('%s: %s, not %s', (id, yes, no) => {
    expect(names(yes)).toContain(id);
    expect(names(no)).not.toContain(id);
  });
});

describe('Briar Conduit', () => {
  it('sends the arc to every rooted foe within 6 m and tears their roots out', () => {
    const w = world('nature lightning spark_bolt');
    const a = still(w, 4);
    const rooted = [still(w, 7), still(w, 4, 3), still(w, 4, -3), still(w, 4, 5)];
    const free = still(w, 5);
    const far = still(w, 4, 8);
    step(w, 1);
    for (const r of [...rooted, far]) give(r, 'rooted');
    give(a, 'shocked');
    const seen = cues(w, 'syn.briar_conduit');
    strike(w, a);
    step(w, 1);
    for (const r of rooted) { expect(r.hp).toBeLessThan(r.maxHp); expect(hasStatus(r, 'rooted')).toBe(false); }
    expect(free.hp).toBe(free.maxHp);
    expect(far.hp).toBe(far.maxHp);
    expect(seen()).toHaveLength(1);
    expect(seen()[0].value).toBe(4);
  });

  it('is an ordinary arc when nobody is rooted, and leaves the roots of other spells alone', () => {
    for (const [loom, root] of [['nature lightning spark_bolt', false], ['lightning spark_bolt', true]] as const) {
      const w = world(loom);
      const a = still(w, 4);
      const near = [still(w, 5), still(w, 4, 1.5), still(w, 4, -2)];
      step(w, 1);
      if (root) for (const n of near) give(n, 'rooted');
      give(a, 'shocked');
      strike(w, a);
      step(w, 1);
      expect(near.filter((n) => n.hp < n.maxHp)).toHaveLength(2);
      if (root) expect(near.every((n) => hasStatus(n, 'rooted'))).toBe(true);
    }
  });
});

describe('Gilded Blight', () => {
  it('turns five stacks of venom into mana, once every half second', () => {
    const w = world('poison light spark_bolt');
    const a = still(w, 4);
    const b = still(w, 4, 2);
    give(a, 'poisoned', 5, 7);
    give(b, 'poisoned', 5, 7);
    w.ps.mana = 10;
    const seen = cues(w, 'syn.gilded_blight');
    strike(w, a, { elements: [] });
    expect(w.ps.mana).toBe(10 + SYNERGIES.find((s) => s.id === 'syn.gilded_blight')!.effects.harvestMana!);
    expect(a.status.stacks[STATUS_INDEX.poisoned]).toBe(2);
    strike(w, b, { elements: [] });
    expect(b.status.stacks[STATUS_INDEX.poisoned]).toBe(7);
    step(w, Math.ceil(SYNERGY.harvestPause * 60) + 1);
    strike(w, b, { elements: [] });
    expect(b.status.stacks[STATUS_INDEX.poisoned]).toBe(2);
    expect(seen()).toHaveLength(2);
  });

  it('ends the venom when all of it is taken, never fills past the maximum, and lasting damage does not harvest', () => {
    const w = world('poison light spark_bolt');
    const a = still(w, 4);
    give(a, 'poisoned', 5, 5);
    strike(w, a, { elements: [], flags: DMG_DOT });
    expect(a.status.stacks[STATUS_INDEX.poisoned]).toBe(5);
    w.ps.mana = w.stats.maxMana - 1;
    strike(w, a, { elements: [] });
    expect(w.ps.mana).toBe(w.stats.maxMana);
    expect(hasStatus(a, 'poisoned')).toBe(false);
    give(a, 'poisoned', 5, 4);
    step(w, 60);
    give(a, 'poisoned', 5, 4);
    strike(w, a, { elements: [] });
    expect(a.status.stacks[STATUS_INDEX.poisoned]).toBe(4);
  });
});

describe('Nightfall Anchor', () => {
  it('swallows the enemy shots inside the blast, once every 1.5 s, and never those of a boss', () => {
    const w = world('shadow gravity rune_burst');
    still(w, 5);
    const near = [shot(w, 5), shot(w, 4.4)];
    const boss = shot(w, 5.3, { boss: true });
    const far = shot(w, -4);
    const seen = cues(w, 'syn.nightfall_anchor');
    cast(w);
    expect(near.map((p) => p.active)).toEqual([false, false]);
    expect(boss.active).toBe(true);
    expect(far.active).toBe(true);
    expect(seen()).toHaveLength(2);
    const late = shot(w, 5);
    step(w, 45, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    expect(late.active).toBe(true);
    step(w, 75, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    expect(late.active).toBe(false);
  });

  it('keeps its strength when there was nothing to swallow', () => {
    const w = world('shadow gravity rune_burst');
    cast(w);
    step(w, 30);
    const p = shot(w, 5);
    step(w, 40, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    expect(p.active).toBe(false);
  });

  it('the shots of a real boss carry the mark', () => {
    const w = makeWorld(4242);
    const boss = readyEnemy(w, BOSS, 6);
    let marked = 0;
    let plain = 0;
    for (let i = 0; i < 1800; i++) {
      w.player.invuln = 1e9;
      step(w, 1);
      for (const p of w.projectiles) if (p.active && p.team === TEAM_ENEMY) { if (p.boss) marked++; else plain++; }
    }
    expect(boss.alive).toBe(true);
    expect(marked).toBeGreaterThan(0);
    expect(plain).toBe(0);
  });
});

describe('Winter Briar', () => {
  const chilled = (loom = 'ice nature spark_bolt') => {
    const w = world(loom);
    const a = still(w, 4);
    give(a, 'chilled', 3, 4);
    a.status.power[STATUS_INDEX.rooted] = 4; // Nature's own root is spent
    return { w, a };
  };
  it('roots instead of freezing and gives back half a dash', () => {
    const { w, a } = chilled();
    w.ps.dashCharges = 0;
    const seen = cues(w, 'syn.winter_briar');
    strike(w, a);
    expect(hasStatus(a, 'frozen')).toBe(false);
    expect(a.status.time[STATUS_INDEX.rooted]).toBeCloseTo(SYNERGY.thornRoot);
    expect(w.ps.dashRechargeTimer).toBeCloseTo(FEEL.dashRecharge * SYNERGY.thornDash);
    expect(seen()).toHaveLength(1);
  });
  it('gives the dash back once a second however many foes it roots, and pauses per foe as freezing does', () => {
    const { w, a } = chilled();
    w.ps.dashCharges = 0;
    const b = still(w, 4, 2);
    give(b, 'chilled', 3, 4);
    strike(w, a);
    strike(w, b);
    expect(w.ps.dashRechargeTimer).toBeCloseTo(FEEL.dashRecharge * SYNERGY.thornDash);
    give(a, 'rooted', 0);
    give(a, 'chilled', 3, 4);
    strike(w, a);
    expect(hasStatus(a, 'rooted')).toBe(false);
  });
  it('Ice alone still freezes', () => {
    const { w, a } = chilled('ice spark_bolt');
    strike(w, a);
    expect(hasStatus(a, 'frozen')).toBe(true);
  });
});

describe('Debt Current', () => {
  const run = (foes: number, mana = 20, hp?: number, loom = 'blood lightning arc_chain') => {
    const w = world(loom);
    for (let i = 0; i < foes; i++) still(w, 3 + i * 1.2);
    step(w, 1);
    w.ps.mana = mana;
    if (hp !== undefined) w.player.hp = hp;
    const ev = record(w, ['cast', 'hpPaid']);
    const seen = cues(w, 'syn.debt_current');
    cast(w, 4);
    const spent = ev.cast.reduce((s: number, c) => s + (c as { mana: number }).mana, 0);
    return { w, back: w.ps.mana + spent - mana, seen: seen(), paid: ev.hpPaid.length };
  };
  it('brings back 2 mana for each foe after the first, for 2 health', () => {
    const r = run(3);
    expect(r.seen).toHaveLength(1);
    expect(r.seen[0].value).toBe(4);
    expect(r.back).toBeGreaterThan(3.9);
    expect(r.back).toBeLessThan(5); // the tick's regeneration aside
    expect(r.paid).toBe(1);
  });
  it('one foe returns nothing and costs nothing; many return no more than 8', () => {
    const one = run(1);
    expect(one.seen).toHaveLength(0);
    expect(one.paid).toBe(0);
    expect(run(7).seen[0].value).toBe(SYNERGY.returnMax);
    expect(run(7, 40, undefined, 'blood lightning multishot multishot arc_chain').seen[0].value).toBe(SYNERGY.returnMax);
  });
  it('never kills', () => {
    const r = run(3, 20, 1);
    expect(r.w.player.alive).toBe(true);
    expect(r.w.player.hp).toBeGreaterThanOrEqual(1);
  });
});

describe('Ashen Mirror', () => {
  it('leaves a line that burns whoever stands in it for 2 s, without crits or synergies of its own', () => {
    const w = world('fire light prism_lance');
    cast(w);
    expect(w.weave.lines).toHaveLength(1);
    const line = w.weave.lines[0];
    expect(line.packet.weave).toBeNull();
    expect(line.packet.elements).toEqual(['fire']);
    const a = still(w, 4);
    const off = still(w, 4, 2.5);
    step(w, 60);
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(hasStatus(a, 'burning')).toBe(true);
    expect(off.hp).toBe(off.maxHp);
    step(w, 70);
    expect(w.weave.lines).toHaveLength(0);
  });
  it('keeps three lines at most, and several lines burn a foe once', () => {
    const burned = (lines: number) => {
      const w = world('fire light prism_lance');
      cast(w);
      const l = w.weave.lines[0];
      while (w.weave.lines.length < lines) w.weave.lines.push({ ...l });
      const a = still(w, 4);
      const ev = record(w, ['hit']);
      step(w, 40);
      return ev.hit.filter((h) => !(h as { dot: boolean }).dot && (h as { targetId: number }).targetId === a.id).length;
    };
    expect(burned(3)).toBe(burned(1));
    const w = world('fire light multishot multishot prism_lance');
    step(w, 60, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    expect(w.weave.lines.length).toBe(SYNERGY.maxLines);
  });
});

describe('Silent Command', () => {
  const target = (loom: string, aimX: number, aimY: number) => {
    const w = world(loom);
    const near = still(w, -2.5, -1);
    const far = still(w, 3, 5);
    step(w, 1, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    step(w, 90, { aimX: w.player.x + aimX, aimY: w.player.y + aimY });
    return { near: near.maxHp - near.hp, far: far.maxHp - far.hp };
  };
  it('familiars shoot at the foe nearest to the aim', () => {
    const r = target('arcane wisp_familiar', 3, 4);
    expect(r.near).toBe(0);
    expect(r.far).toBeGreaterThan(0);
  });
  it('without a foe near the aim, or without the synergy, they choose the nearest', () => {
    for (const r of [target('arcane wisp_familiar', 0, -7), target('fire wisp_familiar', 3, 4)]) {
      expect(r.far).toBe(0);
      expect(r.near).toBeGreaterThan(0);
    }
  });
});

describe('all of them together', () => {
  const added = SYNERGIES.slice(-7);
  it('none multiplies damage', () => {
    for (const s of added) {
      expect(s.effects.damageMul, s.id).toBeUndefined();
      expect(s.effects.critBonus, s.id).toBeUndefined();
      expect(s.effects.potencyMul, s.id).toBeUndefined();
    }
  });
  it('each of the ten elements takes part in at least two synergies', () => {
    const uses = new Map<ElementId, number>();
    for (const s of SYNERGIES) for (const e of s.requires.elements ?? []) uses.set(e, (uses.get(e) ?? 0) + 1);
    expect(uses.size).toBe(10);
    for (const [e, n] of uses) expect(n, e).toBeGreaterThanOrEqual(2);
  });
  /** Every pair of the six on every delivery, with the sigils that multiply hits, against a pack for 6 s. */
  const pairs: Array<[ElementId, ElementId]> = [['nature', 'lightning'], ['poison', 'light'], ['shadow', 'gravity'], ['ice', 'nature'], ['blood', 'lightning'], ['fire', 'light']];
  const play = (loom: string[]) => {
    const w = makeWorld(777);
    w.hitStopEnabled = false;
    w.run.loom = loom;
    w.run.recompile();
    w.player.maxHp = w.player.hp = 1e6;
    for (let i = 0; i < 8; i++) still(w, 3 + (i % 4), (i % 3) - 1);
    let hits = 0;
    let most = 0;
    let digest = 0;
    w.events.on('hit', (h) => { hits++; digest = (digest * 31 + Math.round(h.amount * 100)) % 1e9; });
    for (let t = 0; t < 360; t++) {
      const before = hits;
      step(w, 1, { castHeld: true, aimX: w.player.x + 4, aimY: w.player.y, dashPressed: t % 50 === 0 });
      most = Math.max(most, hits - before);
    }
    return { most, digest, lines: w.weave.lines.length };
  };
  it.each(pairs)('%s and %s stay bounded and repeat exactly, on every delivery', (a, b) => {
    for (const d of SIGILS.filter((s) => s.kind === 'delivery' && !s.fusion)) {
      const loom = [`sigil.element.${a}`, `sigil.element.${b}`, 'sigil.multishot', 'sigil.echo', 'sigil.splitting', d.id];
      const r = play(loom);
      expect(r.most, d.id).toBeLessThan(400);
      expect(r.lines).toBeLessThanOrEqual(SYNERGY.maxLines);
      if (d.id === 'sigil.arc_chain') expect(play(loom)).toEqual(r);
    }
  }, 30_000);
  it('a cast still carries at most two elements, so at most one of the six pairs', () => {
    expect(LOOM_LIMITS.maxElements).toBe(2);
    const node = compileLoom(loomOf('nature lightning blood arc_chain').map(getSigil)).casts[0].nodes[0];
    expect(node.synergies.map((s) => s.id)).toContain('syn.debt_current');
    expect(node.synergies.map((s) => s.id)).not.toContain('syn.briar_conduit');
  });
});
