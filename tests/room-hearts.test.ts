import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { SURFACE_LOOK } from '../src/data/surfaces';
import { arenaFloorCode } from '../src/render/arenaFloors';
import { HEART_RADIUS, MAX_HEARTS, planHearts, type RoomHeart } from '../src/render/roomHearts';
import { generateFloor, type Floor, type Room } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';

/** The figure in each fight room's floor (docs/visual-overhaul/BIOME_REDESIGN.md §12). */
const worlds = BIOMES.filter((b) => SURFACE_LOOK[b.id]?.heart);
const SEEDS = [3, 77, 415, 8919, 20260];
const isFight = (r: Room) => r.type === 'combat' || r.type === 'elite';
const each = (f: (floor: Floor, hearts: RoomHeart[], id: string) => void) => {
  for (const b of worlds) for (const s of SEEDS) { const floor = generateFloor(s, b); f(floor, planHearts(floor), `${b.id} ${s}`); }
};

describe('the heart of a fight room', () => {
  it('five worlds have one of their own, no two the same', () => {
    expect(worlds).toHaveLength(5);
    expect(new Set(worlds.map((b) => SURFACE_LOOK[b.id]!.heart)).size).toBe(5);
  });

  it('nearly every fight room has one, no other room has', () => {
    let fights = 0, hearts = 0;
    each((floor, found, id) => {
      fights += floor.rooms.filter(isFight).length;
      hearts += found.length;
      expect(found.length, id).toBeLessThanOrEqual(MAX_HEARTS);
      for (const h of found) expect(isFight(floor.rooms[h.room]), id).toBe(true);
      expect(new Set(found.map((h) => h.room)).size, id).toBe(found.length);
    });
    expect(hearts / fights).toBeGreaterThanOrEqual(0.95);
  });

  it('lies near the middle, on ground alone', () => {
    each((floor, found, id) => {
      for (const h of found) {
        const room = floor.rooms[h.room];
        expect(h.radius, id).toBeGreaterThanOrEqual(HEART_RADIUS[0]);
        expect(h.radius, id).toBeLessThanOrEqual(HEART_RADIUS[1]);
        expect(Math.hypot(h.x - room.cx - 0.5, h.y - room.cy - 0.5), id).toBeLessThanOrEqual(3);
        for (let k = 0; k < 48; k++) for (const r of [h.radius, h.radius / 2]) {
          const t = floor.map.get(Math.floor(h.x + Math.cos(k * 0.1309) * r), Math.floor(h.y + Math.sin(k * 0.1309) * r));
          expect(t === Tile.Floor || t === Tile.Obstacle, `${id} room ${h.room}`).toBe(true);
        }
      }
    });
  });

  it('is the same for the same floor and leaves the floor alone', () => {
    const floor = generateFloor(415, worlds[0]);
    const before = JSON.stringify(floor.rooms) + floor.map.tiles.join('');
    expect(planHearts(floor)).toEqual(planHearts(floor));
    expect(JSON.stringify(floor.rooms) + floor.map.tiles.join('')).toBe(before);
  });

  it('is lit only for an elite, and stays smaller than the warden\'s', () => {
    each((floor, found, id) => { for (const h of found) expect(h.lit, id).toBe(floor.rooms[h.room].type === 'elite'); });
    for (const b of worlds) expect(HEART_RADIUS[1], b.id).toBeLessThan(SURFACE_LOOK[b.id]!.dais!.radius / 2 + 1);
  });

  it('is written once into the ground, only where the world has one', () => {
    for (const b of BIOMES) {
      const look = SURFACE_LOOK[b.id];
      if (!look?.dais) continue;
      const code = arenaFloorCode(look.dais, look.heart);
      expect(code.match(/float kzsHeartLight\(/g) ?? [], b.id).toHaveLength(look.heart ? 1 : 0);
      expect(code.match(/vec2 kzsFieldAt\(/g) ?? [], b.id).toHaveLength(look.heart ? 1 : 0);
      expect(code, b.id).not.toMatch(/undefined|NaN/);
      expect((code.match(/\{/g) ?? []).length, b.id).toBe((code.match(/\}/g) ?? []).length);
    }
  });
});
