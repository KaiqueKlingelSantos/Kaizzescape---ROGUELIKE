// World Evolution baseline (docs/world/QA_WORLD_REPORT.md): generation time, floor shape, rewards and the static
// level geometry (the real LevelView, built without a GPU) for every implemented biome. Not part of `npm test`
// (its name does not end in .test.ts): run it with `npm run world:baseline`, which writes
// e2e/artifacts/world/<WORLD_LABEL or baseline>.json, so the same numbers can be taken before and after each world
// change. Since W3a it also measures what the game camera draws: the static level triangles left after chunk culling
// with the camera on each room (1920×1080, zoom 1) and the cost of the per-frame cull along a walk through the floor.
import { describe, it } from 'vitest';
import type * as THREE from 'three';
import { IsoCamera } from '../src/render/isoCamera';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BIOMES } from '../src/data/biomes';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { LevelView } from '../src/render/level';
import { planComposition } from '../src/render/composition';

const SEEDS = 300;
const VIEW_SEEDS = 12;
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
const r2 = (v: number) => Math.round(v * 100) / 100;

function triCount(g: THREE.BufferGeometry): number {
  return g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
}

describe('world baseline', () => {
  it('measures', () => {
    const out: Record<string, unknown> = {};
    // Run biomes only: the Hearth (hub) is one authored room with no boss room, measured by renderstats --hearth.
    for (const biome of BIOMES.filter((b) => b.implemented && !b.hub)) {
      const gen: number[] = [];
      const attempts: number[] = [];
      const walk: number[] = [];
      const roomFloor: number[] = [];
      const corridor: number[] = [];
      const roomsN: number[] = [];
      const area: number[] = [];
      const types: Record<string, number> = {};
      const rewards: Record<string, number> = {};
      const obstaclesPerFight: number[] = [];
      const hazardRooms: number[] = [];
      const bareFight: number[] = [];
      let secretFloors = 0;
      for (let s = 1; s <= SEEDS; s++) {
        const seed = (s * 2654435761) >>> 0;
        const t0 = performance.now();
        const f = generateFloor(seed, biome);
        gen.push(performance.now() - t0);
        attempts.push(f.attempts);
        const m = f.map;
        let w = 0; let rf = 0; let co = 0;
        for (let i = 0; i < m.tiles.length; i++) {
          const t = m.tiles[i];
          if (m.isWalkableTile(t)) { w++; if (m.roomOf[i] >= 0) rf++; else co++; }
        }
        walk.push(w); roomFloor.push(rf); corridor.push(co); roomsN.push(f.rooms.length); area.push(m.width * m.height);
        if (f.rooms.some((r) => r.type === 'secret')) secretFloors++;
        for (const r of f.rooms) {
          types[r.type] = (types[r.type] ?? 0) + 1;
          rewards[r.reward] = (rewards[r.reward] ?? 0) + 1;
          if (r.type === 'combat' || r.type === 'elite') {
            let obs = 0; let haz = 0; let tiles = 0;
            for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
              const t = m.get(x, y); tiles++;
              if (t === Tile.Obstacle) obs++;
              if (t === Tile.Hazard) haz++;
            }
            obstaclesPerFight.push(obs);
            hazardRooms.push(haz > 0 ? 1 : 0);
            bareFight.push((tiles - obs - haz) / tiles);
          }
        }
      }
      // Presentation: build the real LevelView (geometry and instance matrices, no GPU upload) on a few seeds.
      const build: number[] = [];
      const plan: number[] = [];
      const meshes: number[] = [];
      const instances: number[] = [];
      const tris: number[] = [];
      const shadowCasters: number[] = [];
      let perMesh: Array<{ geo: string; count: number; tris: number; shadow: boolean }> = [];
      const viewTris: Record<string, number[]> = {};
      const cullMs: number[] = [];
      const iso = new IsoCamera();
      iso.resize(1920, 1080);
      for (let s = 1; s <= VIEW_SEEDS; s++) {
        const seed = (s * 2654435761) >>> 0;
        const f = generateFloor(seed, biome);
        const p0 = performance.now();
        planComposition(f);
        plan.push(performance.now() - p0);
        const t0 = performance.now();
        const view = new LevelView(f, biome);
        build.push(performance.now() - t0);
        let n = 0; let inst = 0; let tri = 0; let sc = 0;
        const list: typeof perMesh = [];
        view.group.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh || !mesh.visible) return;
          const count = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
          if (count === 0) return;
          n++; inst += count; tri += count * triCount(mesh.geometry);
          if (mesh.castShadow) sc++;
          list.push({ geo: mesh.name || mesh.geometry.type, count, tris: Math.round(count * triCount(mesh.geometry)), shadow: mesh.castShadow });
        });
        meshes.push(n); instances.push(inst); tris.push(tri); shadowCasters.push(sc);
        if (s === 1) perMesh = list;
        // What the game camera draws from each room's centre (static level only).
        for (const r of f.rooms) {
          iso.snap(r.cx + 0.5, r.cy + 0.5);
          view.cull(iso.camera);
          (viewTris[r.type] ??= []).push(view.cullStats().drawnTriangles);
        }
        // Cost of the per-frame cull while the camera walks room to room (0.25 tile per frame).
        for (let k = 1; k < f.rooms.length; k++) {
          const a = f.rooms[k - 1];
          const b = f.rooms[k];
          const steps = Math.max(1, Math.round(Math.hypot(b.cx - a.cx, b.cy - a.cy) / 0.25));
          for (let j = 0; j <= steps; j++) {
            iso.snap(a.cx + ((b.cx - a.cx) * j) / steps, a.cy + ((b.cy - a.cy) * j) / steps);
            const c0 = performance.now();
            view.cull(iso.camera);
            cullMs.push(performance.now() - c0);
          }
        }
        view.dispose();
      }
      out[biome.id] = {
        genMs: { avg: r2(avg(gen)), p50: r2(pct(gen, 0.5)), p99: r2(pct(gen, 0.99)), max: r2(Math.max(...gen)) },
        attemptsAvg: r2(avg(attempts)),
        mapArea: Math.round(avg(area)), walkable: Math.round(avg(walk)), roomFloor: Math.round(avg(roomFloor)), corridor: Math.round(avg(corridor)),
        walkableShareOfMap: r2(avg(walk) / avg(area)),
        roomsAvg: r2(avg(roomsN)),
        roomTypesPerFloor: Object.fromEntries(Object.entries(types).map(([k, v]) => [k, r2(v / SEEDS)])),
        rewardsPerFloor: Object.fromEntries(Object.entries(rewards).map(([k, v]) => [k, r2(v / SEEDS)])),
        secretFloorShare: r2(secretFloors / SEEDS),
        fightRooms: { obstacleTilesAvg: r2(avg(obstaclesPerFight)), hazardShare: r2(avg(hazardRooms)), openShare: r2(avg(bareFight)) },
        view: {
          planMs: r2(avg(plan)), buildMsAvg: r2(avg(build)), buildMsMax: r2(Math.max(...build)),
          meshes: r2(avg(meshes)), instances: Math.round(avg(instances)), tris: Math.round(avg(tris)), shadowCasters: r2(avg(shadowCasters)),
          perMeshSeed1: perMesh,
          cameraTrisByRoom: Object.fromEntries(Object.entries(viewTris).map(([k, v]) => [k, { avg: Math.round(avg(v)), max: Math.max(...v) }])),
          cullMs: { avg: Math.round(avg(cullMs) * 1000) / 1000, p99: Math.round(pct(cullMs, 0.99) * 1000) / 1000, max: Math.round(Math.max(...cullMs) * 1000) / 1000 },
        },
      };
    }
    const dir = path.resolve(process.cwd(), 'e2e', 'artifacts', 'world');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, `${process.env.WORLD_LABEL ?? 'baseline'}.json`), JSON.stringify(out, null, 2));
    console.log(JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { genMs: (v as { genMs: unknown }).genMs, view: { ...(v as { view: Record<string, unknown> }).view, perMeshSeed1: undefined } }])), null, 1));
  }, 600000);
});
