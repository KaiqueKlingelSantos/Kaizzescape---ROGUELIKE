import * as THREE from 'three';
import { hdrFor } from '../data/artDirection';
import { MATTER_OF } from '../data/boltVfx';
import type { ElementId } from '../data/elements';
import { lookOf } from '../data/harmony';

/**
 * The colors of every matter and every pair, for meshes that draw many casts at once (boltView.ts, strandView.ts): five
 * texels to a look (light, body, dark, second matter, energy), one row for each matter and second matter. Read in the vertex
 * program, so a pixel pays nothing for it.
 */
const N = MATTER_OF.length;
const NUMBER = new Map<ElementId | 'raw', number>(MATTER_OF.map((id, i) => [id, i]));
/** The numbers of a cast's two matters; the second is 0 when there is none. The last element woven in leads. */
export const leadNumber = (els: readonly ElementId[]): number => NUMBER.get(els.length ? els[els.length - 1] : 'raw')!;
export const kinNumber = (els: readonly ElementId[]): number => (els.length > 1 && els[0] !== els[els.length - 1] ? NUMBER.get(els[0])! : 0);

export const LOOK_VARYINGS = /* glsl */ `
flat varying vec3 vHot;
flat varying vec3 vBody;
flat varying vec3 vEdge;
flat varying vec3 vKin;
flat varying vec3 vBond;`;
export const LOOK_READ = /* glsl */ `
uniform sampler2D uLooks;
void readLook( int lead, int kin ) {
  int row = lead * ${N} + kin;
  vHot = texelFetch( uLooks, ivec2( 0, row ), 0 ).rgb;
  vBody = texelFetch( uLooks, ivec2( 1, row ), 0 ).rgb;
  vEdge = texelFetch( uLooks, ivec2( 2, row ), 0 ).rgb;
  vKin = texelFetch( uLooks, ivec2( 3, row ), 0 ).rgb;
  vBond = texelFetch( uLooks, ivec2( 4, row ), 0 ).rgb;
}`;

export function lookTexture(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Float32Array(5 * N * N * 4), 5, N * N, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  return t;
}

const C = new THREE.Color();
/** Fills the texture at these strengths of light (called when a setting changes, never per frame). */
export function dressLooks(t: THREE.DataTexture, hot: number, body: number): void {
  const data = t.image.data as Float32Array;
  MATTER_OF.forEach((lead, i) => MATTER_OF.forEach((kin, j) => {
    const look = lookOf(lead === 'raw' ? null : lead, kin === 'raw' ? null : kin);
    const put = (x: number, hex: number, k: number): void => { C.setHex(hex).multiplyScalar(k); data.set([C.r, C.g, C.b, 1], ((i * N + j) * 5 + x) * 4); };
    put(0, look.hot, hdrFor(look.hot, hot));
    put(1, look.body, body);
    put(2, look.edge, 1);
    put(3, look.kin ?? look.body, body);
    put(4, look.bond ?? look.hot, hdrFor(look.bond ?? look.hot, hot));
  }));
  t.needsUpdate = true;
}
