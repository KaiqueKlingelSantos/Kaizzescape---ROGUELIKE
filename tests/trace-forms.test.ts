import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { getTrace, TRACE_RULES, TRACES } from '../src/data/traces';
import { buildTrace, nearness, poseTrace, TRACE_FORMS } from '../src/render/traces';

/** docs/world-interaction/NARRATIVE_DISCOVERIES.md: every find looks like what its words say it is. */
const meshes = (r: ReturnType<typeof buildTrace>) => { const out: THREE.Mesh[] = []; r.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); return out; };

describe('the forms of the traces', () => {
  it('there is one for each, and no other', () => expect([...TRACE_FORMS].sort()).toEqual(TRACES.map((t) => t.id).sort()));

  it('no two are the same', () => {
    const seen = new Set(TRACES.map((t) => { const p = (buildTrace(t.id).parts.painted as THREE.Mesh).geometry.getAttribute('position'); return `${p.count}:${[...p.array].reduce((a, b) => a + b, 0).toFixed(3)}`; }));
    expect(seen.size).toBe(TRACES.length);
  });

  it.each(TRACES.map((t) => t.id))('%s: stands on its tile, light and whole', (id) => {
    const r = buildTrace(id), all = meshes(r);
    r.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(r.parts.painted, true);
    expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z)).toBeLessThan(0.85);
    expect(box.min.y).toBeGreaterThan(-0.2);
    expect(box.max.y).toBeLessThan(2);
    let tris = 0;
    for (const m of all) {
      tris += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3;
      for (const k of ['position', 'normal']) expect([...m.geometry.getAttribute(k).array].every(Number.isFinite), k).toBe(true);
    }
    expect(all.length).toBeLessThanOrEqual(4);
    expect(tris).toBeLessThan(6500);
  });

  it('writing shows to whoever comes near, and stays a little once read', () => {
    const def = getTrace('trace.forest.tally'), r = buildTrace(def.id), ink = r.parts.ink as THREE.Mesh, shown = () => (ink.visible ? (ink.material as THREE.MeshStandardMaterial).opacity : 0);
    expect(nearness(TRACE_RULES.fades + 1)).toBe(0);
    expect(nearness(TRACE_RULES.shows - 0.5)).toBe(1);
    poseTrace(r, def, 0, false, null, 0, 0);
    expect(shown()).toBe(0);
    expect(r.parts.leaf.visible).toBe(false);
    poseTrace(r, def, 1, false, null, 0, 0);
    expect(shown()).toBe(1);
    poseTrace(r, def, 0, false, null, 3, 0);
    expect(shown()).toBeGreaterThan(0.3);
    expect(r.parts.leaf.visible).toBe(false);
  });

  it('an echo is not there during a fight, and leaves the way it was answered', () => {
    const def = getTrace('trace.void.echo'), at = (answer: string | null, gone: number, away = false) => { const r = buildTrace(def.id); poseTrace(r, def, 1, away, answer, gone, 0); return r.parts.ghost; };
    expect(at(null, 0).visible).toBe(true);
    expect(at(null, 0, true).visible).toBe(false);
    const [a, b] = def.answers!;
    expect(at(a, TRACE_RULES.leaving / 2).position.distanceTo(at(b, TRACE_RULES.leaving / 2).position)).toBeGreaterThan(0.1);
    for (const x of [a, b]) expect(at(x, TRACE_RULES.leaving + 0.1).visible).toBe(false);
  });
});
