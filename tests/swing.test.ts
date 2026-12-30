import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { FEEL } from '../src/data/balance';
import { STATUS_INDEX } from '../src/data/elements';
import { GEAR, getGear, WEAPON_CLASSES, WEAPON_RULES, type WeaponClass } from '../src/data/gear';
import { comboRate, comboTime, movesetOf, MOVESETS, SWING } from '../src/data/movesets';
import { DMG_NO_CRIT, TEAM_ENEMY, TEAM_PLAYER, type Actor } from '../src/sim/types';
import type { SimInput, World } from '../src/sim/world';
import { DT, makeWorld, readyEnemy, record, step } from './helpers';

type Hit = { amount: number; crit: boolean; targetId: number; toPlayer: boolean };
/** The plainest weapon of each kind. */
const PLAIN: Record<WeaponClass, string> = { sword: 'gear.turnkey_blade', dagger: 'gear.needle_pair', axe: 'gear.woodward_axe', spear: 'gear.heron_lance', staff: 'gear.ashwood_crook', grimoire: 'gear.marginalia' };

function armed(def: string, rolls: { affix: string; q: number }[] = [], character = 'char.sefa'): World {
  const w = makeWorld(4242, { character, meta: [{ stat: 'critChance', op: 'add', value: -1 }] });
  w.run.equip({ uid: def, def, rarity: getGear(def).legendary ? 'legendary' : 'rare', temper: 0, rolls });
  w.stats.strikeSpeed = 1;
  w.hitStopEnabled = false;
  step(w, 1);
  w.ps.mana = w.stats.maxMana / 2;
  return w;
}
function dummy(w: World, dx = 1.5, dy = 0): Actor {
  const a = readyEnemy(w, 'enemy.thornling', dx, dy);
  a.maxHp = a.hp = 1e6;
  a.armor = 0;
  a.maxPoise = a.poise = 1e9;
  a.ai!.timer = 1e9;
  a.ai!.state = 'recover';
  return a;
}
const ticks = (s: number) => Math.ceil(s / DT - 1e-6);
const east = (w: World, o: Partial<SimInput> = {}): Partial<SimInput> => ({ aimX: w.player.x + 5, aimY: w.player.y, ...o });
const press = (w: World, o: Partial<SimInput> = {}) => step(w, 1, east(w, { strikePressed: true, ...o }));
const wait = (w: World, s: number, o: Partial<SimInput> = {}) => { for (let i = ticks(s); i > 0; i--) step(w, 1, east(w, o)); };
const hits = (ev: Record<string, unknown[]>) => (ev.hit as Hit[]).filter((h) => !h.toPlayer);
/** Holds the button through a plain blow until the heavy one has been let go with full force, and lets it end. */
function heavy(w: World, share = 1): void {
  const { heavy: h } = w.run.moves!;
  press(w, { strikeHeld: true });
  while (w.swing.phase !== 'gather') step(w, 1, east(w, { strikeHeld: true }));
  while (w.swing.gathered < share) step(w, 1, east(w, { strikeHeld: true }));
  wait(w, h.wind + h.active + 0.05);
}
const hurt = (w: World, amount: number) => applyDamage(w, w.player, makePacket({ amount, sourceTeam: TEAM_ENEMY, flags: DMG_NO_CRIT }));

describe('movesets', () => {
  it('every kind fights differently, and none is far above another against one foe', () => {
    const rates = WEAPON_CLASSES.map((c) => comboRate(MOVESETS[c]));
    expect(new Set(WEAPON_CLASSES.map((c) => comboTime(MOVESETS[c]).toFixed(2))).size).toBe(WEAPON_CLASSES.length);
    // Those that fight from afar pay for it.
    for (const c of ['staff', 'grimoire'] as const) expect(comboRate(MOVESETS[c])).toBeLessThan(Math.min(...rates.slice(0, 4)) * 0.6);
    expect(Math.max(...rates.slice(0, 4)) / Math.min(...rates.slice(0, 4))).toBeLessThan(1.4);
  });

  it('every blow has a beginning, a middle and an end, and the last of a sequence is its ender', () => {
    for (const g of GEAR.filter((x) => x.weapon)) {
      const { combo, heavy: h } = movesetOf(g.weapon!, g.moves);
      for (const b of [...combo, h]) {
        expect(b.active, g.id).toBeGreaterThan(0);
        expect(b.recover, g.id).toBeGreaterThanOrEqual(0.1);
        expect(b.wind, g.id).toBeLessThanOrEqual(0.25);
        expect(b.shape === 'shot', g.id).toBe(b.shot !== null);
      }
      expect(combo.map((b) => b.ender), g.id).toEqual(combo.map((_, i) => i === combo.length - 1));
      expect(h.charge, g.id).toBeGreaterThan(0);
      expect(h.ender, g.id).toBe(true);
    }
  });

  it('a legendary changes how its kind fights, not only its numbers', () => {
    for (const g of GEAR.filter((x) => x.weapon && x.legendary)) {
      expect(movesetOf(g.weapon!, g.moves), g.id).not.toEqual(MOVESETS[g.weapon!]);
    }
  });
});

describe('a blow', () => {
  it('begins at once, lands after it is ready, and strikes each foe once', () => {
    const w = armed(PLAIN.sword);
    const ev = record(w, ['hit', 'playerSwing']);
    dummy(w);
    const [b] = w.run.moves!.combo;
    press(w);
    expect(w.swing.phase).toBe('wind');
    expect(hits(ev)).toHaveLength(0);
    wait(w, b.wind + b.active + 0.02);
    expect(ev.playerSwing).toHaveLength(1);
    expect(hits(ev)).toHaveLength(1);
    wait(w, 1);
    expect(hits(ev)).toHaveLength(1);
    expect(w.swing.phase).toBe('idle');
  });

  it('meets foes as the edge comes to them', () => {
    const w = armed(PLAIN.sword);
    const first = dummy(w, 1.2, 1.2), last = dummy(w, 1.2, -1.2);
    const met: number[] = [];
    w.events.on('strikeHit', (e) => met.push(e.y));
    press(w);
    wait(w, 0.2);
    expect(met).toHaveLength(2);
    expect(met[0]).toBeCloseTo(first.y, 0);
    met.length = 0;
    press(w); // the second comes back the other way
    wait(w, 0.4);
    expect(met[0]).toBeCloseTo(last.y, 0);
  });

  it('goes where the hero aimed as it began to land, wherever the aim goes after', () => {
    const w = armed(PLAIN.sword);
    press(w);
    while (w.swing.phase !== 'active') step(w, 1, east(w));
    step(w, 2, { aimX: w.player.x - 5, aimY: w.player.y });
    expect(w.swing.angle).toBeCloseTo(0);
  });

  it('is never slower than its numbers, at any strike speed', () => {
    for (const speed of [1, 1.37, 2.4]) {
      const w = armed(PLAIN.dagger);
      w.stats.strikeSpeed = speed;
      const ev = record(w, ['playerSwing']);
      step(w, ticks(6), { strikeHeld: true, castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
      const m = w.run.moves!;
      const due = (6 * speed * m.combo.length) / comboTime(m);
      expect(ev.playerSwing.length, `${speed}`).toBeGreaterThan(due * 0.97 - 1);
      expect(ev.playerSwing.length, `${speed}`).toBeLessThan(due + 1.5);
    }
  });
});

describe('the sequence', () => {
  it('goes on while the presses come, and starts over after a pause', () => {
    for (const c of WEAPON_CLASSES) {
      const w = armed(PLAIN[c]);
      const steps: number[] = [];
      w.events.on('playerSwing', (e) => steps.push(e.step));
      for (let i = 0; i < 4; i++) { press(w); while (w.swing.phase !== 'idle') step(w, 1, east(w)); }
      expect(steps, c).toEqual([0, 1, 2, 0]);
      press(w);
      wait(w, 1 + SWING.window);
      press(w);
      wait(w, 0.4);
      expect(steps.at(-1), c).toBe(0);
    }
  });

  it('keeps a press made during a blow for the next one', () => {
    const w = armed(PLAIN.axe);
    const ev = record(w, ['playerSwing']);
    press(w);
    while (w.swing.phase !== 'active') step(w, 1, east(w));
    press(w);
    wait(w, comboTime(w.run.moves!));
    expect(ev.playerSwing).toHaveLength(2);
  });

  it('repeats by itself while the hero is casting with the button held', () => {
    const w = armed(PLAIN.sword);
    w.run.loom = [];
    w.run.recompile();
    const ev = record(w, ['playerSwing']);
    wait(w, 1.3, { strikeHeld: true, castHeld: true });
    expect(ev.playerSwing.length).toBeGreaterThanOrEqual(3);
  });
});

describe('the gathered blow', () => {
  it('is what holding on gives; full force goes by itself in the end', () => {
    for (const c of WEAPON_CLASSES) {
      const w = armed(PLAIN[c]);
      const ev = record(w, ['playerSwing', 'gear']);
      wait(w, 3, { strikeHeld: true });
      const heavies = (ev.playerSwing as { heavy: boolean; power: number }[]).filter((e) => e.heavy);
      expect(heavies.length, c).toBeGreaterThanOrEqual(1);
      expect(heavies[0].power, c).toBe(1);
      expect((ev.gear as { kind: string }[]).some((e) => e.kind === 'gathered'), c).toBe(true);
    }
  });

  it('is stronger the longer it was held, and a plain blow when hardly held', () => {
    const at = (share: number) => {
      const w = armed(PLAIN.sword);
      const ev = record(w, ['playerSwing']);
      heavy(w, share);
      return (ev.playerSwing as { heavy: boolean; power: number }[])[1];
    };
    expect(at(0.2).heavy).toBe(false);
    expect(at(0.7).heavy).toBe(true);
    expect(at(0.7).power).toBeGreaterThan(SWING.weakest);
    expect(at(0.7).power).toBeLessThan(at(1).power);
  });

  it('of the magic weapons costs mana, and lands half without it', () => {
    for (const c of ['staff', 'grimoire'] as const) {
      const w = armed(PLAIN[c]);
      w.stats.manaRegen = 0;
      w.ps.mana = 50;
      heavy(w);
      expect(w.ps.mana, c).toBeCloseTo(50 - w.run.moves!.heavy.cost);
      const poor = armed(PLAIN[c]);
      poor.stats.manaRegen = 0;
      poor.ps.mana = 1;
      const ev = record(poor, ['playerSwing']);
      heavy(poor);
      expect((ev.playerSwing as { power: number }[]).at(-1)!.power, c).toBeCloseTo(SWING.unpaid);
      expect(poor.ps.mana, c).toBe(1);
    }
  });
});

describe('what cuts a blow', () => {
  it('a dash cuts what is getting ready, waits for what is landing, and keeps the sequence after it', () => {
    const w = armed(PLAIN.axe);
    const ev = record(w, ['playerSwing']);
    press(w);
    step(w, 1, east(w, { dashPressed: true }));
    expect(w.ps.dashTime).toBeGreaterThan(0);
    wait(w, 1);
    expect(ev.playerSwing).toHaveLength(0);
    press(w);
    while (w.swing.phase !== 'active') step(w, 1, east(w));
    step(w, 1, east(w, { dashPressed: true }));
    expect(w.ps.dashTime).toBeLessThanOrEqual(0);
    while (w.swing.phase === 'active') step(w, 1, east(w));
    step(w, 1, east(w));
    expect(w.ps.dashTime).toBeGreaterThan(0);
    while (w.ps.dashTime > 0) step(w, 1, east(w));
    press(w);
    wait(w, 0.4);
    expect((ev.playerSwing as { step: number }[]).at(-1)!.step).toBe(1);
  });

  it('a cast waits for the blow to land and cuts its end', () => {
    const w = armed(PLAIN.sword);
    w.run.loom = ['sigil.spark_bolt'];
    w.run.recompile();
    w.ps.castCooldown = w.ps.recharge = 0;
    const ev = record(w, ['cast', 'playerStrike']);
    press(w);
    step(w, 1, east(w, { castPressed: true }));
    expect(ev.cast).toHaveLength(0);
    while (ev.playerStrike.length === 0) step(w, 1, east(w));
    step(w, 1, east(w));
    expect(ev.cast).toHaveLength(1);
    expect(w.swing.phase).toBe('recover');
  });

  it('a strong hit breaks it, a scratch does not, and the axe holds its ground', () => {
    const gathering = (def: string, share: number) => {
      const w = armed(def);
      press(w, { strikeHeld: true });
      while (w.swing.phase !== 'gather') step(w, 1, east(w, { strikeHeld: true }));
      w.player.invuln = 0;
      const amount = hurt(w, w.player.maxHp * share);
      return { phase: w.swing.phase, amount };
    };
    expect(gathering(PLAIN.sword, 0.05).phase).toBe('gather');
    expect(gathering(PLAIN.sword, 0.3).phase).toBe('idle');
    const axe = gathering(PLAIN.axe, 0.3);
    expect(axe.phase).toBe('gather');
    expect(axe.amount).toBeLessThan(gathering(PLAIN.sword, 0.3).amount * 0.85);
  });

  it('nothing is left of the last weapon when another is taken up, or none', () => {
    const w = armed(PLAIN.grimoire);
    const a = dummy(w, 4);
    press(w);
    wait(w, 0.5);
    expect(w.swing.marks.get(a.id)?.n).toBe(1);
    press(w);
    w.run.equip({ uid: 'x', def: PLAIN.sword, rarity: 'common', temper: 0, rolls: [] });
    step(w, 1, east(w));
    expect(w.swing.phase).toBe('idle');
    expect(w.swing.marks.size).toBe(0);
    const ev = record(w, ['hit', 'playerSwing']);
    wait(w, 1);
    expect(ev.playerSwing).toHaveLength(0);
    expect(hits(ev)).toHaveLength(0);
    w.run.unequip('weapon');
    step(w, 1);
    a.x = w.player.x + 1.5;
    press(w);
    expect(hits(ev)).toHaveLength(1);
    expect(w.ps.strikeCooldown).toBe(FEEL.strikeCooldown);
  });

  it('a hero who falls strikes no more', () => {
    const w = armed(PLAIN.sword);
    dummy(w);
    const ev = record(w, ['hit']);
    press(w);
    w.player.invuln = 0;
    hurt(w, 1e6);
    wait(w, 0.5);
    expect(hits(ev)).toHaveLength(0);
    expect(w.swing.phase).toBe('idle');
  });
});

describe('sword', () => {
  it('ends with a thrust forward that stops at the foe; gathered, it goes all around', () => {
    const w = armed(PLAIN.sword);
    const x = w.player.x;
    for (let i = 0; i < 3; i++) { press(w); while (w.swing.phase !== 'idle') step(w, 1, east(w)); }
    expect(w.player.x - x).toBeCloseTo(w.run.moves!.combo[2].lunge, 1);
    const near = armed(PLAIN.sword);
    const a = dummy(near, 0.9);
    const from = near.player.x;
    for (let i = 0; i < 3; i++) { press(near); a.x = from + 0.9; a.y = near.player.y; while (near.swing.phase !== 'idle') { a.kx = a.ky = 0; a.x = from + 0.9; step(near, 1, east(near)); } }
    expect(near.player.x - from).toBeLessThan(0.1);
    const round = armed(PLAIN.sword);
    const foes = [dummy(round, 0, 1.8), dummy(round, -1.8, 0), dummy(round, 0, -1.8)];
    const ev = record(round, ['hit']);
    heavy(round);
    expect(new Set(hits(ev).map((h) => h.targetId))).toEqual(new Set(foes.map((f) => f.id)));
  });
});

describe('daggers', () => {
  it('end with two cuts, and gathered go through the foe', () => {
    const w = armed(PLAIN.dagger);
    const a = dummy(w, 1.3);
    const ev = record(w, ['hit']);
    const per: number[] = [];
    for (let i = 0; i < 3; i++) { ev.hit.length = 0; press(w); while (w.swing.phase !== 'idle') { a.kx = 0; a.x = w.player.x + 1.3; step(w, 1, east(w)); } per.push(hits(ev).length); }
    expect(per).toEqual([1, 1, 2]);
    const rush = armed(PLAIN.dagger);
    dummy(rush, 1.6);
    const x = rush.player.x;
    heavy(rush);
    expect(rush.player.x - x).toBeGreaterThan(2.4);
  });
});

describe('axe', () => {
  it('deals more to a foe off its balance, throws farther and wears down more than the sword', () => {
    const push = (c: WeaponClass) => {
      const w = armed(PLAIN[c]);
      const a = dummy(w);
      a.poise = a.maxPoise = 1e6;
      const ev = record(w, ['hit']);
      press(w);
      let k = 0;
      while (w.swing.phase !== 'idle') { step(w, 1, east(w)); k = Math.max(k, Math.abs(a.kx)); }
      return { k, poise: (1e6 - a.poise) / hits(ev)[0].amount, amount: hits(ev)[0].amount };
    };
    expect(push('axe').k).toBeGreaterThan(push('sword').k * 1.4);
    expect(push('axe').poise).toBeGreaterThan(push('sword').poise * 1.3);
    const w = armed(PLAIN.axe);
    const a = dummy(w);
    a.ai!.state = 'stagger';
    const ev = record(w, ['hit']);
    press(w);
    wait(w, 0.4);
    expect(hits(ev)[0].amount).toBeCloseTo(push('axe').amount * (1 + WEAPON_RULES.axe.bonus));
  });

  it('The Last Verdict: only a full charge sends the second wave, wider than the first', () => {
    const w = armed('gear.last_verdict');
    const far = dummy(w, 4.4);
    const ev = record(w, ['hit', 'blowBurst']);
    heavy(w, 0.7);
    wait(w, 0.5);
    expect(ev.blowBurst).toHaveLength(0);
    ev.hit.length = 0;
    heavy(w);
    wait(w, 0.5);
    expect((ev.blowBurst as { kind: string }[]).map((e) => e.kind)).toEqual(['wave']);
    expect(hits(ev).map((h) => h.targetId)).toEqual([far.id]);
  });
});

describe('spear', () => {
  it('reaches near foes before far ones, and gathered goes farther', () => {
    const w = armed(PLAIN.spear);
    const near = dummy(w, 1), far = dummy(w, 3.5), beyond = dummy(w, 5);
    const ev = record(w, ['hit']);
    press(w);
    wait(w, 0.3);
    expect(hits(ev).map((h) => h.targetId)).toEqual([near.id, far.id]);
    beyond.x = w.player.x + 5; beyond.y = w.player.y;
    ev.hit.length = 0;
    heavy(w);
    expect(hits(ev).some((h) => h.targetId === beyond.id)).toBe(true);
  });
});

describe('staff', () => {
  it('lets go bolts that carry the element of the last cast, for a while', () => {
    const w = armed(PLAIN.staff);
    w.run.loom = ['sigil.element.ice', 'sigil.spark_bolt'];
    w.run.recompile();
    const a = dummy(w, 5);
    const el = () => { const ev = record(w, ['strikeHit']); w.swing.cancel(); press(w); wait(w, 0.6); return (ev.strikeHit as { element: string | null }[])[0].element; };
    expect(el()).toBeNull();
    w.ps.castCooldown = w.ps.recharge = 0;
    step(w, 1, east(w, { castPressed: true }));
    for (const p of w.projectiles) w.killProjectile(p);
    a.x = w.player.x + 5; a.y = w.player.y;
    expect(el()).toBe('ice');
    wait(w, WEAPON_RULES.staff.channel);
    a.x = w.player.x + 5; a.y = w.player.y;
    expect(el()).toBeNull();
  });

  it('ends with a pulse that pushes all around; gathered, an orb goes through and bursts', () => {
    const w = armed(PLAIN.staff);
    const a = dummy(w, -1.6);
    for (let i = 0; i < 3; i++) { press(w); while (w.swing.phase !== 'idle') step(w, 1, east(w)); }
    expect(a.x).toBeLessThan(w.player.x - 1.8);
    const orb = armed(PLAIN.staff);
    const ev = record(orb, ['blowBurst']);
    heavy(orb);
    wait(orb, 1.5);
    expect((ev.blowBurst as { kind: string }[]).map((e) => e.kind)).toEqual(['orb']);
  });
});

describe('grimoire', () => {
  it('writes runes, then reads them: each foe takes as much as it bears, and those beside it a little', () => {
    const w = armed(PLAIN.grimoire);
    const a = dummy(w, 4), beside = dummy(w, 4, 1);
    const ev = record(w, ['hit']);
    const stay = () => { a.x = w.player.x + 4; a.y = w.player.y; beside.x = a.x; beside.y = a.y + 1; a.kx = a.ky = beside.kx = beside.ky = 0; };
    const go = () => { press(w); while (w.swing.phase !== 'idle') { stay(); step(w, 1, east(w)); } };
    go();
    go();
    for (let i = 0; i < 4; i++) { stay(); step(w, 1, east(w)); }
    expect(w.swing.marks.get(a.id)?.n).toBe(2);
    ev.hit.length = 0;
    go();
    const on = (id: number) => hits(ev).filter((h) => h.targetId === id).reduce((s, h) => s + h.amount, 0);
    expect(on(a.id)).toBeCloseTo(on(beside.id) * 2);
    expect(w.swing.marks.size).toBe(0);
  });

  it('has nothing to read without runes: it writes instead. Runes fade', () => {
    const w = armed(PLAIN.grimoire);
    const shapes: string[] = [];
    w.events.on('playerSwing', (e) => shapes.push(e.shape));
    for (let i = 0; i < 3; i++) { press(w); while (w.swing.phase !== 'idle') step(w, 1, east(w)); }
    expect(shapes).toEqual(['shot', 'shot', 'shot']);
    dummy(w, 4);
    press(w);
    wait(w, 0.5);
    expect(w.swing.marks.size).toBe(1);
    wait(w, SWING.marks.time);
    expect(w.swing.marks.size).toBe(0);
  });

  it('gathered, writes a circle where the hero aims, that bursts and marks', () => {
    const w = armed(PLAIN.grimoire);
    const a = dummy(w, 5);
    const ev = record(w, ['blowBurst', 'hit']);
    heavy(w);
    expect((ev.blowBurst as { kind: string }[]).map((e) => e.kind)).toEqual(['written']);
    ev.hit.length = 0;
    wait(w, w.run.moves!.heavy.delay);
    expect(hits(ev).map((h) => h.targetId)).toEqual([a.id]);
    expect(w.swing.marks.has(a.id)).toBe(true);
  });
});

describe('with the rest of the game', () => {
  it('the end of a sequence carries the element rolled into the weapon', () => {
    const w = armed(PLAIN.sword, [{ affix: 'affix.fire', q: 1 }]);
    const a = dummy(w);
    const els: (string | null)[] = [];
    w.events.on('playerSwing', (e) => els.push(e.element));
    for (let i = 0; i < 3; i++) { a.x = w.player.x + 1.4; a.y = w.player.y; press(w); while (w.swing.phase !== 'idle') step(w, 1, east(w)); }
    expect(els).toEqual([null, null, 'fire']);
    expect(a.status.time[STATUS_INDEX.burning]).toBeGreaterThan(0);
  });

  it('a foe that cannot be hurt gives nothing back', () => {
    const w = armed(PLAIN.sword);
    w.stats.manaRegen = 0;
    const a = dummy(w);
    a.invuln = 99;
    const m = w.ps.mana;
    const ev = record(w, ['playerStrike']);
    press(w);
    wait(w, 0.3);
    expect((ev.playerStrike as { hits: number }[])[0].hits).toBe(0);
    expect(w.ps.mana).toBe(m);
  });

  it('every hero swings every weapon', () => {
    for (const hero of ['char.kaizz', 'char.brann', 'char.vessa', 'char.orin', 'char.sefa', 'char.ilune']) for (const c of WEAPON_CLASSES) {
      const w = armed(PLAIN[c], [], hero);
      dummy(w, 1.4);
      const ev = record(w, ['hit', 'playerSwing']);
      wait(w, 4, { strikeHeld: true });
      expect((ev.playerSwing as { heavy: boolean }[]).some((e) => e.heavy), `${hero} ${c}`).toBe(true);
      expect(hits(ev).length, `${hero} ${c}`).toBeGreaterThan(0);
    }
  });

  it('the damage of a sequence is what its sheet says', () => {
    for (const c of ['sword', 'dagger', 'axe'] as const) {
      const w = armed(PLAIN[c]);
      const a = dummy(w, 1.2);
      const ev = record(w, ['hit']);
      const n = 4, m = w.run.moves!;
      for (let i = 0; i < n * m.combo.length; i++) { press(w); while (w.swing.phase !== 'idle') { a.x = w.player.x + 1.2; a.y = w.player.y; a.kx = a.ky = 0; step(w, 1, east(w)); } }
      const dealt = hits(ev).reduce((s, h) => s + h.amount, 0);
      expect(dealt, c).toBeCloseTo(n * comboRate(m) * comboTime(m) * w.stats.strikeDamage * w.stats.damageMul * w.stats.strikeMul, 1);
    }
    void TEAM_PLAYER;
  });
});
