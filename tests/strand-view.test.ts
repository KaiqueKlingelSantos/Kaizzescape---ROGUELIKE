import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { STRAND } from '../src/data/boltVfx';
import { WEAVES } from '../src/render/blastShapes';
import { StrandView } from '../src/render/strandView';

const at = (v: StrandView, name: string, i = 0): number[] => { const a = v.mesh.geometry.getAttribute(name) as THREE.InstancedBufferAttribute; return [0, 1, 2, 3].map((k) => a.getComponent(i, k)); };
const line = (y: number) => ({ x0: 0, y0: y, x1: 6, y1: y });

describe('lances and chains', () => {
  it('a lance is as wide as it hits, in the matter of its last element with the first inside', () => {
    const v = new StrandView();
    v.lance([line(1)], 0.55, ['ice', 'fire']);
    expect(at(v, 'aWay')).toEqual([0, 1, 6, 1]);
    expect(at(v, 'aState')[0]).toBeCloseTo(0.55, 5);
    const [matter, kin, , chain] = at(v, 'aLook');
    expect([WEAVES[matter], WEAVES[kin], chain]).toEqual(['flame', 'crystal', 0]);
  });

  it('a chain has one piece for each jump', () => {
    const v = new StrandView();
    v.chain([{ x: 0, y: 0 }, { x: 3, y: 1 }, { x: 5, y: 0 }], ['lightning']);
    expect(v.live).toBe(2);
    expect(at(v, 'aWay', 1)).toEqual([3, 1, 5, 0]);
    expect(at(v, 'aLook')[3]).toBe(1);
  });

  it('goes away by itself, the older ones first, and the rest stay where they are', () => {
    const v = new StrandView();
    v.lance([line(1)], 0.3, []);
    v.update(STRAND.life / 2);
    v.lance([line(2)], 0.3, []);
    v.update(STRAND.life / 2 + 0.01);
    expect(v.live).toBe(1);
    expect(at(v, 'aWay')).toEqual([0, 2, 6, 2]);
    v.update(STRAND.life);
    expect(v.mesh.visible).toBe(false);
  });

  it('never keeps more than its cap: the oldest gives way', () => {
    const v = new StrandView();
    for (let i = 0; i < STRAND.cap + 7; i++) v.lance([line(i)], 0.3, []);
    expect(v.live).toBe(STRAND.cap);
    expect(at(v, 'aWay')[1]).toBe(7);
    expect(at(v, 'aWay', STRAND.cap - 1)[1]).toBe(STRAND.cap + 6);
  });

  it('is one draw', () => { expect(new StrandView().group.children).toHaveLength(1); });
});
