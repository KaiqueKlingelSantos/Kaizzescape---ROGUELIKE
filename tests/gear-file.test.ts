import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { GEAR } from '../src/data/gear';
import { WEAPON_MOTION } from '../src/data/swingPoses';
import { GEAR_FILE, parseGearFile } from '../src/render/gearFile';
import { gearAuthored, gearGeometry, handGeometry, useGearFile } from '../src/render/gearModels';

const bytes = new Uint8Array(readFileSync(`public/${GEAR_FILE}`));
const models = parseGearFile(bytes);
const tris = (g: BufferGeometry) => g.index!.count / 3;
const WEAPONS = GEAR.filter((g) => g.slot === 'weapon');
afterEach(() => useGearFile(null));

describe('the file of weapons and equipment', () => {
  it('has every piece of the game, whole, and weighs at most 1.6 MB', () => {
    expect(bytes.length).toBeLessThanOrEqual(1.6 * 1024 * 1024);
    for (const g of GEAR) expect(models.has(g.id), g.id).toBe(true);
    for (const [key, m] of models) {
      const n = m.getAttribute('position').count;
      expect(tris(m), key).toBeGreaterThan(300);
      expect(tris(m), key).toBeLessThanOrEqual(1800);
      expect(Math.max(...m.index!.array), key).toBeLessThan(n);
      for (const a of ['position', 'normal', 'color', 'aGlow']) expect([...m.getAttribute(a).array].every(Number.isFinite), `${key} ${a}`).toBe(true);
    }
  });

  it('gives every weapon the length its blows are measured with', () => {
    for (const g of WEAPONS) {
      const m = models.get(`${g.id}/hand`) ?? models.get(g.id)!;
      const { tip, butt } = WEAPON_MOTION[g.weapon!];
      m.computeBoundingBox();
      const { min, max } = m.boundingBox!;
      // A book strikes with its page: ribbon, chain and vine may pass its edges, never by half a page.
      const slack = g.weapon === 'grimoire' ? 0.25 : 0.01;
      expect(Math.abs(max.y - tip), `${g.id} tip`).toBeLessThanOrEqual(slack);
      expect(Math.abs(min.y - butt), `${g.id} butt`).toBeLessThanOrEqual(slack);
    }
  });

  it('has one knife for a hand, and a book both open and shut', () => {
    for (const g of WEAPONS) {
      const c = g.weapon!;
      expect(models.has(`${g.id}/hand`), g.id).toBe(c === 'dagger' || c === 'grimoire');
      expect(models.has(`${g.id}/shut`), g.id).toBe(c === 'grimoire');
    }
  });

  it('refuses a file cut short or of another kind', () => {
    expect(() => parseGearFile(bytes.slice(0, bytes.length - 4000))).toThrow(/cut short/);
    expect(() => parseGearFile(new Uint8Array(64))).toThrow(/not a gear file/);
  });

  it('is what the game shows once it is there, and the forms made in code before', () => {
    const id = 'gear.turnkey_blade';
    expect(gearAuthored()).toBe(false);
    const made = tris0(gearGeometry(id));
    useGearFile(models);
    expect(gearAuthored()).toBe(true);
    expect(tris0(gearGeometry(id))).toBe(tris(models.get(id)!));
    expect(tris0(gearGeometry(id))).not.toBe(made);
    expect(tris0(handGeometry('gear.needle_pair'))).toBe(tris(models.get('gear.needle_pair/hand')!));
  });

  it('never hands out the shared geometry itself', () => {
    useGearFile(models);
    expect(gearGeometry('gear.vigil_hood')).not.toBe(models.get('gear.vigil_hood'));
  });
});

const tris0 = (g: BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
