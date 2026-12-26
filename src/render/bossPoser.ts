import type { BossPose, BossPoses } from '../data/bossPresence';
import type { AttackKind } from '../data/enemies';

/** What the body is doing: the simulation's state, which attack, and how far into its warning and its recovery (0–1). */
export interface ActInput { state: string; kind: AttackKind | null; wind: number; back: number; phase: number }

const N = 10;
/** Longest step of the springs (s): the same blow at any frame rate. */
const STEP = 1 / 240;
/** The pull back is over at this share of the warning; the rest of it, the body holds. */
const DRAWN = 0.78;
/** The blow is held for this share of the recovery, and let go of by the second. */
const HELD = 0.22, GONE = 0.8;
/** A new phase first bends it (s), then it rises. */
const HURT_TIME = 0.42;
const HURT: BossPose = { lean: 0.26, y: -0.08, L: [0.25, 0, 0.05], R: [0.25, 0, -0.05] };
/** It roars as it stands there: how far its body shakes (rad), how fast (rad/s) and for how long (s). */
const ROAR = 0.03, ROAR_RATE = 34, ROAR_TIME = 1.3;
/** Stiffness and damping of each way of moving (1/s², 1/s). */
const DRAW = [420, 34], STRIKE = [2200, 74], SETTLE = [70, 13], RISE = [110, 17], FALL = [46, 10], WALK = [60, 13];

const smooth = (k: number): number => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

/** How far gone a dying boss is at `k` (0–1) of its ending: whole while it goes down (`hold`), then it dissolves. */
export const deathFade = (k: number, hold: number): number => Math.min(1, Math.max(0, (k - hold) / (1 - hold)));

function add(p: BossPose, k: number, out: Float64Array): void {
  out[0] += (p.lean ?? 0) * k;
  out[1] += (p.side ?? 0) * k;
  out[2] += (p.twist ?? 0) * k;
  out[3] += (p.y ?? 0) * k;
  for (let i = 0; i < 3; i++) {
    if (p.L) out[4 + i] += p.L[i] * k;
    if (p.R) out[7 + i] += p.R[i] * k;
  }
}

/** A boss's whole body in its blows (docs/character-movement/BOSS_PRESENCE.md): sprung numbers that chase a pose. */
export class BossPoser {
  /** Lean, side, twist, height, then the turns of the −x arm and of the +x arm. */
  readonly at = new Float64Array(N);
  /** The body's shake while it roars (rad). */
  shake = 0;
  private readonly speed = new Float64Array(N);
  private readonly want = new Float64Array(N);
  private since = 0;
  private last = '';

  constructor(private readonly p: BossPoses) {
    add(p.stance[0], 1, this.at);
  }

  step(dt: number, a: ActInput): void {
    const { p, want } = this, act = a.kind ? p.acts[a.kind] : undefined;
    if (a.state !== this.last) {
      // It comes out of its portal already drawn up.
      if (this.last === '' && a.state === 'spawning') add(p.rise, 1, this.at);
      this.last = a.state;
      this.since = 0;
    }
    want.fill(0);
    add(p.stance[Math.min(2, Math.max(0, a.phase - 1))], 1, want);
    let how = WALK;
    switch (a.state) {
      case 'windup': if (act) add(act[0], smooth(a.wind / DRAWN), want); how = DRAW; break;
      case 'active': if (act) add(act[1], 1, want); how = STRIKE; break;
      case 'recover': if (act) add(act[1], 1 - smooth((a.back - HELD) / (GONE - HELD)), want); how = a.back < HELD ? STRIKE : SETTLE; break;
      case 'transition':
        add(this.since < HURT_TIME ? HURT : p.rise, 1, want);
        how = this.since < HURT_TIME ? DRAW : RISE;
        break;
      case 'spawning': add(p.rise, 1, want); break;
      case 'dormant': case 'dead': add(p.down, 1, want); how = FALL; break;
      default: break;
    }
    this.since += dt;
    const t = this.since - HURT_TIME;
    this.shake = a.state === 'transition' && t > 0 ? Math.sin(t * ROAR_RATE) * ROAR * Math.max(0, 1 - t / ROAR_TIME) : 0;
    const [stiff, damping] = how, { at, speed } = this;
    for (let left = dt; left > 1e-7; left -= STEP) {
      const h = Math.min(left, STEP);
      for (let i = 0; i < N; i++) {
        speed[i] += ((want[i] - at[i]) * stiff - speed[i] * damping) * h;
        at[i] += speed[i] * h;
      }
    }
  }
}
