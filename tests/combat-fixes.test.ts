import { describe, expect, it } from 'vitest';
import { applyDamage, hasStatus, makePacket } from '../src/combat/damage';
import { COMBAT } from '../src/data/balance';
import { STATUS_INDEX as S } from '../src/data/elements';
import { getSigil } from '../src/data/sigils';
import { compileLoom } from '../src/magic/compiler';
import { summonAround } from '../src/sim/enemyAI';
import { spawnCast } from '../src/sim/spells';
import { TEAM_PLAYER, type Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { makeWorld, readyEnemy, record, step } from './helpers';

type El = 'fire' | 'ice' | 'poison' | 'arcane' | 'nature' | 'lightning';
const hit = (amount: number, elements: El[] = []) => makePacket({ amount, sourceTeam: TEAM_PLAYER, elements, critChance: 0 });

/** A foe that neither moves nor dies nor attacks. */
function dummy(w: World, dx = 3, dy = 0, id = 'enemy.thornling'): Actor {
  const a = readyEnemy(w, id, dx, dy);
  a.hp = a.maxHp = 1e6;
  a.ai!.state = 'recover';
  a.ai!.timer = 1e9;
  return a;
}

describe('Statuses do not outlive or lock their target', () => {
  it('a burn uses the strength of its own hit once the earlier, stronger burn has ended', () => {
    const w = makeWorld();
    const a = dummy(w);
    applyDamage(w, a, hit(100, ['fire']));
    const strong = a.status.power[S.burning];
    step(w, 60 * 8);
    expect(hasStatus(a, 'burning')).toBe(false);
    applyDamage(w, a, hit(4, ['fire']));
    expect(a.status.power[S.burning]).toBeLessThan(strong / 5);
  });

  it('the same holds for poison and bleeding', () => {
    const w = makeWorld();
    const a = dummy(w);
    applyDamage(w, a, hit(200, ['poison']));
    const strong = a.status.power[S.poisoned];
    step(w, 60 * 12);
    expect(hasStatus(a, 'poisoned')).toBe(false);
    applyDamage(w, a, hit(4, ['poison']));
    expect(a.status.power[S.poisoned]).toBeLessThan(strong / 5);
  });

  it('constant ice hits cannot keep a foe frozen: it thaws and stays free for a while, still chilled', () => {
    const w = makeWorld();
    const a = dummy(w);
    let frozen = 0;
    let chilledWhileFree = 0;
    const ticks = 60 * 20;
    for (let t = 0; t < ticks; t++) {
      if (t % 6 === 0) applyDamage(w, a, hit(1, ['ice']));
      step(w, 1);
      if (hasStatus(a, 'frozen')) frozen++;
      else if (hasStatus(a, 'chilled')) chilledWhileFree++;
    }
    expect(frozen).toBeGreaterThan(60 * 3);
    expect(frozen / ticks).toBeLessThan(0.45);
    expect(chilledWhileFree).toBeGreaterThan(60 * 5);
  });
});

describe('Reactions end where they should', () => {
  it('Arcane Detonation leaves no new mark on the foes it hits', () => {
    const w = makeWorld();
    const a = dummy(w, 3, 0);
    const b = dummy(w, 3, 1);
    step(w, 1);
    applyDamage(w, a, hit(10, ['arcane']));
    applyDamage(w, a, hit(10, ['ice']));
    step(w, 1);
    expect(hasStatus(a, 'marked')).toBe(false);
    expect(hasStatus(b, 'marked')).toBe(false);
  });

  it('Wildfire spreads fire but never sets off another reaction', () => {
    const w = makeWorld();
    const ev = record(w, ['reaction']);
    const a = dummy(w, 3, 0);
    const b = dummy(w, 3, 1);
    step(w, 1);
    b.status.time[S.frozen] = 5;
    a.status.time[S.rooted] = 5;
    applyDamage(w, a, hit(10, ['fire']));
    step(w, 3);
    expect(ev.reaction.map((r) => (r as { id: string }).id)).toEqual(['wildfire']);
    expect(hasStatus(b, 'burning')).toBe(true);
  });
});

describe('Deliveries do what their text says', () => {
  const cast = (w: World, ids: string[]) => {
    const compiled = compileLoom(ids.map(getSigil));
    spawnCast(w, compiled.casts[0], w.player.x, w.player.y, 1, 0, 1);
  };

  it('Twin Rune bursts twice, and Delayed Detonation adds a burst to any explosion', () => {
    for (const ids of [['sigil.fusion.twin_rune'], ['sigil.delayed_detonation', 'sigil.rune_burst']]) {
      const w = makeWorld();
      const ev = record(w, ['explosion']);
      cast(w, ids);
      step(w, 60);
      expect(ev.explosion.length, ids.join()).toBe(2);
    }
  });

  it('the chill of an ice trap counts once', () => {
    const w = makeWorld();
    cast(w, ['sigil.element.ice', 'sigil.glyph_mine']);
    const trap = w.traps[0];
    expect(trap).toBeDefined();
    const a = dummy(w);
    a.x = trap.x;
    a.y = trap.y;
    step(w, 1);
    const extra = trap.packet.chillBonus;
    expect(extra).toBeGreaterThan(0);
    for (let t = 0; t < 120 && w.traps.length; t++) step(w, 1);
    expect(a.status.stacks[S.chilled]).toBe(Math.min(4, 1 + extra));
  });
});

describe('Fair fights', () => {
  it('summons appear inside the room of the summoner, never beyond its closed doors', () => {
    const w = makeWorld(7);
    let checked = 0;
    for (const room of w.floor.rooms.filter((r) => r.type === 'combat')) {
      for (const d of room.doors) {
        for (const t of d.tiles) if (w.map.get(t.x, t.y) === Tile.DoorOpen) w.map.set(t.x, t.y, Tile.DoorClosed);
        const at = d.tiles[1];
        const x = Math.min(Math.max(at.x, room.x), room.x + room.w - 1) + 0.5;
        const y = Math.min(Math.max(at.y, room.y), room.y + room.h - 1) + 0.5;
        const a = w.spawnEnemy('enemy.shaman', x, y, { room: room.index });
        const before = w.actors.length;
        for (let k = 0; k < 20; k++) summonAround(w, a, 'enemy.thornling', 2);
        for (const m of w.actors.slice(before)) { checked++; expect(w.map.roomAt(m.x, m.y)).toBe(room.index); }
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('a boss that changes phase stops the ground strikes it had begun', () => {
    const w = makeWorld();
    w.player.invuln = 1e9;
    const b = readyEnemy(w, 'enemy.warden', 5, 0);
    const slam = b.def!.attacks.find((a) => a.kind === 'rootSlam' && (a.repeats ?? 1) > 1 && (!a.phases || a.phases.includes(1)))!;
    for (const a of b.def!.attacks) b.ai!.cooldowns.set(a.id, a === slam ? 0 : 1e9);
    for (let t = 0; t < 900 && b.ai!.attack !== slam; t++) step(w, 1);
    expect(b.ai!.attack).toBe(slam);
    applyDamage(w, b, hit(1e6));
    step(w, 1);
    expect(b.phase).toBe(2);
    expect(w.strikes.length).toBe(0);
    for (let t = 0; t < 60; t++) { step(w, 1); expect(w.strikes.length).toBe(0); }
  });

  it('phase 3 speeds a boss up but never below the shortest fair warning', () => {
    const w = makeWorld();
    w.player.invuln = 1e9;
    const ev = record(w, ['telegraph']);
    const b = readyEnemy(w, 'enemy.warden', 4, 0);
    b.phase = 3;
    b.hp = b.maxHp * 0.1;
    for (let t = 0; t < 60 * 60; t++) { b.hp = b.maxHp * 0.1; step(w, 1); }
    const own = (ev.telegraph as Array<{ actorId: number; duration: number }>).filter((e) => e.actorId === b.id);
    expect(own.length).toBeGreaterThan(5);
    for (const e of own) expect(e.duration).toBeGreaterThanOrEqual(COMBAT.bossMinTelegraph - 1e-9);
  });

  it('striking foes that are still arriving restores no mana', () => {
    const w = makeWorld();
    for (let i = 0; i < 4; i++) w.spawnEnemy('enemy.thornling', w.player.x, w.player.y + 1.2, { room: w.floor.startRoom });
    w.stats.manaRegen = 0;
    w.ps.mana = 0;
    step(w, 1, { strikePressed: true });
    expect(w.ps.mana).toBe(0);
  });

  it('crossing broken hazard ground does not hurt more often than standing in it', () => {
    const w = makeWorld();
    const p = w.player;
    const tx = Math.floor(p.x);
    const ty = Math.floor(p.y);
    let hurts = 0;
    w.events.on('playerHurt', () => hurts++);
    for (let t = 0; t < 60; t++) { w.map.set(tx, ty, t % 6 < 3 ? Tile.Hazard : Tile.Floor); p.invuln = 0; step(w, 1); }
    expect(hurts).toBeGreaterThan(0);
    expect(hurts).toBeLessThanOrEqual(2);
  });

  it('the shop does not take gold for a relic the player already owns', () => {
    const w = makeWorld(5);
    const it0 = w.interactables.find((i) => i.kind === 'shopRelic')!;
    w.run.gold = 500;
    w.run.addRelic(it0.itemId!);
    const ev = record(w, ['purchaseFailed']);
    w.rooms.interact(it0);
    expect(w.run.gold).toBe(500);
    expect(ev.purchaseFailed).toEqual([{ id: it0.id, reason: 'owned' }]);
  });
});
