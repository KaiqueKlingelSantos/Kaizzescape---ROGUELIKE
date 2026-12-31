import { streamFor, type Rng } from '../core/rng';
import { BOONS, getProp, PROP_PLACEMENT, PROP_TABLES, type PropKindId, type PropRewardType, type PropRoomType } from '../data/props';
import type { Floor, Room } from './dungeon';
import { Tile } from './tilemap';

/** What an object will pay, decided when the floor is generated. */
export interface PropReward {
  readonly type: PropRewardType;
  /** Meaning per type: see `PropRewardRow`. */
  readonly amount: number;
  /** Boon id for `boon` rewards. */
  readonly boon: string | null;
}

/** One destructible object of a floor. `index` identifies it for the whole floor. */
export interface PropSpec {
  readonly index: number;
  readonly kind: PropKindId;
  readonly x: number;
  readonly y: number;
  readonly room: number;
  /** Turn of the model (presentation). */
  readonly angle: number;
  readonly reward: PropReward;
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

interface Spot { x: number; y: number }

/**
 * Places a floor's destructible objects and draws their rewards. Runs after every other stage on its own seed streams
 * and only adds `floor.props`, so tiles, rooms, encounters and loot of a seed are unchanged.
 */
export function planProps(floor: Floor): PropSpec[] {
  const table = floor.kind === 'floor' ? PROP_TABLES[floor.biomeId] : undefined;
  if (!table) return [];
  const rng = streamFor(floor.seed, 'props');
  const rewards = streamFor(floor.seed, 'props.rewards');
  const out: PropSpec[] = [];
  const spots = floor.rooms.map((room) => (room.type in table.plain ? candidates(floor, room, rng) : []));

  const place = (kind: PropKindId, room: Room): boolean => {
    if (out.length >= PROP_PLACEMENT.maxPerFloor) return false;
    const list = spots[room.index];
    const radius = getProp(kind).radius;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!floor.map.circleFree(s.x, s.y, radius, (t) => t === Tile.Floor)) continue;
      if (out.some((p) => Math.hypot(p.x - s.x, p.y - s.y) < PROP_PLACEMENT.spacing)) continue;
      list.splice(i, 1);
      out.push({ index: out.length, kind, x: s.x, y: s.y, room: room.index, angle: rng.range(0, Math.PI * 2), reward: rollReward(kind, rewards) });
      return true;
    }
    return false;
  };

  // The healing objects first: they are promised per floor, so they get the pick of the fight rooms.
  const fights = floor.rooms.filter((r) => r.type === 'combat' || r.type === 'elite');
  const [healMin, healMax] = table.healPerFloor;
  let heals = rng.int(healMin, healMax + 1);
  for (const room of rng.shuffle([...fights])) if (heals > 0 && place(table.healId, room)) heals--;
  for (const room of floor.rooms) {
    const range = table.plain[room.type as PropRoomType];
    if (!range) continue;
    if (fights.includes(room) && rng.chance(table.blastChance)) place(table.blastId, room);
    for (let n = rng.int(range[0], range[1] + 1); n > 0; n--) place(table.plainId, room);
  }
  return out;
}

/** Shuffled floor spots along the room's walls that respect every clearance. */
function candidates(floor: Floor, room: Room, rng: Rng): Spot[] {
  const P = PROP_PLACEMENT;
  const { map } = floor;
  const out: Spot[] = [];
  const near = (x: number, y: number, ox: number, oy: number, r: number) => Math.hypot(ox - x, oy - y) < r;
  for (let ty = room.y; ty < room.y + room.h; ty++) {
    for (let tx = room.x; tx < room.x + room.w; tx++) {
      if (map.get(tx, ty) !== Tile.Floor || map.roomOf[ty * map.width + tx] !== room.index) continue;
      // Along the walls, or along the brink where the Void has eaten them (not around a hole in the middle).
      const side = Math.min(tx - room.x, ty - room.y, room.x + room.w - 1 - tx, room.y + room.h - 1 - ty);
      if (!SIDES.some(([dx, dy]) => { const t = map.get(tx + dx, ty + dy); return t === Tile.Wall || (t === Tile.Rift && side <= P.brink); })) continue;
      // An obstacle on the camera's side would hide the object.
      if ([[1, 0], [0, 1], [1, 1]].some(([dx, dy]) => map.get(tx + dx, ty + dy) === Tile.Obstacle)) continue;
      let open = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && map.walkableAt(tx + dx, ty + dy)) open++;
      if (open < P.minOpenNeighbors) continue;
      const x = tx + 0.5 + rng.range(-P.jitter, P.jitter);
      const y = ty + 0.5 + rng.range(-P.jitter, P.jitter);
      if (near(x, y, room.cx + 0.5, room.cy + 0.5, P.centerClearance)) continue;
      if (room.doors.some((d) => d.tiles.some((t) => near(x, y, t.x + 0.5, t.y + 0.5, P.doorClearance)))) continue;
      if (room.spawnPoints.some((s) => near(x, y, s.x, s.y, P.spawnClearance))) continue;
      out.push({ x, y });
    }
  }
  return rng.shuffle(out);
}

function rollReward(kind: PropKindId, rng: Rng): PropReward {
  const rows = getProp(kind).rewards;
  const row = rows[rng.weightedIndex(rows.map((r) => r.weight))];
  const min = row.min ?? 0;
  const max = row.max ?? min;
  const amount = row.type === 'gold' ? rng.int(min, max + 1) : min;
  return { type: row.type, amount, boon: row.type === 'boon' ? rng.pick(BOONS).id : null };
}
