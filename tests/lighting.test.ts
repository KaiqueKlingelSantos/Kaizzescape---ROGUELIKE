import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIOME_LOOK, FEEDBACK, POST, relativeLuminance, VALUE_BANDS } from '../src/data/artDirection';
import { BIOME_BY_ID } from '../src/data/biomes';
import { RENDER_PRESETS } from '../src/data/quality';
import { installHeightFog, setHeightFog } from '../src/render/heightFog';
import { roomMood } from '../src/render/mood';

/** Darker of the biome's two floor tile tokens: the value the boundary must stay under. */
function playFloor(id: string): number {
  const p = BIOME_BY_ID.get(id)?.palette;
  if (!p) throw new Error(`no biome palette for ${id}`);
  return Math.min(relativeLuminance(p.floorA), relativeLuminance(p.floorB));
}

describe('lighting and atmosphere tokens (Phase 2)', () => {
  it('height fog never reaches the play floor and the mist stays darker than the floor', () => {
    for (const [id, look] of Object.entries(BIOME_LOOK)) {
      expect(look.fog.heightTop, id).toBeLessThanOrEqual(0);
      expect(look.fog.heightDensity, id).toBeGreaterThan(0);
      expect(look.fog.heightDensity, id).toBeLessThan(1);
      // WORLD_BOUNDARY_SYSTEM §2: the mist stays darker than this biome's own play floor.
      expect(relativeLuminance(look.fog.height), id).toBeLessThan(playFloor(id) * VALUE_BANDS.environment.boundary.mistToFloorMax);
      expect(look.fog.near, id).toBeLessThan(look.fog.far);
    }
  });

  it('the ground beyond the rooms is darker than the play floor but never near-black (WORLD_BOUNDARY_SYSTEM §2)', () => {
    const b = VALUE_BANDS.environment.boundary;
    for (const [id, look] of Object.entries(BIOME_LOOK)) {
      expect(look.terrain.groundY, id).toBeLessThan(0);
      expect(relativeLuminance(look.terrain.ground), id).toBeGreaterThanOrEqual(b.groundMin);
      expect(relativeLuminance(look.terrain.ground), id).toBeLessThanOrEqual(playFloor(id) * b.groundToFloorMax);
      expect(relativeLuminance(look.fog.color), id).toBeGreaterThanOrEqual(b.fogMin);
      expect(look.terrain.groundVariation, id).toBeLessThan(0.5);
      expect(look.terrain.wallOcclusion * 8, id).toBeLessThan(0.5); // a fully enclosed tile keeps half its value
    }
  });

  it('key is the strongest light, the rim supports it, and the vignette stays subtle in every mood', () => {
    for (const [id, look] of Object.entries(BIOME_LOOK)) {
      expect(look.light.rimIntensity, id).toBeLessThan(look.light.keyIntensity);
      // The rim comes from the opposite side of the key (behind the subject).
      expect(Math.sign(look.light.rimOffset[0]), id).toBe(-Math.sign(look.light.keyOffset[0]));
      expect(look.grade.vignette, id).toBeLessThanOrEqual(0.4);
      for (const [mood, m] of Object.entries(look.moods)) {
        expect(look.grade.vignette * m.vignette, `${id} ${mood}`).toBeLessThanOrEqual(0.5);
        expect(m.exposure, `${id} ${mood}`).toBeGreaterThan(0.85);
        expect(m.exposure, `${id} ${mood}`).toBeLessThan(1.15);
        expect(m.tintAmount, `${id} ${mood}`).toBeLessThanOrEqual(0.1);
      }
    }
  });

  it('chromatic aberration is small, edge-only and decays within a second', () => {
    expect(POST.aberration.maxOffset).toBeLessThanOrEqual(0.006);
    expect(POST.aberration.decayPerSecond).toBeGreaterThanOrEqual(1);
    // Kills, the player's hurt and boss phases moved to the feedback tiers in Phase 6 (art bible §8.2).
    const kicks = [POST.aberration.reaction, FEEDBACK.tiers.bossPhase.aberration, FEEDBACK.tiers.playerHurt.aberration,
      FEEDBACK.tiers.eliteKill.aberration, FEEDBACK.tiers.bossKill.aberration];
    for (const k of kicks) {
      expect(k).toBeGreaterThan(0);
      expect(k).toBeLessThanOrEqual(1);
    }
  });

  it('quality presets scale monotonically and only presets with a shadow map cast shadows', () => {
    const order = ['low', 'medium', 'high'] as const;
    for (let i = 1; i < order.length; i++) {
      expect(RENDER_PRESETS[order[i]].pixelRatioCap).toBeGreaterThanOrEqual(RENDER_PRESETS[order[i - 1]].pixelRatioCap);
      expect(RENDER_PRESETS[order[i]].resolutionMul).toBeGreaterThanOrEqual(RENDER_PRESETS[order[i - 1]].resolutionMul);
    }
    for (const p of Object.values(RENDER_PRESETS)) expect(p.shadows).toBe(p.shadowMapSize > 0);
  });
});

describe('height fog shader patch', () => {
  it('adds shared uniforms that survive three.js uniform cloning (one update reaches every material)', () => {
    installHeightFog();
    const patched = Object.values(THREE.ShaderLib).filter((s) => 'fogColor' in s.uniforms);
    expect(patched.length).toBeGreaterThanOrEqual(5);
    for (const s of patched) expect(s.uniforms.kzsHeightFog).toBeDefined();
    // three.js clones ShaderLib uniforms per material; plain objects must stay shared by reference.
    const a = THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms);
    const b = THREE.UniformsUtils.clone(THREE.ShaderLib.lambert.uniforms);
    expect(a.kzsHeightFog.value).toBe(b.kzsHeightFog.value);
    setHeightFog(0x1b3a3a, 0.6, 0.9, 0);
    expect(a.kzsHeightFog.value.x).toBeCloseTo(0.6);
    expect(b.kzsHeightFogColor.value.g).toBeGreaterThan(0);
    expect(THREE.ShaderChunk.fog_fragment).toContain('kzsHeightFactor');
    expect(THREE.ShaderChunk.fog_vertex).toContain('vKzsWorldY');
  });
});

describe('room mood', () => {
  const base = { roomType: 'combat', roomPhase: 'active' as const, bossPhase: 0, clearedTimer: 0 };
  it('picks boss > combat > relief > explore', () => {
    expect(roomMood({ ...base, roomType: null, roomPhase: null })).toBe('explore');
    expect(roomMood(base)).toBe('combat');
    expect(roomMood({ ...base, roomPhase: 'cleared', clearedTimer: 2 })).toBe('cleared');
    expect(roomMood({ ...base, roomPhase: 'cleared', clearedTimer: 0 })).toBe('explore');
    expect(roomMood({ ...base, roomType: 'boss', bossPhase: 2 })).toBe('boss');
    expect(roomMood({ ...base, roomType: 'boss', bossPhase: 3 })).toBe('bossPhase3');
    expect(roomMood({ ...base, roomType: 'boss', roomPhase: 'cleared', clearedTimer: 3 })).toBe('cleared');
  });
});
