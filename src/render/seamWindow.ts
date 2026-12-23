import * as THREE from 'three';
import { SEAM_GATES, SEAM_WINDOW } from '../data/artDirection';
import { keyArtUrl } from '../ui/art';
import { threadCurve, type InlayThread } from './hubInlay';

/**
 * What stands inside a seam's gate (docs/visual-overhaul/HUB_REDESIGN.md §2): the world on the other side, seen
 * through moving threads. The worlds are the biomes' painted scenes (public/keyart), packed into one small atlas so
 * the seven windows are one draw. A sealed seam is still woven shut: cloth over a dim world, stitched in its color.
 * Until the pictures arrive (or if they never do) the window shows the woven light alone.
 */
const GATES = Object.entries(SEAM_GATES) as Array<[string, (typeof SEAM_GATES)[keyof typeof SEAM_GATES]]>;
const CELLS = GATES.length - 1;
const CELL = { w: 256, h: 448 };

export interface SeamLights {
  /** Seconds. The motion is slow and never changes the brightness of a large area. */
  time: { value: number };
  /** 1 = open, 0 = sealed, by the gate's cell. */
  open: { value: number[] };
  /** How far the light runs along the threads (held still under "Reduce flashing"). */
  flow: { value: number };
  color: { value: THREE.Color[] };
}

export const seamLights = (): SeamLights => ({
  time: { value: 0 }, flow: { value: 0 }, open: { value: GATES.map(() => 1) }, color: { value: GATES.map(([, g]) => new THREE.Color(g.color)) },
});

let loading: Promise<void> | null = null;
const ready = { value: 0 };
const art: { value: THREE.Texture } = { value: new THREE.DataTexture(new Uint8Array([20, 16, 30, 255]), 1, 1) };
art.value.needsUpdate = true;

/** Packs the painted scenes once per session. Resolves when the atlas is usable, or at once without a browser. */
export function loadSeamArt(): Promise<void> {
  return (loading ??= typeof document === 'undefined' ? Promise.resolve() : packArt());
}

async function packArt(): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = CELL.w * CELLS;
  canvas.height = CELL.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  const loads = GATES.filter(([, g]) => g.art).map(async ([id, g]) => {
    const img = new Image();
    img.src = keyArtUrl(id);
    await img.decode();
    const w = g.art!.w * img.naturalWidth, h = Math.min(img.naturalHeight, (w * CELL.h) / CELL.w);
    ctx.drawImage(img, g.art!.x * img.naturalWidth - w / 2, 0, w, h, g.cell * CELL.w, 0, CELL.w, CELL.h);
  });
  // A picture that fails leaves its window with the woven light only.
  const done = await Promise.allSettled(loads);
  if (done.every((d) => d.status === 'rejected')) { atlas.dispose(); return; }
  atlas.needsUpdate = true;
  art.value = atlas;
  ready.value = 1;
}

const NOISE = /* glsl */ `
float seamHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float seamNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( seamHash( i ), seamHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( seamHash( i + vec2( 0.0, 1.0 ) ), seamHash( i + vec2( 1.0 ) ), f.x ), f.y );
}
`;

const f = (n: number) => n.toFixed(3);

/** The windows' material: unlit; `color` is the shared pulse. Geometry: `windowPane` (render/kits/hearthGates.ts). */
export function windowMaterial(lights: SeamLights): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { seamTime: lights.time, seamOpen: lights.open, seamColor: lights.color, seamArt: art, seamReady: ready });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 gate;
uniform float seamOpen[ ${GATES.length} ];
uniform vec3 seamColor[ ${GATES.length} ];
varying vec4 vGate;
varying float vSeamOpen;
varying vec3 vSeamColor;
varying vec2 vSeamView;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vGate = gate;
vSeamOpen = seamOpen[ int( gate.w + 0.5 ) ];
vSeamColor = seamColor[ int( gate.w + 0.5 ) ];
// Where the gate stands on screen: the world behind it slides against the frame as the camera moves.
vSeamView = clamp( mvPosition.xy * vec2( 0.05, 0.03 ), - 1.0, 1.0 );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vGate;
varying float vSeamOpen;
varying vec3 vSeamColor;
varying vec2 vSeamView;
uniform float seamTime;
uniform float seamReady;
uniform sampler2D seamArt;
${NOISE}
vec3 seamWorld( float cell, vec2 at ) {
  vec2 p = vec2( ( cell + clamp( at.x, 0.012, 0.988 ) ) / ${f(CELLS)}, clamp( at.y, 0.01, 0.99 ) );
  return texture2D( seamArt, p ).rgb;
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  float edge = 1.0 - vGate.z;
  vec2 q = vec2( vGate.x, vGate.y * 1.7 );
  float n1 = seamNoise( q * 2.6 + vec2( seamTime * 0.16, - seamTime * 0.11 ) );
  float n2 = seamNoise( q * 2.6 + vec2( 7.3 - seamTime * 0.13, 3.1 + seamTime * 0.15 ) );
  // The picture: bent hard at the rim, still in the middle, sliding a little against the frame.
  vec2 bend = ( vec2( n1, n2 ) - 0.5 ) * ( 0.02 + 0.34 * edge * edge );
  vec2 at = vec2( vGate.x * 0.43 + 0.5, 0.06 + vGate.y * 0.88 ) + bend + vSeamView * 0.09;
  vec3 world;
  if ( vGate.w < ${f(CELLS - 0.5)} ) world = seamWorld( vGate.w, at );
  else {
    // The Traversal: every world in turn, each woven into the next from the foot up.
    float turn = mod( seamTime / 5.0, ${f(CELLS)} );
    float cell = floor( turn );
    float k = smoothstep( 0.0, 1.0, clamp( ( fract( turn ) - 0.62 ) * 5.2 - vGate.y * 0.8 - n1 * 0.35, 0.0, 1.0 ) );
    world = mix( seamWorld( cell, at ), seamWorld( mod( cell + 1.0, ${f(CELLS)} ), at ), k );
    world += vSeamColor * 0.5 * k * ( 1.0 - k ) * 4.0;
  }
  // Each world leans to its gate's light, so a pale picture still reads as its own gate.
  world *= mix( vec3( 1.0 ), vSeamColor * 1.25, vGate.w < ${f(CELLS - 0.5)} ? 0.5 : 0.0 );
  float mist = seamNoise( q * 1.7 - vec2( 0.0, seamTime * 0.12 ) + n1 );
  vec3 woven = vSeamColor * ( 0.12 + 0.34 * mist * mist );
  world = mix( woven, world * ( 0.45 + 0.9 * smoothstep( 0.0, 0.55, dot( world, vec3( 0.3, 0.59, 0.11 ) ) ) ) + vSeamColor * 0.05 * mist, seamReady ) * ${f(SEAM_WINDOW.world)};
  // Threads turning into the opening, dense at the rim and gone before the middle.
  vec2 d = vec2( vGate.x, ( vGate.y - 0.5 ) * 2.0 );
  float a = atan( d.y, d.x );
  float strand = seamNoise( vec2( a * 5.0 + edge * 3.4 - seamTime * 0.32, edge * 7.0 + seamTime * 0.42 ) );
  float fine = seamNoise( vec2( a * 17.0 - edge * 5.0 + seamTime * 0.25, edge * 4.0 + 9.0 ) );
  float threads = smoothstep( 0.58, 0.86, strand * 0.72 + fine * 0.4 ) * smoothstep( 0.42, 0.95, edge );
  float rim = smoothstep( 0.9, 1.0, edge );
  vec3 light = vSeamColor * ( threads * 0.8 + rim + smoothstep( 0.55, 1.0, edge ) * 0.22 ) * ${f(SEAM_WINDOW.rim)};
  vec3 open = world * ( 1.0 - 0.75 * rim ) + light;
  // Sealed: cloth across the opening, its weave visible, laced along the middle.
  float weave = 0.72 + 0.28 * sin( vGate.x * 58.0 ) * sin( vGate.y * 130.0 );
  float fold = 0.65 + 0.35 * sin( vGate.x * 9.0 + n1 * 2.4 );
  float zig = abs( fract( vGate.y * 6.5 ) * 2.0 - 1.0 ) * 0.52 - 0.26;
  float lace = max( smoothstep( 0.06, 0.02, abs( vGate.x - zig ) ), smoothstep( 0.06, 0.02, abs( vGate.x + zig ) ) ) * step( 0.06, vGate.z );
  float slit = smoothstep( 0.09, 0.0, abs( vGate.x + ( n1 - 0.5 ) * 0.05 ) ) * smoothstep( 0.0, 0.25, vGate.z );
  vec3 cloth = mix( world, vSeamColor * 0.1 + 0.012, 0.55 ) * weave * fold;
  vec3 shut = cloth + vSeamColor * ( lace * 0.5 + slit * 0.42 + rim * 0.5 );
  diffuseColor.rgb *= mix( shut, open, vSeamOpen );
}`);
  };
  m.customProgramCacheKey = () => 'kzs-seam-window';
  return m;
}

// ---------------------------------------------------------------- the threads in the plaza

/**
 * The plaza's inlay, one mesh on the floor: a wheel around the fire, a braided thread from it to each gate and a pool
 * of the gate's light at its foot. `thread` per corner: two coordinates of the shape, the gate's cell, the shape's kind
 * (0 thread: meters along, −1…1 across; 1 wheel: −1…1 on both axes; 2 pool: −1…1 on both axes).
 */
export function threadInlay(center: readonly [number, number], wheel: number, paths: readonly InlayThread[], pools: ReadonlyArray<{ cell: number; x: number; z: number; r: number }>): THREE.BufferGeometry {
  const pos: number[] = [], thread: number[] = [];
  const quad = (c: ReadonlyArray<readonly [number, number, number, number, number]>, cell: number, kind: number) => {
    for (const i of [0, 1, 2, 0, 2, 3]) { const [x, y, z, a, b] = c[i]; pos.push(x, y, z); thread.push(a, b, cell, kind); }
  };
  const disc = (x: number, z: number, r: number, y: number, cell: number, kind: number) =>
    quad([[x - r, y, z - r, -1, -1], [x - r, y, z + r, -1, 1], [x + r, y, z + r, 1, 1], [x + r, y, z - r, 1, -1]], cell, kind);
  for (const p of pools) disc(p.x, p.z, p.r, 0.022, p.cell, 2);
  for (const path of paths) {
    const { cell } = path;
    const curve = threadCurve(path);
    const n = Math.ceil(curve.getLength() / 0.45);
    const pts = curve.getSpacedPoints(n);
    const step = curve.getLength() / n, w = 0.2;
    const side = pts.map((_, i) => { const t = curve.getTangentAt(i / n); return [t.z * w, -t.x * w] as const; });
    for (let i = 0; i < n; i++) {
      const [a, b, sa, sb] = [pts[i], pts[i + 1], side[i], side[i + 1]];
      quad([[a.x + sa[0], 0.03, a.z + sa[1], i * step, 1], [b.x + sb[0], 0.03, b.z + sb[1], (i + 1) * step, 1], [b.x - sb[0], 0.03, b.z - sb[1], (i + 1) * step, -1], [a.x - sa[0], 0.03, a.z - sa[1], i * step, -1]], cell, 0);
    }
  }
  disc(center[0], center[1], wheel, 0.036, 0, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('thread', new THREE.Float32BufferAttribute(thread, 4));
  return g;
}

/** The inlay's material: dark grooves (alpha) and light on top of them (premultiplied), over the paving. */
export function threadMaterial(lights: SeamLights): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { seamTime: lights.time, seamFlow: lights.flow, seamOpen: lights.open, seamColor: lights.color });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 thread;
uniform float seamOpen[ ${GATES.length} ];
uniform vec3 seamColor[ ${GATES.length} ];
varying vec4 vThread;
varying float vSeamOpen;
varying vec3 vSeamColor;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vThread = thread;
vSeamOpen = seamOpen[ int( thread.z + 0.5 ) ];
vSeamColor = seamColor[ int( thread.z + 0.5 ) ];`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vThread;
varying float vSeamOpen;
varying vec3 vSeamColor;
uniform float seamTime;
uniform float seamFlow;
${NOISE}`)
      .replace('#include <color_fragment>', /* glsl */ `
{
  vec3 light = vec3( 0.0 );
  float groove = 0.0;
  const vec3 brass = vec3( 0.36, 0.2, 0.075 );
  if ( vThread.w < 0.5 ) {
    float b = vThread.y;
    float wear = seamNoise( vThread.xy * vec2( 2.3, 1.1 ) + vThread.z * 9.0 );
    groove = smoothstep( 1.0, 0.86, abs( b ) ) * 0.72;
    float w = sin( vThread.x * 6.2832 / 0.9 ) * 0.4;
    float braid = max( smoothstep( 0.2, 0.06, abs( b - w ) ), smoothstep( 0.2, 0.06, abs( b + w ) ) );
    float line = smoothstep( 0.1, 0.03, abs( abs( b ) - 0.86 ) );
    // Light leaves the fire and runs to the gate, one swell every five meters.
    float s = fract( vThread.x / 5.0 - seamFlow );
    float swell = smoothstep( 0.55, 1.0, s ) * smoothstep( 1.0, 0.94, s );
    vec3 lit = vSeamColor * ( braid * ( 0.42 + 1.1 * swell ) + 0.06 * swell * ( 1.0 - b * b ) ) * ${f(SEAM_WINDOW.thread)};
    light = mix( ( vSeamColor * 0.5 + 0.15 ) * braid * ${f(SEAM_WINDOW.threadSealed)}, lit, vSeamOpen ) + brass * line * ( 0.35 + 0.4 * wear );
  } else if ( vThread.w < 1.5 ) {
    float r = length( vThread.xy );
    float a = atan( vThread.y, vThread.x );
    // The wheel: two bands of brass, spokes between them, a woven ring inside.
    float bands = smoothstep( 0.02, 0.006, abs( r - 0.96 ) ) + smoothstep( 0.014, 0.004, abs( r - 0.84 ) ) + smoothstep( 0.014, 0.004, abs( r - 0.6 ) );
    float spokes = smoothstep( 0.012, 0.004, abs( sin( a * 14.0 ) ) * r / 14.0 ) * step( 0.6, r ) * step( r, 0.84 );
    float weft = max( smoothstep( 0.022, 0.008, abs( r - 0.72 - 0.085 * sin( a * 21.0 ) ) ), smoothstep( 0.022, 0.008, abs( r - 0.72 + 0.085 * sin( a * 21.0 ) ) ) );
    float ticks = smoothstep( 0.8, 0.95, abs( sin( a * 42.0 ) ) ) * step( 0.875, r ) * step( r, 0.93 );
    float in_ = step( r, 0.98 );
    groove = in_ * ( smoothstep( 0.6, 0.62, r ) * step( r, 0.84 ) * 0.62 + smoothstep( 0.845, 0.86, r ) * step( r, 0.95 ) * 0.4 );
    float wear = 0.6 + 0.5 * seamNoise( vThread.xy * 9.0 );
    light = in_ * ( brass * ( bands * 1.5 + spokes * 0.9 + ticks * 0.6 ) * wear + vec3( 1.0, 0.52, 0.2 ) * weft * ( 0.42 + 0.12 * sin( a * 3.0 - seamFlow * 6.2832 ) ) );
  } else {
    float r = length( vThread.xy );
    float fall = max( 0.0, 1.0 - r );
    light = vSeamColor * fall * fall * ( 0.8 + 0.4 * seamNoise( vThread.xy * 3.0 + seamTime * 0.12 ) ) * mix( ${f(SEAM_WINDOW.sealed)}, 1.0, vSeamOpen ) * ${f(SEAM_WINDOW.pool)};
  }
  diffuseColor = vec4( light * diffuseColor.rgb, groove );
}`)
      // The light is already weighted: no second multiplication by alpha.
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => 'kzs-seam-thread';
  return m;
}
