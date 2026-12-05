import * as THREE from 'three';
import { ENVIRONMENT } from '../data/artDirection';

/**
 * Environment shader helpers (art bible §6):
 * - wind sway for instanced foliage (tip displacement grows with the square of the height, phase
 *   from the instance's world position so neighbors sway as a wave);
 * - the procedural decal atlas (moss, dirt, leaf litter, cracks) generated in code at load, with a
 *   per-instance atlas cell.
 * No texture files, no third-party assets.
 */
const windTime = { value: 0 };
export function setWindTime(t: number): void {
  windTime.value = t;
}

/** Adds wind sway to an instanced foliage material. `height` is the geometry's top in local units. */
export function applyWind(m: THREE.MeshStandardMaterial, amplitude: number, height: number): void {
  const w = ENVIRONMENT.wind;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uKzsWindTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uKzsWindTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec3 kzsBase = vec3( 0.0 );
  #ifdef USE_INSTANCING
    kzsBase = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  #endif
  float kzsH = clamp( position.y / ${height.toFixed(4)}, 0.0, 1.0 );
  float kzsPhase = uKzsWindTime * ${w.speed.toFixed(4)} + ( kzsBase.x + kzsBase.z * 0.7 ) * ${(6.2831853 / w.wavelength).toFixed(4)};
  float kzsSway = ${amplitude.toFixed(4)} * kzsH * kzsH;
  transformed.x += sin( kzsPhase ) * kzsSway;
  transformed.z += cos( kzsPhase * 0.83 ) * kzsSway * 0.6;
}`);
  };
  m.customProgramCacheKey = () => `kzs-wind-${amplitude}-${height}`;
}

/** Decal kinds, in atlas order (2×2 cells). */
export const DECAL_KINDS = ['moss', 'dirt', 'leaves', 'cracks'] as const;
export type DecalKind = (typeof DECAL_KINDS)[number];

function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + s * 982451653, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s);
  const b = hash(xi + 1, yi, s);
  const c = hash(xi, yi + 1, s);
  const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, s: number): number {
  return valueNoise(x, y, s) * 0.55 + valueNoise(x * 2.1, y * 2.1, s + 1) * 0.3 + valueNoise(x * 4.3, y * 4.3, s + 2) * 0.15;
}

/**
 * Builds the 2×2 decal atlas: luminance in RGB (tinted per instance), shape in alpha.
 * Deterministic: the same size always yields the same pixels.
 */
export function buildDecalAtlas(size: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const half = size / 2;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const cell = (py >= half ? 2 : 0) + (px >= half ? 1 : 0);
      const u = (px % half) / half; // 0..1 inside the cell
      const v = (py % half) / half;
      const dx = u - 0.5;
      const dy = v - 0.5;
      const r = Math.sqrt(dx * dx + dy * dy) * 2; // 0 center → 1 edge of the inscribed circle
      let lum = 1;
      let alpha = 0;
      const kind = DECAL_KINDS[cell];
      if (kind === 'moss') {
        const n = fbm(u * 6, v * 6, 11);
        alpha = Math.max(0, Math.min(1, (1 - r) * 1.6 + (n - 0.55) * 2.2));
        lum = 0.75 + n * 0.5;
      } else if (kind === 'dirt') {
        const n = fbm(u * 4, v * 4, 23);
        const speck = hash(px, py, 5) > 0.93 ? 0.6 : 1;
        alpha = Math.max(0, Math.min(1, (1 - r) * 1.3 + (n - 0.5) * 1.6)) * 0.9;
        lum = (0.8 + n * 0.35) * speck;
      } else if (kind === 'leaves') {
        // Scattered small ellipses on a 6×6 jittered grid.
        const gx = Math.floor(u * 6);
        const gy = Math.floor(v * 6);
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const cx = gx + ox;
            const cy = gy + oy;
            if (hash(cx, cy, 31) > 0.55) continue;
            const lx = (cx + 0.2 + hash(cx, cy, 32) * 0.6) / 6;
            const ly = (cy + 0.2 + hash(cx, cy, 33) * 0.6) / 6;
            const ang = hash(cx, cy, 34) * Math.PI;
            const ex = (u - lx) * Math.cos(ang) + (v - ly) * Math.sin(ang);
            const ey = -(u - lx) * Math.sin(ang) + (v - ly) * Math.cos(ang);
            const d = (ex * ex) / 0.0016 + (ey * ey) / 0.0005;
            if (d < 1) { alpha = Math.max(alpha, 1 - d * d); lum = 0.7 + hash(cx, cy, 35) * 0.6; }
          }
        }
        alpha *= Math.max(0, 1 - r * 0.9);
      } else {
        // Cracks: thin dark lines along ridges of a warped noise field.
        const n = fbm(u * 3 + fbm(u * 2, v * 2, 41) * 0.8, v * 3, 43);
        const ridge = 1 - Math.abs(n - 0.5) * 2;
        alpha = Math.max(0, (ridge - 0.86) / 0.14) * Math.max(0, 1 - r);
        lum = 0.35;
      }
      const i = (py * size + px) * 4;
      const l = Math.round(Math.max(0, Math.min(1, lum)) * 255);
      data[i] = l; data[i + 1] = l; data[i + 2] = l;
      data[i + 3] = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Decal material: lit, tinted by the instance color, atlas cell from the `aKzsAtlas` attribute. */
export function decalMaterial(atlas: THREE.Texture, opacity: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: atlas, transparent: true, opacity, depthWrite: false, roughness: 1,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aKzsAtlas;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * 0.5 + aKzsAtlas;');
  };
  m.customProgramCacheKey = () => 'kzs-decal-1';
  return m;
}
