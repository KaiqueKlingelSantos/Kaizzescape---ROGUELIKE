import { applyDamage, controlScale, hasStatus, inflictStatus, makePacket } from '../combat/damage';
import { length } from '../core/math';
import { FEEL } from '../data/balance';
import { STATUS_INDEX as S, type ElementId } from '../data/elements';
import { DEED_RULES as R, type DeedId } from '../data/relics';
import type { CompiledCast } from '../magic/compiler';
import { leaveLines } from './synergies';
import { spawnCast } from './spells';
import { DMG_NO_CRIT, TEAM_ENEMY, TEAM_PLAYER, type Actor, type DamagePacket } from './types';
import type { World } from './world';

/** What the world is told: a deed was done, the star reached the ground, or the Grail is full and waits for the next cast. */
export type DeedEventKind = DeedId | 'starLands' | 'grailFull';

/** What takes a foe's control away, and its own guard against it: never handed from one to another. */
const HELD: ReadonlySet<number> = new Set([S.frozen, S.stunned, S.rooted]);

/**
 * The deeds of the relics the hero holds (docs/balance/RELIQUIAS_QUE_AGEM.md): short rules tied to dashing, casting,
 * killing or being hurt, with what they remember on one floor. Every hook asks for its deed first, so a hero without
 * it changes nothing. A deed deals plain damage: no critical, no weave, no poise.
 */
export class RelicDeeds {
  /** Healing kept by the Crimson Grail. */
  grail = 0;
  /** Seconds before each deed that rests may work again. */
  private readonly rest = new Map<DeedId, number>();
  private last: CompiledCast | null = null;
  private recharging = false;
  private unmade = 0;

  constructor(private readonly world: World) {}

  private has(id: DeedId): boolean {
    return this.world.run.deeds.has(id);
  }

  /** Whether `id` is held and rested; it starts to rest now. */
  private take(id: DeedId, pause: number): boolean {
    if (!this.has(id) || (this.rest.get(id) ?? 0) > this.world.time) return false;
    this.rest.set(id, this.world.time + pause);
    return true;
  }

  private say(kind: DeedEventKind, x: number, y: number, value: number, toX = x, toY = y): void {
    this.world.events.emit('deed', { kind, x, y, value, toX, toY });
  }

  reset(): void {
    this.grail = 0;
    this.last = null;
    this.rest.clear();
  }

  private packet(amount: number, element: ElementId | null, x: number, y: number, knockback = 0): DamagePacket {
    const { stats } = this.world;
    return makePacket({
      amount: amount * stats.damageMul * (element ? 1 + (stats.elementDamage[element] ?? 0) : 1), sourceTeam: TEAM_PLAYER, elements: element ? [element] : [],
      flags: DMG_NO_CRIT, sourceX: x, sourceY: y, knockback, poise: 0,
    });
  }

  private around(x: number, y: number, radius: number, p: DamagePacket): void {
    for (const e of this.world.queryTeam(TEAM_ENEMY, x, y, radius)) applyDamage(this.world, e, p);
  }

  /** Throws foes from (x, y), or towards it when `speed` is negative. */
  private shove(x: number, y: number, radius: number, speed: number): void {
    for (const e of this.world.queryTeam(TEAM_ENEMY, x, y, radius)) {
      const dx = e.x - x, dy = e.y - y, d = length(dx, dy);
      if (d < 0.05) continue;
      const k = speed * (speed < 0 ? Math.min(1, d) : 1) * (1 - (e.def?.knockbackResist ?? 0));
      e.kx += (dx / d) * k;
      e.ky += (dy / d) * k;
    }
  }

  // ---------------------------------------------------------------- every tick
  update(): void {
    if (this.world.run.deeds.size === 0) return;
    const { ps, player: p } = this.world;
    const recharging = ps.recharge > 0;
    if (this.recharging && !recharging && this.take('bell', R.bell.pause)) {
      this.say('bell', p.x, p.y, R.bell.radius);
      this.around(p.x, p.y, R.bell.radius, this.packet(R.bell.damage, null, p.x, p.y, R.bell.push));
    }
    this.recharging = recharging;
  }

  // ---------------------------------------------------------------- the dash
  onDashStart(): void {
    this.unmade = 0;
    if (this.last && this.take('dashEcho', R.dashEcho.pause)) this.echo(this.last);
  }

  onDashTick(): void {
    const { deeds } = this.world.run;
    if (deeds.size === 0) return;
    if (deeds.has('dashRoot')) this.root();
    if (deeds.has('unmake')) this.unmake();
    if (this.world.ps.dashTime <= 0 && deeds.has('emberTrail')) this.trail(); // the dash is over
  }

  private root(): void {
    const { player: p } = this.world;
    for (const e of this.world.queryTeam(TEAM_ENEMY, p.x, p.y, p.radius + R.dashRoot.reach)) {
      if (e.status.power[S.rooted] > 0 || e.ai?.state === 'spawning') continue;
      inflictStatus(this.world, e, 'rooted', R.dashRoot.time * controlScale(e));
      e.status.power[S.rooted] = R.dashRoot.pause; // the same guard Nature's roots leave
      this.say('dashRoot', e.x, e.y, e.radius);
    }
  }

  private unmake(): void {
    const { player: p, ps, stats, projectiles } = this.world;
    for (let i = 0; i < projectiles.length; i++) {
      const shot = projectiles[i];
      if (!shot.active || shot.team !== TEAM_ENEMY || shot.boss || length(shot.x - p.x, shot.y - p.y) > p.radius + shot.radius + R.unmake.reach) continue;
      this.world.killProjectile(shot);
      if (this.unmade++ < R.unmake.most) ps.mana = Math.min(stats.maxMana, ps.mana + R.unmake.mana);
      this.say('unmake', shot.x, shot.y, R.unmake.mana, p.x, p.y);
    }
  }

  private trail(): void {
    const { player: p, ps } = this.world;
    const { life, damage } = R.emberTrail;
    leaveLines(this.world, [{ x0: ps.dashStartX, y0: ps.dashStartY, x1: p.x, y1: p.y }], this.packet(damage, 'fire', p.x, p.y), life, 1, null);
    this.say('emberTrail', ps.dashStartX, ps.dashStartY, life, p.x, p.y);
  }

  /** The last cast again, from where the dash began, at what the hero aims at then. */
  private echo(cast: CompiledCast): void {
    const w = this.world;
    const { x, y } = w.player;
    this.say('dashEcho', x, y, R.dashEcho.delay);
    w.addTimer(R.dashEcho.delay, () => {
      if (!w.player.alive) return;
      const ax = w.aimPointX, ay = w.aimPointY;
      const d = length(ax - x, ay - y) || 1, dx = (ax - x) / d, dy = (ay - y) / d;
      // What is placed measures its range from the hero: for this one cast the aim is moved so that it lands where they point.
      const reach = d + (x - w.player.x) * dx + (y - w.player.y) * dy;
      w.aimPointX = w.player.x + dx * reach;
      w.aimPointY = w.player.y + dy * reach;
      spawnCast(w, cast, x, y, dx, dy, R.dashEcho.force);
      w.aimPointX = ax;
      w.aimPointY = ay;
    });
  }

  // ---------------------------------------------------------------- casting
  onCast(cast: CompiledCast): void {
    if (this.world.run.deeds.size === 0) return;
    this.last = cast;
    if (this.grail < R.grail.full || !this.has('grail')) return;
    this.grail = 0;
    const { x, y } = this.world.player;
    this.say('grail', x, y, R.grail.radius);
    this.around(x, y, R.grail.radius, this.packet(R.grail.damage, null, x, y, R.grail.push));
  }

  /** Healing found no wound to close. */
  onSpareHealing(amount: number): void {
    if (amount <= 0 || this.grail >= R.grail.full || !this.has('grail')) return;
    this.grail = Math.min(R.grail.full, this.grail + amount);
    if (this.grail >= R.grail.full) this.say('grailFull', this.world.player.x, this.world.player.y, R.grail.radius);
  }

  /** The Grail is full. */
  get brimming(): boolean {
    return this.grail >= R.grail.full;
  }

  /** Whether healing beyond full health is worth anything. */
  get thirsty(): boolean {
    return this.grail < R.grail.full && this.has('grail');
  }

  // ---------------------------------------------------------------- foes
  onStagger(e: Actor): void {
    if (!this.take('star', R.star.pause)) return;
    const { x, y } = e;
    this.say('star', x, y, R.star.radius);
    this.world.addTimer(R.star.delay, () => {
      this.say('starLands', x, y, R.star.radius);
      this.around(x, y, R.star.radius, this.packet(R.star.damage, null, x, y));
    });
  }

  onCrit(target: Actor): void {
    if (!this.has('contagion')) return;
    let to: Actor | null = null, best = Infinity;
    for (const e of this.world.queryTeam(TEAM_ENEMY, target.x, target.y, R.contagion.radius)) {
      const d = length(e.x - target.x, e.y - target.y);
      if (e === target || !e.alive || e.ai?.state === 'spawning' || d >= best) continue;
      best = d;
      to = e;
    }
    if (!to) return;
    const from = target.status, into = to.status;
    let any = false;
    for (let i = 0; i < from.time.length; i++) if (from.time[i] > into.time[i] && !HELD.has(i)) any = true;
    if (!any || !this.take('contagion', R.contagion.pause)) return;
    for (let i = 0; i < from.time.length; i++) {
      if (from.time[i] <= into.time[i] || HELD.has(i)) continue;
      into.time[i] = from.time[i];
      into.stacks[i] = Math.max(into.stacks[i], from.stacks[i]);
      into.power[i] = Math.max(into.power[i], from.power[i]);
    }
    this.say('contagion', target.x, target.y, best, to.x, to.y);
  }

  onKill(e: Actor): void {
    if (this.world.run.deeds.size === 0) return;
    const { x, y } = e;
    if ((hasStatus(e, 'chilled') || hasStatus(e, 'frozen')) && this.has('shatter')) {
      // A moment later, so that a row of frozen foes goes down in a wave.
      this.world.addTimer(R.shatter.delay, () => {
        this.say('shatter', x, y, R.shatter.radius);
        this.around(x, y, R.shatter.radius, this.packet(R.shatter.damage, 'ice', x, y));
      });
    }
    if (this.take('undertow', R.undertow.pause)) {
      this.shove(x, y, R.undertow.radius, -R.undertow.pull);
      this.say('undertow', x, y, R.undertow.radius);
    }
  }

  /** A critical hit was the last one `e` took. */
  onCritKill(e: Actor): void {
    const { ps, stats, player: p } = this.world;
    if (ps.dashCharges >= stats.dashCharges || !this.has('critDash')) return;
    ps.dashCharges++;
    this.say('critDash', e.x, e.y, FEEL.dashRecharge, p.x, p.y);
  }

  /** The hero was struck and still stands. */
  onHurt(): void {
    const { player: p } = this.world;
    if (p.hp <= 0 || !this.take('recoil', R.recoil.pause)) return;
    this.shove(p.x, p.y, R.recoil.radius, R.recoil.push);
    this.say('recoil', p.x, p.y, R.recoil.radius);
  }
}
