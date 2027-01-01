import { describe, expect, it } from 'vitest';
import { applyDamage, applyStatus, makePacket } from '../src/combat/damage';
import { CHARACTERS } from '../src/data/characters';
import { COMBAT, FEEL } from '../src/data/balance';
import { STATUS_INDEX } from '../src/data/elements';
import { CONTENT_PT } from '../src/data/contentText';
import { ENEMIES } from '../src/data/enemies';
import { ACHIEVEMENTS, applyRun, type RunFacts } from '../src/meta/progression';
import { makeExpeditionRun } from '../src/meta/runSetup';
import { defaultProfile } from '../src/save/save';
import { spawnArea, spawnTrap } from '../src/sim/deliveries';
import { RunState } from '../src/sim/run';
import { DMG_NO_CRIT, TEAM_ENEMY, TEAM_PLAYER } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Autopilot } from '../src/dev/autopilot';
import { worldForRun } from '../src/sim/floorFlow';
import { DT, makeWorld, readyEnemy, step } from './helpers';

/** Small rules of a fight and the achievements that were missing (docs/quality-audit/AUDITORIA.md: CMB-3, CMB-6, PRG-3). */

const facts = (run: RunState, over: Partial<RunFacts> = {}): RunFacts => ({ run, victory: false, secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false, ...over });
const won = (f: RunFacts, p = defaultProfile()) => applyRun(p, f).newAchievements.map((a) => a.id);

/** What `lay` puts on the floor for the first sigil of that kind in the hero's hands. */
function laid(kind: 'trap' | 'area'): { w: World; lay: (x?: number) => void } {
  const w = makeWorld(5);
  w.run.loom.fill(null);
  w.run.loom[0] = kind === 'trap' ? 'sigil.thread_snare' : 'sigil.mire_field';
  w.run.compiled = w.run.recompile();
  const node = w.run.compiled.casts[0].nodes[0];
  const packet = makePacket({ amount: 5, sourceTeam: TEAM_PLAYER });
  return { w, lay: (x = w.player.x) => (kind === 'trap' ? spawnTrap : spawnArea)(w, x, w.player.y, node, packet, 0xffffff) };
}

describe('Presses during a dash', () => {
  it.each(['strikePressed', 'dashPressed'] as const)('%s right after it starts is answered when it ends', (press) => {
    const w = makeWorld(5);
    let strikes = 0, dashes = 0;
    w.events.on('playerStrike', () => strikes++);
    w.events.on('playerDash', () => dashes++);
    w.ps.dashCharges = 2;
    step(w, 1, { dashPressed: true, moveX: 1 });
    step(w, 1, { [press]: true });
    expect([strikes, dashes]).toEqual([0, 1]);
    expect(FEEL.dashDuration).toBeGreaterThan(FEEL.inputBuffer);
    step(w, Math.ceil(FEEL.dashDuration * 60) + 12);
    expect([strikes, dashes]).toEqual(press === 'dashPressed' ? [0, 2] : [1, 1]);
  });

  it('a press on no charge left is not kept beyond the dash', () => {
    const w = makeWorld(5);
    let dashes = 0;
    w.events.on('playerDash', () => dashes++);
    w.ps.dashCharges = 1;
    step(w, 1, { dashPressed: true, moveX: 1 });
    step(w, 1, { dashPressed: true });
    step(w, 120);
    expect(dashes).toBe(1);
  });
});

describe('Reactions against the hero', () => {
  it('steam burns but never takes the controls away; it still stuns a foe', () => {
    const w = makeWorld(5), p = w.player, foe = readyEnemy(w, 'enemy.barkhide', 9);
    w.hitStopEnabled = false;
    const steam = (at: typeof p, team: number) => {
      applyStatus(w, at, 'fire', makePacket({ amount: 5, sourceTeam: team, elements: ['fire'] }), 5);
      applyDamage(w, at, makePacket({ amount: 5, sourceTeam: team, elements: ['ice'], flags: DMG_NO_CRIT }));
      const seen: string[] = [];
      const off = w.events.on('reaction', (e) => seen.push(e.id));
      step(w, 2);
      off();
      return seen;
    };
    const stunned = (a: typeof p) => a.status.time[STATUS_INDEX.stunned] > 0;
    expect(steam(p, TEAM_ENEMY)).toEqual(['steamBurst']);
    expect(stunned(p)).toBe(false);
    expect(steam(foe, TEAM_PLAYER)).toEqual(['steamBurst']);
    expect(stunned(foe)).toBe(true);
  });
});

describe('What the hero leaves on the floor', () => {
  it('fields: the oldest fades when there are too many', () => {
    const { w, lay } = laid('area');
    for (let i = 0; i < COMBAT.areaCap + 5; i++) lay();
    expect(w.areas).toHaveLength(COMBAT.areaCap);
    expect(w.areas[0].id).toBeLessThan(w.areas[COMBAT.areaCap - 1].id);
  });

  it('traps: one too many sets off the oldest that is armed, so nothing laid is lost', () => {
    const { w, lay } = laid('trap');
    lay(w.player.x + 1);
    step(w, 60);
    const first = w.traps[0].id;
    let bursts = 0;
    w.events.on('explosion', () => bursts++);
    for (let i = 0; i < COMBAT.trapCap; i++) lay(w.player.x + 1);
    step(w, 1);
    expect(w.traps).toHaveLength(COMBAT.trapCap);
    expect(w.traps.some((t) => t.id === first)).toBe(false);
    expect(bursts).toBe(1);
  });
});

describe('The pauses of impact', () => {
  it.each([FEEL.hitStopKill, FEEL.hitStopCrit, FEEL.hitStopReaction, FEEL.hitStopKillElite, FEEL.hitStopBossKill])('one of %s s lasts that long, to the nearest step', (asked) => {
    const w = makeWorld(5);
    w.requestHitStop(asked);
    let still = 0;
    for (let i = 0; i < 30; i++) { const before = w.time; step(w, 1); if (w.time === before) still++; }
    expect(still).toBe(Math.round(asked * 60));
  });

  it('a fight stands still for less than 3% of its time (CMB-3)', () => {
    let fight = 0, still = 0;
    for (const c of CHARACTERS) {
      const w = worldForRun(makeExpeditionRun(defaultProfile(), c.id, 11, 'biome.forgotten_forest')), bot = new Autopilot(w, { godMode: true });
      for (let k = 0; k < 400 * 60 && !w.victory; k++) {
        const room = w.rooms.current, on = room >= 0 && w.rooms.state[room].phase === 'active', before = w.time;
        w.update(DT, bot.next(DT));
        if (on) { fight++; if (w.time === before) still++; }
      }
    }
    expect(fight).toBeGreaterThan(300 * 60);
    expect(still / fight).toBeLessThan(0.03);
  });
});

describe('The pause of a kill', () => {
  it('a common foe falling holds the picture for a moment shorter than any other pause; a plain hit does not', () => {
    const w = makeWorld(5), a = readyEnemy(w, 'enemy.thornling', 3);
    const stops: number[] = [];
    w.events.on('hitStop', (e) => stops.push(e.duration));
    const hit = (amount: number) => applyDamage(w, a, makePacket({ amount, sourceTeam: TEAM_PLAYER, flags: DMG_NO_CRIT }));
    hit(1);
    expect(stops).toEqual([]);
    hit(9999);
    expect(stops).toEqual([FEEL.hitStopKill]);
    expect(FEEL.hitStopKill).toBeLessThan(FEEL.hitStopCrit);
    expect(FEEL.hitStopKill).toBeGreaterThanOrEqual(1 / 60);
  });
});

describe('Achievements', () => {
  const bosses = ENEMIES.filter((e) => e.archetype === 'boss').map((e) => e.id);

  it('every boss is in at least one, floor boss or hidden', () => {
    for (const id of bosses.filter((b) => b !== 'enemy.sovereign_mantle')) {
      const run = new RunState(5, 'char.kaizz', [], []);
      const pair = id.startsWith('enemy.wax_') ? ['enemy.wax_ember', 'enemy.wax_tallow'] : [id];
      if (!id.startsWith('enemy.wax_') && id !== 'enemy.echo') run.noteBossDefeated(id);
      expect(won(facts(run, { bossesFelled: pair })).filter((a) => a.endsWith('_slain')), id).toHaveLength(1);
    }
    const one = new RunState(5, 'char.kaizz', [], []);
    expect(won(facts(one, { bossesFelled: ['enemy.wax_ember'] }))).toEqual([]);
  });

  it('every hero has one, for a journey won with them', () => {
    for (const c of CHARACTERS) {
      const run = new RunState(5, c.id, [], []);
      expect(won(facts(run)), c.id).toEqual([]);
      expect(won(facts(run, { victory: true })), c.id).toContain(`ach.hero_${c.id.slice(5)}`);
      expect(won(facts(run, { victory: true })).filter((a) => a.startsWith('ach.hero_'))).toHaveLength(1);
    }
  });

  it('the Traversal has one, an expedition does not give it', () => {
    const run = new RunState(5, 'char.kaizz', [], []);
    expect(won(facts(run, { victory: true }))).toContain('ach.traversal');
    const expedition = makeExpeditionRun(defaultProfile(), 'char.kaizz', 5, 'biome.forgotten_forest');
    expect(won(facts(expedition, { victory: true }))).not.toContain('ach.traversal');
  });

  it('a profile that had already done it gets it at the end of its next journey', () => {
    const p = defaultProfile();
    p.wins = 2;
    p.chronicles.bosses.push('enemy.morvane');
    expect(won(facts(new RunState(5, 'char.kaizz', [], [])), p).sort()).toEqual(['ach.morvane_slain', 'ach.traversal']);
  });

  it('the new ones pay nothing, so the economy does not move, and all are named in both languages', () => {
    expect(ACHIEVEMENTS.reduce((s, a) => s + a.echoes, 0)).toBe(250);
    for (const a of ACHIEVEMENTS) {
      expect(CONTENT_PT[a.id]?.name, a.id).toBeTruthy();
      expect(CONTENT_PT[a.id]?.description, a.id).toBeTruthy();
    }
  });
});
