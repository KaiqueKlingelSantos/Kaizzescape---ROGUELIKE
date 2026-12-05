/**
 * Render quality presets (art bible §8, PERFORMANCE_REPORT). Every renderer cost that scales with a
 * preset lives here, so a preset is a data change. Particle caps and densities are in `VFX`
 * (artDirection.ts). Real-hardware frame times are still unmeasured (PERFORMANCE_REPORT §5).
 */
export type QualityPreset = 'low' | 'medium' | 'high';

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
};
