import { FACE_SHAPES, HERO_CLIP_FPS, HERO_CLIPS, SHARED_BONES, SOCKETS, type HeroAssetEntry } from '../data/heroAssets';

/**
 * Hero file validator (docs/characters/CHARACTER_ASSET_PIPELINE.md §8). Reads a binary glTF container with no
 * three.js and no browser, and checks it against the hero's entry: skeleton and sockets by name, both skinned
 * LODs within their triangle budgets, the three materials, the embedded palette, every clip at its length, the
 * face shapes on LOD0 only (resting at zero; none for a veiled hero), and the file size. It runs in `npm test` on every committed hero
 * file and in the game before a downloaded file is used; every failure is reported by name.
 */

type Json = Record<string, any>;

export interface Glb {
  json: Json;
  bin: Uint8Array | null;
}

export interface Size { width: number; height: number }

export interface HeroAssetStats {
  fileBytes: number;
  triangles: { lod0: number; lod1: number };
  bones: number;
  materials: string[];
  palette: Size | null;
  /** The three pictures of a sculpted hero; null for a palette hero. */
  surface: { color: Size | null; relief: Size | null; matter: Size | null } | null;
  /** Clip name → duration in seconds. */
  clips: Record<string, number>;
  faceShapes: string[];
}

export interface HeroAssetReport {
  ok: boolean;
  errors: string[];
  /** Null when the container itself cannot be read. */
  stats: HeroAssetStats | null;
}

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const MODE_TRIANGLES = 4;

class GlbError extends Error {}

/** Splits a GLB into its JSON and binary chunks; throws a readable error for anything else or a short file. */
export function readGlb(bytes: Uint8Array): Glb {
  if (bytes.length < 20) throw new GlbError('not a binary glTF (too short)');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) throw new GlbError('not a binary glTF (bad magic)');
  const version = view.getUint32(4, true);
  if (version !== 2) throw new GlbError(`unsupported glTF version ${version}`);
  const declared = view.getUint32(8, true);
  if (declared > bytes.length) throw new GlbError(`truncated: the header says ${declared} bytes, got ${bytes.length}`);
  const jsonLen = view.getUint32(12, true);
  if (view.getUint32(16, true) !== CHUNK_JSON) throw new GlbError('not a binary glTF (first chunk is not JSON)');
  if (20 + jsonLen > declared) throw new GlbError('truncated: the JSON chunk runs past the end');
  let json: Json;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen))) as Json;
  } catch {
    throw new GlbError('the JSON chunk does not parse');
  }
  let bin: Uint8Array | null = null;
  const binAt = 20 + jsonLen;
  if (binAt + 8 <= declared) {
    const binLen = view.getUint32(binAt, true);
    if (view.getUint32(binAt + 4, true) !== CHUNK_BIN) throw new GlbError('the second chunk is not BIN');
    if (binAt + 8 + binLen > declared) throw new GlbError('truncated: the binary chunk runs past the end');
    bin = bytes.subarray(binAt + 8, binAt + 8 + binLen);
  }
  return { json, bin };
}

const fmt = (n: number) => `${+n.toFixed(3)}`;

function triangles(json: Json, mesh: Json, name: string, errors: string[]): number {
  let total = 0;
  for (const p of mesh.primitives ?? []) {
    if ((p.mode ?? MODE_TRIANGLES) !== MODE_TRIANGLES) {
      errors.push(`${name} has a primitive that is not triangles`);
      continue;
    }
    const acc = json.accessors?.[p.indices ?? p.attributes?.POSITION];
    total += Math.floor((acc?.count ?? 0) / 3);
  }
  return total;
}

function pngSize(bin: Uint8Array | null, json: Json, image: Json): { width: number; height: number } | null {
  const bv = json.bufferViews?.[image.bufferView];
  if (!bin || !bv) return null;
  const at = bv.byteOffset ?? 0;
  const png = bin.subarray(at, at + (bv.byteLength ?? 0));
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.length < 24 || sig.some((b, i) => png[i] !== b)) return null;
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: v.getUint32(16, false), height: v.getUint32(20, false) };
}

/** Size of an embedded WebP (lossy, lossless or extended), or null. */
function webpSize(bin: Uint8Array | null, json: Json, image: Json): Size | null {
  const bv = json.bufferViews?.[image.bufferView];
  if (!bin || !bv || (bv.byteLength ?? 0) < 30) return null;
  const at = bin.byteOffset + (bv.byteOffset ?? 0);
  const v = new DataView(bin.buffer, at, bv.byteLength);
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return null;
  const kind = tag(12);
  if (kind === 'VP8 ') return { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff };
  if (kind === 'VP8L') {
    const b = v.getUint32(21, true);
    return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  const u24 = (o: number) => v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getUint8(o + 2) << 16);
  return kind === 'VP8X' ? { width: u24(24) + 1, height: u24(27) + 1 } : null;
}

/** A sculpted hero's pictures, read through the body material (never by their order in the file). */
function sculptedSurface(json: Json, bin: Uint8Array | null, entry: HeroAssetEntry, errors: string[]): NonNullable<HeroAssetStats['surface']> {
  const body = `${entry.hero}_body`;
  const m = (json.materials ?? []).find((x: Json) => x.name === body);
  const pbr = m?.pbrMetallicRoughness;
  const big = entry.budget.maxTextureSize ?? 0;
  const read = (what: string, ref: Json | undefined, limit: number): Size | null => {
    const texture = json.textures?.[ref?.index];
    const image = json.images?.[texture?.extensions?.EXT_texture_webp?.source ?? texture?.source];
    if (!image) {
      errors.push(`${body} has no ${what} picture`);
      return null;
    }
    const size = pngSize(bin, json, image) ?? webpSize(bin, json, image);
    if (!size) errors.push(`the ${what} picture is not an embedded PNG or WebP`);
    else if (Math.max(size.width, size.height) > limit) errors.push(`${what} picture is ${size.width}×${size.height}, budget ${limit}`);
    return size;
  };
  return {
    color: read('color', pbr?.baseColorTexture, big),
    relief: read('relief', m?.normalTexture, big),
    matter: read('matter', pbr?.metallicRoughnessTexture, entry.budget.maxMatterSize ?? 0),
  };
}

/** Validates one hero file against its entry. Never throws. */
export function validateHeroAsset(entry: HeroAssetEntry, bytes: Uint8Array): HeroAssetReport {
  let glb: Glb;
  try {
    glb = readGlb(bytes);
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : String(e)], stats: null };
  }
  const { json, bin } = glb;
  const errors: string[] = [];
  const b = entry.budget;
  const hero = entry.hero;
  const nodes: Json[] = json.nodes ?? [];

  if (json.asset?.version !== '2.0') errors.push(`asset version ${json.asset?.version} is not 2.0`);
  if (bytes.length > b.maxFileBytes) errors.push(`file is ${bytes.length} bytes, budget ${b.maxFileBytes}`);

  // Skeleton and sockets.
  const skins: Json[] = json.skins ?? [];
  if (skins.length === 0) errors.push('no skin');
  const joints = new Set<string>();
  let bones = 0;
  for (const s of skins) {
    bones = Math.max(bones, (s.joints ?? []).length);
    for (const j of s.joints ?? []) joints.add(nodes[j]?.name);
  }
  for (const name of SHARED_BONES) if (!joints.has(name)) errors.push(`missing bone ${name}`);
  for (const name of SOCKETS) if (!joints.has(name)) errors.push(`missing socket ${name}`);
  if (bones > b.maxBones) errors.push(`${bones} bones, budget ${b.maxBones}`);

  // LOD meshes.
  const tris = { lod0: 0, lod1: 0 };
  const lodMesh: (Json | null)[] = [null, null];
  for (const lod of [0, 1] as const) {
    const name = `${hero}_lod${lod}`;
    const n = nodes.find((x) => x.name === name && x.mesh !== undefined);
    if (!n) {
      errors.push(`missing mesh node ${name}`);
      continue;
    }
    if (n.skin === undefined) errors.push(`${name} is not skinned`);
    const mesh = json.meshes?.[n.mesh];
    if (!mesh) {
      errors.push(`${name} has no mesh`);
      continue;
    }
    lodMesh[lod] = mesh;
    const t = triangles(json, mesh, name, errors);
    tris[lod === 0 ? 'lod0' : 'lod1'] = t;
    const limit = lod === 0 ? b.lod0Triangles : b.lod1Triangles;
    if (t > limit) errors.push(`${name} has ${t} triangles, budget ${limit}`);
  }

  // Materials.
  const materials: string[] = (json.materials ?? []).map((m: Json) => String(m.name ?? ''));
  const expected = [`${hero}_body`, `${hero}_accent`, `${hero}_eyes`];
  if (materials.length > b.maxMaterials) errors.push(`${materials.length} materials, budget ${b.maxMaterials}`);
  for (const name of expected) if (!materials.includes(name)) errors.push(`missing material ${name}`);
  for (const name of materials) if (!expected.includes(name)) errors.push(`unexpected material ${name}`);

  // Pictures: a sculpted surface, or a palette.
  const images: Json[] = json.images ?? [];
  let palette: Size | null = null;
  const surface = entry.surface === 'sculpted' ? sculptedSurface(json, bin, entry, errors) : null;
  if (surface) { /* checked above */ } else if (images.length === 0) errors.push('missing palette image');
  else {
    palette = pngSize(bin, json, images[0]);
    if (!palette) errors.push('the palette image is not an embedded PNG');
    else if (Math.max(palette.width, palette.height) > b.maxPaletteSize) {
      errors.push(`palette is ${palette.width}×${palette.height}, budget ${b.maxPaletteSize}`);
    }
  }

  // Clips.
  const clips: Record<string, number> = {};
  for (const a of json.animations ?? []) {
    let d = 0;
    for (const s of a.samplers ?? []) d = Math.max(d, Number(json.accessors?.[s.input]?.max?.[0] ?? 0));
    clips[String(a.name)] = d;
  }
  const frame = 1 / HERO_CLIP_FPS + 1e-6;
  for (const c of HERO_CLIPS) {
    const d = clips[c.name];
    if (d === undefined) errors.push(`missing clip ${c.name}`);
    else if (Math.abs(d - c.length) > frame) errors.push(`clip ${c.name} lasts ${fmt(d)} s, expected ${fmt(c.length)} s`);
  }

  // Face shapes: LOD0 carries them all, resting at zero; LOD1 carries none. A veiled hero carries none at all.
  const faceShapes: string[] = [];
  const m0 = lodMesh[0];
  const veiled = entry.face === 'veil';
  if (m0 && veiled) {
    const names: string[] = m0.extras?.targetNames ?? [];
    faceShapes.push(...names);
    if (names.length > 0 || (m0.primitives ?? []).some((p: Json) => (p.targets ?? []).length > 0)) {
      errors.push(`${hero}_lod0 carries face shapes, but the hero is veiled`);
    }
  } else if (m0) {
    const names: string[] = m0.extras?.targetNames ?? [];
    faceShapes.push(...names);
    for (const name of FACE_SHAPES) if (!names.includes(name)) errors.push(`missing face shape ${name}`);
    const weights: number[] = m0.weights ?? [];
    weights.forEach((w, i) => { if (w !== 0) errors.push(`face shape ${names[i] ?? i} rests at ${fmt(w)}`); });
    for (const p of m0.primitives ?? []) {
      if ((p.targets ?? []).length !== names.length) errors.push(`${hero}_lod0 has a primitive without every face shape`);
    }
  }
  const m1 = lodMesh[1];
  if (m1 && ((m1.extras?.targetNames ?? []).length > 0 || (m1.primitives ?? []).some((p: Json) => (p.targets ?? []).length > 0))) {
    errors.push(`${hero}_lod1 carries face shapes`);
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: { fileBytes: bytes.length, triangles: tris, bones, materials, palette, surface, clips, faceShapes },
  };
}
