import { applyDamage } from '../combat/damage';
import { length } from '../core/math';
import { BOSS_RULES } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { hostilePacket } from './arena';
import { bossRoom } from './bossRules';
import { rayReach, spawnEnemyProjectiles } from './enemyAI';
import { damageMulOf, ruleState } from './enemyRules';
import { touchesStrip } from './motion';
import { hitPropsSegment } from './props';
import { TEAM_ENEMY, type Actor, type AIState, type PageTurn } from './types';
import type { World } from './world';

/**
 * The Archivist's book (docs/enemy-boss-overhaul/ARQUIVISTA.md): a torn page is not read again in its chapter and leaves a
 * hole in the giant page of phase 3. Also the hands that rule lines, cross out the player's way and turn that page.
 */
const L = BOSS_RULES.archivist;
const SCHOOLS = 3, ALL = (1 << SCHOOLS) - 1, STORM = 2;

/** The next school still in the book after `school`; -1 when no other is left. */
export function schoolAfter(school: number, torn: number): number {
  for (let k = 1; k < SCHOOLS; k++) if (!(torn & (1 << ((school + k) % SCHOOLS)))) return (school + k) % SCHOOLS;
  return -1;
}

/** Whose turn it is: the first page still in the book from where the reading stopped (-1: the book is blank). */
export function schoolDue(a: Actor): number {
  const from = (a.rule?.readIndex ?? 0) % SCHOOLS, torn = a.rule?.torn ?? 0;
  return torn & (1 << from) ? schoolAfter(from, torn) : from;
}

/** Tears a page out. True when it was the last one: the Archivist has to write the book again. */
export function tearPage(world: World, a: Actor, school: number): boolean {
  const st = ruleState(a), phase = a.phase;
  st.torn |= 1 << school;
  if (st.torn !== ALL) return false;
  world.events.emit('grimoire', { actorId: a.id, x: a.x, y: a.y, state: 'blank', school, fill: 0 });
  world.addTimer(L.blank.rest, () => { if (a.alive && a.phase === phase && st.torn === ALL) openBook(world, a); });
  return true;
}

/** A whole book. Each chapter is read from another page: Fire, then Ice, then Storm. */
export function openBook(world: World, a: Actor): void {
  const st = ruleState(a);
  st.torn = 0;
  st.readIndex = a.phase - 1;
  world.events.emit('grimoire', { actorId: a.id, x: a.x, y: a.y, state: 'rewritten', school: 0, fill: 0 });
}

/** Withdraws what the book still announced: the footnote and the turning page. */
export function closeBook(world: World, a: Actor): void {
  const st = a.rule;
  if (!st) return;
  if (st.noteId) world.events.emit('telegraphCancel', { id: st.noteId });
  st.noteId = 0;
  dropPage(world, a);
}

/** Phase 2 on: once a read is over, the next page still in the book is read too, shorter and after its own warning. */
export function footnote(world: World, a: Actor, school: number): void {
  const st = ruleState(a), next = a.phase >= 2 ? schoolAfter(school, st.torn) : -1;
  if (next < 0) return;
  const atk = a.def!.attacks.filter((x) => x.grimoire)[next], phase = a.phase;
  const holds = (): boolean => a.alive && a.phase === phase && a.ai!.state !== 'stagger';
  const say = (state: 'note' | 'noteCast'): void => world.events.emit('grimoire', { actorId: a.id, x: a.x, y: a.y, state, school: next, fill: 0 });
  const warn = (): void => {
    if (!holds()) return;
    say('note');
    if (next === STORM) {
      ruleLines(world, a, atk, L.note.lines, L.strikeTelegraph);
      world.addTimer(L.strikeTelegraph, () => { if (holds()) say('noteCast'); });
      return;
    }
    const id = st.noteId = world.nextId();
    world.events.emit('telegraph', { id, kind: 'ring', x: a.x, y: a.y, radius: a.radius + 0.7, angle: 0, arcDeg: 0, width: 0, duration: L.note.warn, actorId: a.id });
    world.addTimer(L.note.warn, () => {
      if (st.noteId === id) st.noteId = 0;
      if (!holds()) { world.events.emit('telegraphCancel', { id }); return; }
      say('noteCast');
      const p = world.player, count = next === 0 ? L.note.bolts : L.note.shards;
      spawnEnemyProjectiles(world, a, atk, Math.atan2(p.y - a.y, p.x - a.x), atk.kind === 'radial' ? 360 : atk.projectile!.spreadDeg * (count - 1), count);
    });
  };
  // The lines of a whole Storm page land first: a note never falls on top of them.
  if (school === STORM) world.addTimer(L.strikeTelegraph + L.ruled.second, warn);
  else warn();
}

/** Lightning runs along ruled lines, one of them under the player; `cross` rules them the other way. */
function ruleLines(world: World, a: Actor, atk: AttackDef, count: number, warn: number, cross = false): void {
  const p = world.player, { apart, width } = L.ruled, group = world.nextId();
  const angle = Math.atan2(p.y - a.y, p.x - a.x) + (cross ? 0 : Math.PI / 2), nx = -Math.sin(angle), ny = Math.cos(angle);
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) / 2) * apart, cx = p.x + nx * off, cy = p.y + ny * off;
    if (world.map.solidAt(cx, cy)) continue;
    const back = rayReach(world, cx, cy, angle + Math.PI, 40), radius = back + rayReach(world, cx, cy, angle, 40);
    const id = world.nextId(), x = cx - Math.cos(angle) * back, y = cy - Math.sin(angle) * back;
    world.strikes.push({ id, x, y, radius, angle, width, timer: warn, damage: atk.damage * damageMulOf(a), team: TEAM_ENEMY, element: 'lightning', telegraphId: id, by: a.def!.id, attack: atk.id, group });
    world.events.emit('telegraph', { id, kind: 'line', x, y, radius, angle, arcDeg: 0, width, duration: warn, actorId: 0 });
  }
}

/** The Storm page: two sets of lines, the second across the first. */
export function rulePage(world: World, a: Actor, atk: AttackDef): void {
  const phase = a.phase;
  ruleLines(world, a, atk, L.ruled.count, L.strikeTelegraph);
  world.addTimer(L.ruled.second, () => { if (a.alive && a.phase === phase) ruleLines(world, a, atk, L.ruled.count, L.strikeTelegraph, true); });
}

type Base = { id: number; duration: number };

/** The hand with the quill goes to where the stroke begins: behind the player, along the way they are running. */
export function warnCorrection(world: World, a: Actor, ai: AIState, atk: AttackDef, base: Base): void {
  const p = world.player, moving = length(p.vx, p.vy) > 1;
  const angle = moving ? Math.atan2(p.vy, p.vx) : Math.atan2(ai.dirY, ai.dirX) + Math.PI / 2;
  const back = rayReach(world, p.x, p.y, angle + Math.PI, moving ? L.correction.behind : atk.radius / 2), ahead = rayReach(world, p.x, p.y, angle, atk.radius - back);
  const line = ruleState(a).line;
  line.x = p.x - Math.cos(angle) * back;
  line.y = p.y - Math.sin(angle) * back;
  line.angle = angle;
  line.length = back + ahead;
  world.events.emit('telegraph', { id: base.id, kind: 'line', x: line.x, y: line.y, radius: line.length, angle, arcDeg: 0, width: atk.width!, duration: base.duration, actorId: 0 });
}

export function strikeOut(world: World, a: Actor, atk: AttackDef): void {
  const { x, y, angle, length: len } = ruleState(a).line, p = world.player;
  if (p.alive && touchesStrip(p.x, p.y, p.radius, x, y, angle, len, atk.width!)) applyDamage(world, p, hostilePacket(a, atk));
  hitPropsSegment(world, x, y, x + Math.cos(angle) * len, y + Math.sin(angle) * len, atk.width! / 2, atk.damage, []);
  world.events.emit('lineStrike', { x, y, angle, length: len, width: atk.width!, by: a.def!.id });
  world.events.emit('shake', { trauma: 0.2 });
}

// ------------------------------------------------------------------ the turned page
const torn = (mask: number): number => { let n = 0; for (let i = 0; i < SCHOOLS; i++) if (mask & (1 << i)) n++; return n; };

/** Opens the holes of the next pass and warns of all the floor between them, filling the way the page will go. */
function planPass(world: World, a: Actor, page: PageTurn, warn: number, firstId = 0): void {
  const room = bossRoom(world, a)!, p = world.player, P = L.page, along = page.axis === 'x';
  const lo = along ? room.y : room.x, size = along ? room.h : room.w, half = P.gap / 2, me = along ? p.y : p.x;
  const min = lo + half, max = lo + size - half, far = P.near[page.pass];
  const off = P.least + world.rngAi.next() * (far - P.least);
  // Toward the side with the room for it, or either one.
  const side = me + off > max ? -1 : me - off < min ? 1 : world.rngAi.next() < 0.5 ? -1 : 1;
  page.gaps = [Math.min(max, Math.max(min, me + side * off))];
  for (let k = torn(ruleState(a).torn); k > 0; k--) {
    const from = world.rngAi.next() * (max - min);
    for (let d = 0; d < max - min; d += 0.25) {
      const g = min + ((from + d) % (max - min));
      if (page.gaps.some((o) => Math.abs(o - g) < P.gap + 0.5)) continue;
      page.gaps.push(g);
      break;
    }
  }
  page.gaps.sort((x, y) => x - y);
  page.hit = false;
  page.warn = page.warning = warn;
  page.telegraphs.length = 0;
  let at = lo;
  for (const g of [...page.gaps, lo + size + half]) {
    const wide = g - half - at, mid = at + wide / 2;
    at = g + half;
    if (wide < 0.2) continue;
    const id = firstId && !page.telegraphs.length ? firstId : world.nextId();
    page.telegraphs.push(id);
    world.events.emit('telegraph', { id, kind: 'line', x: along ? page.pos : mid, y: along ? mid : page.pos, radius: page.length, angle: along ? (page.dir > 0 ? 0 : Math.PI) : (page.dir * Math.PI) / 2, arcDeg: 0, width: wide, duration: warn, actorId: 0, wide: true });
  }
  world.events.emit('pageTurn', { actorId: a.id, state: 'rise', seconds: warn });
}

/** The page rises at the wall farther from the player. */
export function raisePage(world: World, a: Actor, ai: AIState, base: Base): void {
  const room = bossRoom(world, a);
  if (!room) return;
  const axis = world.rngAi.next() < 0.5 ? 'x' : 'y', p = world.player;
  const lo = axis === 'x' ? room.x : room.y, size = axis === 'x' ? room.w : room.h, me = axis === 'x' ? p.x : p.y;
  const dir = me - lo > size / 2 ? 1 : -1;
  const page: PageTurn = { axis, dir, pos: dir > 0 ? lo : lo + size, start: lo, length: size, across: axis === 'x' ? room.y : room.x, breadth: axis === 'x' ? room.h : room.w, gaps: [], pass: 0, warn: 0, warning: 0, hit: false, telegraphs: [] };
  ruleState(a).page = page;
  planPass(world, a, page, base.duration, base.id);
  ai.extraTelegraphs = 0;
}

export function dropPage(world: World, a: Actor): void {
  const page = a.rule?.page;
  if (!page) return;
  a.rule!.page = null;
  for (const id of page.telegraphs) world.events.emit('telegraphCancel', { id });
  world.events.emit('pageTurn', { actorId: a.id, state: 'fall', seconds: 0 });
}

/** Moves the page and turns it back once. It falls with whoever turns it: a stagger, a stun, a new phase. */
export function updatePage(world: World, a: Actor, dt: number): void {
  const page = a.rule?.page, ai = a.ai!;
  if (!page) return;
  const turning = ai.attack?.kind === 'pageTurn';
  if (!turning || (ai.state !== 'windup' && ai.state !== 'active')) { dropPage(world, a); return; }
  if (ai.state === 'windup') { page.warn = ai.timer; return; }
  ai.timer = 0.1;
  if (page.warn > 0) {
    page.warn -= dt;
    if (page.warn > 0) return;
  }
  page.pos += page.dir * L.page.speed * dt;
  const p = world.player, along = page.axis === 'x', at = along ? p.x : p.y, side = along ? p.y : p.x;
  if (!page.hit && p.alive && Math.abs(at - page.pos) <= L.page.thick / 2 + p.radius && !page.gaps.some((g) => Math.abs(side - g) <= L.page.gap / 2 - p.radius)) {
    const packet = hostilePacket(a, ai.attack!);
    packet.sourceX = p.x - (along ? page.dir : 0);
    packet.sourceY = p.y - (along ? 0 : page.dir);
    if (applyDamage(world, p, packet) > 0) page.hit = true;
  }
  if (page.pos > page.start - 0.5 && page.pos < page.start + page.length + 0.5) return;
  if (page.pass === 0) {
    page.pass = 1;
    page.pos = page.dir > 0 ? page.start + page.length : page.start;
    page.dir = -page.dir;
    planPass(world, a, page, L.page.back);
    return;
  }
  dropPage(world, a);
  ai.timer = 0;
}
