import * as THREE from 'three';
import { ROLE_COLORS } from '../data/artDirection';
import type { World } from '../sim/world';

/**
 * Expanding hostile ring waves (bell tolls, carillon peals) with their safe gaps. One pooled ground
 * quad per live wave; the fragment shader draws the band at the wave's current radius and width and
 * cuts the gaps, so the drawn shape is exactly the hit test in `sim/arena.ts` (`inRingGap`, band
 * overlap). Threat language: dark core band with hot magenta edges, readable in grayscale as a dark
 * ring outlined in light; the gaps stay floor-colored. Morvane's tolls are drawn by voice inside that same band: a low one is
 * one heavy swell, a high one three thin lines, the hush a stack of them (MORVANE.md §5). No flashing: alpha only fades with the wave's age.
 */
const MAX_GAPS = 6;
const VOICE = { low: 1, high: 2, hush: 3 } as const;

const VERT = /* glsl */ `
varying vec2 vPos;
void main() { vPos = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
varying vec2 vPos;
uniform float uRadius;
uniform float uWidth;
uniform float uGaps[${MAX_GAPS}];
uniform int uGapCount;
uniform float uGapHalf;
uniform float uAlpha;
uniform float uVoice;   // 0 a peal, 1 a low toll, 2 a high one, 3 the hush
uniform vec3 uCore;
uniform vec3 uRim;
void main() {
  float d = length(vPos);
  float half_ = uWidth * 0.5;
  float off = abs(d - uRadius);
  if (off > half_) discard;
  // Same angle convention as the simulation: atan2(dy, dx) in the sim plane (x, y) = world (x, z).
  float ang = atan(vPos.y, vPos.x);
  for (int i = 0; i < ${MAX_GAPS}; i++) {
    if (i >= uGapCount) break;
    float g = abs(mod(ang - uGaps[i] + 3.14159265, 6.2831853) - 3.14159265);
    if (g <= uGapHalf) discard;
  }
  float t = off / half_;
  float rim = smoothstep(0.55, 0.85, t), fill = 0.63;
  if (uVoice > 0.5) {
    float s = (d - uRadius) / half_;                      // -1 at the trailing edge, 1 at the leading one
    if (uVoice < 1.5) {
      // Water shouldered aside: a crest that leans forward and rolls along its length, its back lined by its own weight.
      float roll = 0.16 * sin(ang * 14.0 + uRadius * 30.0) + 0.09 * sin(ang * 31.0 - uRadius * 44.0);
      float crest = smoothstep(0.3, 0.0, abs(s - 0.42 - roll));
      rim = max(smoothstep(0.86, 0.96, t), max(crest * 0.95, 0.4 * smoothstep(0.12, 0.0, abs(s + 0.35 - roll * 0.7))));
      fill = 0.72;
    } else if (uVoice < 2.5) {
      rim = max(smoothstep(0.72, 0.9, t), smoothstep(0.24, 0.1, abs(s)));
      fill = 0.3;
    } else {
      float lines = abs(fract(s * 3.0 + 0.5) - 0.5) * 2.0;
      rim = max(smoothstep(0.88, 0.96, t), smoothstep(0.34, 0.12, lines) * (0.55 + 0.45 * smoothstep(-0.4, 1.0, s)));
      fill = 0.8;
    }
  }
  vec3 col = mix(uCore, uRim, rim);
  gl_FragColor = vec4(col, mix(fill, 0.88, rim) * uAlpha);
}`;

type WaveMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

export class WaveView {
  readonly group = new THREE.Group();
  private readonly pool: WaveMesh[] = [];

  private make(): WaveMesh {
    // A [-1, 1] ground quad, scaled per wave in `update` to cover the wave's max radius.
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    // PlaneGeometry rotated −90° about X maps local +y to world −z; flip it so local z = sim y.
    geo.scale(1, 1, -1);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uRadius: { value: 0 }, uWidth: { value: 0.5 }, uGaps: { value: new Array(MAX_GAPS).fill(0) }, uGapCount: { value: 0 },
        uGapHalf: { value: 0 }, uAlpha: { value: 1 }, uVoice: { value: 0 },
        uCore: { value: new THREE.Color(ROLE_COLORS.hostileCore) },
        uRim: { value: new THREE.Color(...ROLE_COLORS.hostileRim) },
      },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 19; // over player effects, just under telegraph decals
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.pool.push(mesh);
    this.group.add(mesh);
    return mesh;
  }

  /** Shader prewarm: one visible sample so the floor compile covers this program. */
  shaderSample(): THREE.Object3D {
    const m = this.pool[0] ?? this.make();
    return m;
  }

  update(world: World): void {
    const waves = world.waves;
    while (this.pool.length < waves.length) this.make();
    for (let i = 0; i < this.pool.length; i++) {
      const mesh = this.pool[i];
      const w = waves[i];
      if (!w) { mesh.visible = false; continue; }
      mesh.visible = true;
      const s = w.maxRadius + w.width;
      mesh.position.set(w.x, 0.05, w.y);
      // The quad spans [-1, 1]; scale it to cover the max radius. vPos is in local units, so pass
      // radius and width divided by the scale.
      mesh.scale.set(s, 1, s);
      const u = mesh.material.uniforms;
      u.uRadius.value = w.radius / s;
      u.uWidth.value = w.width / s;
      const gaps = u.uGaps.value as number[];
      const n = Math.min(MAX_GAPS, w.gapAngles.length);
      for (let g = 0; g < n; g++) gaps[g] = w.gapAngles[g];
      u.uGapCount.value = n;
      u.uGapHalf.value = w.gapHalf;
      u.uVoice.value = w.voice ? VOICE[w.voice] : 0;
      // Fade only over the last 20 % of travel (the wave stays fully readable while it can still hit).
      const k = w.radius / w.maxRadius;
      u.uAlpha.value = k < 0.8 ? 1 : Math.max(0, (1 - k) / 0.2);
    }
  }

  clear(): void {
    for (const m of this.pool) m.visible = false;
  }

  dispose(): void {
    for (const m of this.pool) { m.geometry.dispose(); m.material.dispose(); }
    this.pool.length = 0;
  }
}
