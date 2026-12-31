import { BOSS_RULES } from '../data/balance';
import type { AttackDef, RingWaveSpec } from '../data/enemies';
import { hostilePacket, launchRingWave } from './arena';
import { bossRoom } from './bossRules';
import { rayReach } from './enemyAI';
import { damageMulOf, ruleState } from './enemyRules';
import { TEAM_ENEMY, type Actor } from './types';
import type { World } from './world';

/**
 * Morvane's bell (docs/enemy-boss-overhaul/MORVANE.md): phrases of low and high tolls, the bell thrown on its chain, the
 * resonance that stands in bands across the room, and the hush before the last toll. A phase change or its end stops them all.
 */

/** One toll of a phrase: when it sounds (s after the phrase starts), its voice and where its gaps open (rad). */
export interface Toll { at: number; voice: 'low' | 'high'; angle: number }

/**
 * Writes the phrase of `phase` from the first gap's angle: the gaps walk `turnDeg` to one side per toll, except that a high
 * toll that will catch a low one inside the wave's reach opens exactly where that one does.
 */
export function phraseOf(phase: number, first: number, side: 1 | -1): Toll[] {
  const M = BOSS_RULES.morvane, turn = (M.turnDeg * Math.PI * side) / 180, out: Toll[] = [];
  let angle = first;
  for (const [at, voice] of M.phrases[Math.min(M.phrases.length, Math.max(1, phase)) - 1]) {
    const before = out.length ? out[out.length - 1] : null;
    const caught = voice === 'high' && out.some((t) => t.voice === 'low' && meeting(at - t.at) < M.reach);
    if (before && !caught) angle += turn;
    out.push({ at, voice, angle });
  }
  return out;
}

/** How far from the bell a high toll catches a low one that left `lead` s before it (m). */
export function meeting(lead: number): number {
  const { low, high } = BOSS_RULES.morvane.voices;
  return lead / (1 / low.speed - 1 / high.speed);
}

/** Chooses the phrase as the warning starts, so the warning ring can open where the first toll will. */
export function planPhrase(world: World, a: Actor, atk: AttackDef): number[] {
  const first = world.rngAi.next() * Math.PI * 2, side = world.rngAi.next() < 0.5 ? -1 : 1;
  ruleState(a).phrase = phraseOf(a.phase, first, side);
  return gapsAt(first, atk.wave!.gaps);
}

const gapsAt = (first: number, n: number): number[] => Array.from({ length: n }, (_, g) => first + (g / n) * Math.PI * 2);

/** How long the phrase of this phase takes to be tolled (s): the attack stays active for it. */
export function phraseTime(phase: number): number {
  const P = BOSS_RULES.morvane.phrases, p = P[Math.min(P.length, Math.max(1, phase)) - 1];
  return p[p.length - 1][0] + 0.35;
}

export function startPhrase(world: World, a: Actor, atk: AttackDef): void {
  const phase = a.phase;
  for (const t of ruleState(a).phrase) {
    const toll = (): void => {
      if (!a.alive || a.phase !== phase || a.ai?.attack !== atk || a.ai.state !== 'active') return;
      const V = BOSS_RULES.morvane.voices[t.voice];
      const spec: RingWaveSpec = { ...atk.wave!, speed: V.speed, width: V.width, count: 1 };
      launchRingWave(world, a.x, a.y, spec, hostilePacket(a, atk, atk.damage * V.damage), a.def!.accent, true, { voice: t.voice, first: t.angle });
    };
    if (t.at <= 0) toll();
    else world.addTimer(t.at, toll);
  }
}

/** The bell has landed at the end of its chain: it comes back along the same strip. */
export function dragBell(world: World, a: Actor, atk: AttackDef): void {
  const T = BOSS_RULES.morvane.chain, ai = a.ai!;
  const angle = Math.atan2(ai.dirY, ai.dirX), id = world.nextId();
  world.strikes.push({ id, x: a.x, y: a.y, radius: ai.reach, angle, width: atk.width!, timer: T.back, damage: T.damage * damageMulOf(a), team: TEAM_ENEMY, element: null, telegraphId: id, by: a.def!.id, attack: atk.id, group: id });
  world.events.emit('telegraph', { id, kind: 'line', x: a.x, y: a.y, radius: ai.reach, angle, arcDeg: 0, width: atk.width!, duration: T.back, actorId: 0 });
  world.events.emit('bellThrow', { actorId: a.id, x: a.x, y: a.y, angle, length: ai.reach, back: T.back });
  // The weak point hangs from the empty chain while the bell is away.
  a.coreExposed = Math.max(a.coreExposed, T.back);
  world.events.emit('bossCore', { exposed: true });
}

/**
 * The room resonates: parallel bands along one of its sides, every other one struck on the first beat, the others on the
 * next, and so on. Whoever stands in a quiet band has a beat to step into the one that just fell silent.
 */
export function startResonance(world: World, a: Actor, atk: AttackDef, warning: number): void {
  const R = BOSS_RULES.morvane.resonance, phase = a.phase;
  const room = bossRoom(world, a);
  if (!room) return;
  const along = world.rngAi.next() < 0.5, odd = world.rngAi.next() < 0.5 ? 1 : 0;
  const angle = along ? 0 : Math.PI / 2, across = along ? room.h : room.w, n = Math.floor(across / R.band);
  const from = (along ? room.y : room.x) + (across - n * R.band) / 2;
  const beats = phase >= 3 ? R.beats + 1 : R.beats;
  for (let b = 0; b < beats; b++) {
    const warn = b === 0 ? warning : R.beat;
    const sound = (): void => {
      if (!a.alive || a.phase !== phase) return;
      const group = world.nextId();
      for (let k = (odd + b) % 2; k < n; k += 2) {
        const mid = from + (k + 0.5) * R.band;
        const cx = along ? room.x + room.w / 2 : mid, cy = along ? mid : room.y + room.h / 2;
        if (world.map.solidAt(cx, cy)) continue;
        const back = rayReach(world, cx, cy, angle + Math.PI, 40), length = back + rayReach(world, cx, cy, angle, 40);
        const id = world.nextId(), x = cx - Math.cos(angle) * back, y = cy - Math.sin(angle) * back;
        world.strikes.push({ id, x, y, radius: length, angle, width: R.band, timer: warn, damage: atk.damage * damageMulOf(a), team: TEAM_ENEMY, element: null, telegraphId: id, by: a.def!.id, attack: atk.id, group });
        world.events.emit('telegraph', { id, kind: 'line', x, y, radius: length, angle, arcDeg: 0, width: R.band, duration: warn, actorId: 0, wide: true });
      }
    };
    if (b === 0) sound();
    else world.addTimer(warning + (b - 1) * R.beat, sound);
  }
}

/** The hush: the bell is held still, and the whole floor is warned but for one opening. Returns the opening's angle. */
export function planHush(world: World, a: Actor): number {
  const H = BOSS_RULES.morvane.hush, p = world.player;
  const side = world.rngAi.next() < 0.5 ? -1 : 1, off = H.nearDeg + world.rngAi.next() * (H.farDeg - H.nearDeg);
  const gap = Math.atan2(p.y - a.y, p.x - a.x) + (side * off * Math.PI) / 180;
  ruleState(a).hush = gap;
  world.events.emit('hush', { actorId: a.id, x: a.x, y: a.y, gap, state: 'still', seconds: a.ai!.timer });
  return gap;
}

/** The last toll: one wave, the thickest of the fight, open only where the warning was. */
export function breakHush(world: World, a: Actor, atk: AttackDef): void {
  const gap = ruleState(a).hush;
  launchRingWave(world, a.x, a.y, atk.wave!, hostilePacket(a, atk), a.def!.accent, true, { voice: 'hush', first: gap });
  world.events.emit('hush', { actorId: a.id, x: a.x, y: a.y, gap, state: 'toll', seconds: 0 });
}
