import * as THREE from 'three';
import type { ElementId } from '../data/elements';

/**
 * Single-draw-call particle system: a fixed ring buffer of soft additive points with HDR colors
 * (they feed the bloom pass). CPU-simulated without allocations; capacity is the hard VFX budget.
 * Element "shape language" lives in `elementBurst` so every element reads differently in motion.
 */
export interface BurstOptions {
  count: number;
  speed: number;
  life: number;
  size: number;
  /** Positive pulls down, negative makes particles rise. */
  gravity?: number;
  drag?: number;
  /** Upward initial velocity added to every particle. */
  up?: number;
  /** 0 = sphere, 1 = flat ring on the ground plane. */
  flat?: number;
  /** Negative values pull particles toward the origin (implosions). */
  inward?: number;
  spread?: number;
  endSize?: number;
  jitter?: number;
}

const VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;
uniform float uScale;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale;
}`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  float core = exp(-d * 6.0);
  float soft = 1.0 - d;
  gl_FragColor = vec4(vColor * (soft * 0.6 + core * 1.4), vAlpha * soft);
}`;

export class ParticleSystem {
  readonly points: THREE.Points;
  private readonly cap: number;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly startSize: Float32Array;
  private readonly endSize: Float32Array;
  private readonly grav: Float32Array;
  private readonly drag: Float32Array;
  private readonly baseCol: Float32Array;
  private head = 0;
  private readonly material: THREE.ShaderMaterial;
  private readonly geometry: THREE.BufferGeometry;
  private readonly tmp = new THREE.Color();
  /** Global multiplier from quality settings (0.5 on low). */
  density = 1;
  alive = 0;

  constructor(capacity = 6000) {
    this.cap = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.baseCol = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity).fill(1);
    this.startSize = new Float32Array(capacity);
    this.endSize = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.geometry = new THREE.BufferGeometry();
    const attr = (arr: Float32Array, n: number) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', attr(this.pos, 3));
    this.geometry.setAttribute('aColor', attr(this.col, 3));
    this.geometry.setAttribute('aSize', attr(this.size, 1));
    this.geometry.setAttribute('aAlpha', attr(this.alpha, 1));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 40 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }

  /** Pixels per world unit, so sizes are in meters. */
  setScale(pixelsPerMeter: number): void {
    this.material.uniforms.uScale.value = pixelsPerMeter;
  }

  emit(x: number, y: number, h: number, vx: number, vy: number, vh: number, color: number | THREE.Color, life: number, size: number, endSize = 0, gravity = 0, drag = 1.5, intensity = 1): void {
    const i = this.head;
    this.head = (this.head + 1) % this.cap;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = h;
    this.pos[i3 + 2] = y;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vh;
    this.vel[i3 + 2] = vy;
    if (typeof color === 'number') this.tmp.setHex(color);
    else this.tmp.copy(color);
    this.baseCol[i3] = this.tmp.r * intensity;
    this.baseCol[i3 + 1] = this.tmp.g * intensity;
    this.baseCol[i3 + 2] = this.tmp.b * intensity;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.startSize[i] = size;
    this.endSize[i] = endSize;
    this.grav[i] = gravity;
    this.drag[i] = drag;
  }

  burst(x: number, y: number, h: number, color: number, o: BurstOptions, intensity = 2): void {
    const count = Math.max(1, Math.round(o.count * this.density));
    const flat = o.flat ?? 0;
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const z = flat >= 1 ? 0 : (Math.random() * 2 - 1) * (1 - flat);
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      const s = o.speed * (0.4 + Math.random() * 0.6);
      let vx = Math.cos(a) * r * s;
      let vy = Math.sin(a) * r * s;
      let vh = z * s + (o.up ?? 0);
      const j = o.jitter ?? 0;
      const ox = (Math.random() - 0.5) * (o.spread ?? 0);
      const oy = (Math.random() - 0.5) * (o.spread ?? 0);
      if (o.inward) {
        const d = o.inward;
        vx = (-Math.cos(a) * d) + vy * 0.6;
        vy = (-Math.sin(a) * d) - vx * 0.3;
        vh = (Math.random() - 0.3) * 1.5;
      }
      const sx = o.inward ? x + Math.cos(a) * Math.abs(o.inward) * 0.25 : x + ox;
      const sy = o.inward ? y + Math.sin(a) * Math.abs(o.inward) * 0.25 : y + oy;
      this.emit(sx, sy, h + (Math.random() - 0.5) * j, vx, vy, vh, color, o.life * (0.6 + Math.random() * 0.5), o.size * (0.6 + Math.random() * 0.6), o.endSize ?? 0, o.gravity ?? 0, o.drag ?? 1.5, intensity);
    }
  }

  /** Impact burst whose motion identifies the element even in grayscale. */
  elementBurst(element: ElementId | null, color: number, x: number, y: number, h: number, scale = 1): void {
    const s = scale;
    switch (element) {
      case 'fire': this.burst(x, y, h, color, { count: 16 * s, speed: 3.5, life: 0.55, size: 0.32, gravity: -6, up: 1.5, drag: 2.5, endSize: 0.05 }, 2.6); break;
      case 'ice': this.burst(x, y, h, color, { count: 14 * s, speed: 5.5, life: 0.5, size: 0.2, gravity: 14, up: 3, drag: 1, endSize: 0.12 }, 2.2); break;
      case 'lightning': this.burst(x, y, h, color, { count: 18 * s, speed: 11, life: 0.18, size: 0.16, drag: 4, endSize: 0 }, 3.2); break;
      case 'poison': this.burst(x, y, h * 0.5, color, { count: 12 * s, speed: 1.4, life: 0.9, size: 0.3, gravity: -1.6, drag: 2, spread: 0.6, endSize: 0.4 }, 1.7); break;
      case 'arcane': this.burst(x, y, h, color, { count: 22 * s, speed: 4.5, life: 0.45, size: 0.18, flat: 1, drag: 3, endSize: 0.05 }, 2.6); break;
      case 'shadow': this.burst(x, y, h, color, { count: 12 * s, speed: 2.2, life: 0.7, size: 0.38, gravity: 0.5, inward: -3, endSize: 0.1 }, 1.6); break;
      case 'light': this.burst(x, y, h, color, { count: 14 * s, speed: 6, life: 0.4, size: 0.42, flat: 0.6, drag: 5, endSize: 0.7 }, 1.8); break;
      case 'nature': this.burst(x, y, h, color, { count: 12 * s, speed: 3, life: 0.9, size: 0.2, gravity: 2, up: 2.5, drag: 2.5, endSize: 0.16 }, 1.8); break;
      case 'blood': this.burst(x, y, h, color, { count: 14 * s, speed: 5, life: 0.6, size: 0.18, gravity: 16, up: 4, drag: 0.8, endSize: 0.1 }, 2.2); break;
      case 'gravity': this.burst(x, y, h, color, { count: 18 * s, speed: 0, life: 0.5, size: 0.2, inward: 4.5, endSize: 0.02 }, 2.4); break;
      default: this.burst(x, y, h, color, { count: 10 * s, speed: 4, life: 0.35, size: 0.22, drag: 3, endSize: 0.04 }, 2.2); break;
    }
  }

  update(dt: number): void {
    let alive = 0;
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) {
        if (this.alpha[i] !== 0) { this.alpha[i] = 0; this.size[i] = 0; }
        continue;
      }
      alive++;
      this.life[i] -= dt;
      const t = 1 - Math.max(0, this.life[i]) / this.maxLife[i];
      const i3 = i * 3;
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i3] *= k;
      this.vel[i3 + 2] *= k;
      this.vel[i3 + 1] = this.vel[i3 + 1] * k - this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] = Math.max(0.02, this.pos[i3 + 1] + this.vel[i3 + 1] * dt);
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.size[i] = this.startSize[i] + (this.endSize[i] - this.startSize[i]) * t;
      const fade = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      this.alpha[i] = fade;
      this.col[i3] = this.baseCol[i3];
      this.col[i3 + 1] = this.baseCol[i3 + 1];
      this.col[i3 + 2] = this.baseCol[i3 + 2];
    }
    this.alive = alive;
    const g = this.geometry;
    (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
  }

  clear(): void {
    this.life.fill(0);
  }
}
