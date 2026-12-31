import { RARITIES } from '../data/sigils';
import { getGear } from '../data/gear';
import type { GearItem } from '../sim/gearItems';
import { BOSS_RULES } from '../data/balance';
import { pathsOf } from '../data/sigilPaths';
import { hasLineOfSight, touchesStrip } from '../sim/motion';
import { echoWeapon } from '../sim/habits';
import { inRootPatch, inRingGap } from '../sim/arena';
import { crownGuarded } from '../sim/bossRules';
import { FlowField } from '../sim/flowField';
import { Tile } from '../world/tilemap';
import { TEAM_ENEMY, type Actor, type Interactable } from '../sim/types';
import { EMPTY_INPUT, type SimInput, type World } from '../sim/world';

/**
 * Deterministic autopilot that plays the real simulation through the same SimInput a human produces.
 * Used by headless integration/soak tests and the performance benchmark — never by the shipped game loop.
 * It navigates the critical path, fights (kites, strikes, dodges telegraphs), takes rewards, weaves new
 * sigils into empty Loom slots and finally walks through the exit portal.
 */
export interface AutopilotOptions {
  /** Keeps the player invulnerable (flow tests that must reach the boss). */
  godMode?: boolean;
  /** Fights with what is in its hand: stays where the weapon's blows land and strikes between casts (equipment report). */
  armed?: boolean;
  /**
   * Plays with a person's sense: keeps off harmful ground, meets ring waves at a gap or with a dash, and does not pay for
   * spells with its last health; it also turns into side rooms, wears what it finds and spends its gold. For balance reports; without it the robot is the one every older number was taken with.
   */
  wary?: boolean;
  /** Share of threats (0 to 1) it fails to answer, always the same ones for the same seed: a person's mistakes. */
  slips?: number;
  /** Goes round its foe always the same way, as many people do, instead of turning about every 1.3 s. */
  circles?: boolean;
}

/** Turns tried, in order, to walk around harmful ground (radians). */
const DETOURS = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI];

const rank = (g: GearItem) => RARITIES.indexOf(g.rarity);

export class Autopilot {
  readonly input: SimInput = { ...EMPTY_INPUT };
  private readonly nav: FlowField;
  private readonly step = { x: 0, y: 0 };
  private pendingChoice: Interactable | null = null;
  private goal: Interactable | null = null;
  /** Knots with nothing to offer. */
  private readonly ignored = new Set<number>();
  private stuckTimer = 0;
  private lastX = 0;
  private lastY = 0;
  private strafe = 1;
  private strafeTimer = 0;
  private tickCount = 0;
  private readonly drawn = new Map<number, { n: number; state: string }>();

  constructor(private readonly world: World, private readonly opts: AutopilotOptions = {}) {
    this.nav = new FlowField(world.map);
    world.events.on('doorsChanged', () => this.nav.invalidate());
    world.events.on('secretRevealed', () => this.nav.invalidate());
    world.events.on('arenaChanged', () => this.nav.invalidate());
    world.events.on('interact', ({ interactable }) => {
      if (interactable.kind === 'pathKnot') {
        const [sigil] = world.run.pathOptions();
        if (sigil) world.rooms.choosePath(interactable.id, pathsOf(sigil)[0].id);
        else this.ignored.add(interactable.id);
      } else if (interactable.kind === 'sigilChoice' || interactable.kind === 'relicChoice') this.pendingChoice = interactable;
      // Taken, never worn: it plays every portal with empty hands (unless `wary`).
      else if (interactable.gear && interactable.kind === 'gearDrop') {
        const best = this.opts.wary ? interactable.gear.reduce((a, b) => (rank(b) > rank(a) ? b : a)) : interactable.gear[0];
        world.rooms.takeGear(interactable.id, best.uid, this.better(best));
      } else if (interactable.gear && interactable.kind === 'shopGear' && this.opts.wary) world.rooms.buyGear(interactable.id, true);
    });
    this.weaveBag();
  }

  /** Produces the input for the next fixed tick. */
  next(dt: number): SimInput {
    const w = this.world;
    const p = w.player;
    const inp = this.input;
    this.tickCount++;
    inp.moveX = 0;
    inp.moveY = 0;
    inp.castHeld = false;
    inp.dashPressed = false;
    inp.strikePressed = inp.strikeHeld = false;
    inp.interactPressed = false;
    if (!p.alive || w.victory) return inp;
    if (this.opts.godMode) p.invuln = Math.max(p.invuln, 0.5);
    if (this.pendingChoice) {
      const it = this.pendingChoice;
      this.pendingChoice = null;
      if (!it.used && it.choices.length) w.rooms.choose(it.id, it.choices[0]);
      this.weaveBag();
    }

    const enemy = this.pickEnemy();
    if (enemy) this.fight(enemy, dt);
    else this.explore();
    this.unstick(dt);
    return inp;
  }

  /** Places bag sigils into empty Loom slots, exercising the compiler with new combinations. */
  private weaveBag(): void {
    const run = this.world.run;
    for (let slot = 0; slot < run.loom.length && run.bag.length > 0; slot++) {
      if (run.loom[slot] === null) run.placeInSlot(0, slot);
    }
  }

  private pickEnemy(): Actor | null {
    const w = this.world;
    const p = w.player;
    let best: Actor | null = null;
    let bestD = Infinity;
    for (const a of w.actors) {
      if (!a.alive || a.team !== TEAM_ENEMY) continue;
      if (a.roomIndex !== w.rooms.current && Math.hypot(a.x - p.x, a.y - p.y) > 10) continue;
      // A dormant (snuffed) Wax Twin or open Mantle, or a guarded Crown, is immune: go for its partner instead.
      const d = Math.hypot(a.x - p.x, a.y - p.y) + (a.ai?.state === 'dormant' || crownGuarded(w, a) ? 1000 : 0);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  private fight(e: Actor, dt: number): void {
    const w = this.world;
    const p = w.player;
    const inp = this.input;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    inp.aimX = e.x;
    inp.aimY = e.y;
    const los = hasLineOfSight(w.map, p.x, p.y, e.x, e.y);
    const spawning = e.ai?.state === 'spawning';
    const held = e.ai?.attack?.kind === 'guard' && (e.ai.state === 'active' || (e.ai.state === 'windup' && e.ai.timer < 0.35));
    inp.castHeld = los && !spawning && !held;
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeTimer = 1.3;
      if (!this.opts.circles) this.strafe = -this.strafe;
    }
    // A blade wants its foe in reach, a shot or a rune only in sight.
    const blow = this.opts.armed ? w.run.moves?.combo[0] : undefined;
    const reach = blow ? (blow.shape === 'shot' || blow.shape === 'circle' ? 6 : blow.reach + e.radius) : 0;
    if (!los || d > 8.5 || (blow && d > reach * 0.85)) this.walkTo(e.x, e.y);
    else if (d < (blow ? reach * 0.5 : 3.2)) {
      inp.moveX = -dx / d + (-dy / d) * 0.5 * this.strafe;
      inp.moveY = -dy / d + (dx / d) * 0.5 * this.strafe;
    } else {
      inp.moveX = (-dy / d) * this.strafe;
      inp.moveY = (dx / d) * this.strafe;
    }
    if (d < Math.max(2.2, reach) && !spawning && !held) inp.strikePressed = true;
    // Out in the rain, or about to be: into the dry circle.
    const r = w.rain, raining = r.left > 0 || (e.ai?.attack?.kind === 'bloodRain' && e.ai.state === 'windup');
    if (raining && !this.misses(e) && Math.hypot(p.x - r.x, p.y - r.y) > BOSS_RULES.hemora.rain.radius - 0.8) this.walkTo(r.x, r.y);
    this.avoidThreats();
    if (this.opts.wary) this.mind();
  }

  /** Whether this threat goes unanswered (`opts.slips`). */
  private slips(key: number): boolean {
    const share = this.opts.slips ?? 0;
    if (share <= 0) return false;
    let h = Math.imul(key | 0, 0x9e3779b1) ^ (this.world.run.seed | 0);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296 < share;
  }

  /** Whether the attack this creature is on goes unanswered: one draw per attack, kept from its warning to its end. */
  private misses(a: Actor): boolean {
    return (this.opts.slips ?? 0) > 0 && this.slips(a.id * 7919 + (this.drawn.get(a.id)?.n ?? 0));
  }

  /** Counts the attacks of each creature. */
  private count(): void {
    for (const a of this.world.actors) {
      const state = a.ai?.state;
      if (!state || a.team !== TEAM_ENEMY) continue;
      let d = this.drawn.get(a.id);
      if (!d) this.drawn.set(a.id, d = { n: 0, state });
      if (state === 'windup' && d.state !== 'windup') d.n++;
      d.state = state;
    }
  }

  private harmful(x: number, y: number): boolean {
    const { map } = this.world;
    return map.get(Math.floor(x), Math.floor(y)) === Tile.Hazard || inRootPatch(this.world, x, y);
  }

  /** What a person watches besides the attacks: the waves on the floor, the floor itself and their own blood. */
  private mind(): void {
    const w = this.world;
    const p = w.player;
    const inp = this.input;
    if (w.run.character.trait.kind === 'bloodPrice' && p.hp < p.maxHp * 0.5) {
      const cast = w.run.compiled.casts[w.ps.castIndex] ?? w.run.compiled.casts[0];
      if (cast && w.ps.mana < cast.mana * w.stats.manaCostMul) inp.castHeld = false;
    }
    for (const wave of w.waves) {
      if (wave.hit || this.slips(wave.id)) continue;
      const dx = p.x - wave.x, dy = p.y - wave.y, d = Math.hypot(dx, dy) || 1;
      const eta = (d - wave.radius - wave.width / 2 - p.radius) / wave.speed;
      const at = Math.atan2(dy, dx);
      if (eta < -0.05 || eta > 0.8 || inRingGap(wave, at)) continue;
      // Along the ring toward its nearest gap; through it when it is here.
      let turn = Math.PI;
      for (const g of wave.gapAngles) {
        const off = Math.atan2(Math.sin(g - at), Math.cos(g - at));
        if (Math.abs(off) < Math.abs(turn)) turn = off;
      }
      if (eta < 0.1 && w.ps.dashCharges > 0) {
        inp.moveX = -dx / d;
        inp.moveY = -dy / d;
        inp.dashPressed = true;
      } else {
        inp.moveX = (-dy / d) * Math.sign(turn);
        inp.moveY = (dx / d) * Math.sign(turn);
      }
      break;
    }
    if (inp.dashPressed) return;
    const len = Math.hypot(inp.moveX, inp.moveY);
    const inIt = this.harmful(p.x, p.y);
    if (len < 0.1 && !inIt) return;
    if (inIt) {
      // Out by the shortest way.
      for (let r = 0.75; r < 9; r += 0.5) for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
        if (this.harmful(x, y) || !w.map.isWalkableTile(w.map.get(Math.floor(x), Math.floor(y)))) continue;
        inp.moveX = Math.cos(a);
        inp.moveY = Math.sin(a);
        return;
      }
      return;
    }
    const a0 = Math.atan2(inp.moveY, inp.moveX);
    for (const t of DETOURS) {
      const c = Math.cos(a0 + t), s = Math.sin(a0 + t);
      if (this.harmful(p.x + c * 0.7, p.y + s * 0.7) || this.harmful(p.x + c * 1.4, p.y + s * 1.4)) continue;
      inp.moveX = c * len;
      inp.moveY = s * len;
      return;
    }
    inp.moveX = inp.moveY = 0;
  }

  /** Threat response in priority order: ground strikes, incoming projectiles, melee windups. */
  private avoidThreats(): void {
    const w = this.world;
    const p = w.player;
    const inp = this.input;
    const away = (fx: number, fy: number, perpendicular: boolean, dash: boolean) => {
      const ax = p.x - fx;
      const ay = p.y - fy;
      const ad = Math.hypot(ax, ay) || 1;
      inp.moveX = perpendicular ? (-ay / ad) * this.strafe + (ax / ad) * 0.3 : ax / ad;
      inp.moveY = perpendicular ? (ax / ad) * this.strafe + (ay / ad) * 0.3 : ay / ad;
      if (dash) inp.dashPressed = true;
    };
    if (this.opts.slips) this.count();
    if (this.obey()) return;
    for (const s of w.strikes) {
      if (s.angle !== undefined) {
        if (this.slips(s.id)) continue;
        // A strip: out by its nearer side.
        if (!touchesStrip(p.x, p.y, p.radius + 0.25, s.x, s.y, s.angle, s.radius, s.width!)) continue;
        const nx = -Math.sin(s.angle), ny = Math.cos(s.angle);
        const side = (p.x - s.x) * nx + (p.y - s.y) * ny >= 0 ? 1 : -1;
        inp.moveX = nx * side;
        inp.moveY = ny * side;
        inp.dashPressed = s.timer < 0.25;
        return;
      }
      if (Math.hypot(s.x - p.x, s.y - p.y) > s.radius + p.radius + 0.3 || this.slips(s.id)) continue;
      away(s.x, s.y, false, s.timer < 0.3);
      return;
    }
    for (const pr of w.projectiles) {
      if (!pr.active || pr.team !== TEAM_ENEMY) continue;
      const rx = p.x - pr.x;
      const ry = p.y - pr.y;
      const speed2 = pr.vx * pr.vx + pr.vy * pr.vy || 1;
      const t = (rx * pr.vx + ry * pr.vy) / speed2; // time of closest approach
      if (t < 0 || t > 0.35 || this.slips(pr.id)) continue;
      const cx = pr.x + pr.vx * t - p.x;
      const cy = pr.y + pr.vy * t - p.y;
      if (Math.hypot(cx, cy) > pr.radius + p.radius + 0.25) continue;
      inp.moveX = -pr.vy * this.strafe;
      inp.moveY = pr.vx * this.strafe;
      inp.dashPressed = t < 0.2;
      return;
    }
    // The Archivist's page: into the nearest hole, or through the paper if it is already here.
    for (const a of w.actors) {
      const page = a.alive ? a.rule?.page : null;
      if (!page || this.misses(a)) continue;
      const along = page.axis === 'x', ahead = ((along ? p.x : p.y) - page.pos) * page.dir;
      if (ahead < -0.8) continue;
      const side = along ? p.y : p.x, hole = page.gaps.reduce((b, g) => (Math.abs(g - side) < Math.abs(b - side) ? g : b)), off = hole - side;
      if (Math.abs(off) < 0.9) { if (along) inp.moveY = 0; else inp.moveX = 0; return; }
      const through = ahead < 1.6 && page.warn <= 0;
      inp.moveX = along ? (through ? -page.dir : 0) : Math.sign(off);
      inp.moveY = along ? Math.sign(off) : through ? -page.dir : 0;
      inp.dashPressed = through;
      return;
    }
    // The Unraveler's patch: out by the corner still sewn on, or over the cut when the ground is about to go.
    for (const a of w.actors) {
      const patch = a.alive ? a.rule?.patch : null;
      if (!patch || this.misses(a) || Math.max(Math.abs(p.x - patch.x - 0.5), Math.abs(p.y - patch.y - 0.5)) > 4) continue;
      inp.moveX = patch.x + 0.5 + patch.gateX * 5 - p.x;
      inp.moveY = patch.y + 0.5 + patch.gateY * 5 - p.y;
      inp.dashPressed = patch.id > 0 && a.ai!.timer < 0.35;
      return;
    }
    // The candle's turn: through the jet as it comes, against its turn.
    for (const a of w.actors) {
      if (!a.alive || a.ai?.state !== 'active' || a.ai.attack?.kind !== 'vigil' || this.misses(a)) continue;
      const rel = Math.atan2(p.y - a.y, p.x - a.x) - a.ai.emitAngle, ahead = Math.atan2(Math.sin(rel), Math.cos(rel)) * a.ai.sweep;
      if (ahead < -0.1 || ahead > 0.45) continue;
      const d = Math.hypot(p.x - a.x, p.y - a.y) || 1;
      inp.moveX = ((p.y - a.y) / d) * a.ai.sweep;
      inp.moveY = (-(p.x - a.x) / d) * a.ai.sweep;
      inp.dashPressed = ahead < 0.3;
      return;
    }
    for (const a of w.actors) {
      if (!a.alive || a.team !== TEAM_ENEMY || a.ai?.state !== 'windup' || !a.ai.attack) continue;
      const { kind } = a.ai.attack;
      if (this.slips(a.id * 4099 + Math.round((w.time + a.ai.timer) * 10))) continue;
      if (kind === 'surge') {
        if (Math.hypot(a.ai.aimX - p.x, a.ai.aimY - p.y) > a.ai.attack.radius + p.radius + 0.3) continue;
        away(a.ai.aimX, a.ai.aimY, false, a.ai.timer < 0.1);
        return;
      }
      if (kind === 'stitch') {
        const s = a.rule!.sewn.find((x) => touchesStrip(p.x, p.y, p.radius + 0.3, x.x, x.y, x.angle, x.length, 2 * BOSS_RULES.unraveler.stitch.reach));
        if (!s) continue;
        const nx = -Math.sin(s.angle), ny = Math.cos(s.angle), side = (p.x - s.x) * nx + (p.y - s.y) * ny >= 0 ? 1 : -1;
        inp.moveX = nx * side;
        inp.moveY = ny * side;
        inp.dashPressed = a.ai.timer < 0.25;
        return;
      }
      if (kind === 'correction') {
        const l = a.rule!.line;
        if (!touchesStrip(p.x, p.y, p.radius + 0.25, l.x, l.y, l.angle, l.length, a.ai.attack.width!)) continue;
        const nx = -Math.sin(l.angle), ny = Math.cos(l.angle), side = (p.x - l.x) * nx + (p.y - l.y) * ny >= 0 ? 1 : -1;
        inp.moveX = nx * side;
        inp.moveY = ny * side;
        inp.dashPressed = a.ai.timer < 0.2;
        return;
      }
      if (kind === 'steps') {
        // Off the way it is about to run: straight across the stretch underfoot.
        const s = a.rule?.echo?.steps;
        for (let i = 2; s && i < s.path.length; i += 2) {
          const x = s.path[i - 2], y = s.path[i - 1], angle = Math.atan2(s.path[i + 1] - y, s.path[i] - x);
          if (!touchesStrip(p.x, p.y, p.radius + 0.3, x, y, angle, Math.hypot(s.path[i] - x, s.path[i + 1] - y), a.radius * 2)) continue;
          const nx = -Math.sin(angle), ny = Math.cos(angle), side = (p.x - x) * nx + (p.y - y) * ny >= 0 ? 1 : -1;
          inp.moveX = nx * side;
          inp.moveY = ny * side;
          inp.dashPressed = a.ai.timer < 0.2;
          return;
        }
        continue;
      }
      if (kind === 'weapon') {
        const b = echoWeapon(w), from = a.rule?.echo?.lunge ?? a, x = b.shape === 'circle' ? a.ai.aimX : from.x, y = b.shape === 'circle' ? a.ai.aimY : from.y;
        if (Math.hypot(x - p.x, y - p.y) > b.reach + p.radius + 0.3) continue;
        away(x, y, b.shape === 'line', a.ai.timer < 0.25);
        return;
      }
      if (kind === 'wall' || kind === 'channel' || kind === 'vigil') continue;
      const reach = a.ai.attack.kind === 'radial' || a.ai.attack.kind === 'volley' || a.ai.attack.kind === 'lanterns' || a.ai.attack.kind === 'rootHunt' || a.ai.attack.kind === 'hush' || !a.ai.attack.radius ? 0 : a.ai.attack.radius + a.radius + 0.6;
      if (Math.hypot(a.x - p.x, a.y - p.y) > reach) continue;
      away(a.x, a.y, a.ai.attack.kind === 'lunge' || a.ai.attack.kind === 'dive' || a.ai.attack.kind === 'bough' || a.ai.attack.kind === 'bellThrow', a.ai.timer < 0.25);
      return;
    }
  }

  /** The Hollow Sovereign: out of the robe, to the place the order names, clear of the hand and of the robe's run. */
  private obey(): boolean {
    const w = this.world, p = w.player, inp = this.input, h = w.heart, S = BOSS_RULES.sovereign;
    if (h.worn > 0) { inp.dashPressed = this.tickCount % 12 === 0; return true; }
    const o = h.order, crown = o || h.hand ? w.actorById(h.ownerId) ?? w.actors.find((a) => a.alive && a.ai?.attack?.kind === 'order') : null, left = crown?.ai?.timer ?? 1;
    const go = (x: number, y: number, dash: boolean): true => {
      const d = Math.hypot(x - p.x, y - p.y) || 1;
      inp.moveX = (x - p.x) / d;
      inp.moveY = (y - p.y) / d;
      inp.dashPressed = dash;
      return true;
    };
    const lost = !!crown && this.misses(crown);
    if (o && !lost) {
      const d = Math.hypot(p.x - o.x, p.y - o.y), wrong = o.word === 'go' ? o.radius + 0.4 - d : d - o.radius + 0.5;
      if (wrong > 0) return o.word === 'go' ? go(2 * p.x - o.x + 1e-3, 2 * p.y - o.y, left < 0.2) : go(o.x, o.y, left < 0.2);
    }
    if (h.hand && !lost && Math.hypot(p.x - h.hand.x, p.y - h.hand.y) < S.hand.palm + S.hand.length + 0.6) {
      const x = h.hand.x - Math.cos(h.hand.angle) * 3, y = h.hand.y - Math.sin(h.hand.angle) * 3;
      if (Math.hypot(p.x - x, p.y - y) > 0.6) return go(x, y, left < 0.2);
    }
    for (const a of w.actors) {
      if (!a.alive || a.ai?.attack?.kind !== 'fitting' || (a.ai.state !== 'windup' && a.ai.state !== 'active') || this.misses(a)) continue;
      const angle = Math.atan2(a.ai.dirY, a.ai.dirX);
      if (!touchesStrip(p.x, p.y, p.radius + 0.4, a.x, a.y, angle, a.ai.reach + a.radius, a.radius * 2.2)) continue;
      const nx = -a.ai.dirY, ny = a.ai.dirX, side = (p.x - a.x) * nx + (p.y - a.y) * ny >= 0 ? 1 : -1;
      return go(p.x + nx * side, p.y + ny * side, a.ai.state === 'active');
    }
    return false;
  }

  private explore(): void {
    const w = this.world;
    const p = w.player;
    const inp = this.input;
    const reward = this.nearestReward();
    if (reward) {
      if (Math.hypot(reward.x - p.x, reward.y - p.y) < 1.2) inp.interactPressed = this.tickCount % 2 === 0;
      this.walkTo(reward.x, reward.y);
      return;
    }
    const room = this.targetRoom();
    if (room) this.walkTo(room.cx + 0.5, room.cy + 0.5);
  }

  /** Whether a piece found is worth more than what is worn in its place. */
  private better(g: GearItem): boolean {
    const worn = this.world.run.worn[getGear(g.def).slot];
    return !!this.opts.wary && (!worn || rank(g) > rank(worn));
  }

  /** What a `wary` robot buys, dearest need first: a mending when hurt, a relic, a better piece, a sigil for an empty peg. */
  private wants(it: Interactable): boolean {
    const { run, player: p } = this.world;
    if (!this.opts.wary || run.gold < it.price) return false;
    if (it.kind === 'shopHeal') return p.hp < p.maxHp * 0.6;
    if (it.kind === 'shopRelic') return !!it.itemId && !run.relics.includes(it.itemId);
    if (it.kind === 'shopGear') return this.better(it.gear![0]);
    return it.kind === 'shopSigil' && run.loom.includes(null);
  }

  /** Rewards in rooms already visited (or the exit portal). Commits to a goal until it is used. */
  private nearestReward(): Interactable | null {
    const w = this.world;
    const p = w.player;
    if (this.goal && !this.goal.used && !this.ignored.has(this.goal.id) && (!this.goal.kind.startsWith('shop') || this.wants(this.goal))) return this.goal;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of w.interactables) {
      if (it.used) continue;
      if (it.kind !== 'sigilChoice' && it.kind !== 'relicChoice' && it.kind !== 'chest' && it.kind !== 'exitPortal' && it.kind !== 'pathKnot' && !(this.opts.wary && it.kind === 'gearDrop') && !this.wants(it)) continue;
      if (this.ignored.has(it.id)) continue;
      if (it.kind !== 'exitPortal' && !w.rooms.state[it.room].visited) continue;
      // Whoever plays with sense leaves last.
      const d = Math.hypot(it.x - p.x, it.y - p.y) + (this.opts.wary && it.kind === 'exitPortal' ? 1000 : 0);
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    this.goal = best;
    return best;
  }

  private targetRoom() {
    const w = this.world;
    if (this.opts.wary) {
      const { state } = w.rooms;
      const side = w.floor.rooms.find((r) => (r.type === 'shop' || r.type === 'treasure' || r.type === 'elite') && !state[r.index].visited
        && r.doors.some((d) => !d.secret && state[d.toRoom].visited && state[d.toRoom].phase === 'cleared'));
      if (side) return side;
    }
    const rooms = w.floor.rooms.filter((r) => r.onCriticalPath).sort((a, b) => a.depth - b.depth);
    return rooms.find((r) => w.rooms.state[r.index].phase !== 'cleared') ?? w.floor.rooms[w.floor.bossRoom];
  }

  private walkTo(x: number, y: number): void {
    const p = this.world.player;
    this.nav.update(x, y);
    if (this.nav.direction(p.x, p.y, this.step)) {
      this.input.moveX = this.step.x;
      this.input.moveY = this.step.y;
    } else {
      const dx = x - p.x;
      const dy = y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      this.input.moveX = dx / d;
      this.input.moveY = dy / d;
    }
  }

  private unstick(dt: number): void {
    const p = this.world.player;
    const moving = Math.hypot(this.input.moveX, this.input.moveY) > 0.1;
    // Measured from where it began to push: an object pushes back, so it can jitter for good without getting anywhere.
    if (moving && Math.hypot(p.x - this.lastX, p.y - this.lastY) < 0.4) this.stuckTimer += dt;
    else {
      this.stuckTimer = 0;
      this.lastX = p.x;
      this.lastY = p.y;
    }
    if (this.stuckTimer > 1.5) {
      this.stuckTimer = 0;
      this.strafe = -this.strafe;
      // First straight on, which breaks an object in the way; then to a side.
      this.input.dashPressed = true;
      if (this.strafe > 0) return;
      const mx = this.input.moveX;
      this.input.moveX = -this.input.moveY * this.strafe;
      this.input.moveY = mx * this.strafe;
    }
  }
}
