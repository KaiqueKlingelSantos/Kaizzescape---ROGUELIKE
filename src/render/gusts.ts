import * as THREE from 'three';
import { Tile, type TileMap } from '../world/tilemap';

/**
 * What lies loose on the floor answers a blast (docs/world-interaction/REACTIVE_ENVIRONMENT.md §3): grass is laid flat
 * and springs back, the rest is thrown up and comes down where it was. All in the vertex shader of the scatter's one
 * draw, so it costs no draw, no collision and no memory per frame.
 */

/** Rooted things bend (`bend`: meters at the tip); lying ones hop (`hop` high, for `hang` seconds, tipped by `turn` rad). */
export type LooseFeel = { bend: number; tall: number } | { hop: number; hang: number; turn: number };

export const GUST_RULES = {
  slots: 8,
  /** Blasts smaller than this (m) move nothing: a bolt's end is no wind. */
  least: 1,
  /** How far past the blast it is felt. */
  reachMul: 1.8,
  reachAdd: 1.2,
  /** The front's way out (m/s). */
  speed: 15,
  life: 2.4,
  /** Blasts this close in time (s) and place (m) are one. */
  sameTime: 0.12,
  samePlace: 0.8,
  /** The most places on the walls that shed dust for one blast. */
  wallSpots: 6,
} as const;

export class Gusts {
  /** x, z, reach, age; an age below 0 is a free slot. */
  private readonly slots = Array.from({ length: GUST_RULES.slots }, () => new THREE.Vector4(0, 0, 0, -1));
  readonly uniforms = { uKzsGusts: { value: this.slots }, uKzsWalk: { value: new THREE.Vector2(-999, -999) } };

  get alive(): number { let n = 0; for (const s of this.slots) if (s.w >= 0) n++; return n; }

  /** True when it is a blast of its own, not one more shot of the same storm. */
  blow(x: number, z: number, radius: number): boolean {
    if (radius < GUST_RULES.least) return false;
    const reach = radius * GUST_RULES.reachMul + GUST_RULES.reachAdd;
    let into = this.slots[0];
    for (const s of this.slots) {
      if (s.w >= 0 && s.w < GUST_RULES.sameTime && Math.abs(s.x - x) < GUST_RULES.samePlace && Math.abs(s.y - z) < GUST_RULES.samePlace) { s.z = Math.max(s.z, reach); return false; }
      if (into.w >= 0 && (s.w < 0 || s.w > into.w)) into = s;
    }
    into.set(x, z, reach, 0);
    return true;
  }

  update(dt: number, heroX: number, heroZ: number): void {
    for (const s of this.slots) if (s.w >= 0 && (s.w += dt) > GUST_RULES.life) s.w = -1;
    this.uniforms.uKzsWalk.value.set(heroX, heroZ);
  }
}

/** Where a blast of `radius` reaches a wall's face, into `out`; how many. Spread along the wall, not the first ones found. */
export function wallSpots(map: TileMap, x: number, y: number, radius: number, out: { x: number; y: number }[]): number {
  let seen = 0, n = 0;
  for (let ty = Math.floor(y - radius); ty <= y + radius; ty++) for (let tx = Math.floor(x - radius); tx <= x + radius; tx++) {
    if (map.get(tx, ty) !== Tile.Floor) continue;
    for (let d = 0; d < 4; d++) {
      const dx = d === 0 ? -1 : d === 1 ? 1 : 0, dy = d === 2 ? -1 : d === 3 ? 1 : 0;
      if (map.get(tx + dx, ty + dy) !== Tile.Wall) continue;
      const px = tx + 0.5 + dx * 0.42, py = ty + 0.5 + dy * 0.42;
      if ((px - x) ** 2 + (py - y) ** 2 > radius * radius) continue;
      const slot = n < out.length ? n++ : (seen * 7) % (out.length * 2);
      seen++;
      if (slot < out.length) { out[slot].x = px; out[slot].y = py; }
    }
  }
  return n;
}

const f = (n: number) => n.toFixed(4);

/** Makes an instanced scatter material answer `gusts`. Chains after an earlier patch (wind) and before the surface's. */
export function applyLoose(m: THREE.MeshStandardMaterial, feel: LooseFeel, gusts: Gusts): void {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  const perGust = 'bend' in feel
    ? `kPush += kD / max( kR, 0.05 ) * kNear * min( 1.0, kT * 16.0 ) * exp( -kT * 2.6 ) * cos( kT * 8.0 );`
    : `float kU = kT / ( ${f(feel.hang)} * ( 0.7 + 0.5 * kRand ) );
      if ( kU < 1.0 ) { kLift = max( kLift, kNear * ( 0.55 + 0.75 * kRand ) * ${f(feel.hop)} * 4.0 * kU * ( 1.0 - kU ) ); kTurn = max( kTurn, kNear * sin( kU * 3.14159 ) ); }
      else if ( kU < 1.45 ) { float kV = ( kU - 1.0 ) / 0.45; kLift = max( kLift, kNear * ${f(feel.hop * 0.16)} * 4.0 * kV * ( 1.0 - kV ) ); }`;
  const apply = 'bend' in feel
    ? `vec2 kW = kBase.xz - uKzsWalk;
  float kWr = length( kW );
  kPush += kW / max( kWr, 0.05 ) * smoothstep( 0.85, 0.25, kWr ) * 0.7;
  float kH = clamp( position.y / ${f(feel.tall)}, 0.0, 1.0 );
  float kLen = min( 1.0, length( kPush ) );
  transformed.xz += kPush * kH * kH * ${f(feel.bend)};
  transformed.y *= 1.0 - 0.55 * kLen * kH;`
    : `float kA = kTurn * ${f(feel.turn)} * ( kRand > 0.5 ? 1.0 : -1.0 );
  transformed.yz = mat2( cos( kA ), sin( kA ), -sin( kA ), cos( kA ) ) * transformed.yz;
  transformed.y += kLift / max( 0.05, length( instanceMatrix[ 1 ].xyz ) );`;
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    Object.assign(shader.uniforms, gusts.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uKzsGusts[ ${GUST_RULES.slots} ];\nuniform vec2 uKzsWalk;`)
      .replace('#include <project_vertex>', `#ifdef USE_INSTANCING
{
  vec3 kBase = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  float kRand = fract( sin( dot( kBase.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  vec2 kPush = vec2( 0.0 );
  float kLift = 0.0;
  float kTurn = 0.0;
  for ( int i = 0; i < ${GUST_RULES.slots}; i ++ ) {
    vec4 kG = uKzsGusts[ i ];
    vec2 kD = kBase.xz - kG.xy;
    float kR = length( kD );
    float kT = kG.w - kR / ${f(GUST_RULES.speed)};
    if ( kG.w < 0.0 || kR > kG.z || kT <= 0.0 ) continue;
    float kNear = 1.0 - kR / kG.z;
    kNear = kNear * ( 2.0 - kNear );
    ${perGust}
  }
  ${apply}
}
#endif
#include <project_vertex>`);
  };
  m.customProgramCacheKey = () => `${key}|kzs-loose-${JSON.stringify(feel)}`;
}
