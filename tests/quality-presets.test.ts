import { describe, expect, it } from 'vitest';
import { VFX } from '../src/data/artDirection';
import { DRAW_BUDGET, QUALITY_PRESETS, RENDER_PRESETS, TRIANGLE_BUDGET } from '../src/data/quality';
import { defaultProfile, MemoryStore, SaveStore } from '../src/save/save';
import { STRING_TABLES as STRINGS } from '../src/ui/i18n';

// Phase 8: four render presets (Low, Medium, High, Ultra), each a data row, with a draw-call ceiling the
// render workload check (`node e2e/renderstats.mjs --check`) enforces on the worst scene of every biome.
describe('quality presets (Phase 8)', () => {
  it('are Low, Medium, High and Ultra, in that order, each with render, particle and draw-budget data', () => {
    expect(QUALITY_PRESETS).toEqual(['low', 'medium', 'high', 'ultra']);
    for (const q of QUALITY_PRESETS) {
      expect(RENDER_PRESETS[q], q).toBeDefined();
      expect(VFX.particleCap[q], q).toBeGreaterThan(0);
      expect(VFX.density[q], q).toBeGreaterThan(0);
      expect(DRAW_BUDGET[q], q).toBeGreaterThan(0);
      expect(TRIANGLE_BUDGET[q], q).toBeGreaterThan(0);
    }
  });

  it('never gets cheaper going up: resolution, bloom resolution, shadow map, particles and draw budget', () => {
    for (let i = 1; i < QUALITY_PRESETS.length; i++) {
      const a = RENDER_PRESETS[QUALITY_PRESETS[i - 1]];
      const b = RENDER_PRESETS[QUALITY_PRESETS[i]];
      expect(b.pixelRatioCap).toBeGreaterThanOrEqual(a.pixelRatioCap);
      expect(b.resolutionMul).toBeGreaterThanOrEqual(a.resolutionMul);
      expect(b.bloomResolution).toBeGreaterThanOrEqual(a.bloomResolution);
      expect(b.shadowMapSize).toBeGreaterThanOrEqual(a.shadowMapSize);
      expect(DRAW_BUDGET[QUALITY_PRESETS[i]]).toBeGreaterThanOrEqual(DRAW_BUDGET[QUALITY_PRESETS[i - 1]]);
      expect(TRIANGLE_BUDGET[QUALITY_PRESETS[i]]).toBeGreaterThanOrEqual(TRIANGLE_BUDGET[QUALITY_PRESETS[i - 1]]);
    }
  });

  it('Ultra is more than High: sharper bloom, a bigger shadow map, more particles', () => {
    expect(RENDER_PRESETS.ultra.bloomResolution).toBeGreaterThan(RENDER_PRESETS.high.bloomResolution);
    expect(RENDER_PRESETS.ultra.shadowMapSize).toBeGreaterThan(RENDER_PRESETS.high.shadowMapSize);
    expect(VFX.particleCap.ultra).toBeGreaterThan(VFX.particleCap.high);
    expect(RENDER_PRESETS.ultra.bloom && RENDER_PRESETS.ultra.shadows).toBe(true);
  });

  it('every preset has a settings label in English and Portuguese', () => {
    for (const lang of ['en', 'pt'] as const) {
      for (const q of QUALITY_PRESETS) expect(STRINGS[lang][`settings.quality.${q}`], `${lang} ${q}`).toBeTruthy();
    }
  });

  it('a saved Ultra preset loads back; an unknown one falls back to the default', () => {
    const store = new MemoryStore();
    const saves = new SaveStore(store);
    const p = defaultProfile();
    p.settings.quality = 'ultra';
    saves.save(p);
    expect(new SaveStore(store).load().settings.quality).toBe('ultra');
    (p.settings as { quality: string }).quality = 'cinematic';
    saves.save(p);
    expect(new SaveStore(store).load().settings.quality).toBe(defaultProfile().settings.quality);
  });
});
