import * as THREE from 'three';
import { ENEMY_RULES } from '../data/balance';
import { LEAVINGS } from '../sim/leavings';
import type { Leaving } from '../sim/types';
import type { World } from '../sim/world';
import { bannerPieces } from './creatures/citadel';
import { finish } from './creatures/anatomy';
import { sporePatch } from './creatures/forest';
import { dashedRing } from './entities';
import { block, join, sculpted } from './sculpt';

/** Seconds something takes to land, and the last ones over which it goes. */
const LAND = 0.22, GO = 0.45;
const MOST = { wet: ENEMY_RULES.wet.max, spore: 10, banner: 6 };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();

/**
 * Black water on the stone: a lobed pool, dark to its lip and thin past it, two runaway drops, and the lantern lying on it
 * in one long crescent. Radius 1, colors with their own opacity.
 */
function pool(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  type Tone = readonly [number, number, number, number];
  const quad = (a: Vec2, b: Vec2, c: Vec2, d: Vec2, inner: Tone, outer: Tone): void => {
    for (const [p, t] of [[a, inner], [d, outer], [b, outer], [a, inner], [c, inner], [d, outer]] as const) { pos.push(p[0], 0, p[1]); col.push(...t); }
  };
  const blot = (cx: number, cy: number, r: number, n: number, lobes: number): void => {
    const at = (i: number, k: number): Vec2 => {
      const a = (i / n) * Math.PI * 2, e = 0.88 + lobes * (0.07 * Math.sin(a * 3 + 1.1) + 0.05 * Math.sin(a * 5 + 2.4));
      return [cx + Math.cos(a) * e * r * k, cy + Math.sin(a) * e * r * k];
    };
    for (let i = 0; i < n; i++) {
      quad(at(i, 0), at(i, 0.8), at(i, 0), at(i + 1, 0.8), DEEP, SKIN);
      quad(at(i, 0.8), at(i, 0.93), at(i + 1, 0.8), at(i + 1, 0.93), SKIN, LIP);
      quad(at(i, 0.93), at(i, 1), at(i + 1, 0.93), at(i + 1, 1), LIP, GONE);
    }
  };
  blot(0, 0, 1, 30, 1);
  blot(0.82, -0.62, 0.13, 8, 0);
  blot(-0.93, 0.4, 0.09, 8, 0);
  // The light on the water: thick in the middle, gone at both ends.
  for (const [from, wide, r, thick] of [[3.5, 1.5, 0.6, 0.075], [0.5, 0.7, 0.68, 0.035]]) for (let i = 0; i < 9; i++) {
    const at = (k: number, o: number): Vec2 => { const a = from + (wide * k) / 9, w = thick * Math.sin((k / 9) * Math.PI) * o; return [Math.cos(a) * (r + w), Math.sin(a) * (r + w)]; };
    quad(at(i, -1), at(i, 1), at(i + 1, -1), at(i + 1, 1), SHINE, SHINE);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g.translate(0, 0.022, 0);
}
type Vec2 = readonly [number, number];
const DEEP = [0.006, 0.026, 0.034, 0.86] as const, SKIN = [0.012, 0.05, 0.062, 0.8] as const, LIP = [0.05, 0.17, 0.19, 0.62] as const, GONE = [0.05, 0.17, 0.19, 0] as const;
const SHINE = [0.22, 0.5, 0.5, 0.6] as const;

/** A few cracked slabs around the hole the pole went into. */
const rubble = (): THREE.BufferGeometry[] => [0.3, 1.5, 2.4, 3.9, 5.2].map((a, i) => finish(block(0.2 + (i % 2) * 0.08, 0.1, 0.16, { wear: 0.02, seed: i + 3 }), 0x5a4e52, 30).rotateY(a).translate(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24));

/**
 * What common enemies leave on the floor (sim/leavings.ts), drawn from the pool every frame, one instanced mesh a kind:
 * the wet of a Lamplighter's beam (it slows, so it is drawn as water and never in a warning's colors), a Sporecaster's
 * spore (it swells before each pulse) and a Standard-Bearer's planted banner with the ring it rallies in.
 */
export class LeavingsView {
  readonly group = new THREE.Group();
  private readonly wet: THREE.InstancedMesh;
  private readonly spore: THREE.InstancedMesh;
  private readonly banner: THREE.InstancedMesh;
  private readonly crest: THREE.InstancedMesh;
  private readonly ring: THREE.InstancedMesh;
  private time = 0;

  constructor() {
    const solid = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
    this.wet = this.add(pool(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), MOST.wet);
    this.wet.renderOrder = 1;
    this.spore = this.add(sporePatch(), solid(), MOST.spore);
    const b = sculpted('planted banner', () => { const p = bannerPieces(); return { cloth: join([p.haft, p.cloth, ...rubble()]), crest: p.crest }; });
    this.banner = this.add(b.cloth.clone(), solid(), MOST.banner);
    this.crest = this.add(b.crest.clone(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb86b).multiplyScalar(1.5) }), MOST.banner);
    this.ring = this.add(dashedRing(ENEMY_RULES.rally.radius, 0.11, 18), new THREE.MeshBasicMaterial({ color: 0xffb86b, transparent: true, opacity: 0.5, depthWrite: false }), MOST.banner);
    this.ring.renderOrder = 1;
    this.spore.castShadow = this.banner.castShadow = true;
  }

  private add(g: THREE.BufferGeometry, m: THREE.Material, most: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(g, m, most);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(mesh);
    return mesh;
  }

  update(world: World, dt: number): void {
    this.time += dt;
    let wet = 0, spore = 0, banner = 0;
    for (let i = 0; i < LEAVINGS; i++) {
      const l = world.leavings[i];
      if (l.life <= 0) continue;
      const land = Math.min(1, (l.span - l.life) / LAND), here = Math.min(land, l.life / GO, 1);
      if (l.kind === 'wet') {
        if (wet < MOST.wet) this.set(this.wet, wet++, l, l.id * 2.4, l.radius * here, 1);
      } else if (l.kind === 'spore') {
        if (spore < MOST.spore) this.set(this.spore, spore++, l, l.id * 2.4, 0.8 + 0.2 * here, here * (1 + swell(l)));
      } else if (banner < MOST.banner) {
        // It drops into the floor and quivers; at the end it sinks and leans.
        const fall = l.life < GO ? 1 - l.life / GO : 0, t = l.span - l.life;
        E.set(-0.05 + fall * 0.5, 0.5, Math.sin(t * 38) * 0.07 * Math.exp(-t * 7) + fall * 0.35);
        M.compose(P.set(l.x, (1 - land) * 0.9 - 0.12 - fall * 0.6, l.y), Q.setFromEuler(E), S.setScalar(1));
        this.banner.setMatrixAt(banner, M);
        this.crest.setMatrixAt(banner, M);
        this.set(this.ring, banner++, l, this.time * 0.25, here, 1, 0.035);
      }
    }
    this.show(this.wet, wet);
    this.show(this.spore, spore);
    for (const m of [this.banner, this.crest, this.ring]) this.show(m, banner);
  }

  private set(mesh: THREE.InstancedMesh, i: number, l: Leaving, turn: number, wide: number, tall: number, y = 0): void {
    const w = Math.max(1e-4, wide);
    mesh.setMatrixAt(i, M.compose(P.set(l.x, y, l.y), Q.setFromEuler(E.set(0, turn, 0)), S.set(w, Math.max(1e-4, tall), w)));
  }

  private show(mesh: THREE.InstancedMesh, n: number): void {
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of this.group.children as THREE.InstancedMesh[]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}

/** How swollen a spore is: it fills through each warning and falls flat as it bursts. */
export function swell(l: Leaving): number {
  const { every, warn } = ENEMY_RULES.spore, k = (every - l.beat) / warn;
  return k < 0 ? 0 : k < 1 ? 0.55 * k * k : -0.25;
}
