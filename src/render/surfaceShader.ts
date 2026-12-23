import * as THREE from 'three';
import type { SurfaceLook } from '../data/surfaces';
import type { GroundMap } from './groundMap';

/**
 * The environment surface shader (docs/visual-overhaul/ART_DIRECTION_2.md §3, RENDER_BUDGET.md §3): turns flat pieces
 * into weathered ones without authored textures. `ground` draws earth, growth and broken paving over the whole floor
 * as one surface; `solid` adds grain and localized light to painted pieces. Both read the floor's ground map.
 * Fetches per pixel: ground 3 (5 with relief), solid 2.
 */
export interface SurfaceShared {
  kzsGrain: { value: THREE.Texture };
  kzsGround: { value: THREE.DataTexture };
  kzsMapSize: { value: THREE.Vector2 };
  kzsCool: { value: THREE.Color };
  kzsWarm: { value: THREE.Color };
  /** Light of the air on painted pieces (SurfaceLook.air). */
  kzsAir: { value: THREE.Color };
  /** Brightness of the pieces that glow (steady under "Reduce flashing"). */
  kzsPulse: { value: number };
  /** Middle of the reel in the boss room's floor (SurfaceLook.dais); only in a biome that has one. */
  kzsDais?: { value: THREE.Vector2 };
}

/** Meters one repeat of the grain texture covers. */
const GRAIN_SPAN = 8;
const GRAIN_SIZE = 512;
/** Slabs along one repeat. */
const SLABS = 7;

function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + s * 982451653, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const wrap = (v: number, n: number) => ((v % n) + n) % n;

/** Value noise that repeats every `period` cells. */
function tileNoise(x: number, y: number, period: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = (x - xi) ** 2 * (3 - 2 * (x - xi)), v = (y - yi) ** 2 * (3 - 2 * (y - yi));
  const at = (dx: number, dy: number) => hash(wrap(xi + dx, period), wrap(yi + dy, period), s);
  const a = at(0, 0), b = at(1, 0), c = at(0, 1), d = at(1, 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** The grain pixels, repeating on both axes. R: slab identity, G: height across a slab, B: fine grain, A: broad drift. */
export function grainPixels(size = GRAIN_SIZE): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = px / size, y = py / size;
    const fine = tileNoise(x * 24, y * 24, 24, 3) * 0.45 + tileNoise(x * 56, y * 56, 56, 4) * 0.33 + tileNoise(x * 128, y * 128, 128, 5) * 0.22;
    const broad = tileNoise(x * 4, y * 4, 4, 6) * 0.6 + tileNoise(x * 10, y * 10, 10, 7) * 0.4;
    // Irregular slabs: cells of a jittered lattice, with ragged borders.
    const wx = x * SLABS + (fine - 0.5) * 0.16, wy = y * SLABS + (tileNoise(x * 30, y * 30, 30, 8) - 0.5) * 0.12;
    const cx = Math.floor(wx), cy = Math.floor(wy);
    let d1 = 9, d2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j;
      const kx = wrap(gx, SLABS), ky = wrap(gy, SLABS);
      const ox = gx + 0.5 + (hash(kx, ky, 11) - 0.5) * 0.62 - wx;
      const oy = gy + 0.5 + (hash(kx, ky, 12) - 0.5) * 0.62 - wy;
      // A squarish metric reads as cut stone, a round one as cobbles.
      const d = Math.max(Math.abs(ox), Math.abs(oy)) * 0.5 + Math.hypot(ox, oy) * 0.5;
      if (d < d1) { d2 = d1; d1 = d; id = hash(kx, ky, 13); } else if (d < d2) d2 = d;
    }
    const o = (py * size + px) * 4;
    out[o] = id * 255;
    out[o + 1] = Math.min(1, Math.max(0, (d2 - d1) * 2.6)) * 255;
    out[o + 2] = fine * 255;
    out[o + 3] = broad * 255;
  }
  return out;
}

let grain: THREE.DataTexture | null = null;
/** One grain texture for the whole session (1 MB plus mipmaps). */
function grainTexture(): THREE.DataTexture {
  if (grain) return grain;
  grain = new THREE.DataTexture(grainPixels(), GRAIN_SIZE, GRAIN_SIZE, THREE.RGBAFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.anisotropy = 4;
  grain.needsUpdate = true;
  return grain;
}

export function surfaceShared(map: GroundMap, tilesW: number, tilesH: number, look: SurfaceLook, dais?: { x: number; y: number }): SurfaceShared {
  const ground = new THREE.DataTexture(map.data, map.width, map.height, THREE.RGBAFormat);
  ground.magFilter = ground.minFilter = THREE.LinearFilter;
  ground.needsUpdate = true;
  return {
    kzsGrain: { value: grainTexture() },
    kzsGround: { value: ground },
    kzsMapSize: { value: new THREE.Vector2(tilesW, tilesH) },
    kzsCool: { value: new THREE.Color(look.cool.color).multiplyScalar(look.cool.strength) },
    kzsWarm: { value: new THREE.Color(look.warm.color).multiplyScalar(look.warm.strength) },
    kzsAir: { value: new THREE.Color(look.air) },
    kzsPulse: { value: 1 },
    ...(look.dais ? { kzsDais: { value: new THREE.Vector2(dais?.x ?? -1e3, dais?.y ?? -1e3) } } : {}),
  };
}

const vec = (hex: number): string => { const c = new THREE.Color(hex); return `vec3( ${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)} )`; };

const PARS = /* glsl */ `
uniform sampler2D kzsGrain;
uniform sampler2D kzsGround;
uniform vec2 kzsMapSize;
uniform vec3 kzsCool;
uniform vec3 kzsWarm;
uniform float kzsPulse;
varying vec3 vKzsW;
varying vec3 vKzsN;
`;

/**
 * Which slab a point is on (x, 0–1) and how far in from its joints (y), from the grain texture or, for dressed stone,
 * drawn in rows along the walls: slabs of two lengths, every row shifted, joints nicked by the grain.
 */
const SLAB_OF = {
  field: 'vec2 kzsSlabAt( vec4 a, vec2 p ) { return a.rg; }',
  dressed: /* glsl */ `vec2 kzsSlabAt( vec4 a, vec2 p ) {
  float row = floor( p.y / 1.15 );
  float shift = fract( sin( row * 12.99 + 4.1 ) * 437.58 );
  float len = 1.35 + 0.75 * step( 0.5, fract( shift * 7.3 ) );
  float x = p.x / len + shift;
  float col = floor( x );
  vec2 f = vec2( ( x - col ) * len, p.y - row * 1.15 );
  vec2 e = min( f, vec2( len, 1.15 ) - f );
  return vec2( fract( sin( dot( vec2( col, row ), vec2( 12.99, 78.23 ) ) ) * 437.58 ), clamp( ( min( e.x, e.y ) + ( a.b - 0.5 ) * 0.07 ) * 3.2, 0.0, 1.0 ) );
}`,
  // Octagons on a 1.5 m grid. Their ids stay in the lighter part of the tone range; the corner stones take slab[0].
  inlaid: /* glsl */ `vec2 kzsSlabAt( vec4 a, vec2 p ) {
  vec2 g = p / 1.5;
  float nick = ( a.b - 0.5 ) * 0.04;
  vec2 q = abs( fract( g + 0.5 ) - 0.5 ) * 1.5;
  float corner = 0.32 - q.x - q.y;
  if ( corner > 0.0 ) return vec2( 0.1368, clamp( ( corner * 0.707 + nick ) * 5.0, 0.0, 1.0 ) );
  vec2 h = fract( sin( vec2( dot( floor( g ), vec2( 12.99, 78.23 ) ), dot( floor( g ), vec2( 39.35, 11.14 ) ) ) ) * 437.58 );
  return vec2( ( floor( h.x * 6.99 ) + 0.55 + 0.43 * h.y ) / 7.31, clamp( ( min( min( q.x, q.y ), - corner * 0.707 ) + nick ) * 5.0, 0.0, 1.0 ) );
}`,
  // Voronoi shards about 2 m across, drawn out along one diagonal; straight breaks, chipped by the grain.
  shattered: /* glsl */ `vec2 kzsSlabAt( vec4 a, vec2 p ) {
  vec2 q = mat2( 0.86, 0.5, - 0.62, 0.79 ) * p * vec2( 0.62, 0.62 );
  vec2 g = floor( q ), f = q - g;
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
    vec2 c = vec2( float( x ), float( y ) );
    vec2 h = fract( sin( vec2( dot( g + c, vec2( 12.99, 78.23 ) ), dot( g + c, vec2( 39.35, 11.14 ) ) ) ) * 437.58 );
    vec2 o = c + 0.06 + 0.88 * h - f;
    float d = dot( o, o );
    if ( d < d1 ) { d2 = d1; d1 = d; id = h.x; } else if ( d < d2 ) d2 = d;
  }
  return vec2( id, clamp( ( sqrt( d2 ) - sqrt( d1 ) + ( a.b - 0.5 ) * 0.05 ) * 2.1, 0.0, 1.0 ) );
}`,
  // Three strips a cell, turned a quarter from one cell to the next, each a flat bundle of four cords, rounded off where it dives under its neighbor.
  woven: /* glsl */ `vec2 kzsSlabAt( vec4 a, vec2 p ) {
  vec2 c = floor( p / 1.5 ), f = p - c * 1.5;
  if ( mod( c.x + c.y, 2.0 ) > 0.5 ) f = f.yx;
  float s = floor( f.x * 2.0 ), across = f.x - s * 0.5;
  float e = min( min( across, 0.5 - across ) * 4.6 + 0.02, min( f.y, 1.5 - f.y ) * 1.0 + 0.13 );
  float h = fract( sin( dot( vec3( c, s ), vec3( 12.99, 78.23, 39.35 ) ) ) * 437.58 );
  // Iron one way, timber the other: the id's fraction after the tone scale of groundColor picks the material.
  float tone = ( mod( c.x + c.y, 2.0 ) > 0.5 ? 0.16 : 0.7 ) + 0.28 * ( h - 0.5 );
  return vec2( ( 1.0 + floor( h * 3.99 ) + tone ) / 7.31, clamp( min( e, 0.42 + 0.17 * cos( across * 50.2655 ) ) + ( a.b - 0.5 ) * 0.08, 0.0, 1.0 ) );
}`,
} as const;

const f1 = (v: number): string => v.toFixed(3);

/**
 * The reel in a boss room's floor (SurfaceLook.dais): rings of curved plates, iron and timber by turns, and the threads
 * of light drawn over them in long spirals. Wraps the biome's own paving, which goes on outside it.
 */
function daisCode(d: NonNullable<SurfaceLook['dais']>): string {
  const last = d.rings.length - 1;
  return d.rings.map((r, i) => {
    const from = i ? d.rings[i - 1] : 0;
    return `  if ( d < ${f1(r)} ) return kzsRing( a, d, t, ${f1(from)}, ${f1(r)}, ${f1(d.plates[i])}, ${f1(i % 2 ? 0.62 : 0.14)}, ${f1(d.wound.includes(i) ? 1 : 0)} );`;
  }).reduce((s, line) => `${s}${line}\n`, `uniform vec2 kzsDais;
vec2 kzsRing( vec4 a, float d, float t, float r0, float r1, float n, float tone, float wound ) {
  float q = t * n, k = fract( q );
  float e = min( min( k, 1.0 - k ) * 6.2832 * d / n, min( r0 > 0.0 ? d - r0 : 9.0, r1 - d ) );
  float h = fract( sin( floor( q ) * 12.99 + r1 * 7.7 ) * 437.58 );
  e = ( e + ( a.b - 0.5 ) * 0.04 ) * 4.2;
  // Cable wound round the hub: seven turns to the meter.
  e = mix( e, min( e, 0.42 + 0.2 * cos( ( d - r0 ) * 43.98 ) ), wound );
  // The id's fraction after the tone scale of groundColor picks the metal.
  return vec2( ( 1.0 + clamp( tone + 0.24 * ( h - 0.5 ), 0.02, 0.98 ) ) / 7.31, clamp( e, 0.0, 1.0 ) );
}
vec2 kzsSlabAt( vec4 a, vec2 p ) {
  vec2 v = p - kzsDais;
  float d = length( v );
  if ( d > ${f1(d.rings[last])} ) return kzsFieldAt( a, p );
  float t = atan( v.y, v.x ) / 6.2832 + 0.5;
`) + `  return kzsFieldAt( a, p );
}
float kzsInlay( vec2 p ) {
  vec2 v = p - kzsDais;
  float d = length( v );
  if ( d > ${f1(d.rings[last])} || d < 0.5 ) return 0.0;
  float t = atan( v.y, v.x ) / 6.2832;
  float k = abs( fract( 12.0 * ( t + 0.075 * log( d ) ) ) - 0.5 ) * 6.2832 * d / 12.0;
  float line = 1.0 - smoothstep( 0.012, 0.045, k );
  float hub = 1.0 - smoothstep( 0.015, 0.05, abs( d - ${f1(d.rings[0])} ) );
  return max( line * smoothstep( ${f1(d.rings[last])}, ${f1(d.rings[last - 2])}, d ), hub );
}`;
}

/** The ground's paving function, with the reel laid over it where the biome has one. */
const paving = (look: SurfaceLook): string => {
  const field = SLAB_OF[look.laid ?? 'field'];
  return look.dais ? `${field.replace('kzsSlabAt', 'kzsFieldAt')}\n${daisCode(look.dais)}` : field;
};

/** Earth, growth and broken paving. The vertex color stays white on plain floor and carries the tint of a hazard tile. */
const groundColor = (look: SurfaceLook) => /* glsl */ `
vec2 kUv = vKzsW.xz * ${(1 / GRAIN_SPAN).toFixed(5)};
vec4 kA = texture2D( kzsGrain, kUv );
vec4 kB = texture2D( kzsGrain, kUv * 0.29 + 0.37 );
kA.rg = kzsSlabAt( kA, vKzsW.xz );
vec4 kG = texture2D( kzsGround, vKzsW.xz / kzsMapSize );
float kCover = smoothstep( -0.05, 0.05, kG.b + ( kB.a - 0.5 ) * 0.7 - kA.r * 0.94 - 0.03 );
float kSlab = kCover * smoothstep( 0.10, 0.24, kA.g );
vec3 kEarth = mix( ${vec(look.earth[0])}, ${vec(look.earth[1])}, smoothstep( 0.3, 0.7, kB.a * 0.7 + kA.a * 0.3 ) );
float kGrow = smoothstep( 0.44, 0.62, kA.a * 0.55 + kB.b * 0.45 + ( 0.5 - kG.a ) * 0.22 );
kEarth = mix( kEarth, ${vec(look.growth)}, kGrow * 0.85 ) * ( 0.62 + 0.76 * kA.b );
kEarth *= 1.0 - kCover * 0.42 * ( 1.0 - kSlab );
vec3 kStone = mix( ${vec(look.slab[0])}, ${vec(look.slab[1])}, fract( kA.r * 7.31 ) ) * ( 0.74 + 0.52 * kA.b );
kStone *= 0.82 + 0.18 * smoothstep( 0.24, 0.55, kA.g );
kStone = mix( kStone, ${vec(look.growth)} * ( 0.7 + 0.6 * kA.b ), smoothstep( 0.52, 0.72, kB.a * 0.5 + kA.b * 0.5 ) * 0.75 );
float kHazard = step( diffuseColor.g, 0.9 );
diffuseColor.rgb = mix( mix( kEarth, kStone, kSlab ), diffuseColor.rgb * ( 0.3 + 0.9 * kA.b ), kHazard );
diffuseColor.rgb *= mix( ${look.contact.toFixed(3)}, 1.0, kG.a );
vec3 kLight = kzsCool * kG.r + kzsWarm * kG.g;
vec3 kOwn = ${vec(look.hazardVein.color)} * ( kHazard * ${look.hazardVein.strength.toFixed(3)} * smoothstep( 0.2, 0.02, kA.g ) * smoothstep( 0.3, 0.65, kB.b ) );
${look.seam ? `kOwn += ${vec(look.seam.color)} * ( ${look.seam.strength.toFixed(3)} * ( 1.0 - kHazard ) * kCover * smoothstep( 0.17, 0.03, kA.g ) * smoothstep( 0.46, 0.66, kB.a * 0.75 + kG.r * 0.3 ) );` : ''}
${look.dais ? `kOwn += ${vec(look.dais.inlay.color)} * ( ${look.dais.inlay.strength.toFixed(3)} * ( 1.0 - kHazard ) * kzsInlay( vKzsW.xz ) * ( 0.55 + 0.9 * kA.b ) );` : ''}`;

/** Grain and localized light on painted pieces. Light reaches a wall from the ground in front of it and fades upward. */
const SOLID_COLOR = /* glsl */ `
// Channels above 2 are light, not paint (kits: glowing).
float kGlow = step( 1.9, diffuseColor.r );
vec3 kOwn = ( diffuseColor.rgb - 2.0 ) * kGlow * kzsPulse;
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.02 ), kGlow );
vec3 kAbs = abs( vKzsN );
vec2 kUv = kAbs.y > 0.6 ? vKzsW.xz : ( kAbs.x > kAbs.z ? vKzsW.zy : vKzsW.xy );
vec4 kA = texture2D( kzsGrain, kUv * 0.19 );
diffuseColor.rgb *= 0.66 + 0.5 * kA.b + 0.18 * kA.a;
vec4 kG = texture2D( kzsGround, ( vKzsW.xz + vKzsN.xz * 0.7 ) / kzsMapSize );
vec3 kLight = ( kzsCool * kG.r + kzsWarm * kG.g ) * clamp( 0.85 - vKzsW.y * 0.22, 0.0, 1.0 ) * step( -0.4, vKzsW.y );
`;

/** Slab edges and grit tilt the normal, so the key light draws them. */
const RELIEF = /* glsl */ `
{
  float kE = 0.0035;
  float kH = kSlab * 0.6 + kA.b * 0.35;
  vec4 kX = texture2D( kzsGrain, kUv + vec2( kE, 0.0 ) );
  vec4 kZ = texture2D( kzsGrain, kUv + vec2( 0.0, kE ) );
  kX.g = kzsSlabAt( kX, vKzsW.xz + vec2( kE * ${GRAIN_SPAN.toFixed(1)}, 0.0 ) ).y;
  kZ.g = kzsSlabAt( kZ, vKzsW.xz + vec2( 0.0, kE * ${GRAIN_SPAN.toFixed(1)} ) ).y;
  float kHx = kCover * smoothstep( 0.10, 0.24, kX.g ) * 0.6 + kX.b * 0.35;
  float kHz = kCover * smoothstep( 0.10, 0.24, kZ.g ) * 0.6 + kZ.b * 0.35;
  vec3 kN = normalize( vec3( ( kH - kHx ) * 1.5, 1.0, ( kH - kHz ) * 1.5 ) );
  normal = normalize( ( viewMatrix * vec4( kN, 0.0 ) ).xyz );
}
`;

/**
 * The light of the air (SurfaceLook.air) fills only what lighting left darker than about itself, so shaded sides
 * keep their forms and everything already lit keeps its value and its contrast with the floor.
 */
const AIR = /* glsl */ `
outgoingLight += kzsAir * clamp( 1.0 - max( outgoingLight.g, outgoingLight.b ) / max( 1.5 * kzsAir.g, 1e-4 ), 0.0, 1.0 );
#include <opaque_fragment>`;

/** Turns the ground beyond the rooms into the sky of `SurfaceLook.abyss`. Call after `applySurface`. */
export function applyAbyss(m: THREE.MeshStandardMaterial, abyss: NonNullable<SurfaceLook['abyss']>): THREE.MeshStandardMaterial {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  const code = /* glsl */ `{
  vec2 kQ = vKzsW.xz;
  vec4 kF = texture2D( kzsGrain, kQ * 0.013 + 0.21 ), kN = texture2D( kzsGrain, kQ * 0.041 + kF.ab * 0.09 );
  float kCloud = kF.a * 0.6 + kN.a * 0.4;
  vec3 kSky = mix( ${vec(abyss.deep)}, ${vec(abyss.cloud)}, smoothstep( 0.33, 0.6, kCloud ) );
  kSky += ${vec(abyss.flare)} * smoothstep( 0.55, 0.78, kN.a * 0.55 + kF.b * 0.2 + kCloud * 0.35 ) * 0.7;
  for ( int i = 0; i < 2; i ++ ) {
    vec2 kP = kQ * ( 0.9 + 0.8 * float( i ) ) + 3.7 * float( i ), kC = floor( kP );
    vec2 kH = fract( sin( vec2( dot( kC, vec2( 12.99, 78.23 ) ), dot( kC, vec2( 39.35, 11.14 ) ) ) ) * 437.58 );
    kSky += ${vec(abyss.star)} * step( 0.55, kH.y ) * ( 1.0 - smoothstep( 0.0, 0.03 + 0.05 * kH.x, length( kP - kC - 0.15 - 0.7 * kH ) ) ) * 0.8;
  }
  outgoingLight = kSky;
}
#include <opaque_fragment>`;
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', code);
  };
  m.customProgramCacheKey = () => `${key}|abyss|${code}`;
  return m;
}

/** Gives a plain painted material (the woods beyond the rooms) the same air light as the kit's pieces. */
export function applyAir(m: THREE.MeshStandardMaterial, air: number): THREE.MeshStandardMaterial {
  const kzsAir = { value: new THREE.Color(air) };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.kzsAir = kzsAir;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 kzsAir;').replace('#include <opaque_fragment>', AIR);
  };
  m.customProgramCacheKey = () => 'kzs-air';
  return m;
}

/**
 * Patches a standard material. Chains after an earlier patch (wind). `relief`: per-pixel slab normals on the ground
 * (off on the Low preset).
 */
export function applySurface(m: THREE.MeshStandardMaterial, shared: SurfaceShared, look: SurfaceLook, kind: 'ground' | 'solid', relief = false): THREE.MeshStandardMaterial {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  const color = kind === 'ground' ? groundColor(look) : SOLID_COLOR;
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKzsW;\nvarying vec3 vKzsN;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
{
  vec4 kW = vec4( transformed, 1.0 );
  vec3 kN = objectNormal;
  #ifdef USE_INSTANCING
    kW = instanceMatrix * kW;
    kN = mat3( instanceMatrix ) * kN;
  #endif
  vKzsW = ( modelMatrix * kW ).xyz;
  vKzsN = normalize( mat3( modelMatrix ) * kN );
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${PARS}${kind === 'ground' ? paving(look) : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * kLight + kOwn;');
    if (kind === 'solid') shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 kzsAir;').replace('#include <opaque_fragment>', AIR);
    if (kind === 'ground' && relief) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RELIEF}`);
  };
  // The look's colors are constants in the ground code, so the code itself tells one biome's program from another's.
  const program = `${key}|kzs-surface-${kind}-${relief}${kind === 'ground' ? paving(look) + color : ''}`;
  m.customProgramCacheKey = () => program;
  return m;
}
