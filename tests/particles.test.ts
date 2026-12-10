import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ParticleSystem } from '../src/render/particles';

// KZS-026: live particles stay packed at the front of the buffer, and the draw range and the GPU upload cover
// only them, instead of the whole preset capacity.
const drawCount = (p: ParticleSystem): number => p.points.geometry.drawRange.count;
const uploadEnd = (p: ParticleSystem, name: string): number => {
  const a = p.points.geometry.getAttribute(name) as THREE.BufferAttribute;
  return a.updateRanges.reduce((m, r) => Math.max(m, r.start + r.count), 0);
};
const emitN = (p: ParticleSystem, n: number, life: number): void => {
  for (let i = 0; i < n; i++) p.emit(i, 0, 1, 0, 0, 0, 0xffffff, life, 0.2);
};

describe('particles: packed live range (KZS-026)', () => {
  it('draws and uploads only the live particles', () => {
    const p = new ParticleSystem(1000);
    expect(drawCount(p)).toBe(0);
    emitN(p, 25, 1);
    p.update(1 / 60);
    expect(p.alive).toBe(25);
    expect(drawCount(p)).toBe(25);
    expect(uploadEnd(p, 'position')).toBe(25 * 3);
    expect(uploadEnd(p, 'aAlpha')).toBe(25);
  });

  it('a dead particle is replaced by the last live one, so the live ones stay packed', () => {
    const p = new ParticleSystem(100);
    emitN(p, 5, 1);
    p.emit(99, 0, 1, 0, 0, 0, 0xffffff, 0.01, 0.2); // dies first
    emitN(p, 4, 1);
    p.update(0.02);
    expect(p.alive).toBe(9);
    const pos = p.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const xs = Array.from({ length: p.alive }, (_, i) => pos.getX(i));
    expect(xs).not.toContain(99);
    for (let i = 0; i < p.alive; i++) expect(pos.getY(i)).toBeGreaterThan(0);
  });

  it('everything expires to an empty draw, and clear() empties at once', () => {
    const p = new ParticleSystem(100);
    emitN(p, 40, 0.1);
    p.update(0.05);
    expect(p.alive).toBe(40);
    p.update(0.1);
    expect(p.alive).toBe(0);
    expect(drawCount(p)).toBe(0);
    emitN(p, 10, 1);
    p.clear();
    expect(p.alive).toBe(0);
    expect(drawCount(p)).toBe(0);
  });

  it('a full buffer keeps its capacity: new particles overwrite slots instead of growing', () => {
    const p = new ParticleSystem(50);
    emitN(p, 80, 1);
    expect(p.alive).toBe(50);
    p.update(1 / 60);
    expect(drawCount(p)).toBe(50);
    expect(p.capacity).toBe(50);
  });

  it('the upkeep per frame scales with the live particles, not the capacity', () => {
    const big = new ParticleSystem(8000);
    emitN(big, 30, 5);
    big.update(1 / 60);
    expect(uploadEnd(big, 'aColor')).toBe(30 * 3);
  });
});
