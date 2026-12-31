import { canAct, makePacket } from '../combat/damage';
import { length } from '../core/math';
import { QueryBuffer } from '../core/spatialHash';
import type { ElementId } from '../data/elements';
import { SWING as S, type Blow, type Moveset } from '../data/movesets';
import { hasLineOfSight, moveActor } from './motion';
import { hitPropsArc, hitPropsCircle } from './props';
import { placementPoint } from './spells';
import { onStrike } from './traits';
import { TEAM_ENEMY, TEAM_PLAYER, type Actor } from './types';
import type { SimInput, World } from './world';

/** What the hero's weapon is doing. `gather`: held back to grow; `wind`, `active`, `recover`: the three parts of a blow. */
export type SwingPhase = 'idle' | 'gather' | 'wind' | 'active' | 'recover';

/** What one blow carries, worked out as it starts to deal damage (GearRules.open). */
export interface Strength {
  amount: number;
  elements: readonly ElementId[];
  crit: number;
  /** A readied blade. */
  strong: boolean;
  blow: Blow;
  /** Foes it has met so far. */
  met: number;
}

const found = new QueryBuffer<Actor>();
const spot = { x: 0, y: 0 };
const TURN = Math.PI * 2;

/**
 * Runs the blows of the weapon in hand (data/movesets.ts, docs/equipment/MAESTRIA_PROJETO.md): when each part begins and ends, what
 * may cut it, whom it reaches and when. What a hit is worth belongs to `GearRules`. Without a weapon the hero strikes at once, as
 * ever. The view reads `phase`, `blow`, `part` and `angle` straight from here, so what is drawn is what is being done.
 */
export class Swing {
  phase: SwingPhase = 'idle';
  blow: Blow | null = null;
  /** Seconds into the phase, at the weapon's own pace. */
  t = 0;
  /** Which way the blow goes: the aim until it starts to deal damage, then fixed. */
  angle = 0;
  /** Place of the blow in the sequence, and whether it was gathered. */
  step = 0;
  heavy = false;
  /** 0..1 of the full charge the blow was let go with. */
  power = 1;
  /** Counts blows begun, for whoever draws them. */
  serial = 0;
  /** Runes the grimoire left on foes: how many, and how long they stay. */
  readonly marks = new Map<number, { n: number; left: number }>();
  private strength: Strength | null = null;
  private set: Moveset | null = null;
  private next = 0;
  private comboLeft = 0;
  /** The button has already given its blow since it went down: held on, it gathers. */
  private spent = false;
  private readonly struck = new Set<number>();
  private round = 0;
  private landed = 0;
  private stopped = false;
  /** Part of the next charge already there. */
  private ahead = 0;

  constructor(private readonly world: World) {}

  /** 0..1 of the phase. */
  get part(): number {
    const n = this.length();
    return n > 0 ? Math.min(1, this.t / n) : 1;
  }

  /** 0..1 of the full charge, while gathering. */
  get gathered(): number {
    return this.phase === 'gather' && this.set ? Math.min(1, this.t / this.set.heavy.charge) : 0;
  }

  /** Share of full speed the hero may move at. */
  stepMul(): number {
    if (this.phase === 'gather') return S.step;
    return this.phase === 'wind' || this.phase === 'active' ? this.blow!.step : 1;
  }

  /** A press made now is kept until the blow lets it through. */
  holdsDash(): boolean {
    return this.phase === 'active';
  }

  /** A press during a blow asks for the next one. */
  holdsStrike(): boolean {
    return this.phase === 'active' || this.phase === 'recover';
  }

  holdsCast(): boolean {
    if (this.phase === 'wind' || this.phase === 'active') return true;
    return this.phase === 'recover' && this.heavy && this.part < S.castFrom;
  }

  /** How many times faster than its numbers the weapon goes. */
  private get pace(): number {
    return this.world.stats.strikeSpeed * this.world.gear.tempo();
  }

  private length(): number {
    const b = this.blow;
    return !b ? 0 : this.phase === 'wind' ? b.wind : this.phase === 'active' ? b.active : this.phase === 'recover' ? b.recover : 0;
  }

  update(input: SimInput, dt: number): void {
    const { world: w } = this;
    const { player: p, ps } = w;
    const set = w.run.moves;
    if (set !== this.set) this.drop(set);
    this.ageMarks(dt);
    ps.strikeCooldown -= dt;
    if (!input.strikeHeld) this.spent = false;
    if (!set) {
      if ((ps.bufferStrike > 0 || input.strikeHeld) && ps.strikeCooldown <= 0 && canAct(p) && ps.dashTime <= 0) {
        ps.bufferStrike = 0;
        w.gear.bareStrike();
      }
      return;
    }
    if (!canAct(p)) {
      if (this.phase !== 'idle') this.cancel();
      return;
    }
    let left = dt * this.pace;
    if (this.phase === 'idle' && (this.comboLeft -= dt) <= 0) this.next = 0;
    // One tick may end a part and begin the next: none of the time is lost.
    for (let guard = 0; guard < 8 && left >= 0; guard++) {
      if (this.phase === 'idle') {
        if (ps.dashTime > 0 || ps.strikeCooldown > 0) return;
        const pressed = ps.bufferStrike > 0;
        if (!pressed && !input.strikeHeld) return;
        ps.bufferStrike = 0;
        if (!pressed && this.spent && !input.castHeld) {
          this.enter('gather');
          this.t = this.ahead * set.heavy.charge;
          this.ahead = 0;
        }
        else this.begin(this.pick(set), false, 1);
        continue;
      }
      if (this.phase === 'gather') {
        const { charge } = set.heavy;
        const before = this.t;
        this.t += left;
        this.angle = p.facing;
        if (before < charge && this.t >= charge) w.gear.fullyGathered();
        const power = Math.min(1, this.t / charge);
        if (!input.strikeHeld) {
          if (power < S.least) this.begin(this.pick(set), false, 1);
          else this.release(set.heavy, power);
        } else if (this.t >= charge + S.hold) this.release(set.heavy, 1);
        else return;
        left = 0;
        continue;
      }
      if (this.phase === 'wind') this.angle = p.facing;
      const n = this.length();
      const used = Math.min(left, Math.max(0, n - this.t));
      this.t += used;
      left -= used;
      if (this.phase === 'active') this.strike(used / this.pace);
      if (this.t < n - 1e-9) return;
      if (this.phase === 'wind') this.open();
      else if (this.phase === 'active') this.close();
      else {
        this.phase = 'idle';
        this.blow = null;
        this.comboLeft = S.window;
      }
    }
  }

  /** The next charge begins with this part of it there. */
  rush(part: number): void {
    this.ahead = part;
  }

  /** The next blow of the sequence. A reading with nothing to read writes instead. */
  private pick(set: Moveset): Blow {
    const b = set.combo[this.next];
    return b.shape === 'read' && this.marks.size === 0 ? set.combo[0] : b;
  }

  private enter(phase: SwingPhase): void {
    this.phase = phase;
    this.t = 0;
  }

  private release(heavy: Blow, power: number): void {
    const { ps } = this.world;
    const paid = ps.mana >= heavy.cost;
    if (paid) ps.mana -= heavy.cost;
    const grown = S.weakest + ((1 - S.weakest) * (power - S.least)) / (1 - S.least);
    this.begin(heavy, true, paid ? grown : grown * S.unpaid);
  }

  private begin(blow: Blow, heavy: boolean, power: number): void {
    this.blow = blow;
    this.heavy = heavy;
    this.power = power;
    this.step = heavy ? 0 : this.next;
    this.next = heavy ? 0 : (this.next + 1) % this.set!.combo.length;
    this.spent = !heavy;
    this.serial++;
    this.world.ps.actSerial++;
    this.world.ps.actElement = null;
    this.angle = this.world.player.facing;
    this.enter('wind');
  }

  /** The blow starts to deal damage: its way is set, and what it is worth. */
  private open(): void {
    const { world: w } = this;
    const { player: p } = w;
    const b = this.blow!;
    this.enter('active');
    this.struck.clear();
    this.round = 0;
    this.landed = 0;
    this.stopped = false;
    this.angle = p.facing;
    const s = (this.strength = w.gear.open(b, this.power));
    const cx = p.x + Math.cos(this.angle) * b.ahead, cy = p.y + Math.sin(this.angle) * b.ahead;
    w.events.emit('playerSwing', {
      x: p.x, y: p.y, angle: this.angle, weapon: w.gear.weapon, shape: b.shape, reach: b.reach, arcDeg: b.arcDeg, width: b.width, ahead: b.ahead,
      side: b.side, active: b.active / this.pace, step: this.step, ender: b.ender, heavy: this.heavy, power: this.power, strong: s.strong, element: s.elements[0] ?? null,
    });
    w.rooms.tryRevealSecret(p.x + Math.cos(this.angle) * 1.2, p.y + Math.sin(this.angle) * 1.2, 1.4);
    if (b.shape === 'shot') this.shoot(b, s);
    else if (b.shape === 'read') this.read(b, s);
    else if (b.shape === 'circle') this.circle(b, s);
    else if (b.shape === 'ring') hitPropsCircle(w, cx, cy, b.reach, s.amount, s.elements, p.x, p.y);
    else hitPropsArc(w, p.x, p.y, b.reach, this.angle, b.shape === 'line' ? Math.atan2(b.width, b.reach * 0.5) : (b.arcDeg * Math.PI) / 360, s.amount);
  }

  /** One tick of dealing damage; `dt` in seconds of the world. */
  private strike(dt: number): void {
    const { world: w } = this;
    const { player: p } = w;
    const b = this.blow!, s = this.strength!;
    if (b.shape === 'shot' || b.shape === 'read' || b.shape === 'circle') return;
    if (b.lunge > 0 && !this.stopped) this.lunge(b, dt);
    const k = this.part;
    const round = Math.min(b.hits - 1, Math.floor(k * b.hits));
    if (round > this.round) {
      this.round = round;
      this.struck.clear();
    }
    const cos = Math.cos(this.angle), sin = Math.sin(this.angle);
    const cx = p.x + cos * b.ahead, cy = p.y + sin * b.ahead;
    // Struck more than once, a foe is reached by the first pass already.
    const grown = b.hits > 1 ? 1 : k;
    const foes = w.queryTeamInto(TEAM_ENEMY, cx, cy, b.reach, found);
    for (let i = 0; i < foes.count; i++) {
      const e = foes.items[i];
      if (!e.alive || e.ai?.state === 'spawning' || this.struck.has(e.id)) continue;
      if (!reached(b, e, e.x - cx, e.y - cy, this.angle, cos, sin, grown)) continue;
      if (!hasLineOfSight(w.map, p.x, p.y, e.x, e.y)) continue;
      this.struck.add(e.id);
      if (w.gear.strikeFoe(e, s, p.x, p.y, 1)) this.landed++;
    }
  }

  private lunge(b: Blow, dt: number): void {
    const { world: w } = this;
    const { player: p } = w;
    const cos = Math.cos(this.angle), sin = Math.sin(this.angle);
    if (!b.through) {
      const foes = w.queryTeamInto(TEAM_ENEMY, p.x + cos * 0.6, p.y + sin * 0.6, p.radius + S.stop, found);
      for (let i = 0; i < foes.count; i++) if (foes.items[i].alive && foes.items[i].ai?.state !== 'spawning') this.stopped = true;
      if (this.stopped) return;
    }
    const v = (b.lunge / b.active) * this.pace * dt;
    moveActor(w.map, p, cos * v, sin * v);
  }

  private close(): void {
    const { world: w } = this;
    const b = this.blow!, s = this.strength!;
    if (b.shape !== 'shot') this.finish(s, this.landed);
    if (b.wave && this.power >= 1) {
      const { wave } = b, { x, y } = w.player;
      w.addTimer(wave.delay, () => this.burst(x, y, wave.reach, { ...s, amount: s.amount * wave.damage }, 'wave'));
    }
    this.enter('recover');
  }

  /** The blow is over: `hits` foes were struck by it. */
  finish(s: Strength, hits: number): void {
    const { world: w } = this;
    const { player: p } = w;
    w.gear.closed(s, hits);
    onStrike(w, hits);
    w.events.emit('playerStrike', { x: p.x, y: p.y, angle: this.angle, hits, weapon: w.gear.weapon, reach: s.blow.reach, arcDeg: s.blow.arcDeg, width: s.blow.width, strong: s.strong });
  }

  // ---------------------------------------------------------------- what the magic weapons let go
  private shoot(b: Blow, s: Strength): void {
    const { world: w } = this;
    const { player: p } = w;
    const shot = b.shot!, cos = Math.cos(this.angle), sin = Math.sin(this.angle);
    w.spawnProjectile({
      team: TEAM_PLAYER, x: p.x + cos * 0.6, y: p.y + sin * 0.6, vx: cos * shot.speed, vy: sin * shot.speed, radius: shot.radius, life: shot.life,
      pierce: shot.pierce, pullRadius: shot.pull, shape: shot.burst > 0 ? 'heavyOrb' : shot.mark ? 'shard' : 'orb', color: w.gear.color(), strike: s,
      packet: makePacket({ amount: s.amount, sourceTeam: TEAM_PLAYER, elements: s.elements, critChance: s.crit, critMul: w.stats.critMul, knockback: b.knockback, sourceX: p.x, sourceY: p.y }),
    });
  }

  /** A shot met a foe. */
  shotHit(e: Actor, s: Strength, x: number, y: number): void {
    const hit = this.world.gear.strikeFoe(e, s, x, y, 1);
    if (hit && s.blow.shot!.mark) this.mark(e);
    this.finish(s, hit ? 1 : 0);
  }

  /** A shot ended at (x, y). */
  shotEnd(s: Strength, x: number, y: number): void {
    const { burst } = s.blow.shot!;
    if (burst > 0) this.burst(x, y, burst, s, 'orb');
  }

  mark(e: Actor): void {
    if (!e.alive) return;
    const m = this.marks.get(e.id);
    if (m) {
      m.n = Math.min(S.marks.max, m.n + 1);
      m.left = S.marks.time;
    } else this.marks.set(e.id, { n: 1, left: S.marks.time });
  }

  private ageMarks(dt: number): void {
    if (this.marks.size === 0) return;
    for (const [id, m] of this.marks) if ((m.left -= dt) <= 0 || !this.world.actorById(id)) this.marks.delete(id);
  }

  /** Every rune is read aloud: each foe takes it for as many as it bears, those beside it take one. */
  private read(b: Blow, s: Strength): void {
    const { world: w } = this;
    const { player: p } = w;
    const marked = [...this.marks].map(([id, m]) => ({ e: w.actorById(id), n: m.n })).filter((m) => m.e && length(m.e.x - p.x, m.e.y - p.y) <= b.reach);
    for (const { e, n } of marked) {
      const { x, y } = e!;
      this.marks.delete(e!.id);
      w.events.emit('blowBurst', { x, y, radius: b.width, weapon: w.gear.weapon, kind: 'read', element: s.elements[0] ?? null });
      if (w.gear.strikeFoe(e!, s, x, y, n)) this.landed++;
      for (const o of w.queryTeam(TEAM_ENEMY, x, y, b.width)) if (o !== e && o.alive && w.gear.strikeFoe(o, s, x, y, 1)) this.landed++;
    }
  }

  private circle(b: Blow, s: Strength): void {
    const { world: w } = this;
    const { player: p } = w;
    placementPoint(w, p.x, p.y, Math.cos(this.angle), Math.sin(this.angle), b.ahead, spot);
    const { x, y } = spot;
    w.events.emit('blowBurst', { x, y, radius: b.reach, weapon: w.gear.weapon, kind: 'written', element: s.elements[0] ?? null });
    w.addTimer(b.delay, () => {
      for (const e of this.burst(x, y, b.reach, s, 'circle')) this.mark(e);
    });
  }

  /** Damage to all around a spot at once. */
  private burst(x: number, y: number, radius: number, s: Strength, kind: 'orb' | 'circle' | 'wave'): Actor[] {
    const { world: w } = this;
    w.events.emit('blowBurst', { x, y, radius, weapon: w.gear.weapon, kind, element: s.elements[0] ?? null });
    hitPropsCircle(w, x, y, radius, s.amount, s.elements, x, y);
    const foes = w.queryTeam(TEAM_ENEMY, x, y, radius).filter((e) => e.ai?.state !== 'spawning');
    let hits = 0;
    for (const e of foes) if (w.gear.strikeFoe(e, s, x, y, 1)) hits++;
    if (s.blow.storm) w.gear.strikeStorm(foes, x, y, s.amount);
    if (kind !== 'wave') this.finish(s, hits);
    return foes;
  }

  // ---------------------------------------------------------------- what cuts a blow
  /** A dash begins: what was getting ready is lost, what was over stays part of the sequence. */
  onDash(): void {
    if (this.phase === 'idle') return;
    const kept = this.phase === 'recover' && !this.heavy;
    const next = this.next;
    this.cancel();
    if (!kept) return;
    this.next = next;
    this.comboLeft = S.window + this.world.ps.dashTime;
  }

  /** The hero was hurt: a strong hit breaks what is getting ready, unless the weapon holds its ground. */
  onHurt(amount: number): void {
    const { world: w } = this;
    if ((this.phase !== 'wind' && this.phase !== 'gather') || this.set?.steady || amount < w.player.maxHp * S.breaks) return;
    this.cancel();
    w.ps.strikeCooldown = S.broken;
    w.events.emit('swingBroken', { x: w.player.x, y: w.player.y });
  }

  /** Less damage taken while gathering, with a weapon that holds its ground. */
  guard(): number {
    return this.phase === 'gather' ? 1 - (this.set?.steady ?? 0) : 1;
  }

  cancel(): void {
    this.enter('idle');
    this.blow = null;
    this.next = 0;
    this.comboLeft = 0;
  }

  private drop(set: Moveset | null): void {
    this.cancel();
    this.marks.clear();
    this.set = set;
    this.ahead = 0;
  }
}

/** Whether a foe `dx`, `dy` from the middle of the blow has been met by the time `k` (0..1) of its active part is over. */
export function reached(b: Blow, e: { radius: number }, dx: number, dy: number, angle: number, cos: number, sin: number, k: number): boolean {
  if (b.shape === 'line') {
    const along = dx * cos + dy * sin, side = Math.abs(dy * cos - dx * sin);
    return along >= -e.radius * 0.5 && side <= b.width + e.radius && along - e.radius <= b.reach * k;
  }
  const d = length(dx, dy);
  if (b.side === 0) return b.ahead > 0 || d - e.radius <= b.reach * k;
  // Swept from one side to the other: met when the edge has come as far as the near side of its body.
  const half = (b.arcDeg * Math.PI) / 360, body = Math.atan2(e.radius, Math.max(0.5, d));
  let off = (Math.atan2(dy, dx) - angle) % TURN;
  if (off > Math.PI) off -= TURN;
  else if (off < -Math.PI) off += TURN;
  if (Math.abs(off) > half + body) return false;
  return -b.side * off - body <= -half + 2 * half * k;
}
