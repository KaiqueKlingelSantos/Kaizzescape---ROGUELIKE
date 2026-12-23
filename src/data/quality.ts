/**
 * Render quality presets (art bible §8, PERFORMANCE_REPORT). Every renderer cost that scales with a
 * preset lives here, so a preset is a data change. Particle caps and densities are in `VFX`
 * (artDirection.ts). Real-hardware frame times are still unmeasured (PERFORMANCE_REPORT §5).
 */
export type QualityPreset = 'low' | 'medium' | 'high' | 'ultra';

/** The presets in ascending cost: settings list order and save validation. */
export const QUALITY_PRESETS: readonly QualityPreset[] = ['low', 'medium', 'high', 'ultra'];

export interface RenderPreset {
  /** Upper bound for the device pixel ratio. */
  pixelRatioCap: number;
  /** Multiplies the internal resolution on top of the player's resolution scale. */
  resolutionMul: number;
  bloom: boolean;
  /** Bloom runs at this fraction of the canvas resolution. */
  bloomResolution: number;
  shadows: boolean;
  shadowMapSize: number;
}

export const RENDER_PRESETS: Record<QualityPreset, RenderPreset> = {
  low: { pixelRatioCap: 1.5, resolutionMul: 0.75, bloom: false, bloomResolution: 0.5, shadows: false, shadowMapSize: 0 },
  medium: { pixelRatioCap: 1.5, resolutionMul: 1, bloom: true, bloomResolution: 0.5, shadows: false, shadowMapSize: 0 },
  high: { pixelRatioCap: 2, resolutionMul: 1, bloom: true, bloomResolution: 0.5, shadows: true, shadowMapSize: 2048 },
  // Ultra spends on sharpness, not on more geometry: bloom at three quarters of the canvas (softer halos,
  // no shimmer on thin threads), a 4096 shadow map (crisper contact shadows) and the particle headroom of
  // `VFX.particleCap.ultra`. It draws the same objects as High, so its draw budget is High's.
  ultra: { pixelRatioCap: 2, resolutionMul: 1, bloom: true, bloomResolution: 0.75, shadows: true, shadowMapSize: 4096 },
};

/**
 * Draw-call ceiling per frame for each preset, on the worst scene of every biome (`node e2e/renderstats.mjs
 * --check` fails above it; the debug overlay shows the live count against it). These are regression
 * ceilings set from the measured worst case plus headroom (PERFORMANCE_REPORT §7.16), not limits derived
 * from real hardware: what a Steam Deck or an integrated GPU sustains is still unmeasured. High and Ultra
 * draw every shadow caster a second time, hence their higher ceiling.
 */
export const DRAW_BUDGET: Record<QualityPreset, number> = { low: 180, medium: 195, high: 280, ultra: 280 };

/**
 * Triangle ceiling per frame, shadow pass included (docs/visual-overhaul/RENDER_BUDGET.md). Also a regression ceiling:
 * the sculpted Forest's worst measured scene plus about 20 %, enforced by the same `--check`.
 */
export const TRIANGLE_BUDGET: Record<QualityPreset, number> = { low: 220_000, medium: 340_000, high: 500_000, ultra: 500_000 };
