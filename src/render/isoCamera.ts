import * as THREE from 'three';
import { FEEDBACK } from '../data/artDirection';

/**
 * Isometric follow camera (orthographic, fixed yaw/pitch). Provides camera-relative ground axes for
 * movement input, mouse → ground-plane picking, aim look-ahead and trauma-based screen shake.
 * Sim coordinates (x, y) map to Three.js (x, 0, y).
 */
export const ISO = {
  yawDeg: 45,
  pitchDeg: 52,
  distance: 60,
  viewHeight: 18,
  followSharpness: 9,
  lookAhead: 0.18,
  lookAheadMax: 3.2,
  shakeMaxOffset: 0.55,
  shakeMaxRoll: 0.035,
  shakeDecay: 1.6,
  /** Where blows that pile up stop adding: above every single shake of FEEDBACK. Past it, a striped warning on the ground trembles into more than three flashes a second (e2e/flashes.mjs). */
  shakeCeiling: 0.85,
  /** What is left of the shake with "Reduce flashing". */
  calmShake: 0.4,
} as const;

/** The shake the player chose, softened when they asked for fewer flashes: high contrast that trembles is a flash too. */
export function calmShake(shake: number, reduceFlashing: boolean): number {
  return reduceFlashing ? shake * ISO.calmShake : shake;
}

export class IsoCamera {
  readonly camera: THREE.OrthographicCamera;
  /** Ground-plane unit vectors (sim space) for "screen up" and "screen right". */
  readonly forward = { x: 0, y: 0 };
  readonly right = { x: 0, y: 0 };
  focusX = 0;
  focusY = 0;
  zoom = 1;
  shakeScale = 1;
  private trauma = 0;
  private time = 0;
  /** Directional camera kick (sim ground plane, meters) and its spring velocity (art bible §8.2). */
  private kickX = 0;
  private kickY = 0;
  private kickVx = 0;
  private kickVy = 0;
  private readonly offset = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly hit = new THREE.Vector3();
  private aspect = 16 / 9;

  constructor() {
    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
    const yaw = THREE.MathUtils.degToRad(ISO.yawDeg);
    const pitch = THREE.MathUtils.degToRad(ISO.pitchDeg);
    this.offset.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(ISO.distance);
    this.forward.x = -Math.sin(yaw);
    this.forward.y = -Math.cos(yaw);
    this.right.x = Math.cos(yaw);
    this.right.y = -Math.sin(yaw);
  }

  resize(width: number, height: number): void {
    this.aspect = width / Math.max(1, height);
    this.applyProjection();
  }

  private applyProjection(): void {
    const h = ISO.viewHeight / this.zoom / 2;
    const c = this.camera;
    c.left = -h * this.aspect;
    c.right = h * this.aspect;
    c.top = h;
    c.bottom = -h;
    c.updateProjectionMatrix();
  }

  /** Visible width of the ground view in world units (it follows the window aspect). */
  get viewWidth(): number {
    return (ISO.viewHeight / this.zoom) * this.aspect;
  }

  setZoom(z: number): void {
    if (z === this.zoom) return;
    this.zoom = z;
    this.applyProjection();
  }

  /** Snaps the focus (room transitions, run start). */
  snap(x: number, y: number): void {
    this.focusX = x;
    this.focusY = y;
    this.kickX = this.kickY = this.kickVx = this.kickVy = 0;
    this.place(0, 0, 0);
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(ISO.shakeCeiling, this.trauma + amount);
  }

  /**
   * Directional kick of `meters` along (dx, dy) on the ground plane: a critically damped spring launched so
   * its peak displacement is about `meters` (reached in 1/ω ≈ 0.06 s), back at rest in about 0.3 s.
   * Scaled by the shake setting when placed; the offset is clamped to `FEEDBACK.kick.max`.
   */
  kick(dx: number, dy: number, meters: number): void {
    const len = Math.hypot(dx, dy);
    if (len < 1e-6 || meters <= 0) return;
    const omega = Math.sqrt(FEEDBACK.kick.stiffness);
    const v = meters * omega * Math.E; // critically damped: peak = v / (ω e)
    this.kickVx += (dx / len) * v;
    this.kickVy += (dy / len) * v;
  }

  /** Current kick offset after the shake scale (meters, ground plane); for tests and debug. */
  kickOffset(out: { x: number; y: number }): { x: number; y: number } {
    out.x = this.kickX * this.shakeScale;
    out.y = this.kickY * this.shakeScale;
    return out;
  }

  /** Advances the kick spring (fixed sub-steps for stability at low frame rates). */
  private stepKick(dt: number): void {
    const { stiffness: k, damping: c, max } = FEEDBACK.kick;
    let left = Math.min(dt, 0.1);
    while (left > 1e-6) {
      const h = Math.min(left, 1 / 240);
      this.kickVx += (-k * this.kickX - c * this.kickVx) * h;
      this.kickVy += (-k * this.kickY - c * this.kickVy) * h;
      this.kickX += this.kickVx * h;
      this.kickY += this.kickVy * h;
      left -= h;
    }
    const m = Math.hypot(this.kickX, this.kickY);
    if (m > max) {
      this.kickX *= max / m;
      this.kickY *= max / m;
    }
    if (m < 1e-4 && Math.abs(this.kickVx) + Math.abs(this.kickVy) < 1e-3) {
      this.kickX = this.kickY = this.kickVx = this.kickVy = 0;
    }
  }

  /** Smoothly follows a point with a look-ahead toward the aim point (frame-rate independent). */
  update(dt: number, targetX: number, targetY: number, aimX: number, aimY: number, lookAhead = 1): void {
    this.time += dt;
    let lx = (aimX - targetX) * ISO.lookAhead;
    let ly = (aimY - targetY) * ISO.lookAhead;
    const ll = Math.hypot(lx, ly);
    if (ll > ISO.lookAheadMax) {
      lx = (lx / ll) * ISO.lookAheadMax;
      ly = (ly / ll) * ISO.lookAheadMax;
    }
    lx *= lookAhead;
    ly *= lookAhead;
    const k = 1 - Math.exp(-ISO.followSharpness * dt);
    this.focusX += (targetX + lx - this.focusX) * k;
    this.focusY += (targetY + ly - this.focusY) * k;
    const shake = this.trauma * this.trauma * this.shakeScale;
    this.trauma = Math.max(0, this.trauma - ISO.shakeDecay * dt);
    // Smooth pseudo-noise (sum of sines) rather than white noise: reads as impact, not jitter.
    const t = this.time * 38;
    const sx = (Math.sin(t * 1.13) + Math.sin(t * 2.71 + 1.7) * 0.5) * shake * ISO.shakeMaxOffset;
    const sy = (Math.sin(t * 1.37 + 4.1) + Math.sin(t * 2.29 + 0.3) * 0.5) * shake * ISO.shakeMaxOffset;
    const roll = Math.sin(t * 0.91 + 2.2) * shake * ISO.shakeMaxRoll;
    this.stepKick(dt);
    this.place(sx, sy, roll);
  }

  private place(sx: number, sy: number, roll: number): void {
    const c = this.camera;
    const fx = this.focusX + this.right.x * sx + this.forward.x * sy + this.kickX * this.shakeScale;
    const fy = this.focusY + this.right.y * sx + this.forward.y * sy + this.kickY * this.shakeScale;
    c.position.set(fx + this.offset.x, this.offset.y, fy + this.offset.z);
    c.up.set(0, 1, 0);
    c.lookAt(fx, 0, fy);
    if (roll !== 0) c.rotateZ(roll);
    c.updateMatrixWorld();
  }

  /** Converts normalized device coordinates to a point on the ground plane (sim space). */
  groundFromNdc(nx: number, ny: number, out: { x: number; y: number }, height = 0): boolean {
    this.ndc.set(nx, ny);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.plane.constant = -height;
    if (!this.raycaster.ray.intersectPlane(this.plane, this.hit)) return false;
    out.x = this.hit.x;
    out.y = this.hit.z;
    return true;
  }

  /** Projects a sim-space point (at a height) to CSS pixels. Returns false when off screen. */
  toScreen(x: number, y: number, h: number, width: number, height: number, out: { x: number; y: number }): boolean {
    this.hit.set(x, h, y).project(this.camera);
    out.x = (this.hit.x * 0.5 + 0.5) * width;
    out.y = (-this.hit.y * 0.5 + 0.5) * height;
    return this.hit.x > -1.1 && this.hit.x < 1.1 && this.hit.y > -1.1 && this.hit.y < 1.1;
  }
}
