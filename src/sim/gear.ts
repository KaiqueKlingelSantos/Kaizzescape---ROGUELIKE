import { applyDamage, applyStatus, canAct, controlScale, inflictStatus, isImmune, makePacket } from '../combat/damage';
import { length } from '../core/math';
import { QueryBuffer } from '../core/spatialHash';
import { FEEL } from '../data/balance';
import type { ElementId } from '../data/elements';
import { getGear, VIRTUE_RULES as R, WEAPON_RULES as W, type Virtues, type WeaponClass } from '../data/gear';
import type { CompiledCast } from '../magic/compiler';
import { hasLineOfSight } from './motion';
import { hitPropsArc } from './props';
import { placementPoint } from './spells';
import { DMG_DOT, DMG_NO_REACT, DMG_NO_STATUS, DMG_REACTION, DMG_SHOCK_ARC, TEAM_ENEMY, TEAM_PLAYER, type Actor, type DamagePacket } from './types';
import type { World } from './world';

/** Moments of a weapon or a piece worth showing (`value` is a count, amount or radius, per kind). */
export type GearEventKind =
  | 'readied' | 'released' | 'focused' | 'cut' | 'pinned' | 'riftOpen' | 'riftClose' | 'voidCast' | 'storm' | 'lastBreath' | 'tide' | 'converged' | 'reactionMana';

/** Foes near the hero, and foes under a strike (reused: no allocation per tick). */
const near = new QueryBuffer<Actor>();
const struck: Actor[] = [];
const spot = { x: 0, y: 0 };

/**
 * The rules of the weapon in hand and of what is worn (data/gear.ts, docs/equipment/PROJETO.md), with what they remember
 * on one floor. The player, damage and room code call the hooks below. A hero without gear has every virtue at 0 and no
 * weapon: each hook then changes nothing, down to the last bit.
 */
export class GearRules {
  /** Sword: seconds the blade stays ready. */
  readied = 0;
  /** Staff: seconds the next cast stays fed. */
  focus = 0;
  /** Damage kept by the Cage of the Colossus. */
  stored = 0;
  /** Hits in a row on `streakOn`. */
  streak = 0;
  /** Strikes in a row (Hands of the Harvest). */
  beats = 0;
  private streakOn = 0;
  private streakLeft = 0;
  private beatLeft = 0;
  private braced = 0;
  private dashEdge = 0;
  private haste = 0;
  private swift = 0;
  private manaPause = 0;
  private emptyPause = 0;
  private stealLeft: number = R.stealPerSecond;
  private casts = 0;
  /** The Loom has just recharged: the next cast is the first. */
  private fresh = false;
  private lastElement: ElementId | null = null;
  private breathSpent = false;
  /** One foe near the hero (Duelist's Band). */
  private duelling = false;
  /** The damage being dealt right now is the strike's own. */
  private striking = false;
  /** Foes the tip has pinned, and when each may be pinned again. */
  private readonly pins = new Map<number, number>();

  constructor(private readonly world: World) {}

  private get v(): Virtues {
    return this.world.run.virtues;
  }

  get weapon(): WeaponClass | null {
    const it = this.world.run.worn.weapon;
    return it ? getGear(it.def).weapon ?? null : null;
  }

  private emit(kind: GearEventKind, x: number, y: number, value: number): void {
    this.world.events.emit('gear', { kind, x, y, value });
  }

  private giveMana(amount: number): void {
    const { ps, stats } = this.world;
    ps.mana = Math.min(stats.maxMana, ps.mana + amount);
  }

  // ---------------------------------------------------------------- every tick
  update(dt: number): void {
    const { v, world: w } = this;
    this.readied -= dt;
    this.focus -= dt;
    this.braced -= dt;
    this.dashEdge -= dt;
    this.haste -= dt;
    this.swift -= dt;
    this.manaPause -= dt;
    this.emptyPause -= dt;
    this.stealLeft = Math.min(R.stealPerSecond, this.stealLeft + R.stealPerSecond * dt);
    if ((this.streakLeft -= dt) <= 0) this.streak = 0;
    if ((this.beatLeft -= dt) <= 0) this.beats = 0;
    if (v.duel > 0) {
      const foes = w.queryTeamInto(TEAM_ENEMY, w.player.x, w.player.y, R.duelRadius, near);
      let n = 0;
      for (let i = 0; i < foes.count; i++) if (foes.items[i].ai?.state !== 'spawning') n++;
      this.duelling = n === 1;
    }
    if (w.stats.hpRegen > 0 && w.rooms.fighting) w.healPlayer(w.stats.hpRegen * dt, true);
  }

  // ---------------------------------------------------------------- what the player code asks
  regenMul(): number {
    return this.v.lowManaRegen > 0 && this.world.ps.mana < this.world.stats.maxMana * R.lowMana ? 1 + this.v.lowManaRegen : 1;
  }

  speedMul(): number {
    return this.v.killSpeed > 0 && this.swift > 0 ? 1 + this.v.killSpeed : 1;
  }

  /** What slows the hero (`factor` of full speed), less what steady feet shrug off. Stuns and ice still hold. */
  steadied(factor: number): number {
    return this.v.steady > 0 && factor < 1 && canAct(this.world.player) ? 1 - (1 - factor) * (1 - this.v.steady) : factor;
  }

  /** Strikes and casts per second, from the rhythm kept. */
  tempo(): number {
    return this.v.rhythm > 0 ? 1 + this.v.rhythm * this.beats : 1;
  }

  /** Extra critical chance of the next dagger strike. */
  streakCrit(): number {
    return this.weapon === 'dagger' ? W.dagger.crit * Math.min(W.dagger.max, this.streak) : 0;
  }

  // ---------------------------------------------------------------- the strike
  /** One swing: everyone the weapon's shape covers. Returns how many were struck. */
  strike(): number {
    const { v, world: w } = this;
    const { player: p, ps, stats } = w;
    const form = w.run.strike;
    const kind = this.weapon;
    ps.strikeCooldown = form.cooldown / stats.strikeSpeed / this.tempo();
    this.aim();

    const ready = kind === 'sword' && this.readied > 0;
    const edge = this.dashEdge > 0;
    let mul = stats.strikeDamage * form.damage * stats.damageMul * stats.strikeMul;
    if (ready) mul *= 1 + W.sword.bonus;
    if (v.strikeWounded > 0 && p.hp < p.maxHp * 0.5) mul *= 1 + v.strikeWounded;
    const elements: ElementId[] = ready && v.readiedElement > 0 && this.lastElement ? [this.lastElement] : [];
    const chance = edge ? 1 : stats.critChance + form.crit;

    let hits = 0;
    let mana = 0;
    this.striking = true;
    this.readied = ready ? 0 : this.readied;
    for (const e of struck) {
      if (!e.alive) continue;
      const immune = isImmune(w, e); // read first: the hit itself can start a phase change
      const tip = kind === 'spear' && length(e.x - p.x, e.y - p.y) > form.reach * W.spear.from;
      const same = this.streakOn === e.id;
      const cut = v.cutThread > 0 && same && (this.streak + 1) % R.cutEvery === 0;
      applyDamage(w, e, makePacket({
        amount: mul * (tip ? 1 + W.spear.bonus : 1) * (cut ? v.cutThread : 1) * (v.bigFoe > 0 && (e.elite || e.def?.archetype === 'boss') ? 1 + v.bigFoe : 1),
        sourceTeam: TEAM_PLAYER, elements, critChance: same ? chance + this.streakCrit() : chance,
        critMul: stats.critMul, sourceX: p.x, sourceY: p.y, knockback: form.knockback,
      }));
      if (immune) continue;
      hits++;
      mana += form.mana;
      if (cut) {
        applyStatus(w, e, 'blood', makePacket({ amount: mul * v.cutThread, sourceTeam: TEAM_PLAYER }), mul * v.cutThread);
        this.emit('cut', e.x, e.y, v.cutThread);
      }
      if (tip && v.pin > 0 && e.alive) this.pin(e);
      if (hits === 1) {
        // A swing through a crowd counts once, on the first foe it meets.
        this.streak = same && this.streakLeft > 0 ? this.streak + 1 : 1;
        this.streakOn = e.id;
        this.streakLeft = W.dagger.window;
      }
    }
    this.striking = false;
    // Objects give no strike mana: only a fight does.
    hitPropsArc(w, p.x, p.y, form.reach, p.facing, form.width > 0 ? Math.atan2(form.width, form.reach * 0.5) : (form.arcDeg * Math.PI) / 360, mul);
    if (hits > 0) {
      this.giveMana(mana);
      this.dashEdge = 0;
      this.landed(hits);
    } else if (ready) this.readied = W.sword.window; // struck nothing: still ready
    w.events.emit('playerStrike', { x: p.x, y: p.y, angle: p.facing, hits, weapon: kind, reach: form.reach, arcDeg: form.arcDeg, width: form.width, strong: ready });
    struck.length = 0;
    return hits;
  }

  /** Fills `struck` with the foes the swing covers, nearest first for the long weapons that count on it. */
  private aim(): void {
    const { player: p } = this.world;
    const form = this.world.run.strike;
    const half = (form.arcDeg * Math.PI) / 360;
    const armed = this.weapon !== null;
    struck.length = 0;
    for (const e of this.world.queryTeam(TEAM_ENEMY, p.x, p.y, form.reach)) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (form.width > 0) {
        const along = dx * Math.cos(p.facing) + dy * Math.sin(p.facing);
        const side = Math.abs(dy * Math.cos(p.facing) - dx * Math.sin(p.facing));
        if (along < -e.radius * 0.5 || side > form.width + e.radius) continue;
      } else {
        let d = Math.abs(Math.atan2(dy, dx) - p.facing) % (Math.PI * 2);
        if (d > Math.PI) d = Math.PI * 2 - d;
        if (d > half + Math.atan2(e.radius, Math.max(0.5, length(dx, dy)))) continue;
      }
      if (armed && !hasLineOfSight(this.world.map, p.x, p.y, e.x, e.y)) continue;
      struck.push(e);
    }
    if (armed) struck.sort((a, b) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 - (b.x - p.x) ** 2 - (b.y - p.y) ** 2);
  }

  /** The swing found someone. */
  private landed(hits: number): void {
    const { v, world: w } = this;
    const { ps, stats, player: p } = w;
    if (this.weapon === 'staff') {
      if (this.focus <= 0) this.emit('focused', p.x, p.y, W.staff.bonus);
      this.focus = W.staff.window;
    }
    if (v.rhythm > 0) {
      this.beats = Math.min(R.rhythmMax, this.beats + 1);
      this.beatLeft = R.rhythmTime;
    }
    if (v.strikeWinds > 0 && ps.recharge > 0) ps.recharge = Math.max(0, ps.recharge - v.strikeWinds);
    if (v.crowdDash > 0 && hits >= R.crowd && ps.dashCharges < stats.dashCharges) ps.dashRechargeTimer += FEEL.dashRecharge * v.crowdDash;
    if (this.stored > 0) this.release();
  }

  /** The Cage opens: what it kept goes to everyone around. */
  private release(): void {
    const { player: p } = this.world;
    const amount = this.stored * R.storeForce;
    this.stored = 0;
    this.emit('released', p.x, p.y, R.storeRadius);
    for (const e of this.world.queryTeam(TEAM_ENEMY, p.x, p.y, R.storeRadius)) {
      applyDamage(this.world, e, makePacket({ amount, sourceTeam: TEAM_PLAYER, flags: DMG_NO_REACT, sourceX: p.x, sourceY: p.y, knockback: 8 }));
    }
  }

  private pin(e: Actor): void {
    const now = this.world.time;
    if ((this.pins.get(e.id) ?? -Infinity) > now) return;
    this.pins.set(e.id, now + R.pinPause);
    inflictStatus(this.world, e, 'rooted', this.v.pin * controlScale(e));
    this.emit('pinned', e.x, e.y, 1);
  }

  // ---------------------------------------------------------------- casting
  /** Part of its mana the next cast costs. */
  costMul(): number {
    return this.v.firstCastCut > 0 && this.fresh ? 1 - this.v.firstCastCut : 1;
  }

  /** Whether the tide would cover a cast that lacks `missing` mana. */
  tideCovers(missing: number): boolean {
    return this.v.emptyMana > 0 && this.emptyPause <= 0 && missing <= this.v.emptyMana;
  }

  /** A cast lacks `missing` mana: the tide comes in, when it can. */
  callTide(missing: number): boolean {
    if (!this.tideCovers(missing)) return false;
    this.emptyPause = R.emptyPause;
    this.giveMana(this.v.emptyMana);
    this.emit('tide', this.world.player.x, this.world.player.y, this.v.emptyMana);
    return true;
  }

  /** Damage scale of the cast about to spawn (`mana` held before it was paid), and what it spends. */
  beginCast(cast: CompiledCast, mana: number): number {
    const { v, world: w } = this;
    const { player: p, ps, stats } = w;
    this.fresh = false;
    this.casts++;
    let scale = 1;
    if (this.focus > 0) {
      scale *= 1 + W.staff.bonus;
      this.focus = 0;
    }
    if (v.fullMana > 0 && mana > stats.maxMana * R.fullMana) scale *= 1 + v.fullMana;
    const els = cast.nodes[0]?.elements;
    const lead = els && els.length > 0 ? els[els.length - 1] : null;
    if (v.converge > 0 && lead && this.lastElement) {
      if (lead === this.lastElement) scale *= 1 - R.convergeSame;
      else {
        scale *= 1 + v.converge;
        this.emit('converged', p.x, p.y, v.converge);
      }
    }
    if (lead) this.lastElement = lead;
    if (this.weapon === 'sword') {
      if (this.readied <= 0) this.emit('readied', p.x, p.y, W.sword.bonus);
      this.readied = W.sword.window;
    }
    if (v.voidCast > 0 && this.casts % R.voidEvery === 0) {
      scale *= 1 + v.voidCast;
      placementPoint(w, p.x, p.y, ps.aimDirX, ps.aimDirY, 9, spot);
      this.drag(spot.x, spot.y, R.voidRadius, R.voidPull);
      this.emit('voidCast', spot.x, spot.y, R.voidRadius);
    }
    if (v.stormCast > 0 && this.casts % R.stormEvery === 0) this.storm();
    return scale;
  }

  /** The Loom began to recharge. */
  onRecharge(): void {
    this.fresh = true;
  }

  private drag(x: number, y: number, radius: number, speed: number): void {
    for (const e of this.world.queryTeam(TEAM_ENEMY, x, y, radius)) {
      const dx = x - e.x;
      const dy = y - e.y;
      const d = length(dx, dy);
      if (d < 0.2) continue;
      const k = speed * Math.min(1, d) * (1 - (e.def?.knockbackResist ?? 0));
      e.kx += (dx / d) * k;
      e.ky += (dy / d) * k;
    }
  }

  private storm(): void {
    const { player: p, stats } = this.world;
    const foes = this.world.queryTeam(TEAM_ENEMY, p.x, p.y, R.stormRange).filter((e) => e.ai?.state !== 'spawning');
    foes.sort((a, b) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 - (b.x - p.x) ** 2 - (b.y - p.y) ** 2);
    const amount = this.v.stormCast * stats.damageMul * stats.spellMul * (1 + (stats.elementDamage.lightning ?? 0));
    for (const e of foes.slice(0, R.stormFoes)) {
      this.world.events.emit('chainArc', { points: [{ x: p.x, y: p.y }, { x: e.x, y: e.y }], elements: ['lightning'] });
      applyDamage(this.world, e, makePacket({ amount, sourceTeam: TEAM_PLAYER, elements: ['lightning'], critChance: stats.critChance, critMul: stats.critMul, sourceX: p.x, sourceY: p.y }));
    }
    if (foes.length) this.emit('storm', p.x, p.y, Math.min(foes.length, R.stormFoes));
  }

  // ---------------------------------------------------------------- dash
  onDashStart(): void {
    const { v, world: w } = this;
    if (v.dashCrit > 0) this.dashEdge = v.dashCrit + FEEL.dashDuration;
    if (v.dashRift <= 0) return;
    const { x, y } = w.player;
    this.drag(x, y, R.riftRadius, R.riftPull);
    this.emit('riftOpen', x, y, R.riftRadius);
    w.addTimer(R.riftDelay, () => {
      this.emit('riftClose', x, y, R.riftRadius);
      const { damageMul, critChance, critMul } = w.stats;
      for (const e of w.queryTeam(TEAM_ENEMY, x, y, R.riftRadius)) {
        applyDamage(w, e, makePacket({ amount: v.dashRift * damageMul, sourceTeam: TEAM_PLAYER, elements: ['gravity'], critChance, critMul, sourceX: x, sourceY: y }));
      }
    });
  }

  // ---------------------------------------------------------------- damage
  /** Extra critical chance of the hero's hit on `e`. */
  critAgainst(e: Actor): number {
    return this.v.openerCrit > 0 && e.hp >= e.maxHp ? this.v.openerCrit : 0;
  }

  /** What the hero's hit is multiplied by beyond its own numbers. */
  damageMul(p: DamagePacket): number {
    let m = 1;
    if (this.v.duel > 0 && this.duelling) m += this.v.duel;
    if (this.v.reactionDamage > 0 && p.flags & DMG_REACTION) m += this.v.reactionDamage;
    return m;
  }

  bracedMul(): number {
    return this.v.braced > 0 && this.braced > 0 ? 1 - this.v.braced : 1;
  }

  /** The hero hurt `e` for `amount`. */
  onHit(amount: number, crit: boolean, p: DamagePacket): void {
    const { v } = this;
    if (this.striking) {
      if (crit && v.critMana > 0) this.giveMana(v.critMana);
      if (v.strikeSteal > 0) {
        const heal = Math.min(this.stealLeft, amount * v.strikeSteal);
        this.stealLeft -= heal;
        this.world.healPlayer(heal, true);
      }
      return;
    }
    if (crit && v.critHaste > 0 && this.haste <= 0 && !(p.flags & (DMG_DOT | DMG_REACTION | DMG_SHOCK_ARC | DMG_NO_STATUS))) {
      this.haste = R.hastePause;
      this.world.ps.castCooldown -= v.critHaste;
    }
  }

  /** The hero took `amount` and still stands. */
  onHurt(amount: number, dot: boolean): void {
    const { v, world: w } = this;
    const p = w.player;
    if (v.storeHurt > 0) this.stored = Math.min(R.storeMax, this.stored + amount * v.storeHurt);
    if (!dot) this.braced = R.bracedTime;
    if (v.lastBreath <= 0 || this.breathSpent || p.hp <= 0 || p.hp >= p.maxHp * R.breathBelow) return;
    this.breathSpent = true;
    w.healPlayer(p.maxHp * v.lastBreath);
    this.emit('lastBreath', p.x, p.y, R.duelRadius / 2);
    for (const e of w.queryTeam(TEAM_ENEMY, p.x, p.y, R.duelRadius / 2)) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = length(dx, dy) || 1;
      const k = R.breathPush * (1 - (e.def?.knockbackResist ?? 0));
      e.kx += (dx / d) * k;
      e.ky += (dy / d) * k;
    }
  }

  onKill(e: Actor): void {
    const { v } = this;
    if (v.killMana > 0) this.giveMana(v.killMana);
    if (v.killSpeed > 0) this.swift = R.killSpeedTime;
    if (v.killReadies > 0 && this.striking) {
      this.readied = W.sword.window;
      this.emit('readied', e.x, e.y, W.sword.bonus);
    }
  }

  /** Reactions the hero's magic set off, once per kind and tick. */
  onReaction(team: number): void {
    if (team !== TEAM_PLAYER || this.weapon !== 'grimoire' || this.manaPause > 0) return;
    this.manaPause = W.grimoire.pause;
    this.giveMana(W.grimoire.mana);
    this.emit('reactionMana', this.world.player.x, this.world.player.y, W.grimoire.mana);
  }

  /** A sealed room was won. */
  onFightWon(): void {
    this.breathSpent = false;
    if (this.v.clearHeal > 0) this.world.healPlayer(this.world.player.maxHp * this.v.clearHeal);
  }
}
