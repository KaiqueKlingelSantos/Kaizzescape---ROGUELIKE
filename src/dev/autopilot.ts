import { BOSS_RULES } from '../data/balance';
import { pathsOf } from '../data/sigilPaths';
import { hasLineOfSight, touchesStrip } from '../sim/motion';
import { crownGuarded } from '../sim/bossRules';
import { FlowField } from '../sim/flowField';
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
}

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
      // Taken, never worn: it plays every portal with empty hands.
      else if (interactable.gear && interactable.kind === 'gearDrop') world.rooms.takeGear(interactable.id, interactable.gear[0].uid, false);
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
      this.strafe = -this.strafe;
    }
    if (!los || d > 8.5) this.walkTo(e.x, e.y);
    else if (d < 3.2) {
      inp.moveX = -dx / d + (-dy / d) * 0.5 * this.strafe;
      inp.moveY = -dy / d + (dx / d) * 0.5 * this.strafe;
    } else {
      inp.moveX = (-dy / d) * this.strafe;
      inp.moveY = (dx / d) * this.strafe;
    }
    if (d < 2.2 && !spawning && !held) inp.strikePressed = true;
    // Out in the rain, or about to be: into the dry circle.
    const r = w.rain, raining = r.left > 0 || (e.ai?.attack?.kind === 'bloodRain' && e.ai.state === 'windup');
    if (raining && Math.hypot(p.x - r.x, p.y - r.y) > BOSS_RULES.hemora.rain.radius - 0.8) this.walkTo(r.x, r.y);
    this.avoidThreats();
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
    for (const s of w.strikes) {
      if (s.angle !== undefined) {
        // A strip: out by its nearer side.
        if (!touchesStrip(p.x, p.y, p.radius + 0.25, s.x, s.y, s.angle, s.radius, s.width!)) continue;
        const nx = -Math.sin(s.angle), ny = Math.cos(s.angle);
        const side = (p.x - s.x) * nx + (p.y - s.y) * ny >= 0 ? 1 : -1;
        inp.moveX = nx * side;
        inp.moveY = ny * side;
        inp.dashPressed = s.timer < 0.25;
        return;
      }
      if (Math.hypot(s.x - p.x, s.y - p.y) > s.radius + p.radius + 0.3) continue;
      away(s.x, s.y, false, s.timer < 0.3);
      return;
    }
    for (const pr of w.projectiles) {
      if (!pr.active || pr.team !== TEAM_ENEMY) continue;
      const rx = p.x - pr.x;
      const ry = p.y - pr.y;
      const speed2 = pr.vx * pr.vx + pr.vy * pr.vy || 1;
      const t = (rx * pr.vx + ry * pr.vy) / speed2; // time of closest approach
      if (t < 0 || t > 0.35) continue;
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
      if (!page) continue;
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
      if (!patch || Math.max(Math.abs(p.x - patch.x - 0.5), Math.abs(p.y - patch.y - 0.5)) > 4) continue;
      inp.moveX = patch.x + 0.5 + patch.gateX * 5 - p.x;
      inp.moveY = patch.y + 0.5 + patch.gateY * 5 - p.y;
      inp.dashPressed = patch.id > 0 && a.ai!.timer < 0.35;
      return;
    }
    // The candle's turn: through the jet as it comes, against its turn.
    for (const a of w.actors) {
      if (!a.alive || a.ai?.state !== 'active' || a.ai.attack?.kind !== 'vigil') continue;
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
      if (kind === 'wall' || kind === 'channel' || kind === 'vigil') continue;
      const reach = a.ai.attack.kind === 'radial' || a.ai.attack.kind === 'volley' || a.ai.attack.kind === 'lanterns' || a.ai.attack.kind === 'rootHunt' || a.ai.attack.kind === 'hush' || !a.ai.attack.radius ? 0 : a.ai.attack.radius + a.radius + 0.6;
      if (Math.hypot(a.x - p.x, a.y - p.y) > reach) continue;
      away(a.x, a.y, a.ai.attack.kind === 'lunge' || a.ai.attack.kind === 'dive' || a.ai.attack.kind === 'bough' || a.ai.attack.kind === 'bellThrow', a.ai.timer < 0.25);
      return;
    }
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

  /** Rewards in rooms already visited (or the exit portal). Commits to a goal until it is used. */
  private nearestReward(): Interactable | null {
    const w = this.world;
    const p = w.player;
    if (this.goal && !this.goal.used && !this.ignored.has(this.goal.id)) return this.goal;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of w.interactables) {
      if (it.used) continue;
      if (it.kind !== 'sigilChoice' && it.kind !== 'relicChoice' && it.kind !== 'chest' && it.kind !== 'exitPortal' && it.kind !== 'pathKnot') continue;
      if (this.ignored.has(it.id)) continue;
      if (it.kind !== 'exitPortal' && !w.rooms.state[it.room].visited) continue;
      const d = Math.hypot(it.x - p.x, it.y - p.y);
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
    if (moving && Math.hypot(p.x - this.lastX, p.y - this.lastY) < 0.02) this.stuckTimer += dt;
    else this.stuckTimer = 0;
    this.lastX = p.x;
    this.lastY = p.y;
    if (this.stuckTimer > 1.5) {
      this.stuckTimer = 0;
      this.strafe = -this.strafe;
      const mx = this.input.moveX;
      this.input.moveX = -this.input.moveY * this.strafe;
      this.input.moveY = mx * this.strafe;
      this.input.dashPressed = true;
    }
  }
}
