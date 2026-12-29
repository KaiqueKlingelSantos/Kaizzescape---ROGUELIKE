/** A painting: a palette and the GLSL that lays the scene down (`brush.ts` is the brush). The sigils are not made here: see `art/blender/sigils/`. */
export interface PaintScene {
  /** Palette A and, for a second voice, palette B: background, body, light. */
  pal: PaletteId;
  pal2?: PaletteId;
  body: string;
}

export type PaletteId = 'weave' | 'fire' | 'ice' | 'lightning' | 'poison' | 'arcane' | 'shadow' | 'light' | 'nature' | 'blood' | 'gravity' | 'gold' | 'steel';

/** Linear-light colors: deep background, body, light. Warm palettes stand on a cold `back`, so the light reads as light. */
export const PALETTES: Record<PaletteId, { deep: number[]; mid: number[]; hot: number[]; back?: number[] }> = {
  weave: { deep: [0.008, 0.03, 0.06], mid: [0.04, 0.42, 0.62], hot: [0.25, 1.0, 1.05] },
  fire: { deep: [0.06, 0.012, 0.004], mid: [0.95, 0.12, 0.01], hot: [1.3, 0.55, 0.08] },
  ice: { deep: [0.006, 0.03, 0.075], mid: [0.05, 0.32, 0.78], hot: [0.4, 0.95, 1.2] },
  lightning: { deep: [0.022, 0.012, 0.07], mid: [0.62, 0.42, 0.04], hot: [1.25, 1.05, 0.3], back: [0.3, 0.1, 0.62] },
  poison: { deep: [0.01, 0.035, 0.012], mid: [0.12, 0.5, 0.02], hot: [0.65, 1.2, 0.12] },
  arcane: { deep: [0.03, 0.008, 0.07], mid: [0.42, 0.09, 0.85], hot: [1.0, 0.45, 1.3] },
  shadow: { deep: [0.012, 0.005, 0.035], mid: [0.2, 0.06, 0.7], hot: [0.5, 0.28, 1.25] },
  light: { deep: [0.012, 0.014, 0.06], mid: [0.85, 0.5, 0.14], hot: [1.25, 1.02, 0.6], back: [0.12, 0.16, 0.6] },
  nature: { deep: [0.006, 0.03, 0.018], mid: [0.03, 0.46, 0.17], hot: [0.3, 1.1, 0.42] },
  blood: { deep: [0.045, 0.003, 0.01], mid: [0.7, 0.01, 0.05], hot: [1.15, 0.12, 0.16] },
  gravity: { deep: [0.008, 0.01, 0.05], mid: [0.08, 0.13, 0.85], hot: [0.4, 0.55, 1.35] },
  gold: { deep: [0.014, 0.012, 0.055], mid: [0.75, 0.36, 0.05], hot: [1.25, 0.85, 0.25], back: [0.2, 0.1, 0.52] },
  steel: { deep: [0.01, 0.018, 0.045], mid: [0.22, 0.28, 0.42], hot: [0.75, 0.88, 1.1], back: [0.05, 0.17, 0.42] },
};
