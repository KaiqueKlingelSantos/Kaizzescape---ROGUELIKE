import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HERO_LINEUP, SELECT_STAGE_LOOK, UI_TOKENS } from '../src/data/artDirection';
import { CHARACTERS } from '../src/data/characters';
import type { HeroRig, HeroTemplate } from '../src/render/heroAssets';
import { HeroLineupView, type LineupHost } from '../src/render/heroLineup';
import { IsoCamera } from '../src/render/isoCamera';
import { ENEMY_OUTLINE } from '../src/render/models';
import { RunState } from '../src/sim/run';
import { HERO_STATS, heroStatRows } from '../src/ui/heroStats';
import { SINGLE_FOREST } from './helpers';
import { fakeHeroTemplate } from './heroFixture';

describe('Hero select stats (spec §8: numbers from CharacterDef, equal to the game)', () => {
  it('every row is the stat the hero starts a run with, next to its number', () => {
    for (const c of CHARACTERS) {
      const run = new RunState(1, c.id, [], [], 0, SINGLE_FOREST);
      const s = run.getStats();
      const rows = heroStatRows(c);
      expect(rows.map((r) => r.stat)).toEqual(HERO_STATS.map((h) => h.stat));
      for (const r of rows) {
        const game = r.stat === 'loomSlots' ? run.loom.length : s[r.stat];
        expect(r.value, `${c.id} ${r.stat}`).toBe(game);
        expect(r.text.trim(), `${c.id} ${r.stat}`).not.toBe('');
      }
    }
  });

  it('bars are normalized between the lowest and highest hero, never empty', () => {
    const floor = UI_TOKENS.statBar.floor;
    const all = CHARACTERS.map((c) => heroStatRows(c));
    HERO_STATS.forEach((h, i) => {
      const values = all.map((rows) => rows[i].value);
      const fills = all.map((rows) => rows[i].fill);
      for (const f of fills) { expect(f).toBeGreaterThanOrEqual(floor); expect(f).toBeLessThanOrEqual(1); }
      const max = Math.max(...values);
      const min = Math.min(...values);
      if (max === min) { expect(new Set(fills)).toEqual(new Set([1])); return; }
      expect(fills[values.indexOf(max)], h.stat).toBe(1);
      expect(fills[values.indexOf(min)], h.stat).toBeCloseTo(floor, 9);
    });
  });

  it('formats each stat as the game reads it', () => {
    const kaizz = heroStatRows(CHARACTERS[0]);
    const text = Object.fromEntries(kaizz.map((r) => [r.stat, r.text]));
    expect(text.maxHp).toBe(String(CHARACTERS[0].stats.maxHp));
    expect(text.critChance).toBe(`${Math.round(CHARACTERS[0].stats.critChance * 100)}%`);
    expect(text.manaRegen).toBe(`${CHARACTERS[0].stats.manaRegen}/s`);
    expect(text.loomSlots).toBe(String(CHARACTERS[0].loomSlots));
  });

  it('complexity runs from simplest to most advanced in roster order (1–3, each used)', () => {
    const levels = CHARACTERS.map((c) => c.complexity);
    for (const l of levels) expect([1, 2, 3]).toContain(l);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    expect(new Set(levels)).toEqual(new Set([1, 2, 3]));
  });
});

// ------------------------------------------------------------------ the 3D lineup
const proto = THREE.BufferGeometry.prototype;
const original = { setAttribute: proto.setAttribute, dispose: proto.dispose };
const materialDispose = THREE.Material.prototype.dispose;
let created: Set<THREE.BufferGeometry>;
let disposed: Set<THREE.BufferGeometry>;
let disposedMaterials: Set<THREE.Material>;

beforeEach(() => {
  created = new Set();
  disposed = new Set();
  disposedMaterials = new Set();
  proto.setAttribute = function (this: THREE.BufferGeometry, ...args: Parameters<typeof original.setAttribute>) {
    created.add(this);
    return original.setAttribute.apply(this, args);
  } as typeof original.setAttribute;
  proto.dispose = function (this: THREE.BufferGeometry) { disposed.add(this); original.dispose.call(this); };
  THREE.Material.prototype.dispose = function (this: THREE.Material) { disposedMaterials.add(this); materialDispose.call(this); };
});

afterEach(() => {
  proto.setAttribute = original.setAttribute;
  proto.dispose = original.dispose;
  THREE.Material.prototype.dispose = materialDispose;
});

function fakeHost(): LineupHost & { looks: unknown[]; compiled: number; lightAt: { x: number; y: number } } {
  const iso = new IsoCamera();
  iso.resize(1920, 1080);
  return {
    scene: new THREE.Scene(), iso, looks: [], compiled: 0, lightAt: { x: Number.NaN, y: Number.NaN },
    setBiomeLook(look) { this.looks.push(look); },
    followLight(x, y) { this.lightAt = { x, y }; },
    precompile() { this.compiled++; },
  };
}

const materialsOf = (root: THREE.Object3D): THREE.Material[] => {
  const out = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (Array.isArray(m)) m.forEach((x) => out.add(x)); else if (m) out.add(m);
  });
  return [...out];
};

const glowing = (m: THREE.Material): boolean => {
  const s = m as THREE.MeshStandardMaterial;
  return !!s.emissive && s.emissive.getHex() !== 0 && s.emissiveIntensity > 0;
};

describe('HeroLineupView (spec D12)', () => {
  const onlyKaizz = (id: string) => id === 'char.kaizz';

  it('stands the six heroes on pedestals, left to right on screen in roster order, facing the camera', () => {
    const host = fakeHost();
    const view = new HeroLineupView(host, onlyKaizz, { reduceMotion: false });
    expect(view.heroIds).toEqual(CHARACTERS.map((c) => c.id));
    const along = view.heroIds.map((id) => { const p = view.heroPosition(id); return p.x * host.iso.right.x + p.y * host.iso.right.y; });
    for (let i = 1; i < along.length; i++) expect(along[i]).toBeGreaterThan(along[i - 1] + HERO_LINEUP.spacing * 0.9);
    for (const id of view.heroIds) expect(view.rigOf(id).root.rotation.y).toBeCloseTo(HERO_LINEUP.facingYaw, 6);
    expect(host.looks).toEqual([SELECT_STAGE_LOOK]);
    expect(host.compiled).toBe(1);
    expect(host.scene.children).toContain(view.root);
    view.dispose();
  });

  it('locked heroes are dark statues with an outline, not the hero colors', () => {
    const view = new HeroLineupView(fakeHost(), onlyKaizz, { reduceMotion: false });
    expect(view.isStatue('char.kaizz')).toBe(false);
    expect(materialsOf(view.rigOf('char.kaizz').root).some(glowing)).toBe(true);
    for (const id of view.heroIds.slice(1)) {
      expect(view.isStatue(id), id).toBe(true);
      const mats = materialsOf(view.rigOf(id).root);
      expect(mats.some(glowing), id).toBe(false);
      expect(mats.some((m) => m.side === THREE.BackSide), `${id} keeps an outline shell`).toBe(true);
    }
    view.dispose();
  });

  it('eases the camera to the focused hero (framed off-center), or cuts with reduced motion', () => {
    const host = fakeHost();
    const view = new HeroLineupView(host, onlyKaizz, { reduceMotion: false });
    view.focus('char.kaizz', true);
    const target = view.cameraTarget('char.orin');
    view.focus('char.orin');
    view.update(1 / 60);
    const d1 = Math.hypot(host.iso.focusX - target.x, host.iso.focusY - target.y);
    expect(d1).toBeGreaterThan(0.5);
    for (let i = 0; i < 240; i++) view.update(1 / 60);
    expect(Math.hypot(host.iso.focusX - target.x, host.iso.focusY - target.y)).toBeLessThan(0.01);
    const orin = view.heroPosition('char.orin');
    const shift = (target.x - orin.x) * host.iso.right.x + (target.y - orin.y) * host.iso.right.y;
    expect(shift).toBeCloseTo(-(HERO_LINEUP.framing - 0.5) * host.iso.viewWidth, 6);
    // …and a little past it toward the top of the screen, so the hero stands above the card row, not under the title.
    const drop = (target.x - orin.x) * host.iso.forward.x + (target.y - orin.y) * host.iso.forward.y;
    expect(drop).toBeCloseTo(HERO_LINEUP.drop, 6);
    expect(host.lightAt.x).toBeCloseTo(orin.x, 6);
    view.dispose();

    const calm = new HeroLineupView(fakeHost(), onlyKaizz, { reduceMotion: true });
    calm.focus('char.sefa');
    calm.update(1 / 60);
    const t = calm.cameraTarget('char.sefa');
    expect(calm.host.iso.focusX).toBeCloseTo(t.x, 9);
    expect(calm.host.iso.focusY).toBeCloseTo(t.y, 9);
    calm.dispose();
  });

  it('a hero bought on the select steps out of its statue', () => {
    const unlocked = new Set(['char.kaizz']);
    const view = new HeroLineupView(fakeHost(), (id) => unlocked.has(id), { reduceMotion: false });
    const before = view.rigOf('char.brann');
    unlocked.add('char.brann');
    view.refreshUnlocks();
    expect(view.isStatue('char.brann')).toBe(false);
    expect(view.rigOf('char.brann')).not.toBe(before);
    expect(materialsOf(view.rigOf('char.brann').root).some(glowing)).toBe(true);
    view.dispose();
  });

  it('swaps an unlocked hero for its authored file in place once it loads (LOD0, face, animated)', () => {
    const template = fakeHeroTemplate();
    let loaded: HeroTemplate | null = null;
    const host = fakeHost();
    const view = new HeroLineupView(host, onlyKaizz, { reduceMotion: false }, (id) => (id === 'char.kaizz' ? loaded : null));
    const before = view.rigOf('char.kaizz');
    view.focus('char.kaizz', true);
    expect(view.animatorOf('char.kaizz')).toBeNull();
    loaded = template;
    const compiled = host.compiled;
    view.refreshModels();
    const rig = view.rigOf('char.kaizz') as HeroRig;
    expect(rig).not.toBe(before);
    expect(rig.skinned.length).toBe(3);
    expect(rig.face).not.toBeNull();
    expect(rig.root.position.y).toBeCloseTo(HERO_LINEUP.pedestal.height, 6);
    expect(rig.root.rotation.y).toBeCloseTo(HERO_LINEUP.facingYaw, 6);
    expect(host.compiled).toBe(compiled + 1);
    // Statues and heroes without a file keep their procedural models.
    expect(view.animatorOf('char.brann')).toBeNull();
    expect(view.animatorOf('char.kaizz')).not.toBeNull();
    view.dispose();
  });

  it('plays the entrance on the first view and the select clip on a later focus', () => {
    const view = new HeroLineupView(fakeHost(), (id) => id === 'char.kaizz' || id === 'char.brann', { reduceMotion: false }, (id) => (id === 'char.kaizz' ? fakeHeroTemplate() : null));
    view.focus('char.kaizz', true);
    view.update(1 / 60);
    expect(view.animatorOf('char.kaizz')!.base).toBe('entrance');
    view.focus('char.brann');
    for (let i = 0; i < 120; i++) view.update(1 / 60);
    expect(view.animatorOf('char.kaizz')!.base).toBe('idle');
    view.focus('char.kaizz');
    view.update(1 / 60);
    expect(view.animatorOf('char.kaizz')!.base).toBe('select');
    view.dispose();

    const calm = new HeroLineupView(fakeHost(), onlyKaizz, { reduceMotion: true }, () => fakeHeroTemplate());
    calm.focus('char.kaizz', true);
    calm.update(1 / 60);
    expect(calm.animatorOf('char.kaizz')!.base).toBe('idle');
    calm.dispose();
  });

  it('leaves the scene and releases every geometry and material it made (KZS-032)', () => {
    const host = fakeHost();
    const view = new HeroLineupView(host, (id) => id !== 'char.ilune', { reduceMotion: false });
    const mats = new Set<THREE.Material>(materialsOf(view.root));
    view.focus('char.vessa');
    for (let i = 0; i < 30; i++) view.update(1 / 60);
    view.refreshUnlocks();
    view.dispose();
    expect(host.scene.children).not.toContain(view.root);
    expect([...created].filter((g) => !disposed.has(g))).toHaveLength(0);
    mats.delete(ENEMY_OUTLINE); // module-level, shared by every model
    for (const m of mats) expect(disposedMaterials.has(m), m.type).toBe(true);
    expect(disposedMaterials.has(ENEMY_OUTLINE)).toBe(false);
    expect(host.iso.zoom).toBe(1);
  });
});
