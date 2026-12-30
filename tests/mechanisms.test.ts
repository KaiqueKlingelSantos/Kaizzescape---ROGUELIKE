import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { getMechanism, MECHANISM_RULES as R, MECHANISMS } from '../src/data/mechanisms';
import * as THREE from 'three';
import { CHARACTERS } from '../src/data/characters';
import { MechanismView } from '../src/render/mechanismView';
import { World } from '../src/sim/world';
import { RunState } from '../src/sim/run';
import { generateFloor, validateFloor, type Floor } from '../src/world/dungeon';
import { hiddenGround, secretDoor } from '../src/world/hidden';
import { Tile } from '../src/world/tilemap';
import { DT, makeWorld, record, step } from './helpers';

/** docs/world-interaction/ENVIRONMENTAL_MECHANISMS.md */
const REALMS = MECHANISMS.map((m) => ({ def: m, biome: BIOMES.find((b) => b.id === m.biome)! }));

/** A world on a floor of this biome that has the mechanism, its room won, the hero in the middle of it. */
function withMechanism(biomeId: string, from = 1): { w: World; floor: Floor } {
  for (let seed = from; seed < from + 200; seed++) {
    const plan = generateFloor(seed, BIOMES.find((b) => b.id === biomeId)!);
    if (!plan.mechanism) continue;
    const w = new World(plan, new RunState(seed, 'char.kaizz', [], [], 0, [{ biomeId, kind: 'floor' }]));
    w.ps.hazardTimer = 1e9;
    const room = w.floor.rooms[plan.mechanism.room];
    w.rooms.state[room.index].phase = 'cleared';
    w.rooms.state[room.index].visited = true;
    w.player.x = room.cx + 0.5;
    w.player.y = room.cy + 0.5;
    step(w, 1);
    return { w, floor: w.floor };
  }
  throw new Error(`no mechanism in ${biomeId}`);
}
const mech = (w: World) => w.rooms.mechanism.state!;
const press = (w: World, part: number) => w.rooms.interact(w.rooms.interactableById(mech(w).parts[part].id)!);
const offered = (w: World) => mech(w).parts.filter((p) => { const it = w.rooms.interactableById(p.id); return it && !it.used; }).length;
const wait = (w: World, s: number) => step(w, Math.ceil(s / DT));
const onto = (w: World, part: number, dx = 0) => { w.player.x = mech(w).parts[part].x + dx; w.player.y = mech(w).parts[part].y; w.player.vx = w.player.vy = 0; step(w, 1); };
const shut = (w: World) => { const d = secretDoor(w.floor)!; return w.map.get(d.x, d.y) === Tile.SecretWall; };

describe('where they stand', () => {
  it.each(REALMS.map((r) => [r.def.id, r] as const))('%s: on 200 floors, in reach, out of the way, and the same for the same seed', (_id, { def, biome }) => {
    let walls = 0, found = 0;
    for (let s = 1; s <= 200; s++) {
      const f = generateFloor(s, biome), m = f.mechanism, door = secretDoor(f);
      if (door) walls++;
      if (!m) continue;
      found++;
      expect(m.id).toBe(def.id);
      expect(validateFloor(f)).toEqual([]);
      if (s < 40) expect(generateFloor(s, biome).mechanism).toEqual(m);
      const room = f.rooms[m.room], w = f.map.width;
      expect(room.doors.some((d) => d.secret && d.toRoom === door!.room)).toBe(true);
      expect(room.type).not.toBe('boss');
      expect(m.tiles).toHaveLength(def.parts);
      const seen = new Set([room.cy * w + room.cx]), todo = [...seen];
      while (todo.length) { const i = todo.pop()!; for (const j of [i + 1, i - 1, i + w, i - w]) if (!seen.has(j) && f.map.isWalkableTile(f.map.tiles[j])) { seen.add(j); todo.push(j); } }
      for (const t of m.tiles) {
        const x = t % w, y = (t / w) | 0;
        expect(f.map.tiles[t]).toBe(def.part === 'post' ? Tile.Obstacle : Tile.Floor);
        expect(f.map.roomOf[t]).toBe(room.index);
        expect(def.part === 'post' ? [t + 1, t - 1, t + w, t - w].some((j) => seen.has(j)) : seen.has(t)).toBe(true);
        for (const d of room.doors) for (const q of d.tiles) expect(Math.hypot(q.x - x, q.y - y)).toBeGreaterThanOrEqual(R.fromDoor);
        expect(Math.hypot(room.cx - x, room.cy - y)).toBeGreaterThanOrEqual(R.fromMiddle);
        for (const p of f.props) expect(Math.hypot(p.x - x - 0.5, p.y - y - 0.5)).toBeGreaterThanOrEqual(R.fromProp);
      }
      expect([...m.order].sort()).toEqual(m.tiles.map((_, i) => i));
    }
    expect(found / walls).toBeGreaterThan(0.25);
    expect(found / walls).toBeLessThan(0.65);
  });

  it('stand clear of everything else one can use', () => {
    for (const { biome } of REALMS) for (let from = 1; from < 120; from += 30) {
      const { w } = withMechanism(biome.id, from), own = new Set(mech(w).parts.map((p) => p.id));
      for (const p of mech(w).parts) for (const it of w.interactables) if (!own.has(it.id)) expect(Math.hypot(it.x - p.x, it.y - p.y), `${w.floor.seed} ${it.kind}`).toBeGreaterThan(1.7);
    }
  });
});

describe('how they look', () => {
  it('take three draws at most, and what lies on the floor stays under the ground signs of attacks until the room is won', () => {
    for (const { def, biome } of REALMS) {
      const { w } = withMechanism(biome.id), s = mech(w);
      s.awake = false;
      const view = new MechanismView(s, w.map, new THREE.MeshBasicMaterial());
      view.update(1 / 60, 0);
      const meshes = view.group.children as THREE.InstancedMesh[];
      expect(meshes.length).toBeLessThanOrEqual(3);
      const m = new THREE.Matrix4(), v = new THREE.Vector3();
      const top = () => { let y = -9; for (const mesh of meshes) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); const p = mesh.geometry.getAttribute('position'); for (let k = 0; k < p.count; k++) y = Math.max(y, v.fromBufferAttribute(p, k).applyMatrix4(m).y); } return y; };
      if (def.part === 'post') continue;
      expect(top(), def.id).toBeLessThan(0.055);
      s.awake = true;
      for (let i = 0; i < 90; i++) view.update(1 / 60, i / 60);
      expect(top(), def.id).toBeGreaterThan(0.12);
      view.dispose();
    }
  });

  it('the lamps can be lit in time by the slowest hero, with half the time to spare for the way round things', () => {
    const slow = Math.min(...CHARACTERS.map((c) => c.stats.moveSpeed)), forest = REALMS[0];
    for (let s = 1; s <= 400; s++) {
      const floor = generateFloor(s, forest.biome), m = floor.mechanism;
      if (!m) continue;
      const W = floor.map.width, d = (a: number, b: number) => Math.hypot((a % W) - (b % W), Math.floor(a / W) - Math.floor(b / W)), [a, b, c] = m.tiles;
      const way = Math.min(d(a, b) + d(b, c), d(b, a) + d(a, c), d(a, c) + d(c, b));
      expect(way / slow).toBeLessThan(forest.def.amount / 2);
    }
  }, 20_000); // four hundred floors to build: about 5 s on a slow machine
});

describe('what they do', () => {
  it('sleep until the room is won: no key is offered and nothing answers', () => {
    for (const { biome, def } of REALMS) {
      const { w } = withMechanism(biome.id), ev = record(w, ['mechanism']);
      w.rooms.state[mech(w).room].phase = 'active';
      ev.mechanism.length = 0;
      step(w, 1);
      expect(offered(w)).toBe(0);
      if (def.part === 'post') for (let i = 0; i < def.parts; i++) press(w, i);
      else { onto(w, w.floor.mechanism!.order[0]); wait(w, 4); }
      expect(ev.mechanism).toHaveLength(0);
      expect(shut(w)).toBe(true);
    }
  });

  it('the lamps: all three alight at once; one gone dark must be lit again', () => {
    const { w } = withMechanism('biome.forgotten_forest'), ev = record(w, ['secretRevealed']);
    expect(offered(w)).toBe(3);
    press(w, 0);
    step(w, 1);
    expect(offered(w)).toBe(2);
    wait(w, getMechanism('mechanism.forest_lamps').amount + 0.1);
    expect(offered(w)).toBe(3);
    press(w, 1); press(w, 2);
    wait(w, 1);
    expect(shut(w)).toBe(true);
    press(w, 0);
    wait(w, R.payoff + 0.1);
    expect(shut(w)).toBe(false);
    expect(ev.secretRevealed).toHaveLength(1);
    expect(offered(w)).toBe(0);
  });

  it('the bells: sing their order when the hero is near, start over at a wrong one, open at the right three', () => {
    const { w } = withMechanism('biome.abyssal_catacombs'), ev = record(w, ['mechanism', 'secretRevealed']);
    const { order } = w.floor.mechanism!, p = mech(w).parts[0];
    w.player.x = p.x; w.player.y = p.y;
    wait(w, R.note * 3 + 0.3);
    const sung = (ev.mechanism as { act: string; part: number }[]).filter((e) => e.act === 'tune').map((e) => e.part);
    expect(sung).toEqual(order);
    press(w, order[0]); press(w, order[2]);
    expect((ev.mechanism.at(-1) as { act: string }).act).toBe('wrong');
    press(w, order[1]); press(w, order[2]);
    wait(w, 1);
    expect(shut(w)).toBe(true);
    for (const i of order) press(w, i);
    wait(w, R.payoff + 0.1);
    expect(shut(w)).toBe(false);
    expect(ev.secretRevealed).toHaveLength(1);
  });

  it('the winch: slips back when let go, holds once it is all the way up', () => {
    const { w } = withMechanism('biome.crimson_citadel'), turns = getMechanism('mechanism.citadel_winch').amount;
    for (let i = 0; i < turns - 1; i++) { press(w, 0); step(w, 6); }
    expect(mech(w).progress).toBe(turns - 1);
    wait(w, R.grace + R.slip * turns + 0.2);
    expect(mech(w).progress).toBe(0);
    for (let i = 0; i < turns; i++) { press(w, 0); step(w, 12); }
    wait(w, 3);
    expect(mech(w).progress).toBe(turns);
    expect(shut(w)).toBe(false);
  });

  it('the plates: by their marks; a wrong one clears them, and one already down does nothing', () => {
    const { w } = withMechanism('biome.arcane_ruins'), { order } = w.floor.mechanism!, ev = record(w, ['mechanism']);
    const off = () => { const r = w.floor.rooms[mech(w).room]; w.player.x = r.cx + 0.5; w.player.y = r.cy + 0.5; step(w, 1); };
    onto(w, order[0]); off(); onto(w, order[0]); off(); onto(w, order[2]);
    expect((ev.mechanism.at(-1) as { act: string }).act).toBe('wrong');
    wait(w, 1);
    expect(ev.mechanism).toHaveLength(2);
    off();
    for (const i of order) { onto(w, i); off(); }
    wait(w, R.payoff + 0.1);
    expect(shut(w)).toBe(false);
  });

  it('the ring: closes round a hero who stands still, and comes apart faster than it closed', () => {
    const { w } = withMechanism('biome.void_dimension'), hold = getMechanism('mechanism.void_ring').amount;
    onto(w, 0);
    wait(w, hold * 0.8);
    const near = mech(w).progress;
    expect(near).toBeGreaterThan(0.7);
    step(w, Math.round(hold * 0.25 / DT), { moveX: 0.3, moveY: 0 });
    expect(mech(w).progress).toBeLessThan(near - 0.3);
    onto(w, 0);
    wait(w, hold + R.payoff + 0.2);
    expect(shut(w)).toBe(false);
  });

  it('rest without a word when a blow has already opened the wall', () => {
    for (const { biome } of REALMS) {
      const { w } = withMechanism(biome.id), d = secretDoor(w.floor)!, ev = record(w, ['mechanism', 'secretRevealed']);
      w.rooms.tryRevealSecret(d.x + 0.5, d.y + 0.5, 0.6);
      step(w, 2);
      expect(mech(w).done).toBe(true);
      expect(offered(w)).toBe(0);
      expect((ev.mechanism as { act: string }[]).map((e) => e.act)).toEqual(['rest']);
      expect(ev.secretRevealed).toHaveLength(1);
    }
  });

  it('opens nothing the wall would not', () => {
    const { w } = withMechanism('biome.crimson_citadel');
    expect(hiddenGround(w.floor)).not.toBeNull();
    const gold = w.run.gold, things = w.interactables.length;
    for (let i = 0; i < 5; i++) press(w, 0);
    wait(w, 2);
    expect(w.run.gold).toBe(gold);
    expect(w.interactables.length).toBe(things);
  });
});

describe('the key pressed on what cannot be used yet', () => {
  it('says why, once a press, and only beside it', () => {
    const { w } = withMechanism('biome.forgotten_forest'), ev = record(w, ['interactRefused', 'interactPrompt']), post = mech(w).parts[0];
    // Beside the post and nothing else the hero could use.
    w.interactables.splice(0, w.interactables.length, ...w.interactables.filter((i) => i.kind === 'mechanism'));
    w.rooms.state[mech(w).room].phase = 'active';
    w.rooms.state[mech(w).room].waveDelay = 1e9;
    onto(w, 0);
    step(w, 1, { interactPressed: true });
    expect(ev.interactRefused).toEqual([{ kind: 'mechanism', x: post.x, y: post.y }]);
    step(w, 30);
    expect(ev.interactRefused).toHaveLength(1);
    w.player.x = w.floor.rooms[mech(w).room].cx + 0.5;
    w.player.y = w.floor.rooms[mech(w).room].cy + 0.5;
    step(w, 1, { interactPressed: true });
    expect(ev.interactRefused).toHaveLength(1);
  });

  it('is quiet once the mechanism has done its work, and when something else answers the key', () => {
    const { w } = withMechanism('biome.crimson_citadel'), ev = record(w, ['interactRefused']);
    onto(w, 0);
    step(w, 1, { interactPressed: true });
    expect(mech(w).progress).toBe(1);
    w.rooms.openSecretWall();
    step(w, 2);
    step(w, 1, { interactPressed: true });
    expect(ev.interactRefused).toHaveLength(0);
  });
});

describe('the key hint', () => {
  it('stays with one of two neighbors until the other is clearly nearer', () => {
    const w = makeWorld(5), ev = record(w, ['interactPrompt']), p = w.player;
    w.interactables.length = 0;
    const thing = (x: number) => { const it = { id: w.nextId(), kind: 'relicChoice' as const, x, y: p.y, room: w.floor.startRoom, used: false, price: 0, itemId: null, choices: [], paid: false }; w.interactables.push(it); return it.id; };
    const x0 = p.x, a = thing(x0 - 0.6), b = thing(x0 + 0.6);
    p.x = x0 - 0.1; step(w, 1);
    for (let i = 0; i < 8; i++) { p.x = x0 + (i % 2 ? -0.1 : 0.1); step(w, 1); }
    expect(ev.interactPrompt).toEqual([{ id: a }]);
    p.x = x0 + 0.4; step(w, 1);
    expect(ev.interactPrompt.at(-1)).toEqual({ id: b });
  });
});
