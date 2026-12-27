import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { DOORS, DOOR_RULES, doorLook } from '../src/data/doors';
import { doorPose, DoorSet, type DoorPose } from '../src/render/doors';
import { GUST_RULES, Gusts, wallSpots } from '../src/render/gusts';
import { LevelView } from '../src/render/level';
import { LEVEL_KITS } from '../src/render/kits';
import { generateFloor } from '../src/world/dungeon';
import { Tile, TileMap } from '../src/world/tilemap';

/** docs/world-interaction/REACTIVE_ENVIRONMENT.md */
const FIGHTS = BIOMES.filter((b) => b.implemented && b.id !== 'biome.hearth');
const pose = (): DoorPose => ({ x: 0, y: 0, sx: 1, sy: 1, lean: 0 });
/** How high a gate of height 1.7 reaches in this pose; nothing when it has no width. */
const reach = (p: DoorPose) => (p.sx < 0.02 ? 0 : p.y + 1.7 * p.sy);

describe('fight doors', () => {
  it('move and sound in their own way in each world', () => {
    const five = FIGHTS.filter((b) => b.id !== 'biome.prison_heart').map((b) => doorLook(b.id));
    expect(new Set(five.map((d) => d.move)).size).toBe(5);
    expect(new Set(five.map((d) => d.voice)).size).toBe(5);
    for (const b of FIGHTS) expect(DOORS[b.id], b.id).toBeDefined();
  });

  it.each(FIGHTS.map((b) => b.id))('%s: shut is the gate as it was, open leaves nothing in the way, both ways round', (id) => {
    const { move } = doorLook(id), p = pose();
    doorPose(move, 1, true, p);
    expect(p).toEqual(pose());
    doorPose(move, 1, false, p);
    expect(p).toEqual(pose());
    for (const closing of [true, false]) {
      doorPose(move, 0, closing, p);
      // A gate that comes down from above is over everyone's head until it falls.
      expect(reach(p) <= 0.03 || p.y > 1.9 || p.sy < 0.02, `${closing}`).toBe(true);
    }
    // Closing, it stands in the way before half of its time is gone.
    doorPose(move, 0.75, true, p);
    expect(reach(p)).toBeGreaterThan(0.9);
  });

  it('only doors that changed move, and an open one is let go of', () => {
    const set = new DoorSet();
    set.sync([5, 6, 7], 0);
    expect(set.moving(0.05)).toBe(true);
    expect(set.moving(DOOR_RULES.close + DOOR_RULES.stagger * 2 + 0.01)).toBe(false);
    set.sync([5, 6, 7], 3); // the secret wall opened: same doors
    expect(set.moving(3.01)).toBe(false);
    set.sync([], 4);
    expect(set.cells.length).toBe(3);
    expect(set.moving(4.1)).toBe(true);
    set.sweep(4 + DOOR_RULES.open + DOOR_RULES.stagger * 2 + 0.01);
    expect(set.cells.length).toBe(0);
  });

  it('a gate that opens while it was still closing goes back from where it is', () => {
    const set = new DoorSet();
    set.sync([5], 0);
    const half = DOOR_RULES.close * 0.5, before = set.stand(0, half);
    set.sync([], half);
    expect(Math.abs(set.stand(0, half) - before)).toBeLessThan(0.05);
  });

  it('are drawn while they leave, and gone after', () => {
    const forest = BIOMES[0], floor = generateFloor(3, forest), view = new LevelView(floor, forest, 'medium');
    const drawn = () => { let n = 0; view.group.traverse((o) => { if (o.name === 'level.doors') n += (o as THREE.InstancedMesh).count; }); return n; };
    const tiles = floor.rooms[1].doors.filter((d) => !d.secret).flatMap((d) => d.tiles);
    for (const t of tiles) floor.map.set(t.x, t.y, Tile.DoorClosed);
    view.refreshDynamic();
    expect(drawn()).toBe(tiles.length);
    for (let i = 0; i < 60; i++) view.update(1 / 60);
    for (const t of tiles) floor.map.set(t.x, t.y, Tile.DoorOpen);
    view.refreshDynamic();
    expect(drawn()).toBe(tiles.length);
    for (let i = 0; i < 90; i++) view.update(1 / 60);
    expect(drawn()).toBe(0);
    view.dispose();
  });
});

describe('walls a blast reaches', () => {
  const map = new TileMap(12, 12);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) map.set(x, y, x === 0 || y === 0 || x === 11 || y === 11 ? Tile.Wall : Tile.Floor);
  const spots = () => Array.from({ length: GUST_RULES.wallSpots }, () => ({ x: 0, y: 0 }));
  it('shed dust on the side the room sees, a few at most', () => {
    const out = spots(), n = wallSpots(map, 2, 6, 3, out);
    expect(n).toBeGreaterThan(1);
    expect(n).toBeLessThanOrEqual(GUST_RULES.wallSpots);
    for (let i = 0; i < n; i++) { expect(map.solidAt(out[i].x, out[i].y)).toBe(false); expect(out[i].x).toBeCloseTo(1.08, 5); }
  });
  it('and nothing falls where no wall is near', () => {
    expect(wallSpots(map, 6, 6, 3, spots())).toBe(0);
  });
});

describe('gusts', () => {
  it('keep to their slots, the oldest making room, and die by themselves', () => {
    const g = new Gusts();
    for (let i = 0; i < 20; i++) { g.blow(i * 3, 0, 2); g.update(0.01, -99, -99); }
    expect(g.alive).toBe(GUST_RULES.slots);
    for (let i = 0; i < 300; i++) g.update(1 / 60, -99, -99);
    expect(g.alive).toBe(0);
  });
  it('a storm of shots at one spot is one gust', () => {
    const g = new Gusts();
    expect(g.blow(4, 4, 1.5)).toBe(true);
    for (let i = 1; i < 10; i++) expect(g.blow(4 + i * 0.05, 4, 1.5)).toBe(false);
    expect(g.alive).toBe(1);
  });
  it('small bursts move nothing', () => {
    const g = new Gusts();
    g.blow(0, 0, GUST_RULES.least * 0.9);
    expect(g.alive).toBe(0);
  });
  it('every sculpted world says how its scatter moves', () => {
    for (const b of FIGHTS) expect(LEVEL_KITS[b.id]?.loose, b.id).toBeDefined();
  });
});
