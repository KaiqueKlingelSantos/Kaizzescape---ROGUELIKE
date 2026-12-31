import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACTOR_LOOK, BIOME_LOOK, ENVIRONMENT, hueSat, PULSES, STATUS_OVERLAY, VALUE_BANDS } from '../src/data/artDirection';
import { STATUS_IDS } from '../src/data/elements';
import { applyActorShader, createActorUniforms, DIFFUSE_TARGET, LIGHT_REACH_TARGET, RAMP_TARGET } from '../src/render/actorShader';
import { applyWind, buildDecalAtlas, decalMaterial } from '../src/render/envShaders';

type FakeShader = { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string };
const physical = (): FakeShader => ({ uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
const compileWith = (m: THREE.Material, shader: FakeShader): FakeShader => {
  m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
  return shader;
};

describe('actor master shader (Phase 3)', () => {
  it('every three.js hook the patches rely on still exists (fails loudly on a three.js upgrade)', () => {
    expect(THREE.ShaderChunk.lights_physical_pars_fragment).toContain(RAMP_TARGET);
    expect(THREE.ShaderChunk.lights_physical_pars_fragment).toContain(DIFFUSE_TARGET);
    const v = THREE.ShaderLib.physical.vertexShader;
    const f = THREE.ShaderLib.physical.fragmentShader;
    for (const hook of ['#include <common>', '#include <project_vertex>', '#include <begin_vertex>', '#include <uv_vertex>']) expect(v, hook).toContain(hook);
    for (const hook of ['#include <common>', '#include <clipping_planes_fragment>', '#include <emissivemap_fragment>', '#include <lights_physical_pars_fragment>']) expect(f, hook).toContain(hook);
  });

  it('injects ramp, rim, status overlay and dissolve, and binds the rig uniforms by reference', () => {
    const u = createActorUniforms(0xa9c4ff, 0.55);
    const m = new THREE.MeshStandardMaterial();
    applyActorShader(m, u);
    const s = compileWith(m, physical());
    expect(s.fragmentShader).toContain('kzsRamp( dotNL )');
    expect(s.fragmentShader).toContain('kzsRampIrradiance * diffuseBRDF');
    expect(s.fragmentShader).not.toContain(DIFFUSE_TARGET);
    // KZS-030: the specular keeps the physical irradiance (zero at dotNL = 0), never the lifted ramp.
    expect(s.fragmentShader).toContain('reflectedLight.directSpecular += irradiance * specularBRDF');
    expect(s.fragmentShader).not.toMatch(/directSpecular \+= kzsRampIrradiance/);
    expect(s.fragmentShader).toContain('discard');
    expect(s.fragmentShader).toContain('uKzsStatusAmount');
    expect(s.vertexShader).toContain('vKzsWorld');
    expect(s.uniforms.uKzsRimStrength).toBe(u.uKzsRimStrength);
    expect(s.uniforms.uKzsDissolve).toBe(u.uKzsDissolve);
    // Every actor material shares one program.
    const m2 = new THREE.MeshStandardMaterial();
    applyActorShader(m2, createActorUniforms(0xffffff, 1));
    expect(m2.customProgramCacheKey()).toBe(m.customProgramCacheKey());
  });

  it('a body with painted relief is lit by a near lamp as if it hung further off, so its own light never burns it white', () => {
    const chunk = THREE.ShaderChunk.lights_pars_begin;
    expect(chunk.indexOf(LIGHT_REACH_TARGET)).toBeGreaterThan(chunk.indexOf('void getPointLightInfo'));
    expect(chunk.indexOf(LIGHT_REACH_TARGET)).toBeLessThan(chunk.indexOf('void getSpotLightInfo'));
    const m = new THREE.MeshStandardMaterial();
    applyActorShader(m, createActorUniforms(0xffffff, 1));
    const f = compileWith(m, physical()).fragmentShader;
    expect(f).toMatch(/float lightDistance = length\( lVector \);\s*#ifdef USE_NORMALMAP\s*lightDistance = max\( lightDistance, [\d.]+ \);\s*#endif/);
    // The light over the hero's head falls on the hero no harder than on the floor at the hero's feet.
    const L = ACTOR_LOOK.playerLight;
    expect(ACTOR_LOOK.nearestLight).toBeGreaterThanOrEqual(L.height);
    expect(ACTOR_LOOK.nearestLight).toBeLessThan(L.distance / 2);
  });

  it('a hit flashes a body with painted relief through its own colors, so its forms survive', () => {
    const m = new THREE.MeshStandardMaterial();
    applyActorShader(m, createActorUniforms(0xffffff, 1));
    const f = compileWith(m, physical()).fragmentShader;
    expect(f).toMatch(/#elif defined\( USE_NORMALMAP \)\s*#define KZS_PAINTED\s*vec3 kzsOwn = diffuseColor\.rgb;/);
  });

  it('lights the edge of a body with painted relief in its own color, so cloth seen edge-on stays cloth', () => {
    const m = new THREE.MeshStandardMaterial();
    applyActorShader(m, createActorUniforms(0xffffff, 1));
    const f = compileWith(m, physical()).fragmentShader;
    expect(f).toMatch(/kzsEdge \*= mix\( vec3\( 1\.0 \), kzsOwn \* [\d.]+, [\d.]+ \);/);
    expect(f).toContain('totalEmissiveRadiance += kzsEdge * ( uKzsRimStrength * kzsFres );');
    // Part of the light keeps the hero's color: the darkest cloth still parts from a dark floor.
    expect(ACTOR_LOOK.rim.ownColor).toBeGreaterThan(0.3);
    expect(ACTOR_LOOK.rim.ownColor).toBeLessThan(0.9);
  });

  it('ramp keeps a lifted shadow band and stays a blend with the physical term', () => {
    const r = ACTOR_LOOK.ramp;
    expect(r.mix).toBeGreaterThan(0);
    expect(r.mix).toBeLessThan(1);
    expect(r.shadowLevel).toBeGreaterThanOrEqual(0.2);
    expect(r.shadowLevel).toBeLessThanOrEqual(0.5);
    expect(r.threshold - r.softness).toBeGreaterThanOrEqual(0);
  });

  it('every status has an overlay; priorities are unique; shared hues differ in motion', () => {
    const prio = new Set<number>();
    for (const id of STATUS_IDS) {
      const o = STATUS_OVERLAY[id];
      expect(o, id).toBeDefined();
      prio.add(o.priority);
    }
    expect(prio.size).toBe(STATUS_IDS.length);
    const byColor = new Map<number, number[]>();
    for (const id of STATUS_IDS) byColor.set(STATUS_OVERLAY[id].color, [...(byColor.get(STATUS_OVERLAY[id].color) ?? []), STATUS_OVERLAY[id].bandSpeed]);
    for (const [color, speeds] of byColor) expect(new Set(speeds).size, color.toString(16)).toBe(speeds.length);
  });

  it('glowing parts (fuse, boss core) animate only through pulse tokens (KZS-028, photosensitivity)', () => {
    const src = readFileSync(new URL('../src/render/entities.ts', import.meta.url), 'utf8');
    const lines = src.split('\n').filter((l) => /parts\.(fuse|core)\.scale/.test(l));
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) {
      expect(l, l.trim()).not.toMatch(/Math\.(sin|cos)\(/);
    }
    expect(src).toMatch(/pulse\(this\.time, 'fuseWindup'/);
    expect(PULSES.fuseWindup.hz).toBeLessThanOrEqual(3);
  });

  it('a boss has no flash over its body, so held casts never wash it white nor put its core out (KZS-029, KZS-107)', () => {
    const src = readFileSync('src/render/entities.ts', 'utf8');
    expect(src).toMatch(/const flash = v\.struck \? 0 : /);
    expect(src).toContain("struck: a.def?.archetype === 'boss' ? unstruck() : null");
  });

  it('status overlay keeps the albedo visible (small body tint) and the rim is the main read', () => {
    expect(ACTOR_LOOK.status.bodyTint).toBeLessThanOrEqual(0.25);
    expect(ACTOR_LOOK.status.rimStrength).toBeGreaterThan(ACTOR_LOOK.status.bodyTint);
    expect(ACTOR_LOOK.rim.enemyStrength).toBeLessThan(ACTOR_LOOK.rim.playerStrength);
  });
});

describe('environment materials (Phase 3)', () => {
  it('door frame, door body and hazard edges stay under their emissive caps', () => {
    for (const [id, look] of Object.entries(BIOME_LOOK)) {
      expect(look.materials.doorGlowIntensity * (1 + PULSES.doorRune.amplitude), id).toBeLessThanOrEqual(VALUE_BANDS.emissiveMax.door);
      expect(ENVIRONMENT.door.bodyEmissive, id).toBeLessThan(look.materials.decorGlowIntensity);
    }
    expect(ENVIRONMENT.hazardEdge.intensity).toBeLessThanOrEqual(VALUE_BANDS.emissiveMax.hazardEdge);
  });

  it('floor decal tints stay away from the hazard and blood reds (no gore read, hazards stay unique)', () => {
    const dist = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    for (const [id, look] of Object.entries(BIOME_LOOK)) {
      const m = look.materials;
      for (const [name, hex] of Object.entries({ moss: m.moss, dirt: m.dirt, leafLitter: m.leafLitter })) {
        expect(dist(hueSat(hex).h, hueSat(m.hazardEdge).h), `${id} ${name}`).toBeGreaterThanOrEqual(35);
        expect(dist(hueSat(hex).h, hueSat(m.hazardTile).h), `${id} ${name}`).toBeGreaterThanOrEqual(35);
      }
    }
  });

  it('wind patch reads the instance position and scales with height', () => {
    const m = new THREE.MeshStandardMaterial();
    applyWind(m, 0.12, 2.95);
    const s = compileWith(m, physical());
    expect(s.vertexShader).toContain('uKzsWindTime');
    expect(s.vertexShader).toContain('instanceMatrix');
    expect(s.uniforms.uKzsWindTime).toBeDefined();
  });

  it('decal atlas is deterministic and every cell has a visible but partial shape', () => {
    const a = buildDecalAtlas(64);
    const b = buildDecalAtlas(64);
    const da = a.image.data as Uint8Array;
    const db = b.image.data as Uint8Array;
    expect(Buffer.from(da).equals(Buffer.from(db))).toBe(true);
    const half = 32;
    for (let cell = 0; cell < 4; cell++) {
      let covered = 0;
      for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
        const px = x + (cell % 2) * half;
        const py = y + (cell >= 2 ? half : 0);
        if (da[(py * 64 + px) * 4 + 3] > 40) covered++;
      }
      const frac = covered / (half * half);
      expect(frac, `cell ${cell}`).toBeGreaterThan(0.02);
      expect(frac, `cell ${cell}`).toBeLessThan(0.85);
    }
    const m = decalMaterial(a, ENVIRONMENT.decals.opacity);
    const s = compileWith(m, physical());
    expect(s.vertexShader).toContain('aKzsAtlas');
    expect(m.depthWrite).toBe(false);
  });
});
