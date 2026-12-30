import * as THREE from 'three';
import { GEAR_BY_ID } from '../data/gear';
import { WORN_LOOK } from '../data/gearVfx';
import { HERO_ASSETS } from '../data/heroAssets';
import { RARITIES, type Rarity } from '../data/sigils';
import { applyActorShader, type ActorUniforms } from './actorShader';
import type { HeroRig } from './heroAssets';
import { std, track } from './models';

/**
 * Helmets, armour, gloves, boots, amulets and rings on the body of the hero (docs/equipment/VISUAL_PROJETO.md). Every hero has one file
 * of pieces cut to that very body and painted by `art/blender/export_worn.py`: "KZW2", the length of a JSON index, the index, then per
 * piece its positions (int16 of `size`), normals (int8), places in the pictures (uint16), four bones (uint8, into the index's list) and
 * their weights (uint8, 255 in all) to a corner, its triangles (uint16; the last `rare` are worn only from rare on) and the triangles of
 * the body it covers (uint16); then three pictures all pieces share. What is worn is one mesh over the hero's own bones: one draw,
 * nothing to do per frame.
 */
export interface WornModel {
  position: Float32Array;
  normal: Float32Array;
  uv: Uint16Array;
  joint: Uint8Array;
  weight: Uint8Array;
  index: Uint16Array;
  /** How many of the triangles, at the end of the list, only the rare have. */
  rare: number;
  hide: Uint16Array;
}
export type WornPicture = 'color' | 'relief' | 'matter';
export interface WornModels {
  bones: readonly string[];
  models: ReadonlyMap<string, WornModel>;
  /** The pictures as files (webp). */
  pictures: Readonly<Record<WornPicture, Uint8Array>>;
  /** The pictures as textures, once `paintWorn` has read them. */
  look: Record<WornPicture, THREE.Texture> | null;
}
/** A piece to wear: what it is and how rare. */
export interface WornPiece { def: string; rarity: Rarity }

export const wornFile = (hero: string): string => `models/worn/${hero}.bin`;

const MAGIC = 0x32575a4b;
const up4 = (n: number): number => (n + 3) & ~3;

export function parseWornFile(bytes: Uint8Array): WornModels {
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const view = new DataView(data);
  if (data.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error('not a worn gear file');
  const start = 8 + view.getUint32(4, true);
  if (start > data.byteLength) throw new Error('worn gear file cut short');
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, start - 8))) as {
    bones: string[]; looks: Record<WornPicture, { at: number; bytes: number }>;
    models: Record<string, { at: number; verts: number; tris: number; rare: number; size: number; hide: number }>;
  };
  const models = new Map<string, WornModel>();
  for (const [key, e] of Object.entries(head.models)) {
    let at = start + e.at;
    const next = (length: number): number => { const here = at; at += up4(length); return here; };
    const n = e.verts;
    const [p, q, u, t, j, w, h] = [next(n * 6), next(n * 3), next(n * 4), next(e.tris * 6), next(n * 4), next(n * 4), next(e.hide * 2)];
    if (at > data.byteLength) throw new Error(`worn gear file cut short at ${key}`);
    models.set(`gear.${key}`, {
      position: Float32Array.from(new Int16Array(data, p, n * 3), (v) => (v / 32767) * e.size),
      normal: Float32Array.from(new Int8Array(data, q, n * 3), (v) => v / 127),
      uv: new Uint16Array(data, u, n * 2),
      index: new Uint16Array(data, t, e.tris * 3),
      rare: e.rare,
      joint: new Uint8Array(data, j, n * 4),
      weight: new Uint8Array(data, w, n * 4),
      hide: new Uint16Array(data, h, e.hide),
    });
  }
  const picture = (k: WornPicture): Uint8Array => {
    const { at, bytes: n } = head.looks[k];
    if (start + at + n > data.byteLength) throw new Error(`worn gear file cut short at ${k}`);
    return new Uint8Array(data, start + at, n);
  };
  return { bones: head.bones, models, pictures: { color: picture('color'), relief: picture('relief'), matter: picture('matter') }, look: null };
}

/** Reads the pictures of a file into textures (browser only). */
export async function paintWorn(file: WornModels): Promise<WornModels> {
  const read = async (k: WornPicture): Promise<THREE.Texture> => {
    const img = await createImageBitmap(new Blob([file.pictures[k] as BlobPart], { type: 'image/webp' }), { imageOrientation: 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const t = new THREE.Texture(img);
    t.flipY = false;
    t.colorSpace = k === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  const [color, relief, matter] = await Promise.all([read('color'), read('relief'), read('matter')]);
  file.look = { color, relief, matter };
  return file;
}

/** Lets go of the pictures of a file nobody wears any more. */
export function forgetWorn(file: WornModels): void {
  if (!file.look) return;
  for (const t of Object.values(file.look)) {
    (t.image as ImageBitmap | undefined)?.close?.();
    t.dispose();
  }
  file.look = null;
}

/** The light that passes over a piece as it is put on: 0 at the feet, 1 past the head. */
export interface WornSweep { value: number }

const glsl = (n: number): string => n.toFixed(3);

/**
 * The material of what is worn: the shader of every actor over the pictures of the file. The relief picture carries the slope in red and
 * green and the piece's own light in blue; the matter picture has in red the metal that takes the color of the rarity (`aTrim`: its
 * square root, and how much it glows; black leaves the metal as painted).
 */
export function applyWornShader(m: THREE.MeshStandardMaterial, u: ActorUniforms, sweep: WornSweep = { value: 2 }): void {
  applyActorShader(m, u);
  const actor = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    actor.call(m, shader, renderer);
    shader.uniforms.uKzsSweep = sweep;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTrim;\nvarying vec4 vKzsTrim;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKzsTrim = aTrim;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vKzsTrim;\nuniform float uKzsSweep;')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
float kzsLit = 0.0;
#ifdef USE_METALNESSMAP
{
  float metal = texelMetalness.r * step( 0.01, vKzsTrim.r + vKzsTrim.g + vKzsTrim.b );
  float own = dot( diffuseColor.rgb, vec3( 0.21, 0.72, 0.07 ) ) / ${glsl(WORN_LOOK.trimLight)};
  diffuseColor.rgb = mix( diffuseColor.rgb, vKzsTrim.rgb * vKzsTrim.rgb * min( own, 1.8 ), metal );
  kzsLit = metal * vKzsTrim.a;
}
#endif`)
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE
{
  vec3 kzsRelief = texture2D( normalMap, vNormalMapUv ).xyz;
  vec3 mapN = vec3( kzsRelief.xy * 2.0 - 1.0, 0.0 );
  mapN.z = sqrt( max( 0.04, 1.0 - dot( mapN.xy, mapN.xy ) ) );
  mapN.xy *= normalScale;
  normal = normalize( tbn * mapN );
  kzsLit = max( kzsLit, smoothstep( 0.06, 0.9, kzsRelief.z ) );
}
#endif`)
      .replace('kzsEdge * ( uKzsRimStrength * kzsFres )', 'kzsEdge * ( uKzsRimStrength * kzsFres * 0.5 )')
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * kzsLit * ${glsl(WORN_LOOK.light)};
outgoingLight += mix( vec3( 1.0 ), uKzsRimColor, 0.5 ) * ${glsl(WORN_LOOK.sweep.light)} * smoothstep( ${glsl(WORN_LOOK.sweep.width)}, 0.0, abs( vKzsLocal.y - uKzsSweep * ${glsl(WORN_LOOK.sweep.height)} ) );
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'kzs-worn-2';
}

interface Outfit { mesh: THREE.SkinnedMesh; bare: { mesh: THREE.SkinnedMesh; geometry: THREE.BufferGeometry }[]; sweep: WornSweep }
const outfits = new WeakMap<HeroRig, Outfit>();

/** Debug: what each dressed hero under `root` has on, piece by piece. */
export function wornUnder(root: THREE.Object3D): Array<{ pieces: string[]; triangles: number }> {
  const out: Array<{ pieces: string[]; triangles: number }> = [];
  root.traverse((o) => { if (o.name === 'worn') out.push({ pieces: o.userData.pieces, triangles: (o as THREE.Mesh).geometry.index!.count / 3 }); });
  return out;
}

/** Takes everything off and lets go of it. Also called with the hero's own disposal (`disposeRig`). */
export function undress(rig: HeroRig): void {
  const o = outfits.get(rig);
  if (!o) return;
  outfits.delete(rig);
  const mat = o.mesh.material as THREE.MeshStandardMaterial;
  o.mesh.removeFromParent();
  o.mesh.geometry.dispose();
  mat.dispose();
  for (const { mesh, geometry } of o.bare) {
    // The attributes are the hero file's: only the shorter list of triangles is ours.
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }
  rig.skinned.splice(rig.skinned.indexOf(o.mesh), 1);
  rig.materials.splice(rig.materials.indexOf(mat), 1);
}

/** The light over what the hero has on: write `value` from 0 to 1 as it is put on. Null when nothing is worn. */
export const sweepOf = (rig: HeroRig): WornSweep | null => outfits.get(rig)?.sweep ?? null;

const hue = new THREE.Color();
const RARE = RARITIES.indexOf('rare');

/** Dresses the hero in `pieces`, over whatever was worn before. `uniforms`: those of the actor, so clothes flash and fade with the body. */
export function dress(rig: HeroRig, file: WornModels, pieces: readonly WornPiece[], uniforms?: ActorUniforms): void {
  undress(rig);
  // An amulet lies over whatever is on the trunk: it has a fit for each.
  const trunk = pieces.find((p) => GEAR_BY_ID.get(p.def)?.slot === 'body')?.def.slice(5);
  const on = pieces.flatMap((p) => {
    const m = file.models.get(`${p.def}@${trunk}`) ?? file.models.get(p.def);
    return m ? [{ m, rarity: p.rarity, count: m.index.length - (RARITIES.indexOf(p.rarity) < RARE ? m.rare * 3 : 0) }] : [];
  });
  const body = rig.skinned.find((s) => s.material === rig.materials[0]);
  if (!on.length || !body) return;

  const n = on.reduce((s, o) => s + o.m.uv.length / 2, 0), k = on.reduce((s, o) => s + o.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Uint16Array(n * 2), trim = new Uint8Array(n * 4);
  const joint = new Uint8Array(n * 4), weight = new Uint8Array(n * 4), index = new Uint16Array(k);
  const bones = body.skeleton.bones, to = file.bones.map((b) => Math.max(0, bones.findIndex((x) => x.name === b)));
  let v = 0, i = 0;
  for (const { m, rarity, count } of on) {
    const corners = m.uv.length / 2, look = WORN_LOOK.trim[rarity];
    pos.set(m.position, v * 3);
    nor.set(m.normal, v * 3);
    uv.set(m.uv, v * 2);
    weight.set(m.weight, v * 4);
    for (let q = 0; q < corners * 4; q++) joint[v * 4 + q] = to[m.joint[q]];
    if (look) {
      hue.setHex(look.color);
      const c = [Math.sqrt(hue.r) * 255, Math.sqrt(hue.g) * 255, Math.sqrt(hue.b) * 255, look.glow * 255];
      for (let q = 0; q < corners; q++) trim.set(c, (v + q) * 4);
    }
    for (let q = 0; q < count; q++) index[i + q] = m.index[q] + v;
    v += corners;
    i += count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setAttribute('aTrim', new THREE.BufferAttribute(trim, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(joint, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));

  const S = HERO_ASSETS.sculpted, sweep: WornSweep = { value: 2 };
  const mat = std(0xffffff, { roughness: 1, metalness: S.metalness, normalScale: new THREE.Vector2(S.relief, S.relief), side: THREE.DoubleSide, flatShading: false });
  if (file.look) {
    mat.map = file.look.color;
    mat.normalMap = file.look.relief;
    mat.roughnessMap = mat.metalnessMap = file.look.matter;
  }
  if (uniforms) applyWornShader(mat, uniforms, sweep);
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.name = 'worn';
  mesh.userData.pieces = pieces.filter((p) => file.models.has(p.def)).map((p) => `${p.def}:${p.rarity}`);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  body.parent!.add(mesh);
  mesh.position.copy(body.position);
  mesh.quaternion.copy(body.quaternion);
  mesh.scale.copy(body.scale);
  mesh.bind(body.skeleton, body.bindMatrix);
  track(rig, mat);
  rig.skinned.push(mesh);

  // What the clothes cover is left out of the painted body, of its lights and of its eyes, counted in that order.
  const bare: Outfit['bare'] = [];
  const hide = new Set(on.flatMap((o) => [...o.m.hide]));
  let first = 0;
  if (!rig.close) for (const m of rig.materials.slice(0, 3)) {
    const part = rig.skinned.find((s) => s.material === m);
    if (!part) break;
    const geometry = part.geometry, count = geometry.index!.count / 3;
    const mine = new Set([...hide].filter((t) => t >= first && t < first + count).map((t) => t - first));
    if (mine.size) {
      bare.push({ mesh: part, geometry });
      part.geometry = without(geometry, mine);
    }
    first += count;
  }
  outfits.set(rig, { mesh, bare, sweep });
}

/** The same corners, without some triangles. */
function without(g: THREE.BufferGeometry, hide: ReadonlySet<number>): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
  out.morphAttributes = g.morphAttributes;
  out.morphTargetsRelative = g.morphTargetsRelative;
  const from = g.index!.array, to = from.slice(0, from.length - hide.size * 3);
  let k = 0;
  for (let t = 0; t < from.length / 3; t++) if (!hide.has(t)) { to[k++] = from[t * 3]; to[k++] = from[t * 3 + 1]; to[k++] = from[t * 3 + 2]; }
  out.setIndex(new THREE.BufferAttribute(to, 1));
  return out;
}
