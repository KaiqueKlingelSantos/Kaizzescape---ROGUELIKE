import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PICKUPS, ROOMS } from '../src/data/balance';
import { chestLook } from '../src/data/chests';
import { RARITIES } from '../src/data/sigils';
import { chestPose, forestChest, OPENING } from '../src/render/chest';
import { disposeRig } from '../src/render/dispose';
import { huskForm, huskPose } from '../src/render/lootHusks';
import { DROP_KINDS, dropHeight, LootView, revealTime, swerve } from '../src/render/lootView';
import { ParticleSystem } from '../src/render/particles';
import { makeWorld, step } from './helpers';

/** docs/loot-overhaul/PILOTO.md: the look of the rewards, as far as numbers can say. */
describe('how a drop falls', () => {
  it('coins land when the sound says so, bounce twice lower each time, and lie down before they are drawn', () => {
    const land = PICKUPS.land.gold;
    expect(dropHeight('gold', 0)).toBeGreaterThan(0.4);
    expect(dropHeight('gold', land)).toBeCloseTo(0.05, 1);
    const tops: number[] = [];
    for (let t = land, up = true; t < 1; t += 0.004) {
      const rising = dropHeight('gold', t + 0.004) > dropHeight('gold', t);
      if (up && !rising && t > land + 0.01) tops.push(dropHeight('gold', t));
      up = rising;
    }
    expect(tops).toHaveLength(2);
    expect(tops[1]).toBeLessThan(tops[0] * 0.5);
    expect(dropHeight('gold', PICKUPS.settle.gold)).toBeLessThan(0.08);
  });

  it('no two kinds share a fall, none goes under the floor and none jumps', () => {
    const seen = new Set<string>();
    for (const kind of DROP_KINDS) {
      let last = dropHeight(kind, 0);
      const track: string[] = [];
      for (let t = 0; t < 2; t += 1 / 60) {
        const h = dropHeight(kind, t);
        expect(h, kind).toBeGreaterThan(0.03);
        expect(Math.abs(h - last), kind).toBeLessThan(0.16);
        track.push(h.toFixed(2));
        last = h;
      }
      seen.add(track.join());
    }
    expect(seen.size).toBe(DROP_KINDS.length);
  });
});

describe('how a chest opens', () => {
  it('jolts, loses its lock, gives, swings past its place and rests open', () => {
    const at = (t: number) => ({ ...chestPose(t) });
    expect(at(0)).toMatchObject({ lock: 1, lid: 0, light: 0 });
    expect(Math.abs(at(0.03).jolt)).toBeGreaterThan(0.01);
    expect(at(OPENING.lock + 0.01).lock).toBe(0);
    expect(at(0.2).lid).toBeLessThan(0);
    const rest = at(5).lid;
    expect(at(OPENING.up).lid).toBeGreaterThan(rest);
    expect(at(OPENING.rest).lid).toBeCloseTo(rest, 5);
    expect(at(ROOMS.chestOpening).lid).toBeGreaterThan(rest * 0.75);
    expect(at(ROOMS.chestOpening).light).toBeGreaterThan(0.9);
    expect(at(5).light).toBeLessThan(0.2);
    expect(OPENING.rest).toBeLessThan(1);
  });

  it('the lid never jumps', () => {
    let last = 0;
    for (let t = 0; t < 1.2; t += 1 / 60) { const { lid } = chestPose(t); expect(Math.abs(lid - last)).toBeLessThan(0.25); last = lid; }
  });

  it("the Forest's own: its size, its parts and what they weigh", () => {
    const r = forestChest();
    for (const k of ['lid', 'clasps', 'lock']) expect(r.parts[k], k).toBeDefined();
    r.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(r.root, true);
    expect(box.max.x).toBeLessThan(1.15);
    expect(box.max.y).toBeGreaterThan(0.85);
    expect(box.max.y).toBeLessThan(1.2);
    let tris = 0, meshes = 0;
    r.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { meshes++; tris += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3; expect([...m.geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true); } });
    expect(meshes).toBeLessThanOrEqual(4);
    expect(tris).toBeLessThan(4200);
    disposeRig(r);
  });
});

describe('the rewards on screen', () => {
  const scene = () => { const w = makeWorld(3), particles = new ParticleSystem(256); return { w, view: new LootView(particles), particles }; };
  const drawn = (v: LootView) => { let n = 0; v.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isMesh && m.visible && (!m.isInstancedMesh || m.count)) n++; }); return n; };

  it('draws nothing when there is nothing, and one batch a kind however many lie there', () => {
    const { w, view } = scene();
    view.update(1 / 60, w);
    expect(drawn(view)).toBe(0);
    for (let i = 0; i < 40; i++) w.dropPickup('gold', w.player.x + 3, w.player.y, 3);
    view.update(1 / 60, w);
    expect(drawn(view)).toBe(3); // coins, their shadows, their patch of light
    for (const k of DROP_KINDS) w.dropPickup(k, w.player.x + 3, w.player.y, 9, w.rngCombat, k === 'boon' ? 'boon.quick_sap' : null);
    view.update(1 / 60, w);
    expect(drawn(view)).toBeLessThanOrEqual(7);
  });

  it('survives more drops than it has room for', () => {
    const { w, view } = scene();
    for (let i = 0; i < 200; i++) w.dropPickup('gold', w.player.x + 3, w.player.y, 3);
    expect(() => view.update(1 / 60, w)).not.toThrow();
  });

  it('shows every prize until it reaches the hero, rarer ones longer', () => {
    const { w, view } = scene();
    for (const kind of ['sigil', 'relic', 'catalyst', 'echoes'] as const) {
      view.reveal(kind, null, w.player.x + 2, w.player.y, true);
      view.update(0.4, w);
      expect(drawn(view), kind).toBeGreaterThan(0);
      for (let i = 0; i < 120; i++) view.update(1 / 60, w);
      expect(drawn(view), kind).toBe(0);
    }
    const times = RARITIES.map((r) => revealTime(r, true));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(times.at(-1)).toBeLessThan(1.7);
    expect(revealTime('legendary', false)).toBeLessThan(0.4);
  });

  it('opening a chest flashes once, and not at all under Reduce flashing', () => {
    for (const reduce of [false, true]) {
      const w = makeWorld(3);
      let flashes = 0;
      const view = new LootView(new ParticleSystem(256), () => flashes++);
      view.reduceFlashing = reduce;
      view.open(w.player.x, w.player.y, 'epic', chestLook('biome.forgotten_forest'), true);
      for (let i = 0; i < 200; i++) view.update(1 / 60, w);
      expect(flashes).toBe(reduce ? 0 : 1);
      expect(drawn(view)).toBe(0);
    }
  });

  it('says when a coin touches the floor', () => {
    const w = makeWorld(3), at: number[] = [];
    let t = 0;
    w.events.on('pickupLand', () => at.push(t));
    w.dropPickup('gold', w.player.x + 3, w.player.y, 3);
    for (; t < 60; t++) step(w, 1);
    expect(at).toHaveLength(1);
    expect(at[0] / 60).toBeCloseTo(PICKUPS.land.gold, 1);
  });
});

describe('what LOOT_SYSTEM_AUDIT.md found', () => {
  const scene = (biome = '') => { const w = makeWorld(3); return { w, view: new LootView(new ParticleSystem(256), undefined, biome) }; };
  const count = (v: LootView) => { let n = 0; for (const m of v.group.children as THREE.InstancedMesh[]) if (m.isInstancedMesh) n = Math.max(n, m.count); return n; };

  it('draws every drop, however many lie there', () => {
    const { w, view } = scene();
    for (let i = 0; i < 700; i++) w.dropPickup('heal', w.player.x + 3, w.player.y, 3);
    view.update(1 / 60, w);
    expect(count(view)).toBeGreaterThanOrEqual(700);
    const batches = view.group.children.length;
    view.update(1 / 60, w);
    expect(view.group.children.length).toBe(batches);
  });

  it('a hoard is many more coins on screen than a handful, and never crowds out a drop', () => {
    const shown = (gold: number, times = 1) => {
      const { w, view } = scene();
      for (let i = 0; i < times; i++) w.dropGold(w.player.x + 3, w.player.y, gold);
      view.update(1 / 60, w);
      let n = 0;
      for (const m of view.group.children as THREE.InstancedMesh[]) if (m.isInstancedMesh && m.count && m.castShadow === false) n += m.geometry.name === '' ? m.count : 0;
      return { n, drops: w.pickups.length };
    };
    expect(shown(120).n).toBeGreaterThan(shown(30).n * 1.5);
    expect(shown(30).n).toBeGreaterThan(shown(8).n * 1.5);
    const full = shown(120, 40);
    expect(full.n).toBeGreaterThanOrEqual(full.drops * 3); // each with its shadow and its light
    expect(full.n).toBeLessThan(full.drops * 3 + 200);
  });

  it('the world sheds its own pieces, five forms with five ways to move, and they are gone soon', () => {
    const paths = new Set<string>(), sizes = new Set<number>();
    for (const husk of ['leaf', 'ash', 'scale', 'rune', 'splinter'] as const) {
      const g = huskForm(husk), at = new THREE.Object3D();
      sizes.add(g.getAttribute('position').count);
      g.computeBoundingSphere();
      expect(g.boundingSphere!.radius, husk).toBeLessThan(0.18);
      const track: string[] = [], last = new THREE.Vector3();
      for (let f = 0; f <= 69; f++) {
        huskPose(husk, f / 69, 1, 4, 3, at);
        expect(at.position.y, husk).toBeGreaterThan(0);
        expect(Math.hypot(at.position.x, at.position.z), husk).toBeLessThan(1);
        if (f > 1) expect(at.position.distanceTo(last), husk).toBeLessThan(0.14);
        last.copy(at.position);
        track.push(at.position.y.toFixed(1));
      }
      expect(at.scale.x, husk).toBeLessThan(0.02);
      paths.add(track.join());
      g.dispose();
    }
    expect(paths.size).toBe(5);
    expect(sizes.size).toBeGreaterThan(3);
  });

  it('what is drawn in bends aside and is back on the line where it is taken', () => {
    const hero = { x: 0, y: 0 }, sides = new Set<number>();
    for (let id = 1; id < 30; id++) {
      const at = (d: number, kind: 'gold' | 'mana' | 'heal' | 'boon' = 'gold') => ({ ...swerve({ id, kind, x: d, y: 0, pull: 0.3 }, hero, 1) });
      expect(Math.hypot(at(2.8).x, at(2.8).y)).toBeLessThan(0.56);
      for (const k of ['gold', 'mana', 'heal'] as const) expect(Math.hypot(at(0.35, k).x, at(0.35, k).y, at(0.35, k).h)).toBe(0);
      expect(at(2.8, 'boon')).toEqual({ x: 0, y: 0, h: 0 });
      sides.add(Math.sign(at(2.8).y));
    }
    expect(sides.size).toBe(2);
  });

  it("an elite's and a boss's light come and go, the boss's longer and never as a flash when those are off", () => {
    const last = { elite: 0, boss: 0 };
    for (const tier of ['elite', 'boss'] as const) {
      const w = makeWorld(3);
      let flashes = 0;
      const view = new LootView(new ParticleSystem(256), () => flashes++);
      view.reduceFlashing = true;
      view.spoil(w.player.x, w.player.y, tier, 0xff0000);
      for (let f = 0; f < 240; f++) { view.update(1 / 60, w); if (view.group.children.some((m) => m.visible && !(m as THREE.InstancedMesh).isInstancedMesh)) last[tier] = f; }
      expect(flashes).toBe(0);
    }
    expect(last.elite).toBeGreaterThan(20);
    expect(last.boss).toBeGreaterThan(last.elite * 1.8);
    expect(last.boss).toBeLessThan(150);
  });
});
