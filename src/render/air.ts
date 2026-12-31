import { AIR, AIR_RULES, type AirKind } from '../data/air';
import { type ParticleSystem, SHAPE } from './particles';

/** Lets what each world has in its air drift by the camera (docs/world-map-overhaul/PROJETO.md §8). No draw, no memory. */
export class Air {
  private readonly kinds: readonly AirKind[];
  private readonly wait: Float32Array;

  constructor(biome: string) {
    this.kinds = AIR[biome]?.kinds ?? [];
    this.wait = new Float32Array(this.kinds.length);
  }

  /** `below` is the height of the ground beyond the rooms; `floor` says whether there is a floor at a place. */
  update(dt: number, p: ParticleSystem, fx: number, fy: number, below: number, floor: (x: number, y: number) => boolean, fighting: boolean): void {
    for (let i = 0; i < this.kinds.length; i++) {
      this.wait[i] -= dt;
      if (this.wait[i] > 0) continue;
      const k = this.kinds[i];
      this.wait[i] = k.every * (0.7 + Math.random() * 0.6) * (fighting ? AIR_RULES.hush : 1) / p.density;
      for (let n = 0; n < AIR_RULES.tries; n++) {
        const x = fx + (Math.random() * 2 - 1) * AIR_RULES.reach, y = fy + (Math.random() * 2 - 1) * AIR_RULES.reach, on = floor(x, y);
        if (on ? k.over === 'beyond' : k.over === 'floor') continue;
        const a = Math.random() * Math.PI * 2, w = k.wander * Math.random();
        p.emit(x, y, (on ? 0 : below) + k.from[0] + Math.random() * (k.from[1] - k.from[0]), k.wind[0] + Math.cos(a) * w, k.wind[1] + Math.sin(a) * w, k.rise * (0.8 + Math.random() * 0.4),
          k.color, k.life * (0.8 + Math.random() * 0.4), k.size, k.endSize, 0, 0, k.hdr, SHAPE[k.shape]);
        break;
      }
    }
  }
}
