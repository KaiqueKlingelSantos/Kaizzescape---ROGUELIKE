import * as THREE from 'three';

/**
 * Single-draw-call particle system: a fixed buffer of points with HDR colors (they feed the bloom pass): soft
 * dots of light, needles, facets, and smoke, the one that covers instead of adding. CPU-simulated without allocations; capacity is the hard VFX budget. Live particles are kept
 * packed at the front of the buffer (a dead one is replaced by the last live one), so the draw range and the
 * GPU upload cover only the live particles (KZS-026). When the buffer is full, new particles overwrite slots
 * round-robin. Element layers (cast, trail, impact, residue) and reaction shapes are composed by
 * `render/spellVfx.ts`.
 */
/** What a particle looks like: a soft dot, a needle along its flight, a turning facet, or a puff that covers what is behind it. */
export const SHAPE = { dot: 0, needle: 1, shard: 2, smoke: 3 } as const;

export interface RingOptions {
  out: number;
  up: number;
  life: number;
  size: number;
  endSize?: number;
  gravity?: number;
  drag?: number;
  tangent?: number;
}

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
  /** One of SHAPE; a soft dot when left out. */
  shape?: number;
}

const VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute float aShape;       // the shape, and in the fraction what makes this one differ from the next
attribute vec3 aColor;
attribute vec3 aVel;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying vec2 vTurn;
flat varying int vShape;
uniform float uScale;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vShape = int(aShape);
  vSeed = fract(aShape);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale;
  vTurn = vec2(1.0, 0.0);
  if (vShape == 1) {
    vec2 f = (modelViewMatrix * vec4(aVel, 0.0)).xy;
    float l = length(f);
    if (l > 0.001) vTurn = f / l;
  } else if (vShape > 1) {
    float a = vSeed * 6.2831853 + (vShape == 2 ? aAlpha * 9.0 : aAlpha * 1.2);
    vTurn = vec2(cos(a), sin(a));
  }
}`;

/** Premultiplied: what is written in the alpha covers the picture behind. Only smoke covers; the rest is light, as before. */
const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying vec2 vTurn;
flat varying int vShape;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  if (vShape == 0) {
    float core = exp(-d * 6.0);
    float soft = 1.0 - d;
    gl_FragColor = vec4(vColor * (soft * 0.6 + core * 1.4) * vAlpha * soft, 0.0);
    return;
  }
  p.y = -p.y;
  vec2 q = vec2(dot(p, vTurn), dot(p, vec2(-vTurn.y, vTurn.x)));
  if (vShape == 1) {
    // Thick at the head, drawn out behind.
    float along = q.x * 0.5 + 0.5;
    float w = 0.13 * smoothstep(0.0, 0.8, along) * smoothstep(1.0, 0.86, along) + 0.012;
    float a = smoothstep(w, w * 0.35, abs(q.y)) * smoothstep(0.0, 0.35, along);
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * a * vAlpha, a * vAlpha * 0.35);
    return;
  }
  if (vShape == 2) {
    float e = abs(q.x) * 0.75 + abs(q.y) * 1.25;
    if (e > 0.8) discard;
    gl_FragColor = vec4(vColor * (q.y > q.x * 0.3 ? 1.0 : 0.55) * vAlpha, vAlpha * 0.5);
    return;
  }
  // Smoke: a lump whose edge is eaten as it thins, lit from above.
  float n = noise(q * 2.3 + vSeed * 31.0) * 0.65 + noise(q * 5.1 + vSeed * 17.0) * 0.35;
  float a = smoothstep(0.0, 0.42, (1.0 - d) * 0.95 - (1.0 - vAlpha) * 0.4 - n * 0.5 + 0.14) * min(1.0, vAlpha * 1.8) * 0.7;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * (0.72 + 0.4 * n + 0.25 * p.y) * a, a);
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
  private readonly shape: Float32Array;
  /** Round-robin slot to overwrite when every slot is live. */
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
    this.shape = new Float32Array(capacity);
    this.geometry = new THREE.BufferGeometry();
    const attr = (arr: Float32Array, n: number) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', attr(this.pos, 3));
    this.geometry.setAttribute('aColor', attr(this.col, 3));
    this.geometry.setAttribute('aSize', attr(this.size, 1));
    this.geometry.setAttribute('aAlpha', attr(this.alpha, 1));
    this.geometry.setAttribute('aShape', attr(this.shape, 1));
    this.geometry.setAttribute('aVel', attr(this.vel, 3));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 40 } },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.geometry.setDrawRange(0, 0);
  }

  /** Capacity: the hard particle budget of the preset. */
  get capacity(): number {
    return this.cap;
  }

  /** Pixels per world unit, so sizes are in meters. */
  setScale(pixelsPerMeter: number): void {
    this.material.uniforms.uScale.value = pixelsPerMeter;
  }

  emit(x: number, y: number, h: number, vx: number, vy: number, vh: number, color: number | THREE.Color, life: number, size: number, endSize = 0, gravity = 0, drag = 1.5, intensity = 1, shape = 0): void {
    let i: number;
    if (this.alive < this.cap) i = this.alive++;
    else { i = this.head; this.head = (this.head + 1) % this.cap; }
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
    this.shape[i] = shape + Math.random() * 0.99;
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
      this.emit(sx, sy, h + (Math.random() - 0.5) * j, vx, vy, vh, color, o.life * (0.6 + Math.random() * 0.5), o.size * (0.6 + Math.random() * 0.6), o.endSize ?? 0, o.gravity ?? 0, o.drag ?? 1.5, intensity, o.shape ?? 0);
    }
  }

  /**
   * Evenly spaced flat radial star (crit reads, crack stars): the regular spacing is what makes it read
   * as a star rather than a random burst. Point count is not density-scaled (the shape must survive Low).
   */
  star(x: number, y: number, h: number, color: number, points: number, speed: number, life: number, size: number, drag: number, intensity: number, phase = 0): void {
    for (let k = 0; k < points; k++) {
      const a = phase + (k / points) * Math.PI * 2;
      this.emit(x, y, h, Math.cos(a) * speed, Math.sin(a) * speed, 0, color, life, size, size * 0.3, 0, drag, intensity);
    }
  }

  /**
   * Particles evenly spaced on a ground circle of `radius` (reaction shapes): each moves outward at `out`
   * (negative = inward), sideways at `tangent` and up at `up`. Count is density-scaled.
   */
  ring(x: number, y: number, h: number, radius: number, color: number, count: number, o: RingOptions, intensity: number): void {
    const n = Math.max(1, Math.round(count * this.density));
    const phase = Math.random() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = phase + (k / n) * Math.PI * 2 + (Math.random() - 0.5) * (Math.PI / n);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const t = o.tangent ?? 0;
      this.emit(x + c * radius, y + s * radius, h, c * o.out - s * t, s * o.out + c * t, o.up, color, o.life * (0.8 + Math.random() * 0.3), o.size * (0.8 + Math.random() * 0.4), o.endSize ?? 0, o.gravity ?? 0, o.drag ?? 1.5, intensity);
    }
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.alive) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        // Keep live particles packed: move the last live one into this slot and look at it again.
        this.alive--;
        if (i !== this.alive) this.moveSlot(this.alive, i);
        continue;
      }
      const t = 1 - this.life[i] / this.maxLife[i];
      const i3 = i * 3;
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i3] *= k;
      this.vel[i3 + 2] *= k;
      this.vel[i3 + 1] = this.vel[i3 + 1] * k - this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] = Math.max(0.02, this.pos[i3 + 1] + this.vel[i3 + 1] * dt);
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.size[i] = this.startSize[i] + (this.endSize[i] - this.startSize[i]) * t;
      this.alpha[i] = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      this.col[i3] = this.baseCol[i3];
      this.col[i3 + 1] = this.baseCol[i3 + 1];
      this.col[i3 + 2] = this.baseCol[i3 + 2];
      i++;
    }
    if (this.head >= this.alive) this.head = 0;
    const g = this.geometry;
    g.setDrawRange(0, this.alive);
    this.upload('position', 3);
    this.upload('aColor', 3);
    this.upload('aSize', 1);
    this.upload('aAlpha', 1);
    this.upload('aShape', 1);
    this.upload('aVel', 3);
  }

  /** Uploads only the live range of an attribute. */
  private upload(name: string, itemSize: number): void {
    const a = this.geometry.getAttribute(name) as THREE.BufferAttribute;
    a.clearUpdateRanges();
    if (this.alive === 0) return;
    a.addUpdateRange(0, this.alive * itemSize);
    a.needsUpdate = true;
  }

  private moveSlot(from: number, to: number): void {
    const f3 = from * 3;
    const t3 = to * 3;
    for (let c = 0; c < 3; c++) {
      this.pos[t3 + c] = this.pos[f3 + c];
      this.vel[t3 + c] = this.vel[f3 + c];
      this.baseCol[t3 + c] = this.baseCol[f3 + c];
      this.col[t3 + c] = this.col[f3 + c];
    }
    this.life[to] = this.life[from];
    this.maxLife[to] = this.maxLife[from];
    this.startSize[to] = this.startSize[from];
    this.endSize[to] = this.endSize[from];
    this.grav[to] = this.grav[from];
    this.drag[to] = this.drag[from];
    this.size[to] = this.size[from];
    this.alpha[to] = this.alpha[from];
    this.shape[to] = this.shape[from];
  }

  clear(): void {
    this.life.fill(0);
    this.alive = 0;
    this.head = 0;
    this.geometry.setDrawRange(0, 0);
  }

  /** End of the floor (KZS-032): the point buffer and its material belong to this system. */
  dispose(): void {
    this.clear();
    this.geometry.dispose();
    this.material.dispose();
  }
}
