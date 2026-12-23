import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SEAM_GATES } from '../src/data/artDirection';
import { BIOME_BY_ID } from '../src/data/biomes';
import { HEARTH_BIOME_ID, HEARTH_LAYOUT, HEARTH_PROPS, HEARTH_STATIONS } from '../src/data/hearth';
import { planComposition } from '../src/render/composition';
import { HearthView } from '../src/render/hearthView';
import { hubInlay, threadCurve } from '../src/render/hubInlay';
import { gatePieces, GATE_STRETCH, windowPane, type GateId } from '../src/render/kits/hearthGates';
import { join, triangles } from '../src/render/sculpt';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';

/** The seams' gates and the Hearth's inlay (docs/visual-overhaul/HUB_REDESIGN.md). */
const floor = generateFloor(1, BIOME_BY_ID.get(HEARTH_BIOME_ID)!);
const IDS = Object.keys(SEAM_GATES) as GateId[];
const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };

describe('Seam gates (render/kits/hearthGates.ts)', () => {
  it('there is one gate for each seam of the Hearth', () => {
    expect(HEARTH_STATIONS.filter((s) => s.kind === 'seam').map((s) => s.target).sort()).toEqual([...IDS].sort());
  });

  it.each(IDS)('%s towers over the hero, in finite geometry inside its triangle budget', (id) => {
    const fine = join(gatePieces(id, true)), low = join(gatePieces(id, false));
    const b = box(fine);
    expect(b.max.y).toBeGreaterThan(3.5);
    expect(b.max.y).toBeLessThan(7);
    for (const v of fine.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
    expect(triangles(fine)).toBeLessThanOrEqual(6500);
    expect(triangles(low)).toBeLessThanOrEqual(4500);
    expect(triangles(low)).toBeLessThanOrEqual(triangles(fine));
  });

  it.each(IDS)('%s has a window at least 1.5 m wide and 2 m tall, its rim marked and its middle deep', (id) => {
    const pane = windowPane(id);
    const b = box(pane);
    expect(b.max.x - b.min.x).toBeGreaterThan(1.5);
    expect(b.max.y - b.min.y).toBeGreaterThan(2);
    expect(b.max.y).toBeLessThan(SEAM_GATES[id].top * GATE_STRETCH);
    const gate = pane.getAttribute('gate');
    let rim = 1, deep = 0;
    for (let i = 0; i < gate.count; i++) {
      rim = Math.min(rim, gate.getZ(i));
      deep = Math.max(deep, gate.getZ(i));
      expect(gate.getW(i)).toBe(SEAM_GATES[id].cell);
    }
    expect(rim).toBe(0);
    expect(deep).toBeGreaterThan(0.95);
  });

  it('nobody walks through a gate: its opening and both feet block', () => {
    for (const p of HEARTH_PROPS.filter((x) => x.kind === 'gateFoot' || x.kind === 'seamVeil')) {
      expect(HEARTH_LAYOUT[p.y][p.x], `${p.station} ${p.x},${p.y}`).toBe('o');
      expect(floor.map.get(p.x, p.y)).toBe(Tile.Obstacle);
    }
    for (const s of HEARTH_STATIONS.filter((x) => x.kind === 'seam')) {
      expect(HEARTH_PROPS.filter((p) => p.kind === 'gateFoot' && p.station === s.id), s.id).toHaveLength(2);
    }
  });
});

describe('The Hearth inlay (render/hubInlay.ts)', () => {
  const inlay = hubInlay(floor)!;

  it('leads one thread from the wheel to each gate, over open floor up to the sill', () => {
    expect(inlay.threads.map((t) => t.cell).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (const t of inlay.threads) {
      const curve = threadCurve(t);
      const sill = curve.getPoint(1);
      for (const p of curve.getSpacedPoints(40)) {
        if (p.distanceTo(sill) < 0.5) continue; // the sill itself, on the gate's own tile when it stands diagonally
        expect(floor.map.get(Math.floor(p.x), Math.floor(p.z)), `thread ${t.cell} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBe(Tile.Floor);
      }
      const from = curve.getPoint(0);
      expect(Math.hypot(from.x - inlay.center[0], from.z - inlay.center[1])).toBeLessThan(inlay.radius);
    }
  });

  it('keeps grass and pebbles off the wheel and the threads', () => {
    const plan = planComposition(floor);
    const kept = (x: number, z: number) => plan.decorKeepout[Math.floor(z) * floor.map.width + Math.floor(x)];
    for (const t of inlay.threads) for (const p of threadCurve(t).getSpacedPoints(30)) expect(kept(p.x, p.z)).toBe(1);
    for (let a = 0; a < 12; a++) expect(kept(inlay.center[0] + Math.cos(a / 2) * 2.6, inlay.center[1] + Math.sin(a / 2) * 2.6)).toBe(1);
  });
});

describe('Sealed and open seams (HearthView.showSeams)', () => {
  it('starts open and weaves shut only the seams the player has not reached', () => {
    const view = new HearthView(floor);
    expect(view.lights.open.value).toEqual([1, 1, 1, 1, 1, 1, 1]);
    view.showSeams((id) => id === 'biome.forgotten_forest');
    expect(view.lights.open.value).toEqual([1, 0, 0, 0, 0, 0, 0]);
    view.dispose();
  });

  it('holds the light running along the threads still under "Reduce flashing"', () => {
    const view = new HearthView(floor);
    view.update(1);
    const at = view.lights.flow.value;
    expect(at).toBeGreaterThan(0);
    view.reduceFlashing = true;
    view.update(1);
    expect(view.lights.flow.value).toBe(at);
    view.dispose();
  });

  it('stays under 60 thousand triangles, 40 thousand on Low', () => {
    const count = (fine: boolean) => {
      const view = new HearthView(floor, { fine });
      let n = 0;
      view.group.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) n += triangles(g); });
      view.dispose();
      return n;
    };
    const [high, low] = [count(true), count(false)];
    console.info(`hearth set: ${high} triangles, ${low} on Low`);
    expect(high).toBeLessThanOrEqual(60_000);
    expect(low).toBeLessThanOrEqual(40_000);
  });
});
