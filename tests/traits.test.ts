import { describe, expect, it } from 'vitest';
import { CHARACTERS, CHARACTER_BY_ID } from '../src/data/characters';
import { CONTENT_PT } from '../src/data/contentText';
import { getSigil } from '../src/data/sigils';
import { STATUS_INDEX } from '../src/data/elements';
import { applyDamage, makePacket } from '../src/combat/damage';
import { processReactions } from '../src/combat/reactions';
import { ACHIEVEMENTS, applyRun, buyCharacter } from '../src/meta/progression';
import { defaultProfile, MemoryStore, SaveStore } from '../src/save/save';
import { RunState } from '../src/sim/run';
import { fuseCasts, onDashContact, rearmFusion } from '../src/sim/traits';
import { TEAM_ENEMY, TEAM_PLAYER, type Projectile } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { DT, makeWorld, readyEnemy, record, step } from './helpers';

const hit = (w: World, target: Parameters<typeof applyDamage>[1], amount: number, elements: Parameters<typeof makePacket>[0]['elements'] = []) =>
  applyDamage(w, target, makePacket({ amount, sourceTeam: TEAM_PLAYER, elements, sourceX: w.player.x, sourceY: w.player.y }));

/** Holds cast (aiming +x) until the first Loom recharge starts; returns its duration. */
function castUntilRecharge(w: World, maxTicks = 600): number {
  const ev = record(w, ['loomRecharge']);
  const p = w.player;
  for (let i = 0; i < maxTicks && ev.loomRecharge.length === 0; i++) step(w, 1, { castHeld: true, aimX: p.x + 5, aimY: p.y });
  expect(ev.loomRecharge.length).toBeGreaterThan(0);
  return (ev.loomRecharge[0] as { duration: number }).duration;
}

function playerProjectiles(w: World): Projectile[] {
  return w.projectiles.filter((p) => p.active && p.team === TEAM_PLAYER);
}

describe('Hero roster (CONTENT_EXPANSION §3.1)', () => {
  it('has six heroes with unique ids, unique trait kinds and PT-BR text for hero and trait', () => {
    expect(CHARACTERS.map((c) => c.id)).toEqual(['char.kaizz', 'char.brann', 'char.vessa', 'char.orin', 'char.sefa', 'char.ilune']);
    expect(new Set(CHARACTERS.map((c) => c.trait.kind)).size).toBe(6);
    for (const c of CHARACTERS) {
      expect(CONTENT_PT[c.id]?.title, c.id).toBeTruthy();
      expect(CONTENT_PT[c.id]?.description, c.id).toBeTruthy();
      expect(CONTENT_PT[c.traitText.id]?.description, c.traitText.id).toBeTruthy();
      expect(c.startLoom.length).toBe(c.loomSlots);
      for (const id of [...c.startLoom, ...c.startBag]) if (id) expect(() => getSigil(id), id).not.toThrow();
    }
  });

  it('follows the unlock ladder: default, 30 and 60 Echoes, then three boss achievements that exist', () => {
    const unlock = (id: string) => CHARACTER_BY_ID.get(id)!.unlock;
    expect(unlock('char.kaizz')).toEqual({ kind: 'default' });
    expect(unlock('char.brann')).toEqual({ kind: 'echoes', cost: 30 });
    expect(unlock('char.vessa')).toEqual({ kind: 'echoes', cost: 60 });
    const achievementIds = new Set(ACHIEVEMENTS.map((a) => a.id));
    for (const [hero, ach] of [['char.orin', 'ach.warden_slain'], ['char.sefa', 'ach.archivist_slain'], ['char.ilune', 'ach.sovereign_slain']]) {
      const u = unlock(hero);
      expect(u.kind).toBe('achievement');
      if (u.kind === 'achievement') expect(u.id).toBe(ach);
      expect(achievementIds.has(ach)).toBe(true);
    }
  });

  it('unlocks Sefa and Ilunë when a run defeats their bosses, and Brann can be bought for 30 Echoes', () => {
    const p = defaultProfile();
    p.echoes = 29;
    expect(buyCharacter(p, 'char.brann')).toBe(false);
    p.echoes = 30;
    expect(buyCharacter(p, 'char.brann')).toBe(true);
    expect(p.echoes).toBe(0);
    const run = new RunState(3, 'char.kaizz', [], []);
    run.noteBossDefeated('enemy.archivist');
    run.noteBossDefeated('enemy.sovereign');
    const out = applyRun(p, { run, victory: true, secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false });
    expect(out.newCharacters).toEqual(['char.sefa', 'char.ilune']);
  });

  it('keeps every hero an older profile owned and loads the new heroes locked', () => {
    const store = new MemoryStore();
    const saves = new SaveStore(store);
    const old = defaultProfile();
    old.unlockedCharacters = ['char.kaizz', 'char.vessa', 'char.orin'];
    old.echoes = 77;
    saves.save(old);
    const loaded = new SaveStore(store).load();
    expect(loaded.unlockedCharacters).toEqual(['char.kaizz', 'char.vessa', 'char.orin']);
    expect(loaded.echoes).toBe(77);
    for (const id of ['char.brann', 'char.sefa', 'char.ilune']) expect(loaded.unlockedCharacters).not.toContain(id);
  });

  it.each(CHARACTERS.map((c) => c.id))('%s: a god-free autopilot second of play keeps the world finite', (id) => {
    const w = makeWorld(51, { character: id });
    const e = readyEnemy(w, 'enemy.barkhide', 3, 0);
    for (let i = 0; i < 240; i++) step(w, 1, { castHeld: true, aimX: e.x, aimY: e.y, dashPressed: i % 50 === 0, moveX: i % 100 < 50 ? 1 : -1 });
    expect(Number.isFinite(w.player.hp + w.player.x + w.player.y)).toBe(true);
  });
});

describe('Kaizz: Threads', () => {
  it('player hits leave floor threads (never more than the cap) that fade after their lifetime', () => {
    const w = makeWorld(11);
    const t = w.run.character.trait;
    if (t.kind !== 'threads') throw new Error('expected threads');
    const e = readyEnemy(w, 'enemy.barkhide', 2, 0);
    e.hp = e.maxHp = 1e6;
    for (let i = 0; i < 200; i++) hit(w, e, 1);
    expect(w.traits.threads.length).toBeGreaterThan(0);
    expect(w.traits.threads.length).toBeLessThanOrEqual(t.maxThreads);
    step(w, Math.ceil((t.life + 0.1) / DT));
    expect(w.traits.threads.length).toBe(0);
  });

  it('damage over time and reactions do not drop threads', () => {
    const w = makeWorld(11);
    const e = readyEnemy(w, 'enemy.barkhide', 2, 0);
    e.hp = e.maxHp = 1e6;
    for (let i = 0; i < 200; i++) applyDamage(w, e, makePacket({ amount: 1, sourceTeam: TEAM_PLAYER, flags: 4 /* DMG_DOT */ }));
    expect(w.traits.threads.length).toBe(0);
  });

  it('a cast pulls threads within 4 m; each cuts the next Loom recharge by 6%', () => {
    const base = castUntilRecharge(makeWorld(12));
    const w = makeWorld(12);
    const p = w.player;
    for (const [dx, dy] of [[1, 0], [0, 2], [-2.5, 1], [9, 9]]) w.traits.threads.push({ id: w.nextId(), x: p.x + dx, y: p.y + dy, life: 99, angle: 0 });
    const cut = castUntilRecharge(w);
    expect(w.traits.threads.length).toBe(1); // the one 12.7 m away stays on the floor
    expect(cut).toBeCloseTo(base * (1 - 3 * 0.06), 5);
  });
});

describe('Brann: Chain-links', () => {
  it('a dash through foes binds them (up to 3, newest kept) for 4 s', () => {
    const w = makeWorld(21, { character: 'char.brann' });
    const foes = [1.2, 2.2, 3.2, 4.2].map((dx) => readyEnemy(w, 'enemy.barkhide', dx, 0));
    step(w, 20, { dashPressed: true, moveX: 1, aimX: w.player.x + 6, aimY: w.player.y });
    const bound = w.traits.bound;
    expect(bound.length).toBeGreaterThanOrEqual(2);
    expect(bound.length).toBeLessThanOrEqual(3);
    for (const id of bound) expect(foes.some((f) => f.id === id)).toBe(true);
    // The second dash charge may still be running after the 20 ticks; 4 s after the last contact the chain drops.
    step(w, Math.ceil(4.5 / DT));
    expect(w.traits.bound.length).toBe(0);
  });

  it('damage to one bound foe is shared at 50% with each other bound foe, once (no echo back)', () => {
    const w = makeWorld(22, { character: 'char.brann' });
    const [a, b, c, free] = [2, 3, 4, 5].map((dx) => readyEnemy(w, 'enemy.barkhide', dx, 3));
    for (const e of [a, b, c, free]) { e.hp = e.maxHp = 1000; e.armor = 0; }
    for (const e of [a, b, c]) onDashContact(w, e);
    const dealt = hit(w, a, 40);
    expect(1000 - b.hp).toBeCloseTo(dealt * 0.5, 5);
    expect(1000 - c.hp).toBeCloseTo(dealt * 0.5, 5);
    expect(a.hp).toBeCloseTo(1000 - dealt, 5);
    expect(free.hp).toBe(1000);
  });

  it('no other hero binds on dash', () => {
    const w = makeWorld(21);
    readyEnemy(w, 'enemy.barkhide', 1.5, 0);
    step(w, 20, { dashPressed: true, moveX: 1 });
    expect(w.traits.bound.length).toBe(0);
  });
});

describe('Vessa: Paid in Blood', () => {
  it('a cast without enough mana is paid in HP: 1 HP per 2 mana missing', () => {
    const w = makeWorld(31, { character: 'char.vessa' });
    const ev = record(w, ['cast', 'hpPaid', 'noMana']);
    w.ps.mana = 0;
    const cost = w.run.compiled.casts[0].mana * w.stats.manaCostMul;
    const hp = w.player.hp;
    // One tick: the cast happens before mana regenerates enough to matter (regen is added first, so account for it).
    const regen = w.stats.manaRegen * DT;
    step(w, 1, { castHeld: true });
    expect(ev.cast).toHaveLength(1);
    expect(ev.noMana).toHaveLength(0);
    expect(hp - w.player.hp).toBe(Math.ceil((cost - regen) * 0.5));
    expect(w.ps.mana).toBe(0);
  });

  it('never pays below 1 HP: the cast fails instead', () => {
    const w = makeWorld(31, { character: 'char.vessa' });
    const ev = record(w, ['cast', 'noMana']);
    w.ps.mana = 0;
    w.player.hp = 2;
    step(w, 1, { castHeld: true });
    expect(ev.cast).toHaveLength(0);
    expect(ev.noMana).toHaveLength(1);
    expect(w.player.hp).toBe(2);
  });

  it('other heroes cannot pay in HP', () => {
    const w = makeWorld(31);
    const ev = record(w, ['cast']);
    w.ps.mana = 0;
    step(w, 1, { castHeld: true });
    expect(ev.cast).toHaveLength(0);
  });

  it('her Blood reactions heal her; the same reaction does not heal Kaizz', () => {
    for (const [id, healed] of [['char.vessa', true], ['char.kaizz', false]] as const) {
      const w = makeWorld(32, { character: id });
      const e = readyEnemy(w, 'enemy.barkhide', 2, 0);
      e.hp = e.maxHp = 1e6;
      w.player.hp = 50;
      e.status.time[STATUS_INDEX.frozen] = 2; // Shatter: frozen + incoming Blood
      hit(w, e, 5, ['blood']);
      const before = w.player.hp;
      const ev = record(w, ['trait', 'reaction']);
      processReactions(w);
      expect(ev.reaction).toHaveLength(1);
      const heals = ev.trait.filter((t) => (t as { kind: string }).kind === 'bloodHeal');
      if (healed) {
        expect(heals).toEqual([expect.objectContaining({ value: 6 })]);
        expect(w.player.hp - before).toBeGreaterThanOrEqual(6); // plus her 3% lifesteal on the reaction damage
      } else {
        expect(heals).toHaveLength(0);
        expect(w.player.hp).toBe(before);
      }
    }
  });
});

describe('Orin: Constellation', () => {
  it('aligns a star every 0.8 s without casting, up to 3', () => {
    const w = makeWorld(41, { character: 'char.orin' });
    step(w, Math.round(0.85 / DT));
    expect(w.traits.stars).toBe(1);
    step(w, Math.round(5 / DT));
    expect(w.traits.stars).toBe(3);
  });

  it('the next cast spends the stars for +25% damage and +5% crit each', () => {
    const fresh = makeWorld(42, { character: 'char.orin' });
    step(fresh, 1, { castHeld: true, aimX: fresh.player.x + 5, aimY: fresh.player.y });
    const plain = playerProjectiles(fresh)[0];
    const w = makeWorld(42, { character: 'char.orin' });
    step(w, Math.round(3 / DT));
    expect(w.traits.stars).toBe(3);
    step(w, 1, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    const charged = playerProjectiles(w)[0];
    expect(w.traits.stars).toBe(0);
    expect(charged.packet.amount / plain.packet.amount).toBeCloseTo(1.75, 5);
    expect(charged.packet.critChance - plain.packet.critChance).toBeCloseTo(0.15, 5);
    expect(w.traits.castCritBonus).toBe(0);
  });
});

describe('Traits that answer an action (LOOM_2 §4)', () => {
  const thread = (w: World, dx: number, dy: number) => w.traits.threads.push({ id: w.nextId(), x: w.player.x + dx, y: w.player.y + dy, life: 99, angle: 0 });

  it('Kaizz: a dash winds in the threads beside its path and shortens the recharge under way by 6% each', () => {
    const w = makeWorld(5, { character: 'char.kaizz' });
    w.ps.rechargeTotal = w.ps.recharge = 10;
    for (const [dx, dy] of [[1, 0.5], [2, -0.8], [2, 3]]) thread(w, dx, dy);
    step(w, 20, { dashPressed: false, moveX: 0 });
    const before = w.ps.recharge;
    step(w, 1, { dashPressed: true, moveX: 1 });
    step(w, 20);
    expect(w.traits.threads).toHaveLength(1); // the one 3 m aside stays
    expect(before - w.ps.recharge).toBeCloseTo(21 * DT + 1.2, 3);
  });

  it('Kaizz: one recharge never loses more than 60%, and threads wound between recharges count for the next', () => {
    const w = makeWorld(5, { character: 'char.kaizz' });
    w.ps.rechargeTotal = w.ps.recharge = 10;
    for (let i = 0; i < 14; i++) thread(w, 0.6, 0);
    step(w, 1, { dashPressed: true, moveX: 1 });
    step(w, 20);
    expect(w.ps.recharge).toBeCloseTo(10 - 6 - 21 * DT, 3);
    const v = makeWorld(5, { character: 'char.kaizz' });
    thread(v, 0.6, 0);
    step(v, 1, { dashPressed: true, moveX: 1 });
    step(v, 20);
    expect(v.traits.rechargeCut).toBeCloseTo(0.06, 5);
  });

  it('Kaizz: a recharge already cut in full by the last cast has nothing left to lose', () => {
    const w = makeWorld(5, { character: 'char.kaizz' });
    for (let i = 0; i < 10; i++) thread(w, 1, 0);
    castUntilRecharge(w);
    for (let i = 0; i < 4; i++) thread(w, 0.6, 0);
    const before = w.ps.recharge;
    step(w, 1, { dashPressed: true, moveX: 1 });
    expect(w.ps.recharge).toBeCloseTo(before - DT, 4);
  });

  it('Orin: a strike that lands aligns one star, however many foes it struck; a miss aligns none', () => {
    const w = makeWorld(7, { character: 'char.orin' });
    const strike = () => { w.ps.strikeCooldown = 0; w.traits.idle = 0; step(w, 1, { strikePressed: true, aimX: w.player.x + 5, aimY: w.player.y }); };
    strike();
    expect(w.traits.stars).toBe(0);
    for (const dy of [-0.4, 0.4]) readyEnemy(w, 'enemy.barkhide', 1.4, dy);
    step(w, 1);
    strike();
    expect(w.traits.stars).toBe(1);
    for (let i = 0; i < 4; i++) strike();
    expect(w.traits.stars).toBe(3);
  });

  it('only Orin aligns stars with a strike', () => {
    const w = makeWorld(7, { character: 'char.kaizz' });
    readyEnemy(w, 'enemy.barkhide', 1.4, 0);
    step(w, 2, { strikePressed: true, aimX: w.player.x + 5, aimY: w.player.y });
    expect(w.traits.stars).toBe(0);
  });

  it('Ilunë: the fusion is ready again with every wave and every boss phase, and does not add up', () => {
    const w = makeWorld(61, { character: 'char.ilune' });
    const ev = record(w, ['trait']);
    const count = (kind: string) => ev.trait.filter((t) => (t as { kind: string }).kind === kind).length;
    const cast = () => {
      w.ps.recharge = w.ps.castCooldown = w.ps.castIndex = 0;
      w.ps.mana = w.stats.maxMana;
      step(w, 1, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    };
    cast();
    cast();
    expect(count('hybridWeave')).toBe(1);
    rearmFusion(w);
    rearmFusion(w);
    expect(count('fusionReady')).toBe(1);
    cast();
    cast();
    expect(count('hybridWeave')).toBe(2);
  });

  it('Ilunë: a room calls for it when a wave arrives', () => {
    const w = makeWorld(61, { character: 'char.ilune' });
    const room = w.floor.rooms.find((r) => r.type === 'combat' && r.waves.length > 1)!;
    w.player.x = room.x + room.w / 2;
    w.player.y = room.y + room.h / 2;
    let waves = 0;
    for (let i = 0; i < 60 / DT && waves < room.waves.length; i++) {
      w.player.hp = w.player.maxHp;
      w.traits.hybridRoom = room.index;
      const before = w.rooms.state[room.index].wave;
      step(w, 1);
      if (w.rooms.state[room.index].wave > before) {
        expect(w.traits.hybridRoom).toBe(-2);
        waves++;
      }
      for (const a of [...w.actors]) if (a !== w.player && a.alive) hit(w, a, 1e6);
    }
    expect(waves).toBe(room.waves.length);
  });
});

describe('Sefa: Inverted Gravity', () => {
  it('a dash turns enemy projectiles within 2.5 m into her Gravity projectiles along the aim', () => {
    const w = makeWorld(51, { character: 'char.sefa' });
    const p = w.player;
    const enemyPacket = makePacket({ amount: 10, sourceTeam: TEAM_ENEMY });
    const near = w.spawnProjectile({ team: TEAM_ENEMY, x: p.x + 1.5, y: p.y + 0.5, vx: -6, vy: 0, life: 3, packet: enemyPacket })!;
    const far = w.spawnProjectile({ team: TEAM_ENEMY, x: p.x + 6, y: p.y + 6, vx: -1, vy: 0, life: 3, packet: enemyPacket })!;
    const ev = record(w, ['trait']);
    step(w, 1, { dashPressed: true, moveX: -1, aimX: p.x, aimY: p.y + 5 });
    expect(near.team).toBe(TEAM_PLAYER);
    expect(near.packet.elements).toEqual(['gravity']);
    expect(near.packet.sourceTeam).toBe(TEAM_PLAYER);
    expect(near.vy).toBeGreaterThan(Math.abs(near.vx)); // flung toward the aim (+y)
    expect(far.team).toBe(TEAM_ENEMY);
    expect(enemyPacket.sourceTeam).toBe(TEAM_ENEMY); // the shared enemy packet is never mutated
    expect(ev.trait).toContainEqual(expect.objectContaining({ kind: 'gravityTurn', value: 1 }));
  });
});

describe('Ilunë: Hybrid Weave', () => {
  it('fuses two casts: every delivery carries one element of each group, cost × 0.8', () => {
    const run = new RunState(1, 'char.ilune', [], []);
    const [a, b] = run.compiled.casts;
    expect(a.nodes[0].elements).toEqual(['fire']);
    expect(b.nodes[0].elements).toEqual(['ice']);
    const f = fuseCasts(a, b, 0.8);
    expect(f.nodes).toHaveLength(a.nodes.length + b.nodes.length);
    for (const n of f.nodes) expect(n.elements).toEqual(['fire', 'ice']);
    expect(f.mana).toBeCloseTo((a.mana + b.mana) * 0.8, 5);
    expect(a.nodes[0].elements).toEqual(['fire']); // compiled casts stay untouched
  });

  it('fires once per room: the first cast in a room is the hybrid, the next one is normal', () => {
    const w = makeWorld(61, { character: 'char.ilune' });
    const ev = record(w, ['cast', 'trait']);
    const casts = w.run.compiled.casts;
    for (let i = 0; i < 200 && ev.cast.length < 2; i++) step(w, 1, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    const [first, second] = ev.cast as Array<{ elements: string[]; mana: number; kinds: string[] }>;
    expect(first.kinds).toHaveLength(casts[0].nodes.length + casts[1].nodes.length);
    expect(first.elements.sort()).toEqual(['fire', 'ice']);
    expect(first.mana).toBeCloseTo((casts[0].mana + casts[1].mana) * 0.8, 5);
    expect(second.kinds).toHaveLength(casts[0].nodes.length);
    expect(ev.trait.filter((t) => (t as { kind: string }).kind === 'hybridWeave')).toHaveLength(1);
    // Another room makes it available again.
    w.traits.hybridRoom = -1000;
    w.ps.recharge = 0;
    w.ps.castCooldown = 0;
    w.ps.mana = w.stats.maxMana;
    step(w, 1, { castHeld: true, aimX: w.player.x + 5, aimY: w.player.y });
    expect(ev.trait.filter((t) => (t as { kind: string }).kind === 'hybridWeave')).toHaveLength(2);
  });
});
