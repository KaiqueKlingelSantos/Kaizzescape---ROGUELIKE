import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BLAST_VFX } from '../src/data/blastVfx';
import { BOLT, FIELD, MATTER_OF, MOTES } from '../src/data/boltVfx';
import { ELEMENT_IDS, type ElementId } from '../src/data/elements';
import { WEAVES } from '../src/render/blastShapes';
import { BoltView } from '../src/render/boltView';
import { FieldView, floorReach } from '../src/render/fieldView';
import { ParticleSystem } from '../src/render/particles';
import { GameRenderer } from '../src/render/renderer';
import { TEAM_ENEMY, TEAM_PLAYER, type AreaZone, type Projectile, type Trap } from '../src/sim/types';
import type { World } from '../src/sim/world';

const DT = 1 / 60;
const packet = (...elements: ElementId[]) => ({ elements, amount: 1 }) as unknown as Projectile['packet'];
const shot = (o: Partial<Projectile> = {}): Projectile => ({
  active: true, id: 1, team: TEAM_PLAYER, x: 0, y: 0, vx: 20, vy: 0, speed: 20, radius: 0.25, life: 1, maxLife: 1, shape: 'orb', wave: 0, color: 0xffffff,
  boomerang: false, returning: false, packet: packet('fire'), ...o,
}) as Projectile;
/** A floor of open tiles from 0 to 20 with a pillar at (10, 10) and nothing outside. */
const map = { solidAt: (x: number, y: number) => x < 0 || y < 0 || x >= 20 || y >= 20 || (Math.floor(x) === 10 && Math.floor(y) === 10) };
const world = (o: Partial<World> = {}): World => ({ map, projectiles: [], orbitals: [], falls: [], summons: [], areas: [], traps: [], player: { x: -9, y: -9 }, activeProjectiles: 0, ...o }) as unknown as World;
const fly = (w: World, view: BoltView, frames: number, steer?: (p: Projectile) => void) => {
  for (let i = 0; i < frames; i++) {
    for (const p of w.projectiles) if (p.active) { steer?.(p); p.x += p.vx * DT; p.y += p.vy * DT; p.life -= DT; }
    view.update(DT, w);
  }
};
const at = (view: BoltView, name: string, i = 0): number[] => { const a = view.mesh.geometry.getAttribute(name); return Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)); };

describe('bolt data', () => {
  it('every element has a matter, a shape of its own and something that rises from its ground', () => {
    expect([...MATTER_OF].sort()).toEqual(['raw', ...ELEMENT_IDS].sort());
    expect(new Set(MATTER_OF.map((id) => BLAST_VFX[id].weave)).size).toBe(MATTER_OF.length);
    // The shader finds the colors of a matter by the number of its shape.
    expect(MATTER_OF.map((id) => BLAST_VFX[id].weave)).toEqual([...WEAVES]);
    for (const id of MATTER_OF) expect(MOTES[id].rate, id).toBeGreaterThan(0);
  });

  it('a painted head is never smaller than what hits, and an area leaves at least half of the floor visible', () => {
    expect(BOLT.head).toBeGreaterThanOrEqual(1);
    expect(BOLT.head).toBeLessThanOrEqual(1.25);
    expect(FIELD.cover).toBeLessThanOrEqual(0.5);
  });
});

describe('BoltView', () => {
  it('is still in the scene after the shader prewarm, and hidden again', () => {
    const view = new BoltView(new ParticleSystem(8));
    view.beginPrewarm();
    expect(view.mesh.visible).toBe(true);
    const loose = new THREE.Object3D();
    let seen = 0;
    const renderer = { getRenderTarget: () => null, setRenderTarget: () => {}, compile: (o: THREE.Object3D) => { seen += o.children.length; }, info: { programs: [] } };
    const fake = { renderer, composer: {}, scene: new THREE.Scene(), iso: {}, pins: { keep: () => {} } };
    GameRenderer.prototype.precompile.call(fake as unknown as GameRenderer, [view.mesh, loose]);
    view.endPrewarm();
    expect(seen).toBe(2);
    expect(view.mesh.parent).toBe(view.group);
    expect(loose.parent).toBeNull();
    expect(view.mesh.visible).toBe(false);
  });

  it('draws every live shot of the player in one mesh, and never an enemy’s', () => {
    const view = new BoltView(new ParticleSystem(64));
    const w = world({ projectiles: [shot(), shot({ id: 2, team: TEAM_ENEMY }), shot({ id: 3, active: false }), shot({ id: 4 })] });
    fly(w, view, 1);
    expect(view.group.children).toHaveLength(1);
    expect((view.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(2);
  });

  it('two elements in one shot: the last one is its matter from head to tail, the first lives inside it', () => {
    const view = new BoltView(new ParticleSystem(64));
    fly(world({ projectiles: [shot({ packet: packet('ice', 'fire') })] }), view, 1);
    const [, matter, kin] = at(view, 'aLook');
    expect([WEAVES[matter], WEAVES[kin]]).toEqual(['flame', 'crystal']);
    const alone = new BoltView(new ParticleSystem(64));
    fly(world({ projectiles: [shot({ packet: packet('fire', 'fire') })] }), alone, 1);
    expect(at(alone, 'aLook')[2]).toBe(0);
  });

  it('a falling rune comes down on its mark, faster and faster', () => {
    const view = new BoltView(new ParticleSystem(8)), fall = { id: 4, x: 5, y: 6, timer: 0.7, time: 0.7, packet: packet('fire') };
    const w = world({ falls: [fall] as unknown as World['falls'] }), heights: number[] = [];
    let last: number[] = [];
    for (const left of [0.7, 0.35, 0]) { fall.timer = left; view.update(DT, w); last = at(view, 'aAt'); heights.push(last[1]); }
    expect(heights[0] - heights[1]).toBeLessThan((heights[1] - heights[2]) * 0.5);
    expect(last[0]).toBeCloseTo(5);
    expect(last[2]).toBeCloseTo(6);
    expect(heights[2]).toBeLessThan(1.5);
  });

  it('a familiar is drawn in the matter it shoots', () => {
    const view = new BoltView(new ParticleSystem(64));
    fly(world({ summons: [{ id: 3, index: 0, x: 2, y: 1, life: 5, packet: packet('ice', 'poison') }] as unknown as World['summons'] }), view, 2);
    expect((view.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(1);
    const [, matter, kin] = at(view, 'aLook');
    expect([WEAVES[matter], WEAVES[kin]]).toEqual(['bubble', 'crystal']);
  });

  it('a tail is never longer than what the shot has flown', () => {
    const view = new BoltView(new ParticleSystem(64));
    const w = world({ projectiles: [shot()] });
    fly(w, view, 2);
    expect(at(view, 'aFlight')[3]).toBeLessThanOrEqual(2 * 20 * DT + 1e-4);
    fly(w, view, 30);
    expect(at(view, 'aFlight')[3]).toBeCloseTo(Math.min(BOLT.tail.max, 20 * BOLT.tail.seconds), 2);
  });

  it('the tail curls to the side the shot came from, and stays straight on a straight path', () => {
    const view = new BoltView(new ParticleSystem(64));
    const w = world({ projectiles: [shot()] });
    fly(w, view, 12);
    expect(at(view, 'aFlight')[2]).toBeCloseTo(0, 4);
    const turn = (k: number) => (p: Projectile) => { const a = Math.atan2(p.vy, p.vx) + k; p.vx = Math.cos(a) * 20; p.vy = Math.sin(a) * 20; };
    fly(w, view, 10, turn(0.1));
    expect(at(view, 'aFlight')[2]).toBeGreaterThan(0.05);
    fly(w, view, 30, turn(-0.1));
    expect(at(view, 'aFlight')[2]).toBeLessThan(-0.05);
  });

  it('a shot that ends leaves an end where it died, which goes away by itself', () => {
    const view = new BoltView(new ParticleSystem(64));
    const p = shot();
    const w = world({ projectiles: [p] });
    fly(w, view, 6);
    p.active = false;
    view.update(DT, w);
    expect(view.ending).toBe(1);
    expect(at(view, 'aAt')[0]).toBeCloseTo(p.x, 4);
    for (let i = 0; i < Math.ceil(BOLT.end.life / DT) + 2; i++) view.update(DT, w);
    expect(view.ending).toBe(0);
    expect((view.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(0);
  });

  it('sees the death even when the slot was taken by another shot in the same step', () => {
    const view = new BoltView(new ParticleSystem(64));
    const p = shot();
    const w = world({ projectiles: [p] });
    fly(w, view, 6);
    Object.assign(p, { id: 9, x: 50, life: 1 });
    view.update(DT, w);
    expect(view.ending).toBe(1);
  });

  it('a ricochet marks the wall; a blade caught by its owner leaves nothing', () => {
    const view = new BoltView(new ParticleSystem(64));
    const p = shot();
    const w = world({ projectiles: [p], player: { x: 3, y: 0 } as World['player'] });
    fly(w, view, 6);
    p.vx = -20;
    fly(w, view, 1);
    expect(view.ending).toBe(1);
    const blade = shot({ boomerang: true, returning: true, x: 3.3 });
    const w2 = world({ projectiles: [blade], player: { x: 3, y: 0 } as World['player'] });
    const v2 = new BoltView(new ParticleSystem(64));
    v2.update(DT, w2);
    blade.active = false;
    v2.update(DT, w2);
    expect(v2.ending).toBe(0);
  });

  it('never keeps more endings than its cap', () => {
    const view = new BoltView(new ParticleSystem(64));
    const shots = Array.from({ length: 200 }, (_, i) => shot({ id: i + 1 }));
    const w = world({ projectiles: shots });
    fly(w, view, 2);
    for (const p of shots) p.active = false;
    view.update(DT, w);
    expect(view.ending).toBe(BOLT.end.cap);
  });
});

const area = (o: Partial<AreaZone> = {}): AreaZone => ({ id: 1, x: 5, y: 5, radius: 2.6, life: 3, maxLife: 3.5, tick: 0.4, tickTimer: 0.2, color: 0, elements: ['poison'], pull: 0, ...o }) as AreaZone;
const trap = (o: Partial<Trap> = {}): Trap => ({ id: 1, x: 5, y: 5, armTime: 0.5, life: 12, triggerRadius: 1.6, blastRadius: 2.4, color: 0, packet: packet('ice'), rootOnBlast: false, ...o }) as Trap;

describe('FieldView', () => {
  it('ends where there is no floor to stand on, and not at a pillar with floor behind it', () => {
    const reach = new Float32Array(64);
    floorReach(map, 1, 10.5, 3, reach);
    expect(reach[0]).toBe(1);
    expect(reach[32]).toBeLessThan(0.45);
    floorReach(map, 8.5, 10.5, 4, reach);
    expect(reach[0]).toBe(1);
  });

  it('one sheet per area at its real radius, and none left when it ends', () => {
    const view = new FieldView(new ParticleSystem(64));
    const w = world({ areas: [area(), area({ id: 2, x: 9 })] });
    view.update(DT, w);
    expect(view.group.children.filter((m) => m.visible)).toHaveLength(2);
    expect(view.group.children[0].scale.x).toBeCloseTo(2.6, 5);
    w.areas.length = 0;
    view.update(DT, w);
    expect(view.group.children.some((m) => m.visible)).toBe(false);
  });

  it('a trap shows how far it triggers, and how far it is from being armed', () => {
    const view = new FieldView(new ParticleSystem(64));
    const t = trap();
    const w = world({ traps: [t] });
    view.update(DT, w);
    const m = view.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    expect(m.scale.x).toBeCloseTo(1.6, 5);
    expect(m.material.uniforms.uArmed.value).toBeCloseTo(0, 5);
    t.armTime = 0.25;
    view.update(DT, w);
    expect(m.material.uniforms.uArmed.value).toBeCloseTo(0.5, 5);
    t.armTime = -1;
    view.update(DT, w);
    expect(m.material.uniforms.uArmed.value).toBe(1);
  });

  it('shares its programs: one for areas, one for traps', () => {
    const view = new FieldView(new ParticleSystem(64));
    view.update(DT, world({ areas: [area(), area({ id: 2, elements: ['fire'] })], traps: [trap(), trap({ id: 2 })] }));
    const frags = new Set(view.group.children.map((m) => ((m as THREE.Mesh).material as THREE.ShaderMaterial).fragmentShader));
    expect(frags.size).toBe(2);
  });
});
